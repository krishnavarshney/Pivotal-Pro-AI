import type { Trend } from './dataProcessing/trend';
import { createContext, ReactNode, RefObject, Dispatch, SetStateAction } from 'react';
import type { Layout } from 'react-grid-layout';
import type { Dataset } from './dataProcessing/blending';
import type { ExplainRequest } from './dataProcessing/explain';
import type { ImportedTable } from './importData';
import type { UnpivotRequest } from '../components/modals/UnpivotModal';
import type { BackupSource } from './workFile';
import type { NewsItem } from './whatIsNew';

export const DashboardContext = createContext<DashboardContextProps | null>(null);

export type WidgetLayout = Layout;

export const DND_ITEM_TYPE = {
    FIELD: 'field',
    SHELF_PILL: 'shelf_pill',
    STUDIO_FIELD: 'studio_field',
    RELATIONSHIP_FIELD: 'relationship_field',
    DASHBOARD_TAB: 'dashboard_tab',
    TABLE_COLUMN: 'table_column',
    GROUPING_VALUE: 'grouping_value',
    WIDGET_CARD: 'widget_card',
    STORY_SLIDE: 'story_slide',
};

// Drag item interfaces
export interface FieldDragItem {
    name: string;
    simpleName: string;
    type: FieldType;
    isCalculated?: boolean;
    formula?: string;
}

export interface ShelfPillDragItem {
    pill: Pill;
    index: number;
    shelfId: keyof WidgetState['shelves'] | 'globalFilters';
}

export interface RelationshipFieldDragItem {
    sourceId: string;
    sourceName: string;
    fieldName: string;
}

export interface ContextMenuItem {
    label: string;
    icon?: ReactNode;
    onClick: () => void;
    disabled?: boolean;
    /** For a choice that is on or off. Leave it out for an action. */
    isChecked?: boolean;
}


export enum FieldType {
    DIMENSION = 'dimension',
    MEASURE = 'measure',
    DATETIME = 'datetime',
}

export interface Field {
    name: string;
    simpleName: string;
    /** The name without its source, when `simpleName` had to say which source it is from. */
    columnName?: string;
    type: FieldType;
    isCalculated?: boolean;
    formula?: string; // For numeric calculations
    transformation?: (row: any) => any; // For categorical or other data transformations
}

export enum AggregationType {
    SUM = 'SUM',
    AVERAGE = 'AVERAGE',
    MEDIAN = 'MEDIAN',
    COUNT = 'COUNT',
    COUNT_UNIQUE = 'COUNT UNIQUE',
    MIN = 'MIN',
    MAX = 'MAX',
    PERCENT_OF_TOTAL = '% of Grand Total',
}

export enum FilterCondition {
    // Text & General
    EQUALS = '=',
    NOT_EQUALS = '!=',
    CONTAINS = 'contains',
    DOES_NOT_CONTAIN = 'does not contain',
    STARTS_WITH = 'starts with',
    ENDS_WITH = 'ends with',
    IS_ONE_OF = 'is one of',
    IS_NOT_ONE_OF = 'is not one of',

    // Numeric
    GREATER_THAN = '>',
    LESS_THAN = '<',
    GREATER_THAN_OR_EQUAL = '>=',
    LESS_THAN_OR_EQUAL = '<=',
    BETWEEN = 'is between',
}

export interface FilterConfig {
    condition: FilterCondition;
    values: any[];
}

export interface Confirmation {
    title: string;
    message: string;
    onConfirm: () => void;
    confirmLabel?: string;
    cancelLabel?: string;
    onCancel?: () => void;
}

export interface ValueFormat {
    prefix?: string;
    suffix?: string;
    decimalPlaces?: number;
}

/** How dates are grouped. 'exact' keeps every date as it is. */
export type DateGrain = 'exact' | 'minute' | 'hour' | 'day' | 'week' | 'month' | 'quarter' | 'year';

export interface Pill {
    id: string;
    name: string;
    simpleName: string;
    type: FieldType;
    aggregation: AggregationType;
    isCalculated?: boolean;
    formula?: string;
    formatting?: ValueFormat;
    filter?: FilterConfig;
    /** Left out, charts pick one from the time the data covers and tables show every date. */
    dateGrain?: DateGrain;
    calculation?: Calculation;
    /** Tells values of the same field apart. Set while a widget is calculated, never saved. */
    key?: string;
}

/** Worked out from the values of a row or line, after they are added up. */
export type Calculation = 'runningTotal' | 'change' | 'changePercent' | 'yearChange' | 'yearChangePercent' | 'average3' | 'average7' | 'rank';

export interface Goal {
    value: number;
    /** 'group' is for each bar of a chart without dates */
    per: 'total' | 'group' | Exclude<DateGrain, 'exact' | 'minute' | 'hour'>;
}

export enum ChartType {
    BAR = 'Bar',
    LINE = 'Line',
    AREA = 'Area',
    PIE = 'Pie',
    SCATTER = 'Scatter',
    RADAR = 'Radar',
    TABLE = 'Table',
    KPI = 'Kpi',
    GAUGE = 'Gauge',
    HEATMAP = 'Heatmap',
    FUNNEL = 'Funnel',
    TREEMAP = 'Treemap',
    DUAL_AXIS = 'Dual Axis',
    BOXPLOT = 'Box Plot',
    CONTROL = 'Control',
    SANKEY = 'Sankey',
    MAP = 'Map',
    BUBBLE = 'Bubble',
    SLOPE = 'Slope',
    CALENDAR = 'Calendar',
    RIDGELINE = 'Ridgeline',
    WAFFLE = 'Waffle',
}

