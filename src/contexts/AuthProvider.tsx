import { createContext, useState, useContext, useEffect, useCallback, FC, ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { User, AuthContextProps } from '../utils/types';
import * as authService from '../services/authService';
import { SESSION_EXPIRED } from '../services/http';

const AuthContext = createContext<AuthContextProps | null>(null);

export const useAuth = (): AuthContextProps => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};

/** The sign-in page lifts off the workspace. The browser moves a picture of it, because the page itself is thrown away when the account changes. */
const liftCurtain = async (update: () => void) => {
    const page = document as Document & { startViewTransition?: (update: () => void) => { updateCallbackDone: Promise<void>; finished: Promise<void> } };
    if (!page.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return update();
    document.documentElement.classList.add('is-arriving');
    const transition = page.startViewTransition(() => flushSync(update));
    void transition.finished.catch(() => undefined).then(() => document.documentElement.classList.remove('is-arriving'));
    await transition.updateCallbackDone;
};

export const AuthProvider: FC<{ children: ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<User | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    const revalidate = useCallback(async () => {
        setUser(await authService.getMe().catch(() => null));
        setIsLoading(false);
    }, []);

    useEffect(() => {
        void revalidate();
        const onExpired = () => setUser(null);
        window.addEventListener(SESSION_EXPIRED, onExpired);
        return () => window.removeEventListener(SESSION_EXPIRED, onExpired);
    }, [revalidate]);

    const login = async (email: string, password: string) => {
        const next = await authService.login(email, password);
        await liftCurtain(() => setUser(next));
    };
    const signup = async (name: string, email: string, password: string) => {
        const next = await authService.signup(name, email, password);
        await liftCurtain(() => setUser(next));
    };
    const logout = async () => {
        await authService.logout();
        setUser(null);
    };
    const deleteAccount = async () => {
        await authService.deleteAccount();
        setUser(null);
    };

    return (
        <AuthContext.Provider value={{ user, isAuthenticated: user !== null, isLoading, login, signup, logout, deleteAccount, revalidate }}>
            {children}
        </AuthContext.Provider>
    );
};
