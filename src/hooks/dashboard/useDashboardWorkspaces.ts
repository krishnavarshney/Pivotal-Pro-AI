import { useState, useEffect, SetStateAction, useRef } from 'react';
import { v4 as newId } from 'uuid';
import { Workspace, UndoableState } from '../../utils/types';
import { createWorkspace, loadWorkspaces, WorkspaceSync } from '../../services/workspaceService';
import { notificationService } from '../../services/notificationService';
import { useAutosave } from '../useAutosave';

type SetUndoableState = (update: (previous: UndoableState) => UndoableState, replaceHistory?: boolean) => void;

export const useDashboardWorkspaces = (
    userId: string | undefined,
    workspaces: Workspace[],
    setUndoableState: SetUndoableState,
    openWorkspace: (workspace: Workspace) => Promise<void>,
    opensFirstPage: boolean,
) => {
    const [activePageId, setActivePageId] = useState<string | null>(null);
    const [isWorkspacesLoading, setIsWorkspacesLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [loadedFor, setLoadedFor] = useState<string | null>(null);
    const sync = useRef(new WorkspaceSync());

    const load = async (isCurrent: () => boolean = () => true) => {
        setIsWorkspacesLoading(true);
        setLoadError(null);
        try {
            let loaded = await loadWorkspaces();
            if (!isCurrent()) return;
            if (loaded.length === 0) {
                const workspace: Workspace = { id: newId(), name: 'My workspace', settings: {}, pages: [] };
                await createWorkspace(workspace.id, workspace.name);
                loaded = [workspace];
            }
            sync.current.reset(loaded);
            // Replaces the history, so undo can never go back to the empty state before loading
            setUndoableState(prev => ({ ...prev, workspaces: loaded }), true);
            setLoadedFor(userId!);
            if (opensFirstPage) setActivePageId(loaded[0].pages[0]?.id ?? null);
            void openWorkspace(loaded[0]);
        } catch (error) {
            if (!isCurrent()) return;
            setLoadError((error as Error).message);
            notificationService.error('Your dashboards could not be loaded.');
        } finally {
            if (isCurrent()) setIsWorkspacesLoading(false);
        }
    };

    useEffect(() => {
        if (!userId) return;
        let isCurrent = true;
        void load(() => isCurrent);
        return () => {
            isCurrent = false;
        };
        // Runs once per account. `load` only uses stable setters.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userId]);

    useAutosave(workspaces, loadedFor, value => sync.current.save(value));

    const setWorkspaces = (updater: SetStateAction<Workspace[]>) => {
        setUndoableState(prev => ({
            ...prev,
            workspaces: typeof updater === 'function' ? updater(prev.workspaces) : updater,
        }));
    };

    return {
        activeWorkspaceId: workspaces[0]?.id ?? null,
        activePageId,
        setActivePageId,
        setWorkspaces,
        isWorkspacesLoading,
        loadError,
        reload: () => load(),
    };
};
