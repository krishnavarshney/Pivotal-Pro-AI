import { FC, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthProvider';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useStableCallback } from '../../hooks/useStableCallback';
import { Button } from '../ui/Button';
import { Dialog, useDialogContentProps } from '../ui/Dialog';
import { useSidebar } from '../ui/sidebar';
import { HelpStep, helpSteps, placeCard } from './helpSteps';

/** The first match that is drawn. */
const findTarget = ({ target }: HelpStep) => [...document.querySelectorAll<HTMLElement>(target)].find(element => element.getClientRects().length > 0);

/** Goes past the parts of the screen one by one, in the words of somebody who sees them for the first time. */
const Tour: FC<{ onClose: () => void }> = ({ onClose }) => {
    const { currentView, activePage, dataSources } = useDashboard();
    const { user } = useAuth();
    const { isMobile } = useSidebar();
    const { ref: card, ...content } = useDialogContentProps();
    const next = useRef<HTMLButtonElement>(null);
    const find = () => helpSteps({
        view: currentView, page: activePage, sourceCount: dataSources.size, isGuest: user?.kind === 'guest', isTouch: window.matchMedia('(hover: none)').matches, isMobile,
    }).filter(findTarget);
    const [steps, setSteps] = useState(find);
    const [index, setIndex] = useState(0);
    const [place, setPlace] = useState<ReturnType<typeof placeCard>>();
    const step = steps[index];
    const isLast = index === steps.length - 1;

    // Turning a phone or resizing the window can take parts of the screen away and bring others
    const look = useStableCallback(() => {
        const found = find();
        setSteps(found);
        setIndex(current => Math.max(0, Math.min(current, found.length - 1)));
    });
    useEffect(() => {
        window.addEventListener('resize', look);
        return () => window.removeEventListener('resize', look);
    }, [look]);
    const isEmpty = steps.length === 0;
    useEffect(() => { if (isEmpty) onClose(); }, [isEmpty, onClose]);

    useLayoutEffect(() => {
        const target = step && findTarget(step);
        if (!target || !card.current) return;
        // Everything that gets scrolled goes back afterwards, so the screen is as it was
        const before: [Element, number, number][] = [];
        for (let box = target.parentElement; box; box = box.parentElement) before.push([box, box.scrollLeft, box.scrollTop]);
        target.scrollIntoView({ block: target.offsetHeight > window.innerHeight / 2 ? 'start' : 'nearest', inline: 'nearest' });
        setPlace(placeCard(target.getBoundingClientRect(), { width: card.current.offsetWidth, height: card.current.offsetHeight }, { width: window.innerWidth, height: window.innerHeight }));
        // Some buttons only show under the mouse
        const hidden = target.closest<HTMLElement>('.opacity-0');
        if (hidden) hidden.style.opacity = '1';
        return () => {
            if (hidden) hidden.style.opacity = '';
            before.forEach(([box, left, top]) => { box.scrollLeft = left; box.scrollTop = top; });
        };
    }, [step]);

    const go = useCallback((by: number) => {
        setIndex(current => Math.max(0, Math.min(current + by, steps.length - 1)));
        // "Back" goes away on the first step and must not take the focus with it
        next.current?.focus();
    }, [steps.length]);
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
            if (!by) return;
            event.preventDefault();
            go(by);
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [go]);

    return (
        <DialogPrimitive.Portal>
            {/* Its shadow darkens everything around it. Two lines, so that one of them shows on light and on dark. */}
            <DialogPrimitive.Overlay className="fixed inset-0 z-50 overflow-hidden">
                {place && <div aria-hidden data-help-mark className="absolute rounded-lg border-2 border-white shadow-[0_0_0_9999px_color-mix(in_srgb,var(--ink)_58%,transparent)] outline outline-2 outline-primary" style={place.mark} />}
            </DialogPrimitive.Overlay>
            <DialogPrimitive.Content
                {...content} ref={card} aria-describedby="help-text"
                className="fixed z-50 w-[calc(100%-2rem)] max-w-sm rounded-xl border border-border bg-popover p-4 text-popover-foreground shadow-xl outline-none"
                style={place?.card ?? { opacity: 0 }} // Not hidden, which could not take the focus
            >
                <div aria-live="polite" className="pr-8">
                    <DialogPrimitive.Title className="font-display text-base font-bold">{step?.title}</DialogPrimitive.Title>
                    <p id="help-text" className="mt-1 text-sm text-muted-foreground">{step?.text}</p>
                </div>
                <div className="mt-4 flex items-center gap-2">
                    <p className="mr-auto text-sm tabular-nums text-muted-foreground">{index + 1} of {steps.length}</p>
                    {index > 0 && <Button variant="outline" size="sm" onClick={() => go(-1)}><ArrowLeft aria-hidden /> Back</Button>}
                    <Button ref={next} size="sm" onClick={() => (isLast ? onClose() : go(1))}>{isLast ? 'Done' : <>Next <ArrowRight aria-hidden /></>}</Button>
                </div>
                <DialogPrimitive.Close aria-label="Close help" className="absolute right-3 top-3 no-hover:right-1.5 no-hover:top-1.5 no-hover:p-3 rounded-lg p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"><X size={16} /></DialogPrimitive.Close>
            </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
    );
};

export const HelpOverlay: FC = () => {
    const { isHelpModeActive, toggleHelpMode } = useDashboard();
    const close = useStableCallback(toggleHelpMode);
    return <Dialog open={isHelpModeActive} onOpenChange={close}>{isHelpModeActive && <Tour onClose={close} />}</Dialog>;
};
