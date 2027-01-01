import { FC } from 'react';
import { Settings, ShieldCheck, LogOut, UserPlus } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useAuth } from '../../contexts/AuthProvider';
import { Avatar } from '../ui/Avatar';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '../ui/DropdownMenu';

export const UserMenu: FC = () => {
    const { setView, signOut } = useDashboard();
    const { user } = useAuth();

    if (!user) return null;

    return (
        <DropdownMenu modal={false}>
            <DropdownMenuTrigger aria-label={`Open user menu for ${user.name}`} className="rounded-full transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
                <Avatar initials={user.initials} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
                <div className="px-2 py-1">
                    <p className="truncate text-sm font-semibold">{user.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{user.kind === 'guest' ? 'Trying it without an account' : user.email}</p>
                </div>
                <DropdownMenuSeparator />
                {user.kind === 'guest' && <DropdownMenuItem onSelect={() => void signOut('signup')}><UserPlus size={16} /> Create an account</DropdownMenuItem>}
                <DropdownMenuItem onSelect={() => setView('settings')}><Settings size={16} /> Settings</DropdownMenuItem>
                {user.role === 'ADMIN' && <DropdownMenuItem onSelect={() => setView('admin')}><ShieldCheck size={16} /> Admin</DropdownMenuItem>}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => void signOut()}><LogOut size={16} /> {user.kind === 'guest' ? 'Leave the trial' : 'Sign out'}</DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
};
