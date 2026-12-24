import { createServer, type Server } from 'http';
import type { AddressInfo } from 'net';
import { safeFetch } from './safe-fetch';

describe('safeFetch', () => {
  let server: Server;
  let port: number;
  let hits = 0;

  beforeAll(async () => {
    server = createServer((_req, res) => {
      hits++;
      res.end('internal');
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(() => server.close());

  it.each([
    'http://127.0.0.1',
    'http://localhost',
    'http://2130706433',
    'http://[::1]',
    'http://[::ffff:127.0.0.1]',
    'http://0.0.0.0',
  ])('never reaches a server on this machine: %s', async (host) => {
    await expect(safeFetch({ url: `${host}:${port}/` })).rejects.toThrow();
    expect(hits).toBe(0);
  });

  it.each([
    'http://169.254.169.254/latest/meta-data',
    'http://10.0.0.1/',
    'http://192.168.1.1/',
    'file:///etc/passwd',
    'nonsense',
  ])('refuses %s', async (url) => {
    await expect(safeFetch({ url })).rejects.toThrow();
  });
});
