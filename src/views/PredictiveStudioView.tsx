import React, { useState, useMemo, useEffect, FC, ReactNode } from 'react';
import _ from 'lodash';
import { useDashboard } from '../contexts/DashboardProvider';
import { notificationService } from '../services/notificationService';
import { Field, FieldType, PredictiveModelResult, PredictiveModelType, ChartType, WidgetState } from '../utils/types';
import { ViewHeader } from '../components/common/ViewHeader';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { cn, inputClasses } from '../components/ui/utils';
import { FormattedInsight } from '../components/ui/FormattedInsight';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/Table';
import { ListOrdered as ListNumbers, ToggleLeft, Brain, Info, SlidersHorizontal, LineChart, History, TrendingUp, Clock, Check } from 'lucide-react';
import { runPredictiveModel } from '../utils/dataProcessing/models';
import { EChartsComponent } from '../components/charts/EChartsComponent';
import Slider from 'rc-slider';
import { formatValue } from '../utils/dataProcessing/formatting';
import { motion, AnimatePresence } from 'framer-motion';

const MotionDiv = motion.div;

const Step: FC<{ step: number; title: string; children: React.ReactNode; isComplete: boolean; isEnabled: boolean; }> = ({ step, title, children, isComplete, isEnabled }) => (
    <div className={cn("relative pl-10 transition-opacity", !isEnabled && "pointer-events-none")}>
        <div className={cn("absolute left-0 top-0 w-8 h-8 rounded-full flex items-center justify-center font-bold text-lg border-2 transition-all", isComplete ? "bg-primary border-primary text-primary-foreground" : "bg-secondary border-border text-secondary-foreground")}>
            {isComplete ? <Check size={20}/> : step}
        </div>
        <div className="pl-4 pt-1">
            <h3 className="font-semibold text-foreground">{title}</h3>
            <div className="mt-2 text-sm">{children}</div>
        </div>
        <div className={cn("absolute left-[15px] top-8 h-full border-l-2 border-dashed", isComplete ? "border-primary" : "border-border")} />
    </div>
);

const ModelTypeCard: FC<{
    icon: ReactNode;
    title: string;
    description: string;
    onClick: () => void;
    isSelected: boolean;
    isDisabled: boolean;
}> = ({ icon, title, description, onClick, isSelected, isDisabled }) => (
    <button
        onClick={onClick}
        disabled={isDisabled}
        className={cn(
            "w-full p-4 flex items-start gap-4 rounded-xl border-2 text-left transition-all",
            isDisabled ? "bg-secondary/50 opacity-50 cursor-not-allowed" : "bg-card hover:border-primary/50",
            isSelected ? "border-primary bg-primary/10" : "border-border"
        )}
    >
        <div className={cn("w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0", isSelected ? "bg-primary/20 text-primary" : "bg-secondary text-secondary-foreground")}>
            {icon}
        </div>
        <div>
            <h4 className="font-semibold text-foreground">{title}</h4>
            <p className="text-xs text-muted-foreground mt-1">{description}</p>
        </div>
    </button>
);

const ModelHistoryPanel: FC<{
    models: PredictiveModelResult[];
    selectedModelId: string | null;
    onSelectModel: (id: string) => void;
}> = ({ models, selectedModelId, onSelectModel }) => (
    <aside className="w-full lg:w-72 flex-shrink-0 bg-background/50 border-l border-border flex flex-col">
        <div className="p-4 border-b border-border flex items-center gap-2">
            <History size={18} />
            <h3 className="font-semibold">Saved models</h3>
        </div>
        <div className="flex-grow overflow-y-auto p-2 space-y-2">
            {models.length === 0 ? (
                <p className="text-center text-sm text-muted-foreground p-4">No models yet.</p>
            ) : (
                models.map(model => (
                    <button key={model.id} onClick={() => onSelectModel(model.id)} className={cn(
                        "w-full text-left p-3 rounded-lg border-2 transition-all",
                        selectedModelId === model.id ? 'border-primary bg-primary/5' : 'border-transparent hover:bg-accent'
                    )}>
                        <p className="font-semibold text-sm truncate">{model.summary.modelType}</p>
                        <p className="text-xs text-muted-foreground truncate">Target: {model.summary.targetVariable}</p>
                        <p className="text-xs text-muted-foreground truncate">{new Date(model.timestamp).toLocaleString()}</p>
                    </button>
                ))
            )}
        </div>
    </aside>
);

