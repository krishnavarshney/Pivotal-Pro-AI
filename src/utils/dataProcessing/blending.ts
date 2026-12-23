import { DataSource, Field, Relationship } from '../types';

type Row = { [key: string]: any };
type Fields = { dimensions: Field[]; measures: Field[] };

/** Sources linked by relationships form one dataset. An unlinked source is a dataset of its own. */
export interface Dataset {
    id: string;
    name: string;
    sources: DataSource[];
    fields: Fields;
    /** Field names in this dataset, used to find the dataset a widget belongs to. */
    fieldNames: Set<string>;
    getRows: () => Row[];
}

const prefixFields = (source: DataSource): Fields => ({
    dimensions: source.fields.dimensions.map(f => ({ ...f, name: `${source.name}.${f.name}` })),
    measures: source.fields.measures.map(f => ({ ...f, name: `${source.name}.${f.name}` })),
});

const columnsOf = (source: DataSource): string[] => {
    const names = new Set([...source.fields.dimensions, ...source.fields.measures].map(f => f.name));
    if (source.data[0]) Object.keys(source.data[0]).forEach(key => names.add(key));
    return Array.from(names);
};

const prefixCache = new WeakMap<any[], { name: string; rows: Row[] }>();

/** Column names become `source.column`, so joined sources cannot collide. Cached per source. */
const prefixRows = (source: DataSource): Row[] => {
    const cached = prefixCache.get(source.data);
    if (cached?.name === source.name) return cached.rows;
    const columns = columnsOf(source).map(column => [column, `${source.name}.${column}`]);
    const rows = source.data.map(row => {
        const prefixed: Row = {};
        for (const [column, name] of columns) prefixed[name] = row[column];
        return prefixed;
    });
    prefixCache.set(source.data, { name: source.name, rows });
    return rows;
};

const nullRow = (source: DataSource): Row => Object.fromEntries(columnsOf(source).map(c => [`${source.name}.${c}`, null]));

const flip = (type: Relationship['type']): Relationship['type'] => (type === 'left' ? 'right' : type === 'right' ? 'left' : type);

/** Joins the sources one relationship at a time, starting from the one used most as a left side. */
const joinSources = (sources: DataSource[], relationships: Relationship[]): Row[] => {
    const byId = new Map(sources.map(s => [s.id, s]));
    const uses = new Map<string, number>();
    relationships.forEach(r => uses.set(r.sourceAId, (uses.get(r.sourceAId) ?? 0) + 1));
    const base = sources.reduce((best, s) => ((uses.get(s.id) ?? 0) > (uses.get(best.id) ?? 0) ? s : best));

    let rows = prefixRows(base);
    let emptyLeft = nullRow(base);
    const joined = new Set([base.id]);
    const pending = [...relationships];

    while (pending.length > 0) {
        // Take the next link that touches what is already joined, whatever order they were drawn in
        const next = pending.findIndex(r => joined.has(r.sourceAId) || joined.has(r.sourceBId));
        const [relationship] = pending.splice(next, 1);
        const aJoined = joined.has(relationship.sourceAId);
        if (aJoined && joined.has(relationship.sourceBId)) continue;

        const left = byId.get(aJoined ? relationship.sourceAId : relationship.sourceBId)!;
        const right = byId.get(aJoined ? relationship.sourceBId : relationship.sourceAId)!;
        const leftKey = `${left.name}.${aJoined ? relationship.fieldA : relationship.fieldB}`;
        const rightKey = `${right.name}.${aJoined ? relationship.fieldB : relationship.fieldA}`;
        const type = aJoined ? relationship.type : flip(relationship.type);

        const rightRows = prefixRows(right);
        const matches = new Map<any, Row[]>();
        for (const row of rightRows) {
            const key = row[rightKey];
            if (key === undefined || key === null) continue;
            const group = matches.get(key);
            if (group) group.push(row);
            else matches.set(key, [row]);
        }

        const result: Row[] = [];
        const emptyRight = nullRow(right);
        const seen = new Set<any>();
        for (const row of rows) {
            const key = row[leftKey];
            const found = matches.get(key);
            if (found) {
                seen.add(key);
                for (const match of found) result.push({ ...row, ...match });
            } else if (type === 'left' || type === 'full') {
                result.push({ ...row, ...emptyRight });
            }
        }
        if (type === 'right' || type === 'full') {
            for (const row of rightRows) if (!seen.has(row[rightKey])) result.push({ ...emptyLeft, ...row });
        }

        rows = result;
        emptyLeft = { ...emptyLeft, ...emptyRight };
        joined.add(right.id);
    }
    return rows;
};

