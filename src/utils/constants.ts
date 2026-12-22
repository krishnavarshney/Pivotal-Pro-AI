import { Template, FieldType, ChartType, AggregationType } from './types';

export const COLOR_PALETTES = {
    'Pivotal Pro': {
        colors: ['#4A47E5', '#00A8B5', '#F7B801', '#E54F6D', '#7A54C7', '#34D399', '#F97316'],
        bgColors: ['rgba(74, 71, 229, 0.6)', 'rgba(0, 168, 181, 0.6)', 'rgba(247, 184, 1, 0.6)', 'rgba(229, 79, 109, 0.6)', 'rgba(122, 84, 199, 0.6)', 'rgba(52, 211, 153, 0.6)', 'rgba(249, 115, 22, 0.6)'],
    },
    Vibrant: {
        colors: ['#ef4444', '#f59e0b', '#16a34a', '#3b82f6', '#8b5cf6', '#d946ef', '#14b8a6'],
        bgColors: ['rgba(239, 68, 68, 0.6)', 'rgba(245, 158, 11, 0.6)', 'rgba(22, 163, 74, 0.6)', 'rgba(59, 130, 246, 0.6)', 'rgba(139, 92, 246, 0.6)', 'rgba(217, 70, 239, 0.6)', 'rgba(20, 184, 166, 0.6)'],
    },
    Ocean: {
        colors: ['#0369a1', '#06b6d4', '#059669', '#3b82f6', '#4338ca', '#0891b2', '#047857'],
        bgColors: ['rgba(3, 105, 161, 0.6)', 'rgba(6, 182, 212, 0.6)', 'rgba(5, 150, 105, 0.6)', 'rgba(59, 130, 246, 0.6)', 'rgba(67, 56, 202, 0.6)', 'rgba(8, 145, 178, 0.6)', 'rgba(4, 120, 87, 0.6)'],
    },
    Forest: {
        colors: ['#166534', '#ca8a04', '#c2410c', '#15803d', '#a16207', '#9a3412', '#14532d'],
        bgColors: ['rgba(22, 101, 52, 0.6)', 'rgba(202, 138, 4, 0.6)', 'rgba(194, 65, 12, 0.6)', 'rgba(21, 128, 61, 0.6)', 'rgba(161, 98, 7, 0.6)', 'rgba(154, 52, 18, 0.6)', 'rgba(20, 83, 45, 0.6)'],
    },
     Corporate: {
        colors: ['#334155', '#64748b', '#4338ca', '#7e22ce', '#312e81', '#4a044e', '#0f172a'],
        bgColors: ['rgba(51, 65, 85, 0.6)', 'rgba(100, 116, 139, 0.6)', 'rgba(67, 56, 202, 0.6)', 'rgba(126, 34, 206, 0.6)', 'rgba(49, 46, 129, 0.6)', 'rgba(74, 4, 78, 0.6)', 'rgba(15, 23, 42, 0.6)'],
    },
};

export const THEME_DEFINITIONS = [
    { id: 'pivotal-pro', name: 'Pivotal Pro' },
    { id: 'graphite', name: 'Graphite' },
    { id: 'executive', name: 'Executive' },
    { id: 'bauhaus', name: 'Bauhaus' },
    { id: 'neobrutalist', name: 'Neobrutalist' },
    { id: 'evergreen', name: 'Evergreen' },
    { id: 'synthwave', name: 'Synthwave' },
    { id: 'playful', name: 'Playful' },
    { id: 'terracotta', name: 'Terracotta' },
    { id: 'amethyst', name: 'Amethyst' },
    { id: 'sakura', name: 'Sakura' },
    { id: 'geist-minimal', name: 'Geist Minimal' },
    { id: 'industrial', name: 'Industrial' },
];


