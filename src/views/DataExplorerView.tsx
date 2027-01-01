import { FieldInfo } from '../components/ui/FieldInfoPopover';
import { useState, useMemo, useEffect, useDeferredValue, useRef, FC } from 'react';
import { FieldTypeIcon } from '../components/ui/FieldTypeIcon';
import { useDashboard } from '../contexts/DashboardProvider';
import { Field, FieldType, Pill } from '../utils/types';
import { Filter, X, Check, List, Columns } from 'lucide-react';
import { describeFilter } from '../utils/describeFilter';
import { EmptyState } from '../components/arc/EmptyState';
import { SearchField } from '../components/arc/SearchField';
import { Checkbox } from '../components/ui/Checkbox';
import { Button } from '../components/ui/Button';
import { cn } from '../components/ui/utils';
import { Sheet, SheetContent } from '../components/ui/Sheet';
import * as _ from 'lodash-es';
import { DatasetSelector } from '../components/dashboard/DatasetSelector';
import { applyFilters } from '../utils/dataProcessing/filtering';
import { motion, AnimatePresence } from 'motion/react';
import { DataTools } from '../components/common/DataHeader';
import { useSidebar } from '../components/ui/sidebar.tsx';
import { Badge } from '../components/ui/Badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/Table';

const SchemaField: FC<{
    field: Field;
    isSelected: boolean;
    onSelect: () => void;
}> = ({ field, isSelected, onSelect }) => {
    return (
        <button
            onClick={onSelect}
            className={cn(
                "w-full text-left p-2.5 flex items-center gap-2.5 rounded-lg transition-all text-sm group relative overflow-hidden",
                isSelected 
                    ? "bg-primary/10 text-primary font-semibold" 
                    : "hover:bg-accent hover:text-accent-foreground"
            )}
        >
            <span className="relative z-10"><FieldTypeIcon type={field.type} /></span>
            <span className="truncate flex-grow relative z-10">{field.simpleName}</span>
        </button>
    );
};

const SchemaPanel: FC<{
    fields: Field[],
    visibleColumns: string[],
    onToggleColumn: (field: string) => void
}> = ({ fields, visibleColumns, onToggleColumn }) => {
    const [selectedField, setSelectedField] = useState<Field | null>(null);
    const [isManaging, setIsManaging] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const MotionDiv = motion.div as any;

    const filteredFields = useMemo(() => {
        if (!searchTerm) return fields;
        return fields.filter(f => f.name.toLowerCase().includes(searchTerm.toLowerCase()) || f.simpleName.toLowerCase().includes(searchTerm.toLowerCase()));
    }, [fields, searchTerm]);

    return (
    <aside aria-label="Columns" className="w-[260px] max-lg:min-h-0 max-lg:w-full max-lg:flex-1 bg-card flex flex-col flex-shrink-0 z-10 border-r border-border max-lg:border-0">
        <div className="p-4 flex-shrink-0">
            <div className="flex items-center justify-between mb-4 max-lg:pr-10">
                <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                    <List size={16} className="text-primary" />
                    Fields
                </h2>
                <Badge variant="outline" className="font-mono text-xs">{fields.length}</Badge>
            </div>
            <SearchField placeholder="Search fields..." value={searchTerm} onChange={setSearchTerm} />
        </div>
        <div className="flex-grow overflow-y-auto p-2">
            <AnimatePresence mode="wait">
                <MotionDiv
                    key={isManaging ? 'manage' : 'explore'}
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                >
                    {isManaging ? (
                        <div className="space-y-1 p-1.5">
                            {fields.map(f => (
                                <label key={f.name} className="flex items-center gap-3 p-2 rounded-md no-hover:min-h-10 hover:bg-accent cursor-pointer transition-colors">
                                    <Checkbox checked={visibleColumns.includes(f.name)} onCheckedChange={() => onToggleColumn(f.name)} />
                                    <span className="text-sm">{f.simpleName}</span>
                                </label>
                            ))}
                        </div>
                    ) : (
                        <div className="space-y-1">
                            {filteredFields.map(f => (
                                <div key={f.name}>
                                    <SchemaField field={f} isSelected={selectedField?.name === f.name} onSelect={() => setSelectedField(selectedField?.name === f.name ? null : f)} />
                                    <AnimatePresence>
                                        {selectedField?.name === f.name && (
                                            <MotionDiv initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                                                <div className="px-2.5 pb-4 pt-2"><FieldInfo field={selectedField} isBare /></div>
                                            </MotionDiv>
                                        )}
                                    </AnimatePresence>
                                </div>
                            ))}
                        </div>
                    )}
                </MotionDiv>
            </AnimatePresence>
        </div>
        <div className="p-3 flex-shrink-0 bg-card">
            <Button variant="secondary" className="w-full" onClick={() => setIsManaging(!isManaging)}>
                {isManaging ? <><Check size={16}/> Done</> : <><Columns size={16}/> Manage columns ({visibleColumns.length}/{fields.length})</>}
            </Button>
        </div>
    </aside>
    );
};

