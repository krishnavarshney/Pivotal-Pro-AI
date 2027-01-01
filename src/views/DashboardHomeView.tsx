import { FC, useMemo } from 'react';
import * as _ from 'lodash-es';
import { useDashboard } from '../contexts/DashboardProvider';
import { ViewHeader } from '../components/common/ViewHeader';
import { MoreVertical, Edit, Copy, Trash2, FileText, Plus, Upload } from 'lucide-react';
import { DashboardPage } from '../utils/types';
import { PagePreview } from '../components/dashboard/PagePreview';
import { pickFile } from '../utils/download';
import { EmptyState } from '../components/arc/EmptyState';
import { Button } from '../components/ui/Button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../components/ui/DropdownMenu';
import { Card } from '../components/ui/Card';

const DashboardCard: FC<{ page: DashboardPage }> = ({ page }) => {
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
        <Card className="group relative transition-[border-color,box-shadow] duration-200 hover:border-primary/60 hover:shadow-md flex flex-col">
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
            
            <button onClick={handleNavigate} className="flex flex-grow flex-col rounded-xl text-left">
                <span className="block aspect-[16/9] w-full overflow-hidden rounded-t-xl border-b border-border bg-background"><PagePreview page={page} /></span>
                <span className="flex w-full items-baseline justify-between gap-3 px-4 py-3.5">
                    <span className="truncate font-display text-base font-bold text-foreground">{page.name}</span>
                    <span className="flex-shrink-0 text-sm text-muted-foreground">{page.widgets.length} widget{page.widgets.length !== 1 && 's'}</span>
                </span>
            </button>
        </Card>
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
            <ViewHeader title="All pages">
                <Button variant="outline" className="max-sm:px-3" aria-label="Import" onClick={() => pickFile(file => void openWorkFile(file))}><Upload size={16} /> <span className="max-sm:hidden">Import</span></Button>
                <Button onClick={handleNewPage}><Plus size={16} /> New page</Button>
            </ViewHeader>
            <div className="flex-grow overflow-y-auto p-4 sm:p-6">
                <div className="space-y-8">
                    {allPagesWithWorkspaces.length === 0 && <EmptyState icon={<FileText size={28} />} title="No pages yet" action={<Button onClick={handleNewPage}><Plus size={16} /> New page</Button>}>Make one to put your charts on.</EmptyState>}
                    {_.map(_.groupBy(allPagesWithWorkspaces, 'workspace.name'), (pages, workspaceName) => (
                        <div key={workspaceName}>
                            {/* The sidebar already names the only one */}
                            {workspaces.length > 1 && <h2 className="mb-4 text-base font-semibold text-foreground">{workspaceName}</h2>}
                            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,340px),1fr))] gap-5">
                                {pages.map(({ page }) => <DashboardCard key={page.id} page={page} />)}
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};