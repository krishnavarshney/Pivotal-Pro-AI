import React from 'react';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { cn } from '../ui/utils';

export const CommentOverlay: React.FC = () => {
    const { 
        dashboardMode, 
        activePage, 
        addComment, 
        activeComment,
        openComment,
        setDashboardMode, isHelpModeActive } = useDashboard();

    if (dashboardMode !== 'comment' || !activePage) return null;

    const handleCanvasClick = (e: React.MouseEvent) => {
        // Prevent creating a comment if clicking on an existing pin
        if ((e.target as HTMLElement).closest('.comment-pin')) return;

        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        addComment('canvas', { x, y });
    };

    return (
        <div 
            className="absolute inset-0 z-40 cursor-crosshair"
            onClick={handleCanvasClick}
        >
            {/* Existing Pins */}
            {(activePage.comments || []).map(comment => (
                <motion.button
                    key={comment.id}
                    aria-label={`Comment by ${comment.messages[0]?.author || 'you'}`}
                    initial={{ scale: 0, y: -20 }}
                    animate={{ scale: 1, y: 0 }}
                    className={cn(
                        "absolute w-8 h-8 -ml-4 -mt-8 rounded-full border-2 border-white shadow-lg flex items-center justify-center text-xs font-bold comment-pin",
                        activeComment?.id === comment.id ? "bg-primary text-primary-foreground z-50 ring-4 ring-primary/20" : "bg-muted text-muted-foreground hover:bg-primary/20"
                    )}
                    style={{ left: comment.position.x, top: comment.position.y }}
                    onClick={(e) => {
                        e.stopPropagation();
                        openComment(comment.id);
                    }}
                >
                    <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-0.5 h-3 bg-current opacity-50" />
                    {comment.messages[0]?.author.charAt(0).toUpperCase() || '?'}
                </motion.button>
            ))}

            {/* The help layer has its own way out in the same place */}
            {!isHelpModeActive && <button
                onClick={(e) => {
                    e.stopPropagation();
                    setDashboardMode('view');
                }}
                className="absolute bottom-6 left-1/2 -translate-x-1/2 px-4 py-2 bg-foreground hover:bg-foreground/90 rounded-full text-background font-medium text-sm transition-colors z-50 shadow-lg flex items-center gap-2 pointer-events-auto"
            >
                <X size={16} /> Exit comment mode
            </button>}
        </div>
    );
};
