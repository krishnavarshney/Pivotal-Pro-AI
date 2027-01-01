import { findList, flatten, readList } from './importData';

type Row = Record<string, any>;
/** One answer. `link` is the next page as the header of the answer names it. */
export interface ApiPage { body: any; link?: string | null }
export interface ApiAnswer { rows: Row[]; warning?: string }

export interface LoadOptions { isFirstOnly?: boolean; onProgress?: (rows: number) => void }

const MAX_PAGES = 100;
const isRecord = (value: any): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);
const isSet = (value: unknown): value is string | number => typeof value === 'number' || (typeof value === 'string' && value !== '');

const NEXT_ADDRESS = ['next', 'next_page_url', 'nextPageUrl', 'next_url', 'nextUrl', 'nextLink', 'next_link', '@odata.nextLink', 'next_page', 'nextPage'];
/** Where an API puts the mark for the next page, and what the address calls it. */
const CURSORS = { next_cursor: 'cursor', nextCursor: 'cursor', nextPageToken: 'pageToken', next_page_token: 'page_token' };
const PAGE_PARAMS = ['page', '_page', 'p', 'pageNumber', 'page_number', 'pageNo', 'page[number]'];
const SIZE_PARAMS = ['limit', '_limit', '$limit', 'per_page', 'perPage', 'page_size', 'pageSize', 'size', '$top'];
const OFFSET_PARAMS = ['skip', 'offset', 'startAt', 'start', 'from', '$skip', '$offset', '_start'];

const withParams = (address: string, values: Row) => {
    const url = new URL(address);
    Object.entries(values).forEach(([name, value]) => url.searchParams.set(name, String(value)));
    return url.href;
};
/** The places in an answer that describe it. */
const describing = (body: any): Row[] => {
    if (!isRecord(body)) return [];
    const { meta } = body;
    return [body, meta, meta?.pagination, meta?.page, body.pagination, body.paging, body.links, body._links, body.info, body.response_metadata, body.page].filter(isRecord);
};
const says = (parts: Row[], names: string[]) => parts.some(part => names.some(name => part[name] === true));
const MORE = ['has_more', 'hasMore', 'has_next', 'hasNext', 'hasNextPage'];

/** The next page as the API names it. `null`: it says there is none. `undefined`: it says nothing. */
export const namedNext = ({ body, link }: ApiPage, address: string): string | null | undefined => {
    if (link) return new URL(link, address).href;
    const parts = describing(body);
    if (parts.length === 0) return undefined;
    for (const part of parts) {
        for (const name of NEXT_ADDRESS) {
            const next = isRecord(part[name]) ? part[name].href ?? part[name].url : part[name];
            if (typeof next === 'string' && /^(https?:|[/?])/.test(next)) return new URL(next, address).href;
        }
    }
    for (const [name, param] of Object.entries(CURSORS)) {
        const holder = parts.find(part => isSet(part[name]));
        if (holder) return withParams(address, { [param]: holder[name] });
    }
    // MediaWiki, Airtable and Stripe each have a way of their own
    if (isRecord(body.continue)) return withParams(address, body.continue);
    if (typeof body.offset === 'string' && body.offset && !/^\d+$/.test(body.offset)) return withParams(address, { offset: body.offset });
    const hasMore = says(parts, MORE);
    if (hasMore && body.object === 'list' && Array.isArray(body.data) && isSet(body.data.at(-1)?.id)) return withParams(address, { starting_after: body.data.at(-1).id });

    const numbered = parts.map(part => part.next_page ?? part.nextPage).find(isSet);
    if (numbered !== undefined && Number.isFinite(Number(numbered))) return withParams(address, { [PAGE_PARAMS.find(name => new URL(address).searchParams.has(name)) ?? 'page']: numbered });

    const names = [...NEXT_ADDRESS, ...Object.keys(CURSORS)];
    return !hasMore && parts.some(part => names.some(name => part[name] === null || part[name] === '')) ? null : undefined;
};

const numberIn = (parts: Row[], ...names: string[]) => {
    for (const part of parts) for (const name of names) if (isSet(part[name]) && Number.isFinite(Number(part[name]))) return Number(part[name]);
    return undefined;
};
const totalIn = (parts: Row[]) => numberIn(parts, 'total', 'total_count', 'totalCount', 'totalElements', 'total_results', 'totalResults', 'count');
const inAddress = (address: string, names: string[]) => {
    const { searchParams } = new URL(address);
    const name = names.find(param => /^\d+$/.test(searchParams.get(param) ?? ''));
    return name === undefined ? undefined : { name, value: Number(searchParams.get(name)) };
};

interface Progress { inPage: number; loaded: number; isZeroBased: boolean }
/** `isBlind`: nothing in the answer says that there is another page. */
type Guess = { next: string; isBlind?: boolean } | 'unknown' | 'maybe' | null;

