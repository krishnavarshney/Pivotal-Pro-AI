import { useState, useCallback, useMemo, useRef, FC, ReactNode } from 'react';
import { v4 as newId } from 'uuid';
import {
    Connector, DataContextProps, DataModelerLayout, DataSource, DataStudioCanvasLayout, Parameter, Relationship,
    Transformation, TransformationType, UploadProgress, WidgetState, Workspace,
} from '../utils/types';
import { buildDatasets, Dataset } from '../utils/dataProcessing/blending';
import { applyTransformsToData, applyTransformsToFields, namesAddedBy } from '../utils/dataProcessing/transformations';
import { ImportedTable, readCsvText, readFile, toTable } from '../utils/importData';
import { dataSourceService, fetchApiRows, refreshApiRows } from '../services/dataSourceService';
import { api } from '../services/http';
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

    const getRowsFor = useCallback((...fieldNames: string[]) => findDataset(fieldNames)?.getRows() ?? NO_ROWS, [findDataset]);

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
            const table = await readFile(file);
            report(70, 'uploading', `Saving ${table.rows.length.toLocaleString()} rows...`);
            const { id } = await addSource({ name: file.name, type: 'file' }, table);
            setUploadProgress(null);
            notificationService.success(`${file.name} is ready (${table.rows.length.toLocaleString()} rows).`);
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

    const createDataSourceFromConnection = async ({ connector, details, name }: { connector: Connector; details: any; name: string }): Promise<string | null> => {
        try {
            const table = toTable(await fetchApiRows(details));
            const { id } = await addSource({ name, type: 'api', connectionDetails: { type: connector.id, ...details } }, table);
            notificationService.success(`Connected to ${name}.`);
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

    const refreshApiDataSource = async (source: DataSource) => {
        if (source.type !== 'api') return;
        patchSource(source.id, { status: 'syncing' });
        try {
            const { rows, fields } = toTable(await refreshApiRows(source.id));
            await dataSourceService.update(source.id, { fields });
            const saved = await dataSourceService.saveRows(source.id, rows);
            patchSource(source.id, { data: rows, fields, status: 'connected', lastSync: saved.lastSync, rowCount: saved.rowCount, byteSize: saved.byteSize });
            notificationService.success(`"${source.name}" is up to date.`);
        } catch (error) {
            patchSource(source.id, { status: 'error' });
            notificationService.error(`"${source.name}" could not be refreshed. ${errorText(error)}`);
        }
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
        } catch (error) {
            patchSource(sourceId, { transformations: previous });
            notificationService.error(`This step could not be saved, so it was undone. ${errorText(error)}`);
        }
    };

    const addTransformation = async (sourceId: string, type: TransformationType, payload: any) => {
        const { dimensions, measures } = transformedSources.get(sourceId)?.fields ?? NO_FIELDS;
        const names = namesAddedBy(type, payload);
        const taken = names.find((name, i) => names.indexOf(name) !== i || [...dimensions, ...measures].some(field => field.name === name));
        if (taken !== undefined) {
            notificationService.error(`There is already a field called "${taken}". Choose another name.`);
            return;
        }
        await applyTransformations(sourceId, [...getTransformationsForSource(sourceId), { id: newId(), type, payload }]);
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
        getSampleRows,
        getWidgetDataset,
        openWorkspace,
        addDataSourceFromFile,
        loadSampleData,
        createDataSourceFromConnection,
        reloadRows,
        refreshApiDataSource,
        removeDataSource,
        setRelationships,
        setDataModelerLayout,
        setDataStudioCanvasLayout,
        getTransformationsForSource,
        applyTransformations,
        addTransformation,
        removeTransformation: (sourceId, transformId) =>
            applyTransformations(sourceId, getTransformationsForSource(sourceId).filter(t => t.id !== transformId)),
        resetAllTransformations: sourceId => applyTransformations(sourceId, []),
        addCalculatedField: (sourceId, fieldName, formula, fieldType) =>
            addTransformation(sourceId, TransformationType.CREATE_CALCULATED_FIELD, { fieldName, formula, fieldType }),
        addParameter: parameter => setParameters(prev => [...prev, { ...parameter, id: newId() }]),
        updateParameter: (id, updates) => setParameters(prev => prev.map(p => (p.id === id ? { ...p, ...updates } : p))),
        removeParameter: id => setParameters(prev => prev.filter(p => p.id !== id)),
        isDataSourcesLoading,
        uploadProgress,
        setUploadProgress,
    };

    return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
};
