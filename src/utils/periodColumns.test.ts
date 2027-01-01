import { describe, expect, it } from 'vitest';
import { applyTransformsToData, applyTransformsToFields } from './dataProcessing/transformations';
import { findRenames } from './dataProcessing/fieldChanges';
import { findCleaning } from './cleaning';
import { readCsvText } from './importData';
import { findPeriodColumns, readPeriod } from './periodColumns';
import { DataSource, FieldType, TransformationType, UnpivotPayload } from './types';

const step = (payload: Partial<UnpivotPayload>) => ({ id: 's', type: TransformationType.UNPIVOT, payload: { nameField: 'Date', valueField: 'Value', isNumber: true, ...payload } });
const turn = async (csv: string, payload: Partial<UnpivotPayload>) => {
    const { rows, fields } = await readCsvText(csv);
    return { rows: applyTransformsToData(rows, [step(payload)], []), fields: applyTransformsToFields({ fields } as DataSource, [step(payload)]), before: rows };
};

it.each([
    ['Jan 2024', '2024-01-01'], ['January 2024', '2024-01-01'], ['Sep-23', '2023-09-01'], ['Sept 2023', '2023-09-01'], ["Dec '24", '2024-12-01'], ['2024 Feb', '2024-02-01'], ['2024-03', '2024-03-01'], ['03/2024', '2024-03-01'],
    ['Q2 2024', '2024-04-01'], ['2024 Q4', '2024-10-01'], ['1999', '1999-01-01'], ['2024-05-31', '2024-05-31'],
    ['Jan', null], ['Marketing', null], ['May sales', null], ['Total', null], ['13/2024', null], ['12345', null], ['Q5 2024', null], ['', null],
])('reads the column name "%s" as %s', (name, expected) => expect(readPeriod(name)).toBe(expected));

it('finds the months between other columns', () => {
    expect(findPeriodColumns(['Region', 'Jan', 'Feb', 'Mar', 'Total'])).toEqual(['Jan', 'Feb', 'Mar']);
    expect(findPeriodColumns(['Region', 'Jan', 'Feb'])).toEqual([]);
    expect(findPeriodColumns(['Jan', 'Feb', 'Mar', '2023'])).toEqual(['Jan', 'Feb', 'Mar']);
});

describe('columns into rows', () => {
    it('makes a date column and a number column, without the empty cells', async () => {
        const { rows, fields, before } = await turn('Region,Jan,Feb,Mar\nEast,1,2,3\nWest,4,,6', { columns: ['Jan', 'Feb', 'Mar'], periods: { year: 2024 } });
        expect(rows).toEqual([
            { Region: 'East', Date: '2024-01-01', Value: 1 }, { Region: 'East', Date: '2024-02-01', Value: 2 }, { Region: 'East', Date: '2024-03-01', Value: 3 },
            { Region: 'West', Date: '2024-01-01', Value: 4 }, { Region: 'West', Date: '2024-03-01', Value: 6 },
        ]);
        expect(fields.dimensions.map(f => [f.name, f.type])).toEqual([['Region', FieldType.DIMENSION], ['Date', FieldType.DATETIME]]);
        expect(fields.measures.map(f => f.name)).toEqual(['Value']);
        expect(before[0]).toEqual({ Region: 'East', Jan: 1, Feb: 2, Mar: 3 });
    });
    it('keeps empty cells when asked, and plain names as text', async () => {
        const { rows, fields } = await turn('Shop,Apples,Pears\nA,1,', { columns: ['Apples', 'Pears'], keepEmpty: true, nameField: 'Fruit' });
        expect(rows).toEqual([{ Shop: 'A', Fruit: 'Apples', Value: 1 }, { Shop: 'A', Fruit: 'Pears', Value: null }]);
        expect(fields.dimensions.map(f => [f.name, f.type])).toEqual([['Shop', FieldType.DIMENSION], ['Fruit', FieldType.DIMENSION]]);
        // Pears has no numbers yet, and the values are numbers all the same
        expect(fields.measures.map(f => f.name)).toEqual(['Value']);
    });
    it('takes in the month that a newer file adds', async () => {
        const csv = 'Region,2024-01,2024-02,2024-03,Total\nEast,1,2,3,6';
        const { rows, fields } = await turn(csv, { columns: ['2024-01', '2024-02'], periods: {}, takesNew: true });
        expect(rows.map(row => row.Date)).toEqual(['2024-01-01', '2024-02-01', '2024-03-01']);
        expect(fields.measures.map(f => f.name)).toEqual(['Total', 'Value']);
        const chosen = await turn(csv, { columns: ['2024-01', '2024-02'], periods: {} });
        expect(chosen.rows).toHaveLength(2);
    });
    it('does nothing when its columns are gone', async () => {
        const { rows, before } = await turn('Region,Sales\nEast,1', { columns: ['Jan', 'Feb'], periods: { year: 2024 } });
        expect(rows).toEqual(before);
    });
    it('is suggested for months, and not any more once it is done', async () => {
        const { rows, fields } = await readCsvText('Region,Jan 2024,Feb 2024,Mar 2024\nEast,1,2,3\nWest,4,5,6');
        const [found] = findCleaning(rows, fields);
        expect(found.title).toBe('Jan 2024 to Mar 2024 are 3 columns. Charts need them as rows.');
        const steps = [step({ columns: found.options[0].payload.columns, periods: {} })];
        expect(findCleaning(applyTransformsToData(rows, steps, []), applyTransformsToFields({ fields } as DataSource, steps))).toEqual([]);
        expect(findRenames({ fields } as DataSource, [], steps).size).toBe(0);
    });
});
