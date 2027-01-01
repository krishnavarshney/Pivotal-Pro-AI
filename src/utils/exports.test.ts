import { readFileSync } from 'node:fs';
import * as XLSX from '@e965/xlsx';
import JSZip from 'jszip';
import * as _ from 'lodash-es';
import { beforeAll, describe, expect, it } from 'vitest';
import { processWidgetData } from './dataProcessing/widgetProcessor';
import { toNumberFormat, toWorkbook } from './excel';
import { readCsvText, readFile } from './importData';
import { SlideTools, toPowerPoint, toTextRuns } from './slides';
import { AggregationType, ChartType, FieldType, Pill, StoryPage, WidgetState } from './types';
import { toGrid } from './widgetGrid';

let rows: any[];
beforeAll(async () => { ({ rows } = await readCsvText(readFileSync('site/coffee-orders.csv', 'utf8'))); });

const pill = (name: string, extra: Partial<Pill> = {}): Pill => ({
    id: name, name, simpleName: name, aggregation: name === 'Revenue' || name === 'Units' ? AggregationType.SUM : AggregationType.COUNT,
    type: name === 'Date' ? FieldType.DATETIME : name === 'Revenue' || name === 'Units' ? FieldType.MEASURE : FieldType.DIMENSION, ...extra,
});
const make = (chartType: ChartType, shelves: Partial<WidgetState['shelves']>, extra: Partial<WidgetState> = {}): WidgetState => ({
    id: chartType, title: `A ${chartType}`, chartType, displayMode: chartType === ChartType.TABLE ? 'table' : 'chart',
    shelves: { columns: [], rows: [], values: [pill('Revenue')], filters: [], ...shelves }, subtotalSettings: { rows: true, columns: true, grandTotal: true }, ...extra,
});
const calculate = (widget: WidgetState) => processWidgetData(rows, widget, [], null, [], {}, ['Date']);
/** Written to bytes and read back, as Excel would */
const toExcel = (widget: WidgetState) => {
    const bytes = XLSX.write(toWorkbook(XLSX, [{ name: 'A: b', grid: toGrid(calculate(widget), widget)! }]), { type: 'array', bookType: 'xlsx' });
    const book = XLSX.read(bytes, { cellNF: true });
    const sheet = book.Sheets[book.SheetNames[0]];
    return { bytes, book, sheet, lines: XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1, raw: true }) };
};

describe('Excel', () => {
    it('has the subtotals and the total of the screen, as numbers with their format', () => {
        const { lines, sheet, book } = toExcel(make(ChartType.TABLE, { rows: [pill('Region'), pill('Product')], values: [pill('Revenue', { formatting: { prefix: '$', decimalPlaces: 2 } }), pill('Units')] }));
        expect(book.SheetNames).toEqual(['1 A  b']);
        expect(lines[0]).toEqual(['Region', 'Product', 'Revenue', 'Units']);
        const total = lines.find(line => line[0] === 'Grand total')!;
        expect(total.slice(2)).toEqual([423_639, 25_401]);
        const subtotals = lines.filter(line => String(line[0]).endsWith(' Total'));
        expect(subtotals).toHaveLength(4);
        expect(_.sumBy(subtotals, line => line[2])).toBe(423_639);
        expect(sheet.C2).toMatchObject({ t: 'n', z: '"$"#,##0.00' });
        expect(sheet.D2.z).toBe('#,##0');
    });
    it('writes months as dates, and joins the headers of a pivot', () => {
        const { lines, sheet } = toExcel(make(ChartType.TABLE, { rows: [pill('Date', { dateGrain: 'month' })], columns: [pill('Region')] }));
        expect(sheet.A3).toMatchObject({ t: 'n', z: 'mmm yyyy', w: 'Jan 2025' });
        expect(sheet['!merges']).toHaveLength(3);
        expect(lines[1].slice(1)).toEqual(['East', 'North', 'South', 'West']);
        expect(lines.at(-1)!.at(-1)).toBe(423_639);
    });
    it('writes a name that looks like a formula as text', () => {
        const widget = make(ChartType.TABLE, { rows: [pill('Region')] });
        const grid = toGrid(processWidgetData([{ Region: '=1+1', Revenue: 1 }], widget, [], null, []), widget)!;
        const sheet = toWorkbook(XLSX, [{ name: 'x', grid }]).Sheets['1 x'];
        expect(sheet.A2).toMatchObject({ t: 's', v: '=1+1' });
        expect(sheet.A2.f).toBeUndefined();
    });
    it('keeps percentages and running totals', () => {
        const { lines, sheet } = toExcel(make(ChartType.LINE, { rows: [pill('Date', { dateGrain: 'month' })], values: [pill('Revenue', { calculation: 'changePercent' }), pill('Revenue', { id: 'r', calculation: 'runningTotal' })] }));
        expect(sheet.B13.z).toBe('0.00%');
        expect(lines.at(-1)![1]).toBeCloseTo(-0.3623, 4);
        expect(lines.at(-1)![2]).toBe(423_639);
    });
    it('can be read by this app again', async () => {
        const { bytes } = toExcel(make(ChartType.BAR, { rows: [pill('Region')] }));
        const table = await readFile(new File([bytes], 'again.xlsx'));
        expect(_.sumBy(table.rows, 'Revenue')).toBe(423_639);
    });
    it('puts the signs of a format in quotes', () => {
        expect(toNumberFormat({ isNumber: true, isDate: false, format: { prefix: '€', suffix: ' "net"', decimalPlaces: 1 } })).toBe('"€"#,##0.0" ""net"""');
    });
});

