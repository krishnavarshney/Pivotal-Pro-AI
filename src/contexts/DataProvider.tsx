import { useState, useCallback, useMemo, useRef, FC, ReactNode } from 'react';
import { v4 as newId } from 'uuid';
import {
    Connector, DataContextProps, DataModelerLayout, DataSource, DataStudioCanvasLayout, Parameter, Relationship,
    Transformation, TransformationType, UploadProgress, WidgetState, Workspace,
} from '../utils/types';
import { buildDatasets, Dataset } from '../utils/dataProcessing/blending';
import { applyTransformsToData, applyTransformsToFields } from '../utils/dataProcessing/transformations';
import { ImportedTable, readCsvText, toTable } from '../utils/importData';
import { openFile } from '../utils/openFile';
import { dataSourceService, fetchApiRows } from '../services/dataSourceService';
import { api } from '../services/http';
import type { BackupSource } from '../utils/workFile';
import { notificationService } from '../services/notificationService';
import { saveWorkspaceSettings } from '../services/workspaceService';
import { useAutosave } from '../hooks/useAutosave';
import { DataContext } from './DataContext';

const NO_FIELDS = { dimensions: [], measures: [] };
const NO_ROWS: any[] = [];

const errorText = (error: unknown) => (error as Error).message;

/** Source names prefix every field (`sales.csv.Region`), so two sources must not share one. */
const uniqueName = (name: string, sources: Map<string, DataSource>) => {
    const taken = new Set(Array.from(sources.values(), source => source.name));
    let candidate = name;
    for (let i = 2; taken.has(candidate); i++) candidate = `${name} (${i})`;
    return candidate;
};

