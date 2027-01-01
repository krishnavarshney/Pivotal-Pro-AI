import { afterAll, describe, expect, it, vi } from 'vitest';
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
});
