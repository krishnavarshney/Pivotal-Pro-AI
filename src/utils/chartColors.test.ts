import { describe, expect, it } from 'vitest';
import { getPalette } from './constants';
import { contrast } from './theme';

const CARDS: [string, string, string][] = [['pivotal-pro', '#ffffff', '#161c1d'], ['graphite', '#ffffff', '#171717'], ['executive', '#fdfcf9', '#1a1d23']];

describe('chart colours', () => {
    it('follow the theme, also for charts saved with the default palette', () => {
        expect(getPalette('Pivotal Pro', false, 'pivotal-pro')).toEqual(getPalette(undefined, false, 'pivotal-pro'));
        expect(new Set(CARDS.map(([theme]) => getPalette('Pivotal Pro', false, theme)[0])).size).toBe(3);
        expect(getPalette(undefined, true, 'custom')).toEqual(getPalette(undefined, true, 'pivotal-pro'));
    });

    it('leave a palette that someone chose alone', () => {
        expect(getPalette('Ocean', false, 'graphite')).toEqual(getPalette('Ocean', true, 'executive'));
    });

    it.each(CARDS)('can be seen on the cards of %s', (theme, light, dark) => {
        for (const color of getPalette(undefined, false, theme)) expect(contrast(color, light), color).toBeGreaterThanOrEqual(3);
        for (const color of getPalette(undefined, true, theme)) expect(contrast(color, dark), color).toBeGreaterThanOrEqual(3);
    });
});
