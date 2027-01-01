import { useState, FC, KeyboardEvent, useRef } from 'react';
import * as _ from 'lodash-es';
import { useDashboard } from '../../contexts/DashboardProvider';
import { Button } from '../ui/Button';
import { Dialog, DialogContent, DialogOverlay } from '../ui/Dialog';
import { FieldsPanel } from './WidgetEditorPanel/FieldsPanel';
import { ConfigurationPanel } from './WidgetEditorPanel/ConfigurationPanel';
import { LivePreviewPanel } from './WidgetEditorPanel/LivePreviewPanel';
import { X } from 'lucide-react';
import { cn } from '../ui/utils';
import { WidgetState } from '../../utils/types';
import { hasFields } from '../../utils/chartShelves';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { AiPromptBar } from './WidgetEditorPanel/AiPromptBar';

// A section and a control have nothing to pick or preview, only settings
const isSettingsOnly = (widget: WidgetState | null) => widget?.displayMode === 'section' || widget?.displayMode === 'control';

const DesktopLayout: FC = () => {
    const { editingWidgetState } = useDashboard();
    if (isSettingsOnly(editingWidgetState)) {
        return (
            <div className="flex-grow flex min-h-0">
                <section className="w-full flex-shrink-0 flex flex-col">
                    <ConfigurationPanel />
                </section>
            </div>
        );
    }

    return (
        <div className="flex-grow flex min-h-0">
            <section className="w-[300px] flex-shrink-0 bg-secondary/50 border-r border-border flex flex-col">
                <FieldsPanel />
            </section>
            {/* Mounted from the start, because the title and the chart follow the fields from in there */}
            <section className={cn('w-[384px] flex-shrink-0 border-r border-border flex-col', editingWidgetState && hasFields(editingWidgetState) ? 'flex' : 'hidden')}>
                <ConfigurationPanel />
            </section>
            <section className="flex-grow min-w-0 bg-background">
                 <LivePreviewPanel />
            </section>
        </div>
    );
};

const STEPS = ['fields', 'chart', 'preview'] as const;
type Step = typeof STEPS[number];

const MobileLayout: FC<{ step: Step; setStep: (step: Step) => void; onSave: () => void }> = ({ step, setStep, onSave }) => {
    const { editingWidgetState, isAiReady } = useDashboard();
    const tabs = useRef<Partial<Record<Step, HTMLButtonElement | null>>>({});
    const hasSteps = !isSettingsOnly(editingWidgetState);
    const next = STEPS[STEPS.indexOf(step) + 1];

    const goTo = (target: Step) => {
        setStep(target);
        // "Next" is gone on the last step, so focus must not stay on it
        tabs.current[target]?.focus();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
        const index = STEPS.indexOf(step);
        const target = { ArrowLeft: index + 2, ArrowRight: index + 1, Home: 0, End: 2 }[event.key];
        if (target === undefined) return;
        event.preventDefault();
        goTo(STEPS[target % STEPS.length]);
    };

    const panel = (id: Step) => ({ role: 'tabpanel', id: `editor-panel-${id}`, 'aria-labelledby': `editor-tab-${id}`, hidden: step !== id, className: 'h-full' });

    return (
        <>
            {hasSteps ? (
                <>
                    <div role="tablist" aria-label="Steps" onKeyDown={handleKeyDown} className="flex flex-shrink-0 border-b border-border">
                        {STEPS.map(id => (
                            <button
                                key={id} ref={element => { tabs.current[id] = element; }} type="button" role="tab" id={`editor-tab-${id}`}
                                aria-selected={step === id} aria-controls={`editor-panel-${id}`} tabIndex={step === id ? 0 : -1} onClick={() => setStep(id)}
                                className={cn("flex-1 h-11 border-b-2 text-sm font-semibold", step === id ? "border-primary text-foreground" : "border-transparent text-muted-foreground")}
                            >
                                {_.capitalize(id)}
                            </button>
                        ))}
                    </div>
                    <div className="flex-grow min-h-0">
                        {/* Fields and Chart stay mounted: the title follows the fields from inside the Chart panel */}
                        <div {...panel('fields')}>
                            <div className="h-full flex flex-col">
                                {isAiReady && <div className="flex flex-shrink-0 p-4 pb-0 bg-secondary/50"><AiPromptBar /></div>}
                                <div className="flex-grow min-h-0"><FieldsPanel /></div>
                            </div>
                        </div>
                        <div {...panel('chart')}><ConfigurationPanel /></div>
                        {/* Mounted only when shown, because a chart cannot measure a hidden box */}
                        <div {...panel('preview')}>{step === 'preview' && <LivePreviewPanel />}</div>
                    </div>
                </>
            ) : (
                <div className="flex-grow min-h-0"><ConfigurationPanel /></div>
            )}
            <div className="flex flex-shrink-0 gap-2 p-3 border-t border-border">
                {hasSteps && next && <Button variant="outline" onClick={() => goTo(next)} className="flex-1 h-11">Next: {_.capitalize(next)}</Button>}
                <Button onClick={onSave} className="flex-1 h-11">Save widget</Button>
            </div>
        </>
    );
};


