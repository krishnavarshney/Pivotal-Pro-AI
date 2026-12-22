import { FC, KeyboardEvent, ReactNode, useRef, useState } from 'react';
import {
    Pencil, Search, Copy, MessageSquare, Sparkles, AlertCircle, Users, Aperture, Puzzle, BarChart3,
    BookOpen, Share2, Trash2, MoreVertical, ChevronLeft, ChevronRight
} from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { WidgetState } from '../../utils/types';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from '../ui/DropdownMenu';

export const WidgetMenu: FC<{ widget: WidgetState }> = ({ widget }) => {
    const {
        openWidgetEditorModal, openDataLineageModal, handleWidgetAddToStory, runWidgetAnalysis, runAdvancedAnalysis,
        removeWidget, duplicateWidget, openWhatIfConfigModal, setFocusedWidgetId, setChatContext, openChatModal, isAiReady
    } = useDashboard();
    const [analyze, setAnalyze] = useState(false);
    const trigger = useRef<HTMLButtonElement>(null);
    const chosen = useRef<(() => void) | null>(null);
    // The item to focus once the other level has rendered
    const focusNext = useRef<'analyze' | 'first' | null>(null);
    const focusAs = (key: 'analyze' | 'first') => (node: HTMLDivElement | null) => {
        if (node && focusNext.current === key) { focusNext.current = null; node.focus(); }
    };

    const showLevel = (next: boolean) => {
        focusNext.current = next ? 'first' : 'analyze';
        setAnalyze(next);
    };
    const changeLevel = (next: boolean) => (event: Event) => { event.preventDefault(); showLevel(next); };
    const arrow = (key: string, next: boolean) => (event: KeyboardEvent) => {
        if (event.key === key) { event.preventDefault(); showLevel(next); }
    };

    const item = (label: string, icon: ReactNode, action: () => void, ref?: (node: HTMLDivElement | null) => void) => (
        <DropdownMenuItem key={label} ref={ref} onSelect={() => { chosen.current = action; }} onKeyDown={analyze ? arrow('ArrowLeft', false) : undefined} className="gap-2 p-2 cursor-pointer">
            {icon} {label}
        </DropdownMenuItem>
    );

    return (
        <DropdownMenu modal={false} onOpenChange={open => { if (open) setAnalyze(false); }}>
            <DropdownMenuTrigger asChild>
                <button ref={trigger} onClick={e => e.stopPropagation()} className="p-1.5 rounded-md hover:bg-accent text-muted-foreground hover:text-foreground cursor-pointer" aria-label="Open widget menu"><MoreVertical /></button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
                align="end"
                className="w-48"
                // A click in the menu must not count as a click on the widget, which places a comment
                onClick={e => e.stopPropagation()}
                // Run the choice after focus is back on the button, so that a dialog returns it there when closed
                onCloseAutoFocus={event => {
                    const action = chosen.current;
                    if (!action) return;
                    chosen.current = null;
                    event.preventDefault();
                    trigger.current?.focus();
                    action();
                }}
            >
                {analyze ? <>
                    <DropdownMenuItem key="back" onSelect={changeLevel(false)} onKeyDown={arrow('ArrowLeft', false)} className="gap-2 p-2 cursor-pointer">
                        <ChevronLeft size={16} /> Back
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    {item('What-if', <Puzzle size={16} />, () => openWhatIfConfigModal(widget.id), focusAs('first'))}
                    {item('Data lineage', <Share2 size={16} />, () => openDataLineageModal(widget.id))}
                    {isAiReady && <>
                        {item('Discuss with AI', <MessageSquare size={16} />, () => { setChatContext({ widgetId: widget.id }); openChatModal(); })}
                        {item('Summary', <Sparkles size={16} />, () => runWidgetAnalysis(widget))}
                        {item('Unusual values', <AlertCircle size={16} />, () => runAdvancedAnalysis(widget.id, 'ANOMALY_DETECTION'))}
                        {item('What drives it', <Users size={16} />, () => runAdvancedAnalysis(widget.id, 'KEY_INFLUENCERS'))}
                        {item('Groups', <Aperture size={16} />, () => runAdvancedAnalysis(widget.id, 'CLUSTERING'))}
                    </>}
                </> : <>
                    {item('Edit', <Pencil size={16} />, () => openWidgetEditorModal(widget.id))}
                    {item('Focus', <Search size={16} />, () => setFocusedWidgetId(widget.id))}
                    {item('Duplicate', <Copy size={16} />, () => duplicateWidget(widget.id))}
                    <DropdownMenuItem key="analyze" ref={focusAs('analyze')} onSelect={changeLevel(true)} onKeyDown={arrow('ArrowRight', true)} aria-haspopup="menu" className="gap-2 p-2 cursor-pointer">
                        <BarChart3 size={16} /> Analyze <ChevronRight size={16} className="ml-auto" />
                    </DropdownMenuItem>
                    {item('Add to story', <BookOpen size={16} />, () => handleWidgetAddToStory(widget.id))}
                    <DropdownMenuSeparator />
                    {item('Delete', <Trash2 size={16} />, () => removeWidget(widget.id))}
                </>}
            </DropdownMenuContent>
        </DropdownMenu>
    );
};
