import { FC, useEffect, useMemo, useRef, useState } from 'react';
import { Responsive } from 'react-grid-layout';
import { DataHeader } from '../components/common/DataHeader';
import { DataProcessor } from '../components/common/DataProcessor';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { Button } from '../components/ui/Button';
import { useDashboard } from '../contexts/DashboardProvider';
import { formatPeriod, toPeriod } from '../utils/dataProcessing/periods';
import { DataSummary, suggestPage, summarize } from '../utils/dataSummary';
import { DashboardContext, DashboardContextProps, DashboardPage, DataSource } from '../utils/types';
import { GRID } from './DashboardView';

const count = (amount: number, word: string) => `${amount.toLocaleString()} ${word}${amount === 1 ? '' : 's'}`;
const showDay = (date: string) => formatPeriod(toPeriod(date, 'day'));

const describe = ({ rows, columns, emptyCells, dates: [date] }: DataSummary): string => {
    const share = (emptyCells / (rows * columns)) * 100;
    const range = date && (showDay(date.from) === showDay(date.to) ? `on ${showDay(date.from)}` : `from ${showDay(date.from)} to ${showDay(date.to)}`);
    return [
        count(rows, 'row'),
        count(columns, 'column'),
        date && `${date.field} ${range}`,
        rows > 0 && (emptyCells ? `${count(emptyCells, 'empty cell')} (${share < 0.1 ? 'under 0.1' : share.toLocaleString(undefined, { maximumFractionDigits: 1 })}%)` : 'no empty cells'),
    ].filter(Boolean).join(' · ');
};

const nothing = () => {};
/** A new page starts without the filters of the page that is open now, so the preview does too. */
const UNTOUCHED: Partial<DashboardContextProps> = { globalFilters: [], crossFilter: null, controlFilters: {}, activePage: undefined, setWidgetPerformance: nothing };

const PagePreview: FC<{ page: Pick<DashboardPage, 'widgets' | 'layouts'> }> = ({ page: { widgets, layouts } }) => {
    const dashboard = useDashboard();
    const container = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(0);
    useEffect(() => {
        const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
        observer.observe(container.current!);
        return () => observer.disconnect();
    }, []);
    return (
        <DashboardContext.Provider value={{ ...dashboard, ...UNTOUCHED }}>
            <p className="sr-only">It shows {widgets.map(widget => widget.title).join('; ')}.</p>
            <div inert ref={container}>
                {/* A chart that is drawn before the width is known keeps the wrong size, so WidthProvider does not fit here */}
                {width > 0 && (
                    <Responsive {...GRID} width={width} layouts={layouts} isDraggable={false} isResizable={false}>
                        {widgets.map(widget => (
                            <div key={widget.id} className="glass-panel rounded-xl flex flex-col overflow-hidden">
                                <h5 className="flex items-center h-[52px] flex-shrink-0 px-3 border-b border-border/50 text-sm font-semibold"><span className="truncate">{widget.title}</span></h5>
                                <div className="flex-grow min-h-0"><ErrorBoundary><DataProcessor widget={widget} /></ErrorBoundary></div>
                            </div>
                        ))}
                    </Responsive>
                )}
            </div>
        </DashboardContext.Provider>
    );
};

const Summary: FC<{ source: DataSource }> = ({ source }) => {
    const { setView, setActiveDataset, addNewPage, fillPage, activePage, dashboardDefaults, datasets } = useDashboard();
    const summary = useMemo(() => summarize(source), [source]);
    const page = useMemo(() => {
        const suggested = suggestPage(source);
        return { ...suggested, widgets: suggested.widgets.map(widget => ({ ...widget, colorPalette: dashboardDefaults.colorPalette })) };
    }, [source, dashboardDefaults.colorPalette]);
    const joined = datasets.find(dataset => dataset.sources.some(({ id }) => id === source.id))?.sources.filter(({ id }) => id !== source.id) ?? [];

    // Coming from an empty page, that page gets the charts. One with filters would not show what the preview does.
    const emptyPage = activePage && activePage.widgets.length === 0 && activePage.globalFilters.length === 0 ? activePage : null;

    /** Whatever comes next is about this source */
    const goOn = (next: () => void) => () => {
        setActiveDataset(source.id);
        next();
    };

    return (
        <div className="h-full flex flex-col bg-background">
            <DataHeader />
            <div className="flex-grow min-h-0 overflow-y-auto p-4 sm:p-6 space-y-8">
                <div>
                    <h3 className="text-2xl font-semibold tracking-tight break-words">{source.name}</h3>
                    <p className="mt-1 text-foreground">{describe(summary)}</p>
                </div>
                <section>
                    <h4 className="text-lg font-semibold">Worth a look</h4>
                    {summary.notes.length > 0 ? (
                        <>
                            <ul className="mt-2 list-disc pl-5 space-y-1 text-sm break-words">{summary.notes.map(note => <li key={note}>{note}</li>)}</ul>
                            <Button variant="outline" size="sm" className="mt-3" onClick={() => setView('studio', { sourceId: source.id })}>Clean and edit</Button>
                        </>
                    ) : <p className="mt-2 text-sm text-muted-foreground">{summary.rows > 0 ? 'Nothing odd found.' : 'There are no rows to check.'}</p>}
                </section>
                <section>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <h4 className="text-lg font-semibold">Suggested page</h4>
                        <div className="flex flex-wrap gap-2">
                            {page.widgets.length > 0 && (emptyPage
                                ? <Button onClick={goOn(() => fillPage(emptyPage.id, page))}>Fill the open page</Button>
                                : <Button onClick={goOn(() => addNewPage(page))}>Create this page</Button>)}
                            <Button variant="outline" onClick={goOn(() => setView('templates'))}>Use a template</Button>
                            <Button variant="outline" onClick={goOn(() => (emptyPage ? setView('dashboard') : addNewPage()))}>Start with an empty page</Button>
                        </div>
                    </div>
                    {joined.length > 0 && <p className="mt-2 text-sm text-muted-foreground">These charts use the rows as joined with {joined.map(({ name }) => name).join(', ')}, so totals can differ from the file.</p>}
                    {page.widgets.length > 0 ? <div className="mt-3 -mx-2.5"><PagePreview page={page} /></div> : <p className="mt-2 text-sm text-muted-foreground">There are no rows to draw.</p>}
                </section>
            </div>
        </div>
    );
};

const LoadFailure: FC<{ source: DataSource }> = ({ source }) => {
    const { setView } = useDashboard();
    return (
        <div className="h-full flex flex-col bg-background">
            <DataHeader />
            <div className="flex-grow min-h-0 overflow-y-auto p-4 sm:p-6">
                <h3 className="text-2xl font-semibold tracking-tight break-words">{source.name}</h3>
                <p role="alert" className="mt-1 text-destructive">The rows of this source could not be loaded.</p>
                <p className="mt-2 text-sm text-muted-foreground">
                    {source.type === 'api' ? 'Refresh it under Sources, or check that the API still answers.' : 'Reload this browser tab to try again. If it keeps failing, delete the source and add the file again.'}
                </p>
                <Button variant="outline" size="sm" className="mt-3" onClick={() => setView('datasources')}>Go to Sources</Button>
            </div>
        </div>
    );
};

export const DataSummaryView: FC = () => {
    const { transformedSources, studioSourceId, activeSourceId } = useDashboard();
    const source = transformedSources.get(studioSourceId ?? '') ?? transformedSources.get(activeSourceId ?? '');
    if (!source) return null;
    return source.status === 'error' && source.data.length === 0 ? <LoadFailure source={source} /> : <Summary source={source} />;
};
