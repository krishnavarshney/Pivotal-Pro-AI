import { FC, ReactNode, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { Combine, FileSpreadsheet, Sparkles, Table2 } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { CurrentView } from '../../utils/types';
import { SidebarTrigger } from '../ui/sidebar';
import { cn } from '../ui/utils';

const TABS: { view: CurrentView; label: string; Icon: typeof Table2 }[] = [
    { view: 'datasources', label: 'Sources', Icon: FileSpreadsheet },
    { view: 'studio', label: 'Clean', Icon: Sparkles },
    { view: 'modeler', label: 'Join', Icon: Combine },
    { view: 'explorer', label: 'Browse', Icon: Table2 },
];

/** The screens that belong to "Data" in the sidebar. The summary is about one source, so it is reached from Sources and has no tab. */
export const DATA_VIEWS: CurrentView[] = [...TABS.map(tab => tab.view), 'summary'];

const TOOLS = 'data-tools';

/** What one Data screen adds to the bar. It always lands in the same place, whatever the screen. */
export const DataTools: FC<{ children: ReactNode }> = ({ children }) => {
    const [place, setPlace] = useState<HTMLElement | null>(null);
    useEffect(() => setPlace(document.getElementById(TOOLS)), []);
    return place && createPortal(children, place);
};

/** One bar for all Data screens. It stays while the screen below changes, so the tabs keep the focus and the line can slide. */
export const DataHeader: FC = () => {
    const { currentView, setView, dataSources, relationships } = useDashboard();
    const hasData = dataSources.size > 0;
    const steps = [...dataSources.values()].reduce((sum, source) => sum + (source.transformations?.length ?? 0), 0);
    const counts: Partial<Record<CurrentView, [number, string]>> = {
        datasources: [dataSources.size, 'sources'], studio: [steps, 'steps'], modeler: [relationships.length, 'joins'],
    };

    return (
        <header className="z-10 flex flex-shrink-0 flex-wrap items-stretch gap-x-6 border-b border-border bg-background px-4 sm:px-6 lg:h-16 lg:flex-nowrap">
            <div className="flex items-center gap-2 max-lg:h-14 max-lg:w-full">
                <SidebarTrigger />
                <h1 className="font-display text-xl font-bold text-foreground">Data</h1>
            </div>
            <nav aria-label="Data" className="-mb-px flex max-lg:-mx-4 max-lg:w-[calc(100%+2rem)] max-lg:border-b max-lg:border-border max-lg:px-1 sm:max-lg:-mx-6 sm:max-lg:w-[calc(100%+3rem)]">
                {TABS.map(({ view, label, Icon }) => {
                    // Without data every tab shows Sources, and a summary belongs to its source
                    const isCurrent = view === (hasData && currentView !== 'summary' ? currentView : 'datasources');
                    const [count, unit] = counts[view] ?? [0, ''];
                    return (
                        <button
                            key={view}
                            data-help={label}
                            onClick={() => setView(view)}
                            disabled={!hasData && !isCurrent}
                            aria-current={isCurrent ? 'page' : undefined}
                            aria-label={label}
                            title={count > 0 ? `${count} ${count === 1 ? unit.slice(0, -1) : unit}` : undefined}
                            className={cn(
                                'group relative flex items-center justify-center gap-2 px-3.5 text-sm font-medium transition-colors focus-visible:outline-offset-[-4px] disabled:cursor-not-allowed disabled:opacity-45 max-lg:h-12 max-lg:flex-1 max-lg:px-1',
                                isCurrent ? 'text-foreground' : 'text-muted-foreground enabled:hover:text-foreground',
                            )}
                        >
                            <Icon size={16} aria-hidden className={cn('max-sm:hidden', isCurrent && 'text-primary')} />
                            {label}
                            {count > 0 && <span aria-hidden className={cn('min-w-5 rounded-full px-1.5 text-center text-xs leading-5 tabular-nums max-sm:hidden', isCurrent ? 'bg-primary/10 text-primary' : 'bg-secondary')}>{count}</span>}
                            {isCurrent && <motion.span layoutId="data-tab" aria-hidden transition={{ type: 'spring', visualDuration: 0.25, bounce: 0 }} className="absolute inset-x-2 bottom-0 h-[3px] rounded-t-full bg-primary-mark" />}
                        </button>
                    );
                })}
            </nav>
            <div id={TOOLS} className="flex min-w-0 items-center gap-2 empty:hidden max-sm:flex-wrap max-lg:w-full max-lg:py-2 lg:flex-1 lg:justify-end" />
        </header>
    );
};
