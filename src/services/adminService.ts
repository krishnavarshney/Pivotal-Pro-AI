import { AIProviderType, User } from '../utils/types';
import { api } from './http';

export interface Overview { totalUsers: number; activeProviders: number; requestsToday: number; tokensToday: number; storedBytes: number }
export interface UsageDay { date: string; newUsers: number; newWorkspaces: number; newWidgets: number; tokens: number }
export interface SharedProvider { id: number; name: string; type: AIProviderType; enabled: boolean; priority: number; apiKeyMasked: string; keyUnreadable: boolean; config: { models?: string[] } | null }
export interface AuditEntry { id: string; action: string; resource: string; afterJson: string; createdAt: string; admin: { name: string; email: string } | null }
export type AdminUser = User & { suspended: boolean };

const post = <T>(path: string, body?: object) => api<T>(`/admin${path}`, { method: 'POST', body });

export const getOverview = () => api<Overview>('/admin/overview');
export const getUsage = () => api<UsageDay[]>('/admin/usage?period=month');
export const getProviders = () => api<SharedProvider[]>('/admin/providers');
export const createProvider = (provider: { name: string; type: string; apiKey: string; models: string[] }) => post('/providers', provider);
export const toggleProvider = (id: number, enabled: boolean) => post(`/providers/${id}/toggle`, { enabled });
export const deleteProvider = (id: number) => post(`/providers/${id}/delete`);
export const getUsers = (search: string, skip: number, take: number) => api<{ users: AdminUser[]; total: number }>(`/admin/users?${new URLSearchParams({ search, skip: String(skip), take: String(take) })}`);
export const setSuspended = (id: string, suspended: boolean) => post(`/users/${id}/suspend`, { suspended });
export const createResetLink = (id: string) => post<{ token: string }>(`/users/${id}/reset-link`);
export const getAuditLogs = () => api<AuditEntry[]>('/admin/audit?take=100');
export const getSettings = () => api<{ allowSignups?: boolean }>('/admin/settings');
export const setAllowSignups = (value: boolean) => post('/settings', { key: 'allowSignups', value });
