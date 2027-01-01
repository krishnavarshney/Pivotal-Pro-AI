import { FC, ReactNode } from 'react';
import { Archive, Palette, Bot, BarChart, Settings, AlertTriangle, User } from 'lucide-react';
import { ViewHeader } from '../components/common/ViewHeader';
import { cn } from '../components/ui/utils';
import { useAuth } from '../contexts/AuthProvider';
import { useDashboard } from '../contexts/DashboardProvider';
import { SettingsTab } from '../utils/types';
import { AnimatePresence, motion } from 'motion/react';

import { AppearanceSettings } from './settings/AppearanceSettings';
import { AiSettings } from './settings/AiSettings';
import { DefaultsSettings } from './settings/DefaultsSettings';
import { BackupSettings } from './settings/BackupSettings';
import { DangerZone } from './settings/DangerZone';
import { ProfileSettings } from './settings/ProfileSettings';

// FIX: Add aliasing for motion component to fix TypeScript errors.
const MotionDiv = motion.div;

const TABS: { id: SettingsTab; label: string; icon: ReactNode }[] = [
    { id: 'profile', label: 'Profile', icon: <User size={20} /> },
    { id: 'appearance', label: 'Appearance', icon: <Palette size={20} /> },
    { id: 'ai', label: 'AI provider', icon: <Bot size={20} /> },
    { id: 'defaults', label: 'Defaults', icon: <BarChart size={20} /> },
    { id: 'backup', label: 'Backup', icon: <Archive size={20} /> },
    { id: 'danger', label: 'Danger zone', icon: <AlertTriangle size={20} /> },
];

export const SettingsView: FC = () => {
    const { settingsTab, setView } = useDashboard();
    const { user } = useAuth();
    // Both need an account
    const tabs = user?.kind === 'guest' ? TABS.filter(tab => tab.id !== 'profile' && tab.id !== 'ai') : TABS;
    const activeTab = (tabs.find(tab => tab.id === settingsTab) ?? tabs[0]).id;

    const renderContent = () => {
        switch (activeTab) {
            case 'profile': return <ProfileSettings />;
            case 'appearance': return <AppearanceSettings />;
            case 'ai': return <AiSettings />;
            case 'defaults': return <DefaultsSettings />;
            case 'backup': return <BackupSettings />;
            case 'danger': return <DangerZone />;
            default: return null;
        }
    };

    return (
        <div className="h-full bg-secondary/30 flex flex-col">
            <ViewHeader icon={<Settings size={24} />} title="Settings" />
            <div className="flex-grow flex flex-col md:flex-row min-h-0">
                <aside className="w-full md:w-64 flex-shrink-0 bg-background/50 border-b md:border-b-0 md:border-r border-border p-4">
                    <nav className="flex flex-row md:flex-col gap-1">
                        {tabs.map(tab => (
                            <button
                                key={tab.id}
                                aria-current={activeTab === tab.id ? 'page' : undefined}
                                aria-label={tab.label}
                                onClick={() => setView('settings', { tab: tab.id })}
                                className={cn(
                                    'w-full flex items-center justify-center md:justify-start gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-colors',
                                    activeTab === tab.id
                                        ? 'bg-primary/10 text-primary'
                                        : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                                )}
                            >
                                {tab.icon}
                                <span className="hidden md:inline">{tab.label}</span>
                            </button>
                        ))}
                    </nav>
                </aside>
                <div className="flex-grow p-4 md:p-8 overflow-y-auto">
                    <AnimatePresence mode="wait">
                        <MotionDiv
                            key={activeTab}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -10 }}
                            transition={{ duration: 0.2 }}
                            className="max-w-4xl mx-auto"
                        >
                            {renderContent()}
                        </MotionDiv>
                    </AnimatePresence>
                </div>
            </div>
        </div>
    );
};