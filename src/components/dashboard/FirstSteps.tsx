import { FC, useEffect, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthProvider';
import { useDashboard } from '../../contexts/DashboardProvider';
import { usePreference } from '../../hooks/usePreference';
import { useSidebar } from '../ui/sidebar';
import { cn } from '../ui/utils';
import { Card } from '../ui/Card';

/** After the idea of Arc's onboarding checklist. */
const Ring: FC<{ share: number }> = ({ share }) => (
    <svg viewBox="0 0 24 24" width={20} height={20} fill="none" strokeWidth={3} aria-hidden="true" className="flex-shrink-0 -rotate-90">
        <circle cx="12" cy="12" r="10" stroke="color-mix(in oklab, var(--foreground) 16%, transparent)" />
        <circle cx="12" cy="12" r="10" stroke="var(--primary-text)" strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - share} opacity={share ? 1 : 0} className="transition-[stroke-dashoffset] duration-500 ease-out" />
    </svg>
);

const Tick: FC<{ isDone: boolean }> = ({ isDone }) => (
    <svg viewBox="0 0 24 24" width={18} height={18} fill="none" strokeWidth={2} aria-hidden="true" className="mt-px flex-shrink-0">
        <circle cx="12" cy="12" r="10" className={cn('transition-colors', isDone ? 'fill-primary stroke-primary' : 'stroke-muted-foreground')} />
        <path d="M7.5 12.5l3 3 6-6.5" stroke="var(--primary-foreground)" strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={isDone ? 0 : 1} opacity={isDone ? 1 : 0} className="transition-[stroke-dashoffset] duration-300 ease-out" />
    </svg>
);

export const FirstSteps: FC = () => {
    const { user } = useAuth();
    const { dataSources, workspaces, stories, crossFilter, controlFilters, isWorkspacesLoading, activePage, openAddDataSourceModal, openPageFiltersModal, setActivePageId, setView } = useDashboard();
    const { isCollapsed, setMobileOpen } = useSidebar();
    // Remembered, because a step stays done when its filter is cleared or its page deleted
    const [{ done, isHidden }, setSaved] = usePreference<{ done: string[]; isHidden: boolean }>(`first-steps-${user?.id}`, { done: [], isHidden: false });

    const [choice, setIsOpen] = useState<boolean>();

    const pages = workspaces.flatMap(workspace => workspace.pages);
    const page = activePage?.widgets.length ? activePage : pages.find(({ widgets }) => widgets.length > 0);
    const lastSource = [...dataSources.keys()].at(-1);
    const steps = [
        { id: 'data', label: 'Add data', isTrue: dataSources.size > 0, isReady: true, go: openAddDataSourceModal },
        { id: 'page', label: 'Make a page', isTrue: page !== undefined, isReady: lastSource !== undefined, go: () => setView('summary', { sourceId: lastSource }) },
        {
            id: 'filter', label: 'Filter the page', isReady: page !== undefined, go: () => { setActivePageId(page!.id); setView('dashboard'); openPageFiltersModal(); },
            isTrue: crossFilter !== null || Object.values(controlFilters).some(control => control?.filter) || pages.some(({ globalFilters }) => globalFilters?.some(pill => pill.filter?.values.length)),
        },
        { id: 'story', label: 'Tell it as a story', isTrue: stories.length > 0, isReady: page !== undefined, go: () => setView('stories') },
    ];
    const reached = steps.filter(step => step.isTrue || done.includes(step.id)).map(step => step.id);
    const isNew = !isWorkspacesLoading && reached.some(id => !done.includes(id));
    useEffect(() => {
        if (isNew) setSaved(saved => ({ ...saved, done: reached }));
    });
    // Whoever had finished before this list existed, or on another device, never sees it
    const [hadAll] = useState(done.length === steps.length);

    if (isCollapsed || isHidden || hadAll || isWorkspacesLoading) return null;
    const isComplete = reached.length === steps.length;
    // Once there is a page the list has done its main job and makes room
    const isOpen = choice ?? page === undefined;
    const next = steps.find(step => !reached.includes(step.id));
    return (
        <Card role="region" aria-label="First steps" className="mb-3">
            <div className="flex items-center p-1">
                {/* Closed, the line is the next step itself and not a riddle about what opens */}
                <button type="button" onClick={() => { if (isOpen || !next) return setIsOpen(!isOpen); setMobileOpen(false); next.go(); }} className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm font-medium hover:bg-accent">
                    <Ring share={reached.length / steps.length} />
                    <span className="flex-1 truncate">{isComplete ? 'All steps done' : isOpen || !next ? 'First steps' : next.label}</span>
                    <span className={cn('text-xs tabular-nums text-muted-foreground', !isOpen && 'sr-only')}>{reached.length} of {steps.length}</span>
                </button>
                <button type="button" aria-expanded={isOpen} aria-label="Show all first steps" onClick={() => setIsOpen(!isOpen)} className="rounded-lg p-1.5 no-hover:-my-2 no-hover:px-1.5 no-hover:py-3 text-muted-foreground hover:bg-accent hover:text-foreground"><ChevronDown size={14} aria-hidden="true" className={cn('transition-transform', !isOpen && '-rotate-90')} /></button>
                <button type="button" aria-label="Hide first steps" onClick={() => setSaved(saved => ({ ...saved, isHidden: true }))} className="rounded-lg p-1.5 no-hover:-my-2 no-hover:px-1.5 no-hover:py-3 text-muted-foreground hover:bg-accent hover:text-foreground"><X size={14} /></button>
            </div>
            {isOpen && (
                <ol className="px-1 pb-1">
                    {steps.map(({ id, label, isReady, go }) => {
                        const isDone = reached.includes(id);
                        return (
                            <li key={id}>
                                <button type="button" disabled={!isReady} onClick={() => { setMobileOpen(false); go(); }} className={cn('flex w-full items-start gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm enabled:hover:bg-accent disabled:cursor-default', (isDone || !isReady) && 'text-muted-foreground')}>
                                    <Tick isDone={isDone} /> <span>{label}{isDone && <span className="sr-only">, done</span>}</span>
                                </button>
                            </li>
                        );
                    })}
                </ol>
            )}
        </Card>
    );
};
