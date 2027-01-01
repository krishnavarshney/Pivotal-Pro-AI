import React, { useState, useCallback, useMemo, useRef } from 'react';
import { FieldTypeIcon } from '../components/ui/FieldTypeIcon';
import * as _ from 'lodash-es';
import { useDashboard } from '../contexts/DashboardProvider';
import { Transformation, TransformationType, Field, FieldType, ContextMenuItem, AiDataSuggestion, DataSource } from '../utils/types';
import { EmptyState } from '../components/arc/EmptyState';
import { Button } from '../components/ui/Button';
import { TextShimmer } from '../components/arc/TextShimmer';
import { Sheet, SheetContent } from '../components/ui/Sheet';
import { cn, inputClasses } from '../components/ui/utils';
import { X, Calculator, ListFilter, Replace, Braces, List, Trash, Pencil, CaseSensitive, Hash, Type, Baseline, CircleSlash, Settings, Lightbulb, MoreVertical, ArrowLeftRight, Rows3, Clock, ArrowUpAZ, ArrowDownAZ, Copy, SlidersHorizontal, Columns3 as ColumnsIcon } from 'lucide-react';
import { motion, AnimatePresence, Reorder } from 'motion/react';
import { applyTransformsToFields, applyTransformsToData } from '../utils/dataProcessing/transformations';
import { findCleaning } from '../utils/cleaning';
import { describeStep, stepName } from '../utils/describeStep';
import { isDayFirst } from '../utils/importData';
import * as aiService from '../services/aiService';
import { DataTools } from '../components/common/DataHeader';
import { SourcePicker } from '../components/dashboard/DatasetSelector';
import { useSidebar } from '../components/ui/sidebar';
import { notificationService } from '../services/notificationService';

const getTransformIcon = (type: TransformationType): React.ReactElement => {
    switch (type) {
        case TransformationType.CREATE_CALCULATED_FIELD: return <Calculator size={16} />;
        case TransformationType.CREATE_CATEGORICAL_COLUMN: return <Braces size={16} />;
        case TransformationType.REMOVE_DUPLICATES: return <List size={16} />;
        case TransformationType.FILTER_ROWS: return <ListFilter size={16} />;
        case TransformationType.DELETE_FIELD: return <Trash size={16} className="text-red-500" />;
        case TransformationType.RENAME_FIELD: return <Pencil size={16} />;
        case TransformationType.CHANGE_TYPE: return <CaseSensitive size={16} />;
        case TransformationType.STANDARDIZE_TEXT: return <Baseline size={16} />;
        case TransformationType.REPLACE_VALUES: return <Replace size={16} />;
        case TransformationType.HANDLE_NULLS: return <CircleSlash size={16} />;
        case TransformationType.SPLIT_COLUMN: return <ColumnsIcon size={16} />;
        case TransformationType.MERGE_COLUMNS: return <ArrowLeftRight size={16} />;
        case TransformationType.UNPIVOT: return <Rows3 size={16} />;
        case TransformationType.CONVERT_TO_DATETIME: return <Clock size={16} />;
        case TransformationType.DUPLICATE_FIELD: return <Copy size={16} />;
        default: return <Settings size={16} />;
    }
};

const TransformationCard: React.FC<{ transform: Transformation; onRemove: (id: string) => void; isReordering: boolean; }> = ({ transform, onRemove, isReordering }) => {
    const icon = getTransformIcon(transform.type);
    
    return (
        <div className="p-3 bg-card rounded-lg group text-left border border-border relative">
            <div className={`absolute -left-4 top-1/2 -mt-px w-4 h-px bg-border group-first:hidden ${isReordering ? 'opacity-50' : ''}`} />
            <div className={`absolute -left-4 bottom-0 h-1/2 w-px bg-border group-last:hidden ${isReordering ? 'opacity-50' : ''}`} />
            <div className={`absolute -left-4 top-0 h-1/2 w-px bg-border group-first:hidden ${isReordering ? 'opacity-50' : ''}`} />
            
            <div className="flex justify-between items-start">
                <div className="flex items-start gap-3 truncate pr-2">
                    <span className="flex-shrink-0 text-muted-foreground mt-0.5">{icon}</span>
                    <div className="truncate">
                        <p className="font-semibold text-sm text-card-foreground truncate flex items-center gap-2">
                            {stepName(transform)}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1 truncate" title={describeStep(transform)}>
                            {describeStep(transform)}
                        </p>
                    </div>
                </div>
                <button onClick={() => onRemove(transform.id)} className="p-1.5 rounded-full hover:bg-destructive/10 text-muted-foreground hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring flex-shrink-0" aria-label={`Remove step: ${stepName(transform)}`}>
                    <X size={14}/>
                </button>
            </div>
        </div>
    );
};

