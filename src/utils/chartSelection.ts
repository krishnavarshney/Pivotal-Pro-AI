import * as _ from 'lodash-es';

export const FADED = 0.3;

/** ECharts series with one item standing out: the one the page is filtered by. An index of -1 is no selection. */
export const fadeOthers = (series: any[], selected: number): any[] => {
    if (selected < 0) return series;
    return series.map((one, seriesIndex) => {
        // Points have one series per category, every other chart has one item per category
        if (one.type === 'scatter') return { ...one, itemStyle: { ...one.itemStyle, opacity: seriesIndex === selected ? 0.7 : 0.15 } };
        // A share of 100 squares, one series per group for the legend
        if (one.isOneItem) return { ...one, itemStyle: { ...one.itemStyle, opacity: seriesIndex === selected ? 1 : FADED } };
        const data = one.data?.map((item: any, place: number) => {
            // The days of a calendar are spread over its years
            const index = item?.index ?? place;
            const full = _.isPlainObject(item) ? item : { value: item };
            // A tile has no opacity of its own, and its label was chosen for the full colour. So were those of the tiles inside it.
            const quiet = (tile: any): any => ({ ...tile, label: { color: one.fadedText }, ...(tile.children && { children: tile.children.map(quiet) }) });
            if (one.type === 'treemap') return index === selected ? full : { ...quiet(full), itemStyle: { ...full.itemStyle, color: `${full.itemStyle.color}4d` } };
            return { ...full, itemStyle: { ...full.itemStyle, opacity: index === selected ? 1 : FADED } };
        });
        return { ...one, data };
    });
};
