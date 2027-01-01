import { describe, expect, it } from 'vitest';
import { ChartType, WidgetState } from '../../utils/types';
import { Box, HelpContext, helpSteps, placeCard } from './helpSteps';

const widget = (id: string, chartType: ChartType, more: Partial<WidgetState> = {}) => ({ id, chartType, displayMode: 'chart', ...more }) as WidgetState;
const context = (more: Partial<HelpContext> = {}): HelpContext => ({ view: 'dashboard', sourceCount: 1, isGuest: false, isTouch: false, isMobile: false, ...more });
const titles = (more: Partial<HelpContext>) => helpSteps(context(more)).map(step => step.title);

describe('helpSteps', () => {
    it('speaks of a click on a chart only when a chart filters the page', () => {
        expect(titles({ page: { widgets: [widget('a', ChartType.BAR)] } })).not.toContain('Filter with a click');
        const steps = helpSteps(context({ page: { widgets: [widget('a', ChartType.PIE, { isCrossFilterSource: true }), widget('b', ChartType.BAR, { isCrossFilterSource: true })] } }));
        expect(steps.find(step => step.title === 'Filter with a click')).toMatchObject({ target: '#widget-wrapper-b [role="figure"]', text: expect.stringContaining('Click a bar') });
    });
    it('promises notes only for a chart that takes them', () => {
        const menu = (chartType: ChartType) => helpSteps(context({ page: { widgets: [widget('a', chartType)] } })).find(step => step.title === 'Widget menu')!.text;
        expect(menu(ChartType.LINE)).toContain('Notes and colors');
        expect(menu(ChartType.PIE)).not.toContain('Notes and colors');
    });
    it('explains an empty page and an app without data by the sidebar, and on a phone by its menu', () => {
        expect(titles({ page: { widgets: [] } })).toContain('Find what changed');
        expect(titles({ isMobile: true })).toEqual(['Start here', 'Menu']);
    });
    it('asks for a second source before it explains how to join two', () => {
        expect(titles({ view: 'modeler' })).toEqual(['Joins']);
        expect(titles({ view: 'modeler', sourceCount: 2 })).toEqual(['Joins', 'Canvas']);
    });
});

describe('placeCard', () => {
    const phone = { width: 390, height: 844 };
    const card = { width: 358, height: 180 };
    const overlap = (a: Box, b: Box) => a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;
    it.each<[string, Box, typeof phone]>([
        ['at the top', { top: 10, left: 300, width: 40, height: 40 }, phone],
        ['at the bottom', { top: 780, left: 20, width: 350, height: 60 }, phone],
        ['in the middle', { top: 250, left: 20, width: 350, height: 300 }, phone],
        ['as tall as the screen', { top: 60, left: 0, width: 390, height: 1400 }, phone],
        ['as tall as a wide screen', { top: 64, left: 256, width: 384, height: 836 }, { width: 1440, height: 900 }],
    ])('never covers what is %s, and stays on the screen', (_, target, screen) => {
        const placed = placeCard(target, card, screen);
        expect(overlap({ ...placed.card, ...card }, placed.mark)).toBe(false);
        expect(placed.mark.height).toBeGreaterThan(40);
        expect(placed.card.top).toBeGreaterThanOrEqual(0);
        expect(placed.card.left).toBeGreaterThanOrEqual(0);
        expect(placed.card.top + card.height).toBeLessThanOrEqual(screen.height);
        expect(placed.card.left + card.width).toBeLessThanOrEqual(screen.width);
    });
});
