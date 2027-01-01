import { FC } from 'react';
import { Plus } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { Button } from '../ui/Button';
import { Tooltip } from '../ui/Tooltip';

export const FloatingActionButton: FC = () => {
    const { openWidgetEditorModal, dashboardMode, activePage } = useDashboard();
    const shouldShow = activePage && dashboardMode === 'edit';

    return (
        <AnimatePresence>
            {shouldShow && (
                <motion.div
                    id="floating-action-button"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="fixed bottom-6 right-6 z-40"
                >
                    <Tooltip content="New widget" placement="left">
                        <Button
                            data-help="new-widget"
                            onClick={() => openWidgetEditorModal()}
                            aria-label="New widget"
                            className="h-14 w-14 rounded-full shadow-lg"
                        >
                            <Plus size={24} />
                        </Button>
                    </Tooltip>
                </motion.div>
            )}
        </AnimatePresence>
    );
};
