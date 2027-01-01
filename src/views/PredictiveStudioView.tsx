import { FC, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import * as _ from 'lodash-es';
import { ChevronRight, Plus, Trash2, X } from 'lucide-react';
import { useDashboard } from '../contexts/DashboardProvider';
import { notificationService } from '../services/notificationService';
import { Field, FieldType, PredictiveModelResult, PredictiveModelType, ChartType, WidgetState } from '../utils/types';
import { ViewHeader } from '../components/common/ViewHeader';
import { DatasetSelector } from '../components/dashboard/DatasetSelector';
import { Button } from '../components/ui/Button';
import { cn, inputClasses } from '../components/ui/utils';
import { FormattedInsight } from '../components/ui/FormattedInsight';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/Table';
import { runPredictiveModel } from '../utils/dataProcessing/models';
import { formatPeriod } from '../utils/dataProcessing/periods';
import { about, describeAnswer, describeEffects, estimate, pickFields, pickNumber, QUESTIONS } from '../utils/predictions';
import { EChartsComponent } from '../components/charts/EChartsComponent';
import { Slider } from '../components/arc/Slider';
import { EmptyState } from '../components/arc/EmptyState';
import { TextShimmer } from '../components/arc/TextShimmer';
import { Checkbox } from '../components/ui/Checkbox';

const ORDER = [PredictiveModelType.TIME_SERIES_FORECASTING, PredictiveModelType.LINEAR_REGRESSION, PredictiveModelType.LOGISTIC_REGRESSION];
const isDate = (field: Field) => field.type === FieldType.DATETIME;
const heading = 'text-sm font-semibold text-foreground';

const Block: FC<{ title: string; note?: string; children: ReactNode }> = ({ title, note, children }) => (
    <section>
        <h3 className={heading}>{title}</h3>
        {note && <p className="mt-1 max-w-prose text-sm text-muted-foreground">{note}</p>}
        <div className="mt-3">{children}</div>
    </section>
);

const Plot: FC<{ title: string; note?: string; type: ChartType; labels?: string[]; datasets: { label: string; data: any[] }[]; axes?: [string, string] }> = ({ title, note, type, labels = [], datasets, axes }) => {
    const { dashboardDefaults } = useDashboard();
    // Stable, so saving elsewhere does not redraw the chart
    const { widget, data } = useMemo(() => {
        const sizes = datasets.flatMap(set => set.data.map(item => Math.abs(item?.x ?? item ?? 0)));
        const pill = (name: string) => ({ simpleName: name, formatting: _.max(sizes)! >= 100 ? { decimalPlaces: 0 } : {} });
        return {
            widget: { chartType: type, colorPalette: dashboardDefaults.colorPalette, shelves: axes ? { columns: [pill(axes[0])], rows: [pill(axes[1])] } : { columns: [pill('')], values: [pill('')] } } as unknown as WidgetState,
            data: { type: 'chart' as const, chartType: type, labels, datasets, hasDates: !axes },
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [datasets]);
    return (
        <Block title={title} note={note}>
            <div role="img" aria-label={title} className="h-72 sm:h-80"><EChartsComponent widget={widget} data={data} onElementClick={_.noop} onElementContextMenu={_.noop} /></div>
        </Block>
    );
};

const Forecast: FC<{ model: PredictiveModelResult }> = ({ model }) => {
    const points = model.forecast!;
    const datasets = useMemo(() => [{ label: 'So far', data: points.map(p => p.actual) }, { label: 'Forecast', data: points.map(p => p.predicted) }], [points]);
    return <Plot title={`Total ${model.summary.targetVariable} per ${points[0].label.length > 7 ? 'day' : 'month'}`} type={ChartType.LINE} labels={points.map(p => p.label)} datasets={datasets} />;
};

const Effects: FC<{ model: PredictiveModelResult }> = ({ model }) => {
    const { blendedFields } = useDashboard();
    const effects = useMemo(() => describeEffects(model, new Set(blendedFields.dimensions.filter(isDate).map(f => f.simpleName))), [model, blendedFields]);
    const [isAll, setIsAll] = useState(false);
    return (
        <Block title={`What goes with ${model.summary.targetVariable}, strongest first`}>
            <ol className="divide-y divide-border border-y border-border">
                {effects.slice(0, isAll ? undefined : 6).map(({ name, effect, share }) => (
                    <li key={name} className="grid gap-x-6 gap-y-1 py-2.5 text-sm sm:grid-cols-[12rem_1fr_8rem] sm:items-center">
                        <span className="break-words font-medium">{name}</span>
                        <span className="text-muted-foreground">{effect}</span>
                        <span className="flex items-center gap-2">
                            <span aria-hidden className="h-1.5 flex-1 rounded-full bg-secondary"><span className="block h-full rounded-full bg-primary-mark" style={{ width: `${share}%` }} /></span>
                            <span className="w-9 text-right tabular-nums"><span className="sr-only">Share of the influence: </span>{Math.round(share)}%</span>
                        </span>
                    </li>
                ))}
            </ol>
            {effects.length > 6 && <Button variant="ghost" size="sm" className="-ml-3 mt-1 text-primary hover:text-primary" onClick={() => setIsAll(!isAll)}>{isAll ? 'Show fewer' : `Show all ${effects.length}`}</Button>}
        </Block>
    );
};

const Simulator: FC<{ model: PredictiveModelResult }> = ({ model }) => {
    const { blendedFields, getRowsFor } = useDashboard();
    const { featureVariables, targetVariable } = model.summary;
    const { numbers, days } = useMemo(() => {
        const used = [...blendedFields.dimensions, ...blendedFields.measures].filter(f => featureVariables.includes(f.simpleName));
        // Without one of its fields, the estimate would be wrong
        if (used.length < featureVariables.length) return { numbers: [], days: [] };
        const valuesOf = (f: Field) => getRowsFor(f.name).map(row => (isDate(f) ? new Date(row[f.name]).getTime() / 86_400_000 : row[f.name])).filter(Number.isFinite);
        return {
            numbers: used.filter(f => f.type === FieldType.MEASURE).map(f => {
                const values = valuesOf(f);
                return { name: f.simpleName, min: _.min(values) ?? 0, max: _.max(values) ?? 100 };
            }),
            days: used.filter(isDate).map(f => ({ name: f.simpleName, last: _.max(valuesOf(f)) ?? 0 })),
        };
    }, [blendedFields, getRowsFor, featureVariables]);
    const [values, setValues] = useState<Record<string, number>>({});

    if (numbers.length === 0) return null;
    const valueOf = (f: typeof numbers[number]) => values[f.name] ?? (f.min + f.max) / 2;
    const predicted = estimate(model, Object.fromEntries([...numbers.map(f => [f.name, valueOf(f)]), ...days.map(f => [f.name, f.last])]));
    const isPart = featureVariables.length > numbers.length;
    return (
        <Block title="Try your own numbers" note={isPart ? `Every other field stays at its most common value${days.length > 0 ? ', and dates at the last one' : ''}.` : undefined}>
            <div className="grid gap-x-10 gap-y-5 sm:grid-cols-2">
                <div className="space-y-4">
                    {numbers.map(f => (
                        <div key={f.name}>
                            <div className="mb-1 flex justify-between gap-4 text-sm">
                                <span>{f.name}</span>
                                <span className="tabular-nums">{about(valueOf(f))}</span>
                            </div>
                            <Slider label={f.name} min={f.min} max={f.max} step={(f.max - f.min) / 100 || 1} value={valueOf(f)} format={about} onChange={value => setValues(v => ({ ...v, [f.name]: value }))} />
                        </div>
                    ))}
                </div>
                <p aria-live="polite" className="text-sm text-muted-foreground">Estimated {targetVariable}<span className="mt-1 block font-display text-3xl font-bold tabular-nums text-foreground">{about(predicted)}</span></p>
            </div>
        </Block>
    );
};

const Details: FC<{ model: PredictiveModelResult }> = ({ model }) => {
    const { modelType, aiSummary, formula } = model.summary;
    const { fit, misses, future } = useMemo(() => {
        const ends = model.predictionVsActuals.flatMap(p => [p.actual, p.predicted]);
        const [low, high] = [_.min(ends) ?? 0, _.max(ends) ?? 0];
        return {
            fit: [
                // Dots side by side, which draw the line under the data
                { label: 'Exactly right', data: _.range(81).map(i => low + ((high - low) * i) / 80).map(at => ({ x: at, y: at, r: 0 })) },
                { label: 'Your data', data: model.predictionVsActuals.map(p => ({ x: p.actual, y: p.predicted, r: 0 })) },
            ],
            misses: [{ label: 'Your data', data: model.residuals.map(p => ({ x: p.predicted, y: p.residual, r: 5 })) }],
            future: model.forecast?.filter(p => p.actual === null) ?? [],
        };
    }, [model]);
    return (
        <div className="space-y-8 pb-2 pt-4">
            <Block title="Method">
                <p className="text-sm">{QUESTIONS[modelType]?.method ?? modelType}</p>
                <FormattedInsight text={aiSummary} className="mt-2 max-w-prose text-sm text-muted-foreground" />
            </Block>
            {future.length > 0 && (
                <Block title="Forecast in numbers">
                    <dl className="max-w-xs divide-y divide-border border-y border-border text-sm">
                        {future.map(p => <div key={p.label} className="flex justify-between gap-4 py-2"><dt>{formatPeriod(p.label)}</dt><dd className="tabular-nums">{about(p.predicted!)}</dd></div>)}
                    </dl>
                </Block>
            )}
            <Block title="How good it is">
                <dl className="divide-y divide-border border-y border-border text-sm">
                    {model.performanceMetrics.map(({ name, value, interpretation }) => (
                        <div key={name} className="flex items-baseline justify-between gap-6 py-2.5">
                            <dt><span className="font-medium">{name}</span><span className="block text-muted-foreground">{interpretation}</span></dt>
                            <dd className="tabular-nums">{about(value)}</dd>
                        </div>
                    ))}
                </dl>
            </Block>
            {modelType !== PredictiveModelType.LOGISTIC_REGRESSION && <>
                <Plot title="Estimate against the real number" note="The closer a dot is to the line, the better the estimate." type={ChartType.BUBBLE} datasets={fit} axes={['Real number', 'Estimate']} />
                <Plot title="Misses" note="Dots above 0 were estimated too low, dots below 0 too high. A clear shape here means something is left out." type={ChartType.SCATTER} datasets={misses} axes={['Estimate', 'Miss']} />
            </>}
            <Block title="Formula">
                <p className="overflow-x-auto rounded-lg bg-secondary p-3 font-mono text-sm">{formula}</p>
                <div className="mt-4">
                    <Table>
                        <TableHeader><TableRow>{['Field', 'Coefficient', 'Std. error', 'P-value'].map(name => <TableHead key={name}>{name}</TableHead>)}</TableRow></TableHeader>
                        <TableBody>
                            {model.coefficients.map(item => (
                                <TableRow key={item.feature}>
                                    <TableCell className="font-medium">{item.feature}</TableCell>
                                    <TableCell>{about(item.coefficient)}</TableCell>
                                    <TableCell>{about(item.stdError)}</TableCell>
                                    <TableCell>{item.pValue < 0.0001 ? '< 0.0001' : about(item.pValue)}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            </Block>
        </div>
    );
};

const Answer: FC<{ model: PredictiveModelResult; action: ReactNode }> = ({ model, action }) => {
    const { answer, verdict } = describeAnswer(model);
    const [isOpen, setIsOpen] = useState(false);
    return (
        <div className="space-y-8">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row">
                <div data-help="answer" aria-live="polite">
                    <h2 className="max-w-[38ch] text-pretty break-words font-display text-xl font-bold leading-snug">{answer}</h2>
                    {verdict && <p className="mt-2 max-w-prose text-pretty text-sm text-muted-foreground">{verdict}</p>}
                </div>
                {action}
            </div>
            {model.forecast ? <Forecast model={model} /> : <Effects model={model} />}
            {model.summary.modelType === PredictiveModelType.LINEAR_REGRESSION && <Simulator model={model} />}
            <details className="group border-t border-border" onToggle={event => setIsOpen(event.currentTarget.open)}>
                <summary className={cn(heading, 'flex cursor-pointer list-none items-center gap-2 py-3 [&::-webkit-details-marker]:hidden')}>
                    <ChevronRight size={16} aria-hidden className="text-muted-foreground group-open:rotate-90" /> How this was worked out
                </summary>
                {isOpen && <Details model={model} />}
            </details>
        </div>
    );
};

export const PredictiveStudioView: FC = () => {
    const { activeDataset, blendedFields, getRowsFor, addPredictiveModel, deletePredictiveModel, predictiveModels, openAddDataSourceModal } = useDashboard();
    // What was picked. Until then, and when a pick does not fit, the data decides.
    const [pickedQuestion, setPickedQuestion] = useState<PredictiveModelType | null>(null);
    const [pickedTarget, setPickedTarget] = useState('');
    const [pickedFields, setPickedFields] = useState<string[] | null>(null);
    const [savedId, setSavedId] = useState<string | null>(null);
    const [result, setResult] = useState<{ model?: PredictiveModelResult; problem?: string } | null>(null);
    const [isStale, setIsStale] = useState(false);

    // Another dataset has other fields
    useEffect(() => setPickedFields(null), [activeDataset?.id]);

    const yesNoFields = useMemo(() => blendedFields.dimensions.filter(field => {
        if (isDate(field)) return false;
        const values = new Set();
        for (const row of getRowsFor(field.name)) {
            if (row[field.name] != null) values.add(String(row[field.name]));
            if (values.size > 2) return false;
        }
        return values.size === 2;
    }), [blendedFields, getRowsFor]);

    const isPossible: Record<PredictiveModelType, boolean> = {
        [PredictiveModelType.TIME_SERIES_FORECASTING]: blendedFields.measures.length > 0 && blendedFields.dimensions.some(isDate),
        [PredictiveModelType.LINEAR_REGRESSION]: blendedFields.measures.length > 0,
        [PredictiveModelType.LOGISTIC_REGRESSION]: yesNoFields.length > 0,
    };
    const question = pickedQuestion && isPossible[pickedQuestion] ? pickedQuestion : ORDER.find(type => isPossible[type]);
    const isForecast = question === PredictiveModelType.TIME_SERIES_FORECASTING;
    const isOutcome = question === PredictiveModelType.LOGISTIC_REGRESSION;
    const targets = isOutcome ? yesNoFields : blendedFields.measures;
    const target = targets.find(f => f.name === pickedTarget) ?? (isOutcome ? targets[0] : pickNumber(targets));

    const choices = useMemo(() => {
        if (!target) return [];
        // Where a join repeats the target, only fields of its own source have one value per row
        const { dimensions, measures } = activeDataset?.getTableFor(target.name).fields ?? blendedFields;
        return isForecast ? dimensions.filter(isDate) : [...dimensions, ...measures].filter(f => f.name !== target.name && !f.isCalculated);
    }, [target, activeDataset, blendedFields, isForecast]);
    const chosen = useMemo(() => {
        if (pickedFields) return choices.filter(f => pickedFields.includes(f.name));
        return isForecast || !target ? choices.slice(0, 1) : pickFields(choices, getRowsFor(target.name));
    }, [choices, pickedFields, isForecast, target, getRowsFor]);

    useEffect(() => {
        if (!question || !target || chosen.length === 0) {
            setIsStale(false);
            return setResult(null);
        }
        setIsStale(true);
        // Lets the tick or the choice show before the calculation takes the thread
        const timer = setTimeout(() => {
            try {
                setResult({ model: runPredictiveModel(question, target, chosen, getRowsFor(target.name)) });
            } catch (e) {
                setResult({ problem: (e as Error).message });
            }
            setIsStale(false);
        }, 50);
        return () => clearTimeout(timer);
    }, [question, target, chosen, getRowsFor]);

    const ask = (change: () => void) => {
        change();
        setSavedId(null);
    };
    const toggle = ({ name }: Field) => ask(() => setPickedFields(_.xor(chosen.map(f => f.name), [name])));

    const screen = useRef<HTMLDivElement>(null);
    const remove = (model: PredictiveModelResult) => {
        const index = predictiveModels.indexOf(model);
        deletePredictiveModel(model.id);
        if (model.id === savedId) setSavedId(null);
        // The button that had the focus is gone
        screen.current?.focus();
        notificationService.success('Saved answer deleted.', { duration: 10_000, action: { label: 'Undo', onClick: () => addPredictiveModel(model, index) } });
    };

    const saved = predictiveModels.find(model => model.id === savedId);
    const isKept = result?.model && predictiveModels.some(model => model.id === result.model!.id);

    const answer = () => {
        if (saved) return <Answer key={saved.id} model={saved} action={<Button variant="outline" size="sm" onClick={() => setSavedId(null)}><X /> Close saved answer</Button>} />;
        if (!activeDataset) return (
            <EmptyState title="There is no data yet">
                <p>Add a file and this screen answers questions about it.</p>
                <Button className="mt-6" onClick={openAddDataSourceModal}><Plus size={16} /> Add data</Button>
            </EmptyState>
        );
        if (!question) return <EmptyState title="Nothing to predict here">This data has no column with numbers and none with exactly two values. Choose other data, or add some.</EmptyState>;
        if (choices.length === 0) return <EmptyState title="There is nothing to go by">{target?.simpleName} has no {isForecast ? 'date' : 'other field'} in its own source.</EmptyState>;
        if (chosen.length === 0) return <EmptyState title="Tick at least one field">The answer appears here.</EmptyState>;
        if (!result) return <div className="flex justify-center p-12"><TextShimmer className="text-base">Calculating...</TextShimmer></div>;
        if (!result.model) return <EmptyState title="This cannot be answered yet"><p role="alert">{result.problem}</p></EmptyState>;
        return (
            <div aria-busy={isStale} className={cn(isStale && 'opacity-60')}>
                <Answer model={result.model} action={<Button size="sm" disabled={isKept || isStale} onClick={() => addPredictiveModel(result.model!)}>{isKept ? 'Saved' : 'Save answer'}</Button>} />
            </div>
        );
    };

    return (
        <div className="flex h-full flex-col bg-background">
            <ViewHeader title="Predict"><DatasetSelector /></ViewHeader>
            <div ref={screen} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto outline-none">
                <div className={cn('grid min-h-full content-start', (question || predictiveModels.length > 0) && 'lg:grid-cols-[21rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr]')}>
                    {question && target && (
                        <form aria-label="Question" onSubmit={event => event.preventDefault()} className={cn('space-y-5 border-border p-4 max-lg:border-b sm:p-6 lg:border-r', predictiveModels.length === 0 && 'lg:row-span-2')}>
                            <fieldset>
                                <legend className={heading}>What do you want to know?</legend>
                                <div className="mt-2 divide-y divide-border overflow-hidden rounded-lg border border-border">
                                    {ORDER.map(type => {
                                        const { title, about: description, needs, method } = QUESTIONS[type];
                                        return (
                                            <label key={type} className={cn('flex items-start gap-3 px-3 py-2.5', !isPossible[type] ? 'cursor-not-allowed' : 'cursor-pointer', question === type ? 'bg-primary/10' : isPossible[type] && 'hover:bg-accent')}>
                                                <input type="radio" name="question" checked={question === type} disabled={!isPossible[type]} onChange={() => ask(() => { setPickedQuestion(type); setPickedFields(null); })} className="mt-0.5 h-4 w-4 flex-shrink-0 accent-primary" />
                                                <span className="min-w-0 text-xs text-muted-foreground">
                                                    <span className={cn('block text-sm font-medium', isPossible[type] && 'text-foreground')}>{title}</span>
                                                    {isPossible[type] ? description : `${needs} This data has none.`}
                                                    <span className="block">{method}</span>
                                                </span>
                                            </label>
                                        );
                                    })}
                                </div>
                            </fieldset>

                            <label className="block">
                                <span className={heading}>{isOutcome ? 'Which outcome?' : 'Which number?'}</span>
                                <select value={target.name} onChange={e => ask(() => { setPickedTarget(e.target.value); setPickedFields(null); })} className={cn(inputClasses, 'mt-2')}>
                                    {targets.map(f => <option key={f.name} value={f.name}>{f.simpleName}</option>)}
                                </select>
                            </label>

                            {isForecast && choices.length > 1 && (
                                <label className="block">
                                    <span className={heading}>By which date?</span>
                                    <select value={chosen[0]?.name} onChange={e => ask(() => setPickedFields([e.target.value]))} className={cn(inputClasses, 'mt-2')}>
                                        {choices.map(f => <option key={f.name} value={f.name}>{f.simpleName}</option>)}
                                    </select>
                                </label>
                            )}
                            {!isForecast && choices.length > 0 && (
                                <fieldset>
                                    <legend className={heading}>Judging by</legend>
                                    <div className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-border p-1.5 text-sm">
                                        {choices.map(field => (
                                            <label key={field.name} className="flex cursor-pointer items-center gap-2.5 rounded p-1.5 hover:bg-accent">
                                                <Checkbox checked={chosen.includes(field)} onCheckedChange={() => toggle(field)} />
                                                <span className="min-w-0 break-words">{field.simpleName}</span>
                                            </label>
                                        ))}
                                    </div>
                                </fieldset>
                            )}
                        </form>
                    )}

                    <div className="min-w-0 p-4 sm:p-6 lg:-col-end-1 lg:row-span-2 lg:row-start-1 lg:px-8"><div className="mx-auto max-w-4xl">{answer()}</div></div>

                    {predictiveModels.length > 0 && (
                        <aside aria-label="Saved answers" className={cn('border-border p-4 max-lg:border-t sm:p-6 lg:col-start-1 lg:border-r', !question && 'lg:row-span-2')}>
                            <h2 className={heading}>Saved answers</h2>
                            <ul className="-mx-2 mt-1">
                                {[...predictiveModels].reverse().map(model => {
                                    const { id, summary, timestamp } = model;
                                    const title = QUESTIONS[summary.modelType]?.title ?? summary.modelType;
                                    return (
                                    <li key={id} className={cn('flex items-center rounded-lg hover:bg-accent', id === savedId && 'bg-primary/10')}>
                                        <button aria-pressed={id === savedId} onClick={() => setSavedId(id)} className="min-w-0 flex-1 rounded-lg px-2 py-2 text-left text-sm">
                                            <span className="block truncate font-medium">{summary.targetVariable}</span>
                                            <span className="block text-xs text-muted-foreground">{title}</span>
                                            <span className="block text-xs text-muted-foreground">{new Date(timestamp).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</span>
                                        </button>
                                        <Button variant="ghost" size="icon" aria-label={`Delete saved answer: ${title} ${summary.targetVariable}`} className="text-muted-foreground" onClick={() => remove(model)}><Trash2 size={16} /></Button>
                                    </li>
                                    );
                                })}
                            </ul>
                        </aside>
                    )}
                </div>
            </div>
        </div>
    );
};
