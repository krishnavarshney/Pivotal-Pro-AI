import { v4 as newId } from 'uuid';
import { AggregationType, AiWidgetSuggestion, ChartType, DashboardDefaults, Field, FieldType, Pill, WidgetState } from './types';

/** Turns an AI suggestion into a widget. Fields the data does not have are left out. */
export const widgetFromSuggestion = (suggestion: AiWidgetSuggestion, fields: Field[], defaults: DashboardDefaults): WidgetState => {
    // Models answer with a plain name or with { name, aggregation }, and are loose with capitals
    const toPill = (info: string | { name: string; aggregation?: AggregationType }): Pill[] => {
        const { name, aggregation } = typeof info === 'string' ? { name: info, aggregation: undefined } : info;
        const field = fields.find(f => f.simpleName.toLowerCase() === name?.toLowerCase());
        if (!field) return [];
        return [{
            id: newId(), name: field.name, simpleName: field.simpleName, type: field.type,
            aggregation: Object.values(AggregationType).find(known => known === aggregation) ?? (field.type === FieldType.MEASURE ? AggregationType.SUM : AggregationType.COUNT),
        }];
    };
    const shelves: WidgetState['shelves'] = { columns: [], rows: [], values: [], filters: [], values2: [], category: [], bubbleSize: [] };
    for (const [shelf, infos] of Object.entries(suggestion.shelves || {})) {
        if (shelf in shelves && Array.isArray(infos)) shelves[shelf as keyof typeof shelves] = infos.flatMap(toPill as any);
    }
    const chartType = suggestion.chartType || defaults.chartType;
    return {
        id: newId(),
        title: suggestion.title || 'AI suggestion',
        chartType,
        displayMode: chartType === ChartType.TABLE ? 'table' : 'chart',
        shelves,
        subtotalSettings: { rows: false, columns: false, grandTotal: true },
        colorPalette: defaults.colorPalette,
    };
};