export interface TableSettings {
    theme?: 'default' | 'minimal' | 'bold-header' | 'modern' | 'condensed';
    striped?: boolean;
    headerBackgroundColor?: string;
    headerFontColor?: string;
    headerBorderColor?: string;
    headerFontSize?: number;
    gridColor?: string;
    gridStyle?: 'solid' | 'dashed' | 'dotted';
    showGrid?: boolean;
    pivotMeasureLayout?: 'horizontal' | 'vertical';
}

export interface ChartSettings {
    showLegend?: boolean;
    legendPosition?: 'top' | 'bottom' | 'left' | 'right';
    showTooltip?: boolean;
    showGrid?: boolean;
    showLabels?: boolean;
    animation?: boolean;
}

export interface ChartNote {
    id: string;
    /** The value on the axis, such as "2024-03" */
    label: string;
    text: string;
}

export interface MarkUpRequest { widgetId: string; label?: string; colourKey?: string }

export interface SortConfig {
    fieldName: string;
    order: 'asc' | 'desc';
}

export type RuleTone = 'red' | 'amber' | 'green' | 'blue';

export interface ColourRule {
    id: string;
    /** The value field it looks at, by its key */
    field: string;
    /** 'top' and 'bottom' take `value` as a percentage of the rows. 'scale' has no value. */
    kind: 'below' | 'above' | 'equal' | 'top' | 'bottom' | 'scale';
    value: number;
    tone: RuleTone;
}

export type WidgetDisplayMode = 'chart' | 'table' | 'section' | 'control';

export interface SectionSettings {
    fontFamily?: string;
    fontSize?: number;
    fontWeight?: 'normal' | 'bold';
    textAlign?: 'left' | 'center' | 'right';
    color?: string;
    backgroundColor?: string;
    borderRadius?: number;
    paddingY?: number;
    shadow?: 'none' | 'sm' | 'md' | 'lg' | 'xl';
}

export interface WidgetState {
    id: string;
    title: string;
    chartType: ChartType;
    displayMode: WidgetDisplayMode;
    /** Set when the widget is placed on a page. Templates have none. */
    pageId?: string;
    configuration?: any;
    layouts?: any;
    shelves: {
        columns: Pill[];
        rows: Pill[];
        values: Pill[];
        values2?: Pill[]; // For Dual Axis charts
        filters: Pill[];
        category?: Pill[]; // for bubble charts
        bubbleSize?: Pill[]; // for bubble charts
    };
    subtotalSettings: {
        rows: boolean;
        columns: boolean;
        grandTotal?: boolean;
    };
    tableSettings?: TableSettings;
    chartSettings?: ChartSettings;
    drillPath?: { fieldName: string; value: any }[];
    kpiSettings?: {
        /** A field name, 'none' for no comparison, or unset to use the first date field */
        dateField?: string;
        riseIs?: 'good' | 'bad' | 'neutral';
    };
    mapSettings?: {
        geoField: string | null;
        mapType: 'world' | 'usa';
    };
    colorPalette?: string;
    sort?: SortConfig[];
    forecasting?: {
        enabled: boolean;
        periods: number;
    };
    isCrossFilterSource?: boolean; // For cross-filtering
    controlType?: 'slider' | 'dropdown'; // For dashboard controls
    targetType?: 'parameter' | 'field';
    targetId?: string; // e.g., parameter ID or field name for a control
    /** For tables. The first rule that fits a cell counts. */
    colourRules?: ColourRule[];
    goal?: Goal;
    /** Tied to a bar or a date, so they stay there when the numbers change. */
    notes?: ChartNote[];
    /** By the keys of `findColourParts`. Everything else takes its colour from the palette. */
    colours?: Record<string, string>;
    controlSettings?: {
        display: 'list' | 'dropdown' | 'tabs' | 'range' | 'datepicker';
    };
    isStacked?: boolean;
    columnOrder?: string[];
    sectionSettings?: SectionSettings;
    widgetsData?: any;
    dataSourceId?: string;
    filters?: Pill[];
}

export interface DashboardCommentMessage {
    id: string;
    author: string;
    text: string;
    timestamp: string;
}

export interface DashboardComment {
    id: string;
    widgetId: string;
    position: { x: number; y: number };
    messages: DashboardCommentMessage[];
}

export interface Bookmark {
    id: string;
    name: string;
    globalFilters: Pill[];
    crossFilter: CrossFilterState;
    controlFilters?: ControlFilterState;
}

export interface DashboardPage {
    id: string;
    name: string;
    widgets: WidgetState[];
    layouts: { [breakpoint: string]: WidgetLayout[] };
    globalFilters: Pill[];
    comments: DashboardComment[];
    bookmarks: Bookmark[];
    collapsedRows: string[];
    workspaceId?: string;
}

export interface Workspace {
    id: string;
    name: string;
    pages: DashboardPage[];
    /** Relationships, parameters, layouts, templates and insights. Saved with the workspace. */
    settings?: Record<string, any>;
}

export interface UndoableState {
    workspaces: Workspace[];
    activeWorkspaceId: string | null;
    activePageId: string | null;
    themeConfig: ThemeConfig;
    dashboardDefaults: DashboardDefaults;
}

export interface User {
    id: string;
    name: string;
    email: string;
    initials: string;
    role: 'USER' | 'ADMIN';
    /** Tries the app without an account, or looks at a page someone shared. Both work on a local server. */
    kind?: 'guest' | 'visitor';
    createdAt?: string;
    lastLogin?: string;
}