const Simulator: FC<{ model: PredictiveModelResult }> = ({ model }) => {
    const { activeDataset, getRowsFor } = useDashboard();
    // Only numbers have a slider. The other features stay at their most common value, which adds nothing to the formula.
    const features = useMemo(() => (activeDataset?.fields.measures || []).filter(f => model.summary.featureVariables.includes(f.simpleName)).map(f => {
        const values = getRowsFor(f.name).map(row => row[f.name]).filter(v => typeof v === 'number');
        return { name: f.simpleName, min: _.min(values) ?? 0, max: _.max(values) ?? 100 };
    }), [activeDataset, getRowsFor, model]);
    const [values, setValues] = useState<Record<string, number>>({});
    useEffect(() => setValues({}), [model]);

    const valueOf = (f: typeof features[number]) => values[f.name] ?? (f.min + f.max) / 2;
    const coefficient = (name: string) => model.coefficients.find(c => c.feature === name)?.coefficient || 0;
    const predicted = coefficient('(Intercept)') + _.sumBy(features, f => coefficient(f.name) * valueOf(f));

    if (features.length === 0) return <p className="p-6 text-muted-foreground">None of the features in this model is a number in the current dataset.</p>;
    return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 p-6">
            <div className="space-y-6">
                {features.map(f => (
                    <div key={f.name}>
                        <div className="flex justify-between mb-2 text-sm">
                            <span className="font-medium">{f.name}</span>
                            <span className="tabular-nums">{formatValue(valueOf(f), { decimalPlaces: 2 })}</span>
                        </div>
                        <Slider min={f.min} max={f.max} step={(f.max - f.min) / 100 || 1} value={valueOf(f)} ariaLabelForHandle={f.name} onChange={value => setValues(v => ({ ...v, [f.name]: value as number }))} />
                    </div>
                ))}
            </div>
            <div>
                <p className="text-sm text-muted-foreground">Predicted {model.summary.targetVariable}</p>
                <p className="text-4xl font-semibold tabular-nums mt-1">{formatValue(predicted, { decimalPlaces: 2 })}</p>
            </div>
        </div>
    );
};

const Plot: FC<{ title: string; type: ChartType; labels?: string[]; datasets: { label: string; data: any[] }[]; axes?: [string, string] }> = ({ title, type, labels = [], datasets, axes }) => {
    const { dashboardDefaults } = useDashboard();
    // Stable, so moving between tabs or saving elsewhere does not redraw the chart
    const { widget, data } = useMemo(() => {
        const pill = (name: string) => ({ simpleName: name, formatting: { decimalPlaces: 2 } });
        return {
            widget: { chartType: type, colorPalette: dashboardDefaults.colorPalette, shelves: axes ? { columns: [pill(axes[0])], rows: [pill(axes[1])] } : { columns: [pill('')], values: [pill('')] } } as unknown as WidgetState,
            data: { type: 'chart' as const, chartType: type, labels, datasets },
        };
    }, [datasets]);
    return (
        <Card>
            <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
            <CardContent className="h-80"><EChartsComponent widget={widget} data={data} onElementClick={_.noop} onElementContextMenu={_.noop} /></CardContent>
        </Card>
    );
};

