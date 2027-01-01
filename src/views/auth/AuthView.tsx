import { FC, FormEvent, useState, useEffect, useRef } from 'react';
import { MotionConfig, motion } from 'motion/react';
import { ArrowRight, BarChart3, Moon, Sun } from 'lucide-react';
import { PasswordField } from '../../components/arc/PasswordField';
import { Button } from '../../components/ui/Button';
import { Label } from '../../components/ui/Label';
import { inputClasses } from '../../components/ui/utils';
import { resetToken, useAuth } from '../../contexts/AuthProvider';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useLoad } from '../../hooks/useLoad';
import * as authService from '../../services/authService';
import { findTrial } from '../../services/trial';
import { AuthStage } from './AuthStage';

const MotionDiv = motion.div as any;

const RISE = { hidden: { opacity: 0, y: 14 }, shown: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] } } };

type Mode = 'login' | 'signup' | 'phone' | 'code' | 'profile' | 'forgot' | 'sent' | 'reset';

const TITLES: Record<Mode, string> = {
    login: 'Sign in', signup: 'Create your account', phone: 'Sign in by phone', code: 'Enter the code', profile: 'Finish your account',
    forgot: 'Forgot your password?', sent: 'Check your email', reset: 'Choose a new password',
};
const ACTIONS: Record<Mode, string> = { login: 'Sign in', signup: 'Create account', phone: 'Send me a code', code: 'Sign in', profile: 'Save', forgot: 'Send me a link', sent: '', reset: 'Save and sign in' };

const EMPTY = { name: '', email: '', password: '', phone: '', code: '' };