/** The next page worked out from counts and from the address. `unknown`: there is more, but not how to get it. `maybe`: the page is exactly full. */
export const guessNext = ({ body }: ApiPage, address: string, { inPage, loaded, isZeroBased }: Progress): Guess => {
    const parts = describing(body);
    const number = (...names: string[]) => numberIn(parts, ...names);
    const [page, offset, size] = [PAGE_PARAMS, OFFSET_PARAMS, SIZE_PARAMS].map(names => inAddress(address, names));
    const total = totalIn(parts);
    const pages = number('total_pages', 'totalPages', 'last_page', 'lastPage', 'page_count', 'pageCount', 'pages');
    const current = page?.value ?? number('page', 'current_page', 'currentPage', 'pageNumber', 'number');
    const step = (): string | undefined => {
        if (current !== undefined && !offset) return withParams(address, { [page?.name ?? 'page']: current + 1 });
        const name = offset?.name ?? OFFSET_PARAMS.find(param => number(param) !== undefined);
        return name && withParams(address, { [name]: (offset?.value ?? number(name)!) + inPage });
    };

    let isMore: boolean | undefined;
    if (says(parts, MORE)) isMore = true;
    else if (pages !== undefined && current !== undefined) isMore = current + (isZeroBased ? 1 : 0) < pages;
    else if (total !== undefined) isMore = total > loaded;
    if (isMore === false) return null;
    const next = step();
    if (isMore) return next ? { next } : 'unknown';

    // Nothing says whether this is all. A page that is not full is the last one.
    if (size && inPage < size.value) return null;
    if (page || offset) return { next: next!, isBlind: true };
    return size && inPage === size.value ? 'maybe' : null;
};

/** An API behind a gateway often names its own pages with http. Another host gets neither the request nor the key. */
const onSameSite = (next: string, address: string): string | null => {
    const [to, from] = [new URL(next), new URL(address)];
    if (to.host === from.host && from.protocol === 'https:') to.protocol = 'https:';
    return to.origin === from.origin ? to.href : null;
};

const fingerprint = (rows: Row[]) => JSON.stringify([rows.length, rows[0], rows.at(-1)]);

/**
 * Loads every page of an address. When one of them fails, all of it fails, because a total over half the rows looks right and is not.
 * When there is more that cannot be reached, the answer says so.
 */
export const loadPages = async (address: string, fetchPage: (next?: string) => Promise<ApiPage>, { isFirstOnly = false, onProgress }: LoadOptions = {}): Promise<ApiAnswer> => {
    let page = await fetchPage();
    const list = findList(page.body);
    if (!list) throw new Error(Array.isArray(page.body) && page.body.length === 0 ? 'The API answered with an empty list.' : 'The API answered, but there is no list of records in it.');

    const rows: Row[] = [];
    let current = list.rows;
    let at = address;
    let wasNamed = false;
    const seen = new Set([new URL(address).href]);
    const isZeroBased = [page.body?.page, page.body?.number, page.body?.page?.number, page.body?.meta?.page].some(value => value === 0);
    const partly = (reason: string) => ({
        rows, warning: `Only the first ${rows.length.toLocaleString()} rows are loaded, so totals may be too low. ${reason}`,
    });

    // An address that starts in the middle leaves the rows before it out on purpose
    const isFromStart = (inAddress(address, PAGE_PARAMS)?.value ?? 1) <= 1 && !inAddress(address, OFFSET_PARAMS)?.value;
    let total = 0;
    /** Some APIs count more than they hand out, and stop as if that was all. */
    const finish = () => (isFromStart && total > rows.length ? partly(`The API counts ${total.toLocaleString()} and stops here.`) : { rows });

    for (;;) {
        total = totalIn(describing(page.body)) ?? total;
        for (const row of current) rows.push(flatten(row));
        onProgress?.(rows.length);
        if (isFirstOnly) return { rows };

        const named = namedNext(page, at);
        const guess = named === undefined ? guessNext(page, at, { inPage: current.length, loaded: rows.length, isZeroBased }) : named && { next: named };
        if (!guess) return finish();
        // An API that named every page so far and now stops has no more to give, even if it counts more
        if (typeof guess === 'string' || (wasNamed && named === undefined)) {
            if (wasNamed && (guess === 'maybe' || (typeof guess === 'object' && guess.isBlind))) return { rows };
            return partly('The API may have more, but does not say how to get it. Ask for more rows in the address, often with "limit" or "per_page".');
        }
        wasNamed = Boolean(named);
        const next = onSameSite(guess.next, address);
        if (!next) return partly('The next page is on another site, and your key only goes to the address you entered.');
        if (seen.has(next)) return partly('The API keeps naming the same page as the next one.');
        if (seen.size >= MAX_PAGES) return partly(`The app stops after ${MAX_PAGES} pages. Ask for more rows per page in the address, often with "limit" or "per_page".`);
        seen.add(next);

        const number = seen.size;
        try {
            page = await fetchPage(next);
        } catch (error) {
            // Some APIs answer "not found" after the last page
            if ('isBlind' in guess && guess.isBlind && /\b404\b/.test((error as Error).message)) return { rows };
            throw new Error(`Page ${number}: ${(error as Error).message}`);
        }
        const following = readList(page.body, list.path);
        if (!following) throw new Error(`Page ${number} of the answer has no list of records.`);
        if (following.length === 0) return finish();
        if (fingerprint(following) === fingerprint(current)) return partly('The API sends the same page again. Ask for more rows in the address, often with "limit" or "per_page".');
        current = following;
        at = next;
    }
};
