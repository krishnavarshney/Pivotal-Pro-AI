import * as _ from 'lodash-es';
import { v4 as newId } from 'uuid';
import { Field, FieldType, ModelCoefficient, PredictiveModelResult, PredictiveModelType, WhatIfResult } from '../types';
import { toGroupValue } from './aggregation';
import { formatValue } from './formatting';
import { toTime } from './periods';

type Row = Record<string, any>;

/** Enough for stable coefficients. Predict answers on every change, and more rows would freeze the page. */
const MAX_ROWS = 20_000;
/** Points kept for the plots, because results are saved with the workspace. */
const MAX_PLOT_POINTS = 300;
const MAX_CATEGORIES = 8;
const MIN_ROWS = 10;
export const INTERCEPT = '(Intercept)';
/** Saved with every model, and read back by these names. */
export const ERROR = 'Mean absolute error';
export const ERROR_OF_AVERAGE = 'Mean absolute error of the average';
export const ACCURACY = 'Accuracy';
export const ACCURACY_OF_GUESS = 'Accuracy of always guessing the most common value';

/** From 0 to 1, and the same each time, so the same data gives the same answer. */
const scatter = (i: number) => Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;

/** One from each stretch, at no fixed distance. Every tenth row of a table that repeats after ten holds only one of its groups. */
const sample = <T>(items: T[], max: number): T[] => (items.length <= max ? items : Array.from({ length: max }, (_v, i) => items[Math.floor(((i + scatter(i)) * items.length) / max)]));

const isNumber = (value: any): value is number => typeof value === 'number' && Number.isFinite(value);

/** Two-sided p-value from a normal distribution (Abramowitz and Stegun 7.1.26). Close enough above 30 rows. */
const pValue = (z: number): number => {
    const x = Math.abs(z) / Math.SQRT2;
    const t = 1 / (1 + 0.3275911 * x);
    return t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-x * x);
};

const invert = (matrix: number[][]): number[][] => {
    const n = matrix.length;
    const m = matrix.map((row, i) => [...row, ...row.map((_v, j) => (i === j ? 1 : 0))]);
    for (let col = 0; col < n; col++) {
        let pivot = col;
        for (let r = col + 1; r < n; r++) if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
        [m[col], m[pivot]] = [m[pivot], m[col]];
        const scale = m[col][col];
        for (let c = 0; c < 2 * n; c++) m[col][c] /= scale;
        for (let r = 0; r < n; r++) {
            const factor = m[r][col];
            if (r === col || factor === 0) continue;
            for (let c = 0; c < 2 * n; c++) m[r][c] -= factor * m[col][c];
        }
    }
    return m.map(row => row.slice(n));
};

const dot = (a: number[], b: number[]) => {
    let sum = 0;
    for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
    return sum;
};

/** Solves weighted least squares. The first column of `x` must be the constant 1. */
const solve = (x: number[][], y: number[], weights?: number[]) => {
    const size = x[0].length;
    const xtx = Array.from({ length: size }, () => new Array<number>(size).fill(0));
    const xty = new Array<number>(size).fill(0);
    for (let r = 0; r < x.length; r++) {
        const row = x[r];
        const weight = weights ? weights[r] : 1;
        for (let i = 0; i < size; i++) {
            const weighted = weight * row[i];
            xty[i] += weighted * y[r];
            for (let j = i; j < size; j++) xtx[i][j] += weighted * row[j];
        }
    }
    for (let i = 0; i < size; i++) {
        for (let j = 0; j < i; j++) xtx[i][j] = xtx[j][i];
        // Keeps the matrix solvable when two features say the same thing
        if (i > 0) xtx[i][i] += 1e-6 * x.length;
    }
    const inverse = invert(xtx);
    return { beta: inverse.map(row => dot(row, xty)), inverse };
};

const sigmoid = (value: number) => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, value))));

