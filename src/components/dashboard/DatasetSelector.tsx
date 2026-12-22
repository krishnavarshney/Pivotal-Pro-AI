import { FC, useState } from 'react';
import { Check, ChevronDown, Database, Layers } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { Popover } from '../ui/Popover';

/** Chooses which data the field lists show. Joined sources appear as one entry. */
export const DatasetSelector: FC = () => {
    const { datasets, activeDataset, setActiveDataset } = useDashboard();
    const [open, setOpen] = useState(false);
    if (!activeDataset) return null;

    const iconOf = (dataset: typeof activeDataset) => {
        const Icon = dataset.sources.length > 1 ? Layers : Database;
        return <Icon size={16} className={dataset.sources.length > 1 ? 'text-primary flex-shrink-0' : 'text-muted-foreground flex-shrink-0'} />;
    };

    return (
        <Popover
            isOpen={open}
            onClose={() => setOpen(false)}
            trigger={
                <button
                    onClick={() => setOpen(!open)}
                    aria-label={`Dataset: ${activeDataset.name}`}
                    className="flex items-center gap-2 px-3 py-2 bg-card border border-border rounded-lg hover:border-primary/50 transition-colors group min-w-[180px] max-w-[280px]"
                >
                    {iconOf(activeDataset)}
                    <span className="text-sm font-medium text-foreground truncate flex-1 text-left">{activeDataset.name}</span>
                    <ChevronDown size={14} className="text-muted-foreground flex-shrink-0" />
                </button>
            }
            contentClassName="w-[300px] p-2"
            align="start"
        >
            <div className="space-y-1">
                {datasets.map(dataset => (
                    <button
                        key={dataset.id}
                        onClick={() => {
                            setActiveDataset(dataset.id);
                            setOpen(false);
                        }}
                        className="w-full flex items-center gap-3 px-3 py-2 rounded-md hover:bg-secondary transition-colors text-left"
                    >
                        {iconOf(dataset)}
                        <div className="flex-1 min-w-0">
                            <div className="text-sm font-medium text-foreground truncate" title={dataset.name}>{dataset.name}</div>
                            <div className="text-xs text-muted-foreground">
                                {dataset.sources.length > 1 ? `${dataset.sources.length} joined sources` : `${(dataset.sources[0].data?.length || 0).toLocaleString()} rows`}
                            </div>
                        </div>
                        {dataset.id === activeDataset.id && <Check size={16} className="text-primary flex-shrink-0" />}
                    </button>
                ))}
            </div>
        </Popover>
    );
};
