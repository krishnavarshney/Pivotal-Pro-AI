import * as _ from 'lodash-es';
import { DashboardPage, DataSource, PredictiveModelResult, Transformation, TransformationType, WidgetState } from '../types';
import { Dataset } from './blending';
import { renameInFormula } from './formulaEngine';
import { columnsToTurn, namesAddedBy } from './transformations';
import { generateTitle } from './widgetProcessor';

/** Old name to new name. */
export type Renames = Map<string, string>;

/** Where each field at the end of the steps comes from: a column of the source, or the step that made it. */
const findOrigins = (source: DataSource, steps: Transformation[]): Map<string, string> => {
    const origins = new Map([...source.fields.dimensions, ...source.fields.measures].map(field => [field.name, `column ${field.name}`]));
    for (const { id, type, payload } of steps) {
        if (type === TransformationType.RENAME_FIELD) {
            const origin = origins.get(payload.oldName);
            if (origin === undefined) continue;
            origins.delete(payload.oldName);
            origins.set(payload.newName, origin);
            continue;
        }
        namesAddedBy(type, payload).forEach((name, i) => { if (!origins.has(name)) origins.set(name, `step ${id} ${i}`); });
        if (type === TransformationType.DELETE_FIELD) origins.delete(payload.name);
        if (type === TransformationType.MERGE_COLUMNS && payload.deleteOriginals) payload.columnsToMerge.forEach((name: string) => origins.delete(name));
        if (type === TransformationType.UNPIVOT) columnsToTurn(payload, [...origins.keys()]).forEach(name => origins.delete(name));
    }
    return origins;
};

/** The fields that are the same column under another name, whether a rename was added, removed or moved. */
export const findRenames = (source: DataSource, before: Transformation[], after: Transformation[]): Renames => {
    const nameNow = new Map(Array.from(findOrigins(source, after), ([name, origin]) => [origin, name]));
    const renames: Renames = new Map();
    for (const [name, origin] of findOrigins(source, before)) {
        const now = nameNow.get(origin);
        if (now !== undefined && now !== name) renames.set(name, now);
    }
    return renames;
};

export const invert = (renames: Renames): Renames => new Map(Array.from(renames, ([from, to]) => [to, from]));

/** Rows and widgets know a field as `source.field`. */
export const withSourceName = (renames: Renames, sourceName: string): Renames =>
    new Map(Array.from(renames, ([from, to]) => [`${sourceName}.${from}`, `${sourceName}.${to}`]));

/** Steps that use a field, once an earlier step gives it another name. */
const renameInSteps = (steps: Transformation[], from: string, to: string): Transformation[] => {
    const swap = (name: string) => (name === from ? to : name);
    let isGone = false;
    return steps.map(step => {
        if (isGone) return step;
        const { type, payload } = step;
        switch (type) {
            case TransformationType.RENAME_FIELD:
                isGone = payload.oldName === from;
                return { ...step, payload: { ...payload, oldName: swap(payload.oldName) } };
            case TransformationType.DELETE_FIELD:
                isGone = payload.name === from;
                return { ...step, payload: { ...payload, name: swap(payload.name) } };
            case TransformationType.CHANGE_TYPE:
                return { ...step, payload: { ...payload, name: swap(payload.name) } };
            case TransformationType.CREATE_CALCULATED_FIELD:
                return { ...step, payload: { ...payload, formula: renameInFormula(payload.formula, from, to) } };
            case TransformationType.CREATE_CATEGORICAL_COLUMN:
                return { ...step, payload: { ...payload, rules: payload.rules.map((rule: any) => ({ ...rule, sourceField: swap(rule.sourceField) })) } };
            case TransformationType.MERGE_COLUMNS:
                isGone = payload.deleteOriginals && payload.columnsToMerge.includes(from);
                return { ...step, payload: { ...payload, columnsToMerge: payload.columnsToMerge.map(swap) } };
            case TransformationType.UNPIVOT:
                isGone = payload.columns.includes(from);
                return { ...step, payload: { ...payload, columns: payload.columns.map(swap) } };
            case TransformationType.REMOVE_DUPLICATES:
                return step;
            default:
                return { ...step, payload: { ...payload, fieldName: swap(payload.fieldName) } };
        }
    });
};

/** Fields that are there again once a step is gone. */
const namesFreedBy = ({ type, payload }: Transformation): string[] => {
    if (type === TransformationType.RENAME_FIELD) return [payload.oldName];
    if (type === TransformationType.DELETE_FIELD) return [payload.name];
    if (type === TransformationType.UNPIVOT) return payload.columns;
    return type === TransformationType.MERGE_COLUMNS && payload.deleteOriginals ? payload.columnsToMerge : [];
};

