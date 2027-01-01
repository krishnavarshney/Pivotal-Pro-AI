import { FC, useState } from 'react';
import { Check, ChevronDown, Database, Layers } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { Popover } from '../ui/Popover';
import { cn } from '../ui/utils';

interface Choice { id: string; name: string; detail: string; isJoined?: boolean }

/** The button that says which data a screen shows, and changes it. Looks and works the same on every screen. */
export const SourcePicker: FC<{ label: string; choices: Choice[]; value: string; onChange: (id: string) => void }> = ({ label, choices, value, onChange }) => {
    const [open, setOpen] = useState(false);
    const chosen = choices.find(({ id }) => id === value);
    if (!chosen) return null;
    const Icon = chosen.isJoined ? Layers : Database;

    return (
        <Popover
            isOpen={open}
            onClose={() => setOpen(false)}
            trigger={
                <button
                    onClick={() => setOpen(!open)}
                    aria-label={`${label}: ${chosen.name}`}
                    className="flex h-10 w-full max-w-[280px] max-sm:max-w-64 items-center gap-2 rounded-lg border border-border bg-card px-3 transition-colors hover:border-input hover:bg-accent"
                >
                    <Icon size={16} className={cn('flex-shrink-0', chosen.isJoined ? 'text-primary' : 'text-muted-foreground')} />
                    <span className="flex-1 truncate text-left text-sm font-medium text-foreground">{chosen.name}</span>
                    <ChevronDown size={14} className="flex-shrink-0 text-muted-foreground" />
                </button>
            }
            contentClassName="w-[300px] p-1.5"
            align="start"
        >
            <div className="max-h-80 space-y-0.5 overflow-y-auto">
                {choices.map(({ id, name, detail, isJoined }) => {
                    const ChoiceIcon = isJoined ? Layers : Database;
                    return (
                        <button
                            key={id}
                            aria-current={id === value || undefined}
                            onClick={() => { onChange(id); setOpen(false); }}
                            className={cn('flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-accent', id === value && 'bg-accent')}
                        >
                            <ChoiceIcon size={16} className={cn('flex-shrink-0', isJoined ? 'text-primary' : 'text-muted-foreground')} />
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium text-foreground" title={name}>{name}</span>
                                <span className="block text-xs text-muted-foreground">{detail}</span>
                            </span>
                            {id === value && <Check size={16} className="flex-shrink-0 text-primary" />}
                        </button>
                    );
                })}
            </div>
        </Popover>
    );
};

/** Chooses which data the field lists show. Joined sources appear as one entry. */
export const DatasetSelector: FC = () => {
    const { datasets, activeDataset, setActiveDataset } = useDashboard();
    if (!activeDataset) return null;
    return (
        <SourcePicker
            label="Dataset" value={activeDataset.id} onChange={setActiveDataset}
            choices={datasets.map(({ id, name, sources }) => ({
                id, name, isJoined: sources.length > 1,
                detail: sources.length > 1 ? `${sources.length} joined sources` : `${(sources[0].data?.length || 0).toLocaleString()} rows`,
            }))}
        />
    );
};
