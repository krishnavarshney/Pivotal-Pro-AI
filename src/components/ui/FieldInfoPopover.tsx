import { useMemo, FC, ReactNode } from 'react';
import { Field, FieldType } from '../../utils/types';
import { FIELD_TYPE_NAMES } from '../../utils/constants';
import { FieldTypeIcon } from './FieldTypeIcon';
import { formatValue } from '../../utils/dataProcessing/formatting';
import { calculateNumericStats, calculateDimensionStats, createHistogramData } from '../../utils/dataProcessing/statistics';
import { MiniBarList, MiniBars } from './MiniBars';
import { useDashboard } from '../../contexts/DashboardProvider';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { HoverCard, HoverCardContent, HoverCardTrigger } from './HoverCard';

const FieldInfo: FC<{ field: Field }> = ({ field }) => {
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

    const completeness = stats.count / Math.max(1, stats.count + stats.missing);
    
    return (
        <div className="text-popover-foreground space-y-3 w-80">
            <div className="border-b border-border pb-3">
                <div className="flex items-center gap-2">
                    <FieldTypeIcon type={field.type} size={18} />
                    <p className="font-bold text-base truncate" title={field.name}>{field.simpleName}</p>
                </div>
                <p className="text-xs text-muted-foreground mt-1 ml-7">{FIELD_TYPE_NAMES[field.type]} &middot; {field.name.split('.')[0]}</p>
            </div>

            <div className="space-y-4 text-sm">
                <div>
                    <div className="flex justify-between items-center mb-1">
                        <span className="font-medium text-muted-foreground">Completeness</span>
                        <span className="font-semibold">{formatValue(completeness * 100, { suffix: '%', decimalPlaces: 1 })}</span>
                    </div>
                    <div className="w-full bg-secondary rounded-full h-2">
                        <div className="bg-primary h-2 rounded-full transition-all duration-500" style={{ width: `${completeness * 100}%` }}></div>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 font-medium">
                    <div className="text-muted-foreground">Total values</div><div className="text-right font-semibold">{formatValue(stats.count)}</div>
                    <div className="text-muted-foreground">Unique values</div><div className="text-right font-semibold">{formatValue((stats as any).unique)}</div>
                    <div className="text-muted-foreground">Missing</div><div className="text-right font-semibold">{formatValue(stats.missing)}</div>
                    {field.type === FieldType.MEASURE && stats && 'mean' in stats && (
                        <>
                            <div className="text-muted-foreground">Mean</div><div className="text-right font-semibold">{formatValue((stats as any).mean)}</div>
                            <div className="text-muted-foreground">Min / max</div>
                            <div className="text-right font-semibold">{formatValue((stats as any).min)} / {formatValue((stats as any).max)}</div>
                        </>
                    )}
                </div>
            </div>

             {chartData && (chartData.length > 0) && (
                <div className="pt-3 border-t border-border">
                    {field.type === FieldType.MEASURE
                        ? <MiniBars className="h-28" label="How the values are spread" ends={[formatValue((stats as any).min), formatValue((stats as any).max)]} bars={chartData} />
                        : <MiniBarList label="Most frequent values" bars={chartData} />}
                </div>
            )}
        </div>
    );
};

/** The statistics are worked out when the card opens, not for every field in the list. */
export const FieldInfoPopover: FC<{ field: Field; children: ReactNode; isDragging?: boolean }> = ({ field, children, isDragging = false }) => (
    <HoverCard>
        <HoverCardTrigger disabled={isDragging} asChild>{children}</HoverCardTrigger>
        <HoverCardContent className="w-auto p-4"><ErrorBoundary><FieldInfo field={field} /></ErrorBoundary></HoverCardContent>
    </HoverCard>
);
