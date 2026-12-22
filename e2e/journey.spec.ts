import { expect, Page, test } from '@playwright/test';

const PASSWORD = 'a long password';
const csv = (name: string, text: string) => ({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });
const ORDERS = csv('orders.csv', 'Region,Product,Sales\nEast,Lamp,10\nEast,Desk,30\nWest,Lamp,5\nWest,Rug,15\n');
const MANAGERS = csv('managers.csv', 'Region,Manager\nEast,Li\nWest,Bo\n');

const signUp = async (page: Page) => {
    const email = `journey-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
    await page.goto('/');
    await page.getByRole('button', { name: 'Create an account' }).click();
    await page.fill('#name', 'Asha');
    await page.fill('#email', email);
    await page.fill('#password', PASSWORD);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByText('Start with some data')).toBeVisible();
    return email;
};
const upload = async (page: Page, file: ReturnType<typeof csv>) => {
    await page.locator('input[type=file]').setInputFiles(file);
    await expect(page.getByText(`${file.name} is ready`)).toBeVisible();
};
const open = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first().click();
const addTable = async (page: Page, fields: string[]) => {
    const editor = page.getByRole('dialog');
    for (const field of fields) await editor.getByLabel(`Select ${field}`, { exact: true }).click();
    await editor.getByRole('button', { name: 'Bar', exact: true }).click();
    await page.getByRole('button', { name: 'Table', exact: true }).last().click();
    await editor.getByRole('button', { name: 'Save Widget' }).click();
};
const total = (page: Page, amount: string) => expect(page.locator('table tr').last()).toContainText(amount);

let problems: string[];
test.beforeEach(({ page }) => {
    problems = [];
    page.on('pageerror', error => problems.push(error.message));
});
test.afterEach(() => expect(problems).toEqual([]));

test('upload two files, join them, filter, and find everything again after a reload', async ({ page }) => {
    await signUp(page);
    await upload(page, ORDERS);
    await upload(page, MANAGERS);

    await open(page, 'Data Modeler');
    const region = page.getByText('Region', { exact: true });
    await region.nth(0).dragTo(region.nth(1));

    await open(page, 'New Page');
    await page.getByRole('button', { name: 'Use this' }).first().click();
    await page.getByText('Create a widget').click();
    await addTable(page, ['Manager', 'Sales']);
    await expect(page.locator('table')).toContainText('Li');
    await total(page, '60');

    await page.getByRole('button', { name: 'Page Filters' }).click();
    await page.getByRole('dialog').getByText('Product', { exact: true }).click();
    await page.getByRole('dialog').getByText('Lamp', { exact: true }).click();
    const saved = page.waitForResponse(r => r.url().includes('/api/pages/') && r.request().method() === 'PATCH' && r.request().postData()!.includes('Lamp'));
    await page.getByRole('button', { name: 'Apply Filters' }).click();
    await total(page, '15');
    await saved;

    await page.reload();
    await open(page, 'New Page 1');
    await total(page, '15');
});

test('one account never sees the data of another', async ({ page }) => {
    const email = await signUp(page);
    await upload(page, ORDERS);
    await page.goto('/');
    await page.getByText('Asha').first().click();
    await page.getByText(/log ?out|sign out/i).first().click();
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();

    await signUp(page);
    expect(await page.evaluate(() => fetch('/api/data-sources').then(r => r.json()))).toEqual([]);

    await page.context().clearCookies();
    await page.goto('/');
    await page.fill('#email', email);
    await page.fill('#password', PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).last().click();
    await open(page, 'Data Sources');
    await expect(page.getByText('orders.csv').first()).toBeVisible();
});