export const DASHBOARD_TEMPLATES: Template[] = [
    {
        id: 'blank',
        name: 'Blank Canvas',
        description: 'Start with a clean slate and build your dashboard from scratch.',
        category: 'General',
        page: {},
        requiredFields: [],
        difficulty: 'Beginner',
        rating: 4.5,
        downloads: 10200,
        tags: ["Blank", "Custom"],
        includedWidgets: [],
        setupTime: "1 min"
    },
    {
        id: 'sales_review',
        name: 'Weekly Sales Review',
        description: 'Comprehensive sales performance tracking with KPIs, trends, and team metrics.',
        category: 'Sales',
        requiredFields: [
            { id: 'date', displayName: 'Order Date', description: 'A date column for time series analysis.', required: true, type: FieldType.DATETIME },
            { id: 'sales', displayName: 'Sales Amount', description: 'The primary revenue or sales metric.', required: true, type: FieldType.MEASURE },
            { id: 'profit', displayName: 'Profit Amount', description: 'The primary profit metric.', required: true, type: FieldType.MEASURE },
            { id: 'region', displayName: 'Region', description: 'A geographical dimension like State or Region.', required: true, type: FieldType.DIMENSION },
            { id: 'category', displayName: 'Product Category', description: 'A dimension for product categories.', required: true, type: FieldType.DIMENSION },
            { id: 'customer_name', displayName: 'Customer Name', description: 'The name of the customer.', required: true, type: FieldType.DIMENSION },
            { id: 'product_name', displayName: 'Product Name', description: 'The name of the product.', required: true, type: FieldType.DIMENSION },
        ],
        page: {
            name: 'Weekly Sales Review',
            widgets: [
                { id: 'sr_w1', title: 'Total Sales', chartType: ChartType.KPI, displayMode: 'chart', shelves: { columns: [], rows: [], filters: [], values: [{id:'sr_p1', name:'{{sales}}', aggregation: AggregationType.SUM, type: FieldType.MEASURE, simpleName:'Sales'}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'sr_w2', title: 'Total Profit', chartType: ChartType.KPI, displayMode: 'chart', shelves: { columns: [], rows: [], filters: [], values: [{id:'sr_p2', name:'{{profit}}', aggregation: AggregationType.SUM, type: FieldType.MEASURE, simpleName:'Profit'}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'sr_w3', title: 'Sales Trend', chartType: ChartType.AREA, displayMode: 'chart', shelves: { columns: [], rows: [{id:'sr_p3', name:'{{date}}', type: FieldType.DATETIME, simpleName:'Date', aggregation: AggregationType.COUNT}], filters: [], values: [{id:'sr_p4', name:'{{sales}}', aggregation: AggregationType.SUM, type: FieldType.MEASURE, simpleName:'Sales'}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'sr_w4', title: 'Sales by Region', chartType: ChartType.BAR, displayMode: 'chart', shelves: { columns: [], rows: [{id:'sr_p5', name:'{{region}}', type: FieldType.DIMENSION, simpleName:'Region', aggregation: AggregationType.COUNT}], filters: [], values: [{id:'sr_p6', name:'{{sales}}', aggregation: AggregationType.SUM, type: FieldType.MEASURE, simpleName:'Sales'}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'sr_w5', title: 'Profit by Category', chartType: ChartType.BAR, displayMode: 'chart', shelves: { columns: [], rows: [{id:'sr_p7', name:'{{category}}', type: FieldType.DIMENSION, simpleName:'Category', aggregation: AggregationType.COUNT}], filters: [], values: [{id:'sr_p8', name:'{{profit}}', aggregation: AggregationType.SUM, type: FieldType.MEASURE, simpleName:'Profit'}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'sr_w6', title: 'Customers by Sales', sort: [{ fieldName: '{{sales}}', order: 'desc' }], chartType: ChartType.TABLE, displayMode: 'table', shelves: { columns: [], rows: [{id:'sr_p9', name:'{{customer_name}}', type: FieldType.DIMENSION, simpleName:'Customer Name', aggregation: AggregationType.COUNT}], filters: [], values: [{id:'sr_p10', name:'{{sales}}', aggregation: AggregationType.SUM, type: FieldType.MEASURE, simpleName:'Sales'}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'sr_w7', title: 'Product Performance', chartType: ChartType.TABLE, displayMode: 'table', shelves: { columns: [], rows: [{id:'sr_p11', name:'{{product_name}}', type: FieldType.DIMENSION, simpleName:'Product Name', aggregation: AggregationType.COUNT}], filters: [], values: [{id:'sr_p12', name:'{{sales}}', aggregation: AggregationType.SUM, type: FieldType.MEASURE, simpleName:'Sales'}, {id:'sr_p13', name:'{{profit}}', aggregation: AggregationType.SUM, type: FieldType.MEASURE, simpleName:'Profit'}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
            ],
            layouts: {
                lg: [
                    { i: 'sr_w1', x: 0, y: 0, w: 4, h: 4 }, { i: 'sr_w2', x: 4, y: 0, w: 4, h: 4 },
                    { i: 'sr_w3', x: 8, y: 0, w: 16, h: 8 }, { i: 'sr_w4', x: 0, y: 4, w: 8, h: 8 },
                    { i: 'sr_w5', x: 0, y: 12, w: 8, h: 8 }, { i: 'sr_w6', x: 8, y: 8, w: 16, h: 12 },
                    { i: 'sr_w7', x: 0, y: 20, w: 24, h: 12 },
                ]
            }
        },
        difficulty: 'Intermediate',
        rating: 4.8,
        downloads: 1247,
        tags: ["Revenue", "Performance", "Weekly"],
        includedWidgets: ["Revenue Trend", "Sales by Product", "Top Performers", "+4 more"],
        setupTime: "5 min"
    },
    {
        id: 'marketing_perf',
        name: 'Marketing Campaign ROI',
        description: 'Track campaign performance, customer acquisition costs, and conversion rates.',
        category: 'Marketing',
        requiredFields: [
            { id: 'date', displayName: 'Date', description: 'A date field for tracking performance over time.', required: true, type: FieldType.DATETIME },
            { id: 'campaign', displayName: 'Campaign Name', description: 'The name of the marketing campaign.', required: true, type: FieldType.DIMENSION },
            { id: 'impressions', displayName: 'Impressions', description: 'Number of times content was displayed.', required: true, type: FieldType.MEASURE },
            { id: 'clicks', displayName: 'Clicks', description: 'Number of clicks on the campaign.', required: true, type: FieldType.MEASURE },
            { id: 'conversions', displayName: 'Conversions', description: 'Number of successful conversions.', required: true, type: FieldType.MEASURE },
            { id: 'cost', displayName: 'Cost', description: 'Total cost of the campaign.', required: true, type: FieldType.MEASURE },
            { id: 'revenue', displayName: 'Revenue', description: 'Total revenue generated from the campaign.', required: true, type: FieldType.MEASURE },
        ],
        page: {
            name: 'Marketing Performance',
            widgets: [
                { id: 'mp_w1', title: 'Total Spend', chartType: ChartType.KPI, displayMode: 'chart', shelves: { columns: [], rows: [], filters: [], values: [{id:'mp_p1', name:'{{cost}}', simpleName:'Cost', type:FieldType.MEASURE, aggregation:AggregationType.SUM}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'mp_w2', title: 'Total Revenue', chartType: ChartType.KPI, displayMode: 'chart', shelves: { columns: [], rows: [], filters: [], values: [{id:'mp_p2', name:'{{revenue}}', simpleName:'Revenue', type:FieldType.MEASURE, aggregation:AggregationType.SUM}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'mp_w3', title: 'Revenue vs Cost by Campaign', chartType: ChartType.BAR, displayMode: 'chart', shelves: { columns: [], rows: [{id:'mp_p3', name:'{{campaign}}', simpleName:'Campaign', type:FieldType.DIMENSION, aggregation:AggregationType.COUNT}], filters: [], values: [{id:'mp_p4', name:'{{revenue}}', simpleName:'Revenue', type:FieldType.MEASURE, aggregation:AggregationType.SUM}, {id:'mp_p5', name:'{{cost}}', simpleName:'Cost', type:FieldType.MEASURE, aggregation:AggregationType.SUM}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'mp_w4', title: 'Conversions Over Time', chartType: ChartType.LINE, displayMode: 'chart', shelves: { columns: [], rows: [{id:'mp_p6', name:'{{date}}', simpleName:'Date', type:FieldType.DATETIME, aggregation:AggregationType.COUNT}], filters: [], values: [{id:'mp_p7', name:'{{conversions}}', simpleName:'Conversions', type:FieldType.MEASURE, aggregation:AggregationType.SUM}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'mp_w5', title: 'Impressions vs. Clicks', chartType: ChartType.SCATTER, displayMode: 'chart', shelves: { columns: [{id:'mp_p8', name:'{{impressions}}', simpleName:'Impressions', type:FieldType.MEASURE, aggregation:AggregationType.SUM}], rows: [{id:'mp_p9', name:'{{clicks}}', simpleName:'Clicks', type:FieldType.MEASURE, aggregation:AggregationType.SUM}], filters: [], values: [], category: [{id:'mp_p10', name:'{{campaign}}', simpleName:'Campaign', type:FieldType.DIMENSION, aggregation:AggregationType.COUNT}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'mp_w6', title: 'Campaign Performance', chartType: ChartType.TABLE, displayMode: 'table', shelves: { columns: [], rows: [{id:'mp_p11', name:'{{campaign}}', simpleName:'Campaign', type:FieldType.DIMENSION, aggregation:AggregationType.COUNT}], filters: [], values: [{id:'mp_p12', name:'{{impressions}}', simpleName:'Impressions', type:FieldType.MEASURE, aggregation:AggregationType.SUM}, {id:'mp_p13', name:'{{clicks}}', simpleName:'Clicks', type:FieldType.MEASURE, aggregation:AggregationType.SUM}, {id:'mp_p14', name:'{{conversions}}', simpleName:'Conversions', type:FieldType.MEASURE, aggregation:AggregationType.SUM}, {id:'mp_p15', name:'{{cost}}', simpleName:'Cost', type:FieldType.MEASURE, aggregation:AggregationType.SUM}, {id:'mp_p16', name:'{{revenue}}', simpleName:'Revenue', type:FieldType.MEASURE, aggregation:AggregationType.SUM}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'mp_w7', title: 'Daily Performance', chartType: ChartType.TABLE, displayMode: 'table', shelves: { columns: [], rows: [{id:'mp_p17', name:'{{date}}', simpleName:'Date', type:FieldType.DATETIME, aggregation:AggregationType.COUNT}], filters: [], values: [{id:'mp_p18', name:'{{impressions}}', simpleName:'Impressions', type:FieldType.MEASURE, aggregation:AggregationType.SUM}, {id:'mp_p19', name:'{{clicks}}', simpleName:'Clicks', type:FieldType.MEASURE, aggregation:AggregationType.SUM}, {id:'mp_p20', name:'{{cost}}', simpleName:'Cost', type:FieldType.MEASURE, aggregation:AggregationType.SUM}] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
            ],
            layouts: {
                lg: [
                    { i: 'mp_w1', x: 0, y: 0, w: 6, h: 4 }, { i: 'mp_w2', x: 6, y: 0, w: 6, h: 4 },
                    { i: 'mp_w4', x: 12, y: 0, w: 12, h: 8 }, { i: 'mp_w3', x: 0, y: 4, w: 12, h: 8 },
                    { i: 'mp_w5', x: 12, y: 8, w: 12, h: 8 }, { i: 'mp_w6', x: 0, y: 12, w: 12, h: 12 },
                    { i: 'mp_w7', x: 12, y: 16, w: 12, h: 8 }
                ]
            }
        },
        difficulty: 'Intermediate',
        rating: 4.7,
        downloads: 892,
        tags: ["ROI", "Campaigns", "Attribution"],
        includedWidgets: ["Campaign Performance", "Cost per Acquisition", "Attribution Model", "+4 more"],
        setupTime: "10 min"
    },
    {
        id: 'finance_health',
        name: 'Financial Health Overview',
        description: 'A summary of financial performance, including revenue, expenses, and profitability analysis.',
        category: 'Finance',
        requiredFields: [
            { id: 'date', displayName: 'Date', description: 'A date column for monthly or quarterly analysis.', required: true, type: FieldType.DATETIME },
            { id: 'account', displayName: 'Account/Category', description: 'The financial account or category (e.g., Revenue, COGS).', required: true, type: FieldType.DIMENSION },
            { id: 'amount', displayName: 'Amount', description: 'The financial value for each transaction.', required: true, type: FieldType.MEASURE },
        ],
        page: {
            name: 'Financial Health',
             widgets: [
                { id: 'fh_w1', title: 'Financial Summary', chartType: ChartType.TABLE, displayMode: 'table', shelves: { columns: [], rows: [{id:'fh_p1', name:'{{account}}', simpleName:'Account', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT}], filters: [], values: [{id:'fh_p2', name:'{{amount}}', simpleName:'Amount', type: FieldType.MEASURE, aggregation: AggregationType.SUM}]} , subtotalSettings: { rows: false, columns: false, grandTotal: true }},
                { id: 'fh_w2', title: 'Financials Over Time', chartType: ChartType.BAR, displayMode: 'chart', shelves: { columns: [{id:'fh_p4', name:'{{account}}', simpleName:'Account', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT}], rows: [{id:'fh_p3', name:'{{date}}', simpleName:'Date', type: FieldType.DATETIME, aggregation: AggregationType.COUNT}], filters: [], values: [{id:'fh_p5', name:'{{amount}}', simpleName:'Amount', type: FieldType.MEASURE, aggregation: AggregationType.SUM}]} , subtotalSettings: { rows: false, columns: false, grandTotal: true }},
            ],
            layouts: {
                lg: [
                    { i: 'fh_w1', x: 0, y: 0, w: 8, h: 12 },
                    { i: 'fh_w2', x: 8, y: 0, w: 16, h: 12 },
                ]
            }
        },
        difficulty: 'Intermediate',
        rating: 4.6,
        downloads: 650,
        tags: ["Finance", "P&L", "Expenses"],
        includedWidgets: ["Financial Summary", "Income vs Expense"],
        setupTime: "10 min"
    },
    {
        id: 'operations_kpi',
        name: 'Operations KPI Dashboard',
        description: 'Monitor key operational metrics like ticket volume, resolution time, and customer satisfaction.',
        category: 'Operations',
        requiredFields: [
            { id: 'ticket_id', displayName: 'Ticket ID', description: 'Unique identifier for each ticket.', required: true, type: FieldType.DIMENSION },
            { id: 'creation_date', displayName: 'Creation Date', description: 'The date a support ticket was created.', required: true, type: FieldType.DATETIME },
            { id: 'agent_name', displayName: 'Agent Name', description: 'The name of the support agent.', required: true, type: FieldType.DIMENSION },
            { id: 'status', displayName: 'Status', description: 'Current status of the ticket (e.g. Open, Closed).', required: true, type: FieldType.DIMENSION },
            { id: 'priority', displayName: 'Priority', description: 'Priority level of the ticket (e.g. High, Low).', required: true, type: FieldType.DIMENSION },
            { id: 'csat_score', displayName: 'CSAT Score', description: 'Customer satisfaction score (1-5).', required: true, type: FieldType.MEASURE },
        ],
        page: {
            name: 'Operations KPI Dashboard',
            widgets: [
                { id: 'ok_w1', title: 'Total Tickets', chartType: ChartType.KPI, displayMode: 'chart', shelves: { columns: [], rows: [], filters: [], values: [{ id: 'ok_p1', name: '{{ticket_id}}', simpleName: 'Ticket ID', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'ok_w2', title: 'Average CSAT', chartType: ChartType.KPI, displayMode: 'chart', shelves: { columns: [], rows: [], filters: [], values: [{ id: 'ok_p2', name: '{{csat_score}}', simpleName: 'CSAT Score', type: FieldType.MEASURE, aggregation: AggregationType.AVERAGE }] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'ok_w3', title: 'Tickets Created Over Time', chartType: ChartType.LINE, displayMode: 'chart', shelves: { columns: [], rows: [{ id: 'ok_p3', name: '{{creation_date}}', simpleName: 'Creation Date', type: FieldType.DATETIME, aggregation: AggregationType.COUNT }], filters: [], values: [{ id: 'ok_p4', name: '{{ticket_id}}', simpleName: 'Ticket ID', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'ok_w4', title: 'Tickets by Priority', chartType: ChartType.PIE, displayMode: 'chart', shelves: { columns: [], rows: [{ id: 'ok_p5', name: '{{priority}}', simpleName: 'Priority', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }], filters: [], values: [{ id: 'ok_p6', name: '{{ticket_id}}', simpleName: 'Ticket ID', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'ok_w5', title: 'Tickets per Agent', chartType: ChartType.BAR, displayMode: 'chart', shelves: { columns: [], rows: [{ id: 'ok_p7', name: '{{agent_name}}', simpleName: 'Agent Name', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }], filters: [], values: [{ id: 'ok_p8', name: '{{ticket_id}}', simpleName: 'Ticket ID', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'ok_w6', title: 'Recent Tickets', chartType: ChartType.TABLE, displayMode: 'table', shelves: { columns: [], rows: [{ id: 'ok_p9', name: '{{creation_date}}', simpleName: 'Creation Date', type: FieldType.DATETIME, aggregation: AggregationType.COUNT }, { id: 'ok_p10', name: '{{agent_name}}', simpleName: 'Agent Name', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }, { id: 'ok_p11', name: '{{priority}}', simpleName: 'Priority', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }, { id: 'ok_p12', name: '{{status}}', simpleName: 'Status', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }], filters: [], values: [] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'ok_w7', title: 'Agent Performance', chartType: ChartType.TABLE, displayMode: 'table', shelves: { columns: [], rows: [{ id: 'ok_p13', name: '{{agent_name}}', simpleName: 'Agent Name', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }], filters: [], values: [{ id: 'ok_p14', name: '{{ticket_id}}', simpleName: 'Ticket ID', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }, { id: 'ok_p15', name: '{{csat_score}}', simpleName: 'CSAT Score', type: FieldType.MEASURE, aggregation: AggregationType.AVERAGE }] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
            ],
            layouts: {
                lg: [
                    { i: 'ok_w1', x: 0, y: 0, w: 6, h: 4 }, { i: 'ok_w2', x: 6, y: 0, w: 6, h: 4 },
                    { i: 'ok_w3', x: 12, y: 0, w: 12, h: 8 }, { i: 'ok_w4', x: 0, y: 4, w: 6, h: 8 },
                    { i: 'ok_w5', x: 6, y: 4, w: 6, h: 8 }, { i: 'ok_w7', x: 0, y: 12, w: 12, h: 10 },
                    { i: 'ok_w6', x: 12, y: 8, w: 12, h: 14 }
                ]
            }
        },
        difficulty: 'Intermediate',
        rating: 4.5,
        downloads: 430,
        tags: ["Operations", "Logistics", "KPI"],
        includedWidgets: ["Ticket Volume", "Resolution Time", "Agent Performance", "CSAT Score"],
        setupTime: "15 min"
    },
    {
        id: 'hr_analytics',
        name: 'HR Analytics',
        description: 'Track key people metrics including headcount, diversity, turnover, and recruiting efforts.',
        category: 'HR Analytics',
        requiredFields: [
            { id: 'employee_id', displayName: 'Employee ID', description: 'Unique identifier for each employee.', required: true, type: FieldType.DIMENSION },
            { id: 'department', displayName: 'Department', description: 'The employee\'s department.', required: true, type: FieldType.DIMENSION },
            { id: 'start_date', displayName: 'Start Date', description: 'The date the employee was hired.', required: true, type: FieldType.DATETIME },
            { id: 'gender', displayName: 'Gender', description: 'The employee\'s gender.', required: true, type: FieldType.DIMENSION },
            { id: 'salary', displayName: 'Salary', description: 'The employee\'s annual salary.', required: true, type: FieldType.MEASURE },
        ],
        page: {
            name: 'HR Analytics Dashboard',
            widgets: [
                { id: 'hr_w1', title: 'Total Headcount', chartType: ChartType.KPI, displayMode: 'chart', shelves: { columns: [], rows: [], filters: [], values: [{ id: 'hr_p1', name: '{{employee_id}}', simpleName: 'Employee ID', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'hr_w2', title: 'Average Salary', chartType: ChartType.KPI, displayMode: 'chart', shelves: { columns: [], rows: [], filters: [], values: [{ id: 'hr_p2', name: '{{salary}}', simpleName: 'Salary', type: FieldType.MEASURE, aggregation: AggregationType.AVERAGE }] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'hr_w3', title: 'Headcount by Department', chartType: ChartType.BAR, displayMode: 'chart', shelves: { columns: [], rows: [{ id: 'hr_p3', name: '{{department}}', simpleName: 'Department', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }], filters: [], values: [{ id: 'hr_p4', name: '{{employee_id}}', simpleName: 'Employee ID', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'hr_w4', title: 'Gender Diversity', chartType: ChartType.PIE, displayMode: 'chart', shelves: { columns: [], rows: [{ id: 'hr_p5', name: '{{gender}}', simpleName: 'Gender', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }], filters: [], values: [{ id: 'hr_p6', name: '{{employee_id}}', simpleName: 'Employee ID', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'hr_w5', title: 'Hires Over Time', chartType: ChartType.LINE, displayMode: 'chart', shelves: { columns: [], rows: [{ id: 'hr_p7', name: '{{start_date}}', simpleName: 'Start Date', type: FieldType.DATETIME, aggregation: AggregationType.COUNT }], filters: [], values: [{ id: 'hr_p8', name: '{{employee_id}}', simpleName: 'Employee ID', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'hr_w6', title: 'Employee List', chartType: ChartType.TABLE, displayMode: 'table', shelves: { columns: [], rows: [{ id: 'hr_p9', name: '{{employee_id}}', simpleName: 'Employee ID', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }, { id: 'hr_p10', name: '{{department}}', simpleName: 'Department', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }, { id: 'hr_p11', name: '{{start_date}}', simpleName: 'Start Date', type: FieldType.DATETIME, aggregation: AggregationType.COUNT }], filters: [], values: [] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
                { id: 'hr_w7', title: 'Department Salary Overview', chartType: ChartType.TABLE, displayMode: 'table', shelves: { columns: [], rows: [{ id: 'hr_p12', name: '{{department}}', simpleName: 'Department', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }], filters: [], values: [{ id: 'hr_p13', name: '{{employee_id}}', simpleName: 'Employee ID', type: FieldType.DIMENSION, aggregation: AggregationType.COUNT }, { id: 'hr_p14', name: '{{salary}}', simpleName: 'Salary', type: FieldType.MEASURE, aggregation: AggregationType.AVERAGE }] }, subtotalSettings: { rows: false, columns: false, grandTotal: true } },
            ],
            layouts: {
                lg: [
                    { i: 'hr_w1', x: 0, y: 0, w: 6, h: 4 }, { i: 'hr_w2', x: 6, y: 0, w: 6, h: 4 },
                    { i: 'hr_w5', x: 12, y: 0, w: 12, h: 8 }, { i: 'hr_w3', x: 0, y: 4, w: 12, h: 8 },
                    { i: 'hr_w4', x: 12, y: 8, w: 12, h: 8 }, { i: 'hr_w7', x: 0, y: 12, w: 12, h: 10 },
                    { i: 'hr_w6', x: 12, y: 16, w: 12, h: 10 }
                ]
            }
        },
        difficulty: 'Beginner',
        rating: 4.7,
        downloads: 512,
        tags: ["HR", "People", "Headcount"],
        includedWidgets: ["Headcount Overview", "Diversity Metrics", "Turnover Rate", "Recruiting Funnel"],
        setupTime: "10 min"
    }
];