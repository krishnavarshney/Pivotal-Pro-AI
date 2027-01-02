import { useEffect } from 'react';
import { chartSurface, customThemeVars } from '../utils/theme';
import { ThemeConfig } from '../utils/types';

export const DEFAULT_THEME: ThemeConfig = { name: 'pivotal-pro', mode: 'light' };
export const THEME_KEY = 'pivotalProTheme';

export const useThemeOnPage = (themeConfig: ThemeConfig) => {
    useEffect(() => {
        const body = document.body;
        // A custom theme can have dark cards in light mode, and the red and green on them must stay readable
        body.classList.toggle('dark', chartSurface(themeConfig).mode === 'dark');
        const isCustom = themeConfig.name === 'custom';
        body.dataset.theme = isCustom ? 'pivotal-pro' : themeConfig.name;
        const vars = isCustom ? customThemeVars(themeConfig.custom, themeConfig.mode) : {};
        Object.entries(vars).forEach(([name, value]) => body.style.setProperty(name, value));
        return () => Object.keys(vars).forEach(name => body.style.removeProperty(name));
    }, [themeConfig]);
};
