import { describe, expect, it } from 'vitest';
import { dateReader, detectEncoding, parseNumber, readCsvText, toTable } from './importData';
import { FieldType } from './types';

describe('import', () => {
    it('reads a file that is not UTF-8 as Western European, and says so', async () => {
        const encodingOf = async (...parts: BlobPart[]) => {
            const { encoding, warning } = await detectEncoding(new Blob(parts));
            return [encoding, warning !== undefined];
        };
        const old = new Uint8Array([0x43, 0x61, 0x66, 0xe9, 0x2c, 0x80, 0x35]); // Café,€5
        expect(await encodingOf(old)).toEqual(['windows-1252', true]);
        expect(await encodingOf('x'.repeat(5 * 1024 * 1024), old)).toEqual(['windows-1252', true]);
        expect(await encodingOf(new Uint8Array([0x43, 0xe9]))).toEqual(['windows-1252', true]); // the last byte

        expect(await encodingOf('Name,City\n')).toEqual([undefined, false]);
        expect(await encodingOf('Café,€5,日本,😀')).toEqual([undefined, false]);
        // A letter that lies across two pieces is not a broken one
        expect(await encodingOf('x'.repeat(4 * 1024 * 1024 - 1), 'é')).toEqual([undefined, false]);
        expect(await encodingOf(new Uint8Array([0xff, 0xfe, 0x43, 0x00, 0xe9, 0x00]))).toEqual([undefined, false]);
        // One damaged letter must not break the good ones
        expect(await encodingOf('é, ü, €', new Uint8Array([0xe9]))).toEqual([undefined, true]);
    });

    it('reads numbers with currency and separators, and leaves ids alone', () => {
        expect(parseNumber('$1,234.50')).toBe(1234.5);
        expect(parseNumber('-3e2')).toBe(-300);
        expect(parseNumber('00420')).toBeNull();
        expect(parseNumber('12345678901234567')).toBeNull();
        expect(parseNumber('1,2')).toBeNull();
    });

    it('decides per column', async () => {
        const { rows, fields } = await readCsvText('Day,Price,Mixed\n2024-01-02,"1,000",5\n2024-01-03,,N/A\n');
        expect(fields.measures.map(f => f.name)).toEqual(['Price']);
        expect(fields.dimensions.map(f => [f.name, f.type])).toEqual([['Day', FieldType.DATETIME], ['Mixed', FieldType.DIMENSION]]);
        expect(rows).toEqual([{ Day: '2024-01-02', Price: 1000, Mixed: '5' }, { Day: '2024-01-03', Price: null, Mixed: 'N/A' }]);
    });

    it('works out the order of day and month from the whole column', () => {
        expect(dateReader(['11/8/2016', '6/12/2016', '1/31/2017'])!('11/8/2016')).toBe('2016-11-08');
        expect(dateReader(['11/8/2016', '31/1/2017'])!('11/8/2016')).toBe('2016-08-11');
        expect(dateReader(['11/8/2016', '1/2/2017'])).toBeNull();
        expect(dateReader(['31/1/2017', '1/31/2017'])).toBeNull();
        expect(dateReader(['2024-01-02', 'soon'])).toBeNull();
    });

    it('gives every row the same columns', () => {
        expect(toTable([{ a: 1 }, { b: 'x' }]).rows).toEqual([{ a: 1, b: null }, { a: null, b: 'x' }]);
    });
});

it('keeps ids, postcodes and years out of the numbers', async () => {
    const { fields } = await readCsvText('Row ID,customerId,Postal Code,Year,Paid,Bid,Sales per year,Order ID total\n1,7,42420,2016,3,4,5,6\n');
    expect(fields.dimensions.map(f => f.name)).toEqual(['Row ID', 'customerId', 'Postal Code', 'Year']);
    expect(fields.measures.map(f => f.name)).toEqual(['Paid', 'Bid', 'Sales per year', 'Order ID total']);
});

it('refuses NUL characters, which the database cannot store', async () => {
    // UTF-16 saved without a byte order mark reads like this
    await expect(readCsvText('N\0a\0m\0e\0\n\0A\0n\0n\0')).rejects.toThrow('CSV UTF-8');
    await expect(readCsvText('Name,V\nA\0nn,1\n')).rejects.toThrow('CSV UTF-8');
    expect(() => toTable([{ 'Na\0me': 1 }])).toThrow('CSV UTF-8');
});
