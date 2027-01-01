import * as _ from 'lodash-es';
import { bottomOf } from '../services/workspaceService';
import { DashboardPage, WidgetLayout } from './types';

const putBack = <T>(now: T[], before: T[], isMissing: (item: T) => boolean): T[] => {
    const result = [...now];
    before.forEach((item, index) => { if (isMissing(item)) result.splice(index, 0, item); });
    return result;
};

const shareColumn = (a: WidgetLayout, b: WidgetLayout) => a.x < b.x + b.w && b.x < a.x + a.w;

/** After a deletion the grid slides widgets up into the gap. They go back down, unless someone rearranged them. */
const undoSlide = (now: WidgetLayout[], before: WidgetLayout[]): WidgetLayout[] => {
    const earlier = new Map(before.map(item => [item.i, item]));
    const known = now.filter(item => earlier.has(item.i));
    const isRearranged = known.some(item => {
        const old = earlier.get(item.i)!;
        return !_.isEqual(_.pick(item, 'x', 'w', 'h'), _.pick(old, 'x', 'w', 'h'))
            || known.some(other => shareColumn(item, other) && Math.sign(item.y - other.y) !== Math.sign(old.y - earlier.get(other.i)!.y));
    });
    if (isRearranged) return now;
    const bottom = bottomOf(known);
    return now.map(item => ({
        ...item,
        // What was added below everything stays below everything
        y: earlier.get(item.i)?.y ?? (item.y < bottom ? item.y : item.y - bottom + bottomOf(before)),
    }));
};

/** Puts deleted widgets back as they were on the page before, and keeps every change made since. */
export const restoreWidgets = (page: DashboardPage, before: DashboardPage, ids: string[]): DashboardPage => {
    const missing = ids.filter(id => !page.widgets.some(widget => widget.id === id));
    if (missing.length === 0) return page;
    return {
        ...page,
        widgets: putBack(page.widgets, before.widgets, widget => missing.includes(widget.id)),
        layouts: _.mapValues(page.layouts, (items, breakpoint) => {
            const old = before.layouts[breakpoint] || [];
            return putBack(undoSlide(items, old), old, item => missing.includes(item.i));
        }),
    };
};
