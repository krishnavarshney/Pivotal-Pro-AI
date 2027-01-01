import { FC } from 'react';
import { ChevronDown, Database, Layers } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuText, DropdownMenuTrigger } from '../ui/DropdownMenu';
import { cn } from '../ui/utils';

interface Choice { id: string; name: string; detail: string; isJoined?: boolean }

/** The button that says which data a screen shows, and changes it. Looks and works the same on every screen. */
export const SourcePicker: FC<{ label: string; choices: Choice[]; value: string; onChange: (id: string) => void }> = ({ label, choices, value, onChange }) => {
    const chosen = choices.find(({ id }) => id === value);
    if (!chosen) return null;
    const Icon = chosen.isJoined ? Layers : Database;

    return (
        <DropdownMenu modal={false}>
            <DropdownMenuTrigger
                aria-label={`${label}: ${chosen.name}`}
                className="flex h-10 w-full max-w-[280px] max-sm:max-w-64 items-center gap-2 rounded-lg border border-border bg-card px-3 transition-colors hover:border-input hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
                <Icon size={16} className={cn('flex-shrink-0', chosen.isJoined ? 'text-primary' : 'text-muted-foreground')} />
                <span className="flex-1 truncate text-left text-sm font-medium text-foreground">{chosen.name}</span>
                <ChevronDown size={14} className="flex-shrink-0 text-muted-foreground" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-80 w-[300px] overflow-y-auto">
                <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
                    {choices.map(({ id, name, detail }) => <DropdownMenuRadioItem key={id} value={id}><DropdownMenuText title={name}>{detail}</DropdownMenuText></DropdownMenuRadioItem>)}
                </DropdownMenuRadioGroup>
            </DropdownMenuContent>
        </DropdownMenu>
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