/** Closed for as long as the tab is open */
const dismissed = new Set<string>();

const CleaningSuggestions: React.FC<{ sourceId: string; rows: any[]; fields: DataSource['fields']; onUnpivot: () => void }> = ({ sourceId, rows, fields, onUnpivot }) => {
    const { addTransformation } = useDashboard();
    const [, refresh] = useState(0);
    const all = useMemo(() => findCleaning(rows, fields), [rows, fields]);
    const suggestions = all.filter(({ id }) => !dismissed.has(`${sourceId}:${id}`));
    if (suggestions.length === 0) return null;
    return (
        <section aria-labelledby="cleaning-suggestions" className="space-y-2 p-4 pb-0">
            <h4 id="cleaning-suggestions" className="text-sm font-semibold">Suggestions</h4>
            {suggestions.map(({ id, title, type, options }) => (
                <div key={id} className="space-y-3 rounded-lg border border-border bg-card p-3 text-sm">
                    <div className="flex items-start justify-between gap-2">
                        <p className="min-w-0 break-words font-medium">{title}</p>
                        <button aria-label={`Hide: ${title}`} className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => { dismissed.add(`${sourceId}:${id}`); refresh(n => n + 1); }}><X size={14} /></button>
                    </div>
                    {options.map(({ label, payload, examples, note }) => (
                        <div key={label} className="space-y-2">
                            <ul className="space-y-0.5 text-xs">
                                {examples.map(({ before, after }) => <li key={before} className="break-words"><span className="text-muted-foreground line-through decoration-muted-foreground/50">{before}</span> <span aria-hidden>→</span><span className="sr-only">becomes</span> <span className="font-medium">{after}</span></li>)}
                            </ul>
                            {note && <p className="text-xs text-muted-foreground">{note}</p>}
                            <Button variant="outline" size="sm" className="max-w-full" onClick={() => (type === TransformationType.UNPIVOT ? onUnpivot() : addTransformation(sourceId, type, payload))}><span className="truncate">{label}</span></Button>
                        </div>
                    ))}
                </div>
            ))}
        </section>
    );
};

const AiSuggestionCard: React.FC<{ suggestion: AiDataSuggestion; onApply: () => void; }> = ({ suggestion, onApply }) => {
    return (
    <div className="p-3 rounded-lg group text-left border border-primary/20 bg-primary/5 relative">
         <div className="absolute -left-4 top-1/2 -mt-px w-4 h-px bg-border group-first:hidden" />
        <div className="flex items-start gap-3">
            <span className="flex-shrink-0 text-primary mt-0.5"><Lightbulb size={16} /></span>
            <div>
                <p className="font-semibold text-sm text-foreground">{suggestion.title}</p>
                <p className="text-xs text-muted-foreground mt-1">{suggestion.description}</p>
                <Button variant="secondary" onClick={onApply} className="text-xs py-1 px-2 mt-3 hover:bg-primary/20">Apply suggestion</Button>
            </div>
        </div>
    </div>
)};

const AiSuggestionSkeleton: React.FC = () => (
    <div className="p-3 rounded-lg border border-border/50 bg-card animate-pulse">
        <div className="flex items-start gap-3">
            <div className="w-4 h-4 rounded-full bg-muted mt-0.5"></div>
            <div className="flex-grow space-y-2">
                <div className="h-4 w-3/4 bg-muted rounded"></div>
                <div className="h-3 w-full bg-muted rounded"></div>
                <div className="h-3 w-1/2 bg-muted rounded"></div>
                <div className="h-6 w-24 bg-muted rounded-md mt-1"></div>
            </div>
        </div>
    </div>
);