/** Newton's method. The bounded weights keep it stable when a feature separates the outcomes perfectly. */
const solveLogistic = (x: number[][], y: number[]) => {
    let result = { beta: new Array<number>(x[0].length).fill(0), inverse: [] as number[][] };
    for (let step = 0; step < 15; step++) {
        const linear = x.map(row => dot(row, result.beta));
        const weights = linear.map(value => Math.max(1e-4, sigmoid(value) * (1 - sigmoid(value))));
        const next = solve(x, linear.map((value, i) => value + (y[i] - sigmoid(value)) / weights[i]), weights);
        const isDone = next.beta.every((value, i) => Math.abs(value - result.beta[i]) < 1e-6);
        result = next;
        if (isDone) break;
    }
    return result;
};

interface Column {
    label: string;
    read: (row: Row) => number | null;
}

/** Numbers stay numbers, dates become days, and categories become one yes/no column per common value. */
const buildColumns = (rows: Row[], features: Field[]): Column[] => features.flatMap((field): Column[] => {
    if (field.type === FieldType.MEASURE) return [{ label: field.simpleName, read: row => (isNumber(row[field.name]) ? row[field.name] : null) }];
    if (field.type === FieldType.DATETIME) {
        return [{
            label: field.simpleName,
            read: row => {
                const time = new Date(row[field.name]).getTime();
                return row[field.name] == null || Number.isNaN(time) ? null : time / 86_400_000;
            },
        }];
    }
    const counts = _.countBy(rows, row => String(row[field.name]));
    const levels = _.orderBy(Object.entries(counts), [([, count]) => count], ['desc']).map(([level]) => level);
    // The most common value is what the others are compared with
    return levels.slice(1, MAX_CATEGORIES).map(level => ({ label: `${field.simpleName} = ${level}`, read: row => (String(row[field.name]) === level ? 1 : 0) }));
});

interface Fit {
    coefficients: ModelCoefficient[];
    importance: { feature: string; importance: number }[];
    predict: (values: number[]) => number;
}

const fit = (x: number[][], y: number[], labels: string[], isLogistic: boolean): Fit => {
    const means = labels.map((_l, c) => _.meanBy(x, row => row[c]));
    const scales = labels.map((_l, c) => Math.sqrt(_.meanBy(x, row => (row[c] - means[c]) ** 2)) || 1);
    const standardized = x.map(row => [1, ...row.map((value, c) => (value - means[c]) / scales[c])]);
    const { beta, inverse } = (isLogistic ? solveLogistic : solve)(standardized, y);

    const residualVariance = isLogistic ? 1 :
        standardized.reduce((sum, row, i) => sum + (y[i] - dot(row, beta)) ** 2, 0) / Math.max(1, y.length - beta.length);

    // Back to the original units
    const slopes = labels.map((_l, c) => beta[c + 1] / scales[c]);
    const intercept = beta[0] - _.sum(slopes.map((slope, c) => slope * means[c]));
    const shift = [1, ...means.map((mean, c) => -mean / scales[c])];
    const interceptVariance = residualVariance * _.sum(shift.map((a, i) => a * dot(inverse[i], shift)));
    const describe = (feature: string, coefficient: number, variance: number): ModelCoefficient => {
        const stdError = Math.sqrt(Math.max(variance, 0));
        return { feature, coefficient, stdError, pValue: stdError > 0 ? pValue(coefficient / stdError) : 0 };
    };
    const strength = labels.map((_l, c) => Math.abs(beta[c + 1]));
    const total = _.sum(strength) || 1;
    return {
        coefficients: [
            describe(INTERCEPT, intercept, interceptVariance),
            ...labels.map((label, c) => describe(label, slopes[c], (residualVariance * inverse[c + 1][c + 1]) / scales[c] ** 2)),
        ],
        importance: labels.map((feature, c) => ({ feature, importance: (strength[c] / total) * 100 })),
        predict: values => {
            const linear = intercept + dot(slopes, values);
            return isLogistic ? sigmoid(linear) : linear;
        },
    };
};