export const WidgetEditorModal: FC = () => {
    const { isWidgetEditorModalOpen, closeWidgetEditorModal, saveEditingWidget, editingWidgetState, widgets, openConfirmationModal, isAiReady } = useDashboard();
    const opened = useRef(editingWidgetState);
    const [step, setStep] = useState<Step>(() => editingWidgetState && editingWidgetState.id !== 'new' ? 'preview' : 'fields');
    const isMobile = useMediaQuery('(max-width: 1023px)');

    if (!editingWidgetState) return null;

    const close = () => {
        const isSaved = widgets.some(w => w.id === editingWidgetState.id);
        const hasFields = Object.values(editingWidgetState.shelves || {}).some(shelf => Array.isArray(shelf) && shelf.length > 0);
        if (_.isEqual(editingWidgetState, opened.current) && (isSaved || !hasFields)) return closeWidgetEditorModal();
        openConfirmationModal({
            title: isSaved ? 'Discard your changes?' : 'Discard this widget?',
            message: isSaved ? 'The widget goes back to how it was before you opened it.' : 'It has not been saved yet.',
            confirmLabel: 'Discard', cancelLabel: 'Keep editing', onConfirm: closeWidgetEditorModal,
        });
    };

    const isSectionEditor = editingWidgetState.displayMode === 'section';
    
    const title = editingWidgetState.id === 'new' 
        ? (isSectionEditor ? 'New section' : 'New widget')
        : (isSectionEditor ? 'Edit section' : 'Edit widget');
    
    const containerClassName = isMobile
        ? "left-0 top-0 translate-x-0 translate-y-0 w-full max-w-none h-[100dvh]"
        : isSettingsOnly(editingWidgetState) ? "w-full max-w-xl" : "w-[95vw] max-w-[1600px]";

    const contentClassName = cn("flex flex-col p-0 gap-0", isMobile ? "h-[100dvh] rounded-none" : isSettingsOnly(editingWidgetState) ? "h-auto max-h-[80vh]" : "h-[90vh]");
    const showAiBar = !isSettingsOnly(editingWidgetState) && isAiReady;

    return (
        <Dialog open={isWidgetEditorModalOpen} onOpenChange={close}>
            <DialogOverlay />
            <DialogContent containerClassName={containerClassName} className={contentClassName} hideCloseButton label={title}>
                {isMobile ? (
                    <>
                        <header className="flex-shrink-0 flex items-center justify-between gap-2 py-1 pl-4 pr-1 border-b border-border bg-background">
                            <h2 className="truncate text-lg font-semibold text-foreground font-display">{title}</h2>
                            <Button variant="ghost" size="icon" className="h-11 w-11 flex-shrink-0" onClick={close} aria-label="Close"><X size={20} /></Button>
                        </header>
                        <MobileLayout step={step} setStep={setStep} onSave={saveEditingWidget} />
                    </>
                ) : (
                    <>
                        <header className={cn("flex-shrink-0 items-center p-4 h-[65px] border-b border-border bg-background rounded-t-xl", showAiBar ? "grid grid-cols-3" : "flex justify-between gap-4")}>
                            <h2 className="justify-self-start text-lg font-semibold text-foreground font-display">{title}</h2>
                            {showAiBar && <div className="justify-self-center w-full"><AiPromptBar /></div>}
                            <div className="justify-self-end flex items-center gap-2">
                                <Button variant="outline" onClick={close}>Cancel</Button>
                                <Button onClick={saveEditingWidget}>Save widget</Button>
                            </div>
                        </header>
                        <DesktopLayout />
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
};
