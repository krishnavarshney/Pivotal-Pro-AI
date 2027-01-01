import { FC, useState } from 'react';
import { Section } from '../../components/common/Section';
import { Button } from '../../components/ui/Button';
import { inputClasses } from '../../components/ui/utils';
import { useAuth } from '../../contexts/AuthProvider';
import { useDashboard } from '../../contexts/DashboardProvider';
import { notificationService } from '../../services/notificationService';

export const DangerZone: FC = () => {
    const { user, deleteAccount } = useAuth();
    const { clearApplicationState } = useDashboard();
    const [email, setEmail] = useState('');
    const [isDeleting, setIsDeleting] = useState(false);

    const handleDelete = async () => {
        setIsDeleting(true);
        try {
            await deleteAccount();
        } catch (e) {
            notificationService.error((e as Error).message);
            setIsDeleting(false);
        }
    };

    if (user?.kind === 'guest') {
        return (
            <Section title="Delete the trial" description="Removes every page and all data of the trial from this browser, right away. There is no other copy.">
                <Button variant="destructive" onClick={handleDelete} disabled={isDeleting}>{isDeleting ? 'Deleting...' : 'Delete the trial'}</Button>
            </Section>
        );
    }

    return (
        <div className="space-y-6">
            <Section title="Delete my data" description="Removes every page, widget, data source, story and template. Your account stays.">
                <Button variant="destructive" onClick={clearApplicationState}>Delete my data</Button>
            </Section>
            <Section title="Delete my account" description="Removes the account and everything stored with it, right away. It cannot be undone.">
                <label htmlFor="confirm-email" className="text-sm">Type <strong>{user?.email}</strong> to confirm.</label>
                <div className="flex flex-col sm:flex-row gap-2 mt-2">
                    <input id="confirm-email" value={email} onChange={e => setEmail(e.target.value)} className={inputClasses} autoComplete="off" />
                    <Button variant="destructive" onClick={handleDelete} disabled={isDeleting || email.trim().toLowerCase() !== user?.email.toLowerCase()}>
                        {isDeleting ? 'Deleting...' : 'Delete my account'}
                    </Button>
                </div>
            </Section>
        </div>
    );
};
