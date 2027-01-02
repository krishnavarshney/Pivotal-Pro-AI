import type PptxGenJS from 'pptxgenjs';
import { getPalette } from './chartColors';
import { isHorizontalBar } from './chartShelves';
import { formatPeriod } from './dataProcessing/periods';
import { showValues } from './dataProcessing/calculations';
import { toNumberFormat } from './excel';
import { chartSurface, contrast } from './theme';
import { ChartType, ProcessedData, Story, StoryPage, ThemeConfig, WidgetState } from './types';
import { showCell, toGrid } from './widgetGrid';

interface Box { x: number; y: number; w: number; h: number }
type Slide = PptxGenJS.Slide;

export interface SlideTools {
    findWidget: (id: string) => WidgetState | undefined;
    calculate: (widget: WidgetState) => ProcessedData;
    /** Draws what PowerPoint has no chart for, as a picture */
    drawPicture: (widget: WidgetState, data: ProcessedData, theme: ThemeConfig, width: number, height: number) => Promise<string>;
    theme: ThemeConfig;
}

// Inches, on a slide of 13.33 by 7.5
const PAGE = { w: 13.33, h: 7.5 };
const EDGE = 0.6;
const BODY: Box = { x: EDGE, y: 1.4, w: PAGE.w - 2 * EDGE, h: PAGE.h - 1.4 - EDGE };
const TEXT = '334155';
const MUTED = '4A5568';
const LINE = 'E2E8F0';
const FONT = 'Calibri';
const MAX_ROWS = 16;
const MAX_COLUMNS = 10;
const ROW_HEIGHT = 0.32;
/** More than this is easier to read as the picture of the screen */
const MAX_POINTS = 60;
const MAX_SERIES = 12;

const bare = (hex: string) => hex.replace('#', '').toUpperCase();
/** Slides are white, whatever the app looks like. */
const lightTheme = (theme: ThemeConfig): ThemeConfig => {
    const light: ThemeConfig = { ...theme, mode: 'light' };
    return chartSurface(light).mode === 'light' ? light : { ...light, name: 'pivotal-pro' };
};

