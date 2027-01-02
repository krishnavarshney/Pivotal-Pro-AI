import { ChartType, CurrentView, DashboardPage } from '../../utils/types';
import { canHaveNotes } from '../../utils/markUp';
import { MOD_KEY } from '../ui/Kbd';

export interface HelpStep {
    /** A selector. A step is left out while nothing on the screen matches it, like the sidebar on a phone. */
    target: string;
    title: string;
    text: string;
}

export interface HelpContext {
    view: CurrentView;
    page?: Pick<DashboardPage, 'widgets'>;
    sourceCount: number;
    isGuest: boolean;
    /** No mouse: the toolbar of a widget is only its menu */
    isTouch: boolean;
    /** The sidebar is a menu that is closed by now, though it may still be sliding away */
    isMobile: boolean;
}

const at = (name: string) => `[data-help="${name}"]`;

const MENU: HelpStep = { target: at('menu'), title: 'Menu', text: 'Your pages, your data, Find what changed, Predict, Stories and this help are in here.' };

const SIDEBAR: HelpStep[] = [
    { target: at('Data'), title: 'Data', text: 'Add files, clean them, join them, and look through the rows.' },
    { target: at('Find what changed'), title: 'Find what changed', text: 'Lists what stands out in your data, such as a drop or an unusual value. A good start when you do not know what to look for.' },
    { target: `${at('Predict')}:enabled`, title: 'Predict', text: 'Estimates a number or an outcome from your own data, or continues a number into the future.' },
    { target: `${at('Stories')}:enabled`, title: 'Stories', text: 'Put your charts on slides, then present them full screen or save them as PowerPoint.' },
    { target: at('Help'), title: 'Help', text: 'Open this again at any time. It explains the screen you are on.' },
];

const pageSteps = ({ page, isGuest, isTouch, isMobile }: HelpContext): HelpStep[] => {
    const widgets = page?.widgets ?? [];
    const charts = widgets.filter(widget => widget.displayMode === 'chart' && widget.chartType !== ChartType.KPI);
    const clickable = charts.filter(widget => widget.isCrossFilterSource);
    const filtering = clickable.find(widget => widget.chartType === ChartType.BAR) ?? clickable[0];
    // The one whose menu has everything that is named here
    const explained = charts.find(canHaveNotes) ?? charts[0] ?? widgets[0];
    const within = (id: string | undefined, selector: string) => `#widget-wrapper-${id} ${selector}`;
    const menu = within(explained?.id, at('widget-menu'));
    const click = isTouch ? 'Tap' : 'Click';

    return [
        { target: at('page-filters'), title: 'Page filters', text: 'Show only part of your data, such as one product or one year. It changes the whole page at once.' },
        ...(filtering ? [{ target: within(filtering.id, '[role="figure"]'), title: `Filter with a ${click.toLowerCase()}`, text: `${click} ${filtering.chartType === ChartType.BAR ? 'a bar' : 'one part'} and the other widgets show only that. ${click} it again to see everything.` }] : []),
        ...(isTouch ? [] : [{ target: within(explained?.id, at('chart-type')), title: 'Another chart', text: 'Point at a widget to see these buttons. This one shows the same numbers as another chart, such as a line or a pie.' }]),
        {
            target: menu, title: 'Widget menu',
            text: `Edit the widget or open it large with Focus.${explained && canHaveNotes(explained) ? ' Notes and colors is for writing down what happened.' : ''}${isTouch && charts.length > 0 ? ' Chart type turns it into another chart.' : ''}`,
        },
        { target: menu, title: 'Why did it change?', text: 'In the same menu, choose Analyze and then Explain the change. It shows what made a number go up or down. Your data needs a date for it.' },
        { target: at('mode'), title: 'Change the page', text: 'Choose Edit mode to add, move and resize widgets. Comment mode is for leaving a remark on one.' },
        { target: at('new-widget'), title: 'New widget', text: 'Pick fields and a chart type, and it is added to this page.' },
        { target: at('views'), title: 'Saved views', text: `Keep the filters you have now under a name, and go back to them later with one ${click.toLowerCase()}.` },
        {
            target: at('actions'), title: 'Share and export',
            text: isGuest ? 'Save the page as a PDF here. Sharing it with a link works once you have an account.' : 'Share page makes a link that opens without an account. You can also save the page as a PDF.',
        },
        { target: at('search'), title: 'Search', text: `Type a few letters to jump to a page, a widget or an action. ${MOD_KEY} K opens it on every screen.` },
        { target: at('undo'), title: 'Undo', text: 'Takes back your last change to a page, such as a deleted widget. The arrow next to it brings the change back.' },
        ...(isMobile ? [MENU] : SIDEBAR),
    ];
};

