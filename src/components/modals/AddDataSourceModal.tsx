import { FC } from 'react';
import { Link, Sheet } from 'lucide-react';
import { useAuth } from '../../contexts/AuthProvider';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useFileTarget } from '../../hooks/useFileDrop';
import { Connector } from '../../utils/types';
import { FileChoice } from '../data/FileDrop';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogOverlay, DialogTitle } from '../ui/Dialog';

const REST_API: Connector = { id: 'rest_api', name: 'REST API', category: 'Application', icon: <Link size={24} />, description: 'A public web address that answers with JSON or CSV.' };

/** Google gives it as CSV at an address, so the rest works as for any other address. */
export const GOOGLE_SHEET: Connector = { id: 'rest_api', name: 'Google Sheet', category: 'Application', icon: <Sheet size={24} />, description: 'A shared sheet, by its link. It can refresh by itself.' };

const Content: FC<{ onClose: () => void }> = ({ onClose }) => {
    const { openDataSourceConnectionModal, importInputRef, addDataSourceFromFile } = useDashboard();
    const isGuest = useAuth().user?.kind === 'guest';
    useFileTarget({ label: 'Drop to add it as data', isDialog: true, onFile: file => { onClose(); void addDataSourceFromFile(file); } });
    return (
        <Dialog open onOpenChange={onClose}>
            <DialogOverlay />
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Add data</DialogTitle>
                    <DialogDescription>Where is your data?</DialogDescription>
                </DialogHeader>
                <div className="p-4 md:p-6 space-y-3">
                    <FileChoice onClick={() => { importInputRef.current?.click(); onClose(); }} />
                    {[GOOGLE_SHEET, REST_API].map(connector => (
                        <button
                            key={connector.name}
                            disabled={isGuest}
                            onClick={() => { openDataSourceConnectionModal(connector); onClose(); }}
                            className="flex items-center gap-4 text-left w-full p-4 bg-card rounded-xl border border-border transition-colors enabled:hover:border-primary"
                        >
                            <span className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center text-primary flex-shrink-0">{connector.icon}</span>
                            <span>
                                <span className="block font-semibold text-foreground">{connector.name}</span>
                                <span className="block text-sm text-muted-foreground">{isGuest ? 'Needs an account, because our server fetches it.' : connector.description}</span>
                            </span>
                        </button>
                    ))}
                </div>
            </DialogContent>
        </Dialog>
    );
};

export const AddDataSourceModal: FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => (isOpen ? <Content onClose={onClose} /> : null);
