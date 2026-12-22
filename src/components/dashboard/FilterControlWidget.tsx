import { FC, useEffect, useMemo, useState } from 'react';
import _ from 'lodash';
import Slider from 'rc-slider';
import { SlidersHorizontal } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useDistinctValues } from '../../hooks/useDistinctValues';
import { AggregationType, Field, FieldType, FilterCondition, WidgetState } from '../../utils/types';
import { formatDateKey } from '../../utils/dataProcessing/aggregation';
import { formatValue } from '../../utils/dataProcessing/formatting';
import { Button } from '../ui/Button';
import { Checkbox } from '../ui/Checkbox';
import { cn, inputClasses } from '../ui/utils';

/** Longer lists get a search box, and never draw more rows than this. */
const MAX_OPTIONS = 200;

interface ControlProps {
    field: Field;
    values: any[];
    onChange: (condition: FilterCondition, values: any[] | null) => void;
}

const useExtent = (field: Field): [number, number] | null => {
    const { getRowsFor } = useDashboard();
    const rows = getRowsFor(field.name);
    return useMemo(() => {
        const numbers = rows.flatMap(row => {
            const value = row[field.name];
            if (typeof value === 'number') return [value];
            const time = value == null ? NaN : new Date(value).getTime();
            return Number.isNaN(time) ? [] : [time];
        });
        return numbers.length > 0 ? [_.min(numbers)!, _.max(numbers)!] : null;
    }, [rows, field.name]);
};

const RangeControl: FC<ControlProps> = ({ field, values, onChange }) => {
    const extent = useExtent(field);
    const [draft, setDraft] = useState<number[] | null>(null);
    useEffect(() => setDraft(null), [values]);
    if (!extent) return <p className="p-4 text-sm text-muted-foreground">No numbers to filter.</p>;
    const [min, max] = extent;
    const range = draft || (values.length === 2 ? values : extent);
    return (
        <div className="p-6 h-full flex flex-col justify-center">
            <Slider
                range min={min} max={max} value={range} step={max > min ? (max - min) / 100 : 1}
                onChange={value => setDraft(value as number[])}
                onChangeComplete={value => onChange(FilterCondition.BETWEEN, _.isEqual(value, extent) ? null : (value as number[]))}
                ariaLabelForHandle={[`Lowest ${field.simpleName}`, `Highest ${field.simpleName}`]}
            />
            <div className="flex justify-between text-xs tabular-nums mt-2 text-muted-foreground">
                <span>{formatValue(range[0], { decimalPlaces: 2 })}</span>
                <span>{formatValue(range[1], { decimalPlaces: 2 })}</span>
            </div>
        </div>
    );
};

const DateControl: FC<ControlProps> = ({ field, values, onChange }) => {
    const extent = useExtent(field);
    if (!extent) return <p className="p-4 text-sm text-muted-foreground">No dates to filter.</p>;
    const dates = values.length === 2 ? values : extent.map(time => new Date(time));
    const [start, end] = dates.map(date => formatDateKey(new Date(date)).slice(0, 10));
    const update = (from: string, to: string) => {
        if (!from || !to || to < from) return;
        // Local midnight to the end of the last day
        onChange(FilterCondition.BETWEEN, [new Date(`${from}T00:00:00`), new Date(`${to}T23:59:59`)]);
    };
    const input = (label: string, value: string, change: (next: string) => void) => (
        <label className="block text-xs text-muted-foreground">
            {label}
            <input type="date" value={value} onChange={e => change(e.target.value)} className={cn(inputClasses, 'h-9 mt-1')} />
        </label>
    );
    return (
        <div className="p-3 space-y-2">
            {input('From', start, next => update(next, end))}
            {input('To', end, next => update(start, next))}
        </div>
    );
};

const ListControl: FC<ControlProps & { isDropdown: boolean }> = ({ field, values, onChange, isDropdown }) => {
    const options = useDistinctValues(field.name);
    const [search, setSearch] = useState('');
    const change = (next: any[]) => onChange(FilterCondition.IS_ONE_OF, next.length > 0 ? next : null);

    if (isDropdown) {
        return (
            <div className="p-3">
                <select
                    aria-label={field.simpleName}
                    className={inputClasses}
                    value={values.length > 0 ? options.indexOf(values[0]) : ''}
                    onChange={e => change(e.target.value === '' ? [] : [options[Number(e.target.value)]])}
                >
                    <option value="">All</option>
                    {options.map((option, i) => <option key={i} value={i}>{String(option)}</option>)}
                </select>
            </div>
        );
    }
    const matching = search ? options.filter(option => String(option).toLowerCase().includes(search.toLowerCase())) : options;
    return (
        <div className="p-2 h-full flex flex-col">
            {options.length > 10 && (
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search" aria-label={`Search ${field.simpleName}`} className={cn(inputClasses, 'h-8 mb-2 text-sm')} />
            )}
            <div className="overflow-y-auto flex-1 min-h-0">
                {matching.slice(0, MAX_OPTIONS).map(option => (
                    <label key={String(option)} className="flex items-center gap-2 p-1.5 rounded hover:bg-accent cursor-pointer">
                        <Checkbox checked={values.includes(option)} onCheckedChange={checked => change(checked ? [...values, option] : values.filter(v => v !== option))} />
                        <span className="text-sm">{String(option)}</span>
                    </label>
                ))}
                {matching.length > MAX_OPTIONS && <p className="p-1.5 text-xs text-muted-foreground">{matching.length - MAX_OPTIONS} more. Search to find them.</p>}
            </div>
        </div>
    );
};

export const FilterControlWidget: FC<{ widget: WidgetState }> = ({ widget }) => {
    const { datasets, controlFilters, setControlFilter, openWidgetEditorModal } = useDashboard();
    const field = useMemo(() => {
        if (widget.targetType !== 'field') return undefined;
        return datasets.flatMap(d => [...d.fields.dimensions, ...d.fields.measures]).find(f => f.name === widget.targetId);
    }, [datasets, widget.targetId, widget.targetType]);

    if (!field) {
        return (
            <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center">
                <SlidersHorizontal size={24} className="text-muted-foreground mb-2" />
                <p className="font-semibold text-sm">This filter has no field</p>
                <Button size="sm" variant="outline" className="mt-4" onClick={() => openWidgetEditorModal(widget.id)}>Choose a field</Button>
            </div>
        );
    }

    const props: ControlProps = {
        field,
        values: controlFilters[widget.id]?.filter?.values || NO_VALUES,
        onChange: (condition, values) => setControlFilter(widget.id, values && {
            id: widget.id, name: field.name, simpleName: field.simpleName, type: field.type, aggregation: AggregationType.COUNT, filter: { condition, values },
        }),
    };
    if (field.type === FieldType.MEASURE) return <RangeControl {...props} />;
    if (field.type === FieldType.DATETIME) return <DateControl {...props} />;
    return <ListControl {...props} isDropdown={widget.controlSettings?.display === 'dropdown'} />;
};

const NO_VALUES: any[] = [];