export enum TransformationType {
    DELETE_FIELD = 'Delete Field',
    RENAME_FIELD = 'Rename Field',
    DUPLICATE_FIELD = 'Duplicate Field',
    CHANGE_TYPE = 'Change Data Type',
    STANDARDIZE_TEXT = 'Standardize Text',
    REPLACE_VALUES = 'Replace Values',
    HANDLE_NULLS = 'Handle Null Values',
    REMOVE_DUPLICATES = 'Remove Duplicates',
    FILTER_ROWS = 'Filter Rows',
    CREATE_CALCULATED_FIELD = 'Create Calculated Field',
    CREATE_CATEGORICAL_COLUMN = 'Create Categorical Field',
    SPLIT_COLUMN = 'Split Column',
    MERGE_COLUMNS = 'Merge Columns',
    CONVERT_TO_DATETIME = 'Convert to Date/Time',
    UNPIVOT = 'Columns to Rows',
}

export interface UnpivotPayload {
    columns: string[];
    nameField: string;
    valueField: string;
    /** Every column with something in it holds numbers. A month without values yet looks like text. */
    isNumber: boolean;
    /** The column names are periods and become dates. `year` is for names such as "Jan" that have none. */
    periods?: { year?: number };
    /** A newer file can have one more month. Set when every period column was chosen. */
    takesNew?: boolean;
    keepEmpty?: boolean;
}

export interface CategoricalRule {
    id: string;
    sourceField: string;
    condition: FilterCondition;
    value: any;
    output: string;
}

export interface CreateCategoricalPayload {
    newFieldName: string;
    rules: CategoricalRule[];
    defaultValue?: any;
}

export interface SplitColumnPayload {
    fieldName: string;
    delimiter: string;
    newColumnNames: string[];
}

export interface MergeColumnsPayload {
    newFieldName: string;
    columnsToMerge: string[];
    separator: string;
    deleteOriginals: boolean;
}

export interface FilterRowsPayload extends FilterConfig {
    fieldName: string;
    fieldType: FieldType;
    /** What happens to the rows that match. */
    mode: 'keep' | 'remove';
}

export interface FilterRowsRequest {
    availableFields: Field[];
    rows: any[];
    firstField?: string;
    onConfirm: (payload: FilterRowsPayload) => void;
}

export interface MergeColumnsRequest {
    availableFields: Field[];
    rows: any[];
    /** Picked already when the dialog opens. */
    firstField?: string;
    onConfirm: (payload: MergeColumnsPayload) => void;
}

export interface Transformation {
    id: string;
    type: TransformationType;
    payload: any;
}

export type ConnectorType = 'rest_api';

export interface Connector {
    id: ConnectorType;
    name: string;
    category: 'File' | 'Database' | 'Application';
    icon: ReactNode;
    description: string;
}

export type ConnectionDetails = {
    type: ConnectorType;
    baseUrl?: string; authMethod?: 'api_key' | 'bearer' | 'none'; apiKey?: string; apiHeader?: string;
    firstPageOnly?: boolean;
    /** How old the rows may get before the app fetches them again. 0 or nothing is never. */
    refreshMinutes?: number;
};


export interface DataSource {
    id: string;
    name: string;
    description?: string;
    data: any[];
    fields: {
        dimensions: Field[];
        measures: Field[];
    };
    type?: 'database' | 'api' | 'file' | 'cloud';
    status: 'connected' | 'disconnected' | 'pending' | 'syncing' | 'error';
    lastSync?: string; // ISO date string
    connectionDetails?: ConnectionDetails;
    rowCount?: number;
    /** Compressed size on the server. */
    byteSize?: number;
    icon?: 'database' | 'file-spreadsheet' | 'cloud' | 'api';
    technology?: string;
    transformations?: Transformation[];
}


export interface Relationship {
    id: string;
    sourceAId: string;
    fieldA: string;
    sourceBId: string;
    fieldB: string;
    type: 'inner' | 'left' | 'right' | 'full';
}

export interface HeaderCell {
    label: string;
    key: string;
    rowSpan: number;
    colSpan: number;
    isMeasureGroup?: boolean;
}
export interface TableRow {
    type: 'data' | 'subtotal' | 'grandtotal' | 'detail';
    values: { [key: string]: any };
    level?: number;
    path?: string;
    isExpandable?: boolean;
}

export type ProcessedData =
    | { type: 'loading', message?: string }
    | { type: 'nodata', message: string }
    | { type: 'kpi', primaryValue: { value: number | null, label: string, formatted: string }, trend?: Trend, dateField?: string, goal?: { share?: number, text: string, title?: string } }
    | { type: 'chart', labels: (string | number)[], datasets: { label: string, data: any[], [key: string]: any }[], chartType: ChartType, sampledFrom?: number, hasDates?: boolean, axisField?: string, goal?: number, notes?: string[],
        /** The two periods of a slope chart */ periods?: { field: string, from: string, to: string },
        /** What the axis of a ridgeline covers */ range?: [number, number],
        /** The small groups together, which stand for no single value */ restIndex?: number }
    | { type: 'sankey', nodes: { name: string }[], links: { source: string, target: string, value: number }[] }
    | { type: 'table', headerRows: HeaderCell[][], rows: TableRow[], columnOrder: string[], notes?: string[] }
    | { type: 'heatmap', rowLabels: string[], colLabels: string[], data: (number | null)[][], valuePill: Pill };


export interface Parameter {
    id: string;
    name: string;
    type: 'number' | 'string';
    currentValue: any;
    config?: {
        min?: number;
        max?: number;
        step?: number;
    };
}

export type AIProviderType = 'gemini' | 'openai' | 'anthropic' | 'ollama';

export interface AIModel {
    id: string;
    name: string;
    providerId: AIProviderType;
    contextWindow?: number;
}

export interface AIProviderConfig {
    enabled: boolean;
    apiKey?: string; // Optional for Ollama or if using env default for Gemini
    baseUrl?: string; // For Ollama or custom endpoints
    models: AIModel[];
}

