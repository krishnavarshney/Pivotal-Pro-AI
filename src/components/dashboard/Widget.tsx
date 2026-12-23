import React, { FC, useState, useRef, MouseEvent, KeyboardEvent } from 'react';
import { 
    Pencil, Share2, GripVertical, BarChart, Table, ChevronDown 
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useDashboard } from '../../contexts/DashboardProvider';
import { WidgetState, ChartType, DashboardComment } from '../../utils/types';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { cn } from '../ui/utils';
import { Tooltip } from '../ui/Tooltip';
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

import { 
    LineChart, AreaChart, PieChart, AppWindow, Dot, Grid, 
    BarChartHorizontal, Construction, Box, Filter, Radar, GaugeCircle 
} from 'lucide-react';

const localChartIcons: Record<string, React.ReactElement> = {
    [ChartType.BAR]: <BarChart size={20} />,
    [ChartType.LINE]: <LineChart size={20} />,
    [ChartType.AREA]: <AreaChart size={20} />,
    [ChartType.PIE]: <PieChart size={20} />,
    [ChartType.SCATTER]: <AppWindow size={20} />,
    [ChartType.BUBBLE]: <Dot size={20} />,
    [ChartType.TABLE]: <Table size={20} />,
    [ChartType.TREEMAP]: <Grid size={20} />,
    [ChartType.DUAL_AXIS]: <BarChartHorizontal size={20} />,
    [ChartType.HEATMAP]: <Construction size={20} />,
    [ChartType.BOXPLOT]: <Box size={20} />,
    [ChartType.FUNNEL]: <Filter size={20} />,
    [ChartType.SANKEY]: <Share2 size={20} />,
    [ChartType.RADAR]: <Radar size={20} />,
    [ChartType.GAUGE]: <GaugeCircle size={20} />,
};

export const Widget: FC<{ widget: WidgetState }> = React.memo(({ widget }) => {
    const { 
        saveWidget, dashboardMode, addComment, setActiveCommentThread, activePage
    } = useDashboard();

    const [isChartTypePopoverOpen, setChartTypePopoverOpen] = useState(false);
    const [isMenuOpen, setMenuOpen] = useState(false);
    // Without hover the toolbar would always lie over the title, so there the menu holds all of it
    const isTouch = useMediaQuery('(hover: none)');
    const hasChartType = widget.displayMode !== 'control' && widget.chartType !== ChartType.KPI;
    const [isEditingTitle, setIsEditingTitle] = useState(false);
    const [tempTitle, setTempTitle] = useState(widget.title);
    const widgetRef = useRef<HTMLDivElement>(null);
    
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
        <MotionDiv ref={widgetRef} layoutId={`widget-container-${widget.id}`} onClick={handleWidgetClick} className="bg-card border border-border rounded-xl flex flex-col h-full w-full group/widget overflow-hidden relative">
             <header className={cn("drag-handle flex items-center p-3 h-[52px] flex-shrink-0 gap-1", isTouch && 'pr-12', dashboardMode === 'edit' && 'cursor-move')}>
                {dashboardMode === 'edit' && <GripVertical size={16} className="flex-shrink-0 text-muted-foreground" aria-label="Drag to move" />}
                
                <div className="flex-grow flex items-center gap-1 group/title truncate nodrag" onClick={(e) => { e.stopPropagation(); if (!isEditingTitle) setIsEditingTitle(true); }}>
                    {isEditingTitle ? (
                        <input
                            type="text"
                            value={tempTitle}
                            onChange={e => setTempTitle(e.target.value)}
                            onBlur={handleTitleSave}
                            onKeyDown={handleTitleKeyDown}
                            className="font-semibold text-foreground text-sm truncate bg-transparent border-b border-primary focus:outline-none cursor-text"
                            autoFocus
                            size={Math.max(20, tempTitle.length)}
                        />
                    ) : (
                        <div className="flex items-center gap-2 cursor-text w-full truncate" title="Click to edit title">
                            <h3 className="font-semibold text-foreground text-sm truncate">
                                {widget.title}
                            </h3>
                            {!isTouch && <Pencil size={14} className="opacity-0 group-hover/title:opacity-100 text-muted-foreground flex-shrink-0" />}
                        </div>
                    )}
                </div>
                
                <div className={cn("absolute right-2 top-2 flex items-center gap-1 rounded-lg bg-card nodrag transition-opacity", !isTouch && !isMenuOpen && !isChartTypePopoverOpen && 'opacity-0 focus-within:opacity-100 group-hover/widget:opacity-100')}>
                     {hasChartType && !isTouch && <div className="p-0.5 bg-secondary rounded-lg flex items-center">
                        <Tooltip content="Chart view">
                            <button onClick={(e) => { e.stopPropagation(); handleViewToggle('chart'); }} className={cn("p-1.5 rounded-md cursor-pointer", widget.displayMode === 'chart' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-background/50')} aria-pressed={widget.displayMode === 'chart'} aria-label="Switch to chart view">
                                <BarChart size={16} />
                            </button>
                        </Tooltip>
                         <Tooltip content="Table view">
                            <button onClick={(e) => { e.stopPropagation(); handleViewToggle('table'); }} className={cn("p-1.5 rounded-md cursor-pointer", widget.displayMode === 'table' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-background/50')} aria-pressed={widget.displayMode === 'table'} aria-label="Switch to table view">
                                <Table size={16} />
                            </button>
                        </Tooltip>
                    </div>}
                    <AnimatePresence>
                        {hasChartType && !isTouch && widget.displayMode === 'chart' && (
                            <MotionDiv initial={{opacity:0, width:0}} animate={{opacity:1, width:'auto'}} exit={{opacity:0, width:0}}>
                                <Popover
                                    isOpen={isChartTypePopoverOpen}
                                    onClose={() => setChartTypePopoverOpen(false)}
                                    trigger={
                                        <button onClick={(e) => { e.stopPropagation(); setChartTypePopoverOpen(true); }} className="p-1.5 rounded-md hover:bg-accent text-muted-foreground hover:text-foreground cursor-pointer flex items-center gap-1" aria-label="Change chart type">
                                            {localChartIcons[widget.chartType]}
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
                </div>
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
                            setActiveCommentThread(comment);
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
