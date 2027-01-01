import { ChangeEvent, FC, FormEvent, useEffect, useState } from 'react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { ApiTest, testApi } from '../../services/dataSourceService';
import { ConnectionDetails, Connector } from '../../utils/types';
import { JsonTree } from '../arc/JsonTree';
import { Checkbox } from '../ui/Checkbox';
import { Button } from '../ui/Button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogOverlay, DialogTitle } from '../ui/Dialog';
import { Label } from '../ui/Label';
import { cn, inputClasses } from '../ui/utils';

const ConnectionField: FC<{ id: string; label: string; type?: string; placeholder?: string; value: string; onChange: (e: ChangeEvent<HTMLInputElement>) => void }> = ({ id, label, type = 'text', placeholder, value, onChange }) => (
    <div>
        <Label htmlFor={id}>{label}</Label>
        <input id={id} name={id} type={type} placeholder={placeholder} value={value} onChange={onChange} autoComplete="off" required className={cn(inputClasses, 'mt-1')} />
    </div>
);

const EMPTY: ConnectionDetails = { type: 'rest_api', authMethod: 'none' };

export const DataSourceConnectionModal: FC<{ isOpen: boolean; onClose: () => void; connector: Connector | null }> = ({ isOpen, onClose, connector }) => {
    const { createDataSourceFromConnection } = useDashboard();
    const [details, setDetails] = useState<ConnectionDetails>(EMPTY);
    const [name, setName] = useState('');
    const [busy, setBusy] = useState<'test' | 'connect' | null>(null);
    const [loaded, setLoaded] = useState(0);
    const [result, setResult] = useState<{ isError: boolean; text: string; answer?: ApiTest } | null>(null);

    useEffect(() => {
        // The answer can be large, so it does not outlive the dialog
        setResult(null);
        if (!isOpen) return;
        setName('');
        setDetails(EMPTY);
    }, [isOpen]);

    if (!isOpen || !connector) return null;

    const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        setDetails({ ...details, [e.target.name]: e.target.value });
        setResult(null);
    };

    const handleTest = async () => {
        setBusy('test');
        try {
            const answer = await testApi(details);
            const { rows, hasMore, warning } = answer;
            if (!answer.path) return setResult({ isError: true, text: Array.isArray(answer.body) && answer.body.length === 0 ? 'The API answered with an empty list.' : 'The API answered, but there is no list of records in it. This is what it said:', answer });
            const amount = `${rows.toLocaleString()} rows`;
            setResult({ isError: false, answer, text: hasMore ? `It works: ${amount} on the first page. Connect loads the other pages too.` : `It works: ${amount}.${warning ? ` ${warning}` : ''}` });
        } catch (e) {
            setResult({ isError: true, text: (e as Error).message });
        } finally {
            setBusy(null);
        }
    };

    const handleConnect = async (e: FormEvent) => {
        e.preventDefault();
        setBusy('connect');
        // Closes this dialog when it works and reports the problem when it does not
        await createDataSourceFromConnection({ connector, details, name: name.trim(), onProgress: setLoaded });
        setBusy(null);
        setLoaded(0);
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogOverlay />
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Connect a {connector.name}</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleConnect}>
                    <div className={cn('p-6 space-y-4 overflow-y-auto', result?.answer ? 'max-h-[34vh]' : 'max-h-[60vh]')}>
                        <ConnectionField id="name" label="Name" placeholder="Orders" value={name} onChange={e => setName(e.target.value)} />
                        <ConnectionField id="baseUrl" label="Address" type="url" placeholder="https://api.example.com/v1/orders" value={details.baseUrl || ''} onChange={handleChange} />
                        <div>
                            <Label htmlFor="authMethod">Sign-in</Label>
                            <select id="authMethod" name="authMethod" value={details.authMethod} onChange={handleChange} className={cn(inputClasses, 'mt-1')}>
                                <option value="none">None</option>
                                <option value="api_key">API key in a header</option>
                                <option value="bearer">Bearer token</option>
                            </select>
                        </div>
                        {details.authMethod === 'api_key' && (
                            <ConnectionField id="apiHeader" label="Header name" placeholder="X-API-Key" value={details.apiHeader || ''} onChange={handleChange} />
                        )}
                        {details.authMethod !== 'none' && (
                            <>
                                <ConnectionField id="apiKey" label={details.authMethod === 'bearer' ? 'Token' : 'API key'} type="password" value={details.apiKey || ''} onChange={handleChange} />
                                <p className="text-xs text-muted-foreground">Saved with this data source so it can refresh. Use a key that can only read.</p>
                            </>
                        )}
                        <label className="flex items-start gap-2 text-sm text-muted-foreground">
                            <Checkbox className="mt-0.5" checked={!details.firstPageOnly} onCheckedChange={checked => { setDetails({ ...details, firstPageOnly: !checked }); setResult(null); }} />
                            <span><span className="text-foreground">Load all pages</span><br />Many APIs send long lists in parts. Turn this off to keep only the first part.</span>
                        </label>
                    </div>
                    {result && (
                        <div className="border-t border-border px-6 py-3">
                            <p role="status" className={cn('text-sm', result.isError ? 'text-destructive' : 'text-foreground')}>{result.text}</p>
                            {result.answer && (
                                <div className="mt-2 flex max-h-[26vh] flex-col rounded-lg border border-border bg-background">
                                    <JsonTree label="Answer of the API" value={result.answer.body} taken={result.answer.path ? { path: result.answer.path, note: 'Your rows' } : undefined} />
                                </div>
                            )}
                        </div>
                    )}
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={handleTest} disabled={!details.baseUrl || busy !== null}>{busy === 'test' ? 'Testing...' : 'Test'}</Button>
                        <Button type="submit" disabled={busy !== null}>{busy === 'connect' ? (loaded ? `${loaded.toLocaleString()} rows...` : 'Loading...') : 'Connect'}</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
};
