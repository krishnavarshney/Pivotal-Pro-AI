import { useEffect, useRef, useState } from 'react';
import { notificationService } from '../services/notificationService';
import { hasOpenLayer } from './useLayer';

interface Target { label: string; onFile: (file: File) => void; isDialog?: boolean }
const targets: { current: Target }[] = [];

/** Takes a file dropped anywhere in the window. The target that came last gets it, so a dialog goes before the page. */
export const useFileTarget = (target: Target) => {
    const latest = useRef(target);
    useEffect(() => { latest.current = target; });
    useEffect(() => {
        targets.push(latest);
        return () => { targets.splice(targets.indexOf(latest), 1); };
    }, []);
};

const findTarget = (): Target | undefined => {
    const target = targets.at(-1)?.current;
    // A dialog that has no use for a file must not lose what is typed in it
    return target && (target.isDialog || !hasOpenLayer()) ? target : undefined;
};

/** Follows a file over the window. Gives the label to show, or null. A file that nobody takes must not open in the tab and close the app. */
export const useFileDrop = (): string | null => {
    const [label, setLabel] = useState<string | null>(null);
    useEffect(() => {
        // Dragging a picture of the page itself also counts as a file in some browsers
        let isOwn = false;
        const isFile = (event: DragEvent) => !isOwn && Boolean(event.dataTransfer?.types.includes('Files'));
        const listeners: Partial<Record<keyof WindowEventMap, (event: DragEvent) => void>> = {
            dragstart: () => { isOwn = true; },
            dragend: () => { isOwn = false; },
            dragover: event => {
                if (!isFile(event)) return;
                event.preventDefault();
                const target = findTarget();
                event.dataTransfer!.dropEffect = target ? 'copy' : 'none';
                setLabel(target?.label ?? null);
            },
            dragleave: event => { if (!event.relatedTarget) setLabel(null); },
            drop: event => {
                setLabel(null);
                if (!isFile(event)) return;
                event.preventDefault();
                const files = event.dataTransfer!.files;
                if (files.length > 1) notificationService.info('Drop one file at a time.');
                else if (files.length === 1) findTarget()?.onFile(files[0]);
            },
        };
        const entries = Object.entries(listeners) as [string, EventListener][];
        entries.forEach(([name, listener]) => window.addEventListener(name, listener));
        return () => entries.forEach(([name, listener]) => window.removeEventListener(name, listener));
    }, []);
    return label;
};
