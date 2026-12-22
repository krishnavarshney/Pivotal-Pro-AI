import { describe, expect, it } from 'vitest';
import { chartSurface, contrast, customThemeVars, resolveTheme } from './theme';

describe('resolveTheme', () => {
    it('moves a deleted theme to Pivotal Pro and keeps light or dark', () => {
        expect(resolveTheme({ name: 'sakura', mode: 'dark' })).toEqual({ name: 'pivotal-pro', mode: 'dark' });
        expect(resolveTheme({ name: 'bauhaus', mode: 'light' })).toEqual({ name: 'pivotal-pro', mode: 'light' });
    });

    it('leaves the kept themes and custom themes alone', () => {
        for (const name of ['pivotal-pro', 'graphite', 'executive', 'custom']) {
            const saved = { name, mode: 'dark' as const, custom: { primary: '#ff0000' } };
            expect(resolveTheme(saved)).toBe(saved);
        }
    });
});

describe('customThemeVars', () => {
    it('sets only what was chosen', () => {
        expect(customThemeVars()).toEqual({});
        expect(customThemeVars({ radius: 0 })).toEqual({ '--radius': '0rem' });
    });

    it('picks readable text for a chosen button colour', () => {
        expect(customThemeVars({ primary: '#eab308' })['--primary-foreground']).toBe('#000000');
        expect(customThemeVars({ primary: '#334155' })['--primary-foreground']).toBe('#ffffff');
        expect(customThemeVars({ primary: '#fff' })['--primary-foreground']).toBe('#000000');
    });

    // The base theme is dark-on-light or light-on-dark, so each case is the opposite of its mode
    it.each([
        ['light mode, dark page', { background: '#0f172a', foreground: '#ffffff' }],
        ['dark mode, light page', { background: '#ffffff', foreground: '#0f172a' }],
        ['only white text', { foreground: '#ffffff' }],
        ['only dark text', { foreground: '#0f172a' }],
        ['only a dark background', { background: '#0f172a' }],
        ['only a dark card', { card: '#334155' }],
    ])('keeps text readable: %s', (_, custom) => {
        const v = customThemeVars(custom);
        const pairs = [
            ['foreground', 'background'], ['card-foreground', 'card'], ['popover-foreground', 'popover'],
            ['secondary-foreground', 'secondary'], ['foreground', 'muted'], ['muted-foreground', 'muted'],
            ['muted-foreground', 'background'], ['accent-foreground', 'accent'], ['primary-foreground', 'primary'],
            ['primary', 'background'], ['destructive', 'background'], ['destructive', 'card'], ['destructive-foreground', 'destructive'],
        ];
        for (const [text, surface] of pairs) {
            expect(contrast(v[`--${text}`], v[`--${surface}`]), `${text} on ${surface}`).toBeGreaterThanOrEqual(4.5);
        }
        expect(v['--border']).toBeDefined();
        expect(v['--input']).toBeDefined();
    });

    // No one red reads on both white and a dark card, and figures sit on the card
    it('with a white page and a dark card, keeps text and the red readable on the card', () => {
        const v = customThemeVars({ background: '#ffffff', card: '#0f172a' });
        expect(contrast(v['--card-foreground'], v['--card'])).toBeGreaterThanOrEqual(4.5);
        expect(contrast(v['--destructive'], v['--card'])).toBeGreaterThanOrEqual(4.5);
        expect(contrast(v['--destructive-foreground'], v['--destructive'])).toBeGreaterThanOrEqual(4.5);
    });

    it('keeps a chosen accent and gives it readable text', () => {
        const v = customThemeVars({ background: '#0f172a', accent: '#eab308' });
        expect(v['--accent']).toBe('#eab308');
        expect(v['--accent-foreground']).toBe('#000000');
    });
});

describe('chartSurface', () => {
    it('follows the light or dark switch for the built-in themes', () => {
        const custom = { background: '#0f172a' };
        for (const name of ['pivotal-pro', 'graphite', 'executive']) {
            expect(chartSurface({ name, mode: 'light', custom })).toEqual({ mode: 'light' });
            expect(chartSurface({ name, mode: 'dark' })).toEqual({ mode: 'dark' });
        }
        expect(chartSurface({ name: 'custom', mode: 'dark', custom: { primary: '#eab308' } })).toEqual({ mode: 'dark' });
    });

    it.each([
        ['light', 'dark', { background: '#0f172a' }],
        ['dark', 'light', { background: '#ffffff' }],
        ['light', 'dark', { background: '#ffffff', card: '#0f172a' }],
    ] as const)('in %s mode reads a %s card', (mode, expected, custom) => {
        const { mode: seen, colors } = chartSurface({ name: 'custom', mode, custom });
        expect(seen).toBe(expected);
        expect(contrast(colors!.text, colors!.panel)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(colors!.muted, colors!.panel)).toBeGreaterThanOrEqual(4.5);
        // Gridlines stay quiet
        expect(contrast(colors!.line, colors!.panel)).toBeLessThan(2);
    });
});
