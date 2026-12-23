import { Template, FieldType, ChartType, AggregationType } from './types';

/**
 * One series gets the first colour, which goes with the theme's accent. Groups after it get clearly different hues.
 * Checked for red-green colour blindness (neighbours, and the first four in any pair) and for 3:1 on the card.
 * Except in Executive, a hue keeps its place between light and dark. Check again before changing a colour or the order.
 */
const THEME_CHART_COLORS: Record<string, { light: string[]; dark: string[] }> = {
    'pivotal-pro': {
        light: ['#00908a', '#c76115', '#2971c6', '#973723', '#709e58', '#9d2b56', '#ba8b0e'],
        dark: ['#25a59f', '#e77b10', '#3281d9', '#a55540', '#7eab36', '#ca548d', '#7f670c'],
    },
    graphite: {
        light: ['#3f3f46', '#a65622', '#4a92fe', '#ee5491', '#9b210f', '#b88c01', '#139999'],
        dark: ['#d4d4d8', '#c0640f', '#3c87fd', '#f66298', '#ae4c41', '#c1942a', '#20a5a5'],
    },
    // Blue by day and gold by night, like its accent
    executive: {
        light: ['#345a9c', '#945422', '#0b9294', '#b68500', '#db5897', '#913527', '#6e9b55'],
        dark: ['#c4922e', '#0e95fa', '#aa5511', '#41b3a8', '#ac564a', '#87a95d', '#b84372'],
    },
};

export const COLOR_PALETTES: Record<string, { colors: string[] }> = {
    // Follows the theme, see THEME_CHART_COLORS
    'Pivotal Pro': { colors: [] },
    Vibrant: {
        colors: ['#ef4444', '#f59e0b', '#16a34a', '#3b82f6', '#8b5cf6', '#d946ef', '#14b8a6'],
    },
    Ocean: {
        colors: ['#0369a1', '#06b6d4', '#059669', '#3b82f6', '#4338ca', '#0891b2', '#047857'],
    },
    Forest: {
        colors: ['#166534', '#ca8a04', '#c2410c', '#15803d', '#a16207', '#9a3412', '#14532d'],
    },
     Corporate: {
        colors: ['#334155', '#64748b', '#4338ca', '#7e22ce', '#312e81', '#4a044e', '#0f172a'],
    },
};

/** The palette saved as "Pivotal Pro" has always been the default, and is the one that follows the theme. */
export const paletteLabel = (name: string) => (name === 'Pivotal Pro' ? 'Match theme' : name);

export const getPalette = (name: string | undefined, isDark: boolean, themeName: string): string[] => {
    const chosen = COLOR_PALETTES[name ?? '']?.colors;
    if (chosen?.length) return chosen;
    return (THEME_CHART_COLORS[themeName] ?? THEME_CHART_COLORS['pivotal-pro'])[isDark ? 'dark' : 'light'];
};

/** What the app calls each type of field. */
export const FIELD_TYPE_NAMES: Record<FieldType, string> = {
    [FieldType.DIMENSION]: 'Category', [FieldType.MEASURE]: 'Number', [FieldType.DATETIME]: 'Date',
};

export const THEME_DEFINITIONS = [
    { id: 'pivotal-pro', name: 'Pivotal Pro' },
    { id: 'graphite', name: 'Graphite' },
    { id: 'executive', name: 'Executive' },
];


