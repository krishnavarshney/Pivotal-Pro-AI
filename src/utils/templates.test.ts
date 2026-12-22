import { expect, it } from 'vitest';
import { DASHBOARD_TEMPLATES } from './constants';
import { countFit, extractTemplate, fillTemplate, suggestMappings } from './templates';
import { AggregationType, ChartType, DashboardPage, Field, FieldType, Template } from './types';

const field = (name: string, type: FieldType): Field => ({ name: `orders.csv.${name}`, simpleName: name, type });
const fields = [field('Order Date', FieldType.DATETIME), field('Region', FieldType.DIMENSION), field('Sales', FieldType.MEASURE), field('Profit', FieldType.MEASURE)];

it('guesses fields by name and leaves out what is missing', () => {
    const template = DASHBOARD_TEMPLATES.find(t => t.name === 'Weekly Sales Review')!;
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

it('counts the charts that fit by name, not the ones filled with any number column', () => {
    const template = DASHBOARD_TEMPLATES.find(t => t.name === 'Weekly Sales Review')!;
    // Sales, Profit, Sales Trend and Sales by Region. No category, customer or product column.
    expect(countFit(template, fields)).toEqual({ fits: 4, total: 7 });

    const unrelated = [field('Weight', FieldType.MEASURE), field('Height', FieldType.MEASURE)];
    expect(fillTemplate(template.page, suggestMappings(template, unrelated), unrelated).widgets).toHaveLength(2);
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