const PerformancePlots: FC<{ model: PredictiveModelResult }> = ({ model }) => {
    const isYesNo = model.summary.modelType === PredictiveModelType.LOGISTIC_REGRESSION;
    const { forecast, influence, fit, misses } = useMemo(() => {
        const sorted = _.orderBy(model.featureImportance, ['importance'], ['desc']);
        return {
            forecast: model.forecast && [{ label: 'So far', data: model.forecast.map(p => p.actual) }, { label: 'Forecast', data: model.forecast.map(p => p.predicted) }],
            influence: { labels: sorted.map(d => d.feature), datasets: [{ label: 'Share of influence, %', data: sorted.map(d => d.importance) }] },
            fit: [{ label: 'Rows', data: model.predictionVsActuals.map(p => ({ x: p.actual, y: p.predicted, r: 5 })) }],
            misses: [{ label: 'Rows', data: model.residuals.map(p => ({ x: p.predicted, y: p.residual, r: 5 })) }],
        };
    }, [model]);
    return (
        <div className="p-6 space-y-6">
            {forecast && <Plot title={`Forecast of ${model.summary.targetVariable}`} type={ChartType.LINE} labels={model.forecast!.map(p => p.label)} datasets={forecast} />}
            {!forecast && <Plot title="What matters most" type={ChartType.BAR} {...influence} />}
            {!isYesNo && <Plot title="Predicted and actual. A good model follows the diagonal." type={ChartType.SCATTER} datasets={fit} axes={['Actual', 'Predicted']} />}
            {!isYesNo && <Plot title="Misses. A pattern here means the model leaves something out." type={ChartType.SCATTER} datasets={misses} axes={['Predicted', 'Miss']} />}
        </div>
    );
};

