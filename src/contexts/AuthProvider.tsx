import { createContext, useState, useContext, useEffect, useCallback, FC, ReactNode } from 'react';
import { withTransition } from '../utils/viewTransition';
import { User, AuthContextProps } from '../utils/types';
import { loadWorkspace, rememberSignedIn, wasSignedIn } from '../loadWorkspace';
import * as authService from '../services/authService';
import { SESSION_EXPIRED } from '../services/http';
import { openShared, sharedToken } from '../services/sharing';
import * as trial from '../services/trial';

const AuthContext = createContext<AuthContextProps | null>(null);

export const useAuth = (): AuthContextProps => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};

const GUEST: User = { id: 'guest', name: 'Guest', email: '', initials: 'G', role: 'USER', kind: 'guest' };
const VISITOR: User = { id: 'visitor', name: 'Visitor', email: '', initials: 'V', role: 'USER', kind: 'visitor' };

/** The token of a link to choose a new password. */
export const resetToken = () => (window.location.pathname === '/reset' ? window.location.hash.slice(1) : null);

/** The sign-in page lifts off the workspace. The browser moves a picture of it, because the page itself is thrown away when the account changes. */
const liftCurtain = (update: () => void) => withTransition('is-arriving', update);

export const AuthProvider: FC<{ children: ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<User | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [firstForm, setFirstForm] = useState<'login' | 'signup'>('login');
    const [moveProblem, setMoveProblem] = useState<AuthContextProps['moveProblem']>(null);
    const [sharedPage, setSharedPage] = useState<AuthContextProps['sharedPage']>(null);

    /** Opens the account. The work of a trial moves into a new one first, and into one where that was cut off. */
    const enter = useCallback(async (next: User, { isNew = false, show = liftCurtain }: { isNew?: boolean; show?: (update: () => void) => unknown } = {}) => {
        const open = async () => {
            setMoveProblem(null);
            await loadWorkspace();
            rememberSignedIn(true);
            await show(() => setUser(next));
        };
        try {
            await trial.finishTrial(next.id, isNew);
        } catch (error) {
            setMoveProblem({
                message: (error as Error).message,
                retry: () => enter(next, { isNew: true }),
                skip: async () => {
                    await trial.cancelMove();
                    await open();
                },
            });
            return;
        }
        await open();
    }, []);

    const startTrial = useCallback(async () => {
        await Promise.all([trial.startTrial(), loadWorkspace()]);
        rememberSignedIn(true);
        await liftCurtain(() => setUser(GUEST));
    }, []);

    const revalidate = useCallback(async (isNew = false) => {
        const token = sharedToken();
        if (token) {
            try {
                const [page] = await Promise.all([openShared(token), loadWorkspace()]);
                setSharedPage(page);
                setUser(VISITOR);
            } catch (error) {
                setSharedPage({ error: (error as Error).message });
            }
        } else if (resetToken() === null) {
            const me = await authService.getMe().catch(() => null);
            if (me) {
                trial.pauseTrial();
                await enter(me, { isNew, show: update => update() });
            } else if (trial.isTrialOn()) await startTrial().catch(() => setUser(null));
            else setUser(null);
        }
        setIsLoading(false);
    }, [enter, startTrial]);

    useEffect(() => {
        // Beside the question who is signed in, not after it
        if (wasSignedIn()) void loadWorkspace().catch(() => undefined);
        void revalidate().catch(() => setUser(null)).finally(() => setIsLoading(false));
        const onExpired = () => setUser(null);
        window.addEventListener(SESSION_EXPIRED, onExpired);
        return () => window.removeEventListener(SESSION_EXPIRED, onExpired);
    }, [revalidate]);

    const login = async (email: string, password: string) => enter(await authService.login(email, password));
    const signup = async (name: string, email: string, password: string) => enter(await authService.signup(name, email, password), { isNew: true });
    const resetPassword = async (token: string, password: string) => {
        const next = await authService.resetPassword(token, password);
        window.history.replaceState(null, '', '/');
        await enter(next);
    };
    const logout = async (next: 'login' | 'signup' = 'login') => {
        if (user?.kind === 'guest') trial.pauseTrial();
        else await authService.logout();
        setFirstForm(next);
        rememberSignedIn(false);
        setUser(null);
    };
    const deleteAccount = async () => {
        if (user?.kind === 'guest') {
            trial.pauseTrial();
            await trial.deleteTrial();
        } else await authService.deleteAccount();
        setFirstForm('login');
        rememberSignedIn(false);
        setUser(null);
    };

    return (
        <AuthContext.Provider value={{ user, isAuthenticated: user !== null, isLoading, login, signup, logout, deleteAccount, revalidate, resetPassword, startTrial, firstForm, moveProblem, sharedPage }}>
            {children}
        </AuthContext.Provider>
    );
};
