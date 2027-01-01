import { FC } from 'react';
import { FileSpreadsheet, XCircle } from 'lucide-react';
import { UploadProgress } from '../../utils/types';
import { Button } from './Button';
import { cn } from './utils';

export const UploadProgressModal: FC<{ progress: UploadProgress | null; onClose?: () => void }> = ({ progress, onClose }) => {
    if (!progress) return null;
    const isError = progress.stage === 'error';
    const Icon = isError ? XCircle : FileSpreadsheet;

    return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-[color-mix(in_srgb,var(--ink)_58%,transparent)]">
            <div role={isError ? 'alertdialog' : 'status'} aria-label={progress.fileName} className="bg-card border border-border rounded-2xl shadow-xl p-6 w-full max-w-md mx-4 space-y-4">
                <div className="flex items-center gap-3">
                    <Icon size={24} className={cn('flex-shrink-0', isError ? 'text-destructive' : 'text-primary')} />
                    <h2 className="font-semibold text-foreground truncate">{progress.fileName}</h2>
                    {progress.fileSize && <span className="ml-auto text-sm text-muted-foreground whitespace-nowrap">{(progress.fileSize / 1048576).toFixed(1)} MB</span>}
                </div>
                {!isError && (
                    <div className="h-2 bg-secondary rounded-full overflow-hidden">
                        <div className="h-full bg-primary-mark rounded-full transition-[width] duration-300" style={{ width: `${progress.progress}%` }} />
                    </div>
                )}
                <p className="text-sm text-muted-foreground">{progress.message}</p>
                {isError && onClose && <Button onClick={onClose} className="w-full">Close</Button>}
            </div>
        </div>
    );
};