export interface AIConfig {
    activeProvider: AIProviderType;
    activeModelId: string;
    providers: {
        [key in AIProviderType]: AIProviderConfig;
    };
    /** Providers the site has a key for. The server computes it. */
    sharedProviders?: string[];
}

export type ChatContext = {
    widgetId: string;
} | null;

export interface AiChatMessage {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    // FIX: Changed chartSuggestion to AiWidgetSuggestion to match the AI service response schema.
    chartSuggestion?: AiWidgetSuggestion;
    isStreaming?: boolean;
    widgetContext?: {
        widgetId: string;
        widgetTitle: string;
    };
    followUpSuggestions?: string[];
}

export interface AiDataSuggestion {
    title: string;
    description: string;
    transformationType: TransformationType;
    payload: any;
}

export enum InsightType {
    ANOMALY = 'Anomaly',
    TREND = 'Trend',
    CORRELATION = 'Correlation',
    OUTLIER = 'Outlier',
    DISTRIBUTION = 'Distribution'
}

export enum InsightStatus {
    NEW = 'new',
    SAVED = 'saved',
    DISMISSED = 'dismissed',
}

export interface Insight {
    id: string;
    title: string;
    description: string;
    type: InsightType;
    status: InsightStatus;
    dataSource: string;
    timestamp: string; // ISO string
    /** Set on findings from AI. The chart is made from this text. */
    suggestedChartPrompt?: string;
    /** Set on findings calculated in the browser. The chart is ready. */
    widget?: WidgetState;
}

export interface ProactiveInsight {
    title: string;
    summary: string;
    type: InsightType;
    involvedFields: string[];
    suggestedChartPrompt: string;
}


export interface AiCalculatedFieldSuggestion {
    fieldName: string;
    formula: string;
    description: string;
}

export interface AiWidgetSuggestion {
    title: string;
    chartType: ChartType;
    shelves: {
        columns?: string[];
        rows?: string[];
        values?: { name: string; aggregation: AggregationType }[];
        values2?: { name: string; aggregation: AggregationType }[];
        category?: string[];
        bubbleSize?: { name: string; aggregation: AggregationType }[];
    };
}

export interface AiDashboardSuggestion {
    page: {
        name: string;
        widgets: AiWidgetSuggestion[];
        layouts: { [breakpoint: string]: WidgetLayout[] };
    };
    calculatedFields: AiCalculatedFieldSuggestion[];
}

export interface NlpFilterResult {
    type: 'UNAMBIGUOUS' | 'AMBIGUOUS' | 'NO_FILTER_DETECTED';
    unambiguousResult?: {
        fieldName: string;
        condition: FilterCondition;
        values: any[];
    }
    ambiguousResult?: {
        term: string;
        possibleFields: string[];
    }
}

export type StoryPageType = 'title' | 'insight' | 'layout' | 'text';

export interface StoryPage {
    id: string;
    type: StoryPageType;
    title?: string;
    subtitle?: string; // for title slide
    annotation?: string; // for insight, text, & title slide content
    presenterNotes?: string; // for all slides
    widgetId?: string; // for insight slide
    widgetIds?: string[]; // for layout slide
    layoutConfig?: { [breakpoint: string]: WidgetLayout[] }; // for layout slide
    insightLayout?: 'left' | 'right'; // for insight slide
}

export type StoryTone = 'Executive' | 'Detailed' | 'Casual';

export interface Story {
    id: string;
    title: string;
    description?: string;
    author?: string;
    createdAt?: string;
    updatedAt?: string;
    pages: StoryPage[];
}

export type CrossFilterState = {
    sourceWidgetId: string;
    filter: Pill;
} | null;

export type ControlFilterState = Record<string, Pill>;

export interface ToastNotification {
    id: string;
    message: string;
    description?: string;
    type: 'success' | 'error' | 'info' | 'warning';
    duration?: number;
    action?: {
        label: string;
        onClick: () => void;
    };
    timestamp: string;
    read: boolean;
}


export interface CustomThemeConfig {
    primary?: string;
    background?: string;
    card?: string;
    foreground?: string;
    accent?: string;
    radius?: number; // rem
    font?: 'sans' | 'serif' | 'mono';
}

export interface ThemeConfig {
    name: string;
    mode: 'light' | 'dark';
    custom?: CustomThemeConfig;
}

export interface DashboardDefaults {
    colorPalette: string;
    chartType: ChartType;
}

export interface DataStudioNodeLayout {
    id: string; // transformId or 'source' | 'output'
    x: number;
    y: number;
}
export interface DataStudioCanvasLayout {
    [sourceId: string]: {
        nodes: DataStudioNodeLayout[]
    };
}

export interface DataModelerLayout {
    [sourceId: string]: {
        x: number;
        y: number;
        width: number;
        height: number;
    };
}

export interface TemplateField {
    id: string;
    displayName: string;
    description: string;
    required: boolean;
    type: FieldType;
}

export interface Template {
    id: string;
    name: string;
    description: string;
    page: Partial<DashboardPage>;
    requiredFields: TemplateField[];
}

export interface WhatIfResult {
    baseline: number;
    rSquared: number;
    predictedValue: number;
    confidenceInterval: [number, number];
    sensitivityAnalysis: {
        variable: string;
        /** In the unit of the target. */
        impact: number;
    }[];
}

export interface AdvancedAnalysisResult {
    title: string;
    summary: string;
    details: {
        heading: string;
        content: string;
    }[];
}


export interface SearchableItem {
    id: string;
    /** The category for grouping items in the command palette. */
    category: 'Actions' | 'Navigation' | 'Pages' | 'Widgets' | 'Quick Settings';
    title: string;
    description?: string;
    context?: string;
    icon: ReactNode;
    action: () => void;
    shortcut?: string[];
}

