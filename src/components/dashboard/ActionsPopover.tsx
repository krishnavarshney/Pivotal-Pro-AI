import { FC, ReactNode, useState } from 'react';
import { FileDown, Link, Save, Upload, Download, Timer, Trash2, MoreVertical } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { Button } from '../ui/Button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '../ui/DropdownMenu';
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
    const [isSharing, setIsSharing] = useState(false);

    if (!activePage) return null;

    const actions: ({ label: string; icon: ReactNode; onClick: () => void; variant?: 'destructive' } | null)[] = [
        ...(activePage.widgets.length > 0 ? [{ label: 'Share page', icon: <Link size={16} />, onClick: () => setIsSharing(true) }] : []),
        { label: 'Save page as template', icon: <Save size={16} />, onClick: () => openCreateTemplateModal(activePage) },
        null,
        { label: 'Add data', icon: <Upload size={16} />, onClick: openAddDataSourceModal },
        { label: 'Export page as PDF', icon: <Download size={16} />, onClick: handleExportDashboard },
        { label: 'Export page to a file', icon: <FileDown size={16} />, onClick: () => void exportPage(activePage) },
        null,
        { label: 'Performance', icon: <Timer size={16} />, onClick: openPerformanceAnalyzer },
        { label: 'Delete all pages', icon: <Trash2 size={16} />, onClick: resetDashboard, variant: 'destructive' },
    ];

    return (
        <>
        {isSharing && <ShareDialog onClose={() => setIsSharing(false)} />}
        <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
                <Button data-help="actions" variant="ghost" size="icon" aria-label="Open page actions menu" className="h-9 w-9">
                    <MoreVertical size={16} />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
                {actions.map((action, index) => action === null ? <DropdownMenuSeparator key={index} /> : (
                    <DropdownMenuItem key={index} variant={action.variant} onSelect={action.onClick}>{action.icon} {action.label}</DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
        </>
    );
};