describe('PowerPoint', () => {
    const month = pill('Date', { dateGrain: 'month' });
    const widgets = [
        make(ChartType.BAR, { rows: [pill('Region')] }), make(ChartType.LINE, { rows: [month], columns: [pill('Channel')] }), make(ChartType.PIE, { rows: [pill('Channel')] }),
        make(ChartType.TABLE, { rows: [pill('Region'), pill('Product'), pill('Channel')] }), make(ChartType.KPI, {}), make(ChartType.TREEMAP, { rows: [pill('Product')] }),
    ];
    const pictures: string[] = [];
    const tools: SlideTools = {
        findWidget: id => widgets.find(widget => widget.id === id), calculate, theme: { name: 'pivotal-pro', mode: 'dark' },
        drawPicture: async widget => { pictures.push(widget.id); return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='; },
    };
    it('makes charts that can be edited, real tables and notes', async () => {
        const pages: StoryPage[] = [
            { id: 't', type: 'title', title: 'Coffee & <more>', subtitle: 'December' },
            ...widgets.map(({ id, title }): StoryPage => ({ id, type: 'insight', title, widgetId: id, annotation: '## Look\n- South **fell**', presenterNotes: 'Say this' })),
            { id: 'l', type: 'layout', title: 'All', widgetIds: widgets.slice(0, 4).map(({ id }) => id) }, { id: 'x', type: 'insight', title: 'Gone', widgetId: 'none' },
        ];
        const file = await toPowerPoint({ id: 's', title: 'Story', pages }, tools);
        const zip = await JSZip.loadAsync(file);
        const names = Object.keys(zip.files);
        expect(names.filter(name => /^ppt\/slides\/slide\d+\.xml$/.test(name))).toHaveLength(9);
        // Bar, line and ring, each on its own slide and in the overview
        expect(names.filter(name => /^ppt\/charts\/chart\d+\.xml$/.test(name))).toHaveLength(6);
        expect(pictures).toEqual([ChartType.TREEMAP]);
        const slide = (n: number) => zip.file(`ppt/slides/slide${n}.xml`)!.async('string');
        expect(await slide(1)).toContain('Coffee &amp; &lt;more&gt;');
        expect(await slide(5)).toMatch(/Showing \d+ of 85 rows/);
        expect(await slide(5)).toContain('423,639');
        expect(await slide(9)).toContain('This widget is gone.');
        // A line with bold in it keeps its bullet, and has its settings once
        const line = (await slide(2)).match(/<a:p>.*?<\/a:p>/gs)!.find(p => p.includes('fell'))!;
        expect(line.match(/<a:pPr/g)).toHaveLength(1);
        expect(line).toContain('<a:buChar');
        expect(await zip.file('ppt/notesSlides/notesSlide2.xml')!.async('string')).toContain('Say this');
    });
    it('reads headings, lists and bold', () => {
        expect(toTextRuns('# Big\n1. one **two**', 16)).toEqual([
            { text: 'Big', options: { fontSize: 22, bold: true, breakLine: true } },
            { text: 'one ', options: { fontSize: 16, bold: false, bullet: { type: 'number' } } }, { text: 'two', options: { fontSize: 16, bold: true, breakLine: true } },
        ]);
    });
});
