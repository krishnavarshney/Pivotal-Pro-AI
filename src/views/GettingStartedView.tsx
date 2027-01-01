import { FC } from 'react';
import { BarChart3, Lightbulb, Sparkles, Table2 } from 'lucide-react';
import { SidebarTrigger } from '../components/ui/sidebar';
import { useDashboard } from '../contexts/DashboardProvider';
import { Choice } from './EmptyStateView';

export const GettingStartedView: FC = () => {
    const { openWidgetEditorModal, setView, activeDataset, activeSourceId, openAiInsightStarterModal, isAiReady } = useDashboard();
    return (
        <div className="h-full overflow-auto flex items-center justify-center p-6 bg-background">
            <SidebarTrigger className="absolute left-4 top-3" />
            <div className="w-full max-w-xl">
                <h1 className="font-display text-4xl font-bold leading-tight">This page is empty</h1>
                {activeDataset && <p className="text-muted-foreground mt-2">It will use {activeDataset.name}.</p>}
                <div className="mt-8 bg-card border border-border rounded-xl divide-y divide-border overflow-hidden">
                    {activeDataset && <Choice icon={<Lightbulb size={22} />} title="Suggest charts from the data" description="See what is in it, with a page to start from" onClick={() => setView('summary', { sourceId: activeSourceId })} />}
                    <Choice icon={<BarChart3 size={22} />} title="New widget" description="Pick fields and a chart type" onClick={() => openWidgetEditorModal()} />
                    <Choice icon={<Table2 size={22} />} title="Look at the data first" description="Search, sort and filter every row" onClick={() => setView('explorer')} />
                    {isAiReady && <Choice icon={<Sparkles size={22} />} title="Let AI suggest charts" description="Builds a few charts from your fields" onClick={openAiInsightStarterModal} />}
                </div>
            </div>
        </div>
    );
};
