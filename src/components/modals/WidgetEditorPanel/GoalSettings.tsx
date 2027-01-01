import { FC, useEffect, useState } from 'react';
import { AggregationType, ChartType, FieldType, Goal, WidgetState } from '../../../utils/types';
import { inputClasses, labelClasses } from '../../ui/utils';

/** Keeps what is being typed, such as "-" or "1.", which is no number yet. */
export const NumberInput: FC<{ value: number | undefined; onChange: (value: number | undefined) => void; label: string; className?: string }> = ({ value, onChange, label, className }) => {
    const [text, setText] = useState(value === undefined ? '' : String(value));
    useEffect(() => { setText(current => (current.trim() !== '' && Number(current) === value ? current : value === undefined ? (Number.isFinite(Number(current)) && current.trim() !== '' ? '' : current) : String(value))); }, [value]);
    return (
        <input
            type="text" inputMode="decimal" aria-label={label} value={text} className={className ?? inputClasses}
            onChange={event => {
                const next = event.target.value.replace(/,/g, '');
                setText(next);
                onChange(next.trim() !== '' && Number.isFinite(Number(next)) ? Number(next) : undefined);
            }}
        />
    );
};

const HAS_GOAL_LINE = [ChartType.BAR, ChartType.LINE, ChartType.AREA, ChartType.DUAL_AXIS];
const PERIODS: [Goal['per'], string][] = [['day', 'Per day'], ['week', 'Per week'], ['month', 'Per month'], ['quarter', 'Per quarter'], ['year', 'Per year']];

export const canHaveGoal = ({ displayMode, chartType }: WidgetState) => displayMode === 'chart' && (chartType === ChartType.KPI || HAS_GOAL_LINE.includes(chartType));

export const GoalSettings: FC<{ widget: WidgetState; onChange: (goal: Goal | undefined) => void }> = ({ widget, onChange }) => {
    const { shelves, goal } = widget;
    const first = shelves.values?.[0];
    const isKpi = widget.chartType === ChartType.KPI;
    const hasDates = [...(shelves.rows || []), ...(shelves.columns || [])].some(pill => pill.type === FieldType.DATETIME);
    const options: [Goal['per'], string][] = [
        ...(isKpi || first?.calculation === 'runningTotal' ? [['total', 'In total'] as [Goal['per'], string]] : []),
        ...(isKpi || hasDates ? PERIODS : [['group', `For each ${widget.chartType === ChartType.BAR ? 'bar' : 'point'}`] as [Goal['per'], string]]),
    ];
    const fallback = isKpi ? 'total' : hasDates ? 'month' : 'group';
    const per = goal?.per ?? fallback;
    return (
        <fieldset className="space-y-2">
            <legend className={labelClasses}>Goal{first ? ` for ${first.simpleName}` : ''}</legend>
            <div className="flex gap-2 pt-1">
                <NumberInput label={first?.aggregation === AggregationType.PERCENT_OF_TOTAL ? 'Goal in percent' : 'Goal'} value={goal?.value} onChange={value => onChange(value === undefined ? undefined : { value, per })} />
                <select aria-label="Goal period" value={per} disabled={!goal} onChange={event => goal && onChange({ ...goal, per: event.target.value as Goal['per'] })} className={inputClasses}>
                    {/* A goal set for another kind of chart stays visible until it is changed */}
                    {!options.some(([value]) => value === per) && <option value={per}>{per === 'total' ? 'In total' : per === 'group' ? 'For each bar' : `Per ${per}`}</option>}
                    {options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
            </div>
            <p className="text-xs text-muted-foreground">Leave it empty for no goal. A goal is for all data in this widget, so it is hidden while page filters are on.</p>
        </fieldset>
    );
};
