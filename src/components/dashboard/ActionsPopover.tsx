import { FC, useState } from 'react';
import { FileDown, Link, Save, Upload, Download, Timer, Trash2, MoreVertical } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { Button } from '../ui/Button';
import { Popover } from '../ui/Popover';
import { cn } from '../ui/utils';
import { ShareDialog } from './ShareDialog';

export const ActionsPopover: FC = () => {
    const { 
        activePage,
        openCreateTemplateModal,
        openAddDataSourceModal,
        handleExportDashboard,
        openPerformanceAnalyzer,
        resetDashboard,
        exportPage,
    } = useDashboard();
    const [isOpen, setIsOpen] = useState(false);
    const [isSharing, setIsSharing] = useState(false);

    if (!activePage) return null;

    const actions = [
        ...(activePage.widgets.length > 0 ? [{ label: 'Share page', icon: <Link size={16} />, onClick: () => setIsSharing(true) }] : []),
        { label: 'Save page as template', icon: <Save size={16} />, onClick: () => openCreateTemplateModal(activePage) },
        { label: '---', onClick: () => {} },
        { label: 'Add data', icon: <Upload size={16} />, onClick: openAddDataSourceModal },
        { label: 'Export page as PDF', icon: <Download size={16} />, onClick: handleExportDashboard },
        { label: 'Export page to a file', icon: <FileDown size={16} />, onClick: () => void exportPage(activePage) },
        { label: '---', onClick: () => {} },
        { label: 'Performance', icon: <Timer size={16} />, onClick: openPerformanceAnalyzer },
        { label: 'Delete all pages', icon: <Trash2 size={16} />, onClick: resetDashboard, isDestructive: true },
    ];

    return (
        <>
        {isSharing && <ShareDialog onClose={() => setIsSharing(false)} />}
        <Popover
            isOpen={isOpen}
            onClose={() => setIsOpen(false)}
            trigger={
                <Button data-help="actions" variant="ghost" size="icon" onClick={() => setIsOpen(true)} aria-label="Open page actions menu" className="h-9 w-9">
                    <MoreVertical size={16} />
                </Button>
            }
            contentClassName="w-60 p-2"
            align="right"
        >
             {({ close }) => (
                <div className="flex flex-col gap-1">
                    {actions.map((action, index) => (
                         action.label === '---' ? <div key={index} className="h-px bg-border my-1" /> : (
                            <button
                                key={index}
                                onClick={() => { action.onClick(); close(); }}
                                className={cn(
                                    "w-full text-left flex items-center gap-2 p-2 rounded text-sm hover:bg-accent",
                                    (action as any).isDestructive && "text-destructive hover:bg-destructive/10"
                                )}
                            >
                                {action.icon} {action.label}
                            </button>
                        )
                    ))}
                </div>
            )}
        </Popover>
        </>
    );
};
