import { FC, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthProvider';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useFileDrop, useFileTarget } from '../../hooks/useFileDrop';
import { notificationService } from '../../services/notificationService';
import { DropSheets } from '../arc/DropSheets';

/** Every file input that brings in data takes these. */
export const DATA_FILES = '.csv,.tsv,.txt,.xlsx,.xls,.json';

/** Dropped on the sign-in page. It waits here while the trial opens, because that starts the app anew. */
let waitingFile: File | null = null;

/** Lies over the window while a file is held above it. */
export const FileDropLayer: FC = () => {
    const { isAuthenticated, user, startTrial } = useAuth();
    const { addDataSourceFromFile, workspaces, isWorkspacesLoading, isDataSourcesLoading } = useDashboard();
    const isOpen = workspaces.length > 0 && !isWorkspacesLoading && !isDataSourcesLoading;
    useEffect(() => {
        if (!waitingFile || user?.kind !== 'guest' || !isOpen) return;
        void addDataSourceFromFile(waitingFile);
        waitingFile = null;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user, isOpen]);
    useFileTarget(isAuthenticated
        ? { label: 'Drop to add it as data', onFile: file => void addDataSourceFromFile(file) }
        : { label: 'Drop to try it, without an account', onFile: file => { waitingFile = file; startTrial().catch((e: Error) => notificationService.error(e.message)); } });
    const label = useFileDrop();
    if (!label) return null;
    return (
        <div className="file-drop pointer-events-none fixed inset-0 z-[190] bg-background/85 p-4">
            <div className="flex h-full flex-col items-center justify-center gap-4 rounded-2xl border-2 border-primary">
                <DropSheets isOpen />
                <p role="status" className="text-2xl font-semibold tracking-tight">{label}</p>
            </div>
        </div>
    );
};

/** The place to choose a file. The drop itself works in the whole window. */
export const FileChoice: FC<{ onClick: () => void }> = ({ onClick }) => (
    <button onClick={onClick} className="group flex w-full items-center gap-2 rounded-xl border border-dashed border-muted-foreground/50 bg-card p-4 text-left transition-colors hover:border-primary hover:bg-accent focus-visible:border-primary">
        <DropSheets />
        <span>
            <span className="block font-medium"><span className="hidden [@media(hover:hover)]:inline">Drop a file here, or choose one</span><span className="[@media(hover:hover)]:hidden">Choose a file</span></span>
            <span className="mt-0.5 block text-sm text-muted-foreground">CSV, TSV, Excel or JSON</span>
        </span>
    </button>
);
