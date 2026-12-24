import { FC, ReactNode } from 'react';
import { motion } from 'framer-motion';
import { cn } from '../../ui/utils';

interface EditorTabButtonProps {
    tabId: string;
    activeTab: string;
    setActiveTab: (tab: any) => void;
    icon: ReactNode;
    children: ReactNode;
}

// FIX: Add aliasing for motion component to fix TypeScript errors.
const MotionDiv = motion.div;

export const EditorTabButton: FC<EditorTabButtonProps> = ({ tabId, activeTab, setActiveTab, icon, children }) => {
    
    return (
        <button
            onClick={() => setActiveTab(tabId)}
            className={cn(
                "flex-1 flex justify-center items-center gap-1.5 px-1 py-3 font-semibold text-sm transition-colors relative",
                activeTab === tabId ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
            )}
        >
            {icon}
            {children}
            {activeTab === tabId && <MotionDiv className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" layoutId="editor-tab-underline" />}
        </button>
    );
};