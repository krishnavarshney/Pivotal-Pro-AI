import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useAuth } from '../../contexts/AuthProvider';
import { CommentThread } from './CommentThread';
import { v4 as uuidv4 } from 'uuid';
import { cn } from '../ui/utils';

export const CommentOverlay: React.FC = () => {
    const { 
        dashboardMode, 
        activePage, 
        addComment, 
        updateComment, 
        deleteComment,
        activeCommentThread,
        setActiveCommentThread,
        setDashboardMode
    } = useDashboard();
    const { user } = useAuth();

    if (dashboardMode !== 'comment' || !activePage) return null;

    const handleCanvasClick = (e: React.MouseEvent) => {
        // Prevent creating a comment if clicking on an existing pin or thread
        if ((e.target as HTMLElement).closest('.comment-pin') || (e.target as HTMLElement).closest('.comment-thread')) return;

        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        addComment('canvas', { x, y });
    };

    const handleReply = (text: string) => {
        if (!activeCommentThread || !user) return;

        const newMessage = {
            id: uuidv4(),
            author: user.name || 'User',
            text,
            timestamp: new Date().toISOString()
        };

        const updatedComment = {
            ...activeCommentThread,
            messages: [...activeCommentThread.messages, newMessage]
        };

        updateComment(updatedComment.id, updatedComment.messages);
        setActiveCommentThread(updatedComment);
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
                    initial={{ scale: 0, y: -20 }}
                    animate={{ scale: 1, y: 0 }}
                    className={cn(
                        "absolute w-8 h-8 -ml-4 -mt-8 rounded-full border-2 border-white shadow-lg flex items-center justify-center text-xs font-bold transition-transform hover:scale-110 comment-pin",
                        activeCommentThread?.id === comment.id ? "bg-primary text-primary-foreground z-50 scale-110 ring-4 ring-primary/20" : "bg-muted text-muted-foreground hover:bg-primary/20"
                    )}
                    style={{ left: comment.position.x, top: comment.position.y }}
                    onClick={(e) => {
                        e.stopPropagation();
                        setActiveCommentThread(comment);
                    }}
                >
                    <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-0.5 h-3 bg-current opacity-50" />
                    {comment.messages[0]?.author.charAt(0).toUpperCase() || '?'}
                </motion.button>
            ))}

            {/* Active Thread */}
            <AnimatePresence>
                {activeCommentThread && (
                    <div className="comment-thread" onClick={e => e.stopPropagation()}>
                        <CommentThread 
                            comment={activeCommentThread}
                            // A pin without a message was only a click
                            onClose={() => (activeCommentThread.messages.length === 0 ? deleteComment(activeCommentThread.id) : setActiveCommentThread(null))}
                            onReply={handleReply}
                            onResolve={() => {
                                deleteComment(activeCommentThread.id);
                            }}
                            onDelete={() => {
                                deleteComment(activeCommentThread.id);
                            }}
                        />
                    </div>
                )}
            </AnimatePresence>
            {/* Exit Button */}
            <button
                onClick={(e) => {
                    e.stopPropagation();
                    setDashboardMode('view');
                }}
                className="absolute top-6 right-6 px-4 py-2 bg-white/10 hover:bg-white/20 backdrop-blur-md rounded-full text-white font-medium text-sm transition-colors z-50 flex items-center gap-2 pointer-events-auto"
            >
                <X size={16} /> Exit Comment Mode
            </button>
        </div>
    );
};