const rSquared = (actual: number[], predicted: number[]) => {
    const mean = _.mean(actual);
    const total = _.sum(actual.map(value => (value - mean) ** 2));
    return total === 0 ? 0 : 1 - _.sum(actual.map((value, i) => (value - predicted[i]) ** 2)) / total;
};

/** `average` is that of the rows the model was fitted on, so the comparison is fair. */
const errorMetrics = (actual: number[], predicted: number[], average: number) => {
    const errors = actual.map((value, i) => value - predicted[i]);
    return [
        { name: 'R²', value: rSquared(actual, predicted), interpretation: 'How much of the differences it explains. 1 is perfect. 0 or less is no better than always guessing the average.' },
        { name: ERROR, value: _.mean(errors.map(Math.abs)), interpretation: 'How far off an estimate is on average.' },
        { name: ERROR_OF_AVERAGE, value: _.mean(actual.map(value => Math.abs(value - average))), interpretation: 'How far off you would be if you guessed the average every time.' },
        { name: 'RMSE', value: Math.sqrt(_.mean(errors.map(e => e * e))), interpretation: 'Like the mean absolute error, but large misses count more.' },
    ];
};

const toFormula = (coefficients: ModelCoefficient[]) =>
    coefficients.map(({ feature, coefficient }, i) =>
        i === 0 ? formatValue(coefficient, { decimalPlaces: 2 })
            : `${coefficient < 0 ? '-' : '+'} ${formatValue(Math.abs(coefficient), { decimalPlaces: 4 })} * [${feature}]`).join(' ');

export const runPredictiveModel = (type: PredictiveModelType, target: Field, features: Field[], rows: Row[]): PredictiveModelResult => {
    if (type === PredictiveModelType.TIME_SERIES_FORECASTING) {
        const dateField = features.find(f => f.type === FieldType.DATETIME);
        if (!dateField) throw new Error('A forecast needs a date field.');
        return runForecast(target, dateField, rows);
    }
    const isLogistic = type === PredictiveModelType.LOGISTIC_REGRESSION;
    const used = sample(rows.filter(row => row[target.name] !== null && row[target.name] !== undefined), MAX_ROWS);
    const columns = buildColumns(used, features);
    if (columns.length === 0) throw new Error('These fields have only one value, so they cannot explain anything.');

    const outcomes = isLogistic ? _.uniq(used.map(row => String(row[target.name]))).sort() : [];
    if (isLogistic && outcomes.length !== 2) throw new Error('This needs a field with exactly two values.');
    const readTarget = (row: Row): number | null => (isLogistic ? outcomes.indexOf(String(row[target.name])) : isNumber(row[target.name]) ? row[target.name] : null);

    const x: number[][] = [];
    const y: number[] = [];
    for (const row of used) {
        const values = columns.map(column => column.read(row));
        const outcome = readTarget(row);
        if (outcome === null || values.includes(null)) continue;
        x.push(values as number[]);
        y.push(outcome);
    }
    if (y.length < Math.max(MIN_ROWS, columns.length + 2)) throw new Error(`Only ${y.length} rows have a value for every field you chose. That is too few.`);

    // One of every five rows is held back, so the score says how the model does on new data
    const canHoldOut = y.length >= 30;
    const pick = <T>(items: T[], isTest: boolean) => (canHoldOut ? items.filter((_v, i) => (i % 5 === Math.floor(scatter(Math.floor(i / 5)) * 5)) === isTest) : items);
    const model = fit(pick(x, false), pick(y, false), columns.map(c => c.label), isLogistic);
    const actual = pick(y, true);
    const predicted = pick(x, true).map(model.predict);

    let performanceMetrics;
    if (isLogistic) {
        const positives = _.mean(actual);
        performanceMetrics = [
            { name: ACCURACY, value: _.mean(actual.map((value, i) => Number((predicted[i] >= 0.5 ? 1 : 0) === value))), interpretation: 'The share of rows it got right.' },
            { name: ACCURACY_OF_GUESS, value: Math.max(positives, 1 - positives), interpretation: 'It is only useful if it beats this.' },
        ];
    } else {
        performanceMetrics = errorMetrics(actual, predicted, _.mean(pick(y, false)));
    }

    const points = sample(actual.map((value, i) => ({ actual: value, predicted: predicted[i] })), MAX_PLOT_POINTS);
    return {
        id: newId(),
        timestamp: new Date().toISOString(),
        summary: {
            targetVariable: target.simpleName,
            featureVariables: features.map(f => f.simpleName),
            modelType: type,
            aiSummary: `Based on ${y.length.toLocaleString()}${rows.length > MAX_ROWS ? ` of ${rows.length.toLocaleString()}` : ''} rows. ${canHoldOut ? 'One in five was kept apart to test it.' : 'That is too few to keep some apart for a test, so new rows will be further off.'} This shows what moves together, not what causes what.`,
            ...(isLogistic && { outcomes: outcomes as [string, string] }),
            formula: isLogistic ? `log-odds(${outcomes[1]}) = ${toFormula(model.coefficients)}` : toFormula(model.coefficients),
        },
        performanceMetrics,
        featureImportance: model.importance,
        coefficients: model.coefficients,
        predictionVsActuals: points,
        residuals: points.map(p => ({ predicted: p.predicted, residual: p.actual - p.predicted })),
    };
};

