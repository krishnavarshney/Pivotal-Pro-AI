import { FC } from 'react';
import { Link } from 'lucide-react';
import { useAuth } from '../../contexts/AuthProvider';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useFileTarget } from '../../hooks/useFileDrop';
import { Connector } from '../../utils/types';
import { FileChoice } from '../data/FileDrop';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogOverlay, DialogTitle } from '../ui/Dialog';

const REST_API: Connector = { id: 'rest_api', name: 'REST API', category: 'Application', icon: <Link size={24} />, description: 'A public web address that answers with JSON.' };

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
                    <button
                        disabled={isGuest}
                        onClick={() => { openDataSourceConnectionModal(REST_API); onClose(); }}
                        className="flex items-center gap-4 text-left w-full p-4 bg-card rounded-xl border border-border transition-colors enabled:hover:border-primary"
                    >
                        <span className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center text-primary flex-shrink-0">{REST_API.icon}</span>
                        <span>
                            <span className="block font-semibold text-foreground">{REST_API.name}</span>
                            <span className="block text-sm text-muted-foreground">{isGuest ? 'Needs an account, because our server fetches it.' : REST_API.description}</span>
                        </span>
                    </button>
                </div>
            </DialogContent>
        </Dialog>
    );
};

export const AddDataSourceModal: FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => (isOpen ? <Content onClose={onClose} /> : null);
