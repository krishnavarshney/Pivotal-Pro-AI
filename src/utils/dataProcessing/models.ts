import * as _ from 'lodash-es';
import { v4 as newId } from 'uuid';
import { Field, FieldType, ModelCoefficient, PredictiveModelResult, PredictiveModelType, WhatIfResult } from '../types';
import { formatValue } from './formatting';

type Row = Record<string, any>;

/** Enough for stable coefficients. More rows only make the page slower. */
const MAX_ROWS = 50_000;
/** Points kept for the plots, because results are saved with the workspace. */
const MAX_PLOT_POINTS = 300;
const MAX_CATEGORIES = 8;
const MIN_ROWS = 10;
const INTERCEPT = '(Intercept)';

const sample = <T>(items: T[], max: number): T[] => (items.length <= max ? items : Array.from({ length: max }, (_v, i) => items[Math.floor((i * items.length) / max)]));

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

const errorMetrics = (actual: number[], predicted: number[]) => {
    const r2 = rSquared(actual, predicted);
    const errors = actual.map((value, i) => value - predicted[i]);
    return {
        r2,
        metrics: [
            { name: 'R²', value: r2, interpretation: 'How much of the variation the model explains, on rows it was not trained on. 1 is perfect. 0 or less is no better than always guessing the average.' },
            { name: 'Mean absolute error', value: _.mean(errors.map(Math.abs)), interpretation: 'How far off a prediction is on average, in the unit of the target.' },
            { name: 'RMSE', value: Math.sqrt(_.mean(errors.map(e => e * e))), interpretation: 'Like the mean absolute error, but large misses count more.' },
        ],
    };
};

const strongest = (model: Fit) => _.orderBy(model.importance, ['importance'], ['desc']).slice(0, 3).map(item => `**${item.feature}**`).join(', ');

const toFormula = (coefficients: ModelCoefficient[]) =>
    coefficients.map(({ feature, coefficient }, i) =>
        i === 0 ? formatValue(coefficient, { decimalPlaces: 2 })
            : `${coefficient < 0 ? '-' : '+'} ${formatValue(Math.abs(coefficient), { decimalPlaces: 4 })} * [${feature}]`).join(' ');

const quality = (r2: number) => (r2 >= 0.7 ? 'a good fit' : r2 >= 0.3 ? 'a rough guide, not a precise forecast' : 'too weak to rely on. Try other features');

export const runPredictiveModel = (type: PredictiveModelType, target: Field, features: Field[], rows: Row[]): PredictiveModelResult => {
    if (type === PredictiveModelType.TIME_SERIES_FORECASTING) {
        const dateField = features.find(f => f.type === FieldType.DATETIME);
        if (!dateField) throw new Error('A forecast needs a date field.');
        return runForecast(target, dateField, rows);
    }
    const isLogistic = type === PredictiveModelType.LOGISTIC_REGRESSION;
    const used = sample(rows.filter(row => row[target.name] !== null && row[target.name] !== undefined), MAX_ROWS);
    const columns = buildColumns(used, features);
    if (columns.length === 0) throw new Error('These features have only one value, so they cannot explain anything.');

    const outcomes = isLogistic ? _.uniq(used.map(row => String(row[target.name]))).sort() : [];
    if (isLogistic && outcomes.length !== 2) throw new Error('This model needs a target with exactly two values.');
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

    // Every fifth row is held back, so the score says how the model does on new data
    const canHoldOut = y.length >= 30;
    const pick = <T>(items: T[], isTest: boolean) => (canHoldOut ? items.filter((_v, i) => (i % 5 === 4) === isTest) : items);
    const model = fit(pick(x, false), pick(y, false), columns.map(c => c.label), isLogistic);
    const actual = pick(y, true);
    const predicted = pick(x, true).map(model.predict);

    let performanceMetrics;
    let verdict: string;
    if (isLogistic) {
        const accuracy = _.mean(actual.map((value, i) => Number((predicted[i] >= 0.5 ? 1 : 0) === value)));
        const positives = _.mean(actual);
        const baseline = Math.max(positives, 1 - positives);
        performanceMetrics = [
            { name: 'Accuracy', value: accuracy, interpretation: 'Share of rows it got right, on rows it was not trained on.' },
            { name: 'Accuracy of always guessing the most common value', value: baseline, interpretation: 'The model is only useful if it beats this.' },
        ];
        verdict = `It predicts whether **${target.simpleName}** is **${outcomes[1]}** (rather than ${outcomes[0]}) and is right ${formatValue(accuracy * 100, { decimalPlaces: 0, suffix: '%' })} of the time. ` +
            (accuracy > baseline + 0.02 ? `Always guessing the most common value would be right ${formatValue(baseline * 100, { decimalPlaces: 0, suffix: '%' })} of the time.` : 'That is no better than always guessing the most common value, so do not rely on it.');
    } else {
        const { r2, metrics } = errorMetrics(actual, predicted);
        performanceMetrics = metrics;
        verdict = `The model explains ${formatValue(Math.max(r2, 0) * 100, { decimalPlaces: 0, suffix: '%' })} of the variation in **${target.simpleName}**. That is ${quality(r2)}.`;
    }

    const points = sample(actual.map((value, i) => ({ actual: value, predicted: predicted[i] })), MAX_PLOT_POINTS);
    return {
        id: newId(),
        timestamp: new Date().toISOString(),
        summary: {
            targetVariable: target.simpleName,
            featureVariables: features.map(f => f.simpleName),
            modelType: type,
            aiSummary: `${verdict}\n\nStrongest influences: ${strongest(model)}. This shows what moves together, not what causes what.\n\nBased on ${y.length.toLocaleString()} rows.`,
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
    const points = rows.flatMap(row => {
        const date = row[dateField.name] == null ? null : new Date(row[dateField.name]);
        return date && !Number.isNaN(date.getTime()) && isNumber(row[target.name]) ? [{ date, value: row[target.name] as number }] : [];
    });
    if (points.length === 0) throw new Error('No row has both a date and a value.');
    const times = points.map(p => p.date.getTime());
    const isMonthly = (_.max(times)! - _.min(times)!) / 86_400_000 > 120;
    // Local dates, because that is how the charts show them
    const indexOf = (date: Date) => (isMonthly ? date.getFullYear() * 12 + date.getMonth() : Math.round(new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12).getTime() / 86_400_000));
    const labelOf = (index: number) => {
        if (isMonthly) return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
        return new Date(index * 86_400_000).toISOString().slice(0, 10);
    };
    const totals = new Map<number, number>();
    for (const { date, value } of points) totals.set(indexOf(date), (totals.get(indexOf(date)) || 0) + value);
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
    const { metrics } = errorMetrics(test.map(p => p.value), test.map(p => trial.predict(encode(p.index))));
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
