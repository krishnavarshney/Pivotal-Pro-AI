import { FC, KeyboardEvent, ReactNode, useRef, useState } from 'react';
import {
    Pencil, Search, Copy, MessageSquare, Sparkles, AlertCircle, Users, Aperture, Puzzle, BarChart3,
    BookOpen, Palette, PieChart, Share2, Trash2, TrendingUp, MoreVertical, ChevronLeft, ChevronRight
} from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { ChartType, WidgetState } from '../../utils/types';
import { canHaveColours, canHaveNotes } from '../../utils/markUp';
import { CHART_CHOICES } from '../../utils/chartShelves';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator } from '../ui/DropdownMenu';

type Level = 'main' | 'analyze' | 'chartType';

const CHART_TYPES = CHART_CHOICES.filter(type => type !== ChartType.KPI);

export const WidgetMenu: FC<{
    widget: WidgetState;
    onOpenChange: (open: boolean) => void;
    /** Given where the toolbar has no room for its own chart type button */
    onChartTypeChange?: (chartType: ChartType) => void;
}> = ({ widget, onOpenChange, onChartTypeChange }) => {
    const {
        openWidgetEditorModal, openDataLineageModal, handleWidgetAddToStory, runWidgetAnalysis, runAdvancedAnalysis,
        removeWidget, duplicateWidget, openWhatIfConfigModal, setExplainRequest, setMarkUpRequest, setFocusedWidgetId, setChatContext, openChatModal, isAiReady
    } = useDashboard();
    const [level, setLevel] = useState<Level>('main');
    const trigger = useRef<HTMLButtonElement>(null);
    const chosen = useRef<(() => void) | null>(null);
    // The item to focus once the other level has rendered
    const focusNext = useRef<Level | 'first' | null>(null);
    const focusAs = (key: Level | 'first') => (node: HTMLDivElement | null) => {
        if (node && focusNext.current === key) { focusNext.current = null; node.focus(); }
    };

    const showLevel = (next: Level) => {
        focusNext.current = next === 'main' ? level : 'first';
        setLevel(next);
    };
    const changeLevel = (next: Level) => (event: Event) => { event.preventDefault(); showLevel(next); };
    const arrow = (key: string, next: Level) => (event: KeyboardEvent) => {
        if (event.key === key) { event.preventDefault(); showLevel(next); }
    };

    const item = (label: string, icon: ReactNode, action: () => void, ref?: (node: HTMLDivElement | null) => void) => (
        <DropdownMenuItem key={label} ref={ref} onSelect={() => { chosen.current = action; }} onKeyDown={level === 'main' ? undefined : arrow('ArrowLeft', 'main')} className="gap-2 p-2 cursor-pointer">
            {icon} {label}
        </DropdownMenuItem>
    );

    const back = <>
        <DropdownMenuItem key="back" onSelect={changeLevel('main')} onKeyDown={arrow('ArrowLeft', 'main')} className="gap-2 p-2 cursor-pointer">
            <ChevronLeft size={16} /> Back
        </DropdownMenuItem>
        <DropdownMenuSeparator />
    </>;

    const opener = (next: Level, label: string, icon: ReactNode) => (
        <DropdownMenuItem key={next} ref={focusAs(next)} onSelect={changeLevel(next)} onKeyDown={arrow('ArrowRight', next)} aria-haspopup="menu" className="gap-2 p-2 cursor-pointer">
            {icon} {label} <ChevronRight size={16} className="ml-auto" />
        </DropdownMenuItem>
    );

    return (
        <DropdownMenu modal={false} onOpenChange={open => { if (open) setLevel('main'); onOpenChange(open); }}>
            <DropdownMenuTrigger asChild>
                <button ref={trigger} data-help="widget-menu" onClick={e => e.stopPropagation()} className="p-1.5 rounded-md hover:bg-accent text-muted-foreground hover:text-foreground cursor-pointer" aria-label="Open widget menu"><MoreVertical /></button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
                align="end"
                className="w-52 max-h-[var(--radix-dropdown-menu-content-available-height)] overflow-y-auto"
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
                {level === 'chartType' ? <>
                    {back}
                    <DropdownMenuRadioGroup value={widget.chartType}>
                        {CHART_TYPES.map(type => (
                            <DropdownMenuRadioItem key={type} value={type} ref={type === widget.chartType ? focusAs('first') : undefined} onSelect={() => { chosen.current = () => onChartTypeChange?.(type); }} onKeyDown={arrow('ArrowLeft', 'main')} className="py-2 cursor-pointer">
                                {type}
                            </DropdownMenuRadioItem>
                        ))}
                    </DropdownMenuRadioGroup>
                </> : level === 'analyze' ? <>
                    {back}
                    {item('Explain the change', <TrendingUp size={16} />, () => setExplainRequest({ widget }), focusAs('first'))}
                    {item('What-if', <Puzzle size={16} />, () => openWhatIfConfigModal(widget.id))}
                    {item('Where the data comes from', <Share2 size={16} />, () => openDataLineageModal(widget.id))}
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
                    {canHaveColours(widget) && item(canHaveNotes(widget) ? 'Notes and colors' : 'Colors', <Palette size={16} />, () => setMarkUpRequest({ widgetId: widget.id }))}
                    {onChartTypeChange && opener('chartType', 'Chart type', <PieChart size={16} />)}
                    {opener('analyze', 'Analyze', <BarChart3 size={16} />)}
                    {item('Add to story', <BookOpen size={16} />, () => handleWidgetAddToStory(widget.id))}
                    <DropdownMenuSeparator />
                    {item('Delete', <Trash2 size={16} />, () => removeWidget(widget.id))}
                </>}
            </DropdownMenuContent>
        </DropdownMenu>
    );
};
