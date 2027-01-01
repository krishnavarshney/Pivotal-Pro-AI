import { FC, useMemo } from 'react';
import { useDistinctValues } from '../../hooks/useDistinctValues';
import { toGroupValue } from '../../utils/dataProcessing/aggregation';
import { dayExtent } from '../../utils/days';
import { conditionLabel } from '../../utils/describeFilter';
import { FieldType, FilterCondition, FilterConfig, Pill } from '../../utils/types';
import { RangeCalendar } from '../arc/RangeCalendar';
import { MultiValueInput } from '../ui/MultiValueInput';
import { inputClasses } from '../ui/utils';

const { IS_ONE_OF, IS_NOT_ONE_OF, CONTAINS, DOES_NOT_CONTAIN, EQUALS, NOT_EQUALS, STARTS_WITH, ENDS_WITH, GREATER_THAN, LESS_THAN, GREATER_THAN_OR_EQUAL, LESS_THAN_OR_EQUAL, BETWEEN } = FilterCondition;

const CONDITIONS: Record<FieldType, FilterCondition[]> = {
    [FieldType.DIMENSION]: [IS_ONE_OF, IS_NOT_ONE_OF, CONTAINS, DOES_NOT_CONTAIN, EQUALS, NOT_EQUALS, STARTS_WITH, ENDS_WITH],
    [FieldType.MEASURE]: [EQUALS, NOT_EQUALS, GREATER_THAN, LESS_THAN, GREATER_THAN_OR_EQUAL, LESS_THAN_OR_EQUAL, BETWEEN],
    [FieldType.DATETIME]: [BETWEEN, GREATER_THAN_OR_EQUAL, LESS_THAN_OR_EQUAL, IS_ONE_OF, IS_NOT_ONE_OF, CONTAINS, STARTS_WITH],
};

export const firstCondition = (type: FieldType): FilterCondition => (type === FieldType.MEASURE ? GREATER_THAN : CONDITIONS[type][0]);

export const FilterInput: FC<{ pill: Pill; config: FilterConfig; onChange: (config: FilterConfig) => void; /** For rows that no page knows yet. */ options?: any[] }> = ({ pill, config, onChange, options: given }) => {
    const known = useDistinctValues(given ? undefined : pill.name);
    const options = given ?? known;
    const { condition, values } = config;
    const setValues = (next: any[]) => onChange({ ...config, values: next });
    // A filter made by a chart or by an earlier version keeps its condition
    const conditions = CONDITIONS[pill.type].includes(condition) ? CONDITIONS[pill.type] : [condition, ...CONDITIONS[pill.type]];
    const isDate = pill.type === FieldType.DATETIME;
    const extent = useMemo(() => (isDate ? dayExtent(options.map(toGroupValue)) : null), [isDate, options]);
    const hasLimit = [BETWEEN, GREATER_THAN, LESS_THAN, GREATER_THAN_OR_EQUAL, LESS_THAN_OR_EQUAL].includes(condition);

    const limit = (index: number, label: string) => (
        <input
            type={isDate ? 'date' : 'number'}
            aria-label={label}
            value={values[index] ?? ''}
            min={isDate && index === 1 ? values[0] ?? undefined : undefined}
            onChange={e => {
                const next = [...values];
                next[index] = e.target.value === '' ? null : isDate ? e.target.value : Number(e.target.value);
                setValues(Array.from(next, value => value ?? null));
            }}
            className={inputClasses}
        />
    );

    return (
        <div className="space-y-3">
            <select aria-label="Condition" value={condition} onChange={e => onChange({ condition: e.target.value as FilterCondition, values: [] })} className={inputClasses}>
                {conditions.map(c => <option key={c} value={c}>{conditionLabel(c, pill.type)}</option>)}
            </select>
            {condition === IS_ONE_OF || condition === IS_NOT_ONE_OF ? (
                <MultiValueInput options={options} selectedValues={values} onChange={setValues} />
            ) : condition === BETWEEN ? (
                <div className={isDate ? 'grid sm:grid-cols-[1fr_auto_1fr] items-center gap-2' : 'flex items-center gap-2'}>
                    {limit(0, 'From')}
                    <span className="text-sm text-muted-foreground">and</span>
                    {limit(1, 'To')}
                </div>
            ) : hasLimit || pill.type === FieldType.MEASURE ? limit(0, 'Value') : (
                <input type="text" aria-label="Value" value={values[0] ?? ''} onChange={e => setValues([e.target.value])} className={inputClasses} />
            )}
            {condition === BETWEEN && extent && (
                <RangeCalendar extent={extent} value={values[0] || values[1] ? [values[0] ?? null, values[1] ?? null] : null} onChange={next => setValues(next ?? [])} />
            )}
            {condition === BETWEEN && <p className="text-xs text-muted-foreground">Leave one side empty for no limit there.</p>}
        </div>
    );
};
