import { FC, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthProvider';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useFileTarget } from '../../hooks/useFileDrop';
import { DropSheets } from '../arc/DropSheets';
import { DropLayer, waitingFile } from './DropLayer';

/** Every file input that brings in data takes these. */
export const DATA_FILES = '.csv,.tsv,.txt,.xlsx,.xls,.json';

export const FileDropLayer: FC = () => {
    const { user } = useAuth();
    const { addDataSourceFromFile, workspaces, isWorkspacesLoading, isDataSourcesLoading } = useDashboard();
    const isOpen = workspaces.length > 0 && !isWorkspacesLoading && !isDataSourcesLoading;
    useEffect(() => {
        const file = waitingFile.current;
        if (!file || user?.kind !== 'guest' || !isOpen) return;
        waitingFile.current = null;
        void addDataSourceFromFile(file);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user, isOpen]);
    useFileTarget({ label: 'Drop to add it as data', onFile: file => void addDataSourceFromFile(file) });
    return <DropLayer />;
};

/** The place to choose a file. The drop itself works in the whole window. */
export const FileChoice: FC<{ onClick: () => void }> = ({ onClick }) => (
    <button data-help="choose-file" onClick={onClick} className="group flex w-full items-center gap-2 rounded-xl border border-dashed border-muted-foreground/50 bg-card p-4 text-left transition-colors hover:border-primary hover:bg-accent focus-visible:border-primary">
        <DropSheets />
        <span>
            <span className="block font-medium"><span className="hidden [@media(hover:hover)]:inline">Drop a file here, or choose one</span><span className="[@media(hover:hover)]:hidden">Choose a file</span></span>
            <span className="mt-0.5 block text-sm text-muted-foreground">CSV, TSV, Excel or JSON</span>
        </span>
    </button>
);
