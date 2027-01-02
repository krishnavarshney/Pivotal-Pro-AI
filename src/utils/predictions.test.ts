import { describe, expect, it } from 'vitest';
import { runPredictiveModel } from './dataProcessing/models';
import { describeAnswer, estimate, describeEffects, pickFields, pickNumber } from './predictions';
import { Field, FieldType, PredictiveModelResult, PredictiveModelType } from './types';

const field = (name: string, type = FieldType.MEASURE): Field => ({ name, simpleName: name, type });
const rows = Array.from({ length: 200 }, (_v, i) => {
    const units = (i * 7) % 50;
    const region = i % 3 === 1 ? 'South' : 'North';
    return { 'Order ID': `A${i}`, note: `note ${i}`, same: 'x', empty: i % 2 ? 1 : null, units, region, revenue: 10 + 4 * units + (region === 'South' ? 30 : 0), late: units > 30 ? 'yes' : 'no' };
});
const dims = (...names: string[]) => names.map(name => field(name, FieldType.DIMENSION));

describe('the prepared question', () => {
    it('starts with money, and leaves out fields that say nothing', () => {
        expect(pickNumber([field('Unit price'), field('Units'), field('Revenue')])?.name).toBe('Revenue');
        expect(pickNumber([field('Rating'), field('Visits')])?.name).toBe('Visits');
        const picked = pickFields([...dims('Order ID', 'note', 'same', 'region'), field('empty'), field('units')], rows);
        expect(picked.map(f => f.name)).toEqual(['region', 'units']);
    });
});

describe('the answer in words', () => {
    it('compares an estimate with guessing the average', () => {
        const model = runPredictiveModel(PredictiveModelType.LINEAR_REGRESSION, field('revenue'), [field('units'), ...dims('region')], rows);
        expect(describeAnswer(model)).toEqual({ answer: expect.stringContaining('An estimate of revenue'), verdict: expect.stringContaining('explain a lot') });
        expect(describeEffects(model, new Set()).map(({ name, effect }) => [name, effect])).toEqual([
            ['units', 'For each 1 more, about 4 more revenue'],
            ['region: South', 'About 30 more revenue than the most common region'],
        ]);
    });

    it('names both outcomes, and says which one a field makes more likely', () => {
        const model = runPredictiveModel(PredictiveModelType.LOGISTIC_REGRESSION, field('late', FieldType.DIMENSION), [field('units')], rows);
        expect(describeAnswer(model).answer).toContain('Gets late right (no or yes) for');
        expect(describeEffects(model, new Set())[0].effect).toBe('A higher number makes yes more likely');
        const old = { ...model, summary: { ...model.summary, outcomes: undefined } };
        expect(describeAnswer(old).answer).toMatch(/^Gets late right for/);
        expect(describeEffects(old, new Set())[0].effect).toBe('A higher number makes yes more likely');
    });

    it('does not call a forecast likely when guessing does as well', () => {
        const months = [90, 10, 80, 20, 95, 5, 85, 15, 90, 12].map((sales, i) => ({ date: `2024-${String(i + 1).padStart(2, '0')}-01`, sales }));
        const model = runPredictiveModel(PredictiveModelType.TIME_SERIES_FORECASTING, field('sales'), [field('date', FieldType.DATETIME)], months);
        const { answer, verdict } = describeAnswer(model);
        expect(answer).toMatch(/^The trend puts sales at about .* in Nov 2024, but/);
        expect(verdict).toContain('no better than a guess');
    });

    it('counts a date in days when it works out an estimate', () => {
        const days = Array.from({ length: 200 }, (_v, i) => ({ day: new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10), ads: (i * 7) % 20, sales: 100 + 2 * i + 5 * ((i * 7) % 20) }));
        const model = runPredictiveModel(PredictiveModelType.LINEAR_REGRESSION, field('sales'), [field('ads'), field('day', FieldType.DATETIME)], days);
        const last = Date.UTC(2024, 0, 200) / 86_400_000;
        expect(estimate(model, { ads: 10, day: last })).toBeCloseTo(100 + 2 * 199 + 50, 0);
    });

    it('reads a model saved before there was a guess to compare with', () => {
        const model = { summary: { targetVariable: 'sales', featureVariables: ['ads'], modelType: PredictiveModelType.LINEAR_REGRESSION }, performanceMetrics: [{ name: 'Mean absolute error', value: 12.345 }] } as unknown as PredictiveModelResult;
        expect(describeAnswer(model)).toEqual({ answer: 'An estimate of sales from these fields is usually off by about 12.3.', verdict: '' });
    });
});
