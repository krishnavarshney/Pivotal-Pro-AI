import { FC, useEffect, useState } from 'react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { ToastNotification } from '../../utils/types';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle, TriangleAlert as Warning, Info, XCircle, X } from 'lucide-react';
import { Button } from './Button';
import { cn } from './utils';
import { useLayers } from '../../hooks/useLayer';
import { useStableCallback } from '../../hooks/useStableCallback';

const icons = {
    success: <CheckCircle className="text-green-500" size={20} />,
    error: <XCircle className="text-red-500" size={20} />,
    info: <Info className="text-blue-500" size={20} />,
    warning: <Warning className="text-yellow-500" size={20} />,
};

const Toast: FC<{ notification: ToastNotification; isCovered: boolean }> = ({ notification, isCovered }) => {
    const { removeToast } = useDashboard();
    const expire = useStableCallback(() => removeToast(notification.id));
    // The time runs only while it can be seen, or the chance to undo would pass behind a menu
    useEffect(() => {
        if (isCovered) return;
        const timer = setTimeout(expire, notification.duration ?? 5000);
        return () => clearTimeout(timer);
    }, [isCovered, notification.duration, expire]);
    const MotionDiv = motion.div;

    return (
        <MotionDiv
            layout
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl bg-popover p-3 text-popover-foreground shadow-lg border border-border"
        >
            <div className="flex-shrink-0 ">{icons[notification.type]}</div>
            <div className="flex-grow">
                <p className="font-medium text-sm">{notification.message}</p>
                {notification.description && <p className="text-sm text-muted-foreground mt-1">{notification.description}</p>}
                {notification.action && (
                    <Button
                        size="sm"
                        variant="link"
                        className="p-0 h-auto mt-2 text-primary"
                        onClick={() => {
                            notification.action?.onClick();
                            removeToast(notification.id);
                        }}
                    >
                        {notification.action.label}
                    </Button>
                )}
            </div>
            <button onClick={() => removeToast(notification.id)} className="flex-shrink-0 text-muted-foreground hover:text-foreground p-1 no-hover:-m-2 no-hover:p-3" aria-label="Dismiss">
                <X size={16} />
            </button>
        </MotionDiv>
    );
};

/** On a phone the bottom holds the buttons of dialogs and the bars of a page, so messages go under the header, and on the Data screen under its tabs.
 *  What came last lies on top: a menu or dialog opened after a message covers it. A message from inside an open dialog goes over the header, which cannot be used then, and leaves the dialog free. */
export const ToastContainer: FC = () => {
    const { toastNotifications } = useDashboard();
    const { opened, isOpen } = useLayers();
    const newest = toastNotifications[0]?.id;
    const [seen, setSeen] = useState({ id: newest, opened });
    if (newest && newest !== seen.id) setSeen({ id: newest, opened });
    const isUnder = opened > seen.opened;

    return (
        <div role="status" aria-live="polite" className={cn(
            'fixed inset-x-4 items-center lg:inset-x-auto lg:top-auto lg:bottom-4 lg:left-1/2 lg:-translate-x-1/2 pointer-events-none flex flex-col gap-3',
            isUnder ? 'z-30' : 'z-[200]',
            isOpen && !isUnder
                ? 'top-[calc(env(safe-area-inset-top)+0.5rem)]'
                : 'top-[calc(env(safe-area-inset-top)+4.5rem)] max-lg:[body:has(nav[aria-label=Data])_&]:top-[calc(env(safe-area-inset-top)+7.25rem)]',
        )}>
            <AnimatePresence mode="popLayout">
                {toastNotifications.map(notification => (
                    <Toast key={notification.id} notification={notification} isCovered={isOpen && isUnder} />
                ))}
            </AnimatePresence>
        </div>
    );
};