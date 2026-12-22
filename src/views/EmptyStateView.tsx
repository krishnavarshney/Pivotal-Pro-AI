import { FC, ReactNode } from 'react';
import { FileSpreadsheet, Link as LinkIcon, Table } from 'lucide-react';
import { SidebarTrigger } from '../components/ui/sidebar';
import { useDashboard } from '../contexts/DashboardProvider';

export const Choice: FC<{ id?: string; icon: ReactNode; title: string; description: string; onClick: () => void }> = ({ id, icon, title, description, onClick }) => (
    <button id={id} onClick={onClick} className="w-full flex items-center gap-4 p-5 text-left hover:bg-accent focus-visible:bg-accent">
        <span className="text-primary">{icon}</span>
        <span>
            <span className="block font-medium">{title}</span>
            <span className="block text-sm text-muted-foreground mt-0.5">{description}</span>
        </span>
    </button>
);

export const EmptyStateView: FC = () => {
    const { importInputRef, openAddDataSourceModal, loadSampleData } = useDashboard();
    return (
        <div className="h-full overflow-auto flex items-center justify-center p-6 bg-background">
            <SidebarTrigger className="absolute top-3 left-4" />
            <div className="w-full max-w-lg">
                <h1 className="text-3xl font-semibold tracking-tight">Start with some data</h1>
                <p className="text-muted-foreground mt-2">Then build charts and pivot tables from it.</p>
                <div className="mt-8 bg-card border border-border rounded-xl divide-y divide-border overflow-hidden">
                    <Choice id="onboarding-upload-file" icon={<FileSpreadsheet size={22} />} title="Upload a file" description="CSV or Excel" onClick={() => importInputRef.current?.click()} />
                    <Choice icon={<LinkIcon size={22} />} title="Connect a REST API" description="Any address that returns JSON rows" onClick={openAddDataSourceModal} />
                    <Choice icon={<Table size={22} />} title="Try the sample" description="Sales of a fictional store" onClick={() => void loadSampleData('sales')} />
                </div>
            </div>
        </div>
    );
};