export interface AuthContextProps {
    user: User | null;
    isAuthenticated: boolean;
    isLoading: boolean;
    login: (email: string, password: string) => Promise<void>;
    signup: (name: string, email: string, password: string) => Promise<void>;
    /** A guest leaves the trial, which stays in the browser. `next` is the form shown after it. */
    logout: (next?: 'login' | 'signup') => Promise<void>;
    deleteAccount: () => Promise<void>;
    revalidate: (isNewAccount?: boolean) => Promise<void>;
    resetPassword: (token: string, password: string) => Promise<void>;
    startTrial: () => Promise<void>;
    firstForm: 'login' | 'signup';
    /** The account is there, but the work of the trial did not get into it. */
    moveProblem: { message: string; retry: () => Promise<void>; skip: () => Promise<void> } | null;
    sharedPage: { savedAt?: string; error?: string } | null;
}


// --- Predict Types ---
export enum PredictiveModelType {
    LINEAR_REGRESSION = 'Linear Regression',
    LOGISTIC_REGRESSION = 'Logistic Regression (Binary)',
    TIME_SERIES_FORECASTING = 'Time Series Forecasting',
}

export interface PerformanceMetric {
    name: string; // e.g., "R-squared", "Mean Absolute Error"
    value: number;
    interpretation: string;
}

export interface FeatureImportance {
    feature: string;
    importance: number; // e.g., a percentage or a score
}

export interface ModelCoefficient {
    feature: string;
    coefficient: number;
    stdError: number;
    pValue: number;
}

export interface ModelSummary {
    targetVariable: string;
    featureVariables: string[];
    modelType: PredictiveModelType;
    aiSummary: string;
    formula: string; // e.g., "12.34 + 5.67 * [Ad Spend] - 2.1 * [Discount]"
    /** The two values it tells apart. Its coefficients count toward the second. Models saved earlier do not have it. */
    outcomes?: [string, string];
}

export interface PredictiveModelResult {
    id: string;
    timestamp: string;
    summary: ModelSummary;
    performanceMetrics: PerformanceMetric[];
    featureImportance: FeatureImportance[];
    coefficients: ModelCoefficient[];
    predictionVsActuals: { actual: number; predicted: number; }[];
    residuals: { predicted: number; residual: number; }[];
    /** Past values followed by the predicted ones. Only for forecasts. */
    forecast?: { label: string; actual: number | null; predicted: number | null }[];
}

export type CurrentView = 'dashboard' | 'explorer' | 'stories' | 'studio' | 'modeler' | 'settings' | 'admin' | 'templates' | 'predictive' | 'datasources' | 'insightHub' | 'summary';

export type SettingsTab = 'profile' | 'appearance' | 'ai' | 'defaults' | 'backup' | 'danger';

export type DashboardMode = 'view' | 'comment' | 'edit';

export interface UploadProgress {
    fileName: string;
    progress: number; // 0-100
    stage: 'uploading' | 'parsing' | 'error';
    message: string;
    fileSize?: number;
}

export interface DataContextProps {
    /** As imported. Steps from Clean are applied in `transformedSources`. */
    dataSources: Map<string, DataSource>;
    transformedSources: Map<string, DataSource>;
    /** Linked sources form one dataset, every other source is its own. */
    datasets: Dataset[];
    activeDataset: Dataset | undefined;
    /** The source chosen last. In a joined dataset it need not be the first one. */
    activeSourceId: string | null;
    setActiveDataset: (sourceId: string) => void;
    relationships: Relationship[];
    dataModelerLayout: DataModelerLayout;
    dataStudioCanvasLayout: DataStudioCanvasLayout;
    parameters: Parameter[];
    /** Rows and fields of the active dataset. */
    blendedData: any[];
    blendedFields: { dimensions: Field[]; measures: Field[] };
    /** The rows to calculate this field from, without repeats from a join. */
    getRowsFor: (fieldName: string) => any[];
    /** The short name, with its source while another joined source uses the same name. */
    getFieldLabel: (field: Pick<Pill, 'name' | 'simpleName'>) => string;
    /** A few rows of the active dataset with short field names, for AI prompts. */
    getSampleRows: (count: number) => Record<string, any>[];
    getWidgetDataset: (widget: WidgetState) => { dataset: Dataset | undefined; missing: string[]; rows: any[] };
    openWorkspace: (workspace: Workspace) => Promise<void>;
    /** These three give the id of the new source, or null when it could not be added. */
    addDataSourceFromFile: (file: File) => Promise<string | null>;
    loadSampleData: (sampleKey: 'sales' | 'iris' | 'both') => Promise<string | null>;
    createDataSourceFromConnection: (config: { connector: Connector; details: any; name: string; onProgress?: (rows: number) => void }) => Promise<string | null>;
    /** Asks once more for rows that could not be loaded. */
    reloadRows: (source: DataSource) => Promise<void>;
    setRefreshMinutes: (source: DataSource, minutes: number) => Promise<void>;
    /** Throws when the rows could not be saved. Nothing has changed then. */
    replaceRows: (source: DataSource, table: Pick<ImportedTable, 'rows' | 'fields'>) => Promise<void>;
    removeDataSource: (id: string) => Promise<void>;
    setRelationships: Dispatch<SetStateAction<Relationship[]>>;
    setParameters: Dispatch<SetStateAction<Parameter[]>>;
    restoreSources: (sources: BackupSource[], onProgress: (done: number) => void) => Promise<Map<string, string>>;
    setDataModelerLayout: Dispatch<SetStateAction<DataModelerLayout>>;
    setDataStudioCanvasLayout: Dispatch<SetStateAction<DataStudioCanvasLayout>>;
    getTransformationsForSource: (sourceId: string) => Transformation[];
    /** Only saves, and says whether that worked. Screens change steps through `useFieldChanges`, so that widgets follow. */
    applyTransformations: (sourceId: string, newTransforms: Transformation[]) => Promise<boolean>;
    addParameter: (p: Omit<Parameter, 'id'>) => void;
    updateParameter: (id: string, updates: Partial<Parameter>) => void;
    removeParameter: (id: string) => void;
    isDataSourcesLoading: boolean;
    uploadProgress: UploadProgress | null;
    setUploadProgress: Dispatch<SetStateAction<UploadProgress | null>>;
}

