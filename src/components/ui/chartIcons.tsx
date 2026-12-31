import { AreaChart, BarChart3, BarChartHorizontal, CalendarDays, CandlestickChart, CircleDot, Filter, Gauge, Grip, LayoutDashboard, LayoutGrid, LineChart, LucideIcon, Mountain, PieChart, Radar, ScatterChart, Share2, SlidersHorizontal, SquareSigma, Table, TrendingUp } from 'lucide-react';
import { ChartType } from '../../utils/types';

export const CHART_ICONS: Record<ChartType, LucideIcon> = {
    [ChartType.BAR]: BarChart3,
    [ChartType.LINE]: LineChart,
    [ChartType.AREA]: AreaChart,
    [ChartType.PIE]: PieChart,
    [ChartType.SCATTER]: ScatterChart,
    [ChartType.RADAR]: Radar,
    [ChartType.TABLE]: Table,
    [ChartType.KPI]: SquareSigma,
    [ChartType.GAUGE]: Gauge,
    [ChartType.HEATMAP]: LayoutGrid,
    [ChartType.FUNNEL]: Filter,
    [ChartType.TREEMAP]: LayoutDashboard,
    [ChartType.DUAL_AXIS]: BarChartHorizontal,
    [ChartType.BOXPLOT]: CandlestickChart,
    [ChartType.CONTROL]: SlidersHorizontal,
    [ChartType.SANKEY]: Share2,
    [ChartType.MAP]: BarChart3,
    [ChartType.BUBBLE]: CircleDot,
    [ChartType.SLOPE]: TrendingUp,
    [ChartType.CALENDAR]: CalendarDays,
    [ChartType.RIDGELINE]: Mountain,
    [ChartType.WAFFLE]: Grip,
};

export const ChartIcon = ({ type, size = 20 }: { type: ChartType; size?: number }) => {
    // A saved template can name a type that no longer exists
    const Icon = CHART_ICONS[type] ?? BarChart3;
    return <Icon size={size} />;
};
