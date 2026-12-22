import { createContext, useState, useContext, useEffect, useCallback, FC, ReactNode } from 'react';
import { User, AuthContextProps } from '../utils/types';
import * as authService from '../services/authService';
import { SESSION_EXPIRED } from '../services/http';
import { flushPendingSaves } from '../services/pendingSaves';

const AuthContext = createContext<AuthContextProps | null>(null);

export const useAuth = (): AuthContextProps => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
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

    const login = async (email: string, password: string) => setUser(await authService.login(email, password));
    const signup = async (name: string, email: string, password: string) => setUser(await authService.signup(name, email, password));
    const logout = async () => {
        await flushPendingSaves();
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
