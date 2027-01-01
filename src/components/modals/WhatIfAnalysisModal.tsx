import { FC, useEffect, useMemo, useState } from 'react';
import * as _ from 'lodash-es';
import { Slider } from '../arc/Slider';
import { useDashboard } from '../../contexts/DashboardProvider';
import { formatValue } from '../../utils/dataProcessing/formatting';
import { simulateWhatIf } from '../../utils/dataProcessing/models';
import { FieldType } from '../../utils/types';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogOverlay, DialogTitle } from '../ui/Dialog';
import { cn, inputClasses, labelClasses } from '../ui/utils';

const signed = (value: number, options = {}) => `${value > 0 ? '+' : ''}${formatValue(value, { decimalPlaces: 1, ...options })}`;

export const WhatIfAnalysisModal: FC<{ isOpen: boolean; onClose: () => void; widgetId: string | null }> = ({ isOpen, onClose, widgetId }) => {
    const { activePage, getWidgetDataset } = useDashboard();
    const widget = activePage?.widgets.find(w => w.id === widgetId);
    const dataset = useMemo(() => (widget ? getWidgetDataset(widget).dataset : undefined), [widget, getWidgetDataset]);
    const measures = dataset?.fields.measures.filter(f => !f.isCalculated) || [];

    const [target, setTarget] = useState('');
    const [multipliers, setMultipliers] = useState<Record<string, number>>({});

    useEffect(() => {
        setTarget('');
        setMultipliers({});
    }, [widgetId]);

    const targetField = measures.find(f => f.name === target)
        || measures.find(f => widget?.shelves.values.some(p => p.name === f.name && p.type === FieldType.MEASURE))
        || measures[0];
    // More drivers than this do not fit, and the wrong ones only add noise
    const { rows, fields } = useMemo(() => (dataset && targetField ? dataset.getTableFor(targetField.name) : { rows: [], fields: undefined }), [dataset, targetField]);
    const drivers = measures.filter(f => f.name !== targetField?.name && fields?.measures.some(own => own.name === f.name)).slice(0, 6);

    const { result, problem } = useMemo(() => {
        if (!targetField || drivers.length === 0) return { problem: 'This needs at least two number fields from the same source.' };
        try {
            return { result: simulateWhatIf(rows, targetField.name, drivers.map(f => ({ name: f.name, label: f.simpleName, multiplier: multipliers[f.name] ?? 1 }))) };
        } catch (e) {
            return { problem: (e as Error).message };
        }
    }, [rows, targetField?.name, dataset, multipliers]);

    if (!isOpen || !widget) return null;
    const change = result ? result.predictedValue - result.baseline : 0;
    const largest = result ? _.max(result.sensitivityAnalysis.map(s => Math.abs(s.impact))) || 1 : 1;

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogOverlay />
            <DialogContent containerClassName="w-[95%] max-w-4xl" className="max-h-[85vh] flex flex-col p-0">
                <DialogHeader>
                    <DialogTitle>What-if</DialogTitle>
                    <DialogDescription>Move a slider to see how the average has changed along with it in your data so far. It is not proof that one causes the other.</DialogDescription>
                </DialogHeader>
                {!result ? <p className="p-6 text-muted-foreground">{problem}</p> : (
                    <div className="flex-grow grid grid-cols-1 md:grid-cols-2 min-h-0 overflow-y-auto">
                        <div className="p-6 space-y-6">
                            <div>
                                <label htmlFor="whatif-target" className={labelClasses}>Result to predict</label>
                                <select id="whatif-target" value={targetField!.name} onChange={e => { setTarget(e.target.value); setMultipliers({}); }} className={cn(inputClasses, 'mt-1')}>
                                    {measures.map(f => <option key={f.name} value={f.name}>{f.simpleName}</option>)}
                                </select>
                            </div>
                            {drivers.map(field => {
                                const percent = Math.round(((multipliers[field.name] ?? 1) - 1) * 100);
                                return (
                                    <div key={field.name}>
                                        <div className="flex justify-between text-sm mb-2">
                                            <span className="font-medium">{field.simpleName}</span>
                                            <span className="tabular-nums text-muted-foreground">{percent > 0 ? '+' : ''}{percent}%</span>
                                        </div>
                                        <Slider label={field.simpleName} min={-50} max={50} value={percent} format={value => `${value}%`} onChange={value => setMultipliers(m => ({ ...m, [field.name]: 1 + value / 100 }))} />
                                    </div>
                                );
                            })}
                        </div>
                        <div className="p-6 bg-secondary/30 space-y-6">
                            <div>
                                <p className="text-sm text-muted-foreground">Average {targetField!.simpleName} per row</p>
                                <p className="text-4xl font-semibold tabular-nums mt-1">{formatValue(result.predictedValue, { decimalPlaces: 2 })}</p>
                                <p className="text-sm text-muted-foreground mt-1 tabular-nums">
                                    {signed(change, { decimalPlaces: 2 })} ({signed(result.baseline ? (change / Math.abs(result.baseline)) * 100 : 0, { suffix: '%' })}) from {formatValue(result.baseline, { decimalPlaces: 2 })} now
                                </p>
                                {change !== 0 && (
                                    <p className="text-sm text-muted-foreground tabular-nums">Likely between {formatValue(result.confidenceInterval[0], { decimalPlaces: 2 })} and {formatValue(result.confidenceInterval[1], { decimalPlaces: 2 })}</p>
                                )}
                            </div>
                            {change !== 0 && (
                                <div className="space-y-3">
                                    <h4 className="text-sm font-medium">Where the change comes from</h4>
                                    {_.orderBy(result.sensitivityAnalysis.filter(s => s.impact !== 0), [s => Math.abs(s.impact)], ['desc']).map(s => (
                                        <div key={s.variable} className="text-sm">
                                            <div className="flex justify-between"><span>{s.variable}</span><span className="tabular-nums">{signed(s.impact, { decimalPlaces: 2 })}</span></div>
                                            <div className="h-1.5 mt-1 bg-secondary rounded-full"><div className={cn('h-full rounded-full', s.impact > 0 ? 'bg-primary-mark' : 'bg-destructive')} style={{ width: `${(Math.abs(s.impact) / largest) * 100}%` }} /></div>
                                        </div>
                                    ))}
                                </div>
                            )}
                            <p className={cn('text-sm', result.rSquared < 0.3 ? 'text-destructive' : 'text-muted-foreground')}>
                                These fields explain {Math.round(Math.max(0, result.rSquared) * 100)}% of the variation in {targetField!.simpleName}.{result.rSquared < 0.3 && ' That is too little to rely on.'}
                            </p>
                        </div>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
};
