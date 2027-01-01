import { TextShimmer } from '../arc/TextShimmer';
import { FC } from 'react';
import { useLoad } from '../../hooks/useLoad';
import * as adminService from '../../services/adminService';
import { notificationService } from '../../services/notificationService';
import { Section } from '../common/Section';
import { MiniBars } from '../ui/MiniBars';
import { ToggleSwitch } from '../ui/ToggleSwitch';

const Usage: FC<{ title: string; dataKey: 'newUsers' | 'tokens'; days: adminService.UsageDay[] }> = ({ title, dataKey, days }) => (
    <Section title={title} description="Last 30 days">
        <MiniBars className="h-48" label={title} bars={days.map(day => ({ name: day.date.slice(5), value: day[dataKey] }))} />
    </Section>
);

export const AdminOverview: FC = () => {
    const { data, error, reload } = useLoad(() => Promise.all([adminService.getOverview(), adminService.getUsage(), adminService.getSettings()]));
    if (!data) return error ? <p className="text-muted-foreground">{error}</p> : <TextShimmer>Loading...</TextShimmer>;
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
