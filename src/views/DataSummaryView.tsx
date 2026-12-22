import { FC, useMemo } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { Responsive, WidthProvider } from 'react-grid-layout';
import { DataProcessor } from '../components/common/DataProcessor';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { ViewHeader } from '../components/common/ViewHeader';
import { Button } from '../components/ui/Button';
import { useDashboard } from '../contexts/DashboardProvider';
import { formatPeriod, toPeriod } from '../utils/dataProcessing/periods';
import { DataSummary, suggestPage, summarize } from '../utils/dataSummary';
import { DashboardContext, DashboardContextProps, DashboardPage, DataSource } from '../utils/types';
import { GRID } from './DashboardView';

const Grid = WidthProvider(Responsive);

const count = (amount: number, word: string) => `${amount.toLocaleString()} ${word}${amount === 1 ? '' : 's'}`;
const showDay = (date: string) => formatPeriod(toPeriod(date, 'day'));

const describe = ({ rows, columns, emptyCells, dates: [date] }: DataSummary): string => {
    const share = (emptyCells / (rows * columns)) * 100;
    const range = date && (showDay(date.from) === showDay(date.to) ? `on ${showDay(date.from)}` : `from ${showDay(date.from)} to ${showDay(date.to)}`);
    return [
        count(rows, 'row'),
        count(columns, 'column'),
        date && `${date.field} ${range}`,
        emptyCells ? `${count(emptyCells, 'empty cell')} (${share < 0.1 ? 'under 0.1' : share.toLocaleString(undefined, { maximumFractionDigits: 1 })}%)` : 'no empty cells',
    ].filter(Boolean).join(' · ');
};

const nothing = () => {};
/** A new page starts without the filters of the page that is open now, so the preview does too. */
const UNTOUCHED: Partial<DashboardContextProps> = { globalFilters: [], crossFilter: null, controlFilters: {}, activePage: undefined, setWidgetPerformance: nothing };

const PagePreview: FC<{ page: Pick<DashboardPage, 'widgets' | 'layouts'> }> = ({ page: { widgets, layouts } }) => {
    const dashboard = useDashboard();
    return (
        <DashboardContext.Provider value={{ ...dashboard, ...UNTOUCHED }}>
            <p className="sr-only">It shows {widgets.map(widget => widget.title).join('; ')}.</p>
            <div inert>
                {/* A chart that is drawn before the width is known keeps the wrong size */}
                <Grid {...GRID} measureBeforeMount layouts={layouts} isDraggable={false} isResizable={false}>
                    {widgets.map(widget => (
                        <div key={widget.id} className="glass-panel rounded-xl flex flex-col overflow-hidden">
                            <h4 className="flex items-center h-[52px] flex-shrink-0 px-3 border-b border-border/50 text-sm font-semibold"><span className="truncate">{widget.title}</span></h4>
                            <div className="flex-grow min-h-0"><ErrorBoundary><DataProcessor widget={widget} /></ErrorBoundary></div>
                        </div>
                    ))}
                </Grid>
            </div>
        </DashboardContext.Provider>
    );
};

const Summary: FC<{ source: DataSource }> = ({ source }) => {
    const { setView, setActiveDataset, addNewPage, dashboardDefaults, datasets } = useDashboard();
    const summary = useMemo(() => summarize(source), [source]);
    const page = useMemo(() => {
        const suggested = suggestPage(source);
        return { ...suggested, widgets: suggested.widgets.map(widget => ({ ...widget, colorPalette: dashboardDefaults.colorPalette })) };
    }, [source, dashboardDefaults.colorPalette]);
    const joined = datasets.find(dataset => dataset.sources.some(({ id }) => id === source.id))?.sources.filter(({ id }) => id !== source.id) ?? [];

    /** Whatever comes next is about this source */
    const goOn = (next: () => void) => () => {
        setActiveDataset(source.id);
        next();
    };

    return (
        <div className="h-full flex flex-col bg-background">
            <ViewHeader icon={<FileSpreadsheet size={24} />} title={source.name} />
            <div className="flex-grow min-h-0 overflow-y-auto p-4 sm:p-6 space-y-8">
                <p className="text-foreground">{describe(summary)}</p>
                <section>
                    <h3 className="text-lg font-semibold">Worth a look</h3>
                    {summary.notes.length > 0 ? (
                        <>
                            <ul className="mt-2 list-disc pl-5 space-y-1 text-sm break-words">{summary.notes.map(note => <li key={note}>{note}</li>)}</ul>
                            <Button variant="outline" size="sm" className="mt-3" onClick={() => setView('studio', { sourceId: source.id })}>Clean and edit</Button>
                        </>
                    ) : <p className="mt-2 text-sm text-muted-foreground">Nothing odd found.</p>}
                </section>
                <section>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <h3 className="text-lg font-semibold">Suggested page</h3>
                        <div className="flex flex-wrap gap-2">
                            {page.widgets.length > 0 && <Button onClick={goOn(() => addNewPage(page))}>Create this page</Button>}
                            <Button variant="outline" onClick={goOn(() => setView('templates'))}>Use a template</Button>
                            <Button variant="outline" onClick={goOn(() => addNewPage())}>Start with an empty page</Button>
                        </div>
                    </div>
                    {joined.length > 0 && <p className="mt-2 text-sm text-muted-foreground">These charts use the rows as joined with {joined.map(({ name }) => name).join(', ')}.</p>}
                    {page.widgets.length > 0 ? <div className="mt-3 -mx-2.5"><PagePreview page={page} /></div> : <p className="mt-2 text-sm text-muted-foreground">There are no rows to draw.</p>}
                </section>
            </div>
        </div>
    );
};

export const DataSummaryView: FC = () => {
    const { transformedSources, studioSourceId, activeDataset } = useDashboard();
    const source = transformedSources.get(studioSourceId ?? '') ?? activeDataset?.sources[0];
    return source ? <Summary source={source} /> : <p className="p-6 text-muted-foreground">There is no data yet.</p>;
};
