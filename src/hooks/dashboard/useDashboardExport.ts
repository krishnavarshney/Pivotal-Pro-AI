import { ControlFilterState, CrossFilterState, DashboardPage, DataContextProps, FieldType, Pill, ProcessedData, Story, ThemeConfig, WidgetState } from '../../utils/types';
import { Grid, toGrid } from '../../utils/widgetGrid';
import { processWidgetData } from '../../utils/dataProcessing/widgetProcessor';
import { notificationService } from '../../services/notificationService';

const MARGIN = 10;

const download = (content: BlobPart, type: string, name: string) => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([content], { type }));
    link.download = name;
    link.click();
    URL.revokeObjectURL(link.href);
};

const toFileName = (name: string) => name.replace(/[\\/:*?"<>|]/g, ' ').trim();

/** Plain numbers and dates, for other programs. Subtotals would be counted twice there. */
const toLines = ({ headers, columns, rows }: Grid): (string | number | null)[][] => {
    const names: string[] = [];
    if (headers.length === 1) names.push(...headers[0].map(({ label }) => String(label)));
    else {
        // The group above and the name below in one line
        const below = headers[1].map(({ label }) => String(label));
        for (const { label, colSpan, rowSpan } of headers[0]) {
            if (rowSpan > 1) names.push(String(label));
            else for (let i = 0; i < colSpan; i++) names.push(`${label} - ${below.shift()}`);
        }
    }
    return [names, ...rows.filter(({ type }) => type === 'data').map(({ cells }) => cells.map((value, i) => (columns[i].isDate && value !== null ? String(value) : value)))];
};

export const useDashboardExport = (
    activePage: DashboardPage | undefined,
    globalFilters: Pill[],
    crossFilter: CrossFilterState,
    controlFilters: ControlFilterState,
    dataContext: DataContextProps,
    findWidget: (id: string) => WidgetState | undefined,
    setLoadingState: (state: { isLoading: boolean; message: string }) => void,
) => {
    /** As the widget shows it */
    const calculate = (widget: WidgetState): ProcessedData => {
        const { rows, dataset } = dataContext.getWidgetDataset(widget);
        const dateFields = dataset?.fields.dimensions.filter(field => field.type === FieldType.DATETIME).map(field => field.name);
        return processWidgetData(rows, widget, globalFilters, crossFilter, dataContext.parameters, controlFilters, dateFields);
    };

    const exportPdf = async (widgets: WidgetState[], title: string) => {
        const [{ default: html2canvas }, { default: JsPDF }] = await Promise.all([import('html2canvas-pro'), import('jspdf')]);
        const pdf = new JsPDF('p', 'mm', 'a4');
        const pageHeight = pdf.internal.pageSize.getHeight();
        const pageWidth = pdf.internal.pageSize.getWidth();
        let y = 15;
        pdf.setFontSize(18);
        pdf.text(title, pageWidth / 2, MARGIN, { align: 'center' });
        for (const widget of widgets) {
            const element = document.getElementById(`widget-wrapper-${widget.id}`);
            if (!element) continue;
            const canvas = await html2canvas(element, { scale: 2, backgroundColor: getComputedStyle(document.body).backgroundColor });
            const scale = Math.min((pageWidth - 2 * MARGIN) / canvas.width, (pageHeight - 2 * MARGIN - 5) / canvas.height);
            const [width, height] = [canvas.width * scale, canvas.height * scale];
            if (y + height > pageHeight - MARGIN) {
                pdf.addPage();
                y = MARGIN;
            }
            pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', MARGIN, y, width, height);
            y += height + MARGIN / 2;
        }
        pdf.save(`${title}.pdf`);
    };

    const exportTables = async (widgets: WidgetState[], title: string, format: 'CSV' | 'XLSX') => {
        const tables = widgets.flatMap(widget => {
            const grid = toGrid(calculate(widget), widget);
            return grid ? [{ name: widget.title, grid }] : [];
        });
        if (tables.length === 0) throw new Error('These widgets have no data to export.');

        if (format === 'CSV') {
            const { default: Papa } = await import('papaparse');
            // One block per widget, because their columns differ
            const blocks = tables.map(({ name, grid }) => ({ name, text: Papa.unparse(toLines(grid), { escapeFormulae: true }) }));
            // The mark at the start makes Excel read accents correctly
            download(`\ufeff${tables.length === 1 ? blocks[0].text : blocks.map(({ name, text }) => `${Papa.unparse([[name]], { escapeFormulae: true })}\r\n${text}`).join('\r\n\r\n')}`, 'text/csv;charset=utf-8', `${title}.csv`);
            return;
        }
        const [XLSX, { toWorkbook }] = await Promise.all([import('@e965/xlsx'), import('../../utils/excel')]);
        XLSX.writeFile(toWorkbook(XLSX, tables), `${title}.xlsx`);
    };

    const exportStory = async (story: Story, themeConfig: ThemeConfig) => {
        setLoadingState({ isLoading: true, message: 'Making the PowerPoint file...' });
        try {
            const { toPowerPoint } = await import('../../utils/slides');
            const file = await toPowerPoint(story, {
                findWidget, calculate, theme: themeConfig,
                drawPicture: async (widget, data, theme, width, height) => (await import('../../components/charts/EChartsComponent')).drawPicture(widget, data as any, theme, width, height),
            });
            download(file, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', `${toFileName(story.title) || 'Story'}.pptx`);
            notificationService.success('The PowerPoint file is ready.');
        } catch (error) {
            notificationService.error(`Export failed. ${(error as Error).message}`);
        } finally {
            setLoadingState({ isLoading: false, message: '' });
        }
    };

    const exportWidgets = async (widgets: WidgetState[], format: 'PDF' | 'CSV' | 'XLSX') => {
        if (!activePage || widgets.length === 0) return;
        const title = toFileName(activePage.name) || 'Page';
        const visible = widgets.filter(widget => widget.displayMode !== 'section' && widget.displayMode !== 'control');
        setLoadingState({ isLoading: true, message: `Exporting as ${format}...` });
        try {
            await (format === 'PDF' ? exportPdf(widgets, title) : exportTables(visible, title, format));
            notificationService.success(`Exported as ${format}.`);
        } catch (error) {
            notificationService.error(`Export failed. ${(error as Error).message}`);
        } finally {
            setLoadingState({ isLoading: false, message: '' });
        }
    };

    return { exportWidgets, exportStory };
};
