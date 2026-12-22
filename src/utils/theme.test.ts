import { describe, expect, it } from 'vitest';
import { customThemeVars, resolveTheme } from './theme';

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

    it('derives muted colours when the background changes', () => {
        expect(customThemeVars({ background: '#0f172a' })['--muted-foreground']).toContain('var(--background)');
    });
});
