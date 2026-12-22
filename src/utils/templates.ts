import _ from 'lodash';
import { DashboardPage, Field, FieldType, Pill, Template, WidgetState } from './types';

const PLACEHOLDER = /^\{\{(.+)\}\}$/;

const mapPills = (widget: WidgetState, change: (pill: Pill) => Pill | null): WidgetState => ({
    ...widget,
    shelves: _.mapValues(widget.shelves, pills => (pills || []).map(change).filter(pill => pill !== null)) as WidgetState['shelves'],
});

/** Puts the user's own fields where the template has placeholders such as `{{sales}}`. A widget that needs a field they do not have is left out. */
export const fillTemplate = (page: Partial<DashboardPage>, mappings: Map<string, string>, fields: Field[]): Partial<DashboardPage> => ({
    ...page,
    widgets: (page.widgets || []).flatMap(widget => {
        let isComplete = true;
        const filled = mapPills(widget, pill => {
            const id = PLACEHOLDER.exec(pill.name)?.[1];
            if (!id) return pill;
            const field = fields.find(f => f.name === mappings.get(id));
            if (!field) isComplete = false;
            return field ? { ...pill, name: field.name, simpleName: field.simpleName, type: field.type } : null;
        });
        const sort = widget.sort?.map(s => ({ ...s, fieldName: mappings.get(PLACEHOLDER.exec(s.fieldName)?.[1] ?? '') ?? s.fieldName }));
        return isComplete ? [{ ...filled, ...(sort && { sort }) }] : [];
    }),
});

/** The reverse: turns the fields of a finished page into placeholders, so it works with other data. */
export const extractTemplate = (page: DashboardPage): Pick<Template, 'page' | 'requiredFields'> => {
    const required = new Map<string, Template['requiredFields'][number]>();
    const widgets = page.widgets.map(widget => mapPills(widget, pill => {
        required.set(pill.name, { id: pill.name, displayName: pill.simpleName, description: `Used in "${widget.title}".`, required: true, type: pill.type });
        return { ...pill, name: `{{${pill.name}}}` };
    }));
    return { page: { name: page.name, widgets, layouts: page.layouts }, requiredFields: Array.from(required.values()) };
};

const words = (text: string) => text.toLowerCase().match(/[a-z0-9]+/g) || [];

/** Number columns that make no sense to add up. */
const NOT_AMOUNTS = new Set(['id', 'code', 'zip', 'postal', 'phone', 'year', 'number', 'no', 'index', 'latitude', 'longitude']);

/** A first guess by name, so most templates need no manual mapping. */
export const suggestMappings = (template: Template, fields: Field[], anyNumber = true): Map<string, string> => {
    const mappings = new Map<string, string>();
    for (const { id, displayName, type } of template.requiredFields) {
        const candidates = fields.filter(f => (f.type === FieldType.MEASURE) === (type === FieldType.MEASURE));
        const wanted = new Set([...words(id), ...words(displayName)]);
        const score = (field: Field) => {
            const own = words(field.simpleName);
            return own.filter(word => wanted.has(word)).length / Math.max(own.length, 1);
        };
        // A saved page names its own columns, also ones `words` cannot read
        const best = candidates.find(f => f.name === id) ?? _.maxBy(candidates, score);
        const taken = new Set(mappings.values());
        // Any number column is a better start than an empty form, and the user confirms it
        const fallback = anyNumber && type === FieldType.MEASURE ? candidates.find(f => !taken.has(f.name) && !words(f.simpleName).some(word => NOT_AMOUNTS.has(word))) : undefined;
        const match = best && (best.name === id || score(best) > 0) ? best : fallback;
        if (match) mappings.set(id, match.name);
    }
    return mappings;
};

/** How many of a template's charts this data can fill. Guesses of "any number column" do not count. */
export const countFit = (template: Template, fields: Field[]): { fits: number; total: number } => ({
    fits: fillTemplate(template.page, suggestMappings(template, fields, false), fields).widgets!.length,
    total: template.page.widgets?.length ?? 0,
});