const sourceSteps = ({ isGuest }: HelpContext): HelpStep[] => [
    { target: at('add-data'), title: 'Add data', text: isGuest ? 'Add a CSV, Excel or JSON file. You can also drop one anywhere in this window.' : 'Add a CSV, Excel or JSON file, or connect a Google Sheet. You can also drop a file anywhere in this window.' },
    { target: at('summary'), title: 'Summary', text: 'See what is in the data, what looks wrong, and a page you can create from it.' },
    { target: at('update-file'), title: 'Update file', text: 'Use this when you have a newer version of the file. Your pages, joins and cleaning steps stay.' },
    { target: `${at('Clean')}:enabled`, title: 'Clean', text: 'Rename columns, fix values and add new columns. Your own file does not change.' },
    { target: `${at('Join')}:enabled`, title: 'Join', text: 'Put two sources together that share a column, such as a customer number.' },
    { target: `${at('Browse')}:enabled`, title: 'Browse', text: 'Look through every row. You can search, sort and filter them.' },
];

const joinSteps = ({ sourceCount }: HelpContext): HelpStep[] => (sourceCount < 2 ? [
    { target: '[aria-label="Joins"]', title: 'Joins', text: 'A join puts two sources together by a column they share, such as a customer number. Add a second source under Sources first.' },
] : [
    { target: '[aria-label="Joins"]', title: 'Joins', text: 'Choose two sources and the column they share. You see how many rows match before you add the join.' },
    { target: at('canvas'), title: 'Canvas', text: 'Add sources from the list to see their columns. Drag one column onto the matching one of another source to join them. A line shows the join.' },
]);

const STEPS: Partial<Record<CurrentView, HelpStep[]>> = {
    studio: [
        { target: '[aria-label^="Source to clean"]', title: 'Source', text: 'The data you are cleaning. Choose another source here.' },
        { target: `${at('steps')}, [aria-label="Steps and fields"]`, title: 'Steps', text: 'Each change is listed here as a step, below suggestions for what looks wrong. Remove a step to take it back.' },
        { target: at('calculate'), title: 'New columns', text: 'Calculated field makes a column from others, such as price times amount. The buttons around it group values, filter rows and merge columns.' },
        { target: '[aria-label^="Options for"]', title: 'Column menu', text: 'Every column has this menu. Use it to rename a column, split it or fill its empty cells.' },
        { target: '[aria-label="Parameters"]', title: 'Parameters', text: 'A value with a name, such as a tax rate, that you can use in formulas and change in one place.' },
    ],
    explorer: [
        { target: '[aria-label^="Dataset:"]', title: 'Dataset', text: 'The data you are looking at. Joined sources are one entry in this list.' },
        { target: '[placeholder="Search all rows"]', title: 'Search all rows', text: 'Finds the rows that have your words in any column.' },
        { target: `${at('add-filter')}, [aria-label="Active filters"], [aria-label="Filters"]`, title: 'Filters', text: 'Keep only some rows, such as one region. It changes this table and not your pages.' },
        { target: '[aria-label="Columns"], [aria-label="Fields"]', title: 'Fields', text: 'Under Manage columns you can hide the ones you do not need.' },
        { target: 'main th button', title: 'Sort', text: 'Choose a column name to sort by it. Choose it again for the other direction.' },
    ],
    insightHub: [
        { target: '[aria-label^="Dataset:"]', title: 'Dataset', text: 'The data that was searched. Choose another one and the list changes.' },
        { target: at('finding'), title: 'A finding', text: 'Something that stands out, with the numbers behind it. Make a chart opens it in the editor, so you can put it on a page.' },
        { target: '[aria-label="Show"]', title: 'Saved findings', text: 'Save a finding and it stays under Saved. Dismiss hides one you do not need.' },
    ],
    predictive: [
        { target: '[aria-label="Question"] fieldset', title: 'Pick a question', text: 'Choose what you want to know. A question your data cannot answer says what is missing.' },
        { target: '[aria-label="Question"] select', title: 'The number or outcome', text: 'What the answer is about, such as sales. The answer changes at once.' },
        { target: at('answer'), title: 'The answer', text: 'The first line says what to expect and how far off it usually is. The line below says whether that is better than a guess.' },
        { target: '[aria-label="Saved answers"]', title: 'Saved answers', text: 'The answers you saved. Open one again, or delete it.' },
    ],
    stories: [
        { target: at('new-story'), title: 'New story', text: 'A story is a set of slides with your widgets on them. Start one here.' },
        { target: at('present'), title: 'Present', text: 'Shows the slides one by one. You can go full screen and read your notes.' },
        { target: at('powerpoint'), title: 'PowerPoint', text: 'Saves the slides as a PowerPoint file.' },
        { target: at('add-slide'), title: 'Add slide', text: 'Add a title, text or one of your widgets. Drag the slides below to change their order.' },
        { target: at('save-story'), title: 'Save the story', text: 'Keeps your changes and goes back to your stories, where you can present it.' },
    ],
};

