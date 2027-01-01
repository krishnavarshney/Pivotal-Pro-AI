import { RefObject, useEffect, useRef, useSyncExternalStore } from 'react';

type Layer = { current: () => void };
const layers: Layer[] = [];

let state = { opened: 0, isOpen: false };
const watchers = new Set<() => void>();
const change = (opened: number) => {
    state = { opened, isOpen: layers.length > 0 };
    watchers.forEach(watcher => watcher());
};
const watch = (watcher: () => void) => {
    watchers.add(watcher);
    return () => { watchers.delete(watcher); };
};

/** How many layers were opened so far, and whether one is open now. A higher count means that a newer layer came on top. */
export const useLayers = () => useSyncExternalStore(watch, () => state);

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
        change(state.opened + 1);
        return () => {
            layers.splice(layers.indexOf(layer), 1);
            change(state.opened);
        };
    }, [isOpen]);
};

/** Counts something that Radix opens and closes as a layer, so that page shortcuts stay quiet and messages know what lies over them.
 *  Radix closes it on Escape itself and marks the key as handled. */
export const useRadixLayer = (isOpen: boolean) => useEscape(isOpen, () => {});

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Keeps the Tab key inside something that lies over the page. */
const holdTab = (element: HTMLElement, event: KeyboardEvent) => {
    if (event.key !== 'Tab') return;
    const items = Array.from(element.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(item => item.getClientRects().length > 0);
    if (items.length === 0) return;
    const edge = event.shiftKey ? items[0] : items[items.length - 1];
    if (document.activeElement !== edge && !(event.shiftKey && document.activeElement === element)) return;
    event.preventDefault();
    (event.shiftKey ? items[items.length - 1] : items[0]).focus();
};

/** The focused element, or the button that opened the menu it is in: the menu is gone when the focus comes back. */
export const focusToKeep = () => {
    const at = document.activeElement as HTMLElement | null;
    const menu = at?.closest<HTMLElement>('[data-opener], [role=menu][aria-labelledby]');
    return (menu && document.getElementById(menu.dataset.opener ?? menu.getAttribute('aria-labelledby')!)) ?? at;
};

/** Gives the focus back to where it was before a dialog opened. */
export const returnFocus = (before: HTMLElement | null, element: HTMLElement | null) => {
    // Something else may have taken the focus already, such as the next dialog
    if (document.activeElement && document.activeElement !== document.body && !element?.contains(document.activeElement)) return;
    // A button that was drawn anew is another element with the same id. One that is gone leaves the page itself.
    const back = before?.isConnected && before !== document.body ? before : before?.id ? document.getElementById(before.id) : null;
    (back ?? document.querySelector('main'))?.focus({ preventScroll: true });
};

/** Gives the focus to a button after a text was edited in its place, unless a click took it elsewhere. */
export const useFocusBack = (isEditing: boolean, button: RefObject<HTMLElement | null>) => {
    const wasEditing = useRef(false);
    useEffect(() => {
        if (wasEditing.current && !isEditing && document.activeElement === document.body) button.current?.focus({ preventScroll: true });
        wasEditing.current = isEditing;
    }, [isEditing, button]);
};

/** Moves focus into a dialog, keeps Tab inside it, and gives focus back afterwards. */
export const useFocusTrap = (ref: RefObject<HTMLElement | null>) => {
    useEffect(() => {
        const element = ref.current;
        if (!element) return;
        const before = document.activeElement as HTMLElement | null;
        if (!element.contains(before)) element.focus({ preventScroll: true });

        const handleTab = (event: KeyboardEvent) => holdTab(element, event);
        element.addEventListener('keydown', handleTab);
        return () => {
            element.removeEventListener('keydown', handleTab);
            returnFocus(before, element);
        };
    }, [ref]);
};
