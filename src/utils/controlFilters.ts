import * as _ from 'lodash-es';
import { ControlFilterState, WidgetState } from './types';

/** Leaves out the filters of controls that are not among these widgets. Returns the same object when all are there. */
export const dropOrphanedFilters = (filters: ControlFilterState, widgets: WidgetState[]): ControlFilterState => {
    const kept = _.pickBy(filters, (_filter, id) => widgets.some(widget => widget.id === id));
    return _.size(kept) === _.size(filters) ? filters : kept;
};
