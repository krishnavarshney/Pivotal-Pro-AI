import { describe, expect, it } from 'vitest';
import { Field, FieldType, PredictiveModelType } from '../types';
import { runPredictiveModel, simulateWhatIf } from './models';

const field = (name: string, type: FieldType): Field => ({ name, simpleName: name, type });
/** Repeatable noise between -0.5 and 0.5. */
const noise = (i: number) => ((Math.sin(i * 12.9898) * 43758.5453) % 1) / 2;

const rows = Array.from({ length: 500 }, (_v, i) => {
    const ads = (i * 7) % 50;
    const discount = (i * 3) % 10;
    const region = ['North', 'South', 'North'][i % 3];
    const sales = 100 + 4 * ads - 6 * discount + (region === 'South' ? 30 : 0) + noise(i);
    return { ads, discount, region, sales, won: sales > 170 ? 'yes' : 'no', date: `${2020 + Math.floor(i / 120)}-${String((Math.floor(i / 10) % 12) + 1).padStart(2, '0')}-15` };
});

describe('runPredictiveModel', () => {
    it('finds the coefficients of a linear relationship', () => {
        const features = [field('ads', FieldType.MEASURE), field('discount', FieldType.MEASURE), field('region', FieldType.DIMENSION)];
        const result = runPredictiveModel(PredictiveModelType.LINEAR_REGRESSION, field('sales', FieldType.MEASURE), features, rows);
        const coefficient = (name: string) => result.coefficients.find(c => c.feature === name)!.coefficient;
        expect(coefficient('(Intercept)')).toBeCloseTo(100, 0);
        expect(coefficient('ads')).toBeCloseTo(4, 1);
        expect(coefficient('discount')).toBeCloseTo(-6, 1);
        expect(coefficient('region = South')).toBeCloseTo(30, 0);
        expect(result.performanceMetrics[0].value).toBeGreaterThan(0.99);
    });

    it('predicts one of two outcomes', () => {
        const result = runPredictiveModel(PredictiveModelType.LOGISTIC_REGRESSION, field('won', FieldType.DIMENSION), [field('ads', FieldType.MEASURE), field('discount', FieldType.MEASURE)], rows);
        const [accuracy, baseline] = result.performanceMetrics;
        expect(accuracy.value).toBeGreaterThan(0.85);
        expect(accuracy.value).toBeGreaterThan(baseline.value);
    });

    it('forecasts the months after the last one', () => {
        const months = Array.from({ length: 30 }, (_v, i) => ({ date: new Date(2022, i, 10), sales: 1000 + 50 * i }));
        const { forecast } = runPredictiveModel(PredictiveModelType.TIME_SERIES_FORECASTING, field('sales', FieldType.MEASURE), [field('date', FieldType.DATETIME)], months);
        const next = forecast!.find(p => p.actual === null)!;
        expect(next.label).toBe('2024-07');
        expect(next.predicted).toBeCloseTo(2500, 0);
    });

    it('keeps the first day of a month in its month, also west of London', () => {
        const zone = process.env.TZ;
        process.env.TZ = 'America/New_York';
        const months = Array.from({ length: 12 }, (_v, i) => ({ date: `2025-${String(i + 1).padStart(2, '0')}-01`, sales: 100 + i }));
        const { forecast } = runPredictiveModel(PredictiveModelType.TIME_SERIES_FORECASTING, field('sales', FieldType.MEASURE), [field('date', FieldType.DATETIME)], months);
        if (zone === undefined) delete process.env.TZ;
        else process.env.TZ = zone;
        expect(forecast![0]).toMatchObject({ label: '2025-01', actual: 100 });
        expect(forecast!.find(p => p.actual === null)!.label).toBe('2026-01');
    });

    it('takes rows from every group of a long table that repeats', () => {
        const long = Array.from({ length: 200_000 }, (_v, i) => ({ ads: i % 97, won: i % 10 < 6 ? 'yes' : 'no' }));
        const [, guess] = runPredictiveModel(PredictiveModelType.LOGISTIC_REGRESSION, field('won', FieldType.DIMENSION), [field('ads', FieldType.MEASURE)], long).performanceMetrics;
        expect(guess.value).toBeCloseTo(0.6, 1);
    });

    it('refuses too little data', () => {
        expect(() => runPredictiveModel(PredictiveModelType.LINEAR_REGRESSION, field('sales', FieldType.MEASURE), [field('ads', FieldType.MEASURE)], rows.slice(0, 5))).toThrow('too few');
    });
});

describe('simulateWhatIf', () => {
    it('moves the average by the coefficient times the change', () => {
        const result = simulateWhatIf(rows, 'sales', [{ name: 'ads', label: 'ads', multiplier: 1.1 }, { name: 'discount', label: 'discount', multiplier: 1 }]);
        // The average of ads is 24.5, so 10% more adds 2.45 * 4
        expect(result.predictedValue - result.baseline).toBeCloseTo(9.8, 0);
        expect(result.confidenceInterval[0]).toBeLessThan(result.predictedValue);
    });
});
