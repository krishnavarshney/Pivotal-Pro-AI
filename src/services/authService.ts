import { User } from '../utils/types';
import { api } from './http';

const initialsOf = (name: string) => name.trim().split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase() || '?';

export const getMe = async (): Promise<User> => {
    const user = await api<User>('/auth/profile');
    return { ...user, initials: initialsOf(user.name || user.email) };
};

export const login = async (email: string, password: string): Promise<User> => {
    await api('/auth/login', { method: 'POST', body: { email, password } });
    return getMe();
};

export const signup = async (name: string, email: string, password: string): Promise<User> => {
    await api('/auth/register', { method: 'POST', body: { name, email, password } });
    return getMe();
};

export const logout = () => api('/auth/logout', { method: 'POST' });

export const updateName = (name: string) => api('/auth/profile', { method: 'PATCH', body: { name } });

export const changePassword = (currentPassword: string, newPassword: string) => api('/auth/password', { method: 'POST', body: { currentPassword, newPassword } });

export const signOutOthers = () => api('/auth/sign-out-others', { method: 'POST' });

export const forgotPassword = (email: string) => api('/auth/forgot-password', { method: 'POST', body: { email } });

export const resetPassword = async (token: string, password: string): Promise<User> => {
    await api('/auth/reset-password', { method: 'POST', body: { token, password } });
    return getMe();
};

export const deleteAccount = () => api('/auth/account', { method: 'DELETE' });

// --- Sign-in by phone, only when the server has an SMS provider ---

export const getPublicConfig = () => api<{ otpEnabled: boolean; mailEnabled: boolean }>('/config');

export const sendOtp = (phoneNumber: string) => api('/auth/send-otp', { method: 'POST', body: { phoneNumber } });

export const verifyOtp = (phoneNumber: string, code: string) => api<{ isNewUser: boolean }>('/auth/verify-otp', { method: 'POST', body: { phoneNumber, code } });

export const completeProfile = (name: string, email: string, password: string) => api('/auth/complete-profile', { method: 'POST', body: { name, email, password } });
