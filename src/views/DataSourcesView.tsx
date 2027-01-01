import { FC, useMemo, useState } from 'react';
import { Cloud, Database, FileSpreadsheet, Link as LinkIcon, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { DataTools } from '../components/common/DataHeader';
import { StorageMeter } from '../components/data/StorageMeter';
import { UpdateSourceButton } from '../components/data/UpdateSource';
import { Button } from '../components/ui/Button';
import { cn, inputClasses } from '../components/ui/utils';
import { useDashboard } from '../contexts/DashboardProvider';
import { DataSource } from '../utils/types';

const ICONS = { database: Database, file: FileSpreadsheet, cloud: Cloud, api: LinkIcon };

const REFRESH_TIMES = [[0, 'Only by hand'], [15, 'Every 15 minutes'], [60, 'Every hour'], [1440, 'Every day']] as const;

const formatSize = (bytes: number) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

const SourceRow: FC<{ source: DataSource }> = ({ source }) => {
    const { setView, removeDataSource, refreshApiDataSource, setRefreshMinutes, openConfirmationModal, describeLossWithout } = useDashboard();
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [loaded, setLoaded] = useState(0);
    const Icon = ICONS[source.type || 'file'];
    const columns = source.fields.dimensions.length + source.fields.measures.length;
    const facts = [
        `${(source.rowCount ?? source.data.length).toLocaleString()} rows`,
        `${columns} columns`,
        source.byteSize && `${formatSize(source.byteSize)} stored`,
        source.lastSync && `updated ${new Date(source.lastSync).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`,
    ].filter(Boolean);

    return (
        <li className="flex flex-wrap items-center gap-4 p-4">
            <Icon size={20} className="text-primary flex-shrink-0" />
            <div className="min-w-0 flex-1 basis-60 max-sm:basis-0">
                <h3 className="font-medium text-foreground truncate">{source.name}</h3>
                <p className="text-sm text-muted-foreground">{facts.join(', ')}</p>
                {source.type === 'api' && (
                    <label className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground" title="Works while the app is open, and when you open it.">
                        New rows
                        <select aria-label={`When to refresh ${source.name}`} value={source.connectionDetails?.refreshMinutes ?? 0} onChange={event => void setRefreshMinutes(source, Number(event.target.value))} className="rounded-md border border-input bg-background px-2 py-1 text-sm text-foreground">
                            {REFRESH_TIMES.map(([minutes, label]) => <option key={minutes} value={minutes}>{label}</option>)}
                        </select>
                        {Boolean(source.connectionDetails?.refreshMinutes) && 'while the app is open'}
                    </label>
                )}
                {source.status === 'error' && <p className="text-sm text-destructive">This one could not be loaded.</p>}
            </div>
            {/* On a phone the actions have the line below, and deleting stays beside the name */}
            <div className="flex flex-wrap items-center gap-2 max-sm:order-last max-sm:w-full">
                {source.type === 'api' && <Button variant="outline" size="sm" aria-label={`Refresh ${source.name}`} disabled={isRefreshing} onClick={() => { setIsRefreshing(true); setLoaded(0); void refreshApiDataSource(source, { onProgress: setLoaded }).finally(() => setIsRefreshing(false)); }}><RefreshCw size={14} className={cn(isRefreshing && 'animate-spin')} /> {isRefreshing ? (loaded ? `${loaded.toLocaleString()} rows...` : 'Refreshing...') : 'Refresh'}</Button>}
                <UpdateSourceButton source={source} />
                <Button data-help="summary" variant="outline" size="sm" aria-label={`Summary of ${source.name}`} onClick={() => setView('summary', { sourceId: source.id })}>Summary</Button>
                <Button variant="outline" size="sm" onClick={() => setView('studio', { sourceId: source.id })} aria-label={`Clean ${source.name}`}>Clean</Button>
            </div>
            <Button
                variant="ghost" size="icon" aria-label={`Delete ${source.name}`}
                onClick={() => openConfirmationModal({ title: `Delete ${source.name}?`, message: `${describeLossWithout({ sourceId: source.id })} It cannot be undone.`.trim(), onConfirm: () => void removeDataSource(source.id) })}
            >
                <Trash2 size={16} />
            </Button>
        </li>
    );
};

export const DataSourcesView: FC = () => {
    const { dataSources, openAddDataSourceModal, loadSampleData } = useDashboard();
    const [search, setSearch] = useState('');
    const sources = useMemo(() => [...dataSources.values()].filter(s => s.name.toLowerCase().includes(search.toLowerCase())), [dataSources, search]);

    return (
        <div className="h-full flex flex-col bg-background">
            <DataTools>
                <Button data-help="add-data" onClick={openAddDataSourceModal}><Plus size={16} /> Add data</Button>
            </DataTools>
            <div className="flex-grow p-4 sm:p-6 overflow-y-auto">
                <div className="max-w-4xl mx-auto space-y-6">
                    {dataSources.size > 5 && <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search" aria-label="Search sources" className={`${inputClasses} max-w-xs`} />}
                    {sources.length > 0 ? (
                        <ul className="bg-card border border-border rounded-xl divide-y divide-border">
                            {sources.map(source => <SourceRow key={source.id} source={source} />)}
                        </ul>
                    ) : (
                        <p className="text-muted-foreground">{search ? `Nothing matches "${search}".` : 'No data yet. Add a file, or try one of the samples below.'}</p>
                    )}
                    <StorageMeter version={dataSources} />
                    <section>
                        <h3 className="font-medium mb-3">Sample data</h3>
                        <div className="flex flex-wrap gap-2">
                            <Button variant="outline" onClick={() => loadSampleData('sales')}><FileSpreadsheet size={16} /> Store sales</Button>
                            <Button variant="outline" onClick={() => loadSampleData('iris')}><FileSpreadsheet size={16} /> Iris flowers</Button>
                        </div>
                    </section>
                </div>
            </div>
        </div>
    );
};