const StudioSidebar: React.FC<{
    source: DataSource;
    transformations: Transformation[];
    transformedFields: { dimensions: Field[]; measures: Field[] };
    rows: any[];
    onRemoveTransform: (id: string) => void;
    onReorderTransforms: (transforms: Transformation[]) => void;
    openFieldContextMenu: (e: React.MouseEvent, field: Field) => void;
    onMerge: () => void;
    onFilterRows: () => void;
    onUnpivot: () => void;
}> = (props) => {
    const { addTransformation, openAddFieldModal, aiConfig, isAiReady } = useDashboard();
    const { source, transformations, transformedFields, openFieldContextMenu, onReorderTransforms } = props;
    const [activeTab, setActiveTab] = useState<'steps' | 'fields'>('steps');
    const [fieldSearch, setFieldSearch] = useState('');
    const [aiSuggestions, setAiSuggestions] = useState<AiDataSuggestion[]>([]);
    const [isGenerating, setIsGenerating] = useState(false);
    const [isReordering, setIsReordering] = useState(false);

    const filteredFields = useMemo(() => {
        if (!fieldSearch) return transformedFields;
        const lower = fieldSearch.toLowerCase();
        return {
            dimensions: transformedFields.dimensions.filter(f => f.simpleName.toLowerCase().includes(lower)),
            measures: transformedFields.measures.filter(f => f.simpleName.toLowerCase().includes(lower)),
        };
    }, [transformedFields, fieldSearch]);

    const handleGenerateSuggestions = useCallback(async () => {
        if (!aiConfig) return;
        setIsGenerating(true); setAiSuggestions([]);
        try {
            const suggestions = await aiService.getAiDataStudioSuggestions(aiConfig, [...source.fields.dimensions, ...source.fields.measures], source.data.slice(0, 10), transformations);
            setAiSuggestions(suggestions);
        } catch (error) { 
            notificationService.error("Error fetching AI suggestions."); } 
        finally { setIsGenerating(false); }
    }, [aiConfig, source, transformations]);

    const MotionDiv = motion.div as any;
    // Not a component of its own: one made here would be new on every render, and a panel that is closing would wait for it forever
    const tabButton = (tabId: 'fields' | 'steps', children: React.ReactNode) => (
        <button onClick={() => setActiveTab(tabId)} className={`flex-1 flex justify-center items-center gap-2 p-3 font-semibold text-sm transition-colors relative ${activeTab === tabId ? 'text-primary' : 'text-muted-foreground hover:text-foreground'}`}>
            {children}
            {activeTab === tabId && <MotionDiv className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary-mark" layoutId="studio-tab-underline" />}
        </button>
    );

    return (
        <div data-help="steps" className="h-full lg:border-r border-border flex flex-col overflow-hidden">
            <div className="flex border-b border-border flex-shrink-0 max-lg:pr-12">
                {tabButton('steps', <><List size={16}/> Steps</>)}
                {tabButton('fields', <><ColumnsIcon size={16}/> Fields</>)}
            </div>
            {activeTab === 'fields' && <div className="px-4 pt-4 flex-shrink-0"><input type="text" placeholder="Search fields..." value={fieldSearch} onChange={e => setFieldSearch(e.target.value)} className={`${inputClasses} h-9`} /></div>}
            <div className="flex-grow overflow-y-auto space-y-2">
                <AnimatePresence mode="wait">
                    <MotionDiv key={activeTab} initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="h-full">
                        {activeTab === 'fields' && (
                            <div className="space-y-4 p-4">
                                {filteredFields.dimensions.length > 0 && (
                                    <div>
                                        <h4 className="font-semibold text-xs text-muted-foreground mb-2 px-1">Categories</h4>
                                        {filteredFields.dimensions.map(f => <FieldRow key={f.name} field={f} onContextMenu={(e) => openFieldContextMenu(e, f)} />)}
                                    </div>
                                )}
                                {filteredFields.measures.length > 0 && (
                                    <div>
                                        <h4 className="font-semibold text-xs text-muted-foreground mb-2 px-1">Numbers</h4>
                                        {filteredFields.measures.map(f => <FieldRow key={f.name} field={f} onContextMenu={(e) => openFieldContextMenu(e, f)} />)}
                                    </div>
                                )}
                            </div>
                        )}
                        {activeTab === 'steps' && <CleaningSuggestions key={source.id} sourceId={source.id} rows={props.rows} fields={transformedFields} onUnpivot={props.onUnpivot} />}
                        {activeTab === 'steps' && (
                             <div className="space-y-2 p-4 pl-8">
                                {isGenerating && <><AiSuggestionSkeleton /><AiSuggestionSkeleton /></>}
                                {aiSuggestions.map((s, i) => <AiSuggestionCard key={`sugg-${i}`} suggestion={s} onApply={() => addTransformation(source.id, s.transformationType, s.payload)} />)}
                                
                                <Reorder.Group axis="y" values={transformations} onReorder={onReorderTransforms} onDragStart={() => setIsReordering(true)} onDragEnd={() => setIsReordering(false)} className="space-y-2">
                                    {transformations.map(t => (
                                        <Reorder.Item key={t.id} value={t} className="cursor-grab active:cursor-grabbing">
                                            <TransformationCard transform={t} onRemove={() => props.onRemoveTransform(t.id)} isReordering={isReordering} />
                                        </Reorder.Item>
                                    ))}
                                </Reorder.Group>
                                {!isGenerating && transformations.length === 0 && aiSuggestions.length === 0 && <EmptyState isSmall title="No cleaning steps yet">Each change you make to a column is listed here.</EmptyState>}
                            </div>
                        )}
                    </MotionDiv>
                </AnimatePresence>
            </div>
            <div className="p-4 border-t border-border flex-shrink-0 space-y-2">
                {isAiReady && (
                    <Button variant="outline" className="w-full" onClick={handleGenerateSuggestions} disabled={isGenerating}>
                        <Lightbulb size={16} /> {isGenerating ? <TextShimmer>Analyzing...</TextShimmer> : 'Get AI suggestions'}
                    </Button>
                )}
                <div className="grid grid-cols-2 gap-2">
                    <Button data-help="calculate" variant="outline" className="w-full" onClick={() => openAddFieldModal(source.id, 'formula')}><Calculator/> Calculated field</Button>
                    <Button variant="outline" className="w-full" onClick={() => openAddFieldModal(source.id, 'grouping')}><Braces/> Group values</Button>
                    <Button variant="outline" onClick={props.onFilterRows}><ListFilter/> Filter rows</Button>
                    <Button variant="outline" onClick={props.onMerge}><ArrowLeftRight/> Merge columns</Button>
                    <Button variant="outline" className="col-span-2" onClick={props.onUnpivot}><Rows3/> Columns into rows</Button>
                </div>
            </div>
        </div>
    );
};

const FieldRow: React.FC<{field: Field, onContextMenu: (e: React.MouseEvent) => void}> = ({ field, onContextMenu }) => {
    return (
        <button onClick={onContextMenu} onContextMenu={onContextMenu} aria-label={`Actions for ${field.simpleName}`} className="w-full text-left flex items-center gap-2 p-2 rounded-md hover:bg-accent text-sm">
            <FieldTypeIcon type={field.type} />
            <span className="font-medium text-foreground truncate flex-1">{field.simpleName}</span>
            <MoreVertical size={16} className="text-muted-foreground flex-shrink-0" />
        </button>
    );
};

const DataGrid: React.FC<{
    fields: Field[];
    data: any[];
    sort: { key: string, order: 'asc' | 'desc' } | null;
    onSort: (key: string) => void;
    onColumnMenu: (e: React.MouseEvent, field: Field) => void;
}> = ({ fields, data, sort, onSort, onColumnMenu }) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const [scrollTop, setScrollTop] = useState(0);
    const ROW_HEIGHT = 36;
    const onScroll = (e: React.UIEvent<HTMLDivElement>) => setScrollTop(e.currentTarget.scrollTop);
    
    const itemsToRender = useMemo(() => containerRef.current ? Math.ceil(containerRef.current.clientHeight / ROW_HEIGHT) + 5 : Math.ceil(window.innerHeight / ROW_HEIGHT), [containerRef.current?.clientHeight]);
    // A step can leave fewer rows than the scroll position expects
    const startIndex = Math.max(0, Math.min(Math.floor(scrollTop / ROW_HEIGHT), data.length - itemsToRender));
    const visibleRows = useMemo(() => data.slice(startIndex, Math.min(data.length, startIndex + itemsToRender)), [data, startIndex, itemsToRender]);
    const rowsBelow = data.length - startIndex - visibleRows.length;
    
    return (
        <div className="flex flex-col overflow-hidden">
            <div className="flex-grow overflow-auto" onScroll={onScroll} ref={containerRef}>
                    <table className="min-w-full text-sm text-left border-separate border-spacing-0">
                        <thead className="sticky top-0 z-10 bg-secondary">
                            <tr>
                                {fields.map(field => (
                                    <th key={field.name} scope="col" className="group h-10 whitespace-nowrap border-b border-border px-3 font-medium text-foreground">
                                        <div className={cn('flex h-full items-center justify-between gap-2', field.type === FieldType.MEASURE && 'flex-row-reverse')}>
                                            <button onClick={() => onSort(field.name)} className="flex items-center gap-1.5 hover:text-primary">
                                                <span>{field.simpleName}</span>
                                                {sort?.key === field.name && (sort.order === 'asc' ? <ArrowUpAZ size={16} className="text-primary"/> : <ArrowDownAZ size={16} className="text-primary"/>)}
                                            </button>
                                            <button onClick={(e) => onColumnMenu(e, field)} className="rounded p-1 text-muted-foreground opacity-0 hover:bg-muted hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover:opacity-100 no-hover:opacity-100" aria-label={`Options for ${field.simpleName} column`}><MoreVertical size={16} /></button>
                                        </div>
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {/* Empty rows stand in for the ones out of view. Padding on the table itself would push the header away. */}
                            {startIndex > 0 && <tr aria-hidden style={{ height: startIndex * ROW_HEIGHT }}><td colSpan={fields.length} /></tr>}
                            {visibleRows.map((row, index) => (
                                <tr key={startIndex + index} className="text-foreground hover:bg-accent" style={{height: ROW_HEIGHT}}>
                                    {fields.map(field => (
                                        <td key={field.name} className={cn('whitespace-nowrap border-b border-border px-3', field.type === FieldType.MEASURE && 'text-right tabular-nums')} title={String(row[field.name] ?? '')}>
                                            <span className="truncate block">{String(row[field.name] ?? '–')}</span>
                                        </td>
                                    ))}
                                </tr>
                            ))}
                            {rowsBelow > 0 && <tr aria-hidden style={{ height: rowsBelow * ROW_HEIGHT }}><td colSpan={fields.length} /></tr>}
                        </tbody>
                    </table>
            </div>
        </div>
    );
}

export const DataStudioView: React.FC = () => {
    const { 
        dataSources, 
        activeDataset,
        studioSourceId, 
        setView, 
        getTransformationsForSource, 
        reorderTransformations, 
        addTransformation, 
        removeTransformation, 
        openContextMenu, 
        openInputModal, 
        openSplitColumnModal, 
        openMergeColumnsModal, 
        openFilterRowsModal, setUnpivotRequest,
        parameters, 
        openParameterModal,
    } = useDashboard();
    const { isMobile } = useSidebar();
    const [isSidebarOpen, setSidebarOpen] = useState(false);
    const [sort, setSort] = useState<{ key: string, order: 'asc' | 'desc' } | null>(null);

    // Browse may have moved on to other data since a source was picked here. A joined dataset has several sources.
    const shownSources = activeDataset!.sources;
    const activeSource = dataSources.get((shownSources.find(s => s.id === studioSourceId) ?? shownSources[0]).id)!;
    const transformations = useMemo(() => getTransformationsForSource(activeSource.id), [activeSource, getTransformationsForSource]);
    
    const { transformedFields, cleanedData } = useMemo(() => ({
        transformedFields: applyTransformsToFields(activeSource, transformations),
        cleanedData: applyTransformsToData(activeSource.data, transformations, parameters),
    }), [activeSource, transformations, parameters]);
    const transformedData = useMemo(() => (sort ? _.orderBy(cleanedData, [sort.key], [sort.order]) : cleanedData), [cleanedData, sort]);

    const handleSort = (key: string) => setSort(prev => (prev?.key === key && prev.order === 'asc' ? { key, order: 'desc' } : { key, order: 'asc' }));

    const allTransformedFields = [...transformedFields.dimensions, ...transformedFields.measures];

    const openMerge = (firstField?: string) => openMergeColumnsModal({
        availableFields: allTransformedFields,
        rows: transformedData,
        firstField,
        onConfirm: payload => addTransformation(activeSource.id, TransformationType.MERGE_COLUMNS, payload),
    });

    const openFilterRows = (firstField?: string) => openFilterRowsModal({
        availableFields: allTransformedFields,
        rows: cleanedData,
        firstField,
        onConfirm: payload => addTransformation(activeSource.id, TransformationType.FILTER_ROWS, payload),
    });

    const openUnpivot = () => setUnpivotRequest({
        availableFields: allTransformedFields,
        rows: cleanedData,
        onConfirm: payload => addTransformation(activeSource.id, TransformationType.UNPIVOT, payload),
    });

    const openFieldContextMenu = (e: React.MouseEvent, field: Field) => {
        e.preventDefault();
        let items: ContextMenuItem[] = [
            { label: 'Sort ascending', icon: <ArrowUpAZ/>, onClick: () => setSort({ key: field.name, order: 'asc' }) },
            { label: 'Sort descending', icon: <ArrowDownAZ/>, onClick: () => setSort({ key: field.name, order: 'desc' }) },
            { label: '---', onClick: ()=>{}},
            { label: 'Rename...', icon: <Pencil/>, onClick: () => openInputModal({
                title: `Rename field`,
                message: `Enter a new name for "${field.simpleName}".`,
                inputLabel: "New field name",
                initialValue: field.simpleName,
                actionLabel: "Rename",
                onConfirm: (newName) => addTransformation(activeSource.id, TransformationType.RENAME_FIELD, { oldName: field.name, newName })
            }) },
            { label: 'Duplicate...', icon: <Copy/>, onClick: () => openInputModal({ title: `Duplicate ${field.simpleName}`, inputLabel: "New field name", initialValue: `${field.simpleName}_copy`, onConfirm: (newName) => addTransformation(activeSource.id, TransformationType.DUPLICATE_FIELD, { fieldName: field.name, newFieldName: newName }) })},
            { label: 'Delete', icon: <Trash/>, onClick: () => addTransformation(activeSource.id, TransformationType.DELETE_FIELD, { name: field.name }) },
        ];
        
        const typeChangeItems: ContextMenuItem[] = [{ label: '---', onClick:()=>{} }];
        if(field.type !== FieldType.MEASURE) typeChangeItems.push({ label: 'Treat as number', icon: <Hash/>, onClick: () => addTransformation(activeSource.id, TransformationType.CHANGE_TYPE, { name: field.name, to: FieldType.MEASURE }) });
        if(field.type !== FieldType.DIMENSION) typeChangeItems.push({ label: 'Treat as category', icon: <Type/>, onClick: () => addTransformation(activeSource.id, TransformationType.CHANGE_TYPE, { name: field.name, to: FieldType.DIMENSION }) });
        if (field.type !== FieldType.DATETIME) {
            const convert = (label: string, dayFirst: boolean) => typeChangeItems.push({ label, icon: <Clock/>, onClick: () => addTransformation(activeSource.id, TransformationType.CONVERT_TO_DATETIME, { fieldName: field.name, dayFirst }) });
            const dayFirst = isDayFirst(transformedData.map(row => row[field.name]));
            if (dayFirst !== null) convert('Convert to date/time', dayFirst);
            else {
                convert('Convert to date, day first', true);
                convert('Convert to date, month first', false);
            }
        }
        if(typeChangeItems.length > 1) items.push(...typeChangeItems);
        
        if (field.type === FieldType.DIMENSION) {
            items.push({ label: '---', onClick: ()=>{}},
                { label: 'Split column...', icon: <ColumnsIcon/>, onClick: () => openSplitColumnModal(field, (payload) => addTransformation(activeSource.id, TransformationType.SPLIT_COLUMN, payload))},
                { label: 'Trim whitespace', icon: <Baseline/>, onClick: () => addTransformation(activeSource.id, TransformationType.STANDARDIZE_TEXT, { fieldName: field.name, operation: 'trim' }) }
            );
        }
        items.push({ label: '---', onClick: ()=>{}}, { label: 'Merge with...', icon: <ArrowLeftRight/>, onClick: () => openMerge(field.name) }, { label: 'Fill empty cells...', icon: <CircleSlash/>, onClick: () => openInputModal({ title: `Fill empty cells in "${field.simpleName}"`, inputLabel: 'Value to fill with', onConfirm: (value) => addTransformation(activeSource.id, TransformationType.HANDLE_NULLS, { fieldName: field.name, strategy: 'value', value }) }) },
            { label: '---', onClick: ()=>{}},
            { label: 'Filter rows...', icon: <ListFilter/>, onClick: () => openFilterRows(field.name) },
            { label: 'Remove rows where it is empty', icon: <Trash/>, onClick: () => addTransformation(activeSource.id, TransformationType.HANDLE_NULLS, { fieldName: field.name, strategy: 'remove_row' }) });
        openContextMenu(e.clientX, e.clientY, items);
    };


    const sidebar = (
        <StudioSidebar
            source={activeSource}
            transformations={transformations}
            transformedFields={transformedFields}
            rows={cleanedData}
            onRemoveTransform={(id) => removeTransformation(activeSource.id, id)}
            onMerge={() => openMerge()}
            onFilterRows={() => openFilterRows()}
            onUnpivot={openUnpivot}
            onReorderTransforms={(newTransforms) => reorderTransformations(activeSource.id, newTransforms)}
            openFieldContextMenu={openFieldContextMenu}
        />
    );

    return (
        <div className="h-full bg-background flex flex-col relative">
            <DataTools>
                <SourcePicker
                    label="Source to clean" value={activeSource.id} onChange={sourceId => setView('studio', { sourceId })}
                    choices={Array.from(dataSources.values(), ({ id, name, data }) => ({ id, name, detail: `${data.length.toLocaleString()} rows` }))}
                />
                <Button variant="outline" onClick={openParameterModal} aria-label="Parameters" className="max-sm:w-10 max-sm:px-0"><SlidersHorizontal size={16} /><span className="max-sm:hidden">Parameters</span></Button>
                {isMobile && <Button variant="outline" size="icon" aria-label="Steps and fields" onClick={() => setSidebarOpen(true)}><List size={16}/></Button>}
            </DataTools>
            <div className="flex-grow grid grid-cols-1 lg:grid-cols-[420px_1fr] min-h-0">
                {isMobile ? (
                    <Sheet open={isSidebarOpen} onOpenChange={setSidebarOpen}>
                        <SheetContent side="left" className="w-[420px] max-w-[95vw] p-0 flex flex-col">{sidebar}</SheetContent>
                    </Sheet>
                ) : sidebar}
                <DataGrid
                    fields={allTransformedFields}
                    data={transformedData}
                    sort={sort}
                    onSort={handleSort}
                    onColumnMenu={openFieldContextMenu}
                />
            </div>
        </div>
    );
};
