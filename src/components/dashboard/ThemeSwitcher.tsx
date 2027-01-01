import { FC } from 'react';
import { Moon, Sun } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { revealTheme } from '../../utils/viewTransition';
import { SegmentedControl } from '../arc/SegmentedControl';

export const ThemeSwitcher: FC = () => {
    const { themeConfig, toggleThemeMode } = useDashboard();
    return (
        <div className="flex w-full items-center justify-between">
            <span className="text-sm font-medium text-muted-foreground">Theme</span>
            <SegmentedControl
                className="p-0.5" label="Theme" value={themeConfig.mode} onChange={mode => mode !== themeConfig.mode && revealTheme(toggleThemeMode)}
                options={[{ value: 'light', label: 'Light mode', isIconOnly: true, icon: <Sun size={14} /> }, { value: 'dark', label: 'Dark mode', isIconOnly: true, icon: <Moon size={14} /> }]}
            />
        </div>
    );
};