export const DASHBOARD_TEMPLATES: Template[] = [
    {
        id: 'blank',
        name: 'Blank canvas',
        description: 'An empty page to build yourself.',
        page: {},
        requiredFields: []
    },
    {
        id: 'sales_review',
        name: 'Weekly sales review',
        description: 'Total sales and profit, sales over time and by region, profit by category, and tables of customers and products.',
        requiredFields: [
            { id: 'date', displayName: 'Order date', description: 'A date column for time series analysis.', required: true, type: FieldType.DATETIME },
            { id: 'sales', displayName: 'Sales amount', description: 'The primary revenue or sales metric.', required: true, type: FieldType.MEASURE },
            { id: 'profit', displayName: 'Profit amount', description: 'The primary profit metric.', required: true, type: FieldType.MEASURE },
            { id: 'region', displayName: 'Region', description: 'A geographical dimension like State or Region.', required: true, type: FieldType.DIMENSION },
            { id: 'category', displayName: 'Product category', description: 'A dimension for product categories.', required: true, type: FieldType.DIMENSION },
            { id: 'customer_name', displayName: 'Customer name', description: 'The name of the customer.', required: true, type: FieldType.DIMENSION },
            { id: 'product_name', displayName: 'Product name', description: 'The name of the product.', required: true, type: FieldType.DIMENSION },
        ],
        page: {
            name: 'Weekly sales review',
            widgets: [
                { id: 'sr_w1', title: 'Total sales', chartType: ChartType.KPI, displayMode: 'chart', shelves: { columns: [], rows: [], filters: [], values: [{id:'sr_p1', name:'{{sales}}', aggregation: AggregationType.SUM, type: FieldType.MEASURE, simpleName:'Sales'}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'sr_w2', title: 'Total profit', chartType: ChartType.KPI, displayMode: 'chart', shelves: { columns: [], rows: [], filters: [], values: [{id:'sr_p2', name:'{{profit}}', aggregation: AggregationType.SUM, type: FieldType.MEASURE, simpleName:'Profit'}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'sr_w3', title: 'Sales trend', chartType: ChartType.AREA, displayMode: 'chart', shelves: { columns: [], rows: [{id:'sr_p3', name:'{{date}}', type: FieldType.DATETIME, simpleName:'Date', aggregation: AggregationType.COUNT}], filters: [], values: [{id:'sr_p4', name:'{{sales}}', aggregation: AggregationType.SUM, type: FieldType.MEASURE, simpleName:'Sales'}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'sr_w4', title: 'Sales by Region', chartType: ChartType.BAR, displayMode: 'chart', shelves: { columns: [], rows: [{id:'sr_p5', name:'{{region}}', type: FieldType.DIMENSION, simpleName:'Region', aggregation: AggregationType.COUNT}], filters: [], values: [{id:'sr_p6', name:'{{sales}}', aggregation: AggregationType.SUM, type: FieldType.MEASURE, simpleName:'Sales'}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'sr_w5', title: 'Profit by Category', chartType: ChartType.BAR, displayMode: 'chart', shelves: { columns: [], rows: [{id:'sr_p7', name:'{{category}}', type: FieldType.DIMENSION, simpleName:'Category', aggregation: AggregationType.COUNT}], filters: [], values: [{id:'sr_p8', name:'{{profit}}', aggregation: AggregationType.SUM, type: FieldType.MEASURE, simpleName:'Profit'}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'sr_w6', title: 'Customers by Sales', sort: [{ fieldName: '{{sales}}', order: 'desc' }], chartType: ChartType.TABLE, displayMode: 'table', shelves: { columns: [], rows: [{id:'sr_p9', name:'{{customer_name}}', type: FieldType.DIMENSION, simpleName:'Customer Name', aggregation: AggregationType.COUNT}], filters: [], values: [{id:'sr_p10', name:'{{sales}}', aggregation: AggregationType.SUM, type: FieldType.MEASURE, simpleName:'Sales'}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'sr_w7', title: 'Product performance', chartType: ChartType.TABLE, displayMode: 'table', shelves: { columns: [], rows: [{id:'sr_p11', name:'{{product_name}}', type: FieldType.DIMENSION, simpleName:'Product Name', aggregation: AggregationType.COUNT}], filters: [], values: [{id:'sr_p12', name:'{{sales}}', aggregation: AggregationType.SUM, type: FieldType.MEASURE, simpleName:'Sales'}, {id:'sr_p13', name:'{{profit}}', aggregation: AggregationType.SUM, type: FieldType.MEASURE, simpleName:'Profit'}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
            ],
            layouts: {
                lg: [
                    { i: 'sr_w1', x: 0, y: 0, w: 4, h: 4 }, { i: 'sr_w2', x: 4, y: 0, w: 4, h: 4 },
                    { i: 'sr_w3', x: 8, y: 0, w: 16, h: 8 }, { i: 'sr_w4', x: 0, y: 4, w: 8, h: 8 },
                    { i: 'sr_w5', x: 0, y: 12, w: 8, h: 8 }, { i: 'sr_w6', x: 8, y: 8, w: 16, h: 12 },
                    { i: 'sr_w7', x: 0, y: 20, w: 24, h: 12 },
                ]
            }
        }
    },
    {
        id: 'marketing_perf',
        name: 'Marketing campaign ROI',
        description: 'Spend and revenue by campaign, conversions over time, impressions against clicks, and campaign and daily tables.',
        requiredFields: [
            { id: 'date', displayName: 'Date', description: 'A date field for tracking performance over time.', required: true, type: FieldType.DATETIME },
            { id: 'campaign', displayName: 'Campaign name', description: 'The name of the marketing campaign.', required: true, type: FieldType.DIMENSION },
            { id: 'impressions', displayName: 'Impressions', description: 'Number of times content was displayed.', required: true, type: FieldType.MEASURE },
            { id: 'clicks', displayName: 'Clicks', description: 'Number of clicks on the campaign.', required: true, type: FieldType.MEASURE },
            { id: 'conversions', displayName: 'Conversions', description: 'Number of successful conversions.', required: true, type: FieldType.MEASURE },
            { id: 'cost', displayName: 'Cost', description: 'Total cost of the campaign.', required: true, type: FieldType.MEASURE },
            { id: 'revenue', displayName: 'Revenue', description: 'Total revenue generated from the campaign.', required: true, type: FieldType.MEASURE },
        ],
        page: {
            name: 'Marketing performance',
            widgets: [
                { id: 'mp_w1', title: 'Total spend', chartType: ChartType.KPI, displayMode: 'chart', shelves: { columns: [], rows: [], filters: [], values: [{id:'mp_p1', name:'{{cost}}', simpleName:'Cost', type:FieldType.MEASURE, aggregation:AggregationType.SUM}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'mp_w2', title: 'Total revenue', chartType: ChartType.KPI, displayMode: 'chart', shelves: { columns: [], rows: [], filters: [], values: [{id:'mp_p2', name:'{{revenue}}', simpleName:'Revenue', type:FieldType.MEASURE, aggregation:AggregationType.SUM}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'mp_w3', title: 'Revenue vs Cost by Campaign', chartType: ChartType.BAR, displayMode: 'chart', shelves: { columns: [], rows: [{id:'mp_p3', name:'{{campaign}}', simpleName:'Campaign', type:FieldType.DIMENSION, aggregation:AggregationType.COUNT}], filters: [], values: [{id:'mp_p4', name:'{{revenue}}', simpleName:'Revenue', type:FieldType.MEASURE, aggregation:AggregationType.SUM}, {id:'mp_p5', name:'{{cost}}', simpleName:'Cost', type:FieldType.MEASURE, aggregation:AggregationType.SUM}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'mp_w4', title: 'Conversions over time', chartType: ChartType.LINE, displayMode: 'chart', shelves: { columns: [], rows: [{id:'mp_p6', name:'{{date}}', simpleName:'Date', type:FieldType.DATETIME, aggregation:AggregationType.COUNT}], filters: [], values: [{id:'mp_p7', name:'{{conversions}}', simpleName:'Conversions', type:FieldType.MEASURE, aggregation:AggregationType.SUM}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'mp_w5', title: 'Impressions vs. Clicks', chartType: ChartType.SCATTER, displayMode: 'chart', shelves: { columns: [{id:'mp_p8', name:'{{impressions}}', simpleName:'Impressions', type:FieldType.MEASURE, aggregation:AggregationType.SUM}], rows: [{id:'mp_p9', name:'{{clicks}}', simpleName:'Clicks', type:FieldType.MEASURE, aggregation:AggregationType.SUM}], filters: [], values: [], category: [{id:'mp_p10', name:'{{campaign}}', simpleName:'Campaign', type:FieldType.DIMENSION, aggregation:AggregationType.COUNT}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'mp_w6', title: 'Campaign performance', chartType: ChartType.TABLE, displayMode: 'table', shelves: { columns: [], rows: [{id:'mp_p11', name:'{{campaign}}', simpleName:'Campaign', type:FieldType.DIMENSION, aggregation:AggregationType.COUNT}], filters: [], values: [{id:'mp_p12', name:'{{impressions}}', simpleName:'Impressions', type:FieldType.MEASURE, aggregation:AggregationType.SUM}, {id:'mp_p13', name:'{{clicks}}', simpleName:'Clicks', type:FieldType.MEASURE, aggregation:AggregationType.SUM}, {id:'mp_p14', name:'{{conversions}}', simpleName:'Conversions', type:FieldType.MEASURE, aggregation:AggregationType.SUM}, {id:'mp_p15', name:'{{cost}}', simpleName:'Cost', type:FieldType.MEASURE, aggregation:AggregationType.SUM}, {id:'mp_p16', name:'{{revenue}}', simpleName:'Revenue', type:FieldType.MEASURE, aggregation:AggregationType.SUM}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'mp_w7', title: 'Daily performance', chartType: ChartType.TABLE, displayMode: 'table', shelves: { columns: [], rows: [{id:'mp_p17', name:'{{date}}', simpleName:'Date', type:FieldType.DATETIME, aggregation:AggregationType.COUNT}], filters: [], values: [{id:'mp_p18', name:'{{impressions}}', simpleName:'Impressions', type:FieldType.MEASURE, aggregation:AggregationType.SUM}, {id:'mp_p19', name:'{{clicks}}', simpleName:'Clicks', type:FieldType.MEASURE, aggregation:AggregationType.SUM}, {id:'mp_p20', name:'{{cost}}', simpleName:'Cost', type:FieldType.MEASURE, aggregation:AggregationType.SUM}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
            ],
            layouts: {
                lg: [
                    { i: 'mp_w1', x: 0, y: 0, w: 6, h: 4 }, { i: 'mp_w2', x: 6, y: 0, w: 6, h: 4 },
                    { i: 'mp_w4', x: 12, y: 0, w: 12, h: 8 }, { i: 'mp_w3', x: 0, y: 4, w: 12, h: 8 },
                    { i: 'mp_w5', x: 12, y: 8, w: 12, h: 8 }, { i: 'mp_w6', x: 0, y: 12, w: 12, h: 12 },
                    { i: 'mp_w7', x: 12, y: 16, w: 12, h: 8 }
                ]
            }
        }
    },
    {
        id: 'finance_health',
        name: 'Financial health overview',
        description: 'Amounts by account, as a table and over time.',
        requiredFields: [
            { id: 'date', displayName: 'Date', description: 'A date column for monthly or quarterly analysis.', required: true, type: FieldType.DATETIME },
            { id: 'account', displayName: 'Account/category', description: 'The financial account or category (e.g., Revenue, COGS).', required: true, type: FieldType.DIMENSION },
            { id: 'amount', displayName: 'Amount', description: 'The financial value for each transaction.', required: true, type: FieldType.MEASURE },
        ],
        page: {
            name: 'Financial health',
             widgets: [
                { id: 'fh_w1', title: 'Financial summary', chartType: ChartType.TABLE, displayMode: 'table', shelves: { columns: [], rows: [{id:'fh_p1', name:'{{account}}', simpleName:'Account', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT}], filters: [], values: [{id:'fh_p2', name:'{{amount}}', simpleName:'Amount', type: FieldType.MEASURE, aggregation: AggregationType.SUM}]} , subtotalSettings: { rows: false, columns: false, grandTotal: true }},
                { id: 'fh_w2', title: 'Financials over time', chartType: ChartType.BAR, displayMode: 'chart', shelves: { columns: [{id:'fh_p4', name:'{{account}}', simpleName:'Account', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT}], rows: [{id:'fh_p3', name:'{{date}}', simpleName:'Date', type: FieldType.DATETIME, aggregation: AggregationType.COUNT}], filters: [], values: [{id:'fh_p5', name:'{{amount}}', simpleName:'Amount', type: FieldType.MEASURE, aggregation: AggregationType.SUM}]} , subtotalSettings: { rows: false, columns: false, grandTotal: true }},
            ],
            layouts: {
                lg: [
                    { i: 'fh_w1', x: 0, y: 0, w: 8, h: 12 },
                    { i: 'fh_w2', x: 8, y: 0, w: 16, h: 12 },
                ]
            }
        }
    },
    {
        id: 'operations_kpi',
        name: 'Operations KPIs',
        description: 'Ticket count and average satisfaction score, tickets over time, by priority and by agent, and a list of tickets.',
        requiredFields: [
            { id: 'ticket_id', displayName: 'Ticket ID', description: 'Unique identifier for each ticket.', required: true, type: FieldType.DIMENSION },
            { id: 'creation_date', displayName: 'Creation date', description: 'The date a support ticket was created.', required: true, type: FieldType.DATETIME },
            { id: 'agent_name', displayName: 'Agent name', description: 'The name of the support agent.', required: true, type: FieldType.DIMENSION },
            { id: 'status', displayName: 'Status', description: 'Current status of the ticket (e.g. Open, Closed).', required: true, type: FieldType.DIMENSION },
            { id: 'priority', displayName: 'Priority', description: 'Priority level of the ticket (e.g. High, Low).', required: true, type: FieldType.DIMENSION },
            { id: 'csat_score', displayName: 'CSAT score', description: 'Customer satisfaction score (1-5).', required: true, type: FieldType.MEASURE },
        ],
        page: {
            name: 'Operations KPIs',
            widgets: [
                { id: 'ok_w1', title: 'Total tickets', chartType: ChartType.KPI, displayMode: 'chart', shelves: { columns: [], rows: [], filters: [], values: [{ id: 'ok_p1', name: '{{ticket_id}}', simpleName: 'Ticket ID', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'ok_w2', title: 'Average CSAT', chartType: ChartType.KPI, displayMode: 'chart', shelves: { columns: [], rows: [], filters: [], values: [{ id: 'ok_p2', name: '{{csat_score}}', simpleName: 'CSAT Score', type: FieldType.MEASURE, aggregation: AggregationType.AVERAGE }] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'ok_w3', title: 'Tickets created over time', chartType: ChartType.LINE, displayMode: 'chart', shelves: { columns: [], rows: [{ id: 'ok_p3', name: '{{creation_date}}', simpleName: 'Creation Date', type: FieldType.DATETIME, aggregation: AggregationType.COUNT }], filters: [], values: [{ id: 'ok_p4', name: '{{ticket_id}}', simpleName: 'Ticket ID', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'ok_w4', title: 'Tickets by Priority', chartType: ChartType.PIE, displayMode: 'chart', shelves: { columns: [], rows: [{ id: 'ok_p5', name: '{{priority}}', simpleName: 'Priority', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }], filters: [], values: [{ id: 'ok_p6', name: '{{ticket_id}}', simpleName: 'Ticket ID', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'ok_w5', title: 'Tickets per Agent', chartType: ChartType.BAR, displayMode: 'chart', shelves: { columns: [], rows: [{ id: 'ok_p7', name: '{{agent_name}}', simpleName: 'Agent Name', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }], filters: [], values: [{ id: 'ok_p8', name: '{{ticket_id}}', simpleName: 'Ticket ID', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'ok_w6', title: 'Recent tickets', chartType: ChartType.TABLE, displayMode: 'table', shelves: { columns: [], rows: [{ id: 'ok_p9', name: '{{creation_date}}', simpleName: 'Creation Date', type: FieldType.DATETIME, aggregation: AggregationType.COUNT }, { id: 'ok_p10', name: '{{agent_name}}', simpleName: 'Agent Name', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }, { id: 'ok_p11', name: '{{priority}}', simpleName: 'Priority', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }, { id: 'ok_p12', name: '{{status}}', simpleName: 'Status', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }], filters: [], values: [] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'ok_w7', title: 'Agent performance', chartType: ChartType.TABLE, displayMode: 'table', shelves: { columns: [], rows: [{ id: 'ok_p13', name: '{{agent_name}}', simpleName: 'Agent Name', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }], filters: [], values: [{ id: 'ok_p14', name: '{{ticket_id}}', simpleName: 'Ticket ID', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }, { id: 'ok_p15', name: '{{csat_score}}', simpleName: 'CSAT Score', type: FieldType.MEASURE, aggregation: AggregationType.AVERAGE }] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
            ],
            layouts: {
                lg: [
                    { i: 'ok_w1', x: 0, y: 0, w: 6, h: 4 }, { i: 'ok_w2', x: 6, y: 0, w: 6, h: 4 },
                    { i: 'ok_w3', x: 12, y: 0, w: 12, h: 8 }, { i: 'ok_w4', x: 0, y: 4, w: 6, h: 8 },
                    { i: 'ok_w5', x: 6, y: 4, w: 6, h: 8 }, { i: 'ok_w7', x: 0, y: 12, w: 12, h: 10 },
                    { i: 'ok_w6', x: 12, y: 8, w: 12, h: 14 }
                ]
            }
        }
    },
    {
        id: 'hr_analytics',
        name: 'HR analytics',
        description: 'Headcount by department and gender, hires over time, average salary, and an employee list.',
        requiredFields: [
            { id: 'employee_id', displayName: 'Employee ID', description: 'Unique identifier for each employee.', required: true, type: FieldType.DIMENSION },
            { id: 'department', displayName: 'Department', description: 'The employee\'s department.', required: true, type: FieldType.DIMENSION },
            { id: 'start_date', displayName: 'Start date', description: 'The date the employee was hired.', required: true, type: FieldType.DATETIME },
            { id: 'gender', displayName: 'Gender', description: 'The employee\'s gender.', required: true, type: FieldType.DIMENSION },
            { id: 'salary', displayName: 'Salary', description: 'The employee\'s annual salary.', required: true, type: FieldType.MEASURE },
        ],
        page: {
            name: 'HR analytics',
            widgets: [
                { id: 'hr_w1', title: 'Total headcount', chartType: ChartType.KPI, displayMode: 'chart', shelves: { columns: [], rows: [], filters: [], values: [{ id: 'hr_p1', name: '{{employee_id}}', simpleName: 'Employee ID', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'hr_w2', title: 'Average salary', chartType: ChartType.KPI, displayMode: 'chart', shelves: { columns: [], rows: [], filters: [], values: [{ id: 'hr_p2', name: '{{salary}}', simpleName: 'Salary', type: FieldType.MEASURE, aggregation: AggregationType.AVERAGE }] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'hr_w3', title: 'Headcount by Department', chartType: ChartType.BAR, displayMode: 'chart', shelves: { columns: [], rows: [{ id: 'hr_p3', name: '{{department}}', simpleName: 'Department', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }], filters: [], values: [{ id: 'hr_p4', name: '{{employee_id}}', simpleName: 'Employee ID', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'hr_w4', title: 'Gender diversity', chartType: ChartType.PIE, displayMode: 'chart', shelves: { columns: [], rows: [{ id: 'hr_p5', name: '{{gender}}', simpleName: 'Gender', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }], filters: [], values: [{ id: 'hr_p6', name: '{{employee_id}}', simpleName: 'Employee ID', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'hr_w5', title: 'Hires over time', chartType: ChartType.LINE, displayMode: 'chart', shelves: { columns: [], rows: [{ id: 'hr_p7', name: '{{start_date}}', simpleName: 'Start Date', type: FieldType.DATETIME, aggregation: AggregationType.COUNT }], filters: [], values: [{ id: 'hr_p8', name: '{{employee_id}}', simpleName: 'Employee ID', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'hr_w6', title: 'Employee list', chartType: ChartType.TABLE, displayMode: 'table', shelves: { columns: [], rows: [{ id: 'hr_p9', name: '{{employee_id}}', simpleName: 'Employee ID', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }, { id: 'hr_p10', name: '{{department}}', simpleName: 'Department', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }, { id: 'hr_p11', name: '{{start_date}}', simpleName: 'Start Date', type: FieldType.DATETIME, aggregation: AggregationType.COUNT }], filters: [], values: [] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'hr_w7', title: 'Department salary overview', chartType: ChartType.TABLE, displayMode: 'table', shelves: { columns: [], rows: [{ id: 'hr_p12', name: '{{department}}', simpleName: 'Department', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }], filters: [], values: [{ id: 'hr_p13', name: '{{employee_id}}', simpleName: 'Employee ID', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }, { id: 'hr_p14', name: '{{salary}}', simpleName: 'Salary', type: FieldType.MEASURE, aggregation: AggregationType.AVERAGE }] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
            ],
            layouts: {
                lg: [
                    { i: 'hr_w1', x: 0, y: 0, w: 6, h: 4 }, { i: 'hr_w2', x: 6, y: 0, w: 6, h: 4 },
                    { i: 'hr_w5', x: 12, y: 0, w: 12, h: 8 }, { i: 'hr_w3', x: 0, y: 4, w: 12, h: 8 },
                    { i: 'hr_w4', x: 12, y: 8, w: 12, h: 8 }, { i: 'hr_w7', x: 0, y: 12, w: 12, h: 10 },
                    { i: 'hr_w6', x: 12, y: 16, w: 12, h: 10 }
                ]
            }
        }
    }
];