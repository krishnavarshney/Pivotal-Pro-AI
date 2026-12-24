import React from 'react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { Sun, Moon } from 'lucide-react';
import { Button } from '../ui/Button';
import { Tooltip } from '../ui/Tooltip';

export const ThemeSwitcher: React.FC = () => {
    const { themeConfig, setThemeConfig } = useDashboard();
    
    return (
        <div className="flex items-center justify-between w-full">
            <span className="text-sm font-medium text-muted-foreground">Theme</span>
            <div className="flex items-center rounded-lg bg-secondary p-0.5">
                <Tooltip content="Light mode">
                    <Button
                        variant={themeConfig.mode === 'light' ? 'default' : 'ghost'}
                        aria-label="Light mode"
                        aria-pressed={themeConfig.mode === 'light'}
                        size="icon"
                        onClick={() => setThemeConfig(t => ({...t, mode: 'light'}))}
                        className="h-7 w-7"
                    >
                        <Sun size={14} />
                    </Button>
                </Tooltip>
                <Tooltip content="Dark mode">
                    <Button
                        variant={themeConfig.mode === 'dark' ? 'default' : 'ghost'}
                        aria-label="Dark mode"
                        aria-pressed={themeConfig.mode === 'dark'}
                        size="icon"
                        onClick={() => setThemeConfig(t => ({...t, mode: 'dark'}))}
                        className="h-7 w-7"
                    >
                        <Moon size={14} />
                    </Button>
                </Tooltip>
            </div>
        </div>
    );
};