import { FC } from 'react';
import { ChevronDown, Eye, Pencil, MessageSquare, CircleHelp } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuText, DropdownMenuTrigger } from '../ui/DropdownMenu';
import { Button } from '../ui/Button';
import { Tooltip } from '../ui/Tooltip';

export const DashboardModeSwitcher: FC = () => {
    const { dashboardMode, setDashboardMode, toggleHelpMode } = useDashboard();

    const modes = [
        { id: 'view', label: 'View mode', short: 'Viewing', icon: <Eye size={16}/>, description: "Click, filter and explore." },
        { id: 'edit', label: 'Edit mode', short: 'Editing', icon: <Pencil size={16}/>, description: "Add, move, and resize widgets." },
        { id: 'comment', label: 'Comment mode', short: 'Commenting', icon: <MessageSquare size={16}/>, description: "Leave comments on widgets." },
    ];

    const activeMode = modes.find(m => m.id === dashboardMode) || modes[0];

    return (
        <DropdownMenu modal={false}>
            <Tooltip content="Page mode" placement="bottom">
                <DropdownMenuTrigger asChild>
                    <Button data-help="mode" variant={dashboardMode === 'view' ? 'outline' : 'default'} className="h-9 gap-1.5 px-2.5" aria-label="Change page mode" aria-description={activeMode.short}>
                        {activeMode.icon}
                        <span className="max-lg:hidden">{activeMode.short}</span> <ChevronDown size={14} className="max-sm:hidden" />
                    </Button>
                </DropdownMenuTrigger>
            </Tooltip>
            <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuRadioGroup aria-label="Mode" value={dashboardMode} onValueChange={mode => setDashboardMode(mode as typeof dashboardMode)}>
                    {modes.map(({ id, icon, label, description }) => <DropdownMenuRadioItem key={id} value={id} className="gap-2"><DropdownMenuText icon={icon} title={label}>{description}</DropdownMenuText></DropdownMenuRadioItem>)}
                </DropdownMenuRadioGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem inset onSelect={toggleHelpMode}><DropdownMenuText icon={<CircleHelp size={16} />} title="Help mode">See what each part of this page does.</DropdownMenuText></DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
};
