import React, { useState, useEffect, useMemo, useRef, useContext, useCallback, ReactNode, FC } from 'react';
import * as _ from 'lodash-es';
import { applyTransformsToData, applyTransformsToFields } from '../utils/dataProcessing/transformations';
import { findNews } from '../utils/whatIsNew';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import { planUpdate } from '../utils/updateData';
import { toTable } from '../utils/importData';
import { refreshApiRows } from '../services/dataSourceService';
import { v4 as newId } from 'uuid';
import { 
    WidgetState, Story, StoryPage, CrossFilterState, Template, Bookmark, Workspace,
    DashboardPage, Pill, DashboardContext, DashboardContextProps,
    AIConfig, AiChatMessage, ThemeConfig,
    DashboardDefaults, ToastNotification, SettingsTab,
    ChartType, DashboardComment, DashboardCommentMessage,
    ChatContext, PredictiveModelResult, ControlFilterState, DashboardMode,
    Insight, AiWidgetSuggestion, UndoableState,
} from '../utils/types';
import { notificationService, registerShowToast } from '../services/notificationService';
import { useAuth } from './AuthProvider';
import { useHistoryState } from '../hooks/useHistoryState';
import { useModalManager } from '../hooks/useModalManager';
import { useData } from './DataContext';

import { useDashboardWorkspaces } from '../hooks/dashboard/useDashboardWorkspaces';
import { useDashboardPages } from '../hooks/dashboard/useDashboardPages';
import { useDashboardWidgets } from '../hooks/dashboard/useDashboardWidgets';
import { useFieldChanges } from '../hooks/dashboard/useFieldChanges';
import { DEFAULT_THEME, THEME_KEY } from '../hooks/useThemeOnPage';
import { useWorkFiles } from '../hooks/dashboard/useWorkFiles';
import { isWorkFile } from '../utils/download';
import { useDashboardExport } from '../hooks/dashboard/useDashboardExport';
import { useDashboardAI } from '../hooks/dashboard/useDashboardAI';
import { getAiConfig, saveAiConfig as saveAiConfigService } from '../services/aiService';
import { isAiReady } from '../services/aiProvider';
import { storyService } from '../services/storyService';
import { saveWorkspaceSettings } from '../services/workspaceService';
import { useAutosave } from '../hooks/useAutosave';
import { flushPendingSaves } from '../services/pendingSaves';
import { usePreference } from '../hooks/usePreference';
import { extractTemplate, fillTemplate } from '../utils/templates';
import { resolveTheme } from '../utils/theme';
import { dropOrphanedFilters } from '../utils/controlFilters';
import { hasUnsavedChanges } from '../utils/story';

const EMPTY_STATE: UndoableState = {
    workspaces: [],
    activeWorkspaceId: null,
    activePageId: null,
    themeConfig: DEFAULT_THEME,
    dashboardDefaults: { colorPalette: 'Pivotal Pro', chartType: ChartType.BAR },
};

// Early versions kept account data here, where the next person on this computer could read it
['DashboardState', 'AiConfig', 'Insights', 'Stories', 'UserTemplates', 'Notifications', 'PredictiveModels', 'Relationships', 'Parameters', 'DataModelerLayout', 'DataStudioLayout']
    .forEach(name => localStorage.removeItem(`pivotalPro${name}`));

export const useDashboard = (): DashboardContextProps => {
    const context = useContext(DashboardContext);
    if (!context) {
        throw new Error('useDashboard must be used within a DashboardProvider');
    }
    return context;
};

