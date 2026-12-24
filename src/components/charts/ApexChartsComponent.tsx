import { useRef, useEffect, FC } from 'react';
import ApexChart from 'react-apexcharts';
import { ApexOptions } from 'apexcharts';
import { useDashboard } from '../../contexts/DashboardProvider';
import { WidgetState, ProcessedData, ChartType } from '../../utils/types';
import { formatValue } from '../../utils/dataProcessing/formatting';
import { getPalette } from '../../utils/chartColors';
import { chartSurface } from '../../utils/theme';
import _ from 'lodash';

interface ChartProps {
    widget: WidgetState;
    data: Extract<ProcessedData, { type: 'chart' }>;
    /** The clicked item, which filters the page. -1 when there is none. */
    selected?: number;
    onElementClick: (index: number | null) => void;
    onElementContextMenu: (event: globalThis.MouseEvent, index?: number) => void;
}

export const ApexChartsComponent: FC<ChartProps> = ({ widget, data, selected = -1, onElementClick, onElementContextMenu }) => {
    const { themeConfig } = useDashboard();
    const chartWrapperRef = useRef<HTMLDivElement>(null);
    
    useEffect(() => {
        const wrapper = chartWrapperRef.current;
        if (!wrapper) return;

        const handleContextMenu = (event: globalThis.MouseEvent) => {
            event.preventDefault();
            onElementContextMenu(event);
        };

        wrapper.addEventListener('contextmenu', handleContextMenu);
        return () => {
            if (wrapper) {
                wrapper.removeEventListener('contextmenu', handleContextMenu);
            }
        };
    }, [onElementContextMenu]);
    
    const { chartType, colorPalette, isStacked, chartSettings } = widget;
    const { labels, datasets } = data;

    const { mode, colors } = chartSurface(themeConfig);
    const chartColors = getPalette(colorPalette, themeConfig);


    // --- Intelligent Configuration ---
    const isHorizontal = chartType === ChartType.BAR && (widget.shelves.rows || []).length > 0 && (widget.shelves.columns || []).length === 0;
    const shouldStack = isStacked && [ChartType.BAR, ChartType.AREA].includes(chartType);
    const isHorizontalLegend = !chartSettings?.legendPosition || ['top', 'bottom'].includes(chartSettings.legendPosition);

    const clickItem = ({ seriesIndex, dataPointIndex }: { seriesIndex: number; dataPointIndex: number }) => {
        // Points have one series per category. A corner of a radar shape is a category like any bar
        const index = chartType === ChartType.SCATTER || chartType === ChartType.BUBBLE ? seriesIndex : dataPointIndex;
        onElementClick(index < 0 ? null : index);
    };

    // --- Base Options ---
    // Names come from uploaded files. The library writes them as HTML in the legend and the tooltip, and as text everywhere else
    const options: ApexOptions = {
        chart: {
            background: 'transparent',
            foreColor: colors?.text ?? (mode === 'dark' ? '#e2e8f0' : '#334155'),
            stacked: shouldStack,
            events: {
                // 'click' comes on top of these for the same click, which would undo it
                dataPointSelection: (_event, _chart, config) => clickItem(config),
                markerClick: (_event, _chart, config) => clickItem(config),
            },
            toolbar: { show: true, tools: { download: true, selection: false, zoom: false, zoomin: false, zoomout: false, pan: false, reset: false } },
            zoom: { enabled: false },
        },
        colors: chartColors,
        grid: {
            borderColor: colors?.line ?? (mode === 'dark' ? 'rgba(113, 113, 122, 0.3)' : '#e5e7eb'),
            strokeDashArray: 4
        },
        legend: {
            show: chartSettings?.showLegend !== false,
            position: chartSettings?.legendPosition || 'bottom',
            horizontalAlign: isHorizontalLegend ? 'center' : 'left',
            offsetY: 5,
            formatter: _.escape,
        },
        xaxis: {
            ...([ChartType.SCATTER, ChartType.BUBBLE].includes(chartType) ? { type: 'numeric' } : { categories: labels }),
            labels: {
                formatter: (val: any) => isHorizontal ? formatValue(val, widget.shelves.values[0]?.formatting) : formatValue(val),
                trim: true,
            },
        },
        yaxis: {
            labels: {
                formatter: (val: any) => isHorizontal ? formatValue(val) : formatValue(val, widget.shelves.values[0]?.formatting),
            },
        },
        tooltip: {
            theme: mode,
            // What the axis shows for this point
            x: { formatter: (val, { w }) => _.escape((w.globals.isBarHorizontal ? w.globals.yLabelFormatters[0] : w.globals.xLabelFormatter)(val)) },
            y: {
                title: { formatter: name => (name ? `${_.escape(name)}: ` : '') },
                formatter: (val, { seriesIndex }) => {
                    const pill = widget.shelves.values[seriesIndex];
                    return _.escape(pill ? formatValue(val, pill.formatting, pill.aggregation) : formatValue(val));
                }
            }
        },
        dataLabels: {
            enabled: false
        },
        // The library darkens what was clicked, also after the filter is gone
        states: { active: { filter: { type: 'none' } } },
    };
    
    // --- Chart-Specific Options ---
    if (chartType === ChartType.LINE || chartType === ChartType.AREA) {
        options.stroke = { curve: 'straight', width: chartType === ChartType.LINE ? 3 : 2 };
        if (chartType === ChartType.LINE) {
            options.chart!.dropShadow = { enabled: true, color: '#000', top: 10, left: 3, blur: 6, opacity: 0.1 };
        }
    }
    
    if (chartType === ChartType.AREA) {
        options.fill = {
            type: 'gradient',
            gradient: {
                shadeIntensity: 1,
                opacityFrom: 0.6,
                opacityTo: 0.1,
                stops: [0, 100]
            }
        };
    }
    
    if (chartType === ChartType.BAR) {
        options.plotOptions = {
            bar: {
                horizontal: isHorizontal,
                borderRadius: 5,
                columnWidth: '70%',
            }
        };
    }
    
    if (selected >= 0) {
        // '4d' is 30% opacity
        const faded = (index: number, color: string) => (index === selected ? color : `${color}4d`);
        const colorAt = (index: number) => chartColors[index % chartColors.length];
        if (chartType === ChartType.BAR) options.colors = datasets.map((_ds, i) => ({ dataPointIndex }: any) => faded(dataPointIndex, colorAt(i)));
        if (chartType === ChartType.PIE) options.colors = labels.map((_label, i) => faded(i, colorAt(i)));
        if (chartType === ChartType.SCATTER || chartType === ChartType.BUBBLE) options.colors = datasets.map((_ds, i) => faded(i, colorAt(i)));
    }

    // --- Prepare Series and Type ---
    let series: any[] = [];
    let apexChartType: any = 'bar';
    
    switch (chartType) {
        case ChartType.BAR:
            apexChartType = 'bar';
            series = datasets.map(ds => ({ name: ds.label, data: ds.data }));
            break;
        case ChartType.LINE:
            apexChartType = 'line';
            series = datasets.map(ds => ({ name: ds.label, data: ds.data }));
            break;
        case ChartType.AREA:
            apexChartType = 'area';
            series = datasets.map(ds => ({ name: ds.label, data: ds.data }));
            break;
        case ChartType.PIE:
            apexChartType = 'donut';
            options.labels = labels as string[];
            series = datasets[0]?.data || [];
            break;
        case ChartType.SCATTER:
            apexChartType = 'scatter';
            series = datasets.map(ds => ({ name: ds.label, data: (ds.data || []).map(d => d ? [d.x, d.y] : null).filter(Boolean) }));
            break;
        case ChartType.BUBBLE:
            apexChartType = 'bubble';
            series = datasets.map(ds => ({ name: ds.label, data: (ds.data || []).map(d => d ? [d.x, d.y, d.r] : null).filter(Boolean) }));
            break;
        case ChartType.RADAR:
            apexChartType = 'radar';
            series = datasets.map(ds => ({ name: ds.label, data: ds.data }));
            break;
        default:
            apexChartType = 'bar';
            series = datasets.map(ds => ({ name: ds.label, data: ds.data }));
    }
    
    // Final checks
    if (widget.shelves.values.length > 1 && chartType === ChartType.BAR && !shouldStack) {
         options.plotOptions = { ...(options.plotOptions || {}), bar: { ...(options.plotOptions?.bar || {}), columnWidth: '55%' } };
    }
    
    return (
        <div ref={chartWrapperRef} className="w-full h-full">
            {/* Drawn again for a new type: changed in place, the library keeps settings of the old one and loses points and colours */}
            <ApexChart key={`${apexChartType}-${isHorizontal}`} options={options} series={series} type={apexChartType} height="100%" width="100%" />
        </div>
    );
};