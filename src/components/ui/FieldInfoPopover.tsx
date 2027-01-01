import { useMemo, FC, ReactNode } from 'react';
import { Field, FieldType } from '../../utils/types';
import { FIELD_TYPE_NAMES } from '../../utils/describeStep';
import { cn } from './utils';
import { FieldTypeIcon } from './FieldTypeIcon';
import { formatValue } from '../../utils/dataProcessing/formatting';
import { calculateNumericStats, calculateDimensionStats, createHistogramData } from '../../utils/dataProcessing/statistics';
import { MiniBarList, MiniBars } from './MiniBars';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { HoverCard, HoverCardContent, HoverCardTrigger } from './HoverCard';

/** What is in a field: how it is spread, the main figures, the empty cells. `isBare` leaves out the name, where it stands above already. */
export const FieldInfo: FC<{ field: Field; isBare?: boolean }> = ({ field, isBare }) => {
    const { getRowsFor } = useDashboard();
    const rows = getRowsFor(field.name);
    const columnData = useMemo(() => rows.map(row => row[field.name]), [rows, field.name]);

    const stats = useMemo(() => {
        return field.type === FieldType.MEASURE 
            ? calculateNumericStats(columnData)
            : calculateDimensionStats(columnData);
    }, [columnData, field]);

    const chartData = useMemo(() => {
        if (!stats) return null;
        if (field.type === FieldType.MEASURE) {
            const histogram = createHistogramData(columnData as number[], 10);
            return histogram.labels.map((label, i) => ({ name: label, value: histogram.data[i] }));
        } else {
             const topValues = (stats as any).topValues.slice(0, 5);
             return topValues.map((item: any) => ({ name: formatValue(item.value, {maximumFractionDigits: 1}), value: item.count }));
        }
    }, [field, stats, columnData]);

    if (!stats) {
        return null;
    }

    const all = stats.count + stats.missing;
    const facts: [string, string][] = field.type === FieldType.MEASURE && 'mean' in stats
        ? [['Lowest', formatValue((stats as any).min)], ['Average', formatValue((stats as any).mean)], ['Highest', formatValue((stats as any).max)]]
        : [['Different values', formatValue((stats as any).unique)], ['Filled in', formatValue(stats.count)]];

    return (
        <div className={cn('max-w-full text-popover-foreground', !isBare && 'w-72')}>
            {!isBare && <div className="flex items-start gap-2.5">
                <span className="mt-0.5"><FieldTypeIcon type={field.type} size={18} /></span>
                <div className="min-w-0">
                    <p className="truncate font-display text-base font-bold leading-tight" title={field.name}>{field.simpleName}</p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">{FIELD_TYPE_NAMES[field.type]} in {field.name.split('.')[0]}</p>
                </div>
            </div>}

            {chartData && chartData.length > 0 && (
                <div className={cn(!isBare && 'mt-4')}>
                    {field.type === FieldType.MEASURE
                        ? <MiniBars className="h-24" label="How the values are spread" unit="rows" ends={[formatValue((stats as any).min), formatValue((stats as any).max)]} bars={chartData} />
                        : <MiniBarList label="Most frequent values" bars={chartData} />}
                </div>
            )}

            <dl className="mt-4 flex gap-6 border-t border-border pt-3">
                {facts.map(([name, value]) => (
                    <div key={name} className="min-w-0">
                        <dt className="text-xs text-muted-foreground">{name}</dt>
                        <dd className="truncate text-sm font-semibold tabular-nums">{value}</dd>
                    </div>
                ))}
            </dl>
            <p className="mt-2 text-xs text-muted-foreground">
                {stats.missing === 0 ? 'No empty cells' : `${stats.missing.toLocaleString()} of ${all.toLocaleString()} cells are empty (${formatValue((stats.missing / all) * 100, { suffix: '%', decimalPlaces: 1 })})`}
            </p>
        </div>
    );
};

/** The statistics are worked out when the card opens, not for every field in the list. It opens beside the row, so the list stays readable. */
export const FieldInfoPopover: FC<{ field: Field; children: ReactNode; isDragging?: boolean }> = ({ field, children, isDragging = false }) => {
    // On a touch screen a tap on the row would open it over the list
    const isTouch = useMediaQuery('(hover: none)');
    return (
        <HoverCard openDelay={350}>
            <HoverCardTrigger disabled={isDragging || isTouch}>{children}</HoverCardTrigger>
            <HoverCardContent className="w-auto p-4" align="start" offset={12}><ErrorBoundary><FieldInfo field={field} /></ErrorBoundary></HoverCardContent>
        </HoverCard>
    );
};
