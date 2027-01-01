import { FC, useMemo, useState } from 'react';
import { useAuth } from '../../contexts/AuthProvider';
import { useData } from '../../contexts/DataContext';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useLoad } from '../../hooks/useLoad';
import { flushPendingSaves } from '../../services/pendingSaves';
import { endShare, findShare, savePage, Share, shareLink } from '../../services/sharing';
import { packPage } from '../../utils/sharedPage';
import { DashboardPage } from '../../utils/types';
import { SegmentedControl } from '../arc/SegmentedControl';
import { CopyField } from '../common/CopyField';
import { Button } from '../ui/Button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogOverlay, DialogTitle } from '../ui/Dialog';

const DAY = 86_400_000;
const asDate = (value: string) => new Date(value).toLocaleDateString(undefined, { dateStyle: 'long' });
const daysOf = ({ expiresAt }: Share) => (!expiresAt ? 0 : Date.parse(expiresAt) - Date.now() > 7 * DAY ? 30 : 7);

const Content: FC<{ page: DashboardPage; onClose: () => void }> = ({ page, onClose }) => {
    const { datasets, relationships } = useData();
    const { data: saved, error: loadError } = useLoad(() => findShare(page.id).then(share => ({ share })));
    const [changed, setChanged] = useState<{ share: Share | null } | null>(null);
    const [chosenDays, setDays] = useState<number | null>(null);
    const [busy, setBusy] = useState<'save' | 'end' | null>(null);
    const [message, setMessage] = useState<{ isError: boolean; text: string } | null>(null);
    const shared = useMemo(() => packPage(page, datasets, relationships), [page, datasets, relationships]);

    const share = (changed ?? saved)?.share ?? null;
    const isEnded = Boolean(share?.expiresAt && Date.parse(share.expiresAt) < Date.now());
    const days = chosenDays ?? (share ? daysOf(share) : 7);

    const act = async (kind: 'save' | 'end', action: () => Promise<Share | null>, text: string) => {
        setBusy(kind);
        setMessage(null);
        try {
            setChanged({ share: await action() });
            setMessage({ isError: false, text });
        } catch (error) {
            setMessage({ isError: true, text: (error as Error).message });
        } finally {
            setBusy(null);
        }
    };
    const save = () => act('save', async () => {
        // A page made a moment ago may not be on the server yet
        if (!await flushPendingSaves()) throw new Error('Your last changes are not saved yet. Try again in a moment.');
        return savePage(page.id, { ...shared, savedAt: new Date().toISOString() }, days);
    }, share ? 'The link now shows the page as it is here.' : 'The link is ready.');

    if (!saved && !loadError) return <p className="p-6 text-muted-foreground">Loading...</p>;
    return (
        <>
            <div className="min-h-0 space-y-5 overflow-y-auto p-6 pt-2">
                {share && (
                    <div>
                        <CopyField label="Link" value={shareLink(share)} />
                        <p className="mt-2 text-sm text-muted-foreground">
                            Copy from {asDate(share.updatedAt)}. Later changes show only after you update it. {isEnded ? 'The link has ended. Update it to open it again.' : share.expiresAt ? `It works until ${asDate(share.expiresAt)}.` : 'It works until you stop it.'}
                        </p>
                    </div>
                )}
                <div>
                    <p className="mb-2 text-sm font-medium">{share ? 'After the update the link works for' : 'The link works for'}</p>
                    <SegmentedControl label="How long the link works" value={String(days)} onChange={value => setDays(Number(value))} options={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '0', label: 'No end' }]} />
                </div>
                <div className="text-sm">
                    <h3 className="font-medium">What everyone with the link can get</h3>
                    <p className="mt-1 text-muted-foreground">The page, and every row of the columns it uses. Rows that a filter hides are in there too, because visitors can change the page filters. Notes on the charts go along. Comments stay here.</p>
                    <ul className="mt-3 space-y-2">
                        {shared.sources.map(({ id, name, fields, data }) => (
                            <li key={id}>
                                <span className="font-medium">{name}</span>, {data.length.toLocaleString()} rows
                                <span className="block text-muted-foreground">{[...fields.dimensions, ...fields.measures].map(f => f.simpleName).join(', ')}</span>
                            </li>
                        ))}
                    </ul>
                </div>
                <p role={message?.isError || loadError ? 'alert' : 'status'} className={`text-sm empty:hidden ${message?.isError || loadError ? 'text-destructive' : ''}`}>{loadError ?? message?.text}</p>
            </div>
            <DialogFooter>
                {share && <Button variant="outline" className="sm:mr-auto" disabled={busy !== null} onClick={() => void act('end', async () => { await endShare(page.id); return null; }, 'The link does not work any more.')}>{busy === 'end' ? 'Stopping...' : 'Stop sharing'}</Button>}
                <Button variant="outline" onClick={onClose}>Close</Button>
                <Button disabled={busy !== null || Boolean(loadError)} onClick={save}>{busy === 'save' ? 'Saving...' : share ? 'Update the copy' : 'Create link'}</Button>
            </DialogFooter>
        </>
    );
};

export const ShareDialog: FC<{ onClose: () => void }> = ({ onClose }) => {
    const { activePage, signOut } = useDashboard();
    const { user } = useAuth();
    const isGuest = user?.kind === 'guest';
    if (!activePage) return null;
    return (
        <Dialog open onOpenChange={onClose}>
            <DialogOverlay />
            <DialogContent className="max-h-[90dvh]">
                <DialogHeader>
                    <DialogTitle>Share this page</DialogTitle>
                    <DialogDescription>{isGuest ? 'The copy lies on our server, so sharing needs an account. Your trial moves along when you create one.' : 'Anyone with the link can look at a copy of it, without an account.'}</DialogDescription>
                </DialogHeader>
                {isGuest
                    ? <DialogFooter><Button variant="outline" onClick={onClose}>Close</Button><Button onClick={() => void signOut('signup')}>Create an account</Button></DialogFooter>
                    : <Content page={activePage} onClose={onClose} />}
            </DialogContent>
        </Dialog>
    );
};
