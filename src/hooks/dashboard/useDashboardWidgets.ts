import { useState, useEffect } from 'react';
import _ from 'lodash';
import { v4 as newId } from 'uuid';
import { WidgetState, WidgetLayout, DashboardPage } from '../../utils/types';
import { notificationService } from '../../services/notificationService';
import { bottomOf } from '../../services/workspaceService';
import { ModalManager } from '../useModalManager';

const BREAKPOINTS = ['lg', 'sm', 'xs', 'xxs'];

type Placement = Partial<Omit<WidgetLayout, 'i'>>;

const addToPage = (page: DashboardPage, widget: WidgetState, placement?: (breakpoint: string) => Placement | undefined): DashboardPage => ({
    ...page,
    widgets: [...page.widgets, { ...widget, pageId: page.id }],
    layouts: Object.fromEntries(BREAKPOINTS.map(breakpoint => {
        const items = page.layouts[breakpoint] || [];
        const item: WidgetLayout = { x: breakpoint === 'lg' && bottomOf(items.filter(i => i.x + i.w > 12)) < bottomOf(items.filter(i => i.x < 12)) ? 12 : 0, w: 12, h: 8, minW: 4, minH: 4, ...placement?.(breakpoint), y: bottomOf(items), i: widget.id };
        return [breakpoint, [...items, item]];
    })),
});

const removeFromPage = (page: DashboardPage, ids: string[]): DashboardPage => ({
    ...page,
    widgets: page.widgets.filter(w => !ids.includes(w.id)),
    layouts: _.mapValues(page.layouts, items => items.filter(item => !ids.includes(item.i))),
});

const duplicateOnPage = (page: DashboardPage, ids: string[]): DashboardPage =>
    page.widgets.filter(w => ids.includes(w.id)).reduce((result, original) => {
        const copy = { ..._.cloneDeep(original), id: newId(), title: `${original.title} (Copy)` };
        return addToPage(result, copy, breakpoint => page.layouts[breakpoint]?.find(item => item.i === original.id));
    }, page);

/** All changes here are local. The workspace autosave sends them to the server. */
export const useDashboardWidgets = (
    activePageId: string | null,
    updatePage: (id: string, updater: Partial<DashboardPage> | ((page: DashboardPage) => DashboardPage)) => void,
    modalManager: ModalManager,
    dashboardMode: string
) => {
    const [selectedWidgetIds, setSelectedWidgetIds] = useState<string[]>([]);

    useEffect(() => {
        setSelectedWidgetIds([]);
    }, [activePageId, dashboardMode]);

    /** Adds the widget, or updates it when the page already has it. Returns its id. */
    const saveWidget = (widget: WidgetState, placement?: Placement, pageId = activePageId): string | null => {
        if (!pageId) {
            notificationService.error('Open or create a page first.');
            return null;
        }
        const saved = widget.id === 'new' ? { ...widget, id: newId() } : widget;
        updatePage(pageId, page =>
            page.widgets.some(w => w.id === saved.id)
                ? { ...page, widgets: page.widgets.map(w => (w.id === saved.id ? { ...saved, pageId } : w)) }
                : addToPage(page, saved, () => placement));
        return saved.id;
    };

    const removeWidget = (id: string) => {
        if (!activePageId) return;
        updatePage(activePageId, page => removeFromPage(page, [id]));
        notificationService.success('Widget deleted. Undo brings it back.');
    };

    const duplicateWidget = (id: string) => {
        if (activePageId) updatePage(activePageId, page => duplicateOnPage(page, [id]));
    };

    const deleteSelectedWidgets = () => {
        const count = selectedWidgetIds.length;
        if (!activePageId || count === 0) return;
        const label = `${count} widget${count > 1 ? 's' : ''}`;
        modalManager.openConfirmationModal({
            title: `Delete ${label}?`,
            message: 'You can bring them back with undo until you leave this session.',
            onConfirm: () => {
                updatePage(activePageId, page => removeFromPage(page, selectedWidgetIds));
                setSelectedWidgetIds([]);
                notificationService.success(`${label} deleted.`);
            },
        });
    };

    const duplicateSelectedWidgets = () => {
        if (!activePageId || selectedWidgetIds.length === 0) return;
        updatePage(activePageId, page => duplicateOnPage(page, selectedWidgetIds));
        setSelectedWidgetIds([]);
    };

    return {
        selectedWidgetIds,
        saveWidget,
        removeWidget,
        duplicateWidget,
        toggleWidgetSelection: (id: string) => setSelectedWidgetIds(prev => (prev.includes(id) ? prev.filter(other => other !== id) : [...prev, id])),
        deselectAllWidgets: () => setSelectedWidgetIds([]),
        deleteSelectedWidgets,
        duplicateSelectedWidgets,
    };
};