export const AuthView: FC = () => {
    const { login, signup, revalidate, resetPassword, startTrial, firstForm, moveProblem } = useAuth();
    const { themeConfig, toggleThemeMode } = useDashboard();
    const { data: config } = useLoad(authService.getPublicConfig);
    const { data: trial } = useLoad(findTrial);
    const [mode, setMode] = useState<Mode>(resetToken() === null ? firstForm : 'reset');
    const [form, setForm] = useState(EMPTY);
    const [error, setError] = useState('');
    const [isBusy, setIsBusy] = useState(false);

    const change = (next: Mode) => {
        setMode(next);
        setError('');
    };

    const attempt = async (action: () => Promise<unknown>) => {
        setIsBusy(true);
        setError('');
        try {
            await action();
        } catch (problem) {
            setError((problem as Error).message);
        } finally {
            setIsBusy(false);
        }
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        const phone = form.phone.replace(/[\s()-]/g, '');
        void attempt(async () => {
            if (mode === 'login') await login(form.email, form.password);
            else if (mode === 'signup') await signup(form.name, form.email, form.password);
            else if (mode === 'phone') {
                await authService.sendOtp(phone);
                change('code');
            } else if (mode === 'code') {
                const { isNewUser } = await authService.verifyOtp(phone, form.code);
                if (isNewUser) change('profile');
                else await revalidate();
            } else if (mode === 'forgot') {
                await authService.forgotPassword(form.email);
                change('sent');
            } else if (mode === 'reset') await resetPassword(resetToken() ?? '', form.password);
            else {
                await authService.completeProfile(form.name, form.email, form.password);
                await revalidate(true);
            }
        });
    };

    const field = (name: keyof typeof EMPTY, label: string, props: React.InputHTMLAttributes<HTMLInputElement>) => (
        <MotionDiv variants={RISE}>
            <Label htmlFor={name}>{label}</Label>
            <input id={name} name={name} required value={form[name]} onChange={e => setForm({ ...form, [name]: e.target.value })} className={`${inputClasses} mt-1.5 h-12`} {...props} />
        </MotionDiv>
    );
    const password = (props: { label?: string; autoComplete: string; minLength?: number; maxLength?: number }) => (
        <MotionDiv variants={RISE}>
            <PasswordField id="password" name="password" required value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} {...props} />
        </MotionDiv>
    );
    const isNew = mode === 'signup' || mode === 'profile';
    const cannotMail = mode === 'forgot' && config && !config.mailEnabled;
    const title = useRef<HTMLHeadingElement>(null);
    const isFirst = useRef(firstForm === 'login' && resetToken() === null);
    // The link that changed the form is gone. Without this a screen reader says nothing and starts again at the top.
    useEffect(() => {
        if (!isFirst.current && document.activeElement === document.body) title.current?.focus({ preventScroll: true });
        isFirst.current = false;
    }, [mode, Boolean(moveProblem)]);

    const errorText = error && <p key={error} role="alert" className="auth-error text-sm text-destructive">{error}</p>;
    const link = (text: string, onClick: () => void) => <button onClick={onClick} className="text-primary hover:underline">{text}</button>;

    const note = {
        login: trial && 'Your trial is still in this browser. It moves along when you create an account, not when you sign in to one you have.',
        signup: trial && 'What you made in the trial moves into your account.',
        forgot: cannotMail ? 'This site does not send email. Ask the person who runs it for a link to choose a new password.' : 'We send a link to the address of your account.',
        sent: `If ${form.email} has an account, a link is on its way. It works once, for one hour. Look in the spam folder too.`,
        reset: 'You are then signed in here, and signed out everywhere else.',
        phone: '', code: '', profile: '',
    }[mode];

    const problem = moveProblem && (
        <div className="my-auto w-full max-w-sm space-y-5">
            <h1 ref={title} tabIndex={-1} className="auth-title outline-none">Your account is ready</h1>
            <p role="alert" className="text-sm">But your trial could not be moved into it. {moveProblem.message}</p>
            <p className="text-sm text-muted-foreground">Nothing is lost. The trial is still in this browser.</p>
            {errorText}
            <Button className="w-full h-12 text-base" disabled={isBusy} onClick={() => void attempt(moveProblem.retry)}>{isBusy ? 'Moving your work...' : 'Try again'}</Button>
            <Button variant="outline" className="w-full h-12" disabled={isBusy} onClick={() => void attempt(moveProblem.skip)}>Open my account without it</Button>
        </div>
    );

    return (
        <MotionConfig reducedMotion="user">
            <div className="grid min-h-[100dvh] grid-rows-[21rem_1fr] bg-background text-foreground sm:grid-rows-[24rem_1fr] lg:h-[100dvh] lg:grid-cols-[minmax(0,1.7fr)_minmax(26rem,1fr)] lg:grid-rows-1">
                <AuthStage />
                <span className="absolute left-5 top-5 flex items-center gap-2 font-semibold text-[#eef2ff] sm:left-10 lg:left-14 lg:top-10"><BarChart3 size={20} aria-hidden className="text-[#ff8a3d]" /> Pivotal Pro</span>
                <main className="relative flex justify-center px-6 py-7 sm:items-center sm:px-10 sm:py-10 lg:overflow-y-auto">
                    <Button variant="ghost" size="icon" className="absolute right-4 top-4" onClick={toggleThemeMode} aria-label="Switch between light and dark">{themeConfig.mode === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</Button>
                    {problem || <MotionDiv key={mode} className="my-auto w-full max-w-sm" initial="hidden" animate="shown" transition={{ staggerChildren: 0.07 }}>
                        <MotionDiv variants={RISE}><h1 ref={title} tabIndex={-1} aria-describedby={note ? 'auth-note' : undefined} className="auth-title outline-none">{TITLES[mode]}</h1></MotionDiv>
                        {note && <MotionDiv variants={RISE}><p id="auth-note" className="mt-3 text-sm text-muted-foreground">{note}</p></MotionDiv>}
                        {mode !== 'sent' && !cannotMail && <form onSubmit={submit} className="mt-6 space-y-5 sm:mt-8">
                            {isNew && field('name', 'Name', { autoComplete: 'name', maxLength: 100 })}
                            {(isNew || mode === 'login' || mode === 'forgot') && field('email', 'Email', { type: 'email', autoComplete: 'email' })}
                            {mode === 'login' && password({ autoComplete: 'current-password' })}
                            {isNew && password({ autoComplete: 'new-password', minLength: 8, maxLength: 72 })}
                            {mode === 'reset' && password({ label: 'New password', autoComplete: 'new-password', minLength: 8, maxLength: 72 })}
                            {mode === 'phone' && field('phone', 'Phone number with country code', { type: 'tel', autoComplete: 'tel', placeholder: '+91 98765 43210' })}
                            {mode === 'code' && field('code', `Code sent to ${form.phone}`, { inputMode: 'numeric', autoComplete: 'one-time-code' })}
                            {errorText}
                            <MotionDiv variants={RISE}>
                                <Button type="submit" className="group w-full h-12 text-base" disabled={isBusy}>
                                    {isBusy ? 'One moment...' : ACTIONS[mode]}
                                    {!isBusy && <ArrowRight size={18} aria-hidden className="ml-2 transition-transform duration-200 group-hover:translate-x-1" />}
                                </Button>
                            </MotionDiv>
                        </form>}
                        {(mode === 'login' || mode === 'signup') && (
                            <MotionDiv variants={RISE} className="mt-3">
                                <Button variant="outline" className="w-full h-12" disabled={isBusy} onClick={() => void attempt(startTrial)}>{trial ? 'Continue the trial' : 'Try it without an account'}</Button>
                            </MotionDiv>
                        )}
                        {mode === 'reset' && <MotionDiv variants={RISE} className="mt-6 text-sm"><a href="/" className="text-primary hover:underline">Keep my password</a></MotionDiv>}
                        {mode !== 'profile' && mode !== 'reset' && (
                            <MotionDiv variants={RISE} className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                                {mode !== 'signup' && link('Create an account', () => change('signup'))}
                                {mode !== 'login' && link('Sign in with email', () => change('login'))}
                                {mode === 'login' && link('Forgot your password?', () => change('forgot'))}
                                {config?.otpEnabled && mode !== 'phone' && link('Sign in by phone', () => change('phone'))}
                            </MotionDiv>
                        )}
                    </MotionDiv>}
                </main>
            </div>
        </MotionConfig>
    );
};
