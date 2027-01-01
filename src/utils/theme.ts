import { THEME_DEFINITIONS } from './constants';
import { CustomThemeConfig, ThemeConfig } from './types';

/** A saved theme that no longer exists becomes Pivotal Pro. Light or dark and the custom colours are kept. */
export const resolveTheme = (saved: ThemeConfig): ThemeConfig =>
    saved.name === 'custom' || THEME_DEFINITIONS.some(t => t.id === saved.name)
        ? saved
        : { ...saved, name: 'pivotal-pro' };

export const channels = (hex: string) => {
    const full = hex.length < 6 ? hex.replace(/[0-9a-f]/gi, '$&$&') : hex;
    return [1, 3, 5].map(i => parseInt(full.slice(i, i + 2), 16));
};

export const linear = (v: number) => v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4;

export const contrast = (a: string, b: string) => {
    const [high, low] = [a, b].map(hex => {
        const [r, g, bl] = channels(hex).map(linear);
        return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    }).sort((x, y) => y - x);
    return (high + 0.05) / (low + 0.05);
};

/** Black or white, whichever reads better on a hex colour */
export const textOn = (hex: string) => contrast(hex, '#000000') > contrast(hex, '#ffffff') ? '#000000' : '#ffffff';

/** `share` of one hex colour over another, as color-mix(in srgb) would */
export const mix = (top: string, under: string, share: number) => {
    const below = channels(under);
    return '#' + channels(top).map((v, i) => Math.round(v * share + below[i] * (1 - share)).toString(16).padStart(2, '0')).join('');
};

const FONTS = { sans: "'Inter', sans-serif", serif: "'Playfair Display', serif", mono: "'Space Mono', monospace" };
// Pivotal Pro's own button colours, for light and for dark surfaces
const BRAND = ['#2450e6', '#6b93ff'];
const DANGER = ['#b81e1e', '#f87171'];

/** A chosen card colour is not used when the text cannot be read on it. Settings says so beside the picker. */
export const isCardUnused = ({ background, card, foreground }: CustomThemeConfig = {}) =>
    Boolean(card) && contrast(foreground || textOn(background || card!), card!) < 4.5;

/** The CSS variables a custom theme sets on top of Pivotal Pro */
export const customThemeVars = (custom: CustomThemeConfig = {}) => {
    const { primary, accent, background, foreground, radius, font } = custom;
    const card = isCardUnused(custom) ? undefined : custom.card;
    const vars: Record<string, string> = {};
    const set = (value: string | undefined, ...names: string[]) => value && names.forEach(name => { vars[name] = value; });

    // One chosen surface or text colour means none of the base theme's can stay, or they clash with it
    const page = background || card || (foreground && textOn(foreground));
    if (page) {
        const text = foreground || textOn(page);
        const surface = card || mix(text, page, 0.03);
        set(page, '--background');
        set(text, '--foreground', '--card-foreground', '--popover-foreground', '--secondary-foreground', '--accent-foreground');
        set(surface, '--card', '--popover');
        set(mix(text, page, 0.06), '--secondary', '--muted', '--accent');
        // Secondary text is quieter than the rest, as far as it stays readable on every surface
        const surfaces = [page, surface, mix(text, page, 0.06)];
        let share = 0.72;
        while (share < 1 && surfaces.some(s => contrast(mix(text, page, share), s) < 4.5)) share += 0.01;
        set(mix(text, page, Math.min(share, 1)), '--muted-foreground');
        set(mix(text, page, 0.15), '--border');
        set(mix(text, page, 0.25), '--input');

        // The base red can vanish on a chosen page. Where neither red reads, the sign still says it is a loss.
        const danger = DANGER.find(c => contrast(c, page) >= 4.5 && contrast(c, surface) >= 4.5) || text;
        set(danger, '--destructive');
        set(textOn(danger), '--destructive-foreground');
    }
    const button = primary || (page && (BRAND.find(c => contrast(c, page) >= 4.5 && contrast(c, vars['--card']) >= 4.5) || vars['--foreground']));
    set(button, '--primary', '--ring', '--highlight');
    set(button && textOn(button), '--primary-foreground');
    set(button && '#ffffff', '--ink-mark');
    set(accent, '--accent');
    set(accent && textOn(accent), '--accent-foreground');
    if (radius !== undefined) vars['--radius'] = `${radius}rem`;
    set(font && FONTS[font], '--font-sans', '--font-display');
    return vars;
};

/** Charts draw on a canvas, so a custom theme hands them the colours of the card they sit on. */
export const chartSurface = ({ name, mode, custom }: ThemeConfig) => {
    const vars = name === 'custom' ? customThemeVars(custom) : {};
    const panel = vars['--card'];
    if (!panel) return { mode };
    const text = vars['--card-foreground'];
    return {
        mode: textOn(panel) === '#ffffff' ? 'dark' as const : 'light' as const,
        // The page's border colour glares on a card at the other end, so gridlines get their own
        colors: { text, muted: vars['--muted-foreground'], line: mix(text, panel, 0.15), panel },
    };
};