export const DashboardProvider: FC<{ children: ReactNode }> = ({ children }) => {
    const { user: currentUser, logout } = useAuth();
    const dataContext = useData();
    const { getWidgetDataset, setActiveDataset } = dataContext;
    const modalManager = useModalManager();

    const [aiConfig, setAiConfig] = useState<AIConfig | null>(null);
    const [aiChatHistory, setAiChatHistory] = useState<AiChatMessage[]>([]);
    const [chatContext, setChatContext] = useState<ChatContext>(null);

    // Stored in the workspace on the server
    const [insights, setInsights] = useState<Insight[]>([]);
    const [userTemplates, setUserTemplates] = useState<Template[]>([]);
    const [predictiveModels, setPredictiveModels] = useState<PredictiveModelResult[]>([]);
    const [editingStory, setEditingStory] = useState<{ story: Story, focusPageId?: string } | null>(null);
    const [openedWorkspaceId, setOpenedWorkspaceId] = useState<string | null>(null);

    const openWorkspace = (workspace: Workspace) => {
        setInsights(workspace.settings?.insights || []);
        setUserTemplates(workspace.settings?.userTemplates || []);
        setPredictiveModels(workspace.settings?.predictiveModels || []);
        // A story that was open and not saved
        setEditingStory(workspace.settings?.storyDraft ? { story: workspace.settings.storyDraft } : null);
        setOpenedWorkspaceId(workspace.id);
        return dataContext.openWorkspace(workspace);
    };
    const [stories, setStories] = useState<Story[]>([]);
    // Kept on the server until it is saved or closed, so a reload does not lose it
    const storyDraft = useMemo(() => (editingStory && hasUnsavedChanges(editingStory.story, stories) ? editingStory.story : null), [editingStory, stories]);
    const workspaceSettings = useMemo(() => ({ insights, userTemplates, predictiveModels, storyDraft }), [insights, userTemplates, predictiveModels, storyDraft]);
    useAutosave(workspaceSettings, openedWorkspaceId, value => saveWorkspaceSettings(openedWorkspaceId!, value));

    const { state, setState: setUndoableState, rewriteHistory, undo, redo, canUndo, canRedo } = useHistoryState(EMPTY_STATE);
    const { workspaces } = state;
    const { activeWorkspaceId, activePageId, setActivePageId, setWorkspaces, isWorkspacesLoading, loadError, reload } =
        useDashboardWorkspaces(currentUser?.id, workspaces, setUndoableState, openWorkspace, currentUser?.kind === 'visitor');

    const [aiConfigError, setAiConfigError] = useState('');
    const loadAiConfig = () => {
        setAiConfigError('');
        getAiConfig().then(setAiConfig).catch(error => setAiConfigError((error as Error).message));
    };
    useEffect(() => {
        if (currentUser) loadAiConfig();
    }, [currentUser]);

    const handleSaveAiConfig = async (config: AIConfig) => {
        // The server answers with masked keys, so the plain key does not stay in the browser
        setAiConfig(await saveAiConfigService(config));
    };

    // --- UI State ---
    const [savedTheme, setThemeConfig] = usePreference<ThemeConfig>(THEME_KEY, DEFAULT_THEME);
    const themeConfig = useMemo(() => resolveTheme(savedTheme), [savedTheme]);
    const [dashboardDefaults, setDashboardDefaults] = usePreference<DashboardDefaults>('pivotalProDefaults', EMPTY_STATE.dashboardDefaults);
    const [contextMenu, setContextMenu] = useState<DashboardContextProps['contextMenu']>(null);
    const [currentView, setCurrentView] = useState<DashboardContextProps['currentView']>('dashboard');
    const [studioSourceId, setStudioSourceId] = useState<string | null>(null);
    const [settingsTab, setSettingsTab] = useState<SettingsTab>('profile');
    const [toastNotifications, setToastNotifications] = useState<ToastNotification[]>([]);
    const [allNotifications, setAllNotifications] = useState<ToastNotification[]>([]);
    const [isNotificationPanelOpen, setIsNotificationPanelOpen] = useState(false);
    const [loadingState, setLoadingState] = useState<{ isLoading: boolean; message: string }>({ isLoading: false, message: '' });
    const [scrollToWidgetId, setScrollToWidgetId] = useState<string | null>(null);
    const [dashboardMode, setDashboardMode] = useState<DashboardMode>('view');
    const [isHelpModeActive, setIsHelpModeActive] = useState(false);
    const [newlyAddedPillId, setNewlyAddedPillId] = useState<string | null>(null);
    
    // --- Feature State ---
    const [chosenCrossFilter, setCrossFilter] = useState<CrossFilterState>(null);
    const [chosenControlFilters, setControlFilters] = useState<ControlFilterState>({});

    // These filters belong to the page they were set on
    useEffect(() => {
        setCrossFilter(null);
        setControlFilters({});
    }, [activePageId]);

    // Fetch stories when workspace changes
    useEffect(() => {
        if (activeWorkspaceId) {
            storyService.getAll(activeWorkspaceId)
                .then(setStories)
                .catch(err => {
                    console.error('Stories could not be loaded:', err);
                    notificationService.error('Your stories could not be loaded.');
                });
        } else {
            setStories([]);
        }
    }, [activeWorkspaceId]);

    useEffect(() => {
        registerShowToast((options) => {
            const newToast: ToastNotification = {
                id: newId(),
                ...options,
                read: false,
                timestamp: new Date().toISOString()
            };
            setToastNotifications([newToast]);
            setAllNotifications(prev => [newToast, ...prev]);
        });
    }, []);


    // --- Derived State ---
    const activeWorkspace = workspaces.find(w => w.id === activeWorkspaceId);
    const activePage = activeWorkspace?.pages?.find(p => p.id === activePageId);
    const pages = activeWorkspace?.pages || [];
    const widgets = activePage?.widgets || [];
    const layouts = activePage?.layouts || {};
    const globalFilters = activePage?.globalFilters || [];
    const collapsedRows = activePage?.collapsedRows || [];
    // A filter counts only while the widget that set it is on the page, or nothing would show why the numbers are lower
    const crossFilter = widgets.some(w => w.id === chosenCrossFilter?.sourceWidgetId) ? chosenCrossFilter : null;
    const controlFilters = useMemo(() => dropOrphanedFilters(chosenControlFilters, widgets), [chosenControlFilters, widgets]);
    const unreadNotificationCount = allNotifications.filter(n => !n.read).length;

    const setView = (view: DashboardContextProps['currentView'], options?: any) => {
        setCurrentView(view);
        if (options?.sourceId) {
            setStudioSourceId(options.sourceId);
            // Browse then opens with the source that was picked in Clean
            dataContext.setActiveDataset(options.sourceId);
        }
        if (view === 'settings') setSettingsTab(options?.tab ?? 'profile');
    };

    // --- Helper Functions ---
    const setControlFilter = (widgetId: string, filter: Pill | null) => {
        setControlFilters(prev => {
            if (filter === null) {
                const newState = { ...prev };
                delete newState[widgetId];
                return newState;
            }
            return { ...prev, [widgetId]: filter };
        });
    };

    const importInputRef = useRef<HTMLInputElement>(null);

    const showSummary = (sourceId: string | null) => {
        if (sourceId) setView('summary', { sourceId });
        return sourceId;
    };
    const addDataSourceFromFile = async (file: File) => {
        // Dropped where data goes, but it holds work from this app
        if (!isWorkFile(file)) return showSummary(await dataContext.addDataSourceFromFile(file));
        modalManager.closeAddDataSourceModal();
        await workFiles.openWorkFile(file);
        return null;
    };

    const [lastUpdate, setLastUpdate] = useState<DashboardContextProps['lastUpdate']>(null);
    const updateDataSource: DashboardContextProps['updateDataSource'] = async (id, table, { isQuiet = false } = {}) => {
        const source = dataContext.dataSources.get(id)!;
        const before = dataContext.transformedSources.get(id)!;
        await dataContext.replaceRows(source, table);
        const steps = source.transformations || [];
        const news = findNews(before, {
            ...source, fields: applyTransformsToFields({ ...source, fields: table.fields }, steps), data: applyTransformsToData(table.rows, steps, dataContext.parameters),
        });
        setLastUpdate({ sourceId: id, news, previous: { rows: source.data, fields: source.fields } });
        if (!isQuiet) {
            setView('summary', { sourceId: id });
            notificationService.success(`${source.name} is updated.`);
        } else if (news.length > 0 || table.rows.length !== source.data.length) {
            notificationService.success(`${source.name} is updated.`, { action: { label: 'See what is new', onClick: () => setView('summary', { sourceId: id }) } });
        }
    };
    const undoUpdate = async () => {
        if (!lastUpdate) return;
        try {
            await dataContext.replaceRows(dataContext.dataSources.get(lastUpdate.sourceId)!, lastUpdate.previous);
            setLastUpdate(null);
            notificationService.success('The rows from before the update are back.');
        } catch (error) {
            notificationService.error(`The update could not be undone. ${(error as Error).message}`);
        }
    };

    const handleImportDashboard = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            void addDataSourceFromFile(file);
            if (importInputRef.current) {
                importInputRef.current.value = '';
            }
        }
    };
    
    const { 
        updatePage, setGlobalFilters, addGlobalFilter, setLayouts, addNewPage, fillPage, addPage, removePage, duplicatePage, renamePage 
    } = useDashboardPages(workspaces, setWorkspaces, activeWorkspaceId, activePageId, setActivePageId, setView, setNewlyAddedPillId);

    const {
        selectedWidgetIds, saveWidget, removeWidget, duplicateWidget, toggleWidgetSelection, deselectAllWidgets, deleteSelectedWidgets, duplicateSelectedWidgets
    } = useDashboardWidgets(activePageId, updatePage, modalManager, dashboardMode);

    const { exportWidgets, exportStory: exportStoryFile } = useDashboardExport(
        activePage, globalFilters, crossFilter, controlFilters, dataContext,
        id => workspaces.flatMap(workspace => workspace.pages || []).flatMap(page => page.widgets || []).find(widget => widget.id === id), setLoadingState,
    );

    const fieldChanges = useFieldChanges({
        dataContext, state, activeWorkspaceId, rewriteHistory, setCrossFilter, setControlFilters, setPredictiveModels, setInsights,
        openConfirmationModal: modalManager.openConfirmationModal,
    });
    /** Fetches a connected address again. The same rules as for a newer file, and it asks before anything goes missing. */
    const refreshApiDataSource: DashboardContextProps['refreshApiDataSource'] = async (source, { isQuiet = false, onProgress } = {}) => {
        const fail = (error: unknown) => notificationService.error(`"${source.name}" could not be refreshed. ${(error as Error).message}${source.data.length > 0 ? ' The rows from before are still there.' : ''}`);
        try {
            const { rows, warning } = await refreshApiRows(source, onProgress);
            const plan = planUpdate(source, toTable(rows), 'replace');
            if (plan.problem) throw new Error(plan.problem.replace('this file', 'the answer'));
            const save = async () => {
                await updateDataSource(source.id, plan.table, { isQuiet });
                const remarks = [warning, ...plan.notes].filter(Boolean).join(' ');
                if (remarks) notificationService.show({ message: `Please check ${source.name}.`, description: remarks, type: 'warning' });
            };
            const [before, after] = [source.data.length, plan.table.rows.length];
            const losses = [
                plan.missing.length > 0 && `Not in the answer any more: ${plan.missing.join(', ')}. ${fieldChanges.describeLossWithFields(source.id, plan.table.fields)}`.trim(),
                after < before / 2 && `Only ${after.toLocaleString()} rows came back, before there were ${before.toLocaleString()}.`,
            ].filter(Boolean);
            const ask = () => modalManager.openConfirmationModal({ title: `Refresh ${source.name}?`, message: losses.join(' '), confirmLabel: 'Refresh', onConfirm: () => void save().catch(fail) });
            if (losses.length === 0) await save();
            else if (isQuiet) notificationService.warning(`${source.name} has changed and was not refreshed.`, { description: losses.join(' '), action: { label: 'Decide', onClick: ask } });
            else ask();
        } catch (error) {
            fail(error);
        }
    };

    const workFiles = useWorkFiles({
        dataContext, activeWorkspaceId, workspaces, setWorkspaces, activePage, updatePage, setStories, setInsights, setUserTemplates, setPredictiveModels, setLoadingState,
        stories: storyDraft ? [...stories.filter(story => story.id !== storyDraft.id), storyDraft] : stories,
        settings: { insights, userTemplates, predictiveModels },
        openConfirmationModal: modalManager.openConfirmationModal,
        openFieldMappingModal: modalManager.openFieldMappingModal,
        showAllPages: () => { setActivePageId(null); setView('dashboard'); },
    });

    useAutoRefresh(dataContext.dataSources, dataContext.isDataSourcesLoading || Boolean(editingStory), source => refreshApiDataSource(source, { isQuiet: true }));

    const createStory = async (draft: Partial<Story>) => {
        if (!activeWorkspaceId) return;
        const story = await storyService.create(activeWorkspaceId, draft);
        setStories(prev => [...prev, story]);
        modalManager.closeAddToStoryModal();
        if (editingStory && hasUnsavedChanges(editingStory.story, stories)) {
            notificationService.info(`"${story.title}" was created. Save or close the story you are editing to open it.`);
            return;
        }
        setEditingStory({ story });
        setView('stories');
    };

    /** Opens the editor on top of the current screen. Without any page, saving creates one. */
    const openEditorWith = (widget: WidgetState) => {
        // The editor lists the fields of the active dataset, so make it the one this widget uses
        const { dataset } = getWidgetDataset(widget);
        if (dataset) setActiveDataset(dataset.id);
        modalManager.setEditingWidgetState({ ...widget, colorPalette: widget.colorPalette ?? dashboardDefaults.colorPalette, pageId: activePageId ?? pages[0]?.id });
        modalManager.openWidgetEditorModal();
    };

    const {
        sendAiChatMessage, handleNlpFilterQuery, resolveNlpAmbiguity, generateNewInsights, updateInsightStatus, inspectInsight, runAdvancedAnalysis, getWidgetAnalysisText, runWidgetAnalysis, generateStoryFromPage, handleGenerateAiDashboard, addPredictiveModel, deletePredictiveModel, discussSelectedWithAI, addSelectedToStory, createWidgetFromSuggestionObject
    } = useDashboardAI({
        activePage, workspaces, selectedWidgetIds, widgets, globalFilters, crossFilter, controlFilters, dataContext, aiConfig,
        aiChatHistory, setAiChatHistory, modalManager, deselectAllWidgets, createStory, currentUser,
        addGlobalFilter, setInsights, setLoadingState, addNewPage, setPredictiveModels, openEditorWith, dashboardDefaults,
    });

    const transferWidgetToPage = (pageId: string, suggestion: AiWidgetSuggestion) => {
        const widget = createWidgetFromSuggestionObject(suggestion);
        saveWidget(widget, undefined, pageId);
        setActivePageId(pageId);
        setView('dashboard');
        modalManager.closeChatModal();
        notificationService.success(`"${widget.title}" added to the page.`);
    };

    // --- Other Methods ---
    const signOut: DashboardContextProps['signOut'] = async next => {
        const leave = () => logout(next).catch(error => notificationService.error('You are still signed in.', { description: (error as Error).message }));
        if (await flushPendingSaves()) return leave();
        modalManager.openConfirmationModal({
            title: 'Sign out and lose your last changes?',
            message: 'Your last changes could not be saved, for example because your storage is full or you are offline. If you sign out now, they are gone.',
            confirmLabel: 'Sign out anyway',
            cancelLabel: 'Stay',
            onConfirm: leave,
        });
    };
    const removeToast = (id: string) => setToastNotifications(prev => prev.filter(t => t.id !== id));
    const openNotificationPanel = () => setIsNotificationPanelOpen(true);
    const closeNotificationPanel = () => setIsNotificationPanelOpen(false);
    const markAllNotificationsAsRead = () => setAllNotifications(prev => prev.map(n => ({ ...n, read: true })));
    const clearAllNotifications = () => setAllNotifications([]);

    const saveStory = async (story: Story) => {
        try {
            let savedStory: Story;
            if (stories.some(s => s.id === story.id)) {
                savedStory = await storyService.update(story.id, story);
                setStories(prev => prev.map(s => s.id === story.id ? savedStory : s));
            } else {
                if (!activeWorkspaceId) throw new Error("No active workspace");
                savedStory = await storyService.create(activeWorkspaceId, story);
                setStories(prev => [...prev, savedStory]);
            }
            // What was typed while it was saving stays open
            setEditingStory(current => {
                if (current?.story.id !== story.id) return current;
                return current.story === story ? null : { ...current, story: { ...current.story, id: savedStory.id } };
            });
            notificationService.success(`Story "${savedStory.title}" saved.`);
        } catch (error) {
            console.error("Failed to save story:", error);
            notificationService.error('The story is not saved. Your slides are still here, so you can try again.', { description: (error as Error).message });
        }
    };

    const createStoryFromWidget = async (widgetId: string) => {
        const widget = widgets.find(w => w.id === widgetId);
        if (!widget) return;
        try {
            await createStory({
                title: `Story about ${widget.title}`,
                description: `Created from widget ${widget.title}`,
                author: currentUser?.name,
                pages: [{ id: newId(), type: 'insight', title: widget.title, widgetId, annotation: '', presenterNotes: '' }],
            });
        } catch (error) {
            notificationService.error(`The story could not be created. ${(error as Error).message}`);
        }
    };

    const removeStory = async (id: string) => {
        try {
            await storyService.delete(id);
            setStories(prev => prev.filter(story => story.id !== id));
        } catch (error) {
            notificationService.error(`The story could not be deleted. ${(error as Error).message}`);
        }
    };

    const addWidgetToStory = async (storyId: string, widgetId: string) => {
        const widget = widgets.find(w => w.id === widgetId);
        const story = stories.find(s => s.id === storyId);
        if (!widget || !story) return;

        const addSlide = (to: Story): Story => ({ ...to, pages: [...to.pages, slide] });
        const slide: StoryPage = { id: newId(), type: 'insight', title: widget.title, widgetId: widget.id, annotation: '', presenterNotes: '' };

        try {
            const savedStory = await storyService.update(story.id, addSlide(story));
            setStories(prev => prev.map(s => s.id === story.id ? savedStory : s));
            // Saving an editor that is still open would drop the slide again
            setEditingStory(current => current?.story.id === story.id ? { ...current, story: addSlide(current.story) } : current);
            notificationService.success(`Added ${widget.title} to story.`);
            modalManager.closeAddToStoryModal();
        } catch (error) {
             console.error("Failed to update story:", error);
             notificationService.error("Failed to update story.", { description: (error as Error).message });
        }
    };

    const handleExportDashboard = () => exportWidgets(widgets, 'PDF');
    const exportStory = (story: Story) => exportStoryFile(story, themeConfig);
    const exportWidget = (widget: WidgetState, format: 'CSV' | 'XLSX') => exportWidgets([widget], format);
    const exportSelectedWidgets = async (format: 'PDF' | 'CSV' | 'XLSX') => {
        await exportWidgets(widgets.filter(w => selectedWidgetIds.includes(w.id)), format);
        deselectAllWidgets();
    };

    // --- Comments ---
    const [openedComment, setOpenedComment] = useState<{ id: string; pageId: string } | null>(null);
    // Outlives the window, so that text comes back when someone decides to keep it
    const commentDraft = useRef('');
    const lastComment = useRef<DashboardComment | null>(null);
    const activeComment = currentView === 'dashboard' && activePage?.id === openedComment?.pageId
        ? activePage?.comments?.find(c => c.id === openedComment?.id) : undefined;

    /** Closes the comment window and then goes on. Asks first when something was typed and not sent. */
    const closeComment = (goOn: () => void = () => {}, onCancel?: () => void) => {
        const close = () => {
            commentDraft.current = '';
            setOpenedComment(null);
            // A pin without a message was only a click
            if (openedComment) updatePage(openedComment.pageId, p => ({ ...p, comments: (p.comments || []).filter(c => c.id !== openedComment.id || c.messages.some(m => m.text)) }));
            goOn();
        };
        if (!openedComment || !commentDraft.current.trim()) return close();
        modalManager.openConfirmationModal({
            title: 'Discard your comment?',
            message: 'You have not sent it yet.',
            confirmLabel: 'Discard',
            cancelLabel: 'Keep writing',
            onConfirm: close,
            onCancel,
        });
    };

    // The comment is out of sight: another page or screen is open, or an undo removed it
    useEffect(() => {
        if (activeComment) lastComment.current = activeComment;
        if (activeComment || !openedComment) return;
        const { id, pageId } = openedComment;
        // Without its page there is nothing to go back to
        if (!pages.some(p => p.id === pageId)) commentDraft.current = '';
        closeComment(undefined, () => {
            const comment = lastComment.current;
            if (comment) updatePage(pageId, p => (p.comments?.some(c => c.id === id) ? p : { ...p, comments: [...(p.comments || []), comment] }));
            setActivePageId(pageId);
            setView('dashboard');
        });
    }, [openedComment, activeComment]);

    const openComment = (id: string) => {
        if (activePageId && id !== openedComment?.id) closeComment(() => setOpenedComment({ id, pageId: activePageId }));
    };

    const addComment = (widgetId: string, position: { x: number; y: number }) => {
        if (!activePageId) return;
        closeComment(() => {
            const id = newId();
            updatePage(activePageId, p => ({ ...p, comments: [...(p.comments || []), { id, widgetId, position, messages: [] }] }));
            setOpenedComment({ id, pageId: activePageId });
        });
    };

    const updateComment = (commentId: string, messages: DashboardCommentMessage[]) => {
        if (!activePageId) return;
        updatePage(activePageId, p => ({
            ...p,
            comments: (p.comments || []).map(c => c.id === commentId ? { ...c, messages } : c)
        }));
    };

    const deleteComment = (commentId: string) => closeComment(() => {
        if (activePageId) updatePage(activePageId, p => ({ ...p, comments: (p.comments || []).filter(c => c.id !== commentId) }));
    });

    // --- Widget Editor ---
    const openWidgetEditorModal = (widgetId?: string | null) => {
        if (widgetId) {
            const widget = widgets.find(w => w.id === widgetId);
            if (widget) openEditorWith(widget);
        } else {
            // Always create new widget state to ensure fresh start
            openWidgetEditorForNewWidget();
        }
    };

    const openWidgetEditorForNewWidget = (chartType: ChartType = dashboardDefaults.chartType) => {
        const targetPageId = activePageId || pages[0]?.id || addNewPage();
        if (!targetPageId) return;
        if (targetPageId !== activePageId) setActivePageId(targetPageId);

        modalManager.setEditingWidgetState({
            id: 'new',
            title: '',
            chartType: chartType,
            displayMode: chartType === 'Table' ? 'table' : 'chart',
            shelves: { columns: [], rows: [], values: [], filters: [] },
            subtotalSettings: { rows: false, columns: false, grandTotal: true },
            colorPalette: dashboardDefaults.colorPalette,
            pageId: targetPageId,
            configuration: {},
            layouts: {},
        });
        modalManager.openWidgetEditorModal();
    };

    const saveEditingWidget = () => {
        const widget = modalManager.editingWidgetState;
        if (!widget) return;
        const pageId = widget.pageId || activePageId || addNewPage();
        if (!saveWidget(widget, undefined, pageId)) return;
        modalManager.closeWidgetEditorModal();
        setActivePageId(pageId);
        setView('dashboard');
    };

    const populateEditorFromAI = (suggestion: AiWidgetSuggestion) => {
        openEditorWith(createWidgetFromSuggestionObject(suggestion));
    };

    const clearPages = () => {
        setWorkspaces(wss => wss.map(ws => ({ ...ws, pages: [] })));
        setActivePageId(null);
    };

    const resetDashboard = () => {
        modalManager.openConfirmationModal({
            title: 'Delete all pages?',
            message: 'This removes every page and widget. Your data sources stay.',
            onConfirm: clearPages,
        });
    };

    const clearApplicationState = () => {
        modalManager.openConfirmationModal({
            title: 'Delete everything in this workspace?',
            message: 'This removes all pages, widgets, data sources, stories, templates and insights. It cannot be undone.',
            onConfirm: async () => {
                setLoadingState({ isLoading: true, message: 'Deleting...' });
                clearPages();
                setInsights([]);
                setUserTemplates([]);
                setPredictiveModels([]);
                await Promise.all([...dataContext.dataSources.keys()].map(dataContext.removeDataSource));
                await Promise.all(stories.map(story => removeStory(story.id)));
                setLoadingState({ isLoading: false, message: '' });
            },
        });
    };

    const allFields = dataContext.datasets.flatMap(({ fields }) => [...fields.dimensions, ...fields.measures]);

    const createPageFromTemplate = (template: Template, mappings: Map<string, string>) => {
        addNewPage(fillTemplate({ ...template.page, name: template.name }, mappings, allFields));
    };

    const createTemplateFromPage = (page: DashboardPage, details: Omit<Template, 'id' | 'page' | 'requiredFields'>) => {
        setUserTemplates(prev => [...prev, { id: newId(), ...details, ...extractTemplate(page, allFields) }]);
        notificationService.success(`Template "${details.name}" created.`);
    };

    const addBookmark = (name: string) => {
        if (!activePageId) return;
        const newBookmark: Bookmark = {
            id: newId(),
            name,
            globalFilters: _.cloneDeep(globalFilters),
            crossFilter: _.cloneDeep(crossFilter),
            controlFilters: _.cloneDeep(controlFilters)
        };
        updatePage(activePageId, p => ({ ...p, bookmarks: [...(p.bookmarks || []), newBookmark] }));
        notificationService.success(`View "${name}" saved.`);
    };

    const applyBookmark = (bookmark: Bookmark) => {
        if (!activePageId) return;
        updatePage(activePageId, { globalFilters: bookmark.globalFilters });
        setCrossFilter(bookmark.crossFilter || null);
        setControlFilters(bookmark.controlFilters || {});
        notificationService.success(`View "${bookmark.name}" is on.`);
    };

    const updateBookmark = ({ id, name }: Bookmark) => {
        if (!activePageId) return;
        updatePage(activePageId, p => ({ ...p, bookmarks: p.bookmarks.map(view => (view.id === id ? { ...view, ..._.cloneDeep({ globalFilters, crossFilter, controlFilters }) } : view)) }));
        notificationService.success(`View "${name}" has the filters as they are now.`);
    };

    const removeBookmark = (id: string) => {
        if (!activePageId) return;
        updatePage(activePageId, p => ({ ...p, bookmarks: (p.bookmarks || []).filter(b => b.id !== id) }));
    };

    const performanceTimingsRef = useRef<Map<string, number>>(new Map());
    const setWidgetPerformance = useCallback((widgetId: string, duration: number) => { performanceTimingsRef.current.set(widgetId, duration); }, []);

    const value: DashboardContextProps = {
        ...dataContext,
        ...fieldChanges,
        addDataSourceFromFile,
        lastUpdate, refreshApiDataSource, updateDataSource, undoUpdate,
        loadSampleData: async key => showSummary(await dataContext.loadSampleData(key)),
        createDataSourceFromConnection: async config => {
            const sourceId = await dataContext.createDataSourceFromConnection(config);
            if (sourceId) modalManager.closeDataSourceConnectionModal();
            return showSummary(sourceId);
        },
        isWorkspacesLoading, loadError, reload,
        performanceTimings: performanceTimingsRef.current,
        aiConfig, isAiReady: isAiReady(aiConfig), aiChatHistory, insights,
        themeConfig, dashboardDefaults, contextMenu, currentView, studioSourceId, settingsTab,
        toastNotifications, allNotifications, unreadNotificationCount, isNotificationPanelOpen,
        loadingState, scrollToWidgetId, dashboardMode, isHelpModeActive,

        workspaces, activePageId, activePage, pages, widgets, layouts, globalFilters, stories, editingStory,
        userTemplates, crossFilter, controlFilters, canUndo, canRedo, predictiveModels,
        newlyAddedPillId, selectedWidgetIds,
        setWidgetPerformance,
        saveAiConfig: handleSaveAiConfig, aiConfigError, reloadAiConfig: loadAiConfig, sendAiChatMessage, clearAiChatHistory: () => setAiChatHistory([]),
        createWidgetFromSuggestion: (suggestion) => { modalManager.closeChatModal(); populateEditorFromAI(suggestion); },
        chatContext, setChatContext, setInsights, generateNewInsights, updateInsightStatus,
        setThemeConfig, toggleThemeMode: () => setThemeConfig(t => ({...t, mode: t.mode === 'dark' ? 'light' : 'dark'})),
        setThemeName: (name: string) => setThemeConfig(t => ({...t, name})),
        setDashboardDefaults,
        openContextMenu: ({ clientX, clientY, currentTarget }, items, label) => {
            // A click from the keyboard has no position
            const button = clientX || clientY ? null : (currentTarget as Element | null)?.getBoundingClientRect();
            setContextMenu({ x: button?.left ?? clientX, y: button?.bottom ?? clientY, items, label });
        }, closeContextMenu: () => setContextMenu(null),
        setView, 
        removeToast, openNotificationPanel, closeNotificationPanel, markAllNotificationsAsRead, clearAllNotifications,
        setScrollToWidgetId, setDashboardMode, toggleHelpMode: () => setIsHelpModeActive(p => !p),
        setWorkspaces, setActivePageId, addPage, removePage, updatePage, renamePage,
        setLayouts, setGlobalFilters, addGlobalFilter, removeWidget, saveWidget, duplicateWidget, duplicatePage,
        setCrossFilter, setControlFilter, 
        saveStory,
        removeStory,
        undo, redo,
        importInputRef, handleImportDashboard, resetDashboard, addNewPage, fillPage,
        setUserTemplates, addBookmark, applyBookmark, updateBookmark, removeBookmark, ...workFiles,
        isRowCollapsed: path => collapsedRows.includes(path),
        toggleRowCollapse: path => { if(activePageId) updatePage(activePageId, { collapsedRows: collapsedRows.includes(path) ? collapsedRows.filter(p => p !== path) : [...collapsedRows, path] }); },
        expandAllRows: () => { if(activePageId) updatePage(activePageId, { collapsedRows: [] })},
        collapseAllRows: paths => { if(activePageId) updatePage(activePageId, { collapsedRows: paths })},
        setEditingStory,
        handleWidgetAddToStory: widgetId => modalManager.setAddToStoryModalState({isOpen: true, widgetId}),
        createStoryFromWidget,
        addWidgetToStory,
        handleExportDashboard, exportWidget, exportStory, clearApplicationState,
        activeComment, commentDraft, openComment, closeComment: () => closeComment(),
        addComment,
        updateComment,
        deleteComment,
        ...modalManager,

        runAdvancedAnalysis,
        
        runWidgetAnalysis,
        getWidgetAnalysisText,
        generateStoryFromPage,
        createPageFromTemplate,
        createTemplateFromPage,
        handleGenerateAiDashboard,
        addPredictiveModel, deletePredictiveModel,
        openWidgetEditorModal,
        openEditorWith,
        openWidgetEditorForNewWidget,
        saveEditingWidget,
        populateEditorFromAI,
        resolveNlpAmbiguity,
        handleNlpFilterQuery,
        setNewlyAddedPillId,
        toggleWidgetSelection,
        deleteSelectedWidgets,
        duplicateSelectedWidgets,
        deselectAllWidgets,
        exportSelectedWidgets,
        discussSelectedWithAI,
        addSelectedToStory,
        inspectInsight,
        transferWidgetToPage,
        signOut,
    };

    return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>;
};