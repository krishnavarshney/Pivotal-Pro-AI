import { FC, useMemo, useRef, useState } from 'react';
import { CalendarDays, SlidersHorizontal } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useDistinctValues } from '../../hooks/useDistinctValues';
import { AggregationType, Field, FieldType, FilterCondition, WidgetState } from '../../utils/types';
import { toGroupValue } from '../../utils/dataProcessing/aggregation';
import { formatValue } from '../../utils/dataProcessing/formatting';
import { dayExtent, formatRange } from '../../utils/days';
import { readNumberRange } from '../../utils/numberRange';
import { HistogramSlider } from '../arc/HistogramSlider';
import { RangeCalendar } from '../arc/RangeCalendar';
import { Button } from '../ui/Button';
import { Checkbox } from '../ui/Checkbox';
import { Popover } from '../ui/Popover';
import { cn, inputClasses } from '../ui/utils';

/** Longer lists get a search box, and never draw more rows than this. */
const MAX_OPTIONS = 200;

interface ControlProps {
    field: Field;
    values: any[];
    onChange: (condition: FilterCondition, values: any[] | null) => void;
}

/** The values of a field, one after the other, without a copy of the column. */
function* valuesOf(rows: any[], name: string) {
    for (const row of rows) yield toGroupValue(row[name]);
}

const RangeControl: FC<ControlProps> = ({ field, values, onChange }) => {
    const { getRowsFor } = useDashboard();
    const rows = getRowsFor(field.name);
    const range = useMemo(() => readNumberRange(valuesOf(rows, field.name)), [rows, field.name]);
    if (!range) return <p className="p-4 text-sm text-muted-foreground">No numbers to filter.</p>;
    return (
        <HistogramSlider
            label={field.simpleName} range={range} value={values.length === 2 ? (values as [number, number]) : null}
            format={value => formatValue(value, { decimalPlaces: Number.isInteger(value) ? 0 : 2 })}
            onChange={next => onChange(FilterCondition.BETWEEN, next)}
        />
    );
};

const DateControl: FC<ControlProps> = ({ field, values, onChange }) => {
    const { getRowsFor } = useDashboard();
    const rows = getRowsFor(field.name);
    const extent = useMemo(() => dayExtent(valuesOf(rows, field.name)), [rows, field.name]);
    const [isOpen, setIsOpen] = useState(false);
    const button = useRef<HTMLButtonElement>(null);
    if (!extent) return <p className="p-4 text-sm text-muted-foreground">No dates to filter.</p>;
    const value = values.length === 2 ? (values as [string, string]) : null;
    const [from, to] = value ?? extent;
    const change = (next: [string, string] | null) => onChange(FilterCondition.BETWEEN, next);
    const close = () => {
        setIsOpen(false);
        // The popover lies at the end of the page, so Tab would go on from there
        button.current?.focus({ preventScroll: true });
    };
    const input = (label: string, day: string, set: (day: string) => [string, string]) => (
        <label className="min-w-0 flex-1 text-xs text-muted-foreground">
            {label}
            <input type="date" value={day} min={extent[0]} max={extent[1]} className={cn(inputClasses, 'mt-1 h-9 px-2')} onChange={event => {
                const next = set(event.target.value);
                // While a year is typed it reads 0002, 0020, 0202
                if (event.target.value >= '1000' && next[0] <= next[1]) change(next);
            }} />
        </label>
    );
    return (
        <div className="flex h-full items-center p-3">
            <Popover
                isOpen={isOpen} onClose={close} align="start" contentClassName="w-[min(27rem,calc(100vw-20px))] p-3"
                trigger={(
                    <Button ref={button} variant="outline" aria-haspopup="dialog" aria-expanded={isOpen} aria-label={`${field.simpleName}: ${value ? formatRange(from, to) : 'all dates'}`} onClick={() => setIsOpen(!isOpen)} className="max-w-full">
                        <CalendarDays size={16} className="mr-2 flex-shrink-0" /> <span className="truncate">{value ? formatRange(from, to) : 'All dates'}</span>
                    </Button>
                )}
            >
                <div role="dialog" aria-label={field.simpleName} className="space-y-3">
                    <RangeCalendar extent={extent} value={value} onChange={next => { change(next); close(); }} />
                    <div className="flex gap-2 border-t border-border pt-3">
                        {input('From', from, day => [day, to])}
                        {input('To', to, day => [from, day])}
                    </div>
                </div>
            </Popover>
        </div>
    );
};

const ListControl: FC<ControlProps & { display: NonNullable<WidgetState['controlSettings']>['display'] | undefined }> = ({ field, values, onChange, display }) => {
    const options = useDistinctValues(field.name);
    const [search, setSearch] = useState('');
    const change = (next: any[]) => onChange(FilterCondition.IS_ONE_OF, next.length > 0 ? next : null);

    if (display === 'tabs') {
        const tab = (label: string, isOn: boolean, next: any[]) => (
            <button key={label} aria-pressed={isOn} onClick={() => change(next)} className={cn('px-3 py-1.5 rounded-md text-sm font-medium', isOn ? 'bg-primary text-primary-foreground' : 'bg-secondary text-foreground hover:bg-accent')}>
                {label}
            </button>
        );
        return (
            <div role="group" aria-label={field.simpleName} className="p-3 h-full overflow-y-auto flex flex-wrap content-start gap-2">
                {tab('All', values.length === 0, [])}
                {options.slice(0, MAX_OPTIONS).map(option => tab(String(option), values.includes(option), [option]))}
            </div>
        );
    }
    if (display === 'dropdown') {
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
    return <ListControl {...props} display={widget.controlSettings?.display} />;
};

const NO_VALUES: any[] = [];
