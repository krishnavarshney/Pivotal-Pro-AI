import { ColourRule, ProcessedData, RuleTone } from './types';

type TableData = Extract<ProcessedData, { type: 'table' }>;

export interface Highlight {
    tone: RuleTone;
    /** 0 to 1. Only a scale has steps in between. */
    strength: number;
    isStrong: boolean;
    /** A shape beside the number, so that the colour is not the only sign */
    mark?: string;
    reason: string;
}

export const RULE_KINDS: { kind: ColourRule['kind']; label: string; hasValue: boolean }[] = [
    { kind: 'below', label: 'Below', hasValue: true },
    { kind: 'above', label: 'Above', hasValue: true },
    { kind: 'equal', label: 'Equal to', hasValue: true },
    { kind: 'top', label: 'Highest %', hasValue: true },
    { kind: 'bottom', label: 'Lowest %', hasValue: true },
    { kind: 'scale', label: 'Colour scale', hasValue: false },
];

export const TONES: Record<RuleTone, { label: string; rgb: string; mark: string }> = {
    red: { label: 'Red', rgb: '220, 38, 38', mark: '◆' },
    amber: { label: 'Amber', rgb: '217, 119, 6', mark: '▲' },
    green: { label: 'Green', rgb: '22, 163, 74', mark: '●' },
    blue: { label: 'Blue', rgb: '37, 99, 235', mark: '■' },
};

/** Light enough that the text of either theme stays readable on it. */
export const opacityOf = ({ strength }: Highlight) => 0.04 + 0.22 * strength;

const isTotalColumn = (key: string) => /\|(grand|row)_total$/.test(key);

/** Reads the limits once from all rows, then answers per cell. Totals are left out: they are larger than any row. */
export const createHighlighter = ({ rows, columnOrder }: Pick<TableData, 'rows' | 'columnOrder'>, rules: ColourRule[] = []): ((key: string, value: any) => Highlight | null) => {
    const usable = rules.filter(rule => rule.kind === 'scale' || Number.isFinite(rule.value));
    if (usable.length === 0) return () => null;

    const valuesOf = new Map<string, number[]>();
    const fieldOf = (key: string) => usable.find(({ field }) => key === field || key.startsWith(`${field}|`))?.field;
    const columns = new Map(columnOrder.filter(key => !isTotalColumn(key)).map(key => [key, fieldOf(key)]));
    if (usable.some(({ kind }) => kind === 'top' || kind === 'bottom' || kind === 'scale')) {
        for (const row of rows) {
            if (row.type !== 'data') continue;
            columns.forEach((field, key) => {
                const value = row.values[key];
                if (!field || typeof value !== 'number' || !isFinite(value)) return;
                const list = valuesOf.get(field);
                if (list) list.push(value);
                else valuesOf.set(field, [value]);
            });
        }
    }
    const checks = usable.map(rule => {
        const { field, kind, value: limit, tone } = rule;
        const sorted = (valuesOf.get(field) ?? []).sort((a, b) => a - b);
        const flat = (test: (value: number) => boolean, reason: string) => ({
            field, find: (value: number): Highlight | null => (test(value) ? { tone, strength: 1, isStrong: true, mark: TONES[tone].mark, reason } : null),
        });
        // At least one row, so that "highest 10%" of five rows still marks the best one
        const count = Math.max(1, Math.floor((sorted.length * Math.min(100, Math.max(0, limit))) / 100));
        switch (kind) {
            case 'below': return flat(value => value < limit, `Below ${limit}`);
            case 'above': return flat(value => value > limit, `Above ${limit}`);
            case 'equal': return flat(value => value === limit, `Equal to ${limit}`);
            case 'top': return flat(value => sorted.length > 0 && limit > 0 && value >= sorted[sorted.length - count], `Highest ${limit}%`);
            case 'bottom': return flat(value => sorted.length > 0 && limit > 0 && value <= sorted[count - 1], `Lowest ${limit}%`);
            default: {
                const [min, max] = [sorted[0], sorted[sorted.length - 1]];
                return {
                    field, find: (value: number): Highlight | null => (sorted.length === 0 || min === max ? null : {
                        tone, strength: (value - min) / (max - min), isStrong: value === min || value === max, reason: value === max ? 'Highest' : value === min ? 'Lowest' : 'Between lowest and highest',
                    }),
                };
            }
        }
    });
    return (key, value) => {
        const field = columns.get(key);
        if (!field || typeof value !== 'number') return null;
        for (const check of checks) {
            const found = check.field === field ? check.find(value) : null;
            if (found) return found;
        }
        return null;
    };
};
