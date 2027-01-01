import { FC, useState } from 'react';
import { useAuth } from '../../contexts/AuthProvider';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useLoad } from '../../hooks/useLoad';
import * as adminService from '../../services/adminService';
import { notificationService } from '../../services/notificationService';
import { CopyField } from '../common/CopyField';
import { Section } from '../common/Section';
import { Button } from '../ui/Button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/Table';
import { inputClasses } from '../ui/utils';

const PAGE_SIZE = 20;

export const AdminUsers: FC = () => {
    const { user: me } = useAuth();
    const { openConfirmationModal } = useDashboard();
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(0);
    const { data, error, reload } = useLoad(() => adminService.getUsers(search, page * PAGE_SIZE, PAGE_SIZE), [search, page]);

    const setSuspended = (user: adminService.AdminUser) => {
        const change = () => adminService.setSuspended(user.id, !user.suspended).then(reload, (e: Error) => notificationService.error(e.message));
        if (user.suspended) return void change();
        openConfirmationModal({ title: `Suspend ${user.name}?`, message: 'They are signed out and cannot sign in until you lift it. Their data stays.', onConfirm: change });
    };

    const [resetLink, setResetLink] = useState<{ name: string; url: string } | null>(null);
    const createLink = ({ id, name }: adminService.AdminUser) => openConfirmationModal({
        title: `New password for ${name}?`,
        message: 'This makes a link that works once, for 24 hours. Whoever has it can choose a new password and open the account, so send it only to its owner.',
        confirmLabel: 'Create link',
        onConfirm: () => adminService.createResetLink(id).then(
            ({ token }) => setResetLink({ name, url: `${window.location.origin}/reset#${token}` }),
            (e: Error) => notificationService.error(e.message),
        ),
    });

    return (
        <Section
            title="Users"
            action={<input value={search} onChange={e => { setSearch(e.target.value); setPage(0); }} placeholder="Search name or email" aria-label="Search users" className={`${inputClasses} max-w-xs`} />}
        >
            {error && <p className="text-sm text-destructive">{error}</p>}
            {resetLink && <div className="mb-4" role="status"><CopyField key={resetLink.url} label={`Link for ${resetLink.name}, works once within 24 hours`} value={resetLink.url} /></div>}
            <Table>
                <TableHeader>
                    <TableRow><TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Joined</TableHead><TableHead>Status</TableHead><TableHead><span className="sr-only">Actions</span></TableHead></TableRow>
                </TableHeader>
                <TableBody>
                    {data?.users.map(user => (
                        <TableRow key={user.id}>
                            <TableCell className="font-medium">{user.name}</TableCell>
                            <TableCell>{user.email}</TableCell>
                            <TableCell>{user.createdAt && new Date(user.createdAt).toLocaleDateString()}</TableCell>
                            <TableCell>{user.suspended ? 'Suspended' : user.role === 'ADMIN' ? 'Admin' : 'Active'}</TableCell>
                            <TableCell className="text-right whitespace-nowrap space-x-2">
                                <Button size="sm" variant="outline" onClick={() => createLink(user)}>New password</Button>
                                {user.id !== me?.id && <Button size="sm" variant="outline" onClick={() => setSuspended(user)}>{user.suspended ? 'Lift suspension' : 'Suspend'}</Button>}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
            {data && (
                <div className="flex items-center justify-between mt-4 text-sm text-muted-foreground">
                    <span>{data.total.toLocaleString()} {data.total === 1 ? 'user' : 'users'}</span>
                    <div className="flex gap-2">
                        <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
                        <Button size="sm" variant="outline" disabled={(page + 1) * PAGE_SIZE >= data.total} onClick={() => setPage(page + 1)}>Next</Button>
                    </div>
                </div>
            )}
        </Section>
    );
};
