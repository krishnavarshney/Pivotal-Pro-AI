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
import { UploadProgressModal } from './components/ui/UploadProgressModal';
import { useData } from './contexts/DataContext';
import { useThemeOnPage } from './hooks/useThemeOnPage';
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
    const isVisitor = useAuth().user?.kind === 'visitor';

    useEffect(() => {
        if (isVisitor) return;
        const handler = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement;
            const isInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable || target.role === 'combobox'; // On a closed list, letters jump to an option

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
    }, [isVisitor, openCommandPalette, openWidgetEditorForNewWidget, setView]);

    useThemeOnPage(themeConfig);

    useEffect(() => {
        document.body.classList.toggle('comment-mode', dashboardMode === 'comment');
        document.body.classList.toggle('edit-mode', dashboardMode === 'edit');
    }, [dashboardMode]);
    
    return (
        <>
            <MainView />
            <ModalsContainer />
            {!isVisitor && <FileDropLayer />}
            <UIManagers />
        </>
    );
}

export default App;