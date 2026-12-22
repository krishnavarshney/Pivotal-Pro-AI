import _ from 'lodash';
import { ChartType, DashboardPage, Field, FieldType, Pill, Template, WidgetState } from './types';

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

/** Words too common to show that two columns are about the same thing. */
const GENERIC = new Set(['id', 'name', 'date', 'code', 'number', 'no', 'amount', 'value', 'total', 'type']);

/** A first guess by name, so most templates need no manual mapping. */
export const suggestMappings = (template: Template, fields: Field[], anyNumber = true): Map<string, string> => {
    const mappings = new Map<string, string>();
    for (const { id, displayName, type } of template.requiredFields) {
        // A date axis needs real dates, so no other column stands in for one
        const candidates = fields.filter(f => type === FieldType.DATETIME ? f.type === type : (f.type === FieldType.MEASURE) === (type === FieldType.MEASURE));
        // A saved page's id is "table.column", and the table name says nothing about the column
        const key = words(id.endsWith(`.${displayName}`) ? displayName : id);
        const wanted = new Set([...key, ...words(displayName)]);
        const isSameThing = (field: Field) => {
            const own = words(field.simpleName);
            const shared = own.filter(word => wanted.has(word));
            if (shared.some(word => !GENERIC.has(word))) return true;
            const plainDate = type === FieldType.DATETIME && own.every(word => GENERIC.has(word));
            return shared.length > 0 && (plainDate || key.every(word => GENERIC.has(word)));
        };
        const score = (field: Field) => {
            const own = words(field.simpleName);
            return own.filter(word => wanted.has(word)).length / Math.max(own.length, 1);
        };
        // A saved page names its own columns, also ones `words` cannot read
        const best = candidates.find(f => f.name === id) ?? _.maxBy(candidates.filter(isSameThing), score);
        const taken = new Set(mappings.values());
        // Any number column is a better start than an empty form, and the user confirms it
        const fallback = anyNumber && type === FieldType.MEASURE ? candidates.find(f => !taken.has(f.name) && !words(f.simpleName).some(word => NOT_AMOUNTS.has(word))) : undefined;
        const match = best ?? fallback;
        if (match) mappings.set(id, match.name);
    }
    return mappings;
};

const isChart = (widget: WidgetState) => widget.displayMode !== 'section' && widget.chartType !== ChartType.CONTROL;

/** How many of a template's charts these mappings fill. Section headers and filter controls are not charts. */
export const countCharts = (template: Template, mappings: Map<string, string>, fields: Field[]): { fits: number; total: number } => ({
    fits: fillTemplate(template.page, mappings, fields).widgets!.filter(isChart).length,
    total: (template.page.widgets || []).filter(isChart).length,
});

/** The fit shown before anything is chosen. Guesses of "any number column" do not count. */
export const countFit = (template: Template, fields: Field[]) => countCharts(template, suggestMappings(template, fields, false), fields);
