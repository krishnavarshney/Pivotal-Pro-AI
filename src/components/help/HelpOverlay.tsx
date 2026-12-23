import React, { useState } from 'react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useEscape } from '../../hooks/useLayer';
import { X, Lightbulb, MousePointerClick, Layout, Settings } from 'lucide-react';
import { Button } from '../ui/Button';
import { cn } from '../ui/utils';

interface HelpBeacon {
    targetId: string; // ID of the element to highlight
    title: string;
    description: string;
    icon: React.ReactNode;
    position: 'top' | 'bottom' | 'left' | 'right';
}

/** A marker is left out while its element is not on the page, like the sidebar on a phone. */
const BEACONS: HelpBeacon[] = [
    { targetId: 'app-sidebar', title: 'Navigation', description: 'Your pages, your data, and the tools to analyze and present them.', icon: <Layout size={16} />, position: 'right' },
    { targetId: 'dashboard-header', title: 'Toolbar', description: 'Filter the page, change its mode and export it.', icon: <Settings size={16} />, position: 'bottom' },
    { targetId: 'dashboard-grid', title: 'Widgets', description: 'Your charts, tables and numbers. In edit mode you can move and resize them.', icon: <MousePointerClick size={16} />, position: 'top' },
    { targetId: 'floating-action-button', title: 'New widget', description: 'Add a chart, table or number to this page.', icon: <Lightbulb size={16} />, position: 'left' },
];

const GAP = 16;
const POPOVER_WIDTH = 320;

const popoverStyle = (position: HelpBeacon['position'], rect: DOMRect): React.CSSProperties => {
    const left = {
        left: rect.left - POPOVER_WIDTH - GAP,
        right: rect.right + GAP,
        top: rect.left + (rect.width - POPOVER_WIDTH) / 2,
        bottom: rect.left + (rect.width - POPOVER_WIDTH) / 2,
    }[position];
    return {
        width: POPOVER_WIDTH,
        left: Math.max(GAP, Math.min(left, window.innerWidth - POPOVER_WIDTH - GAP)),
        // The new widget button sits at the bottom of the screen, so its text grows upwards from there
        ...(position === 'left' ? { bottom: window.innerHeight - rect.top + GAP } : { top: { right: rect.top + 80, bottom: rect.bottom + GAP, top: rect.top + 80 }[position] }),
    };
};

export const HelpOverlay: React.FC = () => {
    const { isHelpModeActive, toggleHelpMode } = useDashboard();
    const [activeId, setActiveId] = useState<string | null>(null);
    const exit = () => { setActiveId(null); toggleHelpMode(); };

    useEscape(isHelpModeActive, () => (activeId ? setActiveId(null) : exit()));

    if (!isHelpModeActive) return null;

    const beacons = BEACONS.flatMap(beacon => {
        const rect = document.getElementById(beacon.targetId)?.getBoundingClientRect();
        return rect ? [{ ...beacon, rect }] : [];
    });
    const active = beacons.find(beacon => beacon.targetId === activeId);

    return (
        <div className="fixed inset-0 z-50 overflow-hidden">
            <div className={cn("absolute inset-0", !active && "bg-black/60")} onClick={exit} />

            {/* The shadow darkens everything around the element that is being explained */}
            {active && (
                <div
                    className={cn("absolute shadow-[0_0_0_9999px_rgba(0,0,0,0.6)] pointer-events-none", active.position === 'left' && "rounded-full")}
                    style={{ top: active.rect.top, left: active.rect.left, width: active.rect.width, height: active.rect.height }}
                />
            )}

            {beacons.map(({ targetId, title, icon, position, rect }) => (
                <button
                    key={targetId}
                    aria-label={`Help: ${title}`}
                    aria-expanded={targetId === activeId}
                    className="absolute w-8 h-8 -ml-4 -mt-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ring-offset-2 ring-offset-black"
                    style={{ top: position === 'top' ? rect.top + 40 : rect.top + rect.height / 2, left: rect.left + rect.width / 2 }}
                    onClick={() => setActiveId(targetId)}
                >
                    {icon}
                </button>
            ))}

            {active && (
                <div role="status" className="absolute p-5 bg-popover border border-border rounded-xl shadow-xl text-popover-foreground" style={popoverStyle(active.position, active.rect)}>
                    <h3 className="font-semibold">{active.title}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{active.description}</p>
                    <Button variant="secondary" size="sm" className="mt-4" onClick={() => setActiveId(null)}>Got it</Button>
                </div>
            )}

            <Button variant="secondary" className="absolute bottom-6 left-1/2 -translate-x-1/2 shadow-lg" onClick={exit}>
                <X size={16} /> Exit Help Mode
            </Button>
        </div>
    );
};
