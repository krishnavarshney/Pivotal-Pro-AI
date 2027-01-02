import React, { FC, useState, useRef, MouseEvent, KeyboardEvent } from 'react';
import { 
    Pencil, GripVertical, BarChart, Table, ChevronDown 
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../../contexts/AuthProvider';
import { useFocusBack } from '../../hooks/useLayer';
import { useDashboard } from '../../contexts/DashboardProvider';
import { WidgetState, ChartType, DashboardComment } from '../../utils/types';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { cn } from '../ui/utils';
import { SegmentedControl } from '../ui/SegmentedControl';
import { ChartIcon } from '../ui/chartIcons';
import { Popover } from '../ui/Popover';
import { DataProcessor } from '../common/DataProcessor';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { switchChartType } from '../../utils/chartShelves';
import { generateTitle } from '../../utils/dataProcessing/widgetProcessor';
import { CompactChartTypeSelector } from './CompactChartTypeSelector';
import { SectionHeaderWidget } from './SectionHeaderWidget';
import { FilterControlWidget } from './FilterControlWidget';
import { WidgetMenu } from './WidgetMenu';

const MotionDiv = motion.div;

export const Widget: FC<{ widget: WidgetState }> = React.memo(({ widget }) => {
    const { 
        saveWidget, dashboardMode, addComment, openComment, activePage
    } = useDashboard();

    const isVisitor = useAuth().user?.kind === 'visitor';
    const [isChartTypePopoverOpen, setChartTypePopoverOpen] = useState(false);
    const [isMenuOpen, setMenuOpen] = useState(false);
    // Without hover the toolbar would always lie over the title, so there the menu holds all of it
    const isTouch = useMediaQuery('(hover: none)');
    const hasChartType = widget.displayMode !== 'control' && widget.chartType !== ChartType.KPI;
    const [isEditingTitle, setIsEditingTitle] = useState(false);
    const [tempTitle, setTempTitle] = useState(widget.title);
    const widgetRef = useRef<HTMLDivElement>(null);
    const renameRef = useRef<HTMLButtonElement>(null);
    useFocusBack(isEditingTitle, renameRef);
    
    const commentsForWidget = activePage?.comments?.filter((c: DashboardComment) => c.widgetId === widget.id) || [];

    const handleTitleSave = () => {
        if (tempTitle.trim() && tempTitle !== widget.title) {
            saveWidget({ ...widget, title: tempTitle.trim() });
        }
        setIsEditingTitle(false);
    };

    const handleTitleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') handleTitleSave();
        if (e.key === 'Escape') {
            setTempTitle(widget.title);
            setIsEditingTitle(false);
        }
    };
    
    const handleWidgetClick = (e: MouseEvent<HTMLDivElement>) => {
        if (dashboardMode !== 'comment' || !widgetRef.current) return;
        
        const rect = widgetRef.current.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * 100;
        const y = ((e.clientY - rect.top) / rect.height) * 100;
        
        addComment(widget.id, { x, y });
    };

    const changeChartType = (chartType: ChartType) => {
        const next = switchChartType(widget, chartType);
        // A title the user wrote stays
        saveWidget(widget.title === generateTitle(widget) ? { ...next, title: generateTitle(next) } : next);
    };

    const handleViewToggle = (mode: 'chart' | 'table') => {
        if (mode === 'table') changeChartType(ChartType.TABLE);
        else if (widget.chartType === ChartType.TABLE) changeChartType(ChartType.BAR);
    };

    if (widget.displayMode === 'section') {
        return <SectionHeaderWidget widget={widget} />;
    }

    return (
        <MotionDiv ref={widgetRef} role="group" aria-label={widget.title} layoutId={`widget-container-${widget.id}`} onClick={handleWidgetClick} className="bg-card border border-border rounded-xl flex flex-col h-full w-full group/widget overflow-hidden relative">
             <header className={cn("drag-handle flex items-center p-3 h-[52px] flex-shrink-0 gap-1", isTouch && !isVisitor && 'pr-12', dashboardMode === 'edit' && 'cursor-move')}>
                {dashboardMode === 'edit' && <GripVertical size={16} className="flex-shrink-0 text-muted-foreground" aria-label="Drag to move" />}
                
                <div className="flex-grow flex items-center gap-1 group/title truncate nodrag" onClick={(e) => { e.stopPropagation(); if (!isEditingTitle && !isVisitor) setIsEditingTitle(true); }}>
                    {isEditingTitle ? (
                        <input
                            type="text"
                            aria-label="Title"
                            value={tempTitle}
                            onChange={e => setTempTitle(e.target.value)}
                            onBlur={handleTitleSave}
                            onKeyDown={handleTitleKeyDown}
                            className="font-semibold text-foreground text-sm truncate bg-transparent border-b border-primary focus:outline-none cursor-text"
                            autoFocus
                            size={Math.max(20, tempTitle.length)}
                        />
                    ) : (
                        <div className={cn('flex items-center gap-2 w-full truncate', !isVisitor && 'cursor-text')} title={isVisitor ? undefined : 'Click to edit title'}>
                            <h2 className="font-semibold text-foreground text-sm truncate">
                                {widget.title}
                            </h2>
                            {!isVisitor && <button ref={renameRef} type="button" aria-label={`Rename ${widget.title}`} className={cn('flex-shrink-0 rounded p-0.5 text-muted-foreground', isTouch ? 'sr-only' : 'opacity-0 focus-visible:opacity-100 group-hover/title:opacity-100')}><Pencil size={14} /></button>}
                        </div>
                    )}
                </div>
                
                {!isVisitor && <div className={cn("absolute right-2 top-2 flex items-center gap-1 rounded-lg bg-card nodrag transition-opacity", !isTouch && !isMenuOpen && !isChartTypePopoverOpen && 'opacity-0 focus-within:opacity-100 group-hover/widget:opacity-100')}>
                     {hasChartType && !isTouch && <SegmentedControl
                        className="p-0.5" label="Show as" value={widget.displayMode === 'table' ? 'table' : 'chart'} onChange={handleViewToggle}
                        options={[{ value: 'chart', label: 'Chart view', isIconOnly: true, icon: <BarChart size={16} /> }, { value: 'table', label: 'Table view', isIconOnly: true, icon: <Table size={16} /> }]}
                    />}
                    <AnimatePresence>
                        {hasChartType && !isTouch && widget.displayMode === 'chart' && (
                            <MotionDiv initial={{opacity:0, width:0}} animate={{opacity:1, width:'auto'}} exit={{opacity:0, width:0}}>
                                <Popover
                                    isOpen={isChartTypePopoverOpen}
                                    onClose={() => setChartTypePopoverOpen(false)}
                                    trigger={
                                        <button data-help="chart-type" onClick={(e) => { e.stopPropagation(); setChartTypePopoverOpen(true); }} className="p-1.5 rounded-md hover:bg-accent text-muted-foreground hover:text-foreground cursor-pointer flex items-center gap-1" aria-label="Change chart type">
                                            <ChartIcon type={widget.chartType} />
                                            <ChevronDown size={12} />
                                        </button>
                                    }
                                    contentClassName="w-72 p-2"
                                    align="right"
                                >
                                     <CompactChartTypeSelector 
                                         currentType={widget.chartType}
                                         onChange={changeChartType}
                                         onClose={() => setChartTypePopoverOpen(false)}
                                     />
                                </Popover>
                            </MotionDiv>
                        )}
                    </AnimatePresence>
                    <WidgetMenu widget={widget} onOpenChange={setMenuOpen} onChartTypeChange={isTouch && hasChartType ? changeChartType : undefined} />
                </div>}
            </header>
            <div className="flex-grow min-h-0 w-full">
                <ErrorBoundary>{widget.displayMode === 'control' ? <FilterControlWidget widget={widget} /> : <DataProcessor widget={widget} />}</ErrorBoundary>
            </div>
             <AnimatePresence>
            {commentsForWidget.map((comment: DashboardComment) => {
                const author = comment.messages[0]?.author || '??';
                const initials = author.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);

                return (
                    <motion.button
                        key={comment.id}
                        initial={{ scale: 0, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0, opacity: 0 }}
                        onClick={(e: MouseEvent) => {
                            e.stopPropagation();
                            openComment(comment.id);
                        }}
                        className="absolute z-10 w-8 h-8 rounded-full bg-primary shadow-lg flex items-center justify-center text-primary-foreground font-bold text-xs"
                        style={{
                            left: `${comment.position.x}%`,
                            top: `${comment.position.y}%`,
                            transform: 'translate(-50%, -50%)'
                        }}
                        aria-label={`View comment thread from ${author}`}
                    >
                        {initials}
                    </motion.button>
                )
            })}
            </AnimatePresence>
        </MotionDiv>
    );
});