export interface DashboardContextProps extends DataContextProps {
    addTransformation: (sourceId: string, type: TransformationType, payload: any) => Promise<void>;
    removeTransformation: (sourceId: string, transformId: string) => Promise<void>;
    reorderTransformations: (sourceId: string, steps: Transformation[]) => Promise<void>;
    addCalculatedField: (sourceId: string, fieldName: string, formula: string, fieldType: FieldType) => Promise<void>;
    /** Which widgets a source or a join takes with it, as a sentence. Empty when there are none. */
    describeLossWithFields: (sourceId: string, fields: DataSource['fields']) => string;
    /** What the last update of a file changed. Kept until this browser tab is closed. */
    lastUpdate: { sourceId: string; news: NewsItem[]; previous: Pick<ImportedTable, 'rows' | 'fields'> } | null;
    /** Gives a source new rows and shows what changed. Throws when they could not be saved. */
    updateDataSource: (sourceId: string, table: Pick<ImportedTable, 'rows' | 'fields'>, options?: { isQuiet?: boolean }) => Promise<void>;
    undoUpdate: () => Promise<void>;
    /** A quiet refresh runs by itself: it stays on the page, and asks with a message instead of a dialog. */
    refreshApiDataSource: (source: DataSource, options?: { isQuiet?: boolean; onProgress?: (rows: number) => void }) => Promise<void>;
    describeLossWithout: (gone: { sourceId?: string; joinIds?: string[] }) => string;
    isWorkspacesLoading: boolean;
    loadError: string | null;
    reload: () => Promise<void>;
    performanceTimings: Map<string, number>;
    aiConfig: AIConfig | null;
    /** Why the AI settings did not load. Empty while loading and once loaded. */
    aiConfigError: string;
    reloadAiConfig: () => void;
    isAiReady: boolean;
    aiChatHistory: AiChatMessage[];
    insights: Insight[];
    themeConfig: ThemeConfig;
    dashboardDefaults: DashboardDefaults;
    contextMenu: { x: number; y: number; items: ContextMenuItem[]; label: string } | null;
    currentView: CurrentView;
    studioSourceId: string | null;
    settingsTab: SettingsTab;
    toastNotifications: ToastNotification[];
    allNotifications: ToastNotification[];
    unreadNotificationCount: number;
    isNotificationPanelOpen: boolean;
    loadingState: { isLoading: boolean; message: string; };
    scrollToWidgetId: string | null;
    dashboardMode: DashboardMode;
    isHelpModeActive: boolean;
    workspaces: Workspace[];
    activePageId: string | null;
    activePage: DashboardPage | undefined;
    widgets: WidgetState[];
    layouts: { [breakpoint: string]: WidgetLayout[] };
    globalFilters: Pill[];
    stories: Story[];
    editingStory: { story: Story; focusPageId?: string } | null;
    userTemplates: Template[];
    crossFilter: CrossFilterState;
    controlFilters: ControlFilterState;
    canUndo: boolean;
    canRedo: boolean;
    pages: DashboardPage[];
    predictiveModels: PredictiveModelResult[];
    newlyAddedPillId: string | null;
    selectedWidgetIds: string[];

