import * as _ from 'lodash-es';
import { ACCURACY, ACCURACY_OF_GUESS, ERROR, ERROR_OF_AVERAGE, INTERCEPT } from './dataProcessing/models';
import { formatPeriod } from './dataProcessing/periods';
import { MAIN_WORDS } from './dataSummary';
import { isBlank, isIdentifier } from './importData';
import { isRate } from './insights';
import { Field, FieldType, PredictiveModelResult, PredictiveModelType } from './types';

/** What people read. The stored names stay as they are, because saved models hold them. */
export const QUESTIONS: Record<PredictiveModelType, { title: string; about: string; method: string; needs: string }> = {
    [PredictiveModelType.TIME_SERIES_FORECASTING]: { title: 'What comes next?', about: 'Continue a number into the future.', method: 'Time series forecast', needs: 'Needs a column with dates and a column with numbers.' },
    [PredictiveModelType.LINEAR_REGRESSION]: { title: 'What explains a number?', about: 'See which fields go with it, and estimate it from them.', method: 'Linear regression', needs: 'Needs a column with numbers.' },
    [PredictiveModelType.LOGISTIC_REGRESSION]: { title: 'Which of two outcomes?', about: 'Tell apart two values, such as paid and unpaid.', method: 'Logistic regression', needs: 'Needs a column with exactly two values, such as yes and no.' },
};

const MAX_FIELDS = 8;
const MAX_VALUES = 50;

/** A number worth starting with: money or a total before anything that is only an average. */
export const pickNumber = (numbers: Field[]): Field | undefined => {
    const totals = numbers.filter(field => !isRate(field.simpleName) && !isIdentifier(field.simpleName));
    return MAIN_WORDS.map(word => totals.find(field => _.words(field.simpleName).some(own => own.toLowerCase() === word))).find(Boolean) ?? totals[0] ?? numbers[0];
};

/** Fields that can say something: filled, not all the same, and not a name or a number of each row. Dates are left to the forecast. */
export const pickFields = (fields: Field[], rows: Record<string, any>[]): Field[] => fields.filter(field => {
    if (field.type === FieldType.DATETIME || isIdentifier(field.simpleName)) return false;
    const values = new Set<unknown>();
    let filled = 0;
    for (const row of rows) {
        const value = row[field.name];
        if (isBlank(value)) continue;
        filled++;
        if (values.size <= MAX_VALUES) values.add(value);
    }
    return values.size > 1 && filled >= rows.length * 0.8 && (field.type === FieldType.MEASURE || values.size <= Math.min(MAX_VALUES, filled / 2));
}).slice(0, MAX_FIELDS);

/** A number as people say it. Nobody needs the cents of an estimate. */
export const about = (value: number | undefined): string => (Number.isFinite(value) ? value!.toLocaleString(undefined, { maximumSignificantDigits: 3 }) : '-');

const metric = (model: PredictiveModelResult, name: string) => model.performanceMetrics.find(item => item.name === name)?.value;
const outOf100 = (share: number) => Math.round(share * 100);

/** The answer in one sentence, and whether it beats a plain guess. Models saved before have no guess to compare with. */
export const describeAnswer = (model: PredictiveModelResult): { answer: string; verdict: string } => {
    const { targetVariable: target, modelType, outcomes } = model.summary;
    if (modelType === PredictiveModelType.LOGISTIC_REGRESSION) {
        const right = metric(model, ACCURACY) ?? NaN;
        const guess = metric(model, ACCURACY_OF_GUESS) ?? NaN;
        return {
            answer: `Gets ${target} right${outcomes ? ` (${outcomes[0]} or ${outcomes[1]})` : ''} for ${outOf100(right)} of 100 rows.`,
            verdict: `Always giving the most common answer would be right for ${outOf100(guess)}, so ${right > guess + 0.02 ? 'these fields help.' : 'these fields do not help. Try other fields.'}`,
        };
    }

    const error = metric(model, ERROR);
    const guess = metric(model, ERROR_OF_AVERAGE);
    const ratio = error !== undefined && guess ? error / guess : undefined;
    const compare = `Guessing the average every time would be off by about ${about(guess)}, so`;
    const next = model.forecast?.find(point => point.actual === null);
    if (next) {
        const value = `about ${about(next.predicted!)} ${next.label.length > 7 ? 'on' : 'in'} ${formatPeriod(next.label)}`;
        const isWeak = ratio !== undefined && ratio >= 0.9;
        return {
            answer: isWeak ? `The trend puts ${target} at ${value}, but it is usually off by about ${about(error)}.` : `${target} is likely to be ${value}. A forecast like this is usually off by about ${about(error)}.`,
            verdict: ratio === undefined ? '' : `${compare} this is ${ratio <= 0.5 ? 'much better than a guess.' : isWeak ? 'no better than a guess. Do not plan with it.' : 'better than a guess.'}`,
        };
    }
    return {
        answer: `An estimate of ${target} from these fields is usually off by about ${about(error)}.`,
        verdict: ratio === undefined ? '' : `${compare} these fields explain ${ratio <= 0.5 ? 'a lot.' : ratio < 0.9 ? 'some of it.' : 'almost nothing. Try other fields.'}`,
    };
};

/** A linear model worked out for chosen values. A date counts in days. A category that is not given stays at its most common value. */
export const estimate = (model: PredictiveModelResult, values: Record<string, number>): number =>
    _.sumBy(model.coefficients, ({ feature, coefficient }) => coefficient * (feature === INTERCEPT ? 1 : values[feature] ?? 0));

/** What goes with the target, strongest first. `dates` are the fields that count in days. */
export const describeEffects = (model: PredictiveModelResult, dates: Set<string>): { name: string; effect: string; share: number }[] => {
    const { featureVariables, targetVariable, outcomes, modelType, formula } = model.summary;
    const isOutcome = modelType === PredictiveModelType.LOGISTIC_REGRESSION;
    // A model saved earlier names its outcome only in the formula
    const outcome = outcomes?.[1] ?? /^log-odds\((.*?)\) = /.exec(formula)?.[1] ?? 'the second outcome';
    const slopes = new Map(model.coefficients.filter(item => item.feature !== INTERCEPT).map(item => [item.feature, item.coefficient]));
    return _.orderBy(model.featureImportance, 'importance', 'desc').map(({ feature, importance }) => {
        const slope = slopes.get(feature) ?? 0;
        // A category has one line for each value, such as "Region = South"
        const field = featureVariables.includes(feature) ? undefined : featureVariables.find(name => feature.startsWith(`${name} = `));
        const wording = (): string => {
            if (isOutcome) return `${field ? 'Makes' : dates.has(feature) ? 'A later day makes' : 'A higher number makes'} ${outcome} ${slope >= 0 ? 'more' : 'less'} likely${field ? `, compared with the most common ${field}` : ''}`;
            const size = `about ${about(Math.abs(slope))} ${slope >= 0 ? 'more' : 'less'} ${targetVariable}`;
            return field ? `${_.upperFirst(size)} than the most common ${field}` : `For each ${dates.has(feature) ? 'day later' : '1 more'}, ${size}`;
        };
        return { name: field ? `${field}: ${feature.slice(field.length + 3)}` : feature, effect: wording(), share: importance };
    });
};
