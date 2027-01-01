import { FC, useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { FieldType } from '../../utils/types';
import { describeExplanation, ExplainRequest, explainChange, findExplainable, findPeriods, PathStep, Step } from '../../utils/dataProcessing/explain';
import { formatValue } from '../../utils/dataProcessing/formatting';
import { formatPeriod } from '../../utils/dataProcessing/periods';
import { isRiseGood } from '../../utils/dataProcessing/trend';
import { selectRows } from '../../utils/dataProcessing/widgetProcessor';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogOverlay, DialogTitle } from '../ui/Dialog';
import { cn, inputClasses } from '../ui/utils';

const ROW = 'grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-2 py-1.5 text-left text-sm sm:grid-cols-[9rem_minmax(0,1fr)_7rem]';

const useExplanation = (request: ExplainRequest) => {
    const { getWidgetDataset, globalFilters, crossFilter, controlFilters } = useDashboard();
    const { rows: data, dataset } = getWidgetDataset(request.widget);
    const selection = useMemo(() => selectRows(data, request.widget, globalFilters, crossFilter, controlFilters), [data, request.widget, globalFilters, crossFilter, controlFilters]);
    return { ...selection, dimensions: dataset?.fields.dimensions ?? [] };
};

export const ExplainModal: FC<{ request: ExplainRequest; onClose: () => void }> = ({ request, onClose }) => {
    const { rows, facts, widget, pageFilters, dimensions } = useExplanation(request);
    const values = useMemo(() => findExplainable(widget), [widget]);
    const [valueIndex, setValueIndex] = useState(0);
    const [chosen, setChosen] = useState<{ from?: string; to?: string }>({ from: request.from, to: request.to });
    const [path, setPath] = useState<PathStep[]>([]);
    const [splitBy, setSplitBy] = useState<string>();

    const value = values[valueIndex];
    const periods = useMemo(() => value && findPeriods(rows, value, dimensions.filter(field => field.type === FieldType.DATETIME).map(field => field.name), { ...request, ...chosen }), [rows, value, dimensions, request, chosen]);
    const result = useMemo(() => value && periods && explainChange(rows, value, periods, dimensions, facts, path, splitBy), [rows, value, periods, dimensions, facts, path, splitBy]);

    const goTo = (next: PathStep[]) => { setPath(next); setSplitBy(undefined); };
    const format = (amount: number) => formatValue(amount, value?.formatting, value?.aggregation);
    const signed = (amount: number) => (amount === 0 ? format(0) : `${amount > 0 ? '+' : '-'}${format(Math.abs(amount))}`);

    const renderSteps = () => {
        if (!result || !periods || !value) return null;
        const rise = widget.kpiSettings?.riseIs ?? (isRiseGood(value.simpleName) ? 'good' : 'bad');
        const colour = (change: number) => (rise === 'neutral' ? 'bg-primary-mark' : (change > 0) === (rise === 'good') ? 'bg-green-600' : 'bg-red-600');
        let reached = result.from;
        const placed = result.steps.map(step => { const start = reached; reached += step.change; return { ...step, start, end: reached }; });
        const levels = [result.from, result.to, ...placed.map(({ end }) => end)];
        const [min, max] = [Math.min(...levels), Math.max(...levels)];
        const at = (level: number) => (max === min ? 50 : 2 + ((level - min) / (max - min)) * 96);
        // Only a mark and not a bar: the scale does not start at 0
        const total = (period: string, amount: number) => (
            <div className={cn(ROW, 'font-semibold')}>
                <span className="truncate">{formatPeriod(period)}</span>
                <span className="text-right tabular-nums sm:order-last">{format(amount)}</span>
                <span aria-hidden className="relative col-span-2 block h-5 sm:col-span-1"><span className="absolute inset-y-0 w-0.5 bg-foreground" style={{ left: `${at(amount)}%` }} /></span>
            </div>
        );
        const canOpen = (step: Step) => step.value !== undefined && step.change !== 0 && result.fields.length > 1;
        return (
            <div className="rounded-lg border border-border">
                {total(periods.from, result.from)}
                <ul aria-label="Steps" className="border-y border-border py-1">
                    {placed.map(step => {
                        const content = <>
                            <span className="flex min-w-0 items-center gap-1"><span className="truncate" title={step.label}>{step.label}</span>{canOpen(step) && <ChevronRight aria-hidden size={14} className="flex-shrink-0 text-muted-foreground" />}</span>
                            <span className="text-right tabular-nums sm:order-last">{signed(step.change)}</span>
                            <span aria-hidden className="relative col-span-2 block h-5 rounded bg-secondary/60 sm:col-span-1">
                                {step.change !== 0 && <span className={cn('absolute inset-y-0.5 min-w-[2px] rounded-sm', colour(step.change))} style={{ left: `${at(Math.min(step.start, step.end))}%`, width: `${Math.abs(at(step.end) - at(step.start))}%` }} />}
                            </span>
                        </>;
                        const title = `${step.label}: ${format(step.from)} to ${format(step.to)}`;
                        return (
                            <li key={step.label} title={title}>
                                {canOpen(step)
                                    ? <button className={cn(ROW, 'rounded hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring')} onClick={() => goTo([...path, { name: result.splitBy!, label: result.fields.find(({ name }) => name === result.splitBy)!.label, value: step.value! }])}>{content}</button>
                                    : <div className={ROW}>{content}</div>}
                            </li>
                        );
                    })}
                    {placed.length === 0 && <li className="px-2 py-1.5 text-sm text-muted-foreground">There is no field left to split this by.</li>}
                </ul>
                {total(periods.to, result.to)}
            </div>
        );
    };

    const unfinished = periods ? [periods.from, periods.to].filter(period => periods.partial.has(period)) : [];
    const pickPeriod = (label: string, key: 'from' | 'to') => (
        <label className="flex min-w-0 flex-1 basis-32 flex-col gap-1 text-sm text-muted-foreground">{label}
            <select value={periods![key]} onChange={event => setChosen({ from: periods!.from, to: periods!.to, [key]: event.target.value })} className={inputClasses}>
                {periods!.all.map(period => <option key={period} value={period} disabled={key === 'from' ? period >= periods!.to : period <= periods!.from}>{formatPeriod(period)}{periods!.partial.has(period) ? ' (not complete)' : ''}</option>)}
            </select>
        </label>
    );

    return (
        <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
            <DialogOverlay />
            <DialogContent containerClassName="w-[95%] max-w-2xl" className="max-h-[90dvh]">
                <DialogHeader>
                    <DialogTitle>Explain the change{value ? ` in ${value.simpleName}` : ''}</DialogTitle>
                    <DialogDescription>Each step is one part of the change. Together they add up to it.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4 overflow-y-auto p-4 md:p-6">
                    {!value || !periods || !result ? (
                        <p className="text-sm text-muted-foreground">{!value ? 'Only totals and counts can be split into steps. The parts of an average or a rate do not add up.' : 'This needs a date field with at least two periods.'}</p>
                    ) : <>
                        <div className="flex flex-wrap gap-3">
                            {values.length > 1 && (
                                <label className="flex min-w-0 flex-1 basis-32 flex-col gap-1 text-sm text-muted-foreground">Number
                                    <select value={valueIndex} onChange={event => { setValueIndex(Number(event.target.value)); goTo([]); }} className={inputClasses}>{values.map((pill, i) => <option key={pill.id} value={i}>{pill.simpleName}</option>)}</select>
                                </label>
                            )}
                            {pickPeriod('From', 'from')}
                            {pickPeriod('To', 'to')}
                            {result.splitBy && (
                                <label className="flex min-w-0 flex-1 basis-32 flex-col gap-1 text-sm text-muted-foreground">Split by
                                    <select value={result.splitBy} onChange={event => setSplitBy(event.target.value)} className={inputClasses}>{result.fields.map(({ name, label }) => <option key={name} value={name}>{label}</option>)}</select>
                                </label>
                            )}
                        </div>
                        {path.length > 0 && (
                            <nav aria-label="Opened steps" className="flex flex-wrap items-center gap-1 text-sm">
                                <button className="rounded px-1 text-primary hover:underline" onClick={() => goTo([])}>All</button>
                                {path.map((step, i) => (
                                    <span key={step.name} className="flex min-w-0 items-center gap-1"><ChevronRight aria-hidden size={14} className="text-muted-foreground" />
                                        <button aria-current={i === path.length - 1 ? 'step' : undefined} className="truncate rounded px-1 text-primary hover:underline" onClick={() => goTo(path.slice(0, i + 1))}>{step.label}: {step.value === null ? '(empty)' : String(step.value)}</button>
                                    </span>
                                ))}
                            </nav>
                        )}
                        <p role="status" className="text-sm font-medium">{describeExplanation(result, path.length > 0 ? `${value.simpleName} of ${path.map(step => step.value ?? '(empty)').join(', ')}` : value.simpleName, periods, format)}</p>
                        {renderSteps()}
                        {unfinished.length > 0 && <p className="text-sm">{unfinished.map(formatPeriod).join(' and ')} {unfinished.length > 1 ? 'are' : 'is'} not complete, so part of the change is only missing days.</p>}
                        {pageFilters.length > 0 && <p className="text-xs text-muted-foreground">The page filters apply here too.</p>}
                    </>}
                </div>
            </DialogContent>
        </Dialog>
    );
};
