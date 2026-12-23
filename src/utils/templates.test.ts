import { expect, it } from 'vitest';
import { DASHBOARD_TEMPLATES } from './constants';
import { countFit, extractTemplate, fillTemplate, suggestMappings } from './templates';
import { AggregationType, ChartType, DashboardPage, Field, FieldType, Template } from './types';

const field = (name: string, type: FieldType): Field => ({ name: `orders.csv.${name}`, simpleName: name, type });
const fields = [field('Order Date', FieldType.DATETIME), field('Region', FieldType.DIMENSION), field('Sales', FieldType.MEASURE), field('Profit', FieldType.MEASURE)];

it('guesses fields by name and leaves out what is missing', () => {
    const template = DASHBOARD_TEMPLATES.find(t => t.name === 'Weekly sales review')!;
    const mappings = suggestMappings(template, fields);
    expect(mappings.get('sales')).toBe('orders.csv.Sales');
    expect(mappings.get('region')).toBe('orders.csv.Region');
    expect(mappings.has('customer_name')).toBe(false);

    const { widgets } = fillTemplate(template.page, mappings, fields);
    expect(widgets!.length).toBeGreaterThan(0);
    expect(widgets!.length).toBeLessThan(template.page.widgets!.length);
    expect(JSON.stringify(widgets)).not.toContain('{{');
});

it('turns a page into a template and back', () => {
    const pill = { id: 'p', name: fields[2].name, simpleName: 'Sales', type: FieldType.MEASURE, aggregation: AggregationType.SUM };
    const page = { id: '1', name: 'Mine', layouts: {}, widgets: [{ id: 'w', title: 'Total', chartType: ChartType.KPI, shelves: { values: [pill] } }] } as unknown as DashboardPage;
    const template = extractTemplate(page) as Template;
    expect(fillTemplate(template.page, new Map([[fields[2].name, fields[3].name]]), fields).widgets![0].shelves.values![0]).toMatchObject({ name: fields[3].name, simpleName: 'Profit' });
});

it('fills and counts only the charts whose fields match by name', () => {
    const template = DASHBOARD_TEMPLATES.find(t => t.name === 'Weekly sales review')!;
    // Sales, Profit, Sales trend and Sales by Region. No category, customer or product column.
    expect(countFit(template, fields)).toEqual({ fits: 4, total: 7 });

    const unrelated = [field('Weight', FieldType.MEASURE), field('Height', FieldType.MEASURE)];
    // No number column stands in for Sales or Profit
    expect(suggestMappings(template, unrelated).size).toBe(0);
    expect(fillTemplate(template.page, suggestMappings(template, unrelated), unrelated).widgets!.filter(w => w.shelves.values?.length)).toEqual([]);
    expect(countFit(template, unrelated)).toEqual({ fits: 0, total: 7 });
    expect(countFit(DASHBOARD_TEMPLATES[0], fields)).toEqual({ fits: 0, total: 0 });
});

it('opens a saved template with old keys, and fits it to the data it was made from', () => {
    const column = field('\u092c\u093f\u0915\u094d\u0930\u0940', FieldType.MEASURE);
    const pill = { id: 'p', name: column.name, simpleName: column.simpleName, type: column.type, aggregation: AggregationType.SUM };
    const page = { id: '1', name: 'Mine', layouts: {}, widgets: [{ id: 'w', title: 'Total', chartType: ChartType.KPI, shelves: { values: [pill] } }] } as unknown as DashboardPage;
    const saved = { id: 't', name: 'Mine', description: '', category: 'Custom', rating: 0, tags: ['Custom'], includedWidgets: ['Total'], ...extractTemplate(page) } as Template;
    expect(countFit(saved, [column])).toEqual({ fits: 1, total: 1 });
});

const sample = [
    ...['Order ID', 'Customer Name', 'Region', 'Category', 'Product Name'].map(n => field(n, FieldType.DIMENSION)),
    field('Order Date', FieldType.DATETIME), field('Sales', FieldType.MEASURE), field('Profit', FieldType.MEASURE),
];
const byName = (name: string) => DASHBOARD_TEMPLATES.find(t => t.name === name)!;

it('does not count a shared word such as "ID" or "name" as a fit', () => {
    expect(countFit(byName('HR analytics'), sample)).toEqual({ fits: 0, total: 7 });
    expect(countFit(byName('Operations KPIs'), sample)).toEqual({ fits: 0, total: 7 });
    expect(countFit(byName('Weekly sales review'), sample)).toEqual({ fits: 7, total: 7 });
    expect(suggestMappings(byName('HR analytics'), sample).has('employee_id')).toBe(false);
});

it('matches a plain date or amount column', () => {
    const plain = [field('Date', FieldType.DATETIME), field('Amount', FieldType.MEASURE)];
    expect(suggestMappings(byName('HR analytics'), plain).get('start_date')).toBe('orders.csv.Date');
    expect(suggestMappings(byName('Financial health overview'), plain).get('amount')).toBe('orders.csv.Amount');
    expect(suggestMappings(byName('Weekly sales review'), plain).has('sales')).toBe(false);
});

it('ignores the table name in the fields of a saved page', () => {
    const saved = { requiredFields: [{ id: 'sales data.csv.Region', displayName: 'Region', type: FieldType.DIMENSION }] } as Template;
    expect(suggestMappings(saved, [field('Sales Channel', FieldType.DIMENSION)]).size).toBe(0);
});

it('leaves section headers and filter controls out of the count', () => {
    const page = byName('Weekly sales review').page;
    const extra = [{ id: 'h', title: 'Heading', displayMode: 'section', shelves: {} }, { id: 'c', title: 'Region', chartType: ChartType.CONTROL, shelves: {} }];
    const template = { ...byName('Weekly sales review'), page: { ...page, widgets: [...extra, page.widgets![0]] as DashboardPage['widgets'] } };
    expect(countFit(template, [field('Weight', FieldType.MEASURE)])).toEqual({ fits: 0, total: 1 });
});

it('only takes a date column for a date field', () => {
    const undated = sample.filter(f => f.type !== FieldType.DATETIME);
    expect(suggestMappings(byName('Weekly sales review'), undated).has('date')).toBe(false);
    // Every chart but Sales trend
    expect(countFit(byName('Weekly sales review'), undated)).toEqual({ fits: 6, total: 7 });
});
