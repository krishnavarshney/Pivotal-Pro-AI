import { FC, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeftRight, BarChart3, Bookmark, CircleDot, Lightbulb, LineChart, PieChart, Plus, X } from 'lucide-react';
import { useDashboard } from '../contexts/DashboardProvider';
import { ViewHeader } from '../components/common/ViewHeader';
import { DatasetSelector } from '../components/dashboard/DatasetSelector';
import { EmptyState } from '../components/arc/EmptyState';
import { SegmentedControl } from '../components/arc/SegmentedControl';
import { Button } from '../components/ui/Button';
import { cn } from '../components/ui/utils';
import { notificationService } from '../services/notificationService';
import { findInsights } from '../utils/insights';
import { Insight, InsightStatus, InsightType } from '../utils/types';

const ICONS: Record<InsightType, typeof LineChart> = {
    [InsightType.TREND]: LineChart,
    [InsightType.ANOMALY]: AlertTriangle,
    [InsightType.DISTRIBUTION]: PieChart,
    [InsightType.OUTLIER]: CircleDot,
    [InsightType.CORRELATION]: ArrowLeftRight,
};

const Finding: FC<{ insight: Insight; source?: string; canChart: boolean; onDismiss: () => void }> = ({ insight, source, canChart, onDismiss }) => {
    const { updateInsightStatus, inspectInsight } = useDashboard();
    const Icon = ICONS[insight.type] ?? Lightbulb;
    const isSaved = insight.status === InsightStatus.SAVED;
    return (
        <li className="py-5 flex gap-4">
            <Icon size={20} className="mt-0.5 flex-shrink-0 text-primary" aria-hidden />
            <div className="min-w-0 flex-1">
                <h3 className="font-semibold text-foreground break-words">{insight.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground leading-relaxed break-words">{insight.description}</p>
                {source && <p className="mt-1 text-xs text-muted-foreground break-words">{source}</p>}
                <div className="mt-3 flex flex-wrap gap-1 sm:gap-2">
                    {canChart && <Button size="sm" variant="outline" onClick={() => void inspectInsight(insight)}><BarChart3 size={16} className="max-sm:hidden" /> Make a chart</Button>}
                    <Button size="sm" variant="ghost" className="max-sm:px-2" onClick={() => updateInsightStatus(insight, isSaved ? InsightStatus.NEW : InsightStatus.SAVED)}>
                        <Bookmark size={16} className={cn(isSaved && 'fill-current text-primary')} /> {isSaved ? 'Saved' : 'Save'}
                    </Button>
                    <Button size="sm" variant="ghost" className="max-sm:px-2" onClick={onDismiss}><X size={16} className="max-sm:hidden" /> Dismiss</Button>
                </div>
            </div>
        </li>
    );
};

export const InsightHubView: FC = () => {
    const { insights, activeDataset, getWidgetDataset, updateInsightStatus, generateNewInsights, isAiReady, openAddDataSourceModal, reloadRows } = useDashboard();
    const [isRetrying, setIsRetrying] = useState(false);
    const [tab, setTab] = useState<'all' | 'saved'>('all');
    const listRef = useRef<HTMLDivElement>(null);

    const found = useMemo(() => (activeDataset?.getTables() ?? []).flatMap(({ rows, fields }) => findInsights(rows, fields)).map((finding): Insight => ({
        ...finding, status: InsightStatus.NEW, dataSource: activeDataset?.name ?? '', timestamp: new Date().toISOString(),
    })), [activeDataset]);

    // What the data says now comes first, then what was kept from other data, earlier data or AI
    const stored = new Map(insights.map(insight => [insight.id, insight]));
    const foundIds = new Set(found.map(({ id }) => id));
    const kept = insights.filter(({ id }) => !foundIds.has(id));
    const all = [...found.map(insight => ({ ...insight, status: stored.get(insight.id)?.status ?? insight.status })), ...kept]
        .filter(insight => insight.status !== InsightStatus.DISMISSED);
    const saved = all.filter(insight => insight.status === InsightStatus.SAVED);
    const shown = tab === 'saved' ? saved : all;

    const broken = activeDataset?.sources.filter(source => source.status === 'error' && source.data.length === 0) ?? [];
    const retry = async () => {
        setIsRetrying(true);
        await Promise.all(broken.map(reloadRows));
        setIsRetrying(false);
    };

    const dismiss = (insight: Insight) => {
        updateInsightStatus(insight, InsightStatus.DISMISSED);
        // The button that had the focus is gone
        listRef.current?.focus();
        notificationService.success('Finding dismissed.', {
            duration: 10_000,
            action: { label: 'Undo', onClick: () => { updateInsightStatus(insight, insight.status); listRef.current?.focus(); } },
        });
    };

    const empty = tab === 'saved' ? <EmptyState title="Nothing saved yet">Save a finding to keep it here.</EmptyState>
        : !activeDataset ? (
            <EmptyState title="There is no data yet">
                <p>Add a file and this screen shows what stands out in it.</p>
                <Button className="mt-6" onClick={openAddDataSourceModal}><Plus size={16} /> Add data</Button>
            </EmptyState>
        )
        : broken.length > 0 ? null
        : found.length > 0 ? <EmptyState title="Nothing left to show">You dismissed everything that stood out in {activeDataset.name}.</EmptyState>
        : <EmptyState title="Nothing stands out">We looked in {activeDataset.name} for changes over time, groups that hold much of a total or lose money, unusual values and numbers that move together.</EmptyState>;

    return (
        <div className="h-full flex flex-col bg-background">
            <ViewHeader icon={<Lightbulb size={24} />} title="Find what changed">
                <DatasetSelector />
            </ViewHeader>
            <div className="flex-1 overflow-y-auto px-6 py-4">
                <div className="max-w-3xl mx-auto">
                    <div className="flex items-center justify-between gap-2">
                        <SegmentedControl label="Show" value={tab} onChange={setTab} options={[{ value: 'all', label: 'All', count: all.length }, { value: 'saved', label: 'Saved', count: saved.length }]} />
                        {isAiReady && activeDataset && broken.length === 0 && <Button size="sm" variant="secondary" onClick={() => void generateNewInsights()}>Ask AI for more</Button>}
                    </div>
                    <div ref={listRef} tabIndex={-1} className="outline-none">
                        {tab === 'all' && broken.length > 0 && (
                            <EmptyState title={`${broken.map(({ name }) => name).join(' and ')} could not be loaded`}>
                                <p role="alert">So we could not look for what stands out in {broken.length > 1 ? 'them' : 'it'}.</p>
                                <Button className="mt-6" onClick={() => void retry()} disabled={isRetrying}>{isRetrying ? 'Loading...' : 'Try again'}</Button>
                            </EmptyState>
                        )}
                        {shown.length === 0 ? empty : (
                            <ul className="divide-y divide-border">
                                {shown.map(insight => (
                                    <Finding
                                        key={insight.id} insight={insight} onDismiss={() => dismiss(insight)}
                                        source={foundIds.has(insight.id) ? undefined : `${insight.dataSource}, ${new Date(insight.timestamp).toLocaleDateString()}`}
                                        canChart={insight.widget ? getWidgetDataset(insight.widget).missing.length === 0 : isAiReady}
                                    />
                                ))}
                            </ul>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};