/** Takes a step out. Without a rename the field has its old name again, so the steps after it use that one. */
export const withoutStep = (steps: Transformation[], id: string): { steps: Transformation[]; nameTaken?: string } => {
    const index = steps.findIndex(step => step.id === id);
    if (index === -1) return { steps };
    const step = steps[index];
    const later = steps.slice(index + 1);
    const added = later.flatMap(({ type, payload }) => namesAddedBy(type, payload));
    const nameTaken = namesFreedBy(step).find(name => added.includes(name));
    if (nameTaken !== undefined) return { steps, nameTaken };
    const { oldName, newName } = step.payload;
    return { steps: [...steps.slice(0, index), ...(step.type === TransformationType.RENAME_FIELD ? renameInSteps(later, newName, oldName) : later)] };
};

/** Copies only what changes. `done` keeps parts that are shared, such as a page in several undo steps, shared. */
export const replaceNames = (value: any, renames: Renames, done: WeakMap<object, any>): any => {
    if (typeof value === 'string') {
        if (renames.has(value)) return renames.get(value);
        // A cell of a pivot table is `field|column`, and a calculated value `field#runningTotal`
        const cell = value.indexOf('|');
        const calculation = value.lastIndexOf('#', cell > 0 ? cell : undefined);
        for (const end of [cell, calculation]) {
            const renamed = end > 0 ? renames.get(value.slice(0, end)) : undefined;
            if (renamed !== undefined) return renamed + value.slice(end);
        }
        return value;
    }
    if (value === null || typeof value !== 'object') return value;
    if (done.has(value)) return done.get(value);

    let result: any = value;
    for (const key of Object.keys(value)) {
        const next = replaceNames(value[key], renames, done);
        if (next === value[key]) continue;
        if (result === value) result = Array.isArray(value) ? [...value] : { ...value };
        result[key] = next;
    }
    done.set(value, result);
    return result;
};

/** Points everything that is stored about widgets, filters and bookmarks at the new names. `sourceName` is where the fields are. */
export const createRenamer = (renames: Renames, sourceName: string) => {
    const full = withSourceName(renames, sourceName);
    const short = new Map(Array.from(full, ([, name]) => [name, name.slice(sourceName.length + 1)]));
    const done = new WeakMap<object, any>();
    const labelled = new WeakMap<object, any>();

    // What people see: the short name on a field, and a title nobody changed
    const relabel = (before: any, after: any): any => {
        if (before === after || after === null || typeof after !== 'object') return after;
        if (labelled.has(after)) return labelled.get(after);
        const result: any = Array.isArray(after) ? after.map((item, i) => relabel(before[i], item)) : _.mapValues(after, (item, key) => relabel(before[key], item));
        if (before.name !== after.name && 'simpleName' in after && short.has(after.name)) result.simpleName = short.get(after.name);
        if (before.shelves && before.title === generateTitle(before)) result.title = generateTitle(result);
        labelled.set(after, result);
        return result;
    };
    return <T>(value: T): T => relabel(value, replaceNames(value, full, done));
};

/** A saved model knows its fields by their short names, and writes them in its formula and summary. */
export const renameInModel = (model: PredictiveModelResult, renames: Renames, fieldNames: Set<string>): PredictiveModelResult => {
    const { targetVariable, featureVariables } = model.summary;
    // It does not store its source, so all of its fields must be there
    if (![targetVariable, ...featureVariables].every(name => fieldNames.has(name))) return model;
    const swap = (name: string) => renames.get(name) ?? name;
    const inText = (text: string) => text.replace(/\*\*([^*]+)\*\*/g, (_match, name) => `**${swap(name)}**`);
    return {
        ...model,
        summary: {
            ...model.summary,
            targetVariable: swap(targetVariable),
            featureVariables: featureVariables.map(swap),
            formula: model.summary.formula.replace(/\[([^\]]+)\]/g, (_match, name) => `[${swap(name)}]`),
            aiSummary: inText(model.summary.aiSummary),
        },
        featureImportance: model.featureImportance.map(item => ({ ...item, feature: swap(item.feature) })),
        coefficients: model.coefficients.map(item => ({ ...item, feature: swap(item.feature) })),
    };
};

const fieldsOf = (widget: WidgetState): string[] => {
    const names = Object.values(widget.shelves || {}).flatMap(shelf => (shelf || []).map(pill => pill.name));
    return widget.displayMode === 'control' && widget.targetType !== 'parameter' && widget.targetId ? [...names, widget.targetId] : names;
};

/** The widgets that can be drawn from `before` and not from `after`. */
export const findBrokenWidgets = (pages: DashboardPage[], before: Dataset[], after: Dataset[], sourceName = '', renames: Renames = new Map()): WidgetState[] => {
    const full = withSourceName(renames, sourceName);
    const isIn = (datasets: Dataset[], names: string[]) => datasets.some(dataset => names.every(name => dataset.fieldNames.has(name)));
    return pages.flatMap(page => page.widgets).filter(widget => {
        const names = fieldsOf(widget);
        return names.length > 0 && isIn(before, names) && !isIn(after, names.map(name => full.get(name) ?? name));
    });
};
