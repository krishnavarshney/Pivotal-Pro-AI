import { FC, ReactNode, useEffect, useRef } from 'react';
import { Database } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { CurrentView } from '../../utils/types';
import { SidebarTrigger } from '../ui/sidebar';
import { cn } from '../ui/utils';

const TABS: { view: CurrentView; label: string }[] = [
    { view: 'datasources', label: 'Sources' },
    { view: 'studio', label: 'Clean' },
    { view: 'modeler', label: 'Join' },
    { view: 'explorer', label: 'Browse' },
];

/** The screens that belong to "Data" in the sidebar. The summary is about one source, so it is reached from Sources and has no tab. */
export const DATA_VIEWS: CurrentView[] = [...TABS.map(tab => tab.view), 'summary'];

// Every screen draws its own header, so the pressed tab is replaced and the new one must take over the focus
let isTabPressed = false;

export const DataHeader: FC<{ children?: ReactNode }> = ({ children }) => {
    const { currentView, setView, dataSources } = useDashboard();
    const currentTab = useRef<HTMLButtonElement>(null);
    const hasData = dataSources.size > 0;

    useEffect(() => {
        if (isTabPressed) currentTab.current?.focus();
        isTabPressed = false;
    }, []);

    return (
        <header className="flex-shrink-0 min-h-[65px] flex flex-wrap items-center gap-x-6 gap-y-2 bg-background px-4 sm:px-6 py-2 border-b border-border/50 z-10">
            <div className="flex items-center gap-3">
                <SidebarTrigger />
                <Database size={24} className="text-primary" />
                <h2 className="text-xl font-bold font-display text-foreground">Data</h2>
            </div>
            <nav aria-label="Data" className="flex gap-1">
                {TABS.map(({ view, label }) => {
                    // Without data every tab shows Sources
                    const isCurrent = view === (hasData ? currentView : 'datasources');
                    return (
                        <button
                            key={view}
                            ref={isCurrent ? currentTab : undefined}
                            onClick={() => {
                                if (isCurrent) return;
                                isTabPressed = true;
                                setView(view);
                            }}
                            disabled={!hasData && !isCurrent}
                            aria-current={isCurrent ? 'page' : undefined}
                            className={cn(
                                'px-3 py-2 text-sm font-medium border-b-2 disabled:opacity-50 disabled:cursor-not-allowed',
                                isCurrent ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground enabled:hover:text-foreground',
                            )}
                        >
                            {label}
                        </button>
                    );
                })}
            </nav>
            {children && <div className="flex flex-wrap items-center gap-2 max-lg:w-full lg:flex-1 lg:justify-end min-w-0">{children}</div>}
        </header>
    );
};
