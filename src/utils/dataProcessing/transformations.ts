import * as _ from 'lodash-es';
import { DataSource, Field, Transformation, TransformationType, FieldType, Parameter, CreateCategoricalPayload, FilterCondition, SplitColumnPayload, MergeColumnsPayload, UnpivotPayload } from '../types';
import { keepsRow } from './filtering';
import { evaluateFormula } from './formulaEngine';
import { isBlank, isDayFirst, parseNumber, toDateText } from '../importData';
import { lacksYear, readPeriod } from '../periodColumns';

/** The names a step adds. A name that is already in use would overwrite that column. */
export const namesAddedBy = (type: TransformationType, payload: any): string[] => {
    switch (type) {
        case TransformationType.RENAME_FIELD: return payload.newName === payload.oldName ? [] : [payload.newName];
        case TransformationType.CREATE_CALCULATED_FIELD: return [payload.fieldName];
        case TransformationType.DUPLICATE_FIELD:
        case TransformationType.CREATE_CATEGORICAL_COLUMN:
        case TransformationType.MERGE_COLUMNS: return [payload.newFieldName];
        case TransformationType.SPLIT_COLUMN: return payload.newColumnNames;
        case TransformationType.UNPIVOT: return [payload.nameField, payload.valueField];
        default: return [];
    }
};

const toNumber = (value: unknown): number | null => {
    if (typeof value !== 'string') return isBlank(value) || !Number.isFinite(Number(value)) ? null : Number(value);
    const number = parseNumber(value);
    // Asked for by name, so a code such as 007 may become 7
    return number !== null || isBlank(value) || !Number.isFinite(Number(value)) ? number : Number(value);
};

/** The columns this step turns, out of those that are there. */
export const columnsToTurn = ({ columns, periods, takesNew }: UnpivotPayload, present: string[]): string[] => {
    const isNew = (name: string) => Boolean(takesNew && periods) && lacksYear(name) === (periods!.year !== undefined) && readPeriod(name, periods!.year) !== null;
    return present.filter(name => columns.includes(name) || isNew(name));
};

/** A list typed into one box. */
const toList = (value: any): string[] => (Array.isArray(value) ? value : String(value).split(',')).map(item => String(item).trim());

export const applyTransformsToFields = (
    source: DataSource,
    transformations: Transformation[]
): { dimensions: Field[]; measures: Field[] } => {
    if (!source) return { dimensions: [], measures: [] };

    let fields = _.cloneDeep(source.fields);

    for (const t of transformations) {
        const all = [...fields.dimensions, ...fields.measures];
        switch (t.type) {
            case TransformationType.RENAME_FIELD:
                const { oldName, newName } = t.payload;
                const fieldToRename = all.find(f => f.name === oldName);
                if (fieldToRename) {
                    fieldToRename.name = newName;
                    fieldToRename.simpleName = newName;
                }
                break;
             case TransformationType.DUPLICATE_FIELD: {
                const { fieldName, newFieldName } = t.payload;
                const fieldToDuplicate = all.find(f => f.name === fieldName);
                if (fieldToDuplicate && !all.some(f => f.name === newFieldName)) {
                    const newField = { ...fieldToDuplicate, name: newFieldName, simpleName: newFieldName };
                    if (newField.type === FieldType.MEASURE) {
                        fields.measures.push(newField);
                    } else {
                        fields.dimensions.push(newField);
                    }
                }
                break;
            }
            case TransformationType.DELETE_FIELD:
                fields.dimensions = fields.dimensions.filter(f => f.name !== t.payload.name);
                fields.measures = fields.measures.filter(f => f.name !== t.payload.name);
                break;
            case TransformationType.CHANGE_TYPE: {
                const { name, to } = t.payload;
                const fieldToChange = all.find(f => f.name === name);
                if (fieldToChange && fieldToChange.type !== to) {
                    if (to === FieldType.MEASURE) {
                        fields.dimensions = fields.dimensions.filter(f => f.name !== name);
                        fields.measures.push({ ...fieldToChange, type: FieldType.MEASURE });
                    } else {
                        fields.measures = fields.measures.filter(f => f.name !== name);
                        fields.dimensions.push({ ...fieldToChange, type: FieldType.DIMENSION });
                    }
                }
                break;
            }
             case TransformationType.CONVERT_TO_DATETIME: {
                const { fieldName } = t.payload;
                const fieldToChange = all.find(f => f.name === fieldName);
                if (fieldToChange && fieldToChange.type !== FieldType.DATETIME) {
                    if (fieldToChange.type === FieldType.MEASURE) {
                        fields.measures = fields.measures.filter(f => f.name !== fieldName);
                    } else { // It's a dimension
                        fields.dimensions = fields.dimensions.filter(f => f.name !== fieldName);
                    }
                    // Datetime fields behave like dimensions for grouping purposes
                    fields.dimensions.push({ ...fieldToChange, type: FieldType.DATETIME });
                }
                break;
            }
            case TransformationType.CREATE_CALCULATED_FIELD:
                const { fieldName, formula, fieldType = FieldType.MEASURE } = t.payload;
                if (!all.some(f => f.name === fieldName)) {
                    fields[fieldType === FieldType.MEASURE ? 'measures' : 'dimensions'].push({
                        name: fieldName,
                        simpleName: fieldName,
                        type: fieldType,
                        isCalculated: true,
                        formula,
                    });
                }
                break;
            case TransformationType.CREATE_CATEGORICAL_COLUMN:
                const { newFieldName } = t.payload as CreateCategoricalPayload;
                 if (!all.some(f => f.name === newFieldName)) {
                    fields.dimensions.push({
                        name: newFieldName,
                        simpleName: newFieldName,
                        type: FieldType.DIMENSION,
                        isCalculated: true
                    });
                }
                break;
            case TransformationType.SPLIT_COLUMN:
                const { newColumnNames } = t.payload as SplitColumnPayload;
                newColumnNames.forEach((colName: string) => {
                     if (!all.some(f => f.name === colName)) {
                        fields.dimensions.push({
                            name: colName,
                            simpleName: colName,
                            type: FieldType.DIMENSION,
                        });
                     }
                });
                break;
            case TransformationType.MERGE_COLUMNS:
                const { newFieldName: mergeNewFieldName, columnsToMerge, deleteOriginals } = t.payload as MergeColumnsPayload;
                if (!all.some(f => f.name === mergeNewFieldName)) {
                    fields.dimensions.push({
                        name: mergeNewFieldName,
                        simpleName: mergeNewFieldName,
                        type: FieldType.DIMENSION,
                    });
                }
                if(deleteOriginals) {
                    fields.dimensions = fields.dimensions.filter(f => !columnsToMerge.includes(f.name));
                    fields.measures = fields.measures.filter(f => !columnsToMerge.includes(f.name));
                }
                break;
            case TransformationType.UNPIVOT: {
                const payload = t.payload as UnpivotPayload;
                const turned = columnsToTurn(payload, all.map(f => f.name));
                if (turned.length === 0) break;
                const isLeft = (f: Field) => !turned.includes(f.name);
                const toField = (name: string, type: FieldType): Field => ({ name, simpleName: name, type });
                fields = { dimensions: fields.dimensions.filter(isLeft), measures: fields.measures.filter(isLeft) };
                fields.dimensions.push(toField(payload.nameField, payload.periods ? FieldType.DATETIME : FieldType.DIMENSION));
                fields[payload.isNumber ? 'measures' : 'dimensions'].push(toField(payload.valueField, payload.isNumber ? FieldType.MEASURE : FieldType.DIMENSION));
                break;
            }
        }
    }
    return fields;
};

