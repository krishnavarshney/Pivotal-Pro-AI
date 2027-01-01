import type { ComponentType } from 'react';

const WAS_SIGNED_IN = 'pivotalProWasSignedIn';

/** The app behind the sign-in page. Null until it has loaded. */
export let Workspace: ComponentType | null = null;

/** Somebody who only sees the sign-in page does not wait for the rest of the app. It loads while they type. */
export const loadWorkspace = async () => {
    const loaded = await import('./Workspace').catch(() => { throw new Error('The app could not be loaded. Check your connection and reload the page.'); });
    Workspace = loaded.Workspace;
};

/** Only a hint about what to load first. Whether someone is signed in, the server says. */
export const rememberSignedIn = (isSignedIn: boolean) => {
    try {
        if (isSignedIn) localStorage.setItem(WAS_SIGNED_IN, '1');
        else localStorage.removeItem(WAS_SIGNED_IN);
    } catch {
        // Storage is blocked. The app then loads a moment later.
    }
};
export const wasSignedIn = () => {
    try {
        return localStorage.getItem(WAS_SIGNED_IN) !== null;
    } catch {
        return false;
    }
};
