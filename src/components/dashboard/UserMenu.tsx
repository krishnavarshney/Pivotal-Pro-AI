import { FC, useState } from 'react';
import { Settings, ShieldCheck, LogOut, UserPlus } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useAuth } from '../../contexts/AuthProvider';
import { Popover } from '../ui/Popover';

export const UserMenu: FC = () => {
    const { setView, signOut } = useDashboard();
    const { user } = useAuth();
    const [isUserMenuOpen, setUserMenuOpen] = useState(false);

    if (!user) return null;

    return (
        <Popover isOpen={isUserMenuOpen} onClose={() => setUserMenuOpen(false)} trigger={
            <button onClick={() => setUserMenuOpen(true)} className="w-9 h-9 rounded-full bg-primary text-primary-foreground font-bold flex items-center justify-center text-sm hover:bg-primary/30 transition-colors" aria-label={`Open user menu for ${user.name}`}>{user.initials}</button>
        } contentClassName="w-56 p-2" align="right">
            {({ close }) => (
                <div className="flex flex-col gap-1">
                    <div className="px-2 py-1 border-b border-border mb-1">
                        <p className="text-sm font-semibold">{user.name}</p>
                        <p className="text-xs text-muted-foreground">{user.kind === 'guest' ? 'Trying it without an account' : user.email}</p>
                    </div>
                    {user.kind === 'guest' && <button onClick={() => { void signOut('signup'); close(); }} className="w-full text-left flex items-center gap-2 p-2 rounded text-sm hover:bg-accent"><UserPlus size={16} /> Create an account</button>}
                    <button onClick={() => { setView('settings'); close(); }} className="w-full text-left flex items-center gap-2 p-2 rounded text-sm hover:bg-accent"><Settings size={16} /> Settings</button>
                    {user.role === 'ADMIN' && (
                        <button onClick={() => { setView('admin'); close(); }} className="w-full text-left flex items-center gap-2 p-2 rounded text-sm hover:bg-accent"><ShieldCheck size={16} /> Admin</button>
                    )}
                    <div className="h-px bg-border my-1" />
                    <button onClick={() => { void signOut(); close(); }} className="w-full text-left flex items-center gap-2 p-2 rounded text-sm hover:bg-accent"><LogOut size={16} /> {user.kind === 'guest' ? 'Leave the trial' : 'Sign out'}</button>
                </div>
            )}
        </Popover>
    );
};
