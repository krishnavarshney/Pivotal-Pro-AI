import { OnboardingStep } from './types';

export const TOURS: Record<string, OnboardingStep[]> = {
    dashboard: [
        {
            elementId: 'onboarding-sidebar',
            title: 'Your menu',
            content: 'Your pages are at the top. Data holds your sources, with tabs to clean, join and browse them.',
            placement: 'right',
        },
        {
            elementId: 'onboarding-fab',
            title: 'Create Your First Widget',
            content: 'Click here to open the Widget Editor. This is where you\'ll build all your visualizations, from simple KPIs to complex charts.',
            placement: 'left',
        },
        {
            elementId: 'onboarding-filters',
            title: 'Filter Your Data',
            content: 'Filters here apply to every widget on the page.',
            placement: 'bottom',
        },
    ],
    widgetEditor: [
        {
            elementId: 'onboarding-widget-editor-fields',
            title: 'Fields',
            content: 'All the fields from your dataset are listed here. Click a field to add it, or drag it to a shelf.',
            placement: 'right',
        },
        {
            elementId: 'onboarding-widget-editor-properties',
            title: 'Build Your Chart',
            content: 'This is where you configure your visualization. Drag fields here. Categories split the chart into groups. Numbers decide how big each group is.',
            placement: 'right',
        },
        {
            elementId: 'onboarding-widget-editor-preview',
            title: 'Live Preview',
            content: 'As you configure your widget, a live preview will appear here instantly. Click "Save widget" when you\'re done.',
            placement: 'left',
        },
    ],
    dataStudio: [
        {
            elementId: 'onboarding-datastudio-sidebar',
            title: 'Steps and fields',
            content: 'Steps lists every change you made to this source, in order. Fields lists the result.',
            placement: 'right',
        },
        {
            elementId: 'onboarding-datastudio-actions',
            title: 'Add a field',
            content: 'Calculate a new field, or group values into categories.',
            placement: 'top',
        },
        {
            elementId: 'onboarding-datagrid',
            title: 'Your rows',
            content: 'Every step you add changes the rows here right away.',
            placement: 'top',
        },
    ],
    dataModeler: [
        {
            elementId: 'data-modeler-sources',
            title: 'Sources',
            content: 'Add the sources you want to join to the canvas.',
            placement: 'right',
        },
        {
            elementId: 'data-modeler-canvas',
            title: 'Join two sources',
            content: 'Drag a field from one source onto the matching field of another.',
            placement: 'bottom',
        },
        {
            elementId: 'data-modeler-inspector',
            title: 'Join details',
            content: 'Click the line between two sources to change how they are joined.',
            placement: 'left',
        },
    ],
    stories: [
        {
            elementId: 'story-view-header-actions',
            title: 'New story',
            content: 'Put your charts on slides, say what each one shows, and present them.',
            placement: 'bottom',
        },
    ],
    predictive: [
        {
            elementId: 'predictive-step-1',
            title: 'Select Model Type',
            content: 'Start by choosing the type of prediction you want to make, such as predicting a number (Regression) or a category (Classification).',
            placement: 'right',
        },
        {
            elementId: 'predictive-step-2',
            title: 'Select Target Variable',
            content: 'This is the specific field you want the model to predict.',
            placement: 'right',
        },
        {
            elementId: 'predictive-step-3',
            title: 'Select Feature Variables',
            content: 'The fields that you think influence it.',
            placement: 'right',
        },
        {
            elementId: 'predictive-run-button',
            title: 'Run the Model',
            content: 'The results appear on the right.',
            placement: 'top',
        },
    ]
};