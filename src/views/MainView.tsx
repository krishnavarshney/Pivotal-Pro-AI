import { ComponentType, FC, lazy, Suspense } from 'react';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { DATA_VIEWS } from '../components/common/DataHeader';
import { AppSidebar } from '../components/dashboard/Sidebar';
import { Button } from '../components/ui/Button';
import { useAuth } from '../contexts/AuthProvider';
import { useDashboard } from '../contexts/DashboardProvider';
import { DashboardHomeView } from './DashboardHomeView';
import { DashboardView } from './DashboardView';
import { EmptyStateView } from './EmptyStateView';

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

const Spinner: FC = () => (
    <div className="h-full min-h-40 flex items-center justify-center" role="status" aria-label="Loading">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary" />
    </div>
);

export const MainView: FC = () => {
    const { currentView, dataSources, workspaces, activePage, isWorkspacesLoading, isDataSourcesLoading, loadError, reload } = useDashboard();
    const { user } = useAuth();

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
        <div className="flex h-screen bg-transparent p-4 gap-4">
            <AppSidebar />
            <main className="flex-1 relative overflow-hidden rounded-xl">
                <div key={`${currentView}-${activePage?.id || 'no-page'}`} className="absolute inset-0">
                    <ErrorBoundary><Suspense fallback={<Spinner />}><View /></Suspense></ErrorBoundary>
                </div>
            </main>
        </div>
    );
};
