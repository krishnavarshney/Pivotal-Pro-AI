import * as _ from 'lodash-es';
import { DataSource, Field, Relationship } from '../types';

type Row = { [key: string]: any };
type Table = { rows: Row[]; fields: Fields };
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
    /** The rows to calculate a field from. A source whose rows the join repeats has a table of its own, with each row once. */
    getTableFor: (fieldName: string) => Table;
    /** Every number of the dataset, each in a table that does not repeat it. */
    getTables: () => Table[];
}

/** What a joined row says about one of its sources. */
interface Origin {
    /** Holds the source row a joined row was made from. Missing where the join found no match. */
    rowId: symbol;
    /** The same source row is in several joined rows. */
    isRepeated: boolean;
}

/** The label is the short name, with the source behind it where two sources use the same name. */
export type FieldFacts = { label: string } & Partial<Origin>;

const factsOfRows = new WeakMap<Row[], Map<string, FieldFacts>>();

/** Belongs to the array from `getRows`. A filtered copy has none, so look this up before filtering. */
export const getFieldFacts = (rows: Row[]): Map<string, FieldFacts> | undefined => factsOfRows.get(rows);

const allFields = ({ dimensions, measures }: Fields): Field[] => [...dimensions, ...measures];

/** Field names become `source.column`. Two columns called Region are shown as "Region (orders)" and "Region (managers)". */
const prefixFields = (sources: DataSource[]): Fields[] => {
    const uses = _.countBy(sources.flatMap(source => allFields(source.fields)), field => field.simpleName);
    const stems = sources.map(source => source.name.replace(/\.[^.]+$/, ''));
    const areStemsUnique = _.uniq(stems).length === stems.length;
    return sources.map((source, i) => {
        const prefix = (field: Field): Field => ({
            ...field,
            name: `${source.name}.${field.name}`,
            ...(uses[field.simpleName] > 1 && { simpleName: `${field.simpleName} (${areStemsUnique ? stems[i] : source.name})`, columnName: field.simpleName }),
        });
        return { dimensions: source.fields.dimensions.map(prefix), measures: source.fields.measures.map(prefix) };
    });
};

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

/** Joins the sources one relationship at a time, starting from the one used most as a left side. Each row keeps the source rows it came from. */
const joinSources = (sources: DataSource[], relationships: Relationship[]): { rows: Row[]; origins: Map<string, Origin> } => {
    const origins = new Map<string, Origin>(sources.map(s => [s.id, { rowId: Symbol(s.name), isRepeated: false }]));
    const byId = new Map(sources.map(s => [s.id, s]));
    const uses = new Map<string, number>();
    relationships.forEach(r => uses.set(r.sourceAId, (uses.get(r.sourceAId) ?? 0) + 1));
    const base = sources.reduce((best, s) => ((uses.get(s.id) ?? 0) > (uses.get(best.id) ?? 0) ? s : best));

    const baseId = origins.get(base.id)!.rowId;
    let rows: Row[] = prefixRows(base).map(row => ({ ...row, [baseId]: row }));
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

        const origin = origins.get(right.id)!;
        const { rowId } = origin;
        let isLeftRepeated = false;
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
                if (seen.has(key)) origin.isRepeated = true;
                seen.add(key);
                if (found.length > 1) isLeftRepeated = true;
                for (const match of found) result.push({ ...row, ...match, [rowId]: match });
            } else if (type === 'left' || type === 'full') {
                result.push({ ...row, ...emptyRight });
            }
        }
        if (type === 'right' || type === 'full') {
            for (const row of rightRows) if (!seen.has(row[rightKey])) result.push({ ...emptyLeft, ...row, [rowId]: row });
        }

        if (isLeftRepeated) joined.forEach(id => { origins.get(id)!.isRepeated = true; });
        rows = result;
        emptyLeft = { ...emptyLeft, ...emptyRight };
        joined.add(right.id);
    }
    return { rows, origins };
};

/** Each source row once. Rows without a match are left out. */
const onlyOnce = (rows: Row[], { rowId }: Origin): Row[] => {
    const seen = new Set();
    return rows.filter(row => {
        const id = row[rowId as any];
        if (id === undefined || seen.has(id)) return false;
        seen.add(id);
        return true;
    });
};

const buildDataset = (sources: DataSource[], relationships: Relationship[]): Dataset => {
    const parts = prefixFields(sources);
    const sourceOf = new Map(parts.flatMap((part, i) => allFields(part).map(field => [field.name, i] as const)));
    const fields = { dimensions: parts.flatMap(p => p.dimensions), measures: parts.flatMap(p => p.measures) };

    // Joined on first use, so datasets nobody looks at cost nothing
    const load = _.once(() => {
        const { rows, origins } = sources.length === 1 ? { rows: prefixRows(sources[0]), origins: undefined } : joinSources(sources, relationships);
        const partOrigins = sources.map(source => origins?.get(source.id));
        factsOfRows.set(rows, new Map(allFields(fields).map(field => [field.name, { label: field.simpleName, ...partOrigins[sourceOf.get(field.name)!] }])));
        const isRepeated = (i: number) => partOrigins[i]?.isRepeated ?? false;
        const main: Table = { rows, fields: { dimensions: fields.dimensions, measures: parts.flatMap((part, i) => (isRepeated(i) ? [] : part.measures)) } };
        const own = parts.map((part, i) => _.once((): Table => ({ rows: onlyOnce(rows, partOrigins[i]!), fields: part })));
        return { main, own, isRepeated };
    });

    return {
        id: sources[0].id,
        name: sources.map(s => s.name).join(' + '),
        sources,
        fields,
        fieldNames: new Set(sourceOf.keys()),
        getRows: () => load().main.rows,
        getTableFor: fieldName => {
            const { main, own, isRepeated } = load();
            const i = sourceOf.get(fieldName);
            return i !== undefined && isRepeated(i) ? own[i]() : main;
        },
        getTables: () => {
            const { main, own, isRepeated } = load();
            return [main, ...own.filter((_table, i) => isRepeated(i)).map(table => table())];
        },
    };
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

        datasets.push(buildDataset(ids.map(id => dataSources.get(id)!), links.filter(r => ids.includes(r.sourceAId))));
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
