import { ControlFilterState, CrossFilterState, DashboardPage, DataContextProps, Pill, ProcessedData, WidgetState } from '../../utils/types';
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

/** One row per line of the widget, with readable column names. */
const toRows = (data: ProcessedData): Record<string, any>[] => {
    if (data.type === 'table') {
        const labels = new Map(data.headerRows.flat().map(header => [header.key, header.label]));
        const nameOf = (key: string) => {
            const [measure, ...column] = key.split('|');
            return column.length > 0 ? `${measure.split('.').pop()} - ${column.join(' - ')}` : labels.get(key) || key;
        };
        return data.rows.filter(row => row.type === 'data').map(row => Object.fromEntries(data.columnOrder.map(key => [nameOf(key), row.values[key]])));
    }
    if (data.type === 'kpi') return [{ [data.primaryValue.label]: data.primaryValue.value }];
    if (data.type === 'heatmap') {
        return data.rowLabels.map((label, r) => ({ category: label, ...Object.fromEntries(data.colLabels.map((column, c) => [column, data.data[r][c]])) }));
    }
    if (data.type === 'sankey') return data.links;
    if (data.type !== 'chart') return [];
    const points = data.datasets.flatMap(ds => (ds.data[0] && 'x' in Object(ds.data[0]) ? ds.data : []));
    if (points.length > 0) return points.map(({ x, y, category }) => ({ category, x, y }));
    if (data.labels.length === 0) return (data.datasets[0]?.data || []).map(({ name, value }) => ({ category: name, value }));
    return data.labels.map((label, i) => {
        const row: Record<string, any> = { category: label };
        for (const ds of data.datasets) {
            const value = ds.data[i];
            if (value && typeof value === 'object') Object.assign(row, value);
            else row[ds.label] = value;
        }
        return row;
    });
};

export const useDashboardExport = (
    activePage: DashboardPage | undefined,
    globalFilters: Pill[],
    crossFilter: CrossFilterState,
    controlFilters: ControlFilterState,
    dataContext: DataContextProps,
    setLoadingState: (state: { isLoading: boolean; message: string }) => void,
) => {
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
        const tables = widgets.map(widget => ({
            name: widget.title,
            rows: toRows(processWidgetData(dataContext.getWidgetDataset(widget).rows, widget, globalFilters, crossFilter, dataContext.parameters, controlFilters)),
        })).filter(table => table.rows.length > 0);
        if (tables.length === 0) throw new Error('These widgets have no data to export.');

        if (format === 'CSV') {
            const { default: Papa } = await import('papaparse');
            // One block per widget, because their columns differ
            const blocks = tables.map(({ name, rows }) => `${Papa.unparse([[name]])}\r\n${Papa.unparse(rows, { escapeFormulae: true })}`);
            // The mark at the start makes Excel read accents correctly
            download(`\ufeff${tables.length === 1 ? Papa.unparse(tables[0].rows, { escapeFormulae: true }) : blocks.join('\r\n\r\n')}`, 'text/csv;charset=utf-8', `${title}.csv`);
            return;
        }
        const XLSX = await import('xlsx');
        const workbook = XLSX.utils.book_new();
        tables.forEach(({ name, rows }, i) => {
            // Excel allows 31 characters, no []:*?/\ and no repeated names
            const sheetName = `${i + 1} ${name.replace(/[[\]:*?/\\]/g, ' ')}`.slice(0, 31);
            XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), sheetName);
        });
        XLSX.writeFile(workbook, `${title}.xlsx`);
    };

    const exportWidgets = async (widgets: WidgetState[], format: 'PDF' | 'CSV' | 'XLSX') => {
        if (!activePage || widgets.length === 0) return;
        const title = activePage.name.replace(/[\\/:*?"<>|]/g, ' ').trim() || 'Dashboard';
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

    return { exportWidgets };
};
