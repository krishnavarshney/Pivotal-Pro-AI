import { ComponentType, FC, lazy, Suspense, useEffect, useRef } from 'react';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { DATA_VIEWS, DataHeader } from '../components/common/DataHeader';
import { AppSidebar } from '../components/dashboard/Sidebar';
import { HelpOverlay } from '../components/help/HelpOverlay';
import { CurrentView } from '../utils/types';
import { Button } from '../components/ui/Button';
import { useAuth } from '../contexts/AuthProvider';
import { TextShimmer } from '../components/arc/TextShimmer';
import { useDashboard } from '../contexts/DashboardProvider';
import { DashboardHomeView } from './DashboardHomeView';
import { EmptyStateView } from './EmptyStateView';

const DashboardView = lazy(() => import('./DashboardView').then(m => ({ default: m.DashboardView })));

/** Loaded on first use, so opening a page does not download the other screens. */
const VIEWS: Record<string, ComponentType> = {
    admin: lazy(() => import('./AdminView').then(m => ({ default: m.AdminView }))),
    datasources: lazy(() => import('./DataSourcesView').then(m => ({ default: m.DataSourcesView }))),
    explorer: lazy(() => import('./DataExplorerView').then(m => ({ default: m.DataExplorerView }))),
    stories: lazy(() => import('./DataStoryView').then(m => ({ default: m.DataStoryView }))),
    studio: lazy(() => import('./DataStudioView').then(m => ({ default: m.DataStudioView }))),
    modeler: lazy(() => import('./DataModelerView').then(m => ({ default: m.DataModelerView }))),
    settings: lazy(() => import('./SettingsView').then(m => ({ default: m.SettingsView }))),
    summary: lazy(() => import('./DataSummaryView').then(m => ({ default: m.DataSummaryView }))),
    templates: lazy(() => import('./TemplateLibraryView').then(m => ({ default: m.TemplateLibraryView }))),
    predictive: lazy(() => import('./PredictiveStudioView').then(m => ({ default: m.PredictiveStudioView }))),
    insightHub: lazy(() => import('./InsightHubView').then(m => ({ default: m.InsightHubView }))),
};

const NAMES: Record<CurrentView, string> = {
    dashboard: 'All pages', explorer: 'Browse data', studio: 'Clean data', modeler: 'Join data', datasources: 'Data', summary: 'Data summary', stories: 'Stories',
    settings: 'Settings', admin: 'Admin', templates: 'Templates', predictive: 'Predict', insightHub: 'Find what changed',
};

const Spinner: FC = () => (
    <div className="h-full min-h-40 flex items-center justify-center">
        <TextShimmer>Loading...</TextShimmer>
    </div>
);

export const MainView: FC = () => {
    const { currentView, dataSources, workspaces, activePage, isWorkspacesLoading, isDataSourcesLoading, loadError, reload } = useDashboard();
    const { user } = useAuth();
    const name = currentView === 'dashboard' && activePage ? activePage.name : NAMES[currentView];
    const main = useRef<HTMLElement>(null);
    useEffect(() => {
        document.title = `${name} - Pivotal Pro`;
        // The button that led here may be gone. The Tab key then goes on from the new view, not from the top.
        if (document.activeElement === document.body) main.current?.focus({ preventScroll: true });
        return () => { document.title = 'Pivotal Pro'; };
    }, [name]);

    if (loadError) {
        return (
            <div className="h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
                <h1 className="text-xl font-semibold">Your workspace could not be loaded</h1>
                <p className="text-muted-foreground max-w-md">{loadError}</p>
                <Button onClick={reload}>Try again</Button>
            </div>
        );
    }
    if (isWorkspacesLoading || isDataSourcesLoading) return <div className="h-screen"><Spinner /></div>;

    let View = VIEWS[currentView];
    if (dataSources.size === 0 && DATA_VIEWS.includes(currentView)) View = VIEWS.datasources;
    if (currentView === 'admin' && user?.role !== 'ADMIN') View = DashboardHomeView;
    if (!View) {
        const hasPages = workspaces.some(ws => ws.pages?.length > 0);
        View = currentView === 'dashboard' && activePage ? DashboardView : hasPages || dataSources.size > 0 ? DashboardHomeView : EmptyStateView;
    }

    return (
        <div className="flex h-screen bg-background">
            {user?.kind !== 'visitor' && <AppSidebar />}
            {/* A screen reader says where a click led */}
            <p role="status" className="sr-only">{name}</p>
            <main ref={main} tabIndex={-1} aria-label={name} className="flex min-w-0 flex-1 flex-col overflow-hidden outline-none">
                {DATA_VIEWS.includes(currentView) && <DataHeader />}
                <div key={`${currentView}-${activePage?.id || 'no-page'}`} className="relative min-h-0 flex-1">
                    <ErrorBoundary><Suspense fallback={<Spinner />}><View /></Suspense></ErrorBoundary>
                </div>
            </main>
            {user?.kind !== 'visitor' && <HelpOverlay />}
        </div>
    );
};
