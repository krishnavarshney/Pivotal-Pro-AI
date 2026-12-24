import { FC } from 'react';
import { FileSpreadsheet, FileText, Link } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogOverlay, DialogTitle } from '../ui/Dialog';
import { Connector } from '../../utils/types';

const CONNECTORS: Connector[] = [
    { id: 'csv', name: 'CSV file', category: 'File', icon: <FileText size={24} />, description: 'Values separated by commas, semicolons or tabs.' },
    { id: 'excel', name: 'Excel file', category: 'File', icon: <FileSpreadsheet size={24} />, description: 'XLSX or XLS. The first sheet is used.' },
    { id: 'rest_api', name: 'REST API', category: 'Application', icon: <Link size={24} />, description: 'A public web address that answers with JSON.' },
];

export const AddDataSourceModal: FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
    const { openDataSourceConnectionModal, importInputRef } = useDashboard();
    if (!isOpen) return null;

    const handleSelect = (connector: Connector) => {
        if (connector.category === 'File') importInputRef.current?.click();
        else openDataSourceConnectionModal(connector);
        onClose();
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogOverlay />
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Add data</DialogTitle>
                    <DialogDescription>Where is your data?</DialogDescription>
                </DialogHeader>
                <div className="p-4 md:p-6 space-y-3">
                    {CONNECTORS.map(connector => (
                        <button
                            key={connector.id}
                            onClick={() => handleSelect(connector)}
                            className="flex items-center gap-4 text-left w-full p-4 bg-card rounded-xl border border-border transition-colors hover:border-primary"
                        >
                            <span className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center text-primary flex-shrink-0">{connector.icon}</span>
                            <span>
                                <span className="block font-semibold text-foreground">{connector.name}</span>
                                <span className="block text-sm text-muted-foreground">{connector.description}</span>
                            </span>
                        </button>
                    ))}
                </div>
            </DialogContent>
        </Dialog>
    );
};
