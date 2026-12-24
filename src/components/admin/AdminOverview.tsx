import { FC } from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useLoad } from '../../hooks/useLoad';
import * as adminService from '../../services/adminService';
import { notificationService } from '../../services/notificationService';
import { Section } from '../common/Section';
import { ToggleSwitch } from '../ui/ToggleSwitch';

const Usage: FC<{ title: string; dataKey: 'newUsers' | 'tokens'; days: adminService.UsageDay[] }> = ({ title, dataKey, days }) => (
    <Section title={title} description="Last 30 days">
        <div className="h-48">
            <ResponsiveContainer>
                <BarChart data={days} margin={{ left: -10 }}>
                    <XAxis dataKey="date" tickFormatter={(date: string) => date.slice(5)} tick={{ fontSize: 11 }} minTickGap={20} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip contentStyle={{ background: 'var(--popover)', borderColor: 'var(--border)' }} cursor={{ fill: 'var(--secondary)' }} />
                    <Bar dataKey={dataKey} name={title} fill="var(--primary)" isAnimationActive={false} />
                </BarChart>
            </ResponsiveContainer>
        </div>
    </Section>
);

export const AdminOverview: FC = () => {
    const { data, error, reload } = useLoad(() => Promise.all([adminService.getOverview(), adminService.getUsage(), adminService.getSettings()]));
    if (!data) return <p className="text-muted-foreground">{error || 'Loading...'}</p>;
    const [overview, usage, settings] = data;

    const stats: [string, string][] = [
        ['Users', overview.totalUsers.toLocaleString()],
        ['AI requests today', overview.requestsToday.toLocaleString()],
        ['AI tokens today', overview.tokensToday.toLocaleString()],
        ['Stored data', `${(overview.storedBytes / 1048576).toFixed(1)} MB`],
    ];

    return (
        <div className="space-y-6">
            <dl className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {stats.map(([label, value]) => (
                    <div key={label} className="bg-card border border-border rounded-xl p-4">
                        <dt className="text-sm text-muted-foreground">{label}</dt>
                        <dd className="text-2xl font-semibold tabular-nums mt-1">{value}</dd>
                    </div>
                ))}
            </dl>
            <Section title="Sign-ups" description="Turn this off to stop new people from creating an account.">
                <ToggleSwitch
                    label="Allow new accounts"
                    enabled={settings.allowSignups !== false}
                    onChange={value => adminService.setAllowSignups(value).then(reload, (e: Error) => notificationService.error(e.message))}
                />
            </Section>
            <div className="grid lg:grid-cols-2 gap-6">
                <Usage title="New users" dataKey="newUsers" days={usage} />
                <Usage title="AI tokens" dataKey="tokens" days={usage} />
            </div>
        </div>
    );
};
