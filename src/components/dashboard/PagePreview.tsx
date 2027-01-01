import { FC, useEffect, useRef, useState } from 'react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { showValues } from '../../utils/dataProcessing/calculations';
import { formatCompact } from '../../utils/dataProcessing/formatting';
import { processWidgetData } from '../../utils/dataProcessing/widgetProcessor';
import { DashboardContextProps, DashboardPage, FieldType, ThemeConfig, WidgetState } from '../../utils/types';
import { showCell, toGrid } from '../../utils/widgetGrid';

type Picture = { image: string } | { number: string } | { table: { text: string; isNumber: boolean }[][] } | { words: string };
interface Drawn { rows: unknown; filters: unknown; theme: ThemeConfig; picture: Picture }

/** As wide as a page on a laptop, so that the charts have their usual proportions */
const PAGE_WIDTH = 1200;
const COLUMNS = 24;
const ROW = 40;
const GAP = 10;
/** Above this many rows one widget takes long enough to hold up the list */
const MANY_ROWS = 300_000;

// Widgets and rows are never changed in place, so what was drawn for them stays right
const drawn = new WeakMap<WidgetState, Drawn>();
let line: Promise<unknown> = Promise.resolve();
const pause = () => new Promise<void>(resolve => (window.requestIdleCallback ? window.requestIdleCallback(() => resolve(), { timeout: 500 }) : setTimeout(resolve, 50)));

const draw = async (widget: WidgetState, page: Pick<DashboardPage, 'globalFilters'>, { getWidgetDataset, parameters, themeConfig }: DashboardContextProps, width: number, height: number): Promise<Picture> => {
    if (widget.displayMode === 'section' || widget.displayMode === 'control') return { words: widget.title };
    const { rows, dataset, missing } = getWidgetDataset(widget);
    if (missing.length > 0 || rows.length === 0 || rows.length > MANY_ROWS) return { words: widget.title };
    const dates = dataset?.fields.dimensions.filter(field => field.type === FieldType.DATETIME).map(field => field.name);
    const data = processWidgetData(rows, widget, page.globalFilters ?? [], null, parameters, {}, dates);
    const shown = showValues(widget);
    if (data.type === 'kpi') return { number: formatCompact(data.primaryValue.value, widget.shelves.values?.[0]?.formatting, widget.shelves.values?.[0]?.aggregation) };
    if (data.type === 'chart' || data.type === 'sankey') return { image: (await import('../charts/EChartsComponent')).drawPreview(shown, data, themeConfig, width, height) };
    const grid = toGrid(data, shown);
    if (!grid) return { words: widget.title };
    const rest = Math.ceil(height / 40);
    return {
        table: [
            grid.headers.at(-1)!.map(({ label }) => ({ text: String(label), isNumber: false })),
            ...grid.rows.slice(0, rest).map(({ cells }) => cells.map((value, i) => ({ text: showCell(value, grid.columns[i]), isNumber: grid.columns[i].isNumber }))),
        ].map(cells => cells.slice(0, 6)),
    };
};

/** One widget drawn once, without tooltips or clicks. */
export const WidgetPreview: FC<{ widget: WidgetState; page: Pick<DashboardPage, 'globalFilters'>; isSeen: boolean; width: number; height: number }> = ({ widget, page, isSeen, width, height }) => {
    const dashboard = useDashboard();
    const { rows } = dashboard.getWidgetDataset(widget);
    const { themeConfig } = dashboard;
    const known = drawn.get(widget);
    const isFresh = known && known.rows === rows && known.filters === page.globalFilters && known.theme === themeConfig;
    const [, redraw] = useState(0);

    useEffect(() => {
        if (!isSeen || isFresh) return;
        let isWanted = true;
        // One after the other, each when the browser has nothing else to do
        line = line.then(async () => {
            await pause();
            if (!isWanted) return;
            const picture = await draw(widget, page, dashboard, width, height).catch((): Picture => ({ words: widget.title }));
            drawn.set(widget, { rows, filters: page.globalFilters, theme: themeConfig, picture });
            if (isWanted) redraw(count => count + 1);
        });
        return () => { isWanted = false; };
        // The rest of the dashboard changes often and does not change the picture
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isSeen, isFresh, widget, rows, page.globalFilters, themeConfig, width, height]);

    const picture = isFresh ? known.picture : undefined;
    if (!picture) return null;
    if ('image' in picture) return <img src={picture.image} alt="" className="h-full w-full" />;
    if ('number' in picture) return <p className="truncate px-5 font-display text-6xl font-bold">{picture.number}</p>;
    if ('words' in picture) return null;
    return (
        <table className="w-full text-left text-lg"><tbody>
            {picture.table.map((cells, i) => <tr key={i} className="border-b border-border">{cells.map(({ text, isNumber }, j) => <td key={j} className={`max-w-48 truncate px-4 py-1.5 ${isNumber ? 'text-right tabular-nums' : ''} ${i === 0 ? 'text-muted-foreground' : ''}`}>{text}</td>)}</tr>)}
        </tbody></table>
    );
};

/** The top of a page with its real numbers, at the size of a card. */
export const PagePreview: FC<{ page: DashboardPage }> = ({ page }) => {
    const box = useRef<HTMLDivElement>(null);
    const [scale, setScale] = useState(0);
    const [isSeen, setIsSeen] = useState(false);

    useEffect(() => {
        const element = box.current!;
        const size = new ResizeObserver(() => setScale(element.clientWidth / PAGE_WIDTH));
        const sight = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setIsSeen(true); sight.disconnect(); } });
        size.observe(element);
        sight.observe(element);
        return () => { size.disconnect(); sight.disconnect(); };
    }, []);

    const places = page.layouts?.lg ?? Object.values(page.layouts ?? {})[0] ?? [];
    const column = (PAGE_WIDTH - GAP) / COLUMNS;
    return (
        <div ref={box} aria-hidden className="relative h-full w-full overflow-hidden">
            {page.widgets.length === 0 ? <p className="flex h-full items-center justify-center text-xs text-muted-foreground">Empty page</p> : (
                <div className="absolute left-0 top-0 origin-top-left" style={{ width: PAGE_WIDTH, transform: `scale(${scale})` }}>
                    {scale > 0 && page.widgets.map(widget => {
                        const place = places.find(({ i }) => i === widget.id);
                        // What starts below the edge of the card is not seen
                        if (!place || place.y * ROW * scale > (box.current?.clientHeight ?? 0)) return null;
                        const [width, height] = [place.w * column - GAP, place.h * ROW - GAP];
                        return (
                            <div key={widget.id} className="absolute flex flex-col overflow-hidden rounded-xl border border-border bg-card" style={{ left: GAP + place.x * column, top: GAP + place.y * ROW, width, height }}>
                                <p className="flex-shrink-0 truncate px-5 py-3 text-lg font-semibold">{widget.title}</p>
                                <div className="min-h-0 flex-1"><WidgetPreview widget={widget} page={page} isSeen={isSeen} width={width} height={height - 54} /></div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};
