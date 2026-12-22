import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { AggregationType, FieldType, WidgetState } from '../../utils/types';
import { KpiCard } from './KpiCard';

/** The change line of a card whose sales went from `previous` to `current`: its classes, title and text. */
const line = (previous: number, current: number) => {
    const widget = { shelves: { values: [{ id: 's', name: 's', simpleName: 'Sales', type: FieldType.MEASURE, aggregation: AggregationType.SUM }] } } as unknown as WidgetState;
    const trend = {
        grain: 'quarter' as const, points: [], change: previous === 0 ? null : (current - previous) / Math.abs(previous),
        previous: { period: '2017-Q2', value: previous }, current: { period: '2017-Q3', value: current },
    };
    const html = renderToStaticMarkup(createElement(KpiCard, { data: { type: 'kpi', primaryValue: { value: current, label: '', formatted: String(current) }, trend }, widget }));
    const [, classes, title, content] = /<p class="(text-xs[^"]*)" title="([^"]*)">(.*?)<\/p>/.exec(html)!;
    return { classes, title, shown: content.replace(/<[^>]*>/g, ''), content };
};

it('names the starting value instead of a percentage above 1000', () => {
    const big = line(15.552, 380.468);
    expect(big.shown).toBe('▲ Up from 15.55 in Q3 2017');
    expect(big.content).toContain('<span aria-hidden="true">▲</span>');
    expect(big.classes).toContain('text-green-700');
    expect(big.title).toBe('Q3 2017: 380.47. Q2 2017: 15.55.');
    expect(line(15_900, 200_000).shown).toBe('▲ Up from 15.9K in Q3 2017');
    expect(line(0, 5).shown).toBe('▲ Up from 0 in Q3 2017');
});

it('keeps the percentage up to 1000 and for falls', () => {
    expect(line(10, 110).shown).toBe('▲Up 1,000.0% in Q3 2017');
    expect(line(10, -200).shown).toBe('▼Down 2,100.0% in Q3 2017');
});
