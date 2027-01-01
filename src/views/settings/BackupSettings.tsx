import { FC } from 'react';
import { Download, Upload } from 'lucide-react';
import { Section } from '../../components/common/Section';
import { Button } from '../../components/ui/Button';
import { useDashboard } from '../../contexts/DashboardProvider';
import { pickFile } from '../../utils/download';

export const BackupSettings: FC = () => {
    const { exportBackup, openWorkFile, isDataSourcesLoading, isWorkspacesLoading } = useDashboard();
    const isLoading = isDataSourcesLoading || isWorkspacesLoading;
    return (
        <div className="space-y-6">
            <Section title="Download a backup" description="One file with your pages, views, data, cleaning steps, stories and templates. Keys for connected addresses and for AI are not in it. Anyone who has the file can read your data, so keep it somewhere safe.">
                <Button onClick={() => void exportBackup()} disabled={isLoading}><Download size={16} /> {isLoading ? 'Loading your data...' : 'Download backup'}</Button>
            </Section>
            <Section title="Put a backup back" description="Everything in the file is added beside what you have. Nothing is replaced or deleted. Files with one page or with views open here too.">
                <Button variant="outline" onClick={() => pickFile(file => void openWorkFile(file))} disabled={isLoading}><Upload size={16} /> Choose a file</Button>
            </Section>
        </div>
    );
};
