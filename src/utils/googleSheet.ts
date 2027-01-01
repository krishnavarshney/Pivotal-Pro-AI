const HOST = 'docs.google.com';

/** The address where Google gives one sheet as CSV, from any link to it. Null when it is not a link to a Google Sheet. */
export const toSheetAddress = (link: string): string | null => {
    let url: URL;
    try {
        url = new URL(link.trim());
    } catch {
        return null;
    }
    const match = url.hostname === HOST && /^\/spreadsheets\/(?:u\/\d+\/)?d\/(e\/)?([\w-]+)/.exec(url.pathname);
    if (!match) return null;
    // The sheet that was open stands in the query or after the #, or in both
    const gid = /gid=(\d+)/.exec(url.hash)?.[1] ?? /^\d+$/.exec(url.searchParams.get('gid') ?? '')?.[0];
    return match[1]
        ? `https://${HOST}/spreadsheets/d/e/${match[2]}/pub?output=csv${gid ? `&gid=${gid}&single=true` : ''}`
        : `https://${HOST}/spreadsheets/d/${match[2]}/export?format=csv${gid ? `&gid=${gid}` : ''}`;
};
