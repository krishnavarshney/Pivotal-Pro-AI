import { findCleaning } from './cleaning';
import { DataSummary, suggestPage, summarize } from './dataSummary';
import { DashboardPage, DataSource } from './types';

export interface Findings {
    summary: DataSummary;
    suggestions: number;
    page: Pick<DashboardPage, 'name' | 'widgets' | 'layouts'>;
}

/** Everything the summary of a source says. */
export const inspect = (source: DataSource): Findings => ({
    summary: summarize(source), suggestions: findCleaning(source.data, source.fields).length, page: suggestPage(source),
});
