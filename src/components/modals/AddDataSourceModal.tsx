import { FC, useEffect } from 'react';
import { Link, Sheet } from 'lucide-react';
import { useAuth } from '../../contexts/AuthProvider';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useFileTarget } from '../../hooks/useFileDrop';
import { Connector } from '../../utils/types';
import { FileChoice } from '../data/FileDrop';
import { Choice, choiceListClasses } from '../ui/Choice';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogOverlay, DialogTitle } from '../ui/Dialog';

const REST_API: Connector = { id: 'rest_api', name: 'REST API', category: 'Application', icon: <Link size={22} />, description: 'A public web address that answers with JSON or CSV.' };

/** Google gives it as CSV at an address, so the rest works as for any other address. */
export const GOOGLE_SHEET: Connector = { id: 'rest_api', name: 'Google Sheet', category: 'Application', icon: <Sheet size={22} />, description: 'A shared sheet, by its link. It can refresh by itself.' };

const Content: FC<{ onClose: () => void }> = ({ onClose }) => {
    const { openDataSourceConnectionModal, importInputRef, addDataSourceFromFile } = useDashboard();
    // The next window, so that the page does not show in between
    useEffect(() => { void import('./DataSourceConnectionModal'); }, []);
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
                    <div className={choiceListClasses}>
                        {[GOOGLE_SHEET, REST_API].map(connector => (
                            <Choice
                                key={connector.name} icon={connector.icon} title={connector.name} isDisabled={isGuest}
                                description={isGuest ? 'Needs an account, because our server fetches it.' : connector.description}
                                onClick={() => { openDataSourceConnectionModal(connector); onClose(); }}
                            />
                        ))}
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
};

export const AddDataSourceModal: FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => (isOpen ? <Content onClose={onClose} /> : null);