const FiltersPanel: FC<{
    filters: Pill[],
    onRemoveFilter: (pillId: string) => void,
    onEditFilter: (pill: Pill) => void,
    onAddFilter: () => void,
}> = ({ filters, onRemoveFilter, onEditFilter, onAddFilter }) => {
    const MotionDiv = motion.div as any;
    return (
    <aside aria-label="Active filters" className="w-[260px] max-lg:min-h-0 max-lg:w-full max-lg:flex-1 border-l border-border max-lg:border-0 bg-card flex flex-col flex-shrink-0 z-10">
        <div className="p-4 flex-shrink-0">
            <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                <Filter size={16} className="text-primary" />
                Active filters
            </h2>
        </div>
        <div className="flex-grow overflow-y-auto p-3 space-y-2">
            <AnimatePresence>
            {filters.map(pill => (
                <MotionDiv key={pill.id} layout initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 20 }}>
                    <div onClick={() => onEditFilter(pill)} className="p-3 rounded-lg bg-secondary/50 cursor-pointer hover:bg-secondary transition-all group">
                        <div className="flex items-start justify-between">
                            <p className="font-semibold text-sm text-foreground">{pill.simpleName}</p>
                            <button onClick={(e) => { e.stopPropagation(); onRemoveFilter(pill.id); }} className="p-1.5 -m-0.5 no-hover:-m-2 no-hover:p-3 rounded-full hover:bg-destructive/10 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 focus-visible:opacity-100 no-hover:opacity-100 transition-opacity" aria-label={`Remove filter on ${pill.simpleName}`}><X size={14}/></button>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground break-words">{describeFilter(pill)}</p>
                    </div>
                </MotionDiv>
            ))}
            </AnimatePresence>
            {filters.length === 0 && (
                <EmptyState isSmall icon={<Filter size={20} />} title="No active filters">Add one to see only some of the rows.</EmptyState>
            )}
        </div>
        <div className="p-3 flex-shrink-0 bg-card">
            <Button variant="secondary" className="w-full" onClick={onAddFilter}>
                <Filter size={16}/> Add filter
            </Button>
        </div>
    </aside>
    );
};

const PAGE_SIZE = 100;

