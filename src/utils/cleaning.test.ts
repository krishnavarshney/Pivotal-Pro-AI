import { describe, expect, it } from 'vitest';
import { applyTransformsToData, applyTransformsToFields } from './dataProcessing/transformations';
import { findCleaning, isOneLetterOff } from './cleaning';
import { readCsvText } from './importData';
import { DataSource, TransformationType } from './types';

const read = (header: string, rows: string[]) => readCsvText([header, ...rows].join('\n'));
const many = (row: (i: number) => string, times = 20) => Array.from({ length: times }, (_unused, i) => row(i));
/** Applies the option and looks again */
const fix = (table: Awaited<ReturnType<typeof read>>, at = 0, option = 0) => {
    const { type, options } = findCleaning(table.rows, table.fields)[at];
    const steps = [{ id: 's', type, payload: options[option].payload }];
    const source = { data: table.rows, fields: table.fields } as DataSource;
    return { rows: applyTransformsToData(table.rows, steps, []), fields: applyTransformsToFields(source, steps) };
};

describe('findCleaning', () => {
    it('brings capitals and spaces together, and asks about a typing mistake', async () => {
        const table = await read('Region,N', [...many(i => `South,${i}`), 'south,100', 'SOUTH,101', 'Soouth,102', ...many(i => `North,${i}`)]);
        table.rows[0].Region = 'South ';
        const found = findCleaning(table.rows, table.fields);
        expect(found.map(({ title }) => title)).toEqual(['Region: 3 cells differ only in capitals or spaces', 'Region: is "Soouth" a typing mistake?']);
        expect(found[0].options[0].examples).toContainEqual({ before: 'South␣', after: 'South' });
        const once = fix(table);
        expect(new Set(once.rows.map(row => row.Region))).toEqual(new Set(['South', 'Soouth', 'North']));
        const twice = fix(once);
        expect(new Set(twice.rows.map(row => row.Region))).toEqual(new Set(['South', 'North']));
        expect(findCleaning(twice.rows, twice.fields)).toEqual([]);
        expect(table.rows[0].Region).toBe('South ');
    });
    it('leaves numbered names, short names and names that are both common alone', async () => {
        const table = await read('Store,Size,Name,N', many(i => `Store ${i % 10 ? 1 : 2},${i % 10 ? 'XL' : 'L'},${i % 2 ? 'Marta' : 'Marty'},${i}`, 40));
        expect(findCleaning(table.rows, table.fields)).toEqual([]);
    });
    it('makes numbers of numbers saved as text and says what becomes empty', async () => {
        const table = await read('Price,N', [...many(i => `${i}.5,${i}`), 'on request,99']);
        const [{ type, options }] = findCleaning(table.rows, table.fields);
        expect(type).toBe(TransformationType.CHANGE_TYPE);
        expect(options[0].note).toBe('1 cell is no number and will be empty.');
        const fixed = fix(table);
        expect(fixed.fields.measures.map(({ name }) => name)).toContain('Price');
        expect(fixed.rows[20].Price).toBeNull();
        expect(findCleaning(fixed.rows, fixed.fields)).toEqual([]);
    });
    it('reads dates written in several ways', async () => {
        const table = await read('Day,N', ['2024-01-05,1', '25/01/2024,2', '3 Feb 2024,3', '"Feb 4, 2024",4']);
        expect(fix(table).rows.map(row => row.Day)).toEqual(['2024-01-05', '2024-01-25', '2024-02-03', '2024-02-04']);
    });
    it('asks which number is the day when nothing settles it', async () => {
        const table = await read('Day,N', ['03/04/2024,1', '05/06/2024,2']);
        const [{ options }] = findCleaning(table.rows, table.fields);
        expect(options.map(({ examples }) => examples[0].after)).toEqual(['2024-04-03', '2024-03-04']);
        expect(fix(table, 0, 1).rows[0].Day).toBe('2024-03-04');
    });
    it('does not take a model for a date', async () => {
        const table = await read('Model,N', many(i => `Model ${2000 + i},${i}`));
        expect(findCleaning(table.rows, table.fields)).toEqual([]);
    });
    it('finds repeated rows', async () => {
        const table = await read('A,B', ['x,1', 'y,2', 'x,1']);
        expect(findCleaning(table.rows, table.fields)[0]).toMatchObject({ title: '1 row is an exact copy of an earlier row' });
        expect(fix(table).rows).toHaveLength(2);
    });
    it.each([['south', 'soouth', true], ['south', 'suoth', true], ['south', 'souht', true], ['south', 'north', false], ['south', 'south', false], ['south', 'souths', true], ['south', 'sooouth', false]])('%s and %s', (a, b, expected) => {
        expect(isOneLetterOff(a, b)).toBe(expected);
        expect(isOneLetterOff(b, a)).toBe(expected);
    });
});
