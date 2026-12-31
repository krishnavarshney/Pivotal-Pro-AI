export type JsonPath = (string | number)[];

export interface JsonRow {
    id: string;
    path: JsonPath;
    /** Null for the whole answer. */
    name: string | number | null;
    value: unknown;
    level: number;
    /** Entries inside, or null for a plain value. */
    count: number | null;
    isOpen: boolean;
    /** This row stands for entries that are not listed yet. */
    hidden?: number;
}

const PAGE = 50;
export const pathId = (path: JsonPath): string => JSON.stringify(path);

const isBranch = (value: unknown): value is object => typeof value === 'object' && value !== null;

/** The lines on screen, from top to bottom. Only what is open is looked at, so the size of the answer does not matter. */
export const listRows = (value: unknown, open: ReadonlySet<string>, pages: Readonly<Record<string, number>>): JsonRow[] => {
    const rows: JsonRow[] = [];
    const visit = (item: unknown, path: JsonPath) => {
        const id = pathId(path);
        const names = isBranch(item) && !Array.isArray(item) ? Object.keys(item) : null;
        const count = Array.isArray(item) ? item.length : names?.length ?? null;
        const isOpen = Boolean(count) && open.has(id);
        const level = path.length + 1;
        rows.push({ id, path, name: path.at(-1) ?? null, value: item, level, count, isOpen });
        if (!isOpen) return;
        const shown = Math.min(count!, (pages[id] ?? 1) * PAGE);
        for (let i = 0; i < shown; i++) {
            const name = names ? names[i] : i;
            visit((item as Record<string | number, unknown>)[name], [...path, name]);
        }
        if (shown < count!) rows.push({ id: `${id} more`, path, name: null, value: null, level: level + 1, count: null, isOpen: false, hidden: count! - shown });
    };
    visit(value, []);
    return rows;
};

/** Everything on the way to a list, the list and its first record. */
export const openTo = (path: JsonPath): string[] => [...path.map((_, i) => path.slice(0, i)), path, [...path, 0]].map(pathId);