const hasField = (source: DataSource | undefined, name: string) =>
    source !== undefined && [...source.fields.dimensions, ...source.fields.measures].some(field => field.simpleName === name);

export const buildDatasets = (dataSources: Map<string, DataSource>, relationships: Relationship[]): Dataset[] => {
    // A join on a field that is gone would match nothing and empty every widget
    const links = relationships.filter(r => hasField(dataSources.get(r.sourceAId), r.fieldA) && hasField(dataSources.get(r.sourceBId), r.fieldB) && r.sourceAId !== r.sourceBId);
    const visited = new Set<string>();
    const datasets: Dataset[] = [];

    for (const start of dataSources.keys()) {
        if (visited.has(start)) continue;
        const ids = [start];
        visited.add(start);
        for (const id of ids) {
            for (const { sourceAId, sourceBId } of links) {
                const other = sourceAId === id ? sourceBId : sourceBId === id ? sourceAId : null;
                if (other && !visited.has(other)) {
                    visited.add(other);
                    ids.push(other);
                }
            }
        }

        const sources = ids.map(id => dataSources.get(id)!);
        const parts = sources.map(prefixFields);
        const fields = { dimensions: parts.flatMap(p => p.dimensions), measures: parts.flatMap(p => p.measures) };
        let rows: Row[] | null = null;
        datasets.push({
            id: start,
            name: sources.map(s => s.name).join(' + '),
            sources,
            fields,
            fieldNames: new Set([...fields.dimensions, ...fields.measures].map(f => f.name)),
            // Joined on first use, so datasets nobody looks at cost nothing
            getRows: () => (rows ??= sources.length === 1 ? prefixRows(sources[0]) : joinSources(sources, links.filter(r => ids.includes(r.sourceAId)))),
        });
    }
    return datasets;
};

export interface JoinFacts {
    rows: number;
    matchedA: number;
    matchedB: number;
    /** A value that is there several times on one side repeats the rows of the other side. */
    repeatsA: boolean;
    repeatsB: boolean;
}

/** What a join gives, counted without making its rows. */
export const measureJoin = (a: DataSource, b: DataSource, { fieldA, fieldB, type }: Pick<Relationship, 'fieldA' | 'fieldB' | 'type'>): JoinFacts => {
    const countKeys = (source: DataSource, field: string) => {
        const counts = new Map<any, number>();
        for (const row of source.data) {
            const key = row[field];
            if (key !== undefined && key !== null) counts.set(key, (counts.get(key) ?? 0) + 1);
        }
        return counts;
    };
    const inA = countKeys(a, fieldA);
    const inB = countKeys(b, fieldB);
    const facts: JoinFacts = { rows: 0, matchedA: 0, matchedB: 0, repeatsA: false, repeatsB: false };
    for (const [key, timesA] of inA) {
        const timesB = inB.get(key);
        if (timesB === undefined) continue;
        facts.rows += timesA * timesB;
        facts.matchedA += timesA;
        facts.matchedB += timesB;
        if (timesB > 1) facts.repeatsA = true;
        if (timesA > 1) facts.repeatsB = true;
    }
    if (type === 'left' || type === 'full') facts.rows += a.data.length - facts.matchedA;
    if (type === 'right' || type === 'full') facts.rows += b.data.length - facts.matchedB;
    return facts;
};

/** Sources that are linked already, directly or through others. A second link between them would do nothing. */
export const areLinked = (relationships: Relationship[], sourceAId: string, sourceBId: string): boolean => {
    const reached = new Set([sourceAId]);
    for (const id of reached) {
        for (const join of relationships) {
            if (join.sourceAId === id) reached.add(join.sourceBId);
            if (join.sourceBId === id) reached.add(join.sourceAId);
        }
    }
    return reached.has(sourceBId);
};