const Summary: FC<{ model: PredictiveModelResult }> = ({ model }) => (
    <div className="p-6 space-y-6">
        <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Info size={18} /> Summary</CardTitle></CardHeader>
            <CardContent>
                <FormattedInsight text={model.summary.aiSummary} />
                <div className="mt-4 p-3 bg-secondary rounded-lg font-mono text-sm overflow-x-auto">
                    {model.summary.formula}
                </div>
            </CardContent>
        </Card>
        <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Info size={18} /> Performance metrics</CardTitle></CardHeader>
            <CardContent className="space-y-4">
                {model.performanceMetrics.map(metric => (
                    <div key={metric.name}>
                        <div className="flex justify-between items-baseline">
                            <h4 className="font-semibold">{metric.name}</h4>
                            <p className="font-mono text-lg font-bold text-primary">{formatValue(metric.value, {decimalPlaces: 3})}</p>
                        </div>
                        <p className="text-xs text-muted-foreground">{metric.interpretation}</p>
                    </div>
                ))}
            </CardContent>
        </Card>
        <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><ListNumbers size={18} /> Coefficients</CardTitle></CardHeader>
            <CardContent>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Feature</TableHead>
                            <TableHead>Coefficient</TableHead>
                            <TableHead>Std. Error</TableHead>
                            <TableHead>P-value</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {model.coefficients.map(coef => (
                            <TableRow key={coef.feature}>
                                <TableCell className="font-medium">{coef.feature}</TableCell>
                                <TableCell>{formatValue(coef.coefficient, {decimalPlaces: 4})}</TableCell>
                                <TableCell>{formatValue(coef.stdError, {decimalPlaces: 4})}</TableCell>
                                <TableCell className={cn(coef.pValue < 0.05 && "text-primary font-semibold")}>{formatValue(coef.pValue, {decimalPlaces: 4})}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </CardContent>
        </Card>
    </div>
)

const ResultTabs: FC<{ model: PredictiveModelResult }> = ({ model }) => {
    const [activeTab, setActiveTab] = useState(model.forecast ? 'plots' : 'summary');
    
    const tabs = [
        { id: 'summary', label: 'Summary', icon: <Info size={16} /> },
        { id: 'plots', label: 'Charts', icon: <LineChart size={16} /> },
    ];

    if (model.summary.modelType === PredictiveModelType.LINEAR_REGRESSION) {
         tabs.push({ id: 'simulator', label: 'Simulator', icon: <SlidersHorizontal size={16} /> });
    }

    const renderContent = () => {
        switch(activeTab) {
            case 'plots': return <PerformancePlots model={model} />;
            case 'simulator': return <Simulator model={model} />;
            case 'summary':
            default: return <Summary model={model} />;
        }
    };
    
    return (
        <div className="flex flex-col h-full">
            <div className="flex-shrink-0 border-b border-border flex items-center px-4">
                {tabs.map(tab => (
                    <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={cn('flex items-center gap-2 px-4 py-3 font-semibold text-sm transition-colors relative', activeTab === tab.id ? 'text-primary' : 'text-muted-foreground hover:text-foreground')}
                    >
                        {tab.icon} {tab.label}
                        {activeTab === tab.id && <MotionDiv layoutId="predictive-tab-underline" className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />}
                    </button>
                ))}
            </div>
            <div className="flex-grow overflow-y-auto bg-secondary/30">
                <AnimatePresence mode="wait">
                    <MotionDiv
                        key={activeTab}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                    >
                        {renderContent()}
                    </MotionDiv>
                </AnimatePresence>
            </div>
        </div>
    )
}

export const PredictiveStudioView: FC = () => {
    const { activeDataset, blendedFields, getRowsFor, addPredictiveModel, predictiveModels } = useDashboard();
    const [modelType, setModelType] = useState<PredictiveModelType | null>(null);
    const [targetVariable, setTargetVariable] = useState<Field | null>(null);
    const [featureVariables, setFeatureVariables] = useState<Field[]>([]);
    const [selectedModelId, setSelectedModelId] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);

    // Another dataset has other fields
    useEffect(() => {
        setTargetVariable(null);
        setFeatureVariables([]);
    }, [activeDataset?.id]);

    const yesNoFields = useMemo(() => blendedFields.dimensions.filter(field => {
        const values = new Set();
        for (const row of getRowsFor(field.name)) {
            if (row[field.name] != null) values.add(String(row[field.name]));
            if (values.size > 2) return false;
        }
        return values.size === 2;
    }), [blendedFields, getRowsFor]);
    const dateFields = blendedFields.dimensions.filter(f => f.type === FieldType.DATETIME);

    const availableModels: Record<PredictiveModelType, boolean> = {
        [PredictiveModelType.LINEAR_REGRESSION]: blendedFields.measures.length > 0,
        [PredictiveModelType.LOGISTIC_REGRESSION]: yesNoFields.length > 0,
        [PredictiveModelType.TIME_SERIES_FORECASTING]: blendedFields.measures.length > 0 && dateFields.length > 0,
    };
    const isForecast = modelType === PredictiveModelType.TIME_SERIES_FORECASTING;
    const availableTargets = modelType === PredictiveModelType.LOGISTIC_REGRESSION ? yesNoFields : blendedFields.measures;

    const availableFeatures = useMemo(() => {
        if (!targetVariable) return [];
        // Where a join repeats the target, only fields of its own source have one value per row
        const { dimensions, measures } = activeDataset?.getTableFor(targetVariable.name).fields ?? blendedFields;
        return isForecast ? dimensions.filter(f => f.type === FieldType.DATETIME) : [...dimensions, ...measures].filter(f => f.name !== targetVariable.name && !f.isCalculated);
    }, [targetVariable, activeDataset, blendedFields, isForecast]);

    const handleModelTypeSelect = (type: PredictiveModelType) => {
        setModelType(type);
        setTargetVariable(null);
        setFeatureVariables([]);
    };
    
    const handleRunModel = async () => {
        if (!modelType || !targetVariable || featureVariables.length === 0) return;
        setIsLoading(true);
        // Lets the button show that it is busy before the calculation takes the thread
        await new Promise(resolve => setTimeout(resolve, 30));
        try {
            const result = runPredictiveModel(modelType, targetVariable, featureVariables, getRowsFor(targetVariable.name));
            addPredictiveModel(result);
            setSelectedModelId(result.id);
        } catch (e) {
            notificationService.error((e as Error).message);
        } finally {
            setIsLoading(false);
        }
    };

    const toggleFeature = (field: Field) => {
        // A forecast follows one date
        if (isForecast) return setFeatureVariables([field]);
        setFeatureVariables(current => current.some(f => f.name === field.name) ? current.filter(f => f.name !== field.name) : [...current, field]);
    };
    
    const selectedModel = useMemo(() => predictiveModels.find(m => m.id === selectedModelId), [predictiveModels, selectedModelId]);

    const modelOptions: {type: PredictiveModelType, icon: ReactNode, desc: string}[] = [
        { type: PredictiveModelType.LINEAR_REGRESSION, icon: <TrendingUp size={20}/>, desc: "Predict a number from other fields." },
        { type: PredictiveModelType.LOGISTIC_REGRESSION, icon: <ToggleLeft size={20}/>, desc: "Predict one of two outcomes, such as yes or no." },
        { type: PredictiveModelType.TIME_SERIES_FORECASTING, icon: <Clock size={20}/>, desc: "Continue a number into the future." },
    ];
    
    return (
        <div className="h-full flex flex-col bg-background">
            <ViewHeader icon={<Brain size={24} />} title="Predict" showBackToDashboard={true} />
            <div className="flex-grow flex flex-col lg:flex-row min-h-0 max-lg:overflow-y-auto">
                <aside className="w-full lg:w-96 flex-shrink-0 bg-background border-r border-border flex flex-col p-6 space-y-8 overflow-y-auto">
                    <Step step={1} title="Select model type" isComplete={!!modelType} isEnabled={true}>
                        <div className="space-y-3">
                            {modelOptions.map(opt => (
                                <ModelTypeCard 
                                    key={opt.type}
                                    icon={opt.icon}
                                    title={opt.type}
                                    description={opt.desc}
                                    onClick={() => handleModelTypeSelect(opt.type)}
                                    isSelected={modelType === opt.type}
                                    isDisabled={!availableModels[opt.type]}
                                />
                            ))}
                        </div>
                    </Step>

                    <Step step={2} title="Select target variable" isComplete={!!targetVariable} isEnabled={!!modelType}>
                        <p className="text-muted-foreground mb-2">What do you want to predict?</p>
                        <select
                            aria-label="Field to predict"
                            value={targetVariable?.name || ''}
                            onChange={e => {
                                setTargetVariable(availableTargets.find(f => f.name === e.target.value) || null);
                                setFeatureVariables([]);
                            }}
                            className={inputClasses}
                            disabled={!modelType}
                        >
                            <option value="" disabled>Choose a field</option>
                            {availableTargets.map(f => <option key={f.name} value={f.name}>{f.simpleName}</option>)}
                        </select>
                    </Step>

                    <Step step={3} title="Select feature variables" isComplete={featureVariables.length > 0} isEnabled={!!targetVariable}>
                        <p className="text-muted-foreground mb-2">{isForecast ? 'Which date should it follow?' : 'What might influence it?'}</p>
                        <div className="max-h-48 overflow-y-auto space-y-2 p-2 bg-secondary rounded-lg border">
                            {targetVariable && availableFeatures.length === 0 && (
                                <p className="p-1.5 text-sm text-muted-foreground">{targetVariable.simpleName} has no {isForecast ? 'date' : 'other field'} in its own source, so there is nothing to go by.</p>
                            )}
                            {availableFeatures.map(field => (
                                <label key={field.name} className="flex items-center gap-2 p-1.5 rounded hover:bg-background cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={featureVariables.some(f => f.name === field.name)}
                                        onChange={() => toggleFeature(field)}
                                        className="h-4 w-4 rounded border-border text-primary focus:ring-ring"
                                    />
                                    <span>{field.simpleName}</span>
                                </label>
                            ))}
                        </div>
                    </Step>
                    
                    <div className="pt-6 border-t border-border flex-grow flex flex-col justify-end">
                        <Button
                            onClick={handleRunModel}
                            disabled={!targetVariable || featureVariables.length === 0 || isLoading}
                            className="w-full text-lg h-12"
                        >
                            {isLoading ? <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-current"></div> : <>Run model</>}
                        </Button>
                    </div>
                </aside>

                <div className="flex-grow max-lg:flex-shrink-0 min-h-0">
                    {selectedModel ? (
                        <ResultTabs key={selectedModel.id} model={selectedModel} />
                    ) : (
                        <div className="flex-grow flex items-center justify-center text-center p-8">
                            <div>
                                <Brain size={48} className="text-primary mx-auto mb-4" />
                                <h2 className="text-xl font-bold font-display">No model yet</h2>
                                <p className="text-muted-foreground mt-2 max-w-sm">Configure your model on the left to get started. Once you run a model, the results will appear here.</p>
                            </div>
                        </div>
                    )}
                </div>

                <ModelHistoryPanel models={predictiveModels} selectedModelId={selectedModelId} onSelectModel={setSelectedModelId} />
            </div>
        </div>
    );
};
