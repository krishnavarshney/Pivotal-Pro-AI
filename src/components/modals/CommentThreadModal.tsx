import { useState, useRef, useEffect, FC } from 'react';
import { v4 as newId } from 'uuid';
import { motion, useDragControls } from 'framer-motion';
import { formatDistanceToNow } from 'date-fns';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useAuth } from '../../contexts/AuthProvider';
import { useEscape, useFocusTrap } from '../../hooks/useLayer';
import { DashboardComment } from '../../utils/types';
import { Button } from '../ui/Button';
import { textareaClasses } from '../ui/utils';
import { Send, Trash2, X } from 'lucide-react';

export const CommentThreadModal: FC<{ comment: DashboardComment }> = ({ comment }) => {
    const { updateComment, deleteComment, setActiveCommentThread } = useDashboard();
    const { user } = useAuth();
    const [newMessage, setNewMessage] = useState('');
    const dragArea = useRef<HTMLDivElement>(null);
    const windowRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLTextAreaElement>(null);
    const dragControls = useDragControls();

    // Early versions started a thread with an empty message
    const messages = comment.messages.filter(message => message.text);
    const isNewThread = messages.length === 0;

    // A pin without a message was only a click
    const close = () => (isNewThread ? deleteComment(comment.id) : setActiveCommentThread(null));
    useEscape(true, close);
    useFocusTrap(windowRef);
    useEffect(() => {
        if (isNewThread) inputRef.current?.focus();
    }, [isNewThread]);

    const handleSend = () => {
        if (!newMessage.trim() || !user) return;
        const next = [...messages, { id: newId(), author: user.name, text: newMessage.trim(), timestamp: new Date().toISOString() }];
        updateComment(comment.id, next);
        setActiveCommentThread({ ...comment, messages: next });
        setNewMessage('');
    };

    return (
        <div ref={dragArea} className="fixed inset-0 pointer-events-none z-[60]">
            <motion.div
                ref={windowRef}
                role="dialog"
                aria-label="Comment"
                tabIndex={-1}
                drag
                // Only the header drags, so that messages scroll and text can be selected by touch
                dragListener={false}
                dragControls={dragControls}
                dragConstraints={dragArea}
                dragMomentum={false}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.2 }}
                className="pointer-events-auto absolute left-[calc(50%-10rem)] top-[max(1rem,calc(50%-200px))] w-80 bg-popover text-popover-foreground rounded-xl shadow-2xl border border-border flex flex-col focus:outline-none"
            >
                <header onPointerDown={event => dragControls.start(event)} className="p-3 border-b border-border flex items-center gap-1 cursor-grab active:cursor-grabbing touch-none">
                    <h3 className="font-semibold text-sm flex-grow">Comment</h3>
                    {!isNewThread && <Button variant="ghost" size="icon" aria-label="Delete comment" className="h-7 w-7" onClick={() => deleteComment(comment.id)}><Trash2 size={16} /></Button>}
                    <Button variant="ghost" size="icon" aria-label="Close" className="h-7 w-7" onClick={close}><X size={16} /></Button>
                </header>
                {!isNewThread && (
                    <div className="p-3 space-y-3 max-h-[min(20rem,40vh)] overflow-y-auto">
                        {messages.map(message => (
                            <div key={message.id} className="text-sm">
                                <div className="flex items-baseline justify-between gap-2">
                                    <span className="font-semibold">{message.author}</span>
                                    <span className="text-xs text-muted-foreground">{formatDistanceToNow(new Date(message.timestamp), { addSuffix: true })}</span>
                                </div>
                                <p className="text-foreground/90 whitespace-pre-wrap break-words">{message.text}</p>
                            </div>
                        ))}
                    </div>
                )}
                <footer className="p-3 border-t border-border">
                    <div className="relative">
                        <textarea
                            ref={inputRef}
                            value={newMessage}
                            onChange={(e) => setNewMessage(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                                    e.preventDefault();
                                    handleSend();
                                }
                            }}
                            aria-label={isNewThread ? 'Your comment' : 'Your reply'}
                            placeholder={isNewThread ? 'Add your comment...' : 'Reply...'}
                            rows={2}
                            className={`${textareaClasses} pr-12`}
                        />
                        <Button size="icon" aria-label="Send" className="absolute right-2 bottom-2 h-8 w-8" onClick={handleSend} disabled={!newMessage.trim()}>
                            <Send size={16} />
                        </Button>
                    </div>
                </footer>
            </motion.div>
        </div>
    );
};
