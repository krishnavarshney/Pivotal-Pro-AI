import { FC } from 'react';
import { useFileDrop } from '../../hooks/useFileDrop';
import { DropSheets } from '../arc/DropSheets';

/** Dropped on the sign-in page. It waits here while the trial opens, because that starts the app anew. */
export const waitingFile: { current: File | null } = { current: null };

/** Lies over the window while a file is held above it. */
export const DropLayer: FC = () => {
    const label = useFileDrop();
    if (!label) return null;
    return (
        <div className="file-drop pointer-events-none fixed inset-0 z-[190] bg-background/85 p-4">
            <div className="flex h-full flex-col items-center justify-center gap-4 rounded-2xl border-2 border-primary">
                <DropSheets isOpen />
                <p role="status" className="text-2xl font-semibold tracking-tight">{label}</p>
            </div>
        </div>
    );
};
