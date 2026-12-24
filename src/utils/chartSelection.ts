import _ from 'lodash';

export const FADED = 0.3;

/** ECharts series with one item standing out: the one the page is filtered by. An index of -1 is no selection. */
export const fadeOthers = (series: any[], selected: number): any[] => {
    if (selected < 0) return series;
    return series.map((one, seriesIndex) => {
        // Points have one series per category, every other chart has one item per category
        if (one.type === 'scatter') return { ...one, itemStyle: { ...one.itemStyle, opacity: seriesIndex === selected ? 0.7 : 0.15 } };
        const data = one.data?.map((item: any, index: number) => {
            const full = _.isPlainObject(item) ? item : { value: item };
            return { ...full, itemStyle: { ...full.itemStyle, opacity: index === selected ? 1 : FADED } };
        });
        return { ...one, data };
    });
};
