import { FC, useMemo } from 'react';
import * as _ from 'lodash-es';
import { useDashboard } from '../contexts/DashboardProvider';
import { ViewHeader } from '../components/common/ViewHeader';
import { Home, MoreVertical, Edit, Copy, Trash2, LayoutGrid, FileText, Plus, Upload } from 'lucide-react';
import { DashboardPage, Workspace } from '../utils/types';
import { PagePreview } from '../components/dashboard/PagePreview';
import { pickFile } from '../utils/download';
import { EmptyState } from '../components/arc/EmptyState';
import { Button } from '../components/ui/Button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../components/ui/DropdownMenu';

const DashboardCard: FC<{
    page: DashboardPage;
    workspace: Workspace;
}> = ({ page, workspace }) => {
    const { setActivePageId, setView, removePage, duplicatePage, openInputModal, updatePage, openConfirmationModal } = useDashboard();
    
    const handleNavigate = () => {
        setActivePageId(page.id);
        setView('dashboard');
    };

    const handleRename = () => {
        openInputModal({
            title: "Rename page",
            inputLabel: "New name",
            initialValue: page.name,
            onConfirm: (newName) => updatePage(page.id, { name: newName }),
        });
    };

    const handleDelete = () => {
        openConfirmationModal({
            title: `Delete "${page.name}"?`,
            message: "The page and its widgets are removed.",
            onConfirm: () => removePage(page.id),
        });
    };

    return (
        <div className="group relative bg-card rounded-xl border border-border transition-colors hover:border-primary flex flex-col">
            <div className="absolute top-2 right-2 z-10">
                 <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label="Page options" className="h-8 w-8 bg-card/90">
                            <MoreVertical size={16} />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={handleRename}><><Edit size={14} className="mr-2" /> Rename</></DropdownMenuItem>
                        <DropdownMenuItem onClick={() => duplicatePage(page.id)}><><Copy size={14} className="mr-2" /> Duplicate</></DropdownMenuItem>
                        <DropdownMenuItem className="text-destructive" onClick={handleDelete}><><Trash2 size={14} className="mr-2" /> Delete</></DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
            
            <button onClick={handleNavigate} className="flex-grow flex flex-col text-left">
                <div className="h-48 w-full overflow-hidden rounded-t-xl border-b border-border bg-background"><PagePreview page={page} /></div>
                <div className="p-4">
                    <h3 className="font-bold text-foreground truncate">{page.name}</h3>
                    <div className="text-sm text-muted-foreground mt-2 space-y-1.5">
                         <div className="flex items-center gap-2">
                            <FileText size={14} />
                            <span>{workspace.name}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <LayoutGrid size={14} />
                            <span>{page.widgets.length} widget{page.widgets.length !== 1 && 's'}</span>
                        </div>
                    </div>
                </div>
            </button>
        </div>
    );
};

export const DashboardHomeView: FC = () => {
    const { workspaces, setView, setActivePageId, openWorkFile } = useDashboard();
    
    const allPagesWithWorkspaces = useMemo(() => {
        return workspaces.flatMap(ws => (ws.pages || []).map(p => ({ page: p, workspace: ws })));
    }, [workspaces]);

    const handleNewPage = () => {
        setActivePageId(null);
        setView('templates');
    };

    return (
        <div className="h-full flex flex-col bg-background">
            <ViewHeader icon={<Home size={24} />} title="All pages" showBackToDashboard={false}>
                <Button variant="outline" className="max-sm:px-3" aria-label="Import" onClick={() => pickFile(file => void openWorkFile(file))}><Upload size={16} /> <span className="max-sm:hidden">Import</span></Button>
                <Button onClick={handleNewPage}><Plus size={16} /> New page</Button>
            </ViewHeader>
            <div className="flex-grow p-6 overflow-y-auto bg-secondary/30">
                <div className="space-y-8">
                    {allPagesWithWorkspaces.length === 0 && <EmptyState icon={<FileText size={28} />} title="No pages yet" action={<Button onClick={handleNewPage}><Plus size={16} /> New page</Button>}>Make one to put your charts on.</EmptyState>}
                    {_.map(_.groupBy(allPagesWithWorkspaces, 'workspace.name'), (pages, workspaceName) => (
                        <div key={workspaceName}>
                            <h2 className="text-xl font-bold mb-4 font-display text-foreground">{workspaceName}</h2>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                                {pages.map(({ page, workspace }) => (
                                    <DashboardCard key={page.id} page={page} workspace={workspace} />
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};