import { FC, useEffect, useState } from 'react';
import { DropLayer, waitingFile } from '../../components/data/DropLayer';
import { LoadingOverlay } from '../../components/ui/LoadingOverlay';
import { useAuth } from '../../contexts/AuthProvider';
import { useFileTarget } from '../../hooks/useFileDrop';
import { usePreference } from '../../hooks/usePreference';
import { DEFAULT_THEME, THEME_KEY, useThemeOnPage } from '../../hooks/useThemeOnPage';
import { loadWorkspace } from '../../loadWorkspace';
import { registerShowToast } from '../../services/notificationService';
import { resolveTheme } from '../../utils/theme';
import { AuthView } from './AuthView';

const SignIn: FC<{ isDark: boolean; onToggleMode: () => void }> = props => {
    const { startTrial } = useAuth();
    const [notice, setNotice] = useState('');
    useEffect(() => registerShowToast(({ message }) => setNotice(message)), []);
    useEffect(() => {
        // After the page is there, so that it does not compete with it. Who signs in waits for it if it is not done.
        const timer = setTimeout(() => void loadWorkspace().catch(() => undefined), 300);
        return () => clearTimeout(timer);
    }, []);
    useFileTarget({ label: 'Drop to try it, without an account', onFile: file => { waitingFile.current = file; startTrial().catch((e: Error) => setNotice(e.message)); } });
    return (
        <>
            <AuthView {...props} />
            <DropLayer />
            {notice && <p role="alert" className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-md rounded-lg border border-border bg-popover p-4 text-sm shadow-lg">{notice}</p>}
        </>
    );
};

/** Everything before the app itself: waiting for the server, the sign-in page, and a shared link that does not work. */
export const SignedOut: FC = () => {
    const { isLoading, sharedPage } = useAuth();
    const [savedTheme, setTheme] = usePreference(THEME_KEY, DEFAULT_THEME);
    const theme = resolveTheme(savedTheme);
    useThemeOnPage(theme);

    if (isLoading) return <LoadingOverlay message="Loading..." />;
    if (sharedPage?.error) {
        return (
            <main className="flex h-[100dvh] flex-col items-center justify-center gap-4 p-6 text-center">
                <h1 className="text-xl font-semibold">This page cannot be opened</h1>
                <p className="max-w-md text-muted-foreground">{sharedPage.error}</p>
                <a href="/" className="text-primary hover:underline">Go to Pivotal Pro</a>
            </main>
        );
    }
    return <SignIn isDark={theme.mode === 'dark'} onToggleMode={() => setTheme(saved => ({ ...saved, mode: saved.mode === 'dark' ? 'light' : 'dark' }))} />;
};
