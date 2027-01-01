import { FC } from 'react';
import { ArchiveRestore, Link as LinkIcon, Table } from 'lucide-react';
import { FileChoice } from '../components/data/FileDrop';
import { Choice, choiceListClasses } from '../components/ui/Choice';
import { SidebarTrigger } from '../components/ui/sidebar';
import { useAuth } from '../contexts/AuthProvider';
import { useDashboard } from '../contexts/DashboardProvider';
import { pickFile } from '../utils/download';

export const EmptyStateView: FC = () => {
    const { importInputRef, openAddDataSourceModal, loadSampleData, openWorkFile } = useDashboard();
    const isGuest = useAuth().user?.kind === 'guest';
    return (
        <div className="h-full overflow-auto flex items-center justify-center p-6 bg-background">
            <SidebarTrigger className="absolute left-4 top-3" />
            <div className="w-full max-w-xl">
                <h1 className="font-display text-4xl font-bold leading-tight">Start with some data</h1>
                <p className="text-muted-foreground mt-2">Then build charts and pivot tables from it.</p>
                <div className="mt-8"><FileChoice onClick={() => importInputRef.current?.click()} /></div>
                <div className={`mt-3 ${choiceListClasses}`}>
                    <Choice icon={<LinkIcon size={22} />} title="Connect a Google Sheet or REST API" description={isGuest ? 'Needs an account, because our server fetches it' : 'A shared sheet, or an address that returns JSON or CSV'} isDisabled={isGuest} onClick={openAddDataSourceModal} />
                    <Choice icon={<Table size={22} />} title="Try the sample" description="Sales of a fictional store" onClick={() => void loadSampleData('sales')} />
                    <Choice icon={<ArchiveRestore size={22} />} title="Put a backup back" description="A .pivotal file from this app" onClick={() => pickFile(file => void openWorkFile(file))} />
                </div>
            </div>
        </div>
    );
};
