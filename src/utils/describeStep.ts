import { describeFilter } from './describeFilter';
import { AggregationType, FieldType, FilterRowsPayload, Transformation, TransformationType as T } from './types';

/** The types are stored, so their text cannot change. These are the words people see. */
const NAMES: Record<T, string> = {
    [T.DELETE_FIELD]: 'Delete field',
    [T.RENAME_FIELD]: 'Rename field',
    [T.DUPLICATE_FIELD]: 'Duplicate field',
    [T.CHANGE_TYPE]: 'Change type',
    [T.STANDARDIZE_TEXT]: 'Tidy up text',
    [T.REPLACE_VALUES]: 'Replace values',
    [T.HANDLE_NULLS]: 'Fill empty cells',
    [T.REMOVE_DUPLICATES]: 'Remove repeated rows',
    [T.FILTER_ROWS]: 'Filter rows',
    [T.CREATE_CALCULATED_FIELD]: 'Calculated field',
    [T.CREATE_CATEGORICAL_COLUMN]: 'Group values',
    [T.SPLIT_COLUMN]: 'Split column',
    [T.MERGE_COLUMNS]: 'Merge columns',
    [T.CONVERT_TO_DATETIME]: 'Convert to date',
    [T.UNPIVOT]: 'Columns into rows',
};

export const FIELD_TYPE_NAMES: Record<FieldType, string> = { [FieldType.MEASURE]: 'Number', [FieldType.DIMENSION]: 'Category', [FieldType.DATETIME]: 'Date' };

const removesEmpty = ({ strategy }: any) => strategy === 'remove_row' || strategy === 'drop';
const TEXT_CHANGES: Record<string, string> = { trim: 'spaces around the text removed', uppercase: 'all capitals', lowercase: 'all small letters' };

export const stepName = ({ type, payload }: Pick<Transformation, 'type' | 'payload'>): string => (type === T.HANDLE_NULLS && removesEmpty(payload) ? 'Remove rows with empty cells' : NAMES[type] ?? type);

export const describeRowFilter = ({ fieldName, fieldType, mode, condition, values }: FilterRowsPayload): string =>
    `${mode === 'keep' ? 'Keep' : 'Remove'} rows where ${fieldName} ${describeFilter({ id: '', name: fieldName, simpleName: fieldName, type: fieldType, aggregation: AggregationType.COUNT, filter: { condition, values } })}`;

/** A year of months would fill the card. */
export const listColumns = (columns: string[]) => (columns.length > 3 ? `${columns[0]} to ${columns.at(-1)}` : columns.join(', '));

/** What a step does, with the names of its fields. */
export const describeStep = ({ type, payload }: Pick<Transformation, 'type' | 'payload'>): string => {
    switch (type) {
        case T.DELETE_FIELD: return payload.name;
        case T.RENAME_FIELD: return `${payload.oldName} is now ${payload.newName}`;
        case T.DUPLICATE_FIELD: return `${payload.fieldName} as ${payload.newFieldName}`;
        case T.CHANGE_TYPE: return `${payload.name} is now a ${FIELD_TYPE_NAMES[payload.to as FieldType]?.toLowerCase() ?? payload.to}`;
        case T.STANDARDIZE_TEXT: return `${payload.fieldName}: ${TEXT_CHANGES[payload.operation] ?? payload.operation}`;
        case T.REPLACE_VALUES: return `${payload.fieldName}: ${payload.replacements.map(({ from, to }: { from: string; to: string }) => `"${from}" is now "${to}"`).join(', ')}`;
        case T.HANDLE_NULLS: return removesEmpty(payload) ? payload.fieldName : `${payload.fieldName}: ${payload.strategy === 'mean' ? 'the average' : `"${payload.value}"`}`;
        case T.REMOVE_DUPLICATES: return 'Rows that are exact copies of an earlier row';
        case T.FILTER_ROWS: return describeRowFilter(payload);
        case T.CREATE_CALCULATED_FIELD: return `${payload.fieldName} = ${payload.formula}`;
        case T.CREATE_CATEGORICAL_COLUMN: return `${payload.newFieldName}, ${payload.rules.length} ${payload.rules.length === 1 ? 'rule' : 'rules'}`;
        case T.SPLIT_COLUMN: return `${payload.fieldName} into ${payload.newColumnNames.join(' and ')}`;
        case T.MERGE_COLUMNS: return `${payload.columnsToMerge.join(' and ')} into ${payload.newFieldName}`;
        case T.CONVERT_TO_DATETIME: return payload.fieldName;
        case T.UNPIVOT: return `${listColumns(payload.columns)} into ${payload.nameField} and ${payload.valueField}`;
        default: return '';
    }
};
