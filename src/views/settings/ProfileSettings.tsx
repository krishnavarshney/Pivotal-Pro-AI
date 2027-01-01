import { FC, FormEvent, useState } from 'react';
import { Section } from '../../components/common/Section';
import { Button } from '../../components/ui/Button';
import { Label } from '../../components/ui/Label';
import { useAuth } from '../../contexts/AuthProvider';
import * as authService from '../../services/authService';
import { notificationService } from '../../services/notificationService';
import { Input } from '../../components/ui/Input';


export const ProfileSettings: FC = () => {
    const { user, revalidate } = useAuth();
    const [name, setName] = useState(user?.name || '');
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [isBusy, setIsBusy] = useState(false);

    const submit = (action: () => Promise<unknown>, message: string) => async (e: FormEvent) => {
        e.preventDefault();
        setIsBusy(true);
        try {
            await action();
            notificationService.success(message);
        } catch (error) {
            notificationService.error((error as Error).message);
        } finally {
            setIsBusy(false);
        }
    };

    return (
        <div className="space-y-6">
            <Section title="Profile">
                <form className="space-y-4 max-w-md" onSubmit={submit(async () => { await authService.updateName(name.trim()); await revalidate(); }, 'Name saved.')}>
                    <div>
                        <Label htmlFor="name">Name</Label>
                        <Input id="name" value={name} onChange={e => setName(e.target.value)} required maxLength={100} autoComplete="name" className="mt-1" />
                    </div>
                    <div>
                        <Label htmlFor="email">Email</Label>
                        <Input id="email" value={user?.email || ''} disabled className="mt-1" />
                    </div>
                    <Button type="submit" disabled={isBusy || !name.trim() || name.trim() === user?.name}>Save</Button>
                </form>
            </Section>
            <Section title="Password">
                <form
                    className="space-y-4 max-w-md"
                    onSubmit={submit(async () => {
                        await authService.changePassword(currentPassword, newPassword);
                        setCurrentPassword('');
                        setNewPassword('');
                    }, 'Password changed. Your other devices are signed out.')}
                >
                    <div>
                        <Label htmlFor="current-password">Current password</Label>
                        <Input id="current-password" type="password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} required autoComplete="current-password" className="mt-1" />
                    </div>
                    <div>
                        <Label htmlFor="new-password">New password, at least 8 characters</Label>
                        <Input id="new-password" type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} required minLength={8} maxLength={72} autoComplete="new-password" className="mt-1" />
                    </div>
                    <Button type="submit" disabled={isBusy}>Change password</Button>
                </form>
            </Section>
            <Section title="Other devices" description="Signs you out everywhere except here. Do this if you lost a phone or left a shared computer signed in.">
                <form onSubmit={submit(authService.signOutOthers, 'Your other devices are signed out.')}><Button type="submit" variant="outline" disabled={isBusy}>Sign out other devices</Button></form>
            </Section>
        </div>
    );
};
