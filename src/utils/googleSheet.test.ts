import { expect, it } from 'vitest';
import { toSheetAddress } from './googleSheet';

const ID = '1AbC-d_9';
const SHEET = `https://docs.google.com/spreadsheets/d/${ID}`;
it.each([
    [`${SHEET}/edit#gid=12`, `${SHEET}/export?format=csv&gid=12`],
    [`${SHEET}/edit?gid=0#gid=0`, `${SHEET}/export?format=csv&gid=0`],
    [` ${SHEET}/edit?usp=sharing `, `${SHEET}/export?format=csv`],
    [SHEET, `${SHEET}/export?format=csv`],
    [`https://docs.google.com/spreadsheets/u/1/d/${ID}/view?gid=5`, `${SHEET}/export?format=csv&gid=5`],
    [`${SHEET}/export?format=csv&gid=12`, `${SHEET}/export?format=csv&gid=12`],
    [`https://docs.google.com/spreadsheets/d/e/2PACX-1v/pubhtml?gid=3&single=true`, 'https://docs.google.com/spreadsheets/d/e/2PACX-1v/pub?output=csv&gid=3&single=true'],
    ['https://docs.google.com/document/d/abc/edit', null],
    ['https://docs.google.com.evil.example/spreadsheets/d/abc', null],
    ['https://example.com/orders.csv', null],
    ['not a link', null],
])('turns %s into %s', (link, address) => expect(toSheetAddress(link)).toBe(address));
