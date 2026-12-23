import _ from 'lodash';
import { ControlFilterState, Workspace } from './types';

/** Leaves out the filters of controls that are no longer on any page. Returns the same object when all are there. */
export const dropOrphanedFilters = (filters: ControlFilterState, workspaces: Workspace[]): ControlFilterState => {
    const widgetIds = new Set(workspaces.flatMap(ws => ws.pages ?? []).flatMap(page => page.widgets).map(widget => widget.id));
    const kept = _.pickBy(filters, (_filter, id) => widgetIds.has(id));
    return _.size(kept) === _.size(filters) ? filters : kept;
};
