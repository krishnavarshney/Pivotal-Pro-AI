import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BASE, channels, chartSurface, contrast, customThemeVars, isCardUnused, mix, resolveTheme } from './theme';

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
        ['a mid-tone card on a white page', { background: '#ffffff', card: '#808080', foreground: '#000000' }],
        ['only a mid-tone card', { card: '#8a8a8a' }],
    ])('keeps text readable: %s', (_, custom) => {
        const v = customThemeVars(custom);
        const pairs = [
            ['foreground', 'background'], ['card-foreground', 'card'], ['popover-foreground', 'popover'],
            ['secondary-foreground', 'secondary'], ['foreground', 'muted'], ['muted-foreground', 'muted'],
            ['muted-foreground', 'background'], ['muted-foreground', 'card'], ['accent-foreground', 'accent'], ['primary-foreground', 'primary'],
            ['primary', 'background'], ['destructive', 'background'], ['destructive', 'card'], ['destructive-foreground', 'destructive'],
        ];
        for (const [text, surface] of pairs) {
            expect(contrast(v[`--${text}`], v[`--${surface}`]), `${text} on ${surface}`).toBeGreaterThanOrEqual(4.5);
        }
        expect(v['--border']).toBeDefined();
        expect(v['--input']).toBeDefined();
    });

    const AWKWARD = ['#000000', '#0a0a14', '#1e1b4b', '#7c3aed', '#808080', '#ef4444', '#eab308', '#fef9c3', '#fafafa', '#ffffff'];
    const PAGES = [{}, { background: '#ffffff' }, { background: '#101014', foreground: '#ffffff' }, { card: '#334155' }];

    /** The colours on screen: what the theme sets, and Pivotal Pro's own for the rest */
    const seen = (custom: Parameters<typeof customThemeVars>[0], mode: 'light' | 'dark') => {
        const v = customThemeVars(custom, mode);
        const base = BASE[mode];
        return {
            v,
            page: v['--background'] || base.page, card: v['--card'] || base.card, popover: v['--popover'] || base.popover, muted: v['--muted'] || base.muted,
            text: v['--foreground'] || base.text, mutedText: v['--muted-foreground'] || base.mutedText, danger: v['--destructive'] || base.danger,
        };
    };

    it.each(['light', 'dark'] as const)('keeps words and icons in any primary colour readable in %s mode', mode => {
        for (const page of PAGES) for (const primary of AWKWARD) for (const accent of [undefined, ...AWKWARD]) {
            const s = seen({ ...page, primary, accent }, mode);
            // Buttons keep the colour that was picked
            expect(s.v['--primary']).toBe(primary);
            expect(contrast(s.v['--primary-foreground'], primary)).toBeGreaterThanOrEqual(4.5);
            const open = [s.page, s.card, s.popover];
            const washes = open.map(under => mix(primary, under, 0.1));
            for (const under of [...open, s.muted, s.v['--accent'] || s.muted, ...washes]) {
                expect(contrast(s.v['--primary-text'], under), JSON.stringify({ page, primary, accent, under })).toBeGreaterThanOrEqual(4.5);
            }
            expect(s.v['--ring']).toBe(s.v['--primary-text']);
        }
    });

    it('leaves a primary colour that already reads as it is', () => {
        expect(customThemeVars({ primary: '#0f766e' }, 'light')['--primary-text']).toBe('#0f766e');
        expect(customThemeVars({ primary: '#a5b4fc' }, 'dark')['--primary-text']).toBe('#a5b4fc');
    });

    it.each(['light', 'dark'] as const)('keeps the hover surface quiet under any accent in %s mode', mode => {
        for (const page of PAGES) for (const accent of AWKWARD) {
            const s = seen({ ...page, accent }, mode);
            const hover = s.v['--accent'];
            const about = JSON.stringify({ page, accent, hover });
            // Near the card, not a block of colour
            expect(contrast(hover, s.card), about).toBeLessThan(2);
            for (const text of [s.text, s.mutedText, s.danger]) expect(contrast(text, hover), about).toBeGreaterThanOrEqual(4.5);
        }
        // The chosen colour still shows
        const warmth = (hex: string) => channels(hex)[0] - channels(hex)[2];
        expect(warmth(customThemeVars({ accent: '#eab308' }, mode)['--accent'])).toBeGreaterThan(warmth(BASE[mode].muted) + 10);
    });

    it('knows the colours styles.css gives Pivotal Pro', () => {
        const css = readFileSync('src/styles.css', 'utf8');
        const names = { page: 'background', card: 'card', popover: 'popover', muted: 'muted', text: 'foreground', mutedText: 'muted-foreground', primary: 'primary', danger: 'destructive' };
        for (const mode of ['light', 'dark'] as const) {
            const block = css.split(mode === 'dark' ? '\nbody.dark[data-theme="pivotal-pro"] {' : '\nbody[data-theme="pivotal-pro"] {')[1].split('\n}')[0];
            for (const [key, name] of Object.entries(names)) {
                const [h, s, l] = block.match(new RegExp(`--${name}-values: ([^;]+);`))![1].split(' ').map(parseFloat);
                const rgb = [0, 8, 4].map(n => {
                    const k = (n + h / 30) % 12;
                    return 255 * (l / 100 - s / 100 * Math.min(l / 100, 1 - l / 100) * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
                });
                channels(BASE[mode][key as keyof typeof names]).forEach((v, i) => expect(Math.abs(v - rgb[i]), `${mode} ${name}`).toBeLessThan(2));
            }
        }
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
        ['light', 'light', { background: '#ffffff', card: '#0f172a' }],
    ] as const)('in %s mode reads a %s card', (mode, expected, custom) => {
        const { mode: seen, colors } = chartSurface({ name: 'custom', mode, custom });
        expect(seen).toBe(expected);
        expect(contrast(colors!.text, colors!.panel)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(colors!.muted, colors!.panel)).toBeGreaterThanOrEqual(4.5);
        // Gridlines stay quiet
        expect(contrast(colors!.line, colors!.panel)).toBeLessThan(2);
    });
});

describe('isCardUnused', () => {
    it('drops a card the text cannot be read on, and the theme then ignores it', () => {
        const custom = { background: '#ffffff', card: '#0f172a' };
        expect(isCardUnused(custom)).toBe(true);
        expect(customThemeVars(custom)).toEqual(customThemeVars({ background: '#ffffff' }));
    });

    it('keeps a card that suits the text', () => {
        for (const custom of [{ card: '#0f172a' }, { background: '#ffffff', card: '#0f172a', foreground: '#ffffff' }]) {
            expect(isCardUnused(custom)).toBe(false);
            expect(customThemeVars(custom)['--card']).toBe('#0f172a');
        }
        expect(isCardUnused()).toBe(false);
    });

    // The note in Settings and the theme must never disagree
    it('matches what the theme does for every choice of swatches', () => {
        const swatches = [undefined, '#ffffff', '#0f172a', '#e2e8f0', '#334155', '#ef4444', '#eab308', '#0ea5e9'];
        for (const background of swatches) for (const foreground of swatches) for (const card of swatches.slice(1)) {
            const custom = { background, foreground, card };
            const vars = customThemeVars(custom);
            if (isCardUnused(custom)) {
                expect(vars, JSON.stringify(custom)).toEqual(customThemeVars({ background, foreground }));
            } else {
                expect(vars['--card'], JSON.stringify(custom)).toBe(card);
                expect(contrast(vars['--card-foreground'], card!)).toBeGreaterThanOrEqual(4.5);
            }
        }
    });
});
