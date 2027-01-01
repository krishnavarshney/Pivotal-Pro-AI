import * as _ from 'lodash-es';
import { replaceNames } from './dataProcessing/fieldChanges';
import { findFields } from './sharedPage';
import { ChartType, DashboardPage, Field, FieldType, Pill, Template, WidgetState } from './types';

const PLACEHOLDER = /^\{\{(.+)\}\}$/;

const mapPills = (widget: WidgetState, change: (pill: Pill) => Pill): WidgetState => ({
    ...widget,
    shelves: _.mapValues(widget.shelves, pills => (pills || []).map(change)) as WidgetState['shelves'],
});

/** Puts the user's own fields where the template has placeholders such as `{{sales}}`. A widget that needs a field they do not have is left out, and so is a filter. */
export const fillTemplate = (page: Partial<DashboardPage>, mappings: Map<string, string>, fields: Field[]): Partial<DashboardPage> => {
    const byName = new Map(fields.map(field => [field.name, field]));
    const found = Array.from(mappings).filter(([, name]) => byName.has(name));
    // Fields are also named in goals, colour rules, sorting and the like
    const filled: Partial<DashboardPage> = replaceNames(page, new Map(found.map(([id, name]) => [`{{${id}}}`, name])), new WeakMap());
    const isMissing = (name?: string) => PLACEHOLDER.test(name ?? '');
    const fill = (pill: Pill): Pill => {
        const field = byName.get(pill.name);
        return field ? { ...pill, name: field.name, simpleName: field.simpleName, type: field.type } : pill;
    };
    const fillAll = (pills: Pill[] = []) => pills.filter(pill => !isMissing(pill.name)).map(fill);
    return {
        ...filled,
        ...(filled.globalFilters && { globalFilters: fillAll(filled.globalFilters) }),
        ...(filled.bookmarks && { bookmarks: filled.bookmarks.map(({ crossFilter, controlFilters, ...view }) => ({
            ...view, globalFilters: fillAll(view.globalFilters),
            crossFilter: crossFilter && !isMissing(crossFilter.filter.name) ? { ...crossFilter, filter: fill(crossFilter.filter) } : null,
            controlFilters: _.mapValues(_.omitBy(controlFilters, pill => isMissing(pill.name)), fill),
        })) }),
        widgets: (filled.widgets || []).filter(widget => !isMissing(widget.targetId) && Object.values(widget.shelves).every(pills => (pills || []).every(pill => !isMissing(pill.name)))).map(widget => ({
            ...mapPills(widget, fill),
            ...(widget.sort && { sort: widget.sort.filter(({ fieldName }) => !isMissing(fieldName)) }),
            ...(isMissing(widget.kpiSettings?.dateField) && { kpiSettings: _.omit(widget.kpiSettings, 'dateField') }),
        })),
    };
};

/** The reverse: turns the fields of a finished page into placeholders, so it works with other data. `fields` are all there are, for those a page names outside its charts. */
export const extractTemplate = ({ name, widgets, layouts, globalFilters, bookmarks }: Pick<DashboardPage, 'name' | 'widgets' | 'layouts'> & Partial<DashboardPage>, fields: Field[] = []): Pick<Template, 'page' | 'requiredFields'> => {
    const required = new Map<string, Template['requiredFields'][number]>();
    const add = (pill: Pill, description: string) => {
        if (!required.has(pill.name)) required.set(pill.name, { id: pill.name, displayName: pill.simpleName, description, required: true, type: pill.type });
    };
    for (const widget of widgets) Object.values(widget.shelves || {}).forEach(pills => pills?.forEach(pill => add(pill, `Used in "${widget.title}".`)));
    globalFilters?.forEach(pill => add(pill, 'Filters the page.'));
    bookmarks?.forEach(view => [...view.globalFilters, ...(view.crossFilter ? [view.crossFilter.filter] : []), ...Object.values(view.controlFilters ?? {})].forEach(pill => add(pill, `Used in the view "${view.name}".`)));
    const known = new Map(fields.map(field => [field.name, field]));
    for (const id of findFields(widgets, new Set(known.keys()))) {
        const { simpleName, type } = known.get(id)!;
        if (!required.has(id)) required.set(id, { id, displayName: simpleName, description: 'Used in a filter, a goal or a colour rule.', required: true, type });
    }
    const page = { name, widgets, layouts, ...(globalFilters?.length && { globalFilters }), ...(bookmarks?.length && { bookmarks }) };
    return { page: replaceNames(page, new Map(Array.from(required.keys(), id => [id, `{{${id}}}`])), new WeakMap()), requiredFields: Array.from(required.values()) };
};

const words = (text: string) => text.toLowerCase().match(/[a-z0-9]+/g) || [];

/** Words too common to show that two columns are about the same thing. */
const GENERIC = new Set(['id', 'name', 'date', 'code', 'number', 'no', 'amount', 'value', 'total', 'type']);

/** A first guess by name, so most templates need no manual mapping. What no name matches stays empty for the person to pick. */
export const suggestMappings = (template: Template, fields: Field[]): Map<string, string> => {
    const mappings = new Map<string, string>();
    for (const { id, displayName, type } of template.requiredFields) {
        // A date axis needs real dates, so no other column stands in for one
        const candidates = fields.filter(f => type === FieldType.DATETIME ? f.type === type : (f.type === FieldType.MEASURE) === (type === FieldType.MEASURE));
        // A saved page's id is "table.column", and the table name says nothing about the column
        const key = words(id.endsWith(`.${displayName}`) ? displayName : id);
        const wanted = new Set([...key, ...words(displayName)]);
        const isSameThing = (field: Field) => {
            const own = words(field.columnName ?? field.simpleName);
            const shared = own.filter(word => wanted.has(word));
            if (shared.some(word => !GENERIC.has(word))) return true;
            const plainDate = type === FieldType.DATETIME && own.every(word => GENERIC.has(word));
            return shared.length > 0 && (plainDate || key.every(word => GENERIC.has(word)));
        };
        const score = (field: Field) => {
            const own = words(field.columnName ?? field.simpleName);
            return own.filter(word => wanted.has(word)).length / Math.max(own.length, 1);
        };
        // A saved page names its own columns, also ones `words` cannot read
        const best = candidates.find(f => f.name === id) ?? _.maxBy(candidates.filter(isSameThing), score);
        if (best) mappings.set(id, best.name);
    }
    return mappings;
};

const isChart = (widget: WidgetState) => widget.displayMode !== 'section' && widget.chartType !== ChartType.CONTROL;

/** How many of a template's charts these mappings fill. Section headers and filter controls are not charts. */
export const countCharts = (template: Template, mappings: Map<string, string>, fields: Field[]): { fits: number; total: number } => ({
    fits: fillTemplate(template.page, mappings, fields).widgets!.filter(isChart).length,
    total: (template.page.widgets || []).filter(isChart).length,
});

/** The fit shown before anything is chosen. */
export const countFit = (template: Template, fields: Field[]) => countCharts(template, suggestMappings(template, fields), fields);