/** All pages, the templates, the settings and an app without data. */
const startSteps = ({ isMobile }: HelpContext): HelpStep[] => [
    { target: at('choose-file'), title: 'Start here', text: 'Choose a file with your data. You then see what is in it and get a page to start from.' },
    ...(isMobile ? [MENU] : [
        { target: at('All pages'), title: 'All pages', text: 'Every page you have made. A page holds your charts, tables and numbers.' },
        { target: at('New page'), title: 'New page', text: 'Start with an empty page or with a template.' },
        ...SIDEBAR,
    ]),
];

export const helpSteps = (context: HelpContext): HelpStep[] => {
    const { view, page } = context;
    if (view === 'dashboard' && page?.widgets.length) return pageSteps(context);
    if (view === 'datasources' || view === 'summary') return sourceSteps(context);
    if (view === 'modeler') return joinSteps(context);
    return STEPS[view] ?? startSteps(context);
};

export interface Box { top: number; left: number; width: number; height: number }

const GAP = 12;
const EDGE = 16;
/** The highlight is a little larger than what it marks. */
const PAD = 4;

/** Where the card goes, next to what it explains, and what is marked. Something too large for both is marked only as far as the card leaves it free. */
export const placeCard = (target: Box, card: Pick<Box, 'width' | 'height'>, screen: Pick<Box, 'width' | 'height'>): { card: { top: number; left: number }; mark: Box } => {
    const top = Math.max(0, target.top - PAD);
    const left = Math.max(0, target.left - PAD);
    const bottom = Math.min(screen.height, target.top + target.height + PAD);
    const right = Math.min(screen.width, target.left + target.width + PAD);
    const mark = { top, left, width: right - left, height: bottom - top };
    const inside = (value: number, size: number, limit: number) => Math.max(EDGE, Math.min(value, limit - size - EDGE));
    const middle = inside((left + right - card.width) / 2, card.width, screen.width);
    const beside = inside((top + bottom - card.height) / 2, card.height, screen.height);

    if (bottom + GAP + card.height + EDGE <= screen.height) return { mark, card: { top: bottom + GAP, left: middle } };
    if (top - GAP - card.height >= EDGE) return { mark, card: { top: top - GAP - card.height, left: middle } };
    if (right + GAP + card.width + EDGE <= screen.width) return { mark, card: { top: beside, left: right + GAP } };
    if (left - GAP - card.width >= EDGE) return { mark, card: { top: beside, left: left - GAP - card.width } };
    const low = screen.height - card.height - EDGE;
    return { mark: { ...mark, height: Math.max(0, low - GAP - top) }, card: { top: low, left: middle } };
};
