import { ValueFormat, AggregationType } from '../types';

export const formatValue = (value: any, format?: ValueFormat & { maximumFractionDigits?: number }, aggregation?: AggregationType): string => {
    if (value === null || value === undefined || (typeof value === 'number' && isNaN(value))) return '-';
    
    if (value instanceof Date) {
        return value.toLocaleDateString();
    }
    
    if (typeof value === 'object') {
        return JSON.stringify(value);
    }
    
    // Handle Percentage of Total formatting
    if (aggregation === AggregationType.PERCENT_OF_TOTAL) {
        if (typeof value === 'number') {
            return `${(value * 100).toFixed(2)}%`;
        }
        return '–';
    }

    if (typeof value !== 'number') return String(value);

    const { prefix = '', suffix = '', decimalPlaces } = format || {};
    const maxDecimals = format?.maximumFractionDigits ?? 2;

    const numberPart = decimalPlaces !== undefined && decimalPlaces !== null
        ? value.toLocaleString(undefined, {
              minimumFractionDigits: decimalPlaces,
              maximumFractionDigits: decimalPlaces,
          })
        : value.toLocaleString(undefined, {
              minimumFractionDigits: 0,
              maximumFractionDigits: maxDecimals,
          });

    return `${prefix}${numberPart}${suffix}`;
};

const UNITS = ['K', 'M', 'B', 'T'];

/** A large number for a small card. A chosen number of decimals is kept as it is. */
export const formatCompact = (value: any, format?: ValueFormat, aggregation?: AggregationType): string => {
    const chosen = format?.decimalPlaces !== undefined && format.decimalPlaces !== null;
    if (chosen || aggregation === AggregationType.PERCENT_OF_TOTAL || typeof value !== 'number' || !(Math.abs(value) >= 10_000) || !isFinite(value)) {
        return formatValue(value, format, aggregation);
    }
    let unit = 0;
    let scaled = value / 1000;
    // 999,999 rounds to 1,000K, which reads better as 1M
    while (Math.abs(scaled) >= 999.95 && unit < UNITS.length - 1) {
        scaled /= 1000;
        unit++;
    }
    return formatValue(scaled, { ...format, suffix: UNITS[unit] + (format?.suffix ?? ''), maximumFractionDigits: 1 });
};
