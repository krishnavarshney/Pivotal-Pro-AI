import { FC, useMemo, useState } from 'react';
import { Cloud, Database, FileSpreadsheet, Link as LinkIcon, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { DataHeader } from '../components/common/DataHeader';
import { UpdateSourceButton } from '../components/data/UpdateSource';
import { Button } from '../components/ui/Button';
import { cn, inputClasses } from '../components/ui/utils';
import { useDashboard } from '../contexts/DashboardProvider';
import { DataSource } from '../utils/types';

const ICONS = { database: Database, file: FileSpreadsheet, cloud: Cloud, api: LinkIcon };

const formatSize = (bytes: number) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

const SourceRow: FC<{ source: DataSource }> = ({ source }) => {
    const { setView, removeDataSource, refreshApiDataSource, openConfirmationModal, describeLossWithout } = useDashboard();
    const [isRefreshing, setIsRefreshing] = useState(false);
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
            <div className="min-w-0 flex-1 basis-60">
                <h3 className="font-medium text-foreground truncate">{source.name}</h3>
                <p className="text-sm text-muted-foreground">{facts.join(', ')}</p>
                {source.status === 'error' && <p className="text-sm text-destructive">This one could not be loaded.</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
                {source.type === 'api' && <Button variant="outline" size="sm" aria-label={`Refresh ${source.name}`} disabled={isRefreshing} onClick={() => { setIsRefreshing(true); void refreshApiDataSource(source).finally(() => setIsRefreshing(false)); }}><RefreshCw size={14} className={cn(isRefreshing && 'animate-spin')} /> {isRefreshing ? 'Refreshing...' : 'Refresh'}</Button>}
                <UpdateSourceButton source={source} />
                <Button variant="outline" size="sm" aria-label={`Summary of ${source.name}`} onClick={() => setView('summary', { sourceId: source.id })}>Summary</Button>
                <Button variant="outline" size="sm" onClick={() => setView('studio', { sourceId: source.id })} aria-label={`Clean ${source.name}`}>Clean</Button>
                <Button
                    variant="ghost" size="icon" aria-label={`Delete ${source.name}`}
                    onClick={() => openConfirmationModal({ title: `Delete ${source.name}?`, message: `${describeLossWithout({ sourceId: source.id })} It cannot be undone.`.trim(), onConfirm: () => void removeDataSource(source.id) })}
                >
                    <Trash2 size={16} />
                </Button>
            </div>
        </li>
    );
};

export const DataSourcesView: FC = () => {
    const { dataSources, openAddDataSourceModal, loadSampleData } = useDashboard();
    const [search, setSearch] = useState('');
    const sources = useMemo(() => [...dataSources.values()].filter(s => s.name.toLowerCase().includes(search.toLowerCase())), [dataSources, search]);

    return (
        <div className="h-full flex flex-col bg-background">
            <DataHeader>
                <Button onClick={openAddDataSourceModal}><Plus size={16} /> Add data</Button>
            </DataHeader>
            <div className="flex-grow p-6 overflow-y-auto">
                <div className="max-w-4xl mx-auto space-y-6">
                    {dataSources.size > 5 && <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search" aria-label="Search sources" className={`${inputClasses} max-w-xs`} />}
                    {sources.length > 0 ? (
                        <ul className="bg-card border border-border rounded-xl divide-y divide-border">
                            {sources.map(source => <SourceRow key={source.id} source={source} />)}
                        </ul>
                    ) : (
                        <p className="text-muted-foreground">{search ? `Nothing matches "${search}".` : 'No data yet. Add a file, or try one of the samples below.'}</p>
                    )}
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
