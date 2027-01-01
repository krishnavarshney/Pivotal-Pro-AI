import React, { useEffect, useCallback } from 'react';
import { Responsive, WidthProvider } from 'react-grid-layout';
import * as _ from 'lodash-es';
import { AnimatePresence } from 'motion/react';
import { useDashboard } from '../contexts/DashboardProvider';
import { WidgetLayout } from '../utils/types';
import { cn } from '../components/ui/utils';
import { GettingStartedView } from './GettingStartedView';
import { DashboardHeader } from '../components/dashboard/DashboardHeader';
import { GlobalFilterShelf } from '../components/dashboard/GlobalFilterShelf';
import { Widget } from '../components/dashboard/Widget';
import { FloatingActionButton } from '../components/dashboard/FloatingActionButton';
import { BulkActionsBar } from '../components/dashboard/BulkActionsBar';
import { Checkbox } from '../components/ui/Checkbox';
import { HelpOverlay } from '../components/help/HelpOverlay';
import { CommentOverlay } from '../components/comments/CommentOverlay';

const ResponsiveGridLayout = WidthProvider(Responsive);

/** The suggested page is drawn on the same grid. */
export const GRID = {
    breakpoints: { lg: 800, sm: 600, xs: 400, xxs: 0 },
    cols: { lg: 24, sm: 12, xs: 8, xxs: 4 },
    rowHeight: 30,
    className: 'layout',
    useCSSTransforms: true,
};

const positionsOf = (layouts: { [key: string]: WidgetLayout[] }) =>
    _.mapValues(layouts, items => _.sortBy(items.map(item => _.pick(item, 'i', 'x', 'y', 'w', 'h')), 'i'));

export const DashboardView: React.FC = () => {
    const {
        activePage,
        widgets,
        layouts,
        setLayouts,
        scrollToWidgetId,
        setScrollToWidgetId,
        dashboardMode,
        selectedWidgetIds,
        toggleWidgetSelection,
    } = useDashboard();

    useEffect(() => {
        if (scrollToWidgetId) {
            const element = document.getElementById(`widget-wrapper-${scrollToWidgetId}`);
            if (element) {
                element.scrollIntoView({ behavior: 'smooth', block: 'center' });
                element.classList.add('animate-highlight-pulse');
                setTimeout(() => {
                    element.classList.remove('animate-highlight-pulse');
                    setScrollToWidgetId(null);
                }, 2000);
            } else {
                 setScrollToWidgetId(null);
            }
        }
    }, [scrollToWidgetId, setScrollToWidgetId]);
    
    // The grid also reports layouts it worked out itself, for instance on load. Only an edit is worth saving.
    const onLayoutChange = useCallback((_layout: WidgetLayout[], next: { [key: string]: WidgetLayout[] }) => {
        if (dashboardMode === 'edit' && !_.isEqual(positionsOf(layouts), positionsOf(next))) setLayouts(next);
    }, [layouts, setLayouts, dashboardMode]);

    if (!activePage) {
        return <div className="h-full w-full flex items-center justify-center text-muted-foreground">No active page found. Please add a page.</div>
    }

    if (activePage.widgets.length === 0) {
        return <GettingStartedView />;
    }

    return (
        <div className="h-full w-full flex flex-col relative">
            <HelpOverlay />
            <CommentOverlay />

            <div className="flex-grow flex flex-col min-w-0 min-h-0">
                {/* Above the layer that takes the clicks for comments, so that the mode can still be changed */}
                <div id="dashboard-header" className={cn('flex-shrink-0', dashboardMode === 'comment' && 'relative z-[41]')}>
                    <DashboardHeader />
                    <GlobalFilterShelf />
                </div>
                <div id="dashboard-grid" className={cn(
                    "flex-grow overflow-auto relative px-1.5 sm:px-3.5 pb-4", // The grid adds 10px of its own, so widgets line up with the header
                    dashboardMode === 'comment' && 'cursor-crosshair',
                    dashboardMode === 'edit' && "bg-grid"
                )}>
                    <ResponsiveGridLayout
                        layouts={layouts}
                        onLayoutChange={onLayoutChange}
                        {...GRID}
                        draggableHandle=".drag-handle"
                        draggableCancel=".nodrag"
                        isBounded={true}
                        resizeHandles={['sw', 'nw', 'se', 'ne']}
                        isDraggable={dashboardMode === 'edit'}
                        isResizable={dashboardMode === 'edit'}
                    >
                        {widgets.map(widget => {
                             const isSelected = selectedWidgetIds.includes(widget.id);
                             return (
                                 <div key={widget.id} id={`widget-wrapper-${widget.id}`} className={cn(
                                     "flex flex-col h-full relative rounded-xl group/widgetwrapper",
                                     dashboardMode === 'edit' && 'transition-all duration-200',
                                     dashboardMode === 'edit' && isSelected && "ring-2 ring-primary ring-offset-2 ring-offset-background z-10",
                                     dashboardMode === 'edit' && selectedWidgetIds.length > 0 && !isSelected && "opacity-70 hover:opacity-100"
                                 )}>
                                     {dashboardMode === 'edit' && (
                                         <div className="absolute -top-2 -left-2 z-20">
                                             <Checkbox
                                                 checked={isSelected}
                                                 onCheckedChange={() => toggleWidgetSelection(widget.id)}
                                                 className="h-5 w-5 rounded-[5px] bg-background"
                                                 aria-label={`Select widget ${widget.title}`}
                                             />
                                         </div>
                                     )}
                                     <Widget widget={widget} />
                                 </div>
                             )
                        })}
                    </ResponsiveGridLayout>
                </div>
            </div>
            <FloatingActionButton />
            <AnimatePresence>
                {dashboardMode === 'edit' && selectedWidgetIds.length > 0 && <BulkActionsBar />}
            </AnimatePresence>
        </div>
    );
};