import { expect, it } from 'vitest';
import { fadeOthers } from './chartSelection';

const opacities = (data: any[]) => data.map(item => item.itemStyle.opacity);

it('fades every item but the selected one, and keeps their values', () => {
    const [bars] = fadeOthers([{ type: 'bar', data: [5, null, 7] }], 2);
    expect(bars.data.map((item: any) => item.value)).toEqual([5, null, 7]);
    expect(opacities(bars.data)).toEqual([0.3, 0.3, 1]);
});

it('keeps names and colours, and treats a list as one value', () => {
    const [pie, box] = fadeOthers([{ type: 'pie', data: [{ name: 'East', value: 5, itemStyle: { color: 'red' } }] }, { type: 'boxplot', data: [[1, 2, 3, 4, 5]] }], 0);
    expect(pie.data).toEqual([{ name: 'East', value: 5, itemStyle: { color: 'red', opacity: 1 } }]);
    expect(box.data[0].value).toEqual([1, 2, 3, 4, 5]);
});

it('fades whole series of points, which have one series per category', () => {
    expect(fadeOthers([{ type: 'scatter', data: [[1, 2]] }, { type: 'scatter', data: [[3, 4]] }], 1).map(s => s.itemStyle.opacity)).toEqual([0.15, 0.7]);
});

it('changes nothing without a selection', () => {
    const series = [{ type: 'bar', data: [1] }];
    expect(fadeOthers(series, -1)).toBe(series);
});

it('knows a day by its number, and squares by their group', () => {
    const [first, second] = fadeOthers([{ type: 'heatmap', data: [{ value: ['2022-01-01', 1], index: 0 }] }, { type: 'heatmap', data: [{ value: ['2023-01-01', 2], index: 1 }] }], 1);
    expect([...opacities(first.data), ...opacities(second.data)]).toEqual([0.3, 1]);
    expect(fadeOthers([{ isOneItem: true, data: [[0]] }, { isOneItem: true, data: [[1]] }], 1).map(one => one.itemStyle.opacity)).toEqual([0.3, 1]);
});

it('gives a faded tile and the tiles inside it the text of the page', () => {
    const tile = (name: string) => ({ name, itemStyle: { color: '#2450e6' }, label: { color: '#ffffff' }, children: [{ name: 'inner', label: { color: '#ffffff' } }] });
    const [map] = fadeOthers([{ type: 'treemap', fadedText: '#334155', data: [tile('A'), tile('B')] }], 0);
    expect(map.data[0]).toEqual(tile('A'));
    expect(map.data[1]).toMatchObject({ itemStyle: { color: '#2450e64d' }, label: { color: '#334155' }, children: [{ label: { color: '#334155' } }] });
});