const RowsTable: FC<{ fields: Field[]; rows: any[] }> = ({ fields, rows }) => {
    const [sort, setSort] = useState<{ name: string; direction: 'asc' | 'desc' } | null>(null);
    const [page, setPage] = useState(0);
    useEffect(() => setPage(0), [rows, sort]);

    const sorted = useMemo(() => (sort ? _.orderBy(rows, [row => row[sort.name] ?? null], [sort.direction]) : rows), [rows, sort]);
    const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    const cycle = (name: string) => setSort(s => (s?.name !== name ? { name, direction: 'asc' } : s.direction === 'asc' ? { name, direction: 'desc' } : null));

    return (
        <>
            <div className="flex-grow overflow-auto">
                <Table className="text-sm min-w-full">
                    <TableHeader className="sticky top-0 bg-secondary">
                        <TableRow>
                            {fields.map(field => (
                                <TableHead key={field.name} scope="col" aria-sort={sort?.name === field.name ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'} className="h-auto p-0 font-medium text-foreground">
                                    <button onClick={() => cycle(field.name)} className={cn('w-full px-3 py-2 whitespace-nowrap', field.type === FieldType.MEASURE ? 'text-right' : 'text-left')}>
                                        {field.simpleName} {sort?.name === field.name && (sort.direction === 'asc' ? '↑' : '↓')}
                                    </button>
                                </TableHead>
                            ))}
                        </TableRow>
                    </TableHeader>
                    <TableBody className="divide-y divide-border">
                        {sorted.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((row, i) => (
                            <TableRow key={i} className="hover:bg-accent">
                                {fields.map(field => {
                                    const text = row[field.name] == null ? '' : typeof row[field.name] === 'number' ? row[field.name].toLocaleString(undefined, { maximumFractionDigits: 6 }) : String(row[field.name]);
                                    return <TableCell key={field.name} title={text} className={cn('px-3 py-1.5 max-w-xs truncate', field.type === FieldType.MEASURE && 'text-right tabular-nums')}>{text}</TableCell>;
                                })}
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
                {rows.length === 0 && <EmptyState title="No rows match">Change the search or a filter to see rows again.</EmptyState>}
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-2 border-t border-border text-sm text-muted-foreground">
                <span>{rows.length.toLocaleString()} rows</span>
                <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
                    <span className="tabular-nums">{page + 1} of {pages.toLocaleString()}</span>
                    <Button variant="outline" size="sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Next</Button>
                </div>
            </div>
        </>
    );
};

export const DataExplorerView: FC = () => {
    const { activeDataset, blendedData, blendedFields, openFilterConfigModal, openSelectFieldModal } = useDashboard();
    const [searchTerm, setSearchTerm] = useState('');
    const [hiddenColumns, setHiddenColumns] = useState<string[]>([]);
    const [activeFilters, setActiveFilters] = useState<Pill[]>([]);
    const { isMobile } = useSidebar();
    const [isSchemaOpen, setSchemaOpen] = useState(false);
    const [isFiltersOpen, setFiltersOpen] = useState(false);

    // Another dataset has other columns
    const shownDataset = useRef(activeDataset?.id);
    useEffect(() => {
        if (shownDataset.current === activeDataset?.id) return;
        shownDataset.current = activeDataset?.id;
        setHiddenColumns([]);
        setActiveFilters([]);
    }, [activeDataset?.id]);

    const allFields = useMemo(() => [...blendedFields.dimensions, ...blendedFields.measures], [blendedFields]);
    const visibleFields = useMemo(() => allFields.filter(f => !hiddenColumns.includes(f.name)), [allFields, hiddenColumns]);

    // Typing stays quick: the search catches up when there is time
    const search = useDeferredValue(searchTerm.toLowerCase());
    const filteredData = useMemo(() => {
        const rows = applyFilters(blendedData, activeFilters);
        return search ? rows.filter(row => visibleFields.some(f => String(row[f.name] ?? '').toLowerCase().includes(search))) : rows;
    }, [blendedData, activeFilters, search, visibleFields]);

    const editFilter = (pill: Pill) => openFilterConfigModal(pill, updated => setActiveFilters(f => f.map(p => (p.id === updated.id ? updated : p))));

    const addFilter = () => openSelectFieldModal(pill => setActiveFilters(f => [...f, pill]));

    const schemaPanel = (
        <SchemaPanel
            fields={allFields} visibleColumns={visibleFields.map(f => f.name)}
            onToggleColumn={name => setHiddenColumns(c => (c.includes(name) ? c.filter(n => n !== name) : [...c, name]))}
        />
    );
    const filtersPanel = (
        <FiltersPanel
            filters={activeFilters} onEditFilter={editFilter}
            onRemoveFilter={id => setActiveFilters(f => f.filter(p => p.id !== id))}
            onAddFilter={addFilter}
        />
    );

    return (
        <div className="flex flex-col h-full bg-background text-foreground">
            <DataTools>
                <DatasetSelector />
                <SearchField className="min-w-32 max-w-md flex-1 max-sm:order-last max-sm:basis-full" placeholder="Search all rows" value={searchTerm} onChange={setSearchTerm} />
                {!isMobile && activeFilters.length === 0 && <Button data-help="add-filter" variant="outline" onClick={addFilter}><Filter size={16} /> Add filter</Button>}
                {isMobile && (
                    <>
                        <Button variant="outline" size="icon" onClick={() => setSchemaOpen(true)} aria-label="Fields"><List size={16} /></Button>
                        <Button variant="outline" size="icon" onClick={() => setFiltersOpen(true)} aria-label="Filters"><Filter size={16} /></Button>
                    </>
                )}
            </DataTools>
            <div className="flex-grow flex min-h-0">
                {!isMobile && schemaPanel}
                <div className="flex-grow min-w-0 flex flex-col bg-card">
                    <RowsTable fields={visibleFields} rows={filteredData} />
                </div>
                {!isMobile && activeFilters.length > 0 && filtersPanel}
                {isMobile && (
                    <>
                        <Sheet open={isSchemaOpen} onOpenChange={setSchemaOpen}><SheetContent side="left" label="Fields" className="w-[320px] p-0 flex flex-col">{schemaPanel}</SheetContent></Sheet>
                        <Sheet open={isFiltersOpen} onOpenChange={setFiltersOpen}><SheetContent side="right" label="Filters" className="w-[320px] p-0 flex flex-col">{filtersPanel}</SheetContent></Sheet>
                    </>
                )}
            </div>
        </div>
    );
};