    // Callbacks & Setters
    setWidgetPerformance: (widgetId: string, duration: number) => void;
    saveAiConfig: (config: AIConfig) => Promise<void>;
    sendAiChatMessage: (message: string, context?: ChatContext) => Promise<void>;
    clearAiChatHistory: () => void;
    // FIX: Changed suggestion type to AiWidgetSuggestion.
    createWidgetFromSuggestion: (suggestion: AiWidgetSuggestion) => void;
    chatContext: ChatContext;
    setChatContext: Dispatch<SetStateAction<ChatContext>>;
    setInsights: Dispatch<SetStateAction<Insight[]>>;
    generateNewInsights: () => Promise<void>;
    updateInsightStatus: (insight: Insight, status: InsightStatus) => void;
    inspectInsight: (insight: Insight) => Promise<void>;
    setThemeConfig: Dispatch<SetStateAction<ThemeConfig>>;
    toggleThemeMode: () => void;
    setThemeName: (name: string) => void;
    setDashboardDefaults: Dispatch<SetStateAction<DashboardDefaults>>;
    /** Opens where the mouse was, or below the button when the keyboard asked for it. */
    openContextMenu: (event: { clientX: number; clientY: number; currentTarget: EventTarget | null }, items: ContextMenuItem[], label: string) => void;
    closeContextMenu: () => void;
    setView: (view: CurrentView, options?: any) => void;
    removeToast: (id: string) => void;
    openNotificationPanel: () => void;
    closeNotificationPanel: () => void;
    markAllNotificationsAsRead: () => void;
    clearAllNotifications: () => void;
    setScrollToWidgetId: Dispatch<SetStateAction<string | null>>;
    setDashboardMode: Dispatch<SetStateAction<DashboardMode>>;
    toggleHelpMode: () => void;
    setWorkspaces: (updater: SetStateAction<Workspace[]>) => void;
    setActivePageId: Dispatch<SetStateAction<string | null>>;
    addPage: () => void;
    addNewPage: (template?: Partial<DashboardPage>) => string | null;
    /** Puts copies of these widgets on a page that has none. */
    fillPage: (id: string, contents: Pick<DashboardPage, 'widgets' | 'layouts'>) => void;
    removePage: (id: string) => void;
    updatePage: (pageId: string, updates: Partial<DashboardPage> | ((page: DashboardPage) => DashboardPage)) => void;
    duplicatePage: (pageId: string) => void;
    renamePage: (id: string, newName: string) => void;
    setUserTemplates: Dispatch<SetStateAction<Template[]>>;
    addBookmark: (name: string) => void;
    applyBookmark: (bookmark: Bookmark) => void;
    /** Saves the filters as they are now under the name of this view. */
    updateBookmark: (bookmark: Bookmark) => void;
    removeBookmark: (bookmarkId: string) => void;
    exportBackup: () => Promise<void>;
    exportPage: (page: DashboardPage) => Promise<void>;
    exportViews: () => Promise<void>;
    /** Opens a backup, a page or views, whichever the file holds. */
    openWorkFile: (file: Blob) => Promise<void>;
    isRowCollapsed: (path: string) => boolean;
    toggleRowCollapse: (path: string) => void;
    expandAllRows: () => void;
    collapseAllRows: (paths: string[]) => void;
    setEditingStory: Dispatch<SetStateAction<{ story: Story; focusPageId?: string } | null>>;
    handleWidgetAddToStory: (widgetId: string) => void;
    createStoryFromWidget: (widgetId: string) => void;
    addWidgetToStory: (storyId: string, widgetId: string) => void;
    saveStory: (story: Story) => Promise<void>;
    removeStory: (id: string) => void;
    handleExportDashboard: () => void;
    exportStory: (story: Story) => Promise<void>;
    exportWidget: (widget: WidgetState, format: 'CSV' | 'XLSX') => Promise<void>;
    clearApplicationState: () => void;
    addComment: (widgetId: string, position: { x: number; y: number }) => void;
    updateComment: (commentId: string, messages: DashboardCommentMessage[]) => void;
    deleteComment: (commentId: string) => void;
    runAdvancedAnalysis: (widgetId: string, analysisType: 'ANOMALY_DETECTION' | 'KEY_INFLUENCERS' | 'CLUSTERING') => Promise<void>;
    getWidgetAnalysisText: (widget: WidgetState, tone?: StoryTone) => Promise<string | null>;
    // FIX: Added 'runWidgetAnalysis' to the interface.
    runWidgetAnalysis: (widget: WidgetState, tone?: StoryTone) => Promise<void>;
    generateStoryFromPage: (pageId: string, title: string, tone: StoryTone) => Promise<void>;
    createPageFromTemplate: (template: Template, mappings: Map<string, string>) => void;
    createTemplateFromPage: (page: DashboardPage, templateDetails: Omit<Template, 'id' | 'page' | 'requiredFields'>) => void;
    handleGenerateAiDashboard: () => Promise<void>;
    /** `index` puts a deleted one back in its place. */
    addPredictiveModel: (model: PredictiveModelResult, index?: number) => void;
    deletePredictiveModel: (id: string) => void;
    openWidgetEditorModal: (widgetId?: string | null) => void;
    openEditorWith: (widget: WidgetState) => void;
    openWidgetEditorForNewWidget: (chartType?: ChartType) => void;
    saveEditingWidget: () => void;
    // FIX: Changed suggestion type to AiWidgetSuggestion.
    populateEditorFromAI: (suggestion: AiWidgetSuggestion) => void;
    resolveNlpAmbiguity: (term: string, fieldSimpleName: string) => void;
    handleNlpFilterQuery: (query: string) => Promise<void>;
    setNewlyAddedPillId: Dispatch<SetStateAction<string | null>>;
    toggleWidgetSelection: (widgetId: string) => void;
    deleteSelectedWidgets: () => void;
    duplicateSelectedWidgets: () => void;
    deselectAllWidgets: () => void;
    exportSelectedWidgets: (format: 'PDF' | 'CSV' | 'XLSX') => Promise<void>;
    discussSelectedWithAI: () => Promise<void>;
    addSelectedToStory: () => Promise<void>;
    transferWidgetToPage: (pageId: string, suggestion: AiWidgetSuggestion) => void;

