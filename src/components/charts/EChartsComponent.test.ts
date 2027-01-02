import { afterAll, describe, expect, it, vi } from 'vitest';
import { contrast } from '../../utils/theme';
import { ChartType } from '../../utils/types';

vi.mock('../../contexts/DashboardProvider', () => ({ useDashboard: () => ({}) }));
vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });

import { buildOption } from './EChartsComponent';

const IMAGE = '<img src=x onerror=alert(1)>';
const SAFE_IMAGE = '&lt;img src=x onerror=alert(1)&gt;';

describe('buildOption', () => {
    afterAll(() => vi.unstubAllGlobals());

    it.each([ChartType.LINE, ChartType.PIE, ChartType.SCATTER, ChartType.SLOPE, ChartType.WAFFLE])('puts names from a file in the tooltip of a %s as text, not as HTML', chartType => {
        const widget: any = { chartType, shelves: { columns: [], rows: [], values: [{ formatting: { prefix: '<b>' } }] } };
        const data: any = {
            type: 'chart', chartType, labels: [IMAGE, 'B'], periods: { field: 'Day', from: '2023', to: '2024' },
            datasets: [{ label: IMAGE, data: [1, 2] }, { label: IMAGE, data: [3, 4] }],
        };
        const option: any = buildOption(widget, data, { name: 'pivotal-pro', mode: 'light' });
        const point = { name: IMAGE, axisValueLabel: IMAGE, seriesName: IMAGE, marker: '', value: 1, percent: 25, dataIndex: 0, seriesIndex: 0, data: { value: 1 } };
        const html = option.tooltip.formatter(option.tooltip.trigger === 'axis' ? [point] : point);
        expect(html).toContain(SAFE_IMAGE);
        expect(html).not.toMatch(/<img|<b>1/);
    });

    it('keeps the colour of a name when a filter takes the others away', () => {
        const theme: any = { name: 'pivotal-pro', mode: 'light' };
        const places = new Map<string, number>();
        const area: any = { chartType: ChartType.AREA, displayMode: 'chart', shelves: { rows: [{}], columns: [{}], values: [{}] } };
        const show = (...names: string[]) => (buildOption(area, { type: 'chart', labels: ['a'], datasets: names.map(label => ({ label, data: [1] })) } as any, theme, { places }) as any).series.map((one: any) => one.itemStyle.color);
        const [, , south] = show('East', 'North', 'South');
        expect(show('South')).toEqual([south]);
    });

    it('puts notes above their bars and gives a bar its own colour', () => {
        const widget: any = {
            chartType: ChartType.BAR, displayMode: 'chart', isStacked: true, shelves: { columns: [], rows: [], values: [{}] },
            notes: [{ id: 'n', label: '2024-02', text: 'Price increase' }, { id: 'gone', label: '2020-01', text: 'x' }], colours: { '2024-01': '#ff0000', 'series:B': '#00ff00' },
        };
        const data = (count: number): any => ({ type: 'chart', labels: ['2024-01', '2024-02'], hasDates: true, datasets: [{ label: 'A', data: [1, 2] }, { label: 'B', data: [3, 4] }].slice(0, count) });
        const theme: any = { name: 'pivotal-pro', mode: 'light' };
        const stacked: any = buildOption(widget, data(2), theme);
        expect(stacked.series[0].markPoint.data).toMatchObject([{ coord: [1, 6], label: { formatter: '1' } }]);
        expect(stacked.series.map((one: any) => one.itemStyle?.color)).toEqual([undefined, '#00ff00']);
        const single: any = buildOption(widget, data(1), theme, { isAlone: true });
        expect(single.series[0].data).toEqual([{ value: 1, itemStyle: { color: '#ff0000' } }, 2]);
        expect(single.series[0].markPoint.data[0].label.formatter).toBe('Price increase');
    });

    it('writes inside a tile, a slice or a bar in the colour that reads on it', () => {
        const chart = (chartType: ChartType, mode: 'light' | 'dark', data: any[], more = {}) => (buildOption(
            { chartType, displayMode: 'chart', chartSettings: { showLabels: true }, shelves: { rows: [{}, {}], columns: [], values: [{}] }, ...more } as any,
            { type: 'chart', labels: ['A', 'B', 'C', 'D', 'E'], datasets: [{ label: 'Sum', data }] } as any, { name: 'pivotal-pro', mode },
        ) as any).series[0];
        for (const mode of ['light', 'dark'] as const) {
            const tiles = chart(ChartType.TREEMAP, mode, ['A', 'B', 'C', 'D', 'E'].map(name => ({ name, value: 1, children: [{ name: 'inner', value: 1 }] }))).data;
            for (const tile of tiles) {
                expect(contrast(tile.label.color, tile.itemStyle.color)).toBeGreaterThanOrEqual(4.5);
                expect(tile.children[0].label).toEqual(tile.label);
            }
            const funnel = chart(ChartType.FUNNEL, mode, [5, 4, 3, 2, 1]).data;
            expect(funnel[4].label.position).toBe('right');
            for (const slice of funnel.slice(0, 4)) expect(contrast(slice.label.color, slice.itemStyle.color)).toBeGreaterThanOrEqual(4.5);
            const bars = chart(ChartType.BAR, mode, [1, 2, 3, 4, 5], { colours: { 'series:Sum': '#0f172a', B: '#fef9c3' } });
            expect(bars.itemStyle.color).toBe('#0f172a');
            expect(bars.label.color).toBe('#ffffff');
            expect(bars.data[1].label.color).toBe('#000000');
        }
    });
});
