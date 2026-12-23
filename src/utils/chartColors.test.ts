import { describe, expect, it } from 'vitest';
import { getPalette, separation } from './chartColors';
import { contrast } from './theme';
import { CustomThemeConfig } from './types';

const CARDS = [['pivotal-pro', '#ffffff', '#161c1d'], ['graphite', '#ffffff', '#171717'], ['executive', '#fdfcf9', '#1a1d23']];
const light = (name: string) => ({ name, mode: 'light' as const });
const dark = (name: string) => ({ name, mode: 'dark' as const });
const own = (custom: CustomThemeConfig, mode: 'light' | 'dark' = 'light') => getPalette(undefined, { name: 'custom', mode, custom });

describe('chart colours', () => {
    it('follow the theme, also for charts saved with the default palette', () => {
        expect(getPalette('Pivotal Pro', light('pivotal-pro'))).toEqual(getPalette(undefined, light('pivotal-pro')));
        expect(new Set(CARDS.map(([theme]) => getPalette('Pivotal Pro', light(theme))[0])).size).toBe(3);
    });

    it('leave a palette that someone chose alone', () => {
        expect(getPalette('Ocean', light('graphite'))).toEqual(getPalette('Ocean', { ...dark('custom'), custom: { primary: '#7c3aed' } }));
    });

    it.each(CARDS)('can be seen on the cards of %s', (theme, day, night) => {
        for (const color of getPalette(undefined, light(theme))) expect(contrast(color, day), color).toBeGreaterThanOrEqual(3);
        for (const color of getPalette(undefined, dark(theme))) expect(contrast(color, night), color).toBeGreaterThanOrEqual(3);
    });
});

describe('chart colours of a custom theme', () => {
    const ACCENTS = ['#7c3aed', '#dc2626', '#ea580c', '#facc15', '#16a34a', '#0ea5e9', '#2563eb', '#1e3a8a', '#ec4899', '#000000', '#ffffff'];

    it('start with the primary colour, then the accent, then teal', () => {
        expect(own({ primary: '#7c3aed', accent: '#dc2626' })[0]).toBe('#7c3aed');
        expect(own({ accent: '#dc2626' })[0]).toBe('#dc2626');
        expect(own({})).toEqual(getPalette(undefined, light('pivotal-pro')));
        // Kept from an earlier custom theme, but not in use
        expect(getPalette(undefined, { ...light('graphite'), custom: { primary: '#7c3aed' } })).toEqual(getPalette(undefined, light('graphite')));
    });

    it.each(ACCENTS)('stay visible and apart with %s', accent => {
        const cases: [string, string[]][] = [
            ['#ffffff', own({ primary: accent })], ['#161c1d', own({ primary: accent }, 'dark')],
            ...['#0f172a', '#fef3c7'].map((card): [string, string[]] => [card, own({ primary: accent, background: card, card })]),
        ];
        for (const [card, palette] of cases) {
            expect(new Set(palette).size).toBe(7);
            for (const color of palette) expect(contrast(color, card), `${color} on ${card}`).toBeGreaterThanOrEqual(3);
            // Under 1 a chart needs its legend. Green and sky blue on a cream card are the closest call, at 0.73.
            palette.forEach((a, i) => palette.slice(0, i).forEach((b, j) => {
                if (i < 4 || i - j === 1) expect(separation(a, b), `${a} ${b} on ${card}`).toBeGreaterThanOrEqual(0.7);
            }));
        }
    });

    it('drop the group colour that looks like the accent', () => {
        expect(own({ primary: '#2563eb' })).not.toContain('#2971c6');
    });
});
