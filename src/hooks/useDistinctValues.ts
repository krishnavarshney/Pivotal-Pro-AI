import { useMemo } from 'react';
import _ from 'lodash';
import { useDashboard } from '../contexts/DashboardProvider';

/** Every value a field has, sorted. For filter lists. */
export const useDistinctValues = (fieldName: string | undefined): any[] => {
    const { getRowsFor } = useDashboard();
    const rows = fieldName ? getRowsFor(fieldName) : undefined;
    return useMemo(() => {
        if (!rows || !fieldName) return [];
        const values = new Set(rows.map(row => row[fieldName]));
        values.delete(null);
        values.delete(undefined);
        return _.sortBy([...values]);
    }, [rows, fieldName]);
};