export const applyTransformsToData = (
    data: any[],
    transformations: Transformation[],
    parameters: Parameter[]
): any[] => {
    if (!transformations.length) {
        return data;
    }

    // Steps assign whole cells and never change a value in place, so copying the rows is enough
    let transformedData = data.map(row => ({ ...row }));

    for (const t of transformations) {
        switch (t.type) {
            case TransformationType.RENAME_FIELD: {
                const { oldName, newName } = t.payload;
                transformedData.forEach(row => {
                    if (Object.prototype.hasOwnProperty.call(row, oldName)) {
                        row[newName] = row[oldName];
                        delete row[oldName];
                    }
                });
                break;
            }
            case TransformationType.DELETE_FIELD: {
                const { name } = t.payload;
                transformedData.forEach(row => {
                    delete row[name];
                });
                break;
            }
            case TransformationType.DUPLICATE_FIELD: {
                const { fieldName, newFieldName } = t.payload;
                transformedData.forEach(row => {
                    row[newFieldName] = row[fieldName];
                });
                break;
            }
            case TransformationType.CHANGE_TYPE: {
                const { name, to } = t.payload;
                transformedData.forEach(row => {
                    if (row[name] !== null && row[name] !== undefined) {
                        if (to === FieldType.MEASURE) {
                            row[name] = toNumber(row[name]);
                        } else {
                            row[name] = String(row[name]);
                        }
                    }
                });
                break;
            }
            case TransformationType.STANDARDIZE_TEXT: {
                const { fieldName, operation } = t.payload;
                transformedData.forEach(row => {
                    if (typeof row[fieldName] === 'string') {
                        if (operation === 'trim') row[fieldName] = row[fieldName].trim();
                        else if (operation === 'uppercase') row[fieldName] = row[fieldName].toUpperCase();
                        else if (operation === 'lowercase') row[fieldName] = row[fieldName].toLowerCase();
                    }
                });
                break;
            }
            case TransformationType.REPLACE_VALUES: {
                const { fieldName, replacements } = t.payload as { fieldName: string; replacements: { from: string; to: string }[] };
                const targets = new Map(replacements.map(({ from, to }) => [from, to]));
                transformedData.forEach(row => { if (targets.has(row[fieldName])) row[fieldName] = targets.get(row[fieldName]); });
                break;
            }
            case TransformationType.HANDLE_NULLS: {
                const { fieldName, strategy, value } = t.payload;
                if (strategy === 'value') {
                    const isNumeric = transformedData.some(row => typeof row[fieldName] === 'number');
                    const filler = isNumeric ? toNumber(value) ?? value : value;
                    transformedData.forEach(row => {
                        if (row[fieldName] === null || row[fieldName] === undefined || row[fieldName] === '') {
                            row[fieldName] = filler;
                        }
                    });
                } else if (strategy === 'remove_row' || strategy === 'drop') {
                    transformedData = transformedData.filter(row => row[fieldName] !== null && row[fieldName] !== undefined && row[fieldName] !== '');
                } else if (strategy === 'mean') {
                    const mean = _.mean(transformedData.map(row => row[fieldName]).filter(v => typeof v === 'number'));
                    transformedData.forEach(row => {
                        if (row[fieldName] === null || row[fieldName] === undefined || row[fieldName] === '') row[fieldName] = isNaN(mean) ? null : mean;
                    });
                }
                break;
            }
            case TransformationType.REMOVE_DUPLICATES: {
                const columns = Array.from(new Set(transformedData.flatMap(row => Object.keys(row))));
                const seen = new Set<string>();
                transformedData = transformedData.filter(row => {
                    const key = JSON.stringify(columns.map(column => row[column]));
                    return !seen.has(key) && seen.add(key);
                });
                break;
            }
            case TransformationType.FILTER_ROWS: {
                // A newer file can miss the column. Every cell would count as empty, and all rows could go.
                if (transformedData.some(row => t.payload.fieldName in row)) transformedData = transformedData.filter(keepsRow(t.payload));
                break;
            }
            case TransformationType.CREATE_CALCULATED_FIELD: {
                const { fieldName, formula } = t.payload;
                const results = evaluateFormula(formula, transformedData, parameters);
                transformedData.forEach((row, i) => { row[fieldName] = results[i]; });
                break;
            }
            case TransformationType.CREATE_CATEGORICAL_COLUMN: {
                const { newFieldName, rules, defaultValue } = t.payload as CreateCategoricalPayload;
                transformedData.forEach(row => {
                    let ruleMatched = false;
                    for (const rule of rules) {
                        if (ruleMatched) continue;
                        const rowValue = row[rule.sourceField];
                        if (rowValue === undefined || rowValue === null) continue;
                        
                        let conditionMet = false;
                        const ruleValue = rule.value;
                        switch (rule.condition) {
                            case FilterCondition.EQUALS: conditionMet = rowValue == ruleValue; break;
                            case FilterCondition.NOT_EQUALS: conditionMet = rowValue != ruleValue; break;
                            case FilterCondition.CONTAINS: conditionMet = String(rowValue).toLowerCase().includes(String(ruleValue).toLowerCase()); break;
                            case FilterCondition.DOES_NOT_CONTAIN: conditionMet = !String(rowValue).toLowerCase().includes(String(ruleValue).toLowerCase()); break;
                            case FilterCondition.STARTS_WITH: conditionMet = String(rowValue).toLowerCase().startsWith(String(ruleValue).toLowerCase()); break;
                            case FilterCondition.ENDS_WITH: conditionMet = String(rowValue).toLowerCase().endsWith(String(ruleValue).toLowerCase()); break;
                            case FilterCondition.IS_ONE_OF: conditionMet = toList(ruleValue).includes(String(rowValue).trim()); break;
                            case FilterCondition.IS_NOT_ONE_OF: conditionMet = !toList(ruleValue).includes(String(rowValue).trim()); break;
                            case FilterCondition.GREATER_THAN: conditionMet = rowValue > ruleValue; break;
                            case FilterCondition.LESS_THAN: conditionMet = rowValue < ruleValue; break;
                            case FilterCondition.GREATER_THAN_OR_EQUAL: conditionMet = rowValue >= ruleValue; break;
                            case FilterCondition.LESS_THAN_OR_EQUAL: conditionMet = rowValue <= ruleValue; break;
                            case FilterCondition.BETWEEN: conditionMet = Array.isArray(ruleValue) && rowValue >= ruleValue[0] && rowValue <= ruleValue[1]; break;
                        }

                        if (conditionMet) {
                            row[newFieldName] = rule.output;
                            ruleMatched = true;
                        }
                    }
                    if (!ruleMatched) {
                        row[newFieldName] = defaultValue;
                    }
                });
                break;
            }
            case TransformationType.SPLIT_COLUMN: {
                const { fieldName, delimiter, newColumnNames } = t.payload as SplitColumnPayload;
                transformedData.forEach(row => {
                    const value = String(row[fieldName] ?? '');
                    const parts = value.split(delimiter);
                    newColumnNames.forEach((colName, i) => {
                        row[colName] = parts[i] || null;
                    });
                });
                break;
            }
            case TransformationType.MERGE_COLUMNS: {
                const { newFieldName, columnsToMerge, separator, deleteOriginals } = t.payload as MergeColumnsPayload;
                transformedData.forEach(row => {
                    // An empty cell would leave a separator with nothing beside it
                    row[newFieldName] = columnsToMerge.map(col => row[col]).filter(value => !isBlank(value)).join(separator) || null;
                    if (deleteOriginals) {
                        columnsToMerge.forEach(col => delete row[col]);
                    }
                });
                break;
            }
            case TransformationType.CONVERT_TO_DATETIME: {
                const { fieldName, dayFirst } = t.payload;
                const isDayBeforeMonth = dayFirst ?? isDayFirst(transformedData.map(row => row[fieldName])) ?? false;
                transformedData.forEach(row => { row[fieldName] = toDateText(row[fieldName], isDayBeforeMonth); });
                break;
            }
            case TransformationType.UNPIVOT: {
                const payload = t.payload as UnpivotPayload;
                const { nameField, valueField, isNumber, periods, keepEmpty } = payload;
                const present = Object.keys(transformedData[0] ?? {});
                const turned = columnsToTurn(payload, present);
                if (turned.length === 0) break;
                const kept = present.filter(name => !turned.includes(name));
                const names = turned.map(column => (periods ? readPeriod(column, periods.year) : column));
                const turnedRows: any[] = [];
                for (const row of transformedData) {
                    turned.forEach((column, i) => {
                        const value = row[column];
                        if (!keepEmpty && isBlank(value)) return;
                        const next: any = {};
                        for (const name of kept) next[name] = row[name];
                        next[nameField] = names[i];
                        next[valueField] = isNumber ? toNumber(value) : value ?? null;
                        turnedRows.push(next);
                    });
                }
                transformedData = turnedRows;
                break;
            }
        }
    }
    return transformedData;
};
