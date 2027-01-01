import { SetStateAction } from 'react';
import { notificationService } from '../../services/notificationService';
import { storyService } from '../../services/storyService';
import { Confirmation, DashboardPage, DataContextProps, Insight, PredictiveModelResult, Story, Template, Workspace } from '../../utils/types';
import { download } from '../../utils/download';
import type { Backup, ViewsFile } from '../../utils/workFile';

type Set<T> = (update: SetStateAction<T>) => void;

const load = () => import('../../utils/workFile');
const count = (amount: number, word: string) => `${amount.toLocaleString()} ${word}${amount === 1 ? '' : 's'}`;
const listed = (names: string[]) => `${names.slice(0, 3).map(name => `"${name}"`).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}`;

/** Takes work out of the app and back in: everything as a backup, one page without its data, or the views of a page. */
export const useWorkFiles = ({ dataContext, activeWorkspaceId, workspaces, setWorkspaces, activePage, updatePage, stories, setStories, settings, setInsights, setUserTemplates, setPredictiveModels, openConfirmationModal, openFieldMappingModal, showAllPages, setLoadingState }: {
    dataContext: DataContextProps;
    activeWorkspaceId: string | null;
    workspaces: Workspace[];
    setWorkspaces: Set<Workspace[]>;
    activePage: DashboardPage | undefined;
    updatePage: (id: string, update: (page: DashboardPage) => DashboardPage) => void;
    /** With what is open in the editor and not saved yet */
    stories: Story[];
    setStories: Set<Story[]>;
    settings: { insights: Insight[]; userTemplates: Template[]; predictiveModels: PredictiveModelResult[] };
    setInsights: Set<Insight[]>;
    setUserTemplates: Set<Template[]>;
    setPredictiveModels: Set<PredictiveModelResult[]>;
    openConfirmationModal: (confirmation: Confirmation) => void;
    openFieldMappingModal: (template: Template) => void;
    showAllPages: () => void;
    setLoadingState: (state: { isLoading: boolean; message: string }) => void;
}) => {
    const { dataSources, datasets, relationships, parameters, dataModelerLayout, dataStudioCanvasLayout } = dataContext;
    const allFields = () => datasets.flatMap(({ fields }) => [...fields.dimensions, ...fields.measures]);

    const during = async (message: string, work: () => Promise<void>) => {
        setLoadingState({ isLoading: true, message });
        try {
            await work();
        } catch (error) {
            notificationService.error((error as Error).message);
        } finally {
            setLoadingState({ isLoading: false, message: '' });
        }
    };

    const save = async (content: Blob, name: string) => download(content, 'application/octet-stream', (await load()).workFileName(name));

    const exportBackup = () => during('Making the backup...', async () => {
        if (dataContext.isDataSourcesLoading) throw new Error('Your data is still loading. Try again in a moment.');
        const sources = [...dataSources.values()];
        const broken = sources.filter(source => source.status === 'error');
        if (broken.length > 0) throw new Error(`${listed(broken.map(source => source.name))} could not be loaded, so the backup would miss it. Reload the app and try again.`);
        const { writeBackup } = await load();
        await save(await writeBackup({
            sources, stories, pages: workspaces.flatMap(workspace => workspace.pages),
            settings: { relationships, parameters, dataModelerLayout, dataStudioCanvasLayout, ...settings },
        }), 'Pivotal Pro backup');
        notificationService.success('The backup is in your downloads.');
    });

    const exportPage = (page: DashboardPage) => during('Making the file...', async () => {
        await save(await (await load()).writePage(page, allFields()), page.name);
        notificationService.success(`"${page.name}" is in your downloads. The file has no data in it.`);
    });

    const exportViews = () => during('Making the file...', async () => {
        if (!activePage) return;
        await save(await (await load()).writeViews(activePage), `${activePage.name} views`);
        notificationService.success(`${count(activePage.bookmarks.length, 'view')} of this page ${activePage.bookmarks.length === 1 ? 'is' : 'are'} in your downloads.`);
    });

    const restore = (backup: Backup) => during('Putting your work back...', async () => {
        const { planRestore } = await load();
        const plan = planRestore(backup, { sources: Array.from(dataSources.values(), source => source.name), parameters: parameters.map(parameter => parameter.name) });
        const sourceIds = await dataContext.restoreSources(plan.sources, done => setLoadingState({ isLoading: true, message: `Saving data ${done + 1} of ${plan.sources.length}...` }));
        const work = plan.finish(sourceIds);
        const added: Story[] = [];
        try {
            for (const story of work.stories) added.push(await storyService.create(activeWorkspaceId!, story));
        } catch (error) {
            // All of it or nothing, so a second try does not make copies
            for (const { id } of added) await storyService.delete(id).catch(() => undefined);
            for (const id of sourceIds.values()) await dataContext.removeDataSource(id);
            throw error;
        }
        setStories(current => [...current, ...added]);
        const append = <T,>(items: unknown[]) => (current: T[]): T[] => [...current, ...items as T[]];
        dataContext.setRelationships(append(work.settings.relationships));
        dataContext.setParameters(append(work.settings.parameters));
        dataContext.setDataModelerLayout(current => ({ ...current, ...work.settings.dataModelerLayout }));
        dataContext.setDataStudioCanvasLayout(current => ({ ...current, ...work.settings.dataStudioCanvasLayout }));
        setInsights(append(work.settings.insights));
        setUserTemplates(append(work.settings.userTemplates));
        setPredictiveModels(append(work.settings.predictiveModels));
        // Saving them is up to the autosave, which also tries again when the connection is lost
        setWorkspaces(all => all.map(workspace => (workspace.id === activeWorkspaceId ? { ...workspace, pages: [...workspace.pages, ...work.pages.map(page => ({ ...page, workspaceId: workspace.id }))] } : workspace)));
        showAllPages();
        const keyless = plan.sources.filter(source => source.needsKey);
        notificationService.show({
            message: `Put back: ${[count(work.pages.length, 'page'), count(plan.sources.length, 'source'), work.stories.length === 1 ? '1 story' : `${work.stories.length} stories`].join(', ')}.`,
            type: 'success',
            ...(keyless.length > 0 && { description: `${listed(keyless.map(source => source.name))} needed a key, which is not in a backup. The rows are there, but to refresh them connect the address again.` }),
        });
    });

    const addViews = async (file: ViewsFile) => {
        if (!activePage) throw new Error('This file holds views. Open the page they belong to, and import them there.');
        const { fitViews } = await load();
        const { views, leftOut } = fitViews(file, activePage, allFields());
        if (views.length > 0) updatePage(activePage.id, page => ({ ...page, bookmarks: [...page.bookmarks, ...views] }));
        const problem = `${listed(leftOut)} ${leftOut.length === 1 ? 'uses' : 'use'} a field or a chart that is not here.`;
        if (views.length === 0) throw new Error(leftOut.length === 0 ? 'There are no views in this file.' : `No view fits this page. ${problem}`);
        notificationService.show({ message: `${count(views.length, 'view')} added to "${activePage.name}".`, type: leftOut.length > 0 ? 'warning' : 'success', ...(leftOut.length > 0 && { description: `Left out: ${problem}` }) });
    };

    const openWorkFile = (file: Blob) => during('Reading the file...', async () => {
        const content = await (await load()).readWorkFile(file);
        if (content.kind === 'views') return addViews(content);
        if (content.kind === 'page') {
            const { template } = content;
            // A control for a parameter means nothing where that parameter does not exist
            const widgets = template.page.widgets!.filter(widget => widget.targetType !== 'parameter' || parameters.some(parameter => parameter.id === widget.targetId));
            if (datasets.length === 0 && template.requiredFields.length > 0) throw new Error('This file holds a page without its data. Add your data first, then import the page.');
            return openFieldMappingModal({ ...template, page: { ...template.page, widgets } });
        }
        const rows = content.sources.reduce((sum, source) => sum + source.rows.length, 0);
        const date = new Date(content.savedAt);
        openConfirmationModal({
            title: 'Put this backup back?',
            message: `${isNaN(date.getTime()) ? 'It' : `It is from ${date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} and`} holds ${count(content.pages.length, 'page')}, ${count(content.sources.length, 'source')} with ${count(rows, 'row')}, and ${content.stories.length === 1 ? '1 story' : `${content.stories.length} stories`}. They are added beside what you have. Nothing is replaced.`,
            confirmLabel: 'Put it back',
            onConfirm: () => void restore(content),
        });
    });

    return { exportBackup, exportPage, exportViews, openWorkFile };
};
