import { THEME_DEFINITIONS } from './constants';
import { CustomThemeConfig, ThemeConfig } from './types';

/** A saved theme that no longer exists becomes Pivotal Pro. Light or dark and the custom colours are kept. */
export const resolveTheme = (saved: ThemeConfig): ThemeConfig =>
    saved.name === 'custom' || THEME_DEFINITIONS.some(t => t.id === saved.name)
        ? saved
        : { ...saved, name: 'pivotal-pro' };

/** Black or white, whichever reads better on a hex colour */
const textOn = (hex: string) => {
    const full = hex.length < 6 ? hex.replace(/[0-9a-f]/gi, '$&$&') : hex;
    const [r, g, b] = [1, 3, 5].map(i => {
        const c = parseInt(full.slice(i, i + 2), 16) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return (luminance + 0.05) / 0.05 > 1.05 / (luminance + 0.05) ? '#000000' : '#ffffff';
};

const FONTS = { sans: "'Inter', sans-serif", serif: "'Playfair Display', serif", mono: "'Space Mono', monospace" };

/** The CSS variables a custom theme sets on top of Pivotal Pro. What was not chosen is left alone. */
export const customThemeVars = ({ primary, accent, background, card, foreground, radius, font }: CustomThemeConfig = {}) => {
    const vars: Record<string, string> = {};
    const set = (value: string | undefined, ...names: string[]) => value && names.forEach(name => { vars[name] = value; });
    set(primary, '--primary', '--ring');
    set(primary && textOn(primary), '--primary-foreground');
    set(accent, '--accent');
    set(accent && textOn(accent), '--accent-foreground');
    set(background, '--background');
    set(card, '--card', '--popover');
    set(foreground, '--foreground', '--card-foreground', '--popover-foreground', '--secondary-foreground');
    if (background || foreground) {
        set('color-mix(in srgb, var(--foreground) 6%, var(--background))', '--muted');
        set('color-mix(in srgb, var(--foreground) 72%, var(--background))', '--muted-foreground');
    }
    if (radius !== undefined) vars['--radius'] = `${radius}rem`;
    set(font && FONTS[font], '--font-sans', '--font-display');
    return vars;
};