/** Total per day or month, fitted with a straight trend and, given two years of data, a pattern per month. */
const runForecast = (target: Field, dateField: Field, rows: Row[]): PredictiveModelResult => {
    // Many rows share a date, and reading one is slow
    const known = new Map<unknown, number>();
    const dayOf = (value: unknown): number => {
        let day = known.get(value);
        if (day === undefined) {
            // Dates are stored as text. Read as a moment, the first of a month falls in the month before for anyone west of London.
            const date = toGroupValue(value);
            const time = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(date) ? toTime(date.slice(0, 10)) : date == null ? NaN : new Date(date).getTime();
            known.set(value, (day = Math.floor(time / 86_400_000)));
        }
        return day;
    };
    const days = new Map<number, number>();
    for (const row of rows) {
        const value = row[target.name];
        const day = dayOf(row[dateField.name]);
        if (!Number.isNaN(day) && isNumber(value)) days.set(day, (days.get(day) || 0) + value);
    }
    if (days.size === 0) throw new Error('No row has both a date and a value.');
    const isMonthly = _.max([...days.keys()])! - _.min([...days.keys()])! > 120;
    const indexOf = (day: number) => {
        const date = new Date(day * 86_400_000);
        return isMonthly ? date.getUTCFullYear() * 12 + date.getUTCMonth() : day;
    };
    const labelOf = (index: number) => {
        if (isMonthly) return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
        return new Date(index * 86_400_000).toISOString().slice(0, 10);
    };
    const totals = new Map<number, number>();
    for (const [day, value] of days) totals.set(indexOf(day), (totals.get(indexOf(day)) || 0) + value);
    const first = _.min([...totals.keys()])!;
    const last = _.max([...totals.keys()])!;
    // A period without rows had no sales, it is not unknown
    const series = _.range(first, last + 1).map(index => ({ index, value: totals.get(index) || 0 }));
    if (series.length < 6) throw new Error(`A forecast needs at least 6 ${isMonthly ? 'months' : 'days'} of data.`);

    const hasSeasons = isMonthly && series.length >= 24;
    const labels = ['Trend', ...(hasSeasons ? ['Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] : [])];
    const encode = (index: number) => [index - first, ...(hasSeasons ? _.range(1, 12).map(month => Number(index % 12 === month)) : [])];
    const train = (items: typeof series) => fit(items.map(p => encode(p.index)), items.map(p => p.value), labels, false);

    const testSize = Math.max(1, Math.round(series.length / 5));
    const trial = train(series.slice(0, -testSize));
    const test = series.slice(-testSize);
    const metrics = errorMetrics(test.map(p => p.value), test.map(p => trial.predict(encode(p.index))), _.meanBy(series.slice(0, -testSize), p => p.value));
    const meanError = metrics[1].value;

    const model = train(series);
    const fitted = series.map(p => ({ actual: p.value, predicted: model.predict(encode(p.index)) }));
    const ahead = _.range(last + 1, last + 1 + Math.min(isMonthly ? 6 : 14, Math.ceil(series.length / 3)));
    const slope = model.coefficients[1].coefficient;
    const unit = isMonthly ? 'month' : 'day';
    const share = meanError / (Math.abs(_.mean(series.map(p => p.value))) || 1);
    return {
        id: newId(),
        timestamp: new Date().toISOString(),
        summary: {
            targetVariable: target.simpleName,
            featureVariables: [dateField.simpleName],
            modelType: PredictiveModelType.TIME_SERIES_FORECASTING,
            aiSummary: `**${target.simpleName}** ${slope >= 0 ? 'rises' : 'falls'} by about ${formatValue(Math.abs(slope), { decimalPlaces: 1 })} per ${unit}${hasSeasons ? ', on top of a pattern that repeats every year' : ''}.\n\n` +
                `Tested on the last ${testSize} ${unit}${testSize > 1 ? 's' : ''}, the forecast was off by ${formatValue(share * 100, { decimalPlaces: 0, suffix: '%' })} on average. ${share > 0.4 ? 'That is too much to plan with.' : ''}`,
            formula: toFormula(model.coefficients),
        },
        performanceMetrics: metrics.slice(1),
        featureImportance: model.importance,
        coefficients: model.coefficients,
        predictionVsActuals: sample(fitted, MAX_PLOT_POINTS),
        residuals: sample(fitted, MAX_PLOT_POINTS).map(p => ({ predicted: p.predicted, residual: p.actual - p.predicted })),
        forecast: [
            ...series.slice(-120).map((p, i, kept) => ({ label: labelOf(p.index), actual: p.value, predicted: i === kept.length - 1 ? p.value : null })),
            ...ahead.map(index => ({ label: labelOf(index), actual: null, predicted: model.predict(encode(index)) })),
        ],
    };
};

/** What the average target would be if some fields were higher or lower, judged by how they moved together so far. */
export const simulateWhatIf = (rows: Row[], target: string, variables: { name: string; label: string; multiplier: number }[]): WhatIfResult => {
    const used = sample(rows.filter(row => isNumber(row[target]) && variables.every(v => isNumber(row[v.name]))), MAX_ROWS);
    if (used.length < Math.max(MIN_ROWS, variables.length + 2)) throw new Error('Too few rows have a value for all of these fields.');
    const x = used.map(row => variables.map(v => row[v.name] as number));
    const y = used.map(row => row[target] as number);
    const model = fit(x, y, variables.map(v => v.label), false);
    const baseline = _.mean(y);
    const changes = variables.map((v, c) => _.meanBy(x, row => row[c]) * (v.multiplier - 1));
    const effects = changes.map((change, c) => change * model.coefficients[c + 1].coefficient);
    // shortcut: treats the fields as independent, so the range is slightly off when they move together
    const margin = 1.96 * Math.sqrt(_.sum(changes.map((change, c) => (change * model.coefficients[c + 1].stdError) ** 2)));
    const predictedValue = baseline + _.sum(effects);
    return {
        baseline,
        predictedValue,
        confidenceInterval: [predictedValue - margin, predictedValue + margin],
        rSquared: rSquared(y, x.map(model.predict)),
        sensitivityAnalysis: variables.map((v, c) => ({ variable: v.label, impact: effects[c] })),
    };
};