export const DataProvider: FC<{ children: ReactNode }> = ({ children }) => {
    const [workspaceId, setWorkspaceId] = useState<string | null>(null);
    const [dataSources, setDataSources] = useState<Map<string, DataSource>>(new Map());
    const [relationships, setRelationships] = useState<Relationship[]>([]);
    const [dataModelerLayout, setDataModelerLayout] = useState<DataModelerLayout>({});
    const [dataStudioCanvasLayout, setDataStudioCanvasLayout] = useState<DataStudioCanvasLayout>({});
    const [parameters, setParameters] = useState<Parameter[]>([]);
    const [activeDatasetId, setActiveDataset] = useState<string | null>(null);
    const [isDataSourcesLoading, setIsDataSourcesLoading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(null);

    const openWorkspace = useCallback(async ({ id, settings = {} }: Workspace) => {
        setIsDataSourcesLoading(true);
        setRelationships(settings.relationships || []);
        setDataModelerLayout(settings.dataModelerLayout || {});
        setDataStudioCanvasLayout(settings.dataStudioCanvasLayout || {});
        setParameters(settings.parameters || []);
        setActiveDataset(settings.activeDatasetId || null);
        setWorkspaceId(id);
        try {
            const sources = await dataSourceService.loadAll(id);
            setDataSources(new Map(sources.map(source => [source.id, source])));
        } catch (error) {
            notificationService.error(`Your data sources could not be loaded. ${errorText(error)}`);
        } finally {
            setIsDataSourcesLoading(false);
        }
    }, []);

    const settings = useMemo(
        () => ({ relationships, dataModelerLayout, dataStudioCanvasLayout, parameters, activeDatasetId }),
        [relationships, dataModelerLayout, dataStudioCanvasLayout, parameters, activeDatasetId],
    );
    useAutosave(settings, workspaceId, value => saveWorkspaceSettings(workspaceId!, value));

    // --- Derived data ---
    // Transforming is the expensive part, so an unchanged source keeps its earlier result
    const transformCache = useRef(new Map<string, { source: DataSource; parameters: Parameter[]; result: DataSource }>());
    const transformedSources = useMemo(() => {
        const next: typeof transformCache.current = new Map();
        for (const [id, source] of dataSources) {
            const steps = source.transformations || [];
            const usesParameters = steps.some(step => step.type === TransformationType.CREATE_CALCULATED_FIELD);
            const cached = transformCache.current.get(id);
            if (cached?.source === source && (!usesParameters || cached.parameters === parameters)) {
                next.set(id, cached);
                continue;
            }
            const result = steps.length === 0 ? source : {
                ...source,
                fields: applyTransformsToFields(source, steps),
                data: applyTransformsToData(source.data, steps, parameters),
            };
            next.set(id, { source, parameters, result });
        }
        transformCache.current = next;
        return new Map(Array.from(next, ([id, entry]) => [id, entry.result]));
    }, [dataSources, parameters]);

    const datasets = useMemo(() => buildDatasets(transformedSources, relationships), [transformedSources, relationships]);
    const activeDataset: Dataset | undefined = datasets.find(d => d.sources.some(s => s.id === activeDatasetId)) ?? datasets[0];
    const blendedData = useMemo(() => activeDataset?.getRows() ?? NO_ROWS, [activeDataset]);
    const blendedFields = activeDataset?.fields ?? NO_FIELDS;

    const findDataset = useCallback((fieldNames: string[]) => {
        if (fieldNames.length === 0) return activeDataset;
        return datasets.find(d => fieldNames.every(name => d.fieldNames.has(name))) ?? datasets.find(d => fieldNames.some(name => d.fieldNames.has(name)));
    }, [datasets, activeDataset]);

    const getRowsFor = useCallback((fieldName: string) => findDataset([fieldName])?.getTableFor(fieldName).rows ?? NO_ROWS, [findDataset]);

    const labels = useMemo(() => new Map(datasets.flatMap(({ fields }) => [...fields.dimensions, ...fields.measures].map(f => [f.name, f.simpleName]))), [datasets]);
    const getFieldLabel = useCallback(({ name, simpleName }: { name: string; simpleName: string }) => labels.get(name) ?? simpleName, [labels]);

    const getSampleRows = useCallback((count: number) => {
        const fields = [...blendedFields.dimensions, ...blendedFields.measures];
        return blendedData.slice(0, count).map(row => Object.fromEntries(fields.map(f => [f.simpleName, row[f.name]])));
    }, [blendedData, blendedFields]);

    const getWidgetDataset = useCallback((widget: WidgetState) => {
        const names = Object.values(widget.shelves || {}).flat().map(pill => pill!.name);
        const dataset = findDataset(names);
        const missing = names.filter(name => !dataset?.fieldNames.has(name));
        return { dataset, missing, rows: dataset?.getRows() ?? NO_ROWS };
    }, [findDataset]);

    // --- Changing sources ---
    const addSource = async (source: Pick<DataSource, 'name' | 'type' | 'connectionDetails'>, { rows, fields }: ImportedTable) => {
        if (!workspaceId) throw new Error('Your workspace is still loading. Try again in a moment.');
        const created = await dataSourceService.create(workspaceId, { ...source, name: uniqueName(source.name, dataSources), fields }, rows);
        setDataSources(prev => new Map(prev).set(created.id, created));
        setActiveDataset(created.id);
        return created;
    };

    const addDataSourceFromFile = async (file: File): Promise<string | null> => {
        const report = (progress: number, stage: UploadProgress['stage'], message: string) =>
            setUploadProgress({ fileName: file.name, fileSize: file.size, progress, stage, message });
        try {
            report(20, 'parsing', 'Reading the file...');
            const table = await openFile(file);
            report(70, 'uploading', `Saving ${table.rows.length.toLocaleString()} rows...`);
            const { id } = await addSource({ name: file.name, type: 'file' }, table);
            setUploadProgress(null);
            const message = `${file.name} is ready (${table.rows.length.toLocaleString()} rows).`;
            if (table.warning) notificationService.show({ message, description: table.warning, type: 'warning' });
            else notificationService.success(message);
            return id;
        } catch (error) {
            report(100, 'error', errorText(error));
            return null;
        }
    };

    const loadSampleData = async (sampleKey: 'sales' | 'iris' | 'both'): Promise<string | null> => {
        const { SAMPLE_DATA_SALES, SAMPLE_DATA_IRIS } = await import('../utils/sampleData');
        const samples = [
            { key: 'sales', name: 'Sample - Superstore Sales', csv: SAMPLE_DATA_SALES },
            { key: 'iris', name: 'Sample - Iris Dataset', csv: SAMPLE_DATA_IRIS },
        ].filter(sample => sampleKey === 'both' || sample.key === sampleKey);
        try {
            let id: string | null = null;
            for (const { name, csv } of samples) ({ id } = await addSource({ name, type: 'file' }, await readCsvText(csv)));
            notificationService.success('Sample data loaded.');
            return id;
        } catch (error) {
            notificationService.error(`Sample data could not be loaded. ${errorText(error)}`);
            return null;
        }
    };

    const createDataSourceFromConnection = async ({ connector, details, name, onProgress }: { connector: Connector; details: any; name: string; onProgress?: (rows: number) => void }): Promise<string | null> => {
        try {
            const { rows, warning } = await fetchApiRows(details, onProgress);
            const table = toTable(rows);
            const { id } = await addSource({ name, type: 'api', connectionDetails: { type: connector.id, ...details } }, table);
            if (warning) notificationService.show({ message: `Connected to ${name}.`, description: warning, type: 'warning' });
            else notificationService.success(`Connected to ${name}.`);
            return id;
        } catch (error) {
            notificationService.error(`Could not connect. ${errorText(error)}`);
            return null;
        }
    };

    const patchSource = (id: string, changes: Partial<DataSource>) =>
        setDataSources(prev => {
            const source = prev.get(id);
            return source ? new Map(prev).set(id, { ...source, ...changes }) : prev;
        });

    const setRefreshMinutes = async (source: DataSource, refreshMinutes: number) => {
        const set = (minutes: number | undefined) => patchSource(source.id, { connectionDetails: { ...source.connectionDetails!, refreshMinutes: minutes } });
        set(refreshMinutes);
        try {
            await dataSourceService.update(source.id, { refreshMinutes });
        } catch (error) {
            set(source.connectionDetails!.refreshMinutes);
            notificationService.error(`This could not be saved. ${errorText(error)}`);
        }
    };

    /** Saves the rows and their columns together. When the rows do not fit, the columns go back to what they were. */
    const replaceRows = async ({ id, fields: previous }: DataSource, { rows, fields }: Pick<ImportedTable, 'rows' | 'fields'>) => {
        await dataSourceService.update(id, { fields });
        try {
            const { lastSync, rowCount, byteSize } = await dataSourceService.saveRows(id, rows);
            patchSource(id, { data: rows, fields, status: 'connected', lastSync, rowCount, byteSize });
        } catch (error) {
            await dataSourceService.update(id, { fields: previous }).catch(() => undefined);
            throw error;
        }
    };

    /** Adds the sources of a backup, all of them or none. Answers with the id each one has now. */
    const restoreSources = async (sources: BackupSource[], onProgress: (done: number) => void) => {
        if (!workspaceId) throw new Error('Your workspace is still loading. Try again in a moment.');
        const created: DataSource[] = [];
        try {
            for (const { name, type, fields, connectionDetails, transformations, rows } of sources) {
                onProgress(created.length);
                const source = await dataSourceService.create(workspaceId, { name, type, fields, connectionDetails }, rows);
                created.push({ ...source, transformations });
                if (transformations.length > 0) await dataSourceService.update(source.id, { transformations });
            }
        } catch (error) {
            for (const { id } of created) await dataSourceService.remove(id).catch(() => undefined);
            throw error;
        }
        setDataSources(prev => new Map([...prev, ...created.map(source => [source.id, source] as const)]));
        return new Map(created.map((source, i) => [sources[i].id, source.id]));
    };

    const removeDataSource = async (id: string) => {
        try {
            await dataSourceService.remove(id);
            setDataSources(prev => {
                const next = new Map(prev);
                next.delete(id);
                return next;
            });
            setRelationships(prev => prev.filter(r => r.sourceAId !== id && r.sourceBId !== id));
            notificationService.success('Data source removed.');
        } catch (error) {
            notificationService.error(`The data source could not be removed. ${errorText(error)}`);
        }
    };

    // --- Transformations ---
    const getTransformationsForSource = (sourceId: string) => dataSources.get(sourceId)?.transformations || [];

    const applyTransformations = async (sourceId: string, transformations: Transformation[]) => {
        const previous = getTransformationsForSource(sourceId);
        patchSource(sourceId, { transformations });
        try {
            await dataSourceService.update(sourceId, { transformations });
            return true;
        } catch (error) {
            patchSource(sourceId, { transformations: previous });
            notificationService.error(`This step could not be saved, so it was undone. ${errorText(error)}`);
            return false;
        }
    };

    const reloadRows = async ({ id, name }: DataSource) => {
        try {
            patchSource(id, { data: await api<any[]>(`/data-sources/${id}/data`), status: 'connected' });
        } catch (error) {
            notificationService.error(`"${name}" could not be loaded. ${errorText(error)}`);
        }
    };

    const value: DataContextProps = {
        dataSources,
        transformedSources,
        datasets,
        activeDataset,
        activeSourceId: (activeDataset?.sources.find(s => s.id === activeDatasetId) ?? activeDataset?.sources[0])?.id ?? null,
        setActiveDataset,
        relationships,
        dataModelerLayout,
        dataStudioCanvasLayout,
        parameters,
        blendedData,
        blendedFields,
        getRowsFor,
        getFieldLabel,
        getSampleRows,
        getWidgetDataset,
        openWorkspace,
        addDataSourceFromFile,
        loadSampleData,
        createDataSourceFromConnection,
        reloadRows,
        replaceRows,
        setRefreshMinutes,
        restoreSources,
        removeDataSource,
        setRelationships,
        setParameters,
        setDataModelerLayout,
        setDataStudioCanvasLayout,
        getTransformationsForSource,
        applyTransformations,
        addParameter: parameter => setParameters(prev => [...prev, { ...parameter, id: newId() }]),
        updateParameter: (id, updates) => setParameters(prev => prev.map(p => (p.id === id ? { ...p, ...updates } : p))),
        removeParameter: id => setParameters(prev => prev.filter(p => p.id !== id)),
        isDataSourcesLoading,
        uploadProgress,
        setUploadProgress,
    };

    return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
};
