import { AGGREGATIONS } from '../../utils/dataProcessing/aggregation';
import React, { useState, useMemo, useRef, FC } from 'react';
import { useEscape, useFocusTrap } from '../../hooks/useLayer';
import { useDashboard } from '../../contexts/DashboardProvider';
import { DataProcessor } from '../common/DataProcessor';
import { motion, AnimatePresence } from 'motion/react';
import { X, Sparkle, Table, Settings, Download, RefreshCw, FileText, Image as ImageIcon } from 'lucide-react';
import { TextShimmer } from '../arc/TextShimmer';
import { Button } from '../ui/Button';
import { Pill, WidgetState } from '../../utils/types';
import { cn } from '../ui/utils';
import { FormattedInsight } from '../ui/FormattedInsight';
import { applyFilters } from '../../utils/dataProcessing/filtering';
import * as _ from 'lodash-es';
import { formatValue } from '../../utils/dataProcessing/formatting';

const InspectorTabButton: FC<{ icon: React.ReactNode; label: string; isActive: boolean; onClick: () => void; }> = ({ icon, label, isActive, onClick }) => (
    <button
        onClick={onClick}
        className={cn(
            "relative flex flex-1 items-center justify-center gap-1.5 border-b-2 px-2 py-3.5 text-sm font-medium transition-colors [&>svg]:h-4 [&>svg]:w-4",
            isActive ? 'text-primary border-primary' : 'text-muted-foreground hover:text-foreground border-transparent'
        )}
    >
        {icon}
        {label}
    </button>
);

const AiSummaryTab: React.FC<{ widget: WidgetState }> = ({ widget }) => {
    const { getWidgetAnalysisText } = useDashboard();
    const [summary, setSummary] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const generateSummary = async () => {
        setIsLoading(true);
        setError(null);
        try {
            const result = await getWidgetAnalysisText(widget);
            setSummary(result);
        } catch (e) {
            setError((e as Error).message);
        } finally {
            setIsLoading(false);
        }
    };

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center text-muted-foreground p-8 space-y-2">
                <TextShimmer>AI is analyzing...</TextShimmer>
            </div>
        );
    }

    if (error) {
        return (
            <div className="space-y-4 text-center">
                <p className="text-destructive text-sm p-4 bg-destructive/10 rounded-lg">{error}</p>
                <Button variant="outline" size="sm" onClick={generateSummary} disabled={isLoading} className="w-full">
                    <RefreshCw size={14} /> Try again
                </Button>
            </div>
        );
    }

    if (summary) {
        return (
            <div className="space-y-4">
                <FormattedInsight text={summary} />
                <Button variant="outline" size="sm" onClick={generateSummary} disabled={isLoading} className="w-full">
                    <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} /> Regenerate
                </Button>
            </div>
        );
    }
    
    // Initial state
    return (
        <div className="flex flex-col items-center justify-center text-center p-4">
            <Sparkle size={32} className="mb-4 text-primary opacity-50"/>
            <h4 className="font-semibold text-foreground">Unlock AI insights</h4>
            <p className="text-sm mt-1 mb-6 text-muted-foreground">Generate a summary and find key observations about this widget's data.</p>
            <Button 
                size="lg" 
                onClick={generateSummary} 
                disabled={isLoading} 
                className="w-full"
            >
                <Sparkle size={16} /> Generate AI insights
            </Button>
        </div>
    );
};

