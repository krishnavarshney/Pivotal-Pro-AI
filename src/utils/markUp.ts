import { toPeriod, grainOf, toTime } from './dataProcessing/periods';
import { ChartNote, ChartType, ProcessedData, WidgetState } from './types';

type ChartData = Extract<ProcessedData, { type: 'chart' }>;

const WITH_NOTES = [ChartType.BAR, ChartType.LINE, ChartType.AREA, ChartType.DUAL_AXIS];
const WITH_COLOURS = [...WITH_NOTES, ChartType.PIE, ChartType.FUNNEL];

export const canHaveNotes = ({ chartType, displayMode }: Pick<WidgetState, 'chartType' | 'displayMode'>) => displayMode === 'chart' && WITH_NOTES.includes(chartType);
export const canHaveColours = ({ chartType, displayMode }: Pick<WidgetState, 'chartType' | 'displayMode'>) => displayMode === 'chart' && WITH_COLOURS.includes(chartType);

/** The place of a note on the axis, -1 when its bar is filtered out. A note on a month stays when the chart changes to quarters. */
export const findPlace = (label: string, { labels, hasDates }: Pick<ChartData, 'labels' | 'hasDates'>): number => {
    const exact = labels.findIndex(other => String(other) === label);
    if (exact >= 0 || !hasDates || grainOf(label) === null) return exact;
    const day = new Date(toTime(label)).toISOString().slice(0, 16).replace('T', ' ');
    return labels.findIndex(other => { const grain = grainOf(other); return grain !== null && toPeriod(day, grain) === other; });
};

export interface PlacedNote extends ChartNote { index: number; number: number }

/** The notes that are on the chart now, numbered from left to right. */
export const placeNotes = (notes: ChartNote[] | undefined, data: Pick<ChartData, 'labels' | 'hasDates'>): PlacedNote[] =>
    (notes ?? []).map(note => ({ ...note, index: findPlace(note.label, data) })).filter(({ index }) => index >= 0).sort((a, b) => a.index - b.index).map((note, i) => ({ ...note, number: i + 1 }));

/** A colour for a whole series is kept apart from one for a single bar, because both can have the same name. */
export const seriesKey = (name: string) => `series:${name}`;

export interface ColourPart { key: string; name: string | number; isPeriod?: boolean }

/** What can have a colour of its own: each slice, each series, and with one series also each bar. */
export const findColourParts = ({ chartType }: Pick<WidgetState, 'chartType'>, { labels, datasets, hasDates }: ChartData): ColourPart[] => {
    const items = labels.map(name => ({ key: String(name), name, isPeriod: hasDates }));
    if (chartType === ChartType.PIE || chartType === ChartType.FUNNEL) return items;
    const series = datasets.map(({ label }) => ({ key: seriesKey(label), name: label }));
    return chartType === ChartType.BAR && datasets.length === 1 ? [...series, ...items] : series;
};
