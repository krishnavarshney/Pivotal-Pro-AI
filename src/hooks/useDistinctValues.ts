import { useMemo } from 'react';
import * as _ from 'lodash-es';
import { useDashboard } from '../contexts/DashboardProvider';

export const distinctValues = (rows: any[], fieldName: string): any[] => {
    const values = new Set(rows.map(row => row[fieldName]));
    values.delete(null);
    values.delete(undefined);
    return _.sortBy([...values]);
};

/** Every value a field has, sorted. For filter lists. */
export const useDistinctValues = (fieldName: string | undefined): any[] => {
    const { getRowsFor } = useDashboard();
    const rows = fieldName ? getRowsFor(fieldName) : undefined;
    return useMemo(() => {
        return rows && fieldName ? distinctValues(rows, fieldName) : [];
    }, [rows, fieldName]);
};
