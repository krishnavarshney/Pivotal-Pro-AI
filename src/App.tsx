import { useEffect, FC } from 'react';
import { useDashboard } from './contexts/DashboardProvider';
import { FileDropLayer } from './components/data/FileDrop';
import { ModalsContainer } from './components/ModalsContainer';
import { MainView } from './views/MainView';
import { CustomDragLayer } from './components/ui/CustomDragLayer';
import { ToastContainer } from './components/ui/Toast';
import { LoadingOverlay } from './components/ui/LoadingOverlay';
import { ContextMenu } from './components/ui/ContextMenu';
import { useAuth } from './contexts/AuthProvider';
import { AuthView } from './views/auth/AuthView';
import { UploadProgressModal } from './components/ui/UploadProgressModal';
import { useData } from './contexts/DataContext';
import { chartSurface, customThemeVars } from './utils/theme';
import { hasOpenLayer } from './hooks/useLayer';

const UIManagers: FC = () => {
    const { loadingState, contextMenu, closeContextMenu } = useDashboard();
    const { uploadProgress, setUploadProgress } = useData();
    
    return (
        <>
            <CustomDragLayer />
            <ToastContainer />
            {loadingState.isLoading && <LoadingOverlay message={loadingState.message} />}
            {contextMenu && <ContextMenu {...contextMenu} onClose={closeContextMenu} />}
            <UploadProgressModal 
                progress={uploadProgress} 
                onClose={() => setUploadProgress(null)} 
            />
        </>
    )
}

const App: FC = () => {
    const { 
        openCommandPalette, 
        dashboardMode, 
        themeConfig, 
        openWidgetEditorForNewWidget,
        setView
    } = useDashboard();
    const { user, isAuthenticated, isLoading, sharedPage } = useAuth();
    const isVisitor = user?.kind === 'visitor';

    useEffect(() => {
        if (!isAuthenticated || isVisitor) return;
        const handler = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement;
            const isInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable;

            // A shortcut under an open dialog would act behind it, and Shift+N would replace unsaved work
            if (isInput || hasOpenLayer()) return;

            // Command Palette: / or Ctrl+K
            if (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key === 'k')) {
                e.preventDefault();
                openCommandPalette();
            }

            // Create Widget: Shift + N
            if (e.shiftKey && (e.key === 'N' || e.key === 'n')) {
                e.preventDefault();
                openWidgetEditorForNewWidget();
            }

            // Settings: Shift + S
            if (e.shiftKey && (e.key === 'S' || e.key === 's')) {
                e.preventDefault();
                setView('settings');
            }
        };

        window.addEventListener('keydown', handler);
        return () => {
            window.removeEventListener('keydown', handler);
        };
    }, [isAuthenticated, isVisitor, openCommandPalette, openWidgetEditorForNewWidget, setView]);

    useEffect(() => {
        const body = document.body;
        // A custom theme can have dark cards in light mode, and the red and green on them must stay readable
        body.classList.toggle('dark', chartSurface(themeConfig).mode === 'dark');
        const isCustom = themeConfig.name === 'custom';
        body.dataset.theme = isCustom ? 'pivotal-pro' : themeConfig.name;
        const vars = isCustom ? customThemeVars(themeConfig.custom) : {};
        Object.entries(vars).forEach(([name, value]) => body.style.setProperty(name, value));
        return () => Object.keys(vars).forEach(name => body.style.removeProperty(name));
    }, [themeConfig]);
    
    useEffect(() => {
        document.body.classList.toggle('comment-mode', dashboardMode === 'comment');
        document.body.classList.toggle('edit-mode', dashboardMode === 'edit');
    }, [dashboardMode]);
    
    if (isLoading) {
        return <LoadingOverlay message="Loading..." />;
    }

    if (sharedPage?.error) {
        return (
            <main className="flex h-[100dvh] flex-col items-center justify-center gap-4 p-6 text-center">
                <h1 className="text-xl font-semibold">This page cannot be opened</h1>
                <p className="max-w-md text-muted-foreground">{sharedPage.error}</p>
                <a href="/" className="text-primary hover:underline">Go to Pivotal Pro</a>
            </main>
        );
    }

    return (
        <>
            {isAuthenticated ? <MainView /> : <AuthView />}
            {isAuthenticated && <ModalsContainer />}
            {!isVisitor && <FileDropLayer />}
            <UIManagers />
        </>
    );
}

export default App;