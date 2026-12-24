import { RefObject, useEffect, useRef } from 'react';

type Layer = { current: () => void };
const layers: Layer[] = [];

// One listener for all layers, so that Escape closes what is on top and nothing below it
document.addEventListener('keydown', event => {
    const top = layers[layers.length - 1];
    if (event.key !== 'Escape' || event.defaultPrevented || !top) return;
    event.preventDefault();
    top.current();
});

/** True while a menu, sheet or dialog is open. Page shortcuts must not act behind or over one. */
export const hasOpenLayer = () => layers.length > 0;

/** Registers an open menu, sheet or dialog. Escape closes the one that was opened last. */
export const useEscape = (isOpen: boolean, onClose: () => void) => {
    const layer = useRef(onClose);
    useEffect(() => { layer.current = onClose; });
    useEffect(() => {
        if (!isOpen) return;
        layers.push(layer);
        return () => { layers.splice(layers.indexOf(layer), 1); };
    }, [isOpen]);
};

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Moves focus into a dialog, keeps Tab inside it, and gives focus back afterwards. */
export const useFocusTrap = (ref: RefObject<HTMLElement | null>) => {
    useEffect(() => {
        const element = ref.current;
        if (!element) return;
        const before = document.activeElement as HTMLElement | null;
        if (!element.contains(before)) element.focus({ preventScroll: true });

        const handleTab = (event: KeyboardEvent) => {
            if (event.key !== 'Tab') return;
            const items = Array.from(element.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(item => item.getClientRects().length > 0);
            if (items.length === 0) return;
            const edge = event.shiftKey ? items[0] : items[items.length - 1];
            if (document.activeElement !== edge && !(event.shiftKey && document.activeElement === element)) return;
            event.preventDefault();
            (event.shiftKey ? items[items.length - 1] : items[0]).focus();
        };
        element.addEventListener('keydown', handleTab);
        return () => {
            element.removeEventListener('keydown', handleTab);
            if (before?.isConnected) before.focus({ preventScroll: true });
        };
    }, [ref]);
};