const DataTab: React.FC<{ widget: WidgetState }> = ({ widget }) => {
    const { getWidgetDataset, globalFilters, crossFilter, controlFilters } = useDashboard();
    const { rows, dataset } = getWidgetDataset(widget);

    const { data, headers } = useMemo(() => {
        const allFilters = [...globalFilters, ...(widget.shelves.filters || []), ...(crossFilter && crossFilter.sourceWidgetId !== widget.id ? [crossFilter.filter] : []), ...Object.values(controlFilters)];
        const filteredData = applyFilters(rows, allFilters.filter(f => dataset?.fieldNames.has(f.name)));
        
        // FIX: Explicitly filter out undefined shelves and ensure type safety to resolve 'unknown' type errors.
        const allPillNames = new Set(
            Object.values(widget.shelves)
                .filter((shelf): shelf is Pill[] => Array.isArray(shelf))
                .flatMap(shelf => shelf.map(pill => pill.name))
        );
        const allFields = dataset ? [...dataset.fields.dimensions, ...dataset.fields.measures] : [];

        const displayHeaders = Array.from(allPillNames).map(name => {
            const field = allFields.find(f => f.name === name);
            return { key: name, title: field?.simpleName || name };
        });

        const displayData = filteredData.slice(0, 200).map(row => _.pick(row, Array.from(allPillNames)));

        return { data: displayData, headers: displayHeaders };
    }, [widget, rows, dataset, globalFilters, crossFilter, controlFilters]);

    if (data.length === 0) {
        return <p className="text-muted-foreground text-sm text-center p-4">No underlying data to display for this configuration.</p>;
    }

    return (
        <div className="overflow-auto">
            <table className="w-full text-xs">
                <thead>
                    <tr className="border-b border-border">
                        {headers.map(h => <th key={h.key} className="p-2 text-left font-semibold text-muted-foreground">{h.title}</th>)}
                    </tr>
                </thead>
                <tbody>
                    {data.map((row, i) => (
                        <tr key={i} className="border-b border-border/50">
                            {/* FIX: Use `formatValue` for robust type handling and correct display of cell content. */}
                            {headers.map(h => <td key={h.key} className="p-2 truncate">{formatValue((row as any)[h.key])}</td>)}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
};

const PillDisplay: FC<{ pill: Pill }> = ({pill}) => {
    const isMeasure = pill.type === 'measure';
    const text = isMeasure ? AGGREGATIONS[pill.aggregation].label(pill.simpleName) : pill.simpleName;
    return <div className="text-xs font-semibold bg-secondary px-2 py-1 rounded-md text-secondary-foreground truncate">{text}</div>
}

const PropertiesTab: React.FC<{ widget: WidgetState }> = ({ widget }) => {
    return (
        <div className="space-y-4">
            {Object.entries(widget.shelves).map(([shelfId, pills]) => {
                if (!pills || pills.length === 0) return null;
                return (
                    <div key={shelfId}>
                        <h4 className="text-sm font-semibold text-muted-foreground capitalize mb-2">{shelfId}</h4>
                        <div className="flex flex-col gap-2">
                            {pills.map(pill => <PillDisplay key={pill.id} pill={pill} />)}
                        </div>
                    </div>
                )
            })}
        </div>
    );
};

const ExportTab: React.FC<{ widget: WidgetState }> = ({ widget }) => {
    const { exportWidget } = useDashboard();

    const handleExportPNG = async () => {
        const element = document.getElementById(`focus-widget-panel-${widget.id}`);
        if (!element) return;
        const { default: html2canvas } = await import('html2canvas-pro');
        const canvas = await html2canvas(element, { scale: 2, backgroundColor: null });
        const link = document.createElement('a');
        link.download = `${widget.title.replace(/ /g, '_')}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
    };

    return (
        <div className="space-y-3">
            <Button variant="outline" className="w-full justify-start" onClick={handleExportPNG}>
                <ImageIcon size={16}/> Export as PNG
            </Button>
            <Button variant="outline" className="w-full justify-start" onClick={() => exportWidget(widget, 'CSV')}>
                <FileText size={16}/> Export data as CSV
            </Button>
            <Button variant="outline" className="w-full justify-start" onClick={() => exportWidget(widget, 'XLSX')}>
                <Table size={16}/> Export data to Excel
            </Button>
        </div>
    );
};

const FocusInspectorPanel: React.FC<{ widget: WidgetState }> = ({ widget }) => {
    const { isAiReady } = useDashboard();
    const [activeTab, setActiveTab] = useState<'ai' | 'data' | 'properties' | 'export'>(isAiReady ? 'ai' : 'data');
    
    return (
        <div className="flex flex-col h-full">
            <header className="flex-shrink-0 border-b border-border/50 flex items-center">
                {isAiReady && <InspectorTabButton label="Summary" icon={<Sparkle size={18}/>} isActive={activeTab === 'ai'} onClick={() => setActiveTab('ai')} />}
                <InspectorTabButton label="Data" icon={<Table size={18}/>} isActive={activeTab === 'data'} onClick={() => setActiveTab('data')} />
                <InspectorTabButton label="Properties" icon={<Settings size={18}/>} isActive={activeTab === 'properties'} onClick={() => setActiveTab('properties')} />
                <InspectorTabButton label="Export" icon={<Download size={18}/>} isActive={activeTab === 'export'} onClick={() => setActiveTab('export')} />
            </header>
            <div className="flex-grow min-h-0 overflow-y-auto">
                <AnimatePresence mode="wait">
                    <motion.div
                        key={activeTab}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="p-4"
                    >
                        {activeTab === 'ai' && <AiSummaryTab widget={widget} />}
                        {activeTab === 'data' && <DataTab widget={widget} />}
                        {activeTab === 'properties' && <PropertiesTab widget={widget} />}
                        {activeTab === 'export' && <ExportTab widget={widget} />}
                    </motion.div>
                </AnimatePresence>
            </div>
        </div>
    );
};

/** Its own component, so that focus moves in when the window opens and goes back when it closes. */
const FocusOverlay: React.FC<{ label: string; onClose: () => void; children: React.ReactNode }> = ({ label, onClose, children }) => {
    const ref = useRef<HTMLDivElement>(null);
    useFocusTrap(ref);
    return (
        <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-label={label}
            tabIndex={-1}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="fixed inset-0 z-[100] bg-[color-mix(in_srgb,var(--ink)_58%,transparent)] flex items-center justify-center p-4 pt-14 md:px-8 md:pb-8 focus:outline-none"
            onClick={onClose}
        >
            {children}
        </motion.div>
    );
};

export const FocusWidgetModal: React.FC = () => {
    const { focusedWidgetId, setFocusedWidgetId, activePage } = useDashboard();
    const widget = activePage?.widgets.find(w => w.id === focusedWidgetId);

    useEscape(Boolean(widget), () => setFocusedWidgetId(null));

    return (
         <AnimatePresence>
            {widget && (
                <FocusOverlay key="focus" label={widget.title} onClose={() => setFocusedWidgetId(null)}>
                    <div className="w-full h-full flex flex-col md:flex-row gap-3" onClick={e => e.stopPropagation()}>
                        <motion.div
                            layoutId={`widget-container-${widget.id}`}
                            className="flex-[3] min-w-0 bg-card border border-border rounded-xl flex flex-col h-full overflow-hidden"
                            transition={{ type: 'spring', visualDuration: 0.35, bounce: 0 }}
                        >
                            <div id={`focus-widget-panel-${widget.id}`} className="flex flex-col h-full">
                                <header className="flex items-center px-5 pt-5 pb-2 flex-shrink-0">
                                    <h3 className="font-display text-xl font-bold text-foreground">{widget.title}</h3>
                                </header>
                                <div className="flex-grow min-h-0 w-full">
                                    <DataProcessor widget={widget} />
                                </div>
                            </div>
                        </motion.div>
        
                        <motion.div 
                            initial={{ opacity: 0, x: 20 }}
                            animate={{ opacity: 1, x: 0, transition: { delay: 0.2 } }}
                            exit={{ opacity: 0, x: 20 }}
                            className="flex-1 max-w-sm w-full md:w-auto bg-card border border-border rounded-xl flex flex-col h-full overflow-hidden"
                        >
                            <FocusInspectorPanel widget={widget} />
                        </motion.div>
                    </div>
                    
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.2 }}} exit={{ opacity: 0 }}>
                        <Button
                            variant="ghost"
                            size="icon"
                            className="absolute right-3 top-2 text-white hover:bg-white/15 hover:text-white max-md:top-3 max-md:rounded-full max-md:bg-[var(--ink)] max-md:hover:bg-[var(--ink)] md:right-7"
                            onClick={() => setFocusedWidgetId(null)}
                            aria-label="Close"
                        >
                            <X size={20} />
                        </Button>
                    </motion.div>
                </FocusOverlay>
            )}
        </AnimatePresence>
    );
};