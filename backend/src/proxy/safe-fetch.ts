import * as http from 'http';
import * as https from 'https';
import { lookup as dnsLookup } from 'dns';
import { BlockList, isIP } from 'net';
import type { LookupFunction } from 'net';

/**
 * Outbound fetch for user-supplied URLs. Refuses anything that resolves to a
 * private, loopback, link-local (cloud metadata) or otherwise internal address.
 * The check runs inside the socket's own DNS lookup, so a hostname cannot pass
 * validation and then resolve to something else at connect time.
 */
const blocked = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const)
  blocked.addSubnet(net, bits, 'ipv4');

// Only global unicast (2000::/3) is reachable; carve out the parts of it that embed IPv4 or are reserved.
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');
const blockedV6 = new BlockList();
blockedV6.addSubnet('2001::', 23, 'ipv6');
blockedV6.addSubnet('2001:db8::', 32, 'ipv6');
blockedV6.addSubnet('2002::', 16, 'ipv6');

export function isPublicAddress(ip: string): boolean {
  const family = isIP(ip);
  if (family === 4) return !blocked.check(ip, 'ipv4');
  if (family === 6)
    return globalV6.check(ip, 'ipv6') && !blockedV6.check(ip, 'ipv6');
  return false;
}

const guardedLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, '', 0);
    if (
      !addresses.length ||
      !addresses.every((a) => isPublicAddress(a.address))
    ) {
      return callback(new Error('This address is not allowed.'), '', 0);
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

export interface SafeRequest {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
}

/** GitHub and others name the next page in a header: `<https://…?page=2>; rel="next"` */
export function readNextPage(link: string, from: URL): string | undefined {
  const next = /<([^>]+)>[^<]*;\s*rel="?next\b/i.exec(link)?.[1];
  return next && URL.canParse(next, from)
    ? new URL(next, from).href
    : undefined;
}

const MAX_BYTES = 20 * 1024 * 1024;
const TIMEOUT_MS = 20_000;
const MAX_REDIRECTS = 3;

export async function safeFetch(
  req: SafeRequest,
  redirects = 0,
): Promise<{ status: number; body: Buffer; nextPage?: string }> {
  let url: URL;
  try {
    url = new URL(req.url);
  } catch {
    throw new Error('Invalid URL.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:')
    throw new Error('Only http and https URLs are allowed.');
  // Node skips `lookup` for IP literals, so those are checked here.
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) && !isPublicAddress(host))
    throw new Error('This address is not allowed.');

  const result = await new Promise<{
    status: number;
    body: Buffer;
    location?: string;
    nextPage?: string;
  }>((resolve, reject) => {
    const client = url.protocol === 'https:' ? https : http;
    const request = client.request(
      url,
      {
        method: req.method || 'GET',
        headers: {
          accept: 'application/json, text/csv;q=0.9, */*;q=0.5',
          ...req.headers,
          'accept-encoding': 'identity',
        },
        lookup: guardedLookup,
        agent: false,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_BYTES)
            request.destroy(new Error('Response is larger than 20 MB.'));
          else chunks.push(chunk);
        });
        res.on('end', () =>
          resolve({
            status: res.statusCode ?? 502,
            body: Buffer.concat(chunks),
            location: res.headers.location,
            nextPage: readNextPage([res.headers.link].flat().join(), url),
          }),
        );
        res.on('error', reject);
      },
    );
    request.on('error', reject);
    request.end(req.body);
  });

  if (result.location && result.status >= 300 && result.status < 400) {
    if (redirects >= MAX_REDIRECTS) throw new Error('Too many redirects.');
    const next = new URL(result.location, url);
    // Never forward credentials to a different origin.
    return safeFetch(
      {
        url: next.href,
        headers: next.origin === url.origin ? req.headers : {},
      },
      redirects + 1,
    );
  }
  return result;
}
