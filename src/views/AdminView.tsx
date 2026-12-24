import { FC, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { AdminAuditLogs } from '../components/admin/AdminAuditLogs';
import { AdminOverview } from '../components/admin/AdminOverview';
import { AdminProviders } from '../components/admin/AdminProviders';
import { AdminUsers } from '../components/admin/AdminUsers';
import { ViewHeader } from '../components/common/ViewHeader';
import { cn } from '../components/ui/utils';

const TABS = { Overview: AdminOverview, Users: AdminUsers, 'AI keys': AdminProviders, Log: AdminAuditLogs };

export const AdminView: FC = () => {
    const [active, setActive] = useState<keyof typeof TABS>('Overview');
    const Content = TABS[active];
    return (
        <div className="h-full bg-background flex flex-col">
            <ViewHeader icon={<ShieldCheck size={24} />} title="Admin" />
            <nav className="flex gap-1 px-6 border-b border-border">
                {(Object.keys(TABS) as (keyof typeof TABS)[]).map(tab => (
                    <button
                        key={tab}
                        onClick={() => setActive(tab)}
                        aria-current={active === tab ? 'page' : undefined}
                        className={cn('px-3 py-3 text-sm font-medium border-b-2 -mb-px', active === tab ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}
                    >
                        {tab}
                    </button>
                ))}
            </nav>
            <div className="flex-grow p-6 overflow-y-auto">
                <div className="max-w-6xl mx-auto"><Content /></div>
            </div>
        </div>
    );
};