    // Modal Manager props
    isWidgetEditorModalOpen: boolean;
    editingWidgetState: WidgetState | null;
    filterConfigModalState: { isOpen: boolean; pill: Pill | null; onSave: ((p: Pill) => void) | null; onBack?: () => void };
    isPageFiltersModalOpen: boolean;
    selectFieldModalState: { isOpen: boolean, onSave?: (pill: Pill) => void };
    isChatModalOpen: boolean;
    addFieldModalState: { isOpen: boolean; sourceId: string | null; initialStep?: 'formula' | 'grouping' };
    valueFormatModalState: { isOpen: boolean; pill: Pill | null; onSave: ((f: ValueFormat) => void) | null };
    confirmationModalState: { isOpen: boolean } & Confirmation | null;
    inputModalState: { isOpen: boolean; title: string; message?: string; inputLabel: string; initialValue?: string; onConfirm: (value: string) => void | Promise<void>; inputType?: string; actionLabel?: string } | null;
    isParameterModalOpen: boolean;
    isAddControlModalOpen: boolean;
    templatePreviewModalState: { isOpen: boolean; template: Template | null };
    fieldMappingModalState: { isOpen: boolean; template: Template | null; onBack?: () => void };
    createTemplateModalState: { isOpen: boolean; page: DashboardPage | null };
    isCommandPaletteOpen: boolean;
    addToStoryModalState: { isOpen: boolean; widgetId: string | null };
    splitColumnModalState: { isOpen: boolean; field: Field | null; onConfirm: (payload: any) => void };
    mergeColumnsModalState: MergeColumnsRequest | null;
    filterRowsModalState: FilterRowsRequest | null;
    unpivotRequest: UnpivotRequest | null;
    setUnpivotRequest: (request: UnpivotRequest | null) => void;
    advancedAnalysisModalState: { isOpen: boolean; result: AdvancedAnalysisResult | null; title: string };
    /** The comment in the open window. Only comments of the page on screen. */
    activeComment: DashboardComment | undefined;
    commentDraft: RefObject<string>;
    whatIfConfigModalState: { isOpen: boolean; widgetId: string | null };
    isGenerateStoryModalOpen: boolean;
    focusedWidgetId: string | null;
    dataLineageModalState: { isOpen: boolean; widgetId: string | null };
    isPerformanceAnalyzerOpen: boolean;
    isAiInsightStarterModalOpen: boolean;
    isAddDataSourceModalOpen: boolean;
    dataSourceConnectionModalState: { isOpen: boolean; connector: Connector | null };
    nlpDisambiguationModalState: { isOpen: boolean; term: string; fields: string[] };
    setEditingWidgetState: Dispatch<SetStateAction<WidgetState | null>>;
    closeWidgetEditorModal: () => void;
    updateEditingWidget: (update: Partial<WidgetState> | ((prevState: WidgetState) => WidgetState)) => void;
    openFilterConfigModal: (pill: Pill, onSave: (p: Pill) => void, onBack?: () => void) => void;
    closeFilterConfigModal: () => void;
    openPageFiltersModal: () => void;
    closePageFiltersModal: () => void;
    openSelectFieldModal: (onSave?: (pill: Pill) => void) => void;
    closeSelectFieldModal: () => void;
    openChatModal: () => void;
    closeChatModal: () => void;
    openAddFieldModal: (sourceId: string, initialStep?: 'formula' | 'grouping') => void;
    closeAddFieldModal: () => void;
    openValueFormatModal: (pill: Pill, onSave: (f: ValueFormat) => void) => void;
    closeValueFormatModal: () => void;
    openConfirmationModal: (config: Confirmation) => void;
    signOut: (next?: 'login' | 'signup') => Promise<void>;
    closeConfirmationModal: () => void;
    openInputModal: (config: { title: string; message?: string; inputLabel: string; initialValue?: string; onConfirm: (value: string) => void | Promise<void>; inputType?: string; actionLabel?: string; }) => void;
    closeInputModal: () => void;
    openParameterModal: () => void;
    closeParameterModal: () => void;
    openAddControlModal: () => void;
    closeAddControlModal: () => void;
    openTemplatePreviewModal: (template: Template) => void;
    closeTemplatePreviewModal: () => void;
    openFieldMappingModal: (template: Template, onBack?: () => void) => void;
    closeFieldMappingModal: () => void;
    openCreateTemplateModal: (page: DashboardPage) => void;
    closeCreateTemplateModal: () => void;
    openCommandPalette: () => void;
    closeCommandPalette: () => void;
    closeAddToStoryModal: () => void;
    setAddToStoryModalState: Dispatch<SetStateAction<{ isOpen: boolean; widgetId: string | null }>>;
    openSplitColumnModal: (field: Field, onConfirm: (payload: any) => void) => void;
    closeSplitColumnModal: () => void;
    openMergeColumnsModal: (request: MergeColumnsRequest) => void;
    closeMergeColumnsModal: () => void;
    openFilterRowsModal: (request: FilterRowsRequest) => void;
    closeFilterRowsModal: () => void;
    openAdvancedAnalysisModal: (result: AdvancedAnalysisResult, title: string) => void;
    closeAdvancedAnalysisModal: () => void;
    openComment: (commentId: string) => void;
    closeComment: () => void;
    explainRequest: ExplainRequest | null;
    markUpRequest: MarkUpRequest | null;
    setMarkUpRequest: (request: MarkUpRequest | null) => void;
    /** Null closes it */
    setExplainRequest: (request: ExplainRequest | null) => void;
    openWhatIfConfigModal: (widgetId: string) => void;
    closeWhatIfConfigModal: () => void;
    openGenerateStoryModal: () => void;
    closeGenerateStoryModal: () => void;
    setFocusedWidgetId: Dispatch<SetStateAction<string | null>>;
    openDataLineageModal: (widgetId: string) => void;
    closeDataLineageModal: () => void;
    saveWidget: (widget: WidgetState, placement?: Partial<Omit<WidgetLayout, 'i'>>, pageId?: string | null) => string | null;
    openPerformanceAnalyzer: () => void;
    closePerformanceAnalyzer: () => void;
    openAiInsightStarterModal: () => void;
    closeAiInsightStarterModal: () => void;
    toggleFieldInEditorShelves: (field: Field) => void;
    openAddDataSourceModal: () => void;
    closeAddDataSourceModal: () => void;
    openDataSourceConnectionModal: (connector: Connector) => void;
    closeDataSourceConnectionModal: () => void;
    openNlpDisambiguationModal: (term: string, fields: string[]) => void;
    closeNlpDisambiguationModal: () => void;
    removeWidget: (id: string) => void;
    duplicateWidget: (id: string) => void;
    setGlobalFilters: Dispatch<SetStateAction<Pill[]>>;
    addGlobalFilter: (pill: Omit<Pill, 'id'>) => void;
    setCrossFilter: Dispatch<SetStateAction<CrossFilterState>>;
    setControlFilter: (widgetId: string, filter: Pill | null) => void;
    setLayouts: (layouts: { [breakpoint: string]: WidgetLayout[] }) => void;
    undo: () => void;
    redo: () => void;
    resetDashboard: () => void;
    importInputRef: RefObject<HTMLInputElement | null>;
    handleImportDashboard: (e: React.ChangeEvent<HTMLInputElement>) => void;
}



