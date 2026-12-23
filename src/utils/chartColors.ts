import { COLOR_PALETTES } from './constants';
import { channels, chartSurface, contrast, linear, mix, textOn } from './theme';
import { ThemeConfig } from './types';

/**
 * One series gets the first colour, which goes with the theme's accent. Groups after it get clearly different hues.
 * Checked for red-green colour blindness (neighbours, and the first four in any pair) and for 3:1 on the card.
 * Except in Executive, a hue keeps its place between light and dark. Check again before changing a colour or the order.
 */
const THEME_CHART_COLORS: Record<string, { light: string[]; dark: string[] }> = {
    'pivotal-pro': {
        light: ['#00908a', '#c76115', '#2971c6', '#973723', '#709e58', '#9d2b56', '#ba8b0e'],
        dark: ['#25a59f', '#e77b10', '#3281d9', '#a55540', '#7eab36', '#ca548d', '#7f670c'],
    },
    graphite: {
        light: ['#3f3f46', '#a65622', '#4a92fe', '#ee5491', '#9b210f', '#b88c01', '#139999'],
        dark: ['#d4d4d8', '#c0640f', '#3c87fd', '#f66298', '#ae4c41', '#c1942a', '#20a5a5'],
    },
    // Blue by day and gold by night, like its accent
    executive: {
        light: ['#345a9c', '#945422', '#0b9294', '#b68500', '#db5897', '#913527', '#6e9b55'],
        dark: ['#c4922e', '#0e95fa', '#aa5511', '#41b3a8', '#ac564a', '#87a95d', '#b84372'],
    },
};

const CARDS = { light: '#ffffff', dark: '#161c1d' };

// How red-green colour blind people see linear RGB (Machado 2009): protan, deutan
const SEEN_AS = [
    [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
    [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
];

const oklab = ([r, g, b]: number[]) => {
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};

/** 1 or more: easy to tell apart, for normal sight and for red-green colour blindness. */
export const separation = (a: string, b: string) => {
    const [x, y] = [a, b].map(hex => channels(hex).map(linear));
    const apart = (p: number[], q: number[]) => { const [u, v] = [oklab(p), oklab(q)]; return 100 * Math.hypot(...u.map((n, i) => n - v[i])); };
    const seen = (rgb: number[], how: number[][]) => how.map(row => Math.min(1, Math.max(0, row[0] * rgb[0] + row[1] * rgb[1] + row[2] * rgb[2])));
    return Math.min(apart(x, y) / 15, ...SEEN_AS.map(how => apart(seen(x, how), seen(y, how)) / 8));
};

/** The colour itself, or the nearest shade of it that can be seen on the card. */
const visibleOn = (card: string, color: string) => {
    let shade = color;
    for (let share = 0.95; contrast(shade, card) < 3 && share > 0; share -= 0.05) shade = mix(color, textOn(card), share);
    return shade;
};

/** The chosen colour first, then the group colours in the order that keeps them furthest apart. The group colour closest to it goes. */
const paletteFrom = (accent: string, card: string, groups: string[]) => {
    const lead = visibleOn(card, accent);
    const all = [lead, ...groups.map(color => visibleOn(card, color)).sort((a, b) => separation(lead, a) - separation(lead, b)).slice(1)];
    const apart = all.map(a => all.map(b => separation(a, b)));
    let best: number[] = [];
    let bestScore = -1;
    const extend = (order: number[], score: number) => {
        if (score <= bestScore) return;
        if (order.length === all.length) { best = order; bestScore = score; return; }
        // Most charts have up to four groups, so those differ in any pair. After that, neighbours do.
        const near = order.length < 4 ? order : order.slice(-1);
        all.forEach((_, i) => order.includes(i) || extend([...order, i], Math.min(score, ...near.map(other => apart[other][i]))));
    };
    extend([0], Infinity);
    return best.map(i => all[i]);
};

export const getPalette = (name: string | undefined, theme: ThemeConfig): string[] => {
    const chosen = COLOR_PALETTES[name ?? '']?.colors;
    if (chosen?.length) return chosen;
    const { mode, colors } = chartSurface(theme);
    const own = (THEME_CHART_COLORS[theme.name] ?? THEME_CHART_COLORS['pivotal-pro'])[mode];
    const accent = theme.name === 'custom' ? theme.custom?.primary || theme.custom?.accent : undefined;
    return accent || colors ? paletteFrom(accent || own[0], colors?.panel ?? CARDS[mode], own) : own;
};
