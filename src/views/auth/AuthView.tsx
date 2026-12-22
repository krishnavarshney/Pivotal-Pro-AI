import { FC, FormEvent, useState } from 'react';
import { BarChart3, Moon, Sun } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Label } from '../../components/ui/Label';
import { inputClasses } from '../../components/ui/utils';
import { useAuth } from '../../contexts/AuthProvider';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useLoad } from '../../hooks/useLoad';
import * as authService from '../../services/authService';

type Mode = 'login' | 'signup' | 'phone' | 'code' | 'profile';

const TITLES: Record<Mode, string> = {
    login: 'Sign in', signup: 'Create your account', phone: 'Sign in by phone', code: 'Enter the code', profile: 'Finish your account',
};
const ACTIONS: Record<Mode, string> = { login: 'Sign in', signup: 'Create account', phone: 'Send me a code', code: 'Sign in', profile: 'Save' };

const EMPTY = { name: '', email: '', password: '', phone: '', code: '' };

export const AuthView: FC = () => {
    const { login, signup, revalidate } = useAuth();
    const { themeConfig, toggleThemeMode } = useDashboard();
    const { data: config } = useLoad(authService.getPublicConfig);
    const [mode, setMode] = useState<Mode>('login');
    const [form, setForm] = useState(EMPTY);
    const [error, setError] = useState('');
    const [isBusy, setIsBusy] = useState(false);

    const change = (next: Mode) => {
        setMode(next);
        setError('');
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setIsBusy(true);
        setError('');
        const phone = form.phone.replace(/[\s()-]/g, '');
        try {
            if (mode === 'login') await login(form.email, form.password);
            else if (mode === 'signup') await signup(form.name, form.email, form.password);
            else if (mode === 'phone') {
                await authService.sendOtp(phone);
                change('code');
            } else if (mode === 'code') {
                const { isNewUser } = await authService.verifyOtp(phone, form.code);
                if (isNewUser) change('profile');
                else await revalidate();
            } else {
                await authService.completeProfile(form.name, form.email, form.password);
                await revalidate();
            }
        } catch (problem) {
            setError((problem as Error).message);
        } finally {
            setIsBusy(false);
        }
    };

    const field = (name: keyof typeof EMPTY, label: string, props: React.InputHTMLAttributes<HTMLInputElement>) => (
        <div>
            <Label htmlFor={name}>{label}</Label>
            <input id={name} name={name} required value={form[name]} onChange={e => setForm({ ...form, [name]: e.target.value })} className={`${inputClasses} mt-1.5 h-11`} {...props} />
        </div>
    );
    const isNew = mode === 'signup' || mode === 'profile';

    return (
        <div className="min-h-screen bg-background text-foreground grid lg:grid-cols-2">
            <div className="flex flex-col p-6 sm:p-10">
                <header className="flex items-center justify-between">
                    <span className="flex items-center gap-2 font-semibold"><BarChart3 size={20} className="text-primary" /> Pivotal Pro</span>
                    <Button variant="ghost" size="icon" onClick={toggleThemeMode} aria-label="Switch between light and dark">{themeConfig.mode === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</Button>
                </header>
                <main className="flex-grow flex items-center justify-center py-10">
                    <div className="w-full max-w-sm">
                        <h1 className="text-3xl font-semibold tracking-tight">{TITLES[mode]}</h1>
                        <form onSubmit={submit} className="mt-8 space-y-5">
                            {isNew && field('name', 'Name', { autoComplete: 'name', maxLength: 100 })}
                            {(isNew || mode === 'login') && field('email', 'Email', { type: 'email', autoComplete: 'email' })}
                            {mode === 'login' && field('password', 'Password', { type: 'password', autoComplete: 'current-password' })}
                            {isNew && field('password', 'Password, at least 8 characters', { type: 'password', autoComplete: 'new-password', minLength: 8, maxLength: 72 })}
                            {mode === 'phone' && field('phone', 'Phone number with country code', { type: 'tel', autoComplete: 'tel', placeholder: '+91 98765 43210' })}
                            {mode === 'code' && field('code', `Code sent to ${form.phone}`, { inputMode: 'numeric', autoComplete: 'one-time-code' })}
                            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                            <Button type="submit" className="w-full h-11" disabled={isBusy}>{isBusy ? 'One moment...' : ACTIONS[mode]}</Button>
                        </form>
                        {mode !== 'profile' && (
                            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                                {mode !== 'signup' && <button onClick={() => change('signup')} className="text-primary hover:underline">Create an account</button>}
                                {mode !== 'login' && <button onClick={() => change('login')} className="text-primary hover:underline">Sign in with email</button>}
                                {config?.otpEnabled && mode !== 'phone' && <button onClick={() => change('phone')} className="text-primary hover:underline">Sign in by phone</button>}
                            </div>
                        )}
                    </div>
                </main>
            </div>
            <aside className="hidden lg:flex flex-col justify-center gap-10 bg-secondary p-16">
                <p className="text-3xl font-semibold tracking-tight max-w-md text-balance">Drop in a spreadsheet. Get a dashboard you can explore.</p>
                <svg viewBox="0 0 400 180" className="w-full max-w-md text-primary" aria-hidden="true">
                    {[52, 78, 64, 96, 88, 120, 108, 146].map((height, i) => (
                        <rect key={i} x={i * 50} y={180 - height} width="34" height={height} rx="4" fill="currentColor" opacity={0.35 + i * 0.09} />
                    ))}
                </svg>
                <p className="text-muted-foreground max-w-md">CSV and Excel files, pivot tables, charts, filters and calculated fields. The numbers are worked out in your browser, so it stays quick.</p>
            </aside>
        </div>
    );
};
