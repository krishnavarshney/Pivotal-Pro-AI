import { describe, expect, it } from 'vitest';
import { DataSource } from './types';
import { readCsvText } from './importData';
import { planUpdate } from './updateData';
import { findNews } from './whatIsNew';

const source = async (csv: string): Promise<DataSource> => {
    const { rows, fields } = await readCsvText(csv);
    return { id: 's', name: 'f.csv', status: 'connected', data: rows, fields };
};
const OLD = 'Day,Region,Sales\n2024-01-05,East,10\n2024-01-20,West,20\n';

describe('planUpdate', () => {
    it('adds the new month and leaves the old rows alone', async () => {
        const old = await source(OLD);
        const plan = planUpdate(old, await readCsvText('Region,Day,Sales\nEast,13/02/2024,5\nNorth,01/02/2024,7\n'), 'append');
        expect(plan).toMatchObject({ repeated: 0, fromFile: 2, missing: [], added: [], notes: [] });
        expect(plan.table.rows.slice(2)).toEqual([{ Day: '2024-02-13', Region: 'East', Sales: 5 }, { Day: '2024-02-01', Region: 'North', Sales: 7 }]);
        expect(plan.table.rows[0]).toBe(old.data[0]);
    });
    it('notices the same file added twice', async () => {
        const plan = planUpdate(await source(OLD), await readCsvText(OLD), 'append');
        expect(plan).toMatchObject({ repeated: 2, fromFile: 0 });
        expect(planUpdate(await source(OLD), await readCsvText(OLD), 'append', { skipRepeated: false }).table.rows).toHaveLength(4);
    });
    it('matches a column in another case, and lists missing and new ones', async () => {
        const plan = planUpdate(await source(OLD), await readCsvText('day ,SALES,Channel\n2024-02-01,3,Web\n'), 'append');
        expect(plan).toMatchObject({ missing: ['Region'], added: ['Channel'] });
        expect(plan.table.rows).toEqual([{ Day: '2024-01-05', Region: 'East', Sales: 10, Channel: null }, { Day: '2024-01-20', Region: 'West', Sales: 20, Channel: null }, { Day: '2024-02-01', Region: null, Sales: 3, Channel: 'Web' }]);
        const replaced = planUpdate(await source(OLD), await readCsvText('Day,Sales\n2024-02-01,3\n'), 'replace');
        expect(replaced.table.fields.dimensions.map(f => f.name)).toEqual(['Day']);
        expect(replaced.table.rows).toEqual([{ Day: '2024-02-01', Sales: 3 }]);
    });
    it('keeps a number column when one cell is text, and counts that cell', async () => {
        const plan = planUpdate(await source(OLD), await readCsvText('Day,Region,Sales\n2024-02-01,East,3\n2024-02-02,East,n/a\n2024-02-03,East,4\n'), 'replace');
        expect(plan.table.fields.measures.map(f => f.name)).toEqual(['Sales']);
        expect(plan.table.rows.map(row => row.Sales)).toEqual([3, null, 4]);
        expect(plan.notes).toEqual([expect.stringContaining('1 cell of Sales is not a number, such as "n/a"')]);
    });
    it('refuses a file about something else', async () => {
        expect(planUpdate(await source(OLD), await readCsvText('Name,Age\nLi,3\n'), 'replace').problem).toContain('No column');
        expect(planUpdate(await source(OLD), await readCsvText('Day,Sales\n2024-01-01,none\n'), 'replace').problem).toContain('"Sales" holds numbers');
    });
    it('asks when a date can be read two ways', async () => {
        const file = await readCsvText('Day,Region,Sales\n03/04/2024,East,1\n');
        const old = await source(OLD);
        expect(planUpdate(old, file, 'replace').unclearDate).toEqual({ field: 'Day', example: '03/04/2024' });
        expect(planUpdate(old, file, 'replace', { dayFirst: true }).table.rows[0].Day).toBe('2024-04-03');
        expect(planUpdate(old, file, 'replace', { dayFirst: false }).table.rows[0].Day).toBe('2024-03-04');
    });
    it('writes a shop number the same way on both sides', async () => {
        const plan = planUpdate(await source('Shop,Sales\nA1,1\n7,2\n'), await readCsvText('Shop,Sales\n7,5\n8,6\n'), 'append');
        expect(plan.table.rows.map(row => row.Shop)).toEqual(['A1', '7', '7', '8']);
        const reversed = planUpdate(await source('Store code,Sales\n7,1\n'), await readCsvText('Store code,Sales\nB2,5\n7,6\n'), 'append');
        expect(reversed.table.rows.map(row => row['Store code'])).toEqual(['7', 'B2', '7']);
    });
});

describe('findNews', () => {
    const news = async (before: string, after: string) => findNews(await source(before), await source(after));
    it('says what was added, what moved and which names are new', async () => {
        const items = await news(OLD, `${OLD}2024-02-03,North,30\n`);
        expect(items.map(item => item.text)).toEqual([
            '1 more row, 3 in total.', 'Day now runs to Feb 3, 2024. Before, it ended on Jan 20, 2024.', 'Sales went from 30 to 60 (+100%).', 'New in Region: North.',
        ]);
        for (const { widget } of items) expect(widget.shelves.values).toHaveLength(1);
        expect(items[3].widget.shelves.rows[0].name).toBe('f.csv.Region');
    });
    it('names what is gone and stays quiet about what did not change', async () => {
        const items = await news(OLD, 'Day,Region,Sales\n2024-01-05,East,30\n2024-01-20,East,0\n');
        expect(items.map(item => item.text)).toEqual(['Still 2 rows.', 'No longer in Region: West.']);
    });
});
