import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ChartType } from '../../utils/types';

const chart = vi.hoisted(() => ({ props: null as any }));
vi.mock('react-apexcharts', () => ({ default: (props: any) => { chart.props = props; return null; } }));
vi.mock('../../contexts/DashboardProvider', () => ({ useDashboard: () => ({ themeConfig: { name: 'pivotal-pro', mode: 'light' } }) }));

import { ApexChartsComponent } from './ApexChartsComponent';

const IMAGE = '<img src=x onerror=alert(1)>';
const SAFE_IMAGE = '&lt;img src=x onerror=alert(1)&gt;';

describe('ApexChartsComponent', () => {
    it('gives the library escaped text where it writes HTML, and the plain name where it writes text', () => {
        const widget: any = { chartType: ChartType.LINE, shelves: { columns: [], rows: [], values: [{ formatting: { prefix: '<b>' } }] } };
        const data: any = { type: 'chart', labels: [IMAGE, 'A & B <5'], datasets: [{ label: IMAGE, data: [1, 2] }] };
        renderToStaticMarkup(createElement(ApexChartsComponent, { widget, data, onElementClick: () => {}, onElementContextMenu: () => {} }));
        const { options, series } = chart.props;

        expect(options.legend.formatter(IMAGE)).toBe(SAFE_IMAGE);
        expect(options.tooltip.y.title.formatter(IMAGE)).toBe(`${SAFE_IMAGE}: `);
        expect(options.tooltip.y.formatter(1, { seriesIndex: 0, dataPointIndex: 0, w: {} })).toBe('&lt;b&gt;1');
        // The library turns the place of a point into its name with its own version of the axis formatter
        const globals = { isBarHorizontal: false, xLabelFormatter: (i: number) => data.labels[i - 1], yLabelFormatters: [() => IMAGE] };
        expect(options.tooltip.x.formatter(2, { w: { globals } })).toBe('A &amp; B &lt;5');
        expect(options.tooltip.x.formatter(2, { w: { globals: { ...globals, isBarHorizontal: true } } })).toBe(SAFE_IMAGE);

        expect(options.xaxis.labels.formatter(IMAGE)).toBe(IMAGE);
        expect(series[0].name).toBe(IMAGE);
    });
});
