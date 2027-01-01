import { TextShimmer } from '../arc/TextShimmer';
import { EmptyState } from '../arc/EmptyState';
import { FC } from 'react';
import * as _ from 'lodash-es';
import { useLoad } from '../../hooks/useLoad';
import * as adminService from '../../services/adminService';
import { Section } from '../common/Section';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/Table';

export const AdminAuditLogs: FC = () => {
    const { data, error } = useLoad(adminService.getAuditLogs);
    return (
        <Section title="Log" description="The last 100 changes made by admins.">
            {!data ? (error ? <p className="text-sm text-muted-foreground">{error}</p> : <TextShimmer>Loading...</TextShimmer>) : data.length === 0 ? <EmptyState isSmall title="Nothing yet">What admins change is listed here.</EmptyState> : (
                <Table>
                    <TableHeader><TableRow><TableHead>When</TableHead><TableHead>Who</TableHead><TableHead>What</TableHead><TableHead>Details</TableHead></TableRow></TableHeader>
                    <TableBody>
                        {data.map(entry => (
                            <TableRow key={entry.id}>
                                <TableCell className="whitespace-nowrap">{new Date(entry.createdAt).toLocaleString()}</TableCell>
                                <TableCell>{entry.admin?.name}</TableCell>
                                <TableCell>{_.upperFirst(_.lowerCase(entry.action))}<span className="block text-xs text-muted-foreground">{entry.resource}</span></TableCell>
                                <TableCell className="font-mono text-xs break-all">{entry.afterJson}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
        </Section>
    );
};
