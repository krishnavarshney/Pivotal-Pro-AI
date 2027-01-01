import { FC, FormEvent, useState } from 'react';
import { MotionConfig, motion } from 'motion/react';
import { ArrowRight, BarChart3, Moon, Sun } from 'lucide-react';
import { PasswordField } from '../../components/arc/PasswordField';
import { Button } from '../../components/ui/Button';
import { Label } from '../../components/ui/Label';
import { inputClasses } from '../../components/ui/utils';
import { useAuth } from '../../contexts/AuthProvider';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useLoad } from '../../hooks/useLoad';
import * as authService from '../../services/authService';
import { AuthStage } from './AuthStage';

const MotionDiv = motion.div as any;

const RISE = { hidden: { opacity: 0, y: 14 }, shown: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] } } };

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
        <MotionDiv variants={RISE}>
            <Label htmlFor={name}>{label}</Label>
            <input id={name} name={name} required value={form[name]} onChange={e => setForm({ ...form, [name]: e.target.value })} className={`${inputClasses} mt-1.5 h-12`} {...props} />
        </MotionDiv>
    );
    const password = (props: { autoComplete: string; minLength?: number; maxLength?: number }) => (
        <MotionDiv variants={RISE}>
            <PasswordField id="password" name="password" required value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} {...props} />
        </MotionDiv>
    );
    const isNew = mode === 'signup' || mode === 'profile';

    return (
        <MotionConfig reducedMotion="user">
            <div className="grid min-h-[100dvh] grid-rows-[21rem_1fr] bg-background text-foreground sm:grid-rows-[24rem_1fr] lg:h-[100dvh] lg:grid-cols-[minmax(0,1.7fr)_minmax(26rem,1fr)] lg:grid-rows-1">
                <AuthStage />
                <span className="absolute left-5 top-5 flex items-center gap-2 font-semibold text-[#eef2ff] sm:left-10 lg:left-14 lg:top-10"><BarChart3 size={20} aria-hidden className="text-[#ff8a3d]" /> Pivotal Pro</span>
                <main className="relative flex justify-center px-6 py-7 sm:items-center sm:px-10 sm:py-10 lg:overflow-y-auto">
                    <Button variant="ghost" size="icon" className="absolute right-4 top-4" onClick={toggleThemeMode} aria-label="Switch between light and dark">{themeConfig.mode === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</Button>
                    <MotionDiv key={mode} className="my-auto w-full max-w-sm" initial="hidden" animate="shown" transition={{ staggerChildren: 0.07 }}>
                        <MotionDiv variants={RISE}><h1 className="auth-title">{TITLES[mode]}</h1></MotionDiv>
                        <form onSubmit={submit} className="mt-6 space-y-5 sm:mt-8">
                            {isNew && field('name', 'Name', { autoComplete: 'name', maxLength: 100 })}
                            {(isNew || mode === 'login') && field('email', 'Email', { type: 'email', autoComplete: 'email' })}
                            {mode === 'login' && password({ autoComplete: 'current-password' })}
                            {isNew && password({ autoComplete: 'new-password', minLength: 8, maxLength: 72 })}
                            {mode === 'phone' && field('phone', 'Phone number with country code', { type: 'tel', autoComplete: 'tel', placeholder: '+91 98765 43210' })}
                            {mode === 'code' && field('code', `Code sent to ${form.phone}`, { inputMode: 'numeric', autoComplete: 'one-time-code' })}
                            {error && <p key={error} role="alert" className="auth-error text-sm text-destructive">{error}</p>}
                            <MotionDiv variants={RISE}>
                                <Button type="submit" className="group w-full h-12 text-base" disabled={isBusy}>
                                    {isBusy ? 'One moment...' : ACTIONS[mode]}
                                    {!isBusy && <ArrowRight size={18} aria-hidden className="ml-2 transition-transform duration-200 group-hover:translate-x-1" />}
                                </Button>
                            </MotionDiv>
                        </form>
                        {mode !== 'profile' && (
                            <MotionDiv variants={RISE} className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                                {mode !== 'signup' && <button onClick={() => change('signup')} className="text-primary hover:underline">Create an account</button>}
                                {mode !== 'login' && <button onClick={() => change('login')} className="text-primary hover:underline">Sign in with email</button>}
                                {config?.otpEnabled && mode !== 'phone' && <button onClick={() => change('phone')} className="text-primary hover:underline">Sign in by phone</button>}
                            </MotionDiv>
                        )}
                    </MotionDiv>
                </main>
            </div>
        </MotionConfig>
    );
};
