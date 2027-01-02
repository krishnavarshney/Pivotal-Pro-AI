import { FC } from 'react';
import { ProcessedData, WidgetState } from '../../utils/types';
import { formatCompact, formatValue } from '../../utils/dataProcessing/formatting';
import { formatPeriod } from '../../utils/dataProcessing/periods';
import { RollingNumber } from './RollingNumber';
import { isRiseGood, Trend } from '../../utils/dataProcessing/trend';

/** Plain SVG, so that a card does not load a chart library. */
const Sparkline: FC<{ points: Trend['points'] }> = ({ points }) => {
    const known = points.flatMap((point, i) => (point.value === null ? [] : [{ i, value: point.value }]));
    if (known.length < 3) return null;
    const values = known.map(p => p.value);
    const min = Math.min(...values);
    const range = Math.max(...values) - min;
    const at = ({ i, value }: (typeof known)[number]) => `${(i / (points.length - 1)) * 100},${range ? 22 - ((value - min) / range) * 20 : 12}`;
    // An unknown period breaks the line
    const line = known.map((point, n) => `${n > 0 && known[n - 1].i === point.i - 1 ? 'L' : 'M'}${at(point)}`).join('');
    const isWhole = known.length === points.length;
    return (
        <svg aria-hidden viewBox="0 0 100 24" preserveAspectRatio="none" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round"
            className="hidden [@container(min-height:80px)]:block mt-auto h-[30%] max-h-20 min-h-0 w-full overflow-visible text-primary">
            {isWhole && <path d={`${line}V24H0Z`} fill="currentColor" stroke="none" opacity={0.1} />}
            <path d={line} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
            {/* A line of no length stays a round dot when the drawing is stretched */}
            <path stroke="var(--highlight)" d={`M${at(known[known.length - 1])}h0`} strokeWidth={6} vectorEffect="non-scaling-stroke" />
        </svg>
    );
};

export const KpiCard: FC<{ data: Extract<ProcessedData, { type: 'kpi' }>; widget: WidgetState; onExplain?: () => void }> = ({ data: { primaryValue, trend, goal }, widget, onExplain }) => {
    const pill = widget.shelves.values![0];
    const format = (value: number | null) => formatValue(value, pill.formatting, pill.aggregation);
    const compact = formatCompact(primaryValue.value, pill.formatting, pill.aggregation);

    const renderChange = ({ current, previous, change }: Trend) => {
        const difference = current.value - previous.value;
        const rise = widget.kpiSettings?.riseIs ?? (isRiseGood(pill.simpleName) ? 'good' : 'bad');
        const tone = difference === 0 || rise === 'neutral' ? 'text-muted-foreground'
            : (difference > 0) === (rise === 'good') ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400';
        // Wraps as one piece, so that a narrow card never cuts the period off
        const when = <span className="whitespace-nowrap">in {formatPeriod(current.period)}</span>;
        const period = formatPeriod(current.period);
        const direction = difference > 0 ? 'Up' : 'Down';
        const size = change === null ? 0 : Math.abs(change) * 100;
        const arrow = <span aria-hidden>{difference > 0 ? '▲' : '▼'}</span>;
        // From 0 there is no percentage, and above 1,000% one says nothing useful
        const fromStart = change === null || change > 10;
        const line = <>{difference === 0 ? <>No change {when}</> : fromStart ? (
                    <>{arrow} {direction} from {formatCompact(previous.value, pill.formatting, pill.aggregation)} {when}</>
                ) : (
                    <>
                        {arrow}<span className="sr-only">{direction}</span>
                        {' '}{size < 0.05 ? '<0.1%' : formatValue(size, { decimalPlaces: 1, suffix: '%' })} {when}
                    </>
                )}</>;
        const style = `text-xs font-medium leading-tight ${tone}`;
        const title = `${period}: ${format(current.value)}. ${formatPeriod(previous.period)}: ${format(previous.value)}.`;
        return onExplain && difference !== 0
            // The click must not count as one on the widget, which places a comment
            ? <button className={`${style} self-start text-left cursor-pointer rounded underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`} title={`${title} Click to see what is behind it.`} onClick={event => { event.stopPropagation(); onExplain(); }}>{line}<span className="sr-only">. Explain the change</span></button>
            : <p className={style} title={title}>{line}</p>;
    };

    return (
        <div className="h-full overflow-hidden [container-type:size]">
            <div className="flex h-full w-full flex-col px-3 pb-3">
                {/* Sized from the widget and the length of the number, so it always fits */}
                <p title={primaryValue.formatted} className={`font-display font-bold tabular-nums leading-[1.15] ${(primaryValue.value ?? 0) < 0 ? 'text-destructive [--rolling-color:var(--destructive)]' : 'text-foreground'}`}
                    style={{ fontSize: `clamp(1rem, min(${135 / Math.max(5, compact.length)}cqw, 38cqh), 4rem)` }}>
                    <span aria-hidden><RollingNumber text={compact} value={primaryValue.value} /></span><span className="sr-only">{primaryValue.formatted}</span>
                </p>
                {trend && renderChange(trend)}
                {goal && <p className="text-xs leading-tight text-muted-foreground tabular-nums" title={goal.title}>{goal.text}</p>}
                {trend && <Sparkline points={trend.points} />}
            </div>
        </div>
    );
};
