import React, { useState } from 'react';
import { Section } from '../../components/common/Section';
import { useDashboard } from '../../contexts/DashboardProvider';
import { ThemeConfig } from '../../utils/types';
import { THEME_DEFINITIONS } from '../../utils/constants';
import { isCardUnused } from '../../utils/theme';
import { CheckCircle, Sun, Moon, Palette, Pencil as PencilSimple } from 'lucide-react';
import { cn, inputClasses } from '../../components/ui/utils';
import { ColorPicker } from '../../components/ui/ColorPicker';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '../../components/ui/Sheet';
import Slider from 'rc-slider';

// A few of each theme's own colours, to tell them apart
const SWATCHES: Record<string, string[]> = {
    'pivotal-pro': ['#0b6b50', '#2a6fbb', '#e0761b', '#b07f00', '#d6457a'],
    graphite: ['hsl(240 10% 3.9%)', 'hsl(240 3.8% 42%)', 'hsl(240 5.9% 90%)', 'hsl(0 0% 100%)'],
    executive: ['hsl(217 38% 35%)', 'hsl(40 96% 77%)', 'hsl(39 33% 97%)', 'hsl(20 14% 15%)'],
};

const ThemeOptionCard: React.FC<{ name: string; isSelected: boolean; onClick: () => void; children: React.ReactNode; }> = ({ name, isSelected, onClick, children }) => (
    <button
        type="button"
        aria-pressed={isSelected}
        onClick={onClick}
        className={cn(
            "block w-full text-left p-4 rounded-xl border-2 transition-all duration-200 cursor-pointer relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            isSelected ? 'border-primary bg-primary/10 shadow-lg' : 'border-border bg-card hover:border-primary/50'
        )}
    >
        {isSelected && <CheckCircle size={20} className="absolute top-3 right-3 text-primary" />}
        <span className="block text-md font-bold text-foreground">{name}</span>
        <span className="flex items-center gap-2 mt-3">{children}</span>
    </button>
);

export const AppearanceSettings: React.FC = () => {
    const { themeConfig, setThemeName, toggleThemeMode, setThemeConfig } = useDashboard();
    const [isCustomizerOpen, setCustomizerOpen] = useState(false);

    const handleCustomThemeChange = (prop: keyof NonNullable<ThemeConfig['custom']>, value: any) => {
        setThemeConfig(prev => ({
            ...prev,
            name: 'custom',
            custom: {
                ...(prev.custom || {}),
                [prop]: value,
            }
        }));
    };

    return (
        <div className="space-y-8">
            <Section title="Color Mode" description="Choose between light and dark appearances for the application.">
                <div className="flex items-center justify-between p-2 bg-secondary rounded-lg">
                    <label className="text-sm font-medium text-foreground">Interface Mode</label>
                    <div className="flex items-center bg-background rounded-lg p-1 shadow-inner">
                        <button onClick={() => themeConfig.mode !== 'light' && toggleThemeMode()} className={`px-3 py-1.5 text-sm rounded-md flex items-center gap-2 ${themeConfig.mode === 'light' ? 'bg-primary text-primary-foreground shadow' : 'text-muted-foreground'}`}>
                            <Sun /> Light
                        </button>
                        <button onClick={() => themeConfig.mode !== 'dark' && toggleThemeMode()} className={`px-3 py-1.5 text-sm rounded-md flex items-center gap-2 ${themeConfig.mode === 'dark' ? 'bg-primary text-primary-foreground shadow' : 'text-muted-foreground'}`}>
                            <Moon /> Dark
                        </button>
                    </div>
                </div>
            </Section>
            
            <Section title="Experience Changer" description="Select a pre-defined theme or create your own for a personalized look.">
                <div className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {THEME_DEFINITIONS.map(theme => (
                            <ThemeOptionCard key={theme.id} name={theme.name} isSelected={themeConfig.name === theme.id} onClick={() => setThemeName(theme.id)}>
                                {SWATCHES[theme.id].map(color => <span key={color} className="w-6 h-6 rounded-full border border-border" style={{backgroundColor: color}}></span>)}
                            </ThemeOptionCard>
                        ))}
                    </div>
                    <div>
                        <h4 className="text-sm font-semibold text-muted-foreground mb-3">Customization</h4>
                        <ThemeOptionCard name="Custom Theme" isSelected={themeConfig.name === 'custom'} onClick={() => { setThemeName('custom'); setCustomizerOpen(true); }}>
                            <span className="w-10 h-6 rounded-full bg-gradient-to-br from-red-500 via-yellow-500 to-blue-500 border border-border"></span>
                            <span className="text-sm text-muted-foreground">Fine-tune your personal theme.</span>
                            <PencilSimple size={16} className="ml-auto text-muted-foreground"/>
                        </ThemeOptionCard>
                    </div>
                </div>
            </Section>

            <Sheet open={isCustomizerOpen} onOpenChange={setCustomizerOpen}>
                <SheetContent className="w-[400px]">
                    <SheetHeader>
                        <SheetTitle className="flex items-center gap-2"><Palette /> Customize Your Theme</SheetTitle>
                    </SheetHeader>
                    <div className="p-6 space-y-6 overflow-y-auto">
                         <div className="space-y-4">
                            <div><label className="block text-sm font-medium text-muted-foreground mb-2">Primary Color</label><ColorPicker color={themeConfig.custom?.primary} onChange={c => handleCustomThemeChange('primary', c)} /></div>
                            <div><label className="block text-sm font-medium text-muted-foreground mb-2">Accent Color</label><ColorPicker color={themeConfig.custom?.accent} onChange={c => handleCustomThemeChange('accent', c)} /></div>
                            <div><label className="block text-sm font-medium text-muted-foreground mb-2">Background Color</label><ColorPicker color={themeConfig.custom?.background} onChange={c => handleCustomThemeChange('background', c)} /></div>
                            <div><label className="block text-sm font-medium text-muted-foreground mb-2">Card Background</label><ColorPicker color={themeConfig.custom?.card} onChange={c => handleCustomThemeChange('card', c)} />
                                {isCardUnused(themeConfig.custom) && <p role="status" className="text-sm text-muted-foreground mt-2">Not used: the text colour cannot be read on this card.</p>}
                            </div>
                            <div><label className="block text-sm font-medium text-muted-foreground mb-2">Foreground Color</label><ColorPicker color={themeConfig.custom?.foreground} onChange={c => handleCustomThemeChange('foreground', c)} /></div>
                        </div>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-muted-foreground mb-2">Border Radius ({themeConfig.custom?.radius ?? 0.75}rem)</label>
                                <Slider min={0} max={2} step={0.1} value={themeConfig.custom?.radius ?? 0.75} onChange={v => handleCustomThemeChange('radius', v as number)} />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-muted-foreground mb-2">Font Style</label>
                                <select value={themeConfig.custom?.font || 'sans'} onChange={e => handleCustomThemeChange('font', e.target.value as any)} className={inputClasses}>
                                    <option value="sans">Sans Serif (Inter)</option>
                                    <option value="serif">Serif (Playfair Display)</option>
                                    <option value="mono">Monospace (Space Mono)</option>
                                </select>
                            </div>
                        </div>
                    </div>
                </SheetContent>
            </Sheet>
        </div>
    );
};