/** The few marks the notes know: headings, lists and bold. */
export const toTextRuns = (text: string, size: number): PptxGenJS.TextProps[] => text.replace(/<br\s*\/?>/g, '\n').split('\n').flatMap(line => {
    if (line.trim() === '') return [];
    const heading = /^(#{1,3})\s+/.exec(line);
    const bullet = /^\s*[-*]\s+/.exec(line);
    const number = /^\s*\d+\.\s+/.exec(line);
    const content = line.slice((heading ?? bullet ?? number)?.[0].length ?? 0).replace(/__(.*?)__/g, '$1').replace(/==(.*?)==/g, '$1');
    const parts = content.split(/\*\*(.*?)\*\*/);
    const filled = parts.flatMap((part, i) => (part === '' ? [] : [{ part, isBold: i % 2 === 1 }]));
    return filled.map(({ part, isBold }, i): PptxGenJS.TextProps => ({
        text: part,
        options: {
            fontSize: heading ? size + 8 - 2 * heading[1].length : size, bold: isBold || Boolean(heading),
            ...(i === 0 && bullet && { bullet: true }), ...(i === 0 && number && { bullet: { type: 'number' as const } }),
            ...(i === filled.length - 1 && { breakLine: true }),
        },
    }));
});

const addNote = (slide: Slide, text: string, box: Box) => slide.addText(text, { ...box, y: box.y + box.h - 0.3, h: 0.3, fontFace: FONT, fontSize: 10, color: MUTED, margin: 0 });

const NATIVE: Partial<Record<ChartType, 'bar' | 'line' | 'area' | 'doughnut'>> = { [ChartType.BAR]: 'bar', [ChartType.LINE]: 'line', [ChartType.AREA]: 'area', [ChartType.PIE]: 'doughnut' };

const canBeNative = (widget: WidgetState, data: Extract<ProcessedData, { type: 'chart' }>) => Boolean(NATIVE[widget.chartType]) && data.goal === undefined
    && data.labels.length > 0 && data.labels.length <= MAX_POINTS && data.datasets.length <= MAX_SERIES
    // A ring cannot show what is below 0
    && (widget.chartType !== ChartType.PIE || data.datasets[0].data.every((value: any) => !(value < 0)));

const addNativeChart = (slide: Slide, saved: WidgetState, data: Extract<ProcessedData, { type: 'chart' }>, theme: ThemeConfig, box: Box) => {
    const widget = showValues(saved);
    const kind = NATIVE[widget.chartType]!;
    const isRing = kind === 'doughnut';
    const isHorizontal = isHorizontalBar(widget, Boolean(data.hasDates));
    const isStacked = (widget.isStacked ?? kind === 'area') && data.datasets.length > 1;
    const datasets = isRing ? data.datasets.slice(0, 1) : data.datasets;
    const labels = data.labels.map(label => (data.hasDates ? formatPeriod(label) : String(label)));
    // PowerPoint starts at the bottom, the screen at the top
    const inOrder = <T,>(list: T[]) => (isHorizontal ? [...list].reverse() : list);
    const format = toNumberFormat(toGrid(data, saved)!.columns[1]);
    const colours = getPalette(widget.colorPalette, theme).map(bare);
    // PowerPoint has one colour for all the labels of a ring, so the one that reads best on its hardest slice
    const worst = (text: string) => Math.min(...labels.map((_label, i) => contrast(`#${text}`, `#${colours[i % colours.length]}`)));
    const onRing = worst('FFFFFF') >= worst('000000') ? 'FFFFFF' : '000000';
    slide.addChart(kind as PptxGenJS.CHART_NAME, datasets.map(({ label, data: values }) => ({ name: label, labels: inOrder(labels), values: inOrder(values as number[]) })), {
        ...box, altText: widget.title,
        chartColors: isRing ? labels.map((_label, i) => colours[i % colours.length]) : datasets.map((_dataset, i) => colours[i % colours.length]),
        showLegend: isRing || datasets.length > 1, legendPos: 'b', legendFontFace: FONT, legendFontSize: 11, legendColor: TEXT,
        ...(isRing ? { holeSize: 57, showPercent: true, showValue: false, showLabel: false, dataLabelColor: onRing, dataLabelFontSize: 11, dataBorder: { pt: 1, color: 'FFFFFF' } } : {
            barDir: isHorizontal ? 'bar' : 'col', barGapWidthPct: 40, ...(kind !== 'line' && { barGrouping: isStacked ? 'stacked' : kind === 'bar' ? 'clustered' : 'standard' }),
            catAxisLabelFontFace: FONT, catAxisLabelFontSize: 11, catAxisLabelColor: MUTED, valAxisLabelFontFace: FONT, valAxisLabelFontSize: 11, valAxisLabelColor: MUTED,
            valAxisLabelFormatCode: format, dataLabelFormatCode: format, showValue: Boolean(widget.chartSettings?.showLabels), dataLabelFontSize: 10, dataLabelColor: TEXT,
            valGridLine: { color: LINE, size: 0.75 }, catGridLine: { style: 'none' }, valAxisLineShow: false,
            ...(kind === 'line' && { lineSize: 2.25, lineDataSymbol: labels.length === 1 ? 'circle' : 'none', displayBlanksAs: data.hasDates ? 'gap' : 'span' }),
            ...(kind === 'area' && { chartColorsOpacity: 60 }),
        }),
    });
};

const addTable = (slide: Slide, widget: WidgetState, data: ProcessedData, box: Box) => {
    const grid = toGrid(data, widget)!;
    const room = Math.max(1, Math.min(MAX_ROWS, Math.floor((box.h - 0.35) / ROW_HEIGHT) - grid.headers.length));
    const isWide = grid.columns.length > MAX_COLUMNS;
    const columns = grid.columns.slice(0, MAX_COLUMNS);
    const total = grid.rows.length > room ? grid.rows.filter(({ type }) => type === 'grandtotal') : [];
    const rows = grid.rows.length > room ? [...grid.rows.slice(0, room - total.length), ...total] : grid.rows;
    const border: PptxGenJS.BorderProps[] = [{ type: 'none' }, { type: 'none' }, { type: 'solid', pt: 0.75, color: LINE }, { type: 'none' }];
    const base: PptxGenJS.TableCellProps = { fontFace: FONT, fontSize: 11, color: TEXT, border: border as any, valign: 'middle', margin: [0.03, 0.08, 0.03, 0.08] };
    // Cut off columns would leave group headers wider than the table
    const headers = isWide && grid.headers.length > 1 ? [] : grid.headers.map(row => row.slice(0, MAX_COLUMNS));
    slide.addTable([
        ...headers.map((row, r) => row.map(({ label, colSpan, rowSpan }, c) => ({
            text: String(label), options: { ...base, bold: true, color: MUTED, colspan: colSpan, rowspan: rowSpan, align: (colSpan > 1 ? 'center' : r === 0 && !columns[c].isNumber ? 'left' : 'right') as PptxGenJS.HAlign },
        }))),
        ...rows.map(({ type, cells }) => columns.map((column, c) => ({
            text: showCell(cells[c], column), options: { ...base, bold: type !== 'data', align: (column.isNumber ? 'right' : 'left') as PptxGenJS.HAlign, ...(type === 'grandtotal' && { fill: { color: 'F1F5F9' } }) },
        }))),
    ], { x: box.x, y: box.y, w: box.w, rowH: ROW_HEIGHT });
    const cut = [grid.rows.length > rows.length && `${rows.length} of ${grid.rows.length.toLocaleString()} rows`, isWide && `${MAX_COLUMNS} of ${grid.columns.length} columns`].filter(Boolean);
    if (cut.length > 0) addNote(slide, `Showing ${cut.join(' and ')}`, box);
};

const addWidget = async (slide: Slide, widget: WidgetState | undefined, tools: SlideTools, box: Box) => {
    const say = (text: string) => slide.addText(text, { ...box, fontFace: FONT, fontSize: 14, color: MUTED, align: 'center', valign: 'middle' });
    if (!widget) return void say('This widget is gone.');
    const data = tools.calculate(widget);
    if (data.type === 'nodata') return void say(data.message);
    if (data.type === 'kpi') {
        const { primaryValue, trend, goal } = data;
        const percent = trend?.change != null && `${trend.change > 0 ? 'Up' : trend.change < 0 ? 'Down' : 'No change'}${trend.change === 0 ? '' : ` ${(Math.abs(trend.change) * 100).toFixed(1)}%`} in ${formatPeriod(trend.current.period)}`;
        slide.addText([
            { text: primaryValue.formatted, options: { fontSize: box.h > 3 ? 60 : 36, bold: true, color: TEXT, breakLine: true } },
            ...[percent, goal?.text].filter((text): text is string => Boolean(text)).map(text => ({ text, options: { fontSize: 16, color: MUTED, breakLine: true } })),
        ], { ...box, fontFace: FONT, align: 'center', valign: 'middle' });
        return;
    }
    if (data.type === 'table' || data.type === 'heatmap') return addTable(slide, widget, data, box);
    if (data.type === 'chart' && canBeNative(widget, data)) return addNativeChart(slide, widget, data, tools.theme, box);
    slide.addImage({ ...box, data: await tools.drawPicture(showValues(widget), data, tools.theme, Math.round(box.w * 96), Math.round(box.h * 96)), altText: widget.title });
};

const addTitle = (slide: Slide, text: string) => slide.addText(text, { x: EDGE, y: 0.45, w: PAGE.w - 2 * EDGE, h: 0.7, fontFace: FONT, fontSize: 28, bold: true, color: TEXT, margin: 0, fit: 'shrink' });
const sizeFor = (text: string) => (text.length > 1200 ? 11 : text.length > 600 ? 13 : 16);

const addPage = async (slide: Slide, page: StoryPage, tools: SlideTools) => {
    const text = page.annotation ?? '';
    const accent = bare(getPalette(undefined, tools.theme)[0]);
    const addText = (box: Box, size = sizeFor(text)) => { if (text.trim()) slide.addText(toTextRuns(text, size), { ...box, fontFace: FONT, color: TEXT, valign: 'top', margin: 0, paraSpaceAfter: 6, fit: 'shrink' }); };
    if (page.presenterNotes) slide.addNotes(page.presenterNotes);
    switch (page.type) {
        case 'title':
            slide.addText(page.title ?? '', { x: 1, y: 2, w: PAGE.w - 2, h: 1.6, fontFace: FONT, fontSize: 48, bold: true, color: accent, align: 'center', valign: 'bottom', fit: 'shrink' });
            if (page.subtitle) slide.addText(page.subtitle, { x: 1, y: 3.7, w: PAGE.w - 2, h: 0.8, fontFace: FONT, fontSize: 24, color: TEXT, align: 'center', valign: 'top' });
            if (text.trim()) slide.addText(toTextRuns(text, 16), { x: 2, y: 4.7, w: PAGE.w - 4, h: 2.2, fontFace: FONT, color: MUTED, align: 'center', valign: 'top' });
            return;
        case 'text':
            addTitle(slide, page.title ?? '');
            return addText(BODY, Math.max(14, sizeFor(text)));
        case 'insight': {
            const widget = tools.findWidget(page.widgetId ?? '');
            addTitle(slide, page.title || widget?.title || '');
            if (!text.trim()) return addWidget(slide, widget, tools, BODY);
            const side = 3.8;
            const gap = 0.4;
            const isTextRight = page.insightLayout === 'right';
            addText({ ...BODY, w: side, x: isTextRight ? BODY.x + BODY.w - side : BODY.x });
            return addWidget(slide, widget, tools, { ...BODY, w: BODY.w - side - gap, x: isTextRight ? BODY.x : BODY.x + side + gap });
        }
        case 'layout': {
            addTitle(slide, page.title ?? '');
            const ids = page.widgetIds ?? [];
            const places = page.layoutConfig?.lg ?? [];
            const across = Math.ceil(Math.sqrt(ids.length));
            const down = Math.ceil(ids.length / (across || 1));
            const isPlaced = ids.every(id => places.some(({ i }) => i === id));
            const height = Math.max(1, ...places.map(({ y, h }) => y + h));
            for (const [n, id] of ids.entries()) {
                const place = places.find(({ i }) => i === id);
                const [x, y, w, h] = isPlaced && place ? [place.x / 24, place.y / height, place.w / 24, place.h / height] : [(n % across) / across, Math.floor(n / across) / down, 1 / across, 1 / down];
                const box = { x: BODY.x + x * BODY.w + 0.08, y: BODY.y + y * BODY.h + 0.08, w: w * BODY.w - 0.16, h: h * BODY.h - 0.16 };
                const widget = tools.findWidget(id);
                slide.addText(widget?.title ?? '', { ...box, h: 0.3, fontFace: FONT, fontSize: 12, bold: true, color: TEXT, margin: 0 });
                await addWidget(slide, widget, tools, { ...box, y: box.y + 0.35, h: Math.max(0.5, box.h - 0.35) });
            }
        }
    }
};

/**
 * pptxgenjs repeats the settings of a paragraph before every part of it. The format allows them once, at the start:
 * a repeat takes the bullet away, and a strict reader may refuse the file.
 */
export const keepFirstSettings = (xml: string): string => xml.replace(/<a:p>.*?<\/a:p>/gs, paragraph => {
    let count = 0;
    return paragraph.replace(/<a:pPr\b[^>]*?(?:\/>|>.*?<\/a:pPr>)/gs, settings => (count++ === 0 ? settings : ''));
});

/** A PowerPoint file with a slide for each page of the story. Its text and charts can be edited there. */
export const toPowerPoint = async (story: Story, given: SlideTools): Promise<Uint8Array<ArrayBuffer>> => {
    const [{ default: Pptx }, { default: JSZip }] = await Promise.all([import('pptxgenjs'), import('jszip')]);
    const deck = new Pptx();
    deck.layout = 'LAYOUT_WIDE';
    deck.title = story.title;
    const tools = { ...given, theme: lightTheme(given.theme) };
    for (const page of story.pages) await addPage(deck.addSlide(), page, tools);
    const file = await JSZip.loadAsync(await deck.write({ outputType: 'uint8array' }) as Uint8Array);
    for (const { name } of file.file(/^ppt\/slides\/slide\d+\.xml$/)) file.file(name, keepFirstSettings(await file.file(name)!.async('string')));
    return file.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }) as Promise<Uint8Array<ArrayBuffer>>;
};
