import { readFileSync } from 'node:fs';
import * as XLSX from '@e965/xlsx';
import { expect, Locator, Page, test } from '@playwright/test';
import JSZip from 'jszip';

test.setTimeout(45_000);
test.use({ actionTimeout: 10_000 });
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
const choose = (page: Page, name: string) => page.getByRole('menuitem', { name, exact: true }).click();
const openSettings = async (page: Page) => {
    await page.getByRole('button', { name: /^Open user menu/ }).click();
    await page.getByText('Settings', { exact: true }).click();
};
const addTable = async (page: Page, fields: string[]) => {
    const editor = page.getByRole('dialog');
    for (const field of fields) await editor.getByLabel(`Select ${field}`, { exact: true }).click();
    await editor.getByRole('button', { name: 'Table', exact: true }).click();
    await editor.getByRole('button', { name: 'Save widget' }).click();
};
const pick = async (field: Locator, option: string) => {
    await field.click();
    await field.page().getByRole('option', { name: option, exact: true }).click();
};
/** As the server answers the person who is signed in. */
const sourcesOf = (page: Page, workspaceId: string): Promise<string[]> =>
    page.evaluate(id => fetch(`/api/data-sources?workspaceId=${id}`).then(r => r.json()).then(list => list.map((s: { name: string }) => s.name).sort()), workspaceId);
const workspaceOf = (page: Page): Promise<string> => page.evaluate(() => fetch('/api/workspaces').then(r => r.json()).then(list => list[0].id));
const total = (page: Page, amount: string) => expect(page.locator('table tr').last()).toContainText(amount);

let problems: string[];
test.beforeEach(({ page }) => {
    problems = [];
    page.on('pageerror', error => problems.push(error.message));
});
test.afterEach(() => expect(problems).toEqual([]));

test('upload two files, join them, filter, and find everything again after a reload', async ({ page }) => {
    await signUp(page);
    const tabs = page.getByRole('navigation', { name: 'Data' });
    await open(page, 'Data');
    for (const name of ['Clean', 'Join', 'Browse']) await expect(tabs.getByRole('button', { name })).toBeDisabled();
    await upload(page, ORDERS);
    await upload(page, MANAGERS);

    // Clean and Browse stay on the source that was picked
    const picked = page.getByRole('button', { name: /^Source to clean/ });
    await open(page, 'Data');
    for (const name of ['managers.csv', 'orders.csv']) {
        await open(page, 'Sources');
        await open(page, `Clean ${name}`);
        await expect(picked).toHaveText(name);
        await open(page, 'Browse');
        await expect(page.getByRole('columnheader', { name: name === 'orders.csv' ? 'Sales' : 'Manager' })).toBeVisible();
        await open(page, 'Clean');
        await expect(picked).toHaveText(name);
    }

    await open(page, 'Join');
    // Not the hidden options of the form beside the canvas
    const region = page.getByText('Region', { exact: true }).filter({ visible: true });
    await region.nth(0).dragTo(region.nth(1));

    await open(page, 'New page');
    await page.getByRole('button', { name: 'Use this' }).first().click();
    await page.getByText('New widget').click();
    await addTable(page, ['Manager', 'Sales']);
    await expect(page.locator('table')).toContainText('Li');
    await total(page, '60');

    await page.getByRole('button', { name: 'Page filters' }).click();
    await page.getByRole('dialog').getByText('Product', { exact: true }).click();
    await page.getByRole('dialog').getByText('Lamp', { exact: true }).click();
    const saved = page.waitForResponse(r => r.url().includes('/api/pages/') && r.request().method() === 'PATCH' && r.request().postData()!.includes('Lamp'));
    await page.getByRole('button', { name: 'Apply filters' }).click();
    await total(page, '15');
    await saved;

    await page.reload();
    await open(page, 'New page 1');
    await total(page, '15');
});

test('upload a file, read its summary, and create the page it suggests', async ({ page }) => {
    // A bar that is still growing is not under the pointer yet
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await signUp(page);
    await upload(page, csv('visits.csv', 'Day,Region,Product,Sales\n2024-01-05,East,Lamp,10\n2024-03-05,East,Desk,30\n2024-06-30,West,Lamp,5\n2024-06-30,West,Lamp,5\n'));
    await expect(page.getByText('4 rows · 4 columns')).toBeVisible();
    await expect(page.getByText('1 row is an exact copy of an earlier row.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Suggested page' })).toBeVisible();

    await page.getByRole('button', { name: 'Create this page' }).click();
    const grid = page.locator('#dashboard-grid');
    await expect(grid.getByRole('heading')).toHaveText(['Sales', 'Sales by Day', 'Sales by Product', 'Sales by Region']);
    await expect(grid.getByTitle('50', { exact: true })).toBeVisible();
    await expect(grid.getByRole('figure', { name: /Sales by Region/ })).toHaveAccessibleName(/Highest: East, 40. Lowest: West, 10/);

    // Click a bar: the page follows, and the clicked chart keeps its other bars, one click away
    const regions = grid.getByRole('figure', { name: /Sales by Region/ });
    const bars = await regions.locator('canvas').boundingBox();
    const clickBar = (y: number) => page.mouse.click(bars!.x + bars!.width * 0.12, bars!.y + bars!.height * y);
    const [east, west] = [0.27, 0.68];
    await clickBar(east);
    await expect(grid.getByTitle('40', { exact: true })).toBeVisible();
    await expect(regions).toHaveAccessibleName(/Highest: East, 40. Lowest: West, 10/);
    await clickBar(west);
    await expect(grid.getByTitle('10', { exact: true })).toBeVisible();
    await clickBar(west);
    await expect(grid.getByTitle('50', { exact: true })).toBeVisible();

    // An empty page is filled, not left behind
    await open(page, 'New page');
    await page.getByRole('button', { name: 'Use this' }).first().click();
    await page.getByText('Suggest charts from the data').click();
    await page.getByRole('button', { name: 'Fill the open page' }).click();
    await expect(grid.getByRole('heading')).toHaveCount(4);
    await expect(page.getByRole('button', { name: 'New page 2', exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'New page 3', exact: true })).toHaveCount(0);
});

test('one account never sees the data of another', async ({ page }) => {
    const email = await signUp(page);
    await upload(page, ORDERS);
    const workspaceId = await workspaceOf(page);
    expect(await sourcesOf(page, workspaceId)).toEqual(['orders.csv']);
    await page.goto('/');
    await page.getByText('Asha').first().click();
    await page.getByText(/log ?out|sign out/i).first().click();
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();

    await signUp(page);
    expect(await sourcesOf(page, workspaceId)).toEqual([]);

    await page.context().clearCookies();
    await page.goto('/');
    await page.fill('#email', email);
    await page.fill('#password', PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).last().click();
    await open(page, 'Data');
    await expect(page.getByText('orders.csv').first()).toBeVisible();
});

test('count how many different products each region sold', async ({ page }) => {
    await signUp(page);
    await upload(page, csv('repeat.csv', 'Region,Product,Sales\nEast,Lamp,10\nEast,Lamp,30\nEast,Desk,5\nWest,Lamp,15\n'));
    await open(page, 'New page');
    await page.getByRole('button', { name: 'Use this' }).first().click();
    await page.getByText('New widget').click();
    const editor = page.getByRole('dialog', { name: 'New widget' });
    await editor.getByLabel('Select Region', { exact: true }).click();
    await editor.getByLabel('Select Product', { exact: true }).click();
    await editor.getByText('Product', { exact: true }).last().click();
    await page.getByText('Count unique values').click();
    await expect(editor.getByText('Unique Product', { exact: true })).toBeVisible();
    await expect(editor.getByRole('figure')).toHaveAccessibleName(/Highest: East, 2\. Lowest: West, 1/);
    await editor.getByText('Unique Product', { exact: true }).click();
    await expect(page.getByText('Number of rows', { exact: true })).toBeVisible();
    await expect(page.getByText('Average', { exact: true })).toHaveCount(0);
});

test('Escape closes one layer at a time and never drops unsaved work', async ({ page }) => {
    await signUp(page);
    await upload(page, csv('days.csv', 'Day,Region,Sales\n2023-01-05,East,1\n2023-04-02,West,4\n2023-12-31,East,8\n'));
    await open(page, 'New page');
    await page.getByRole('button', { name: 'Use this' }).first().click();
    await page.getByText('New widget').click();
    const editor = page.getByRole('dialog', { name: 'New widget' });
    const question = page.getByRole('alertdialog', { name: 'Discard this widget?' });
    await editor.getByLabel('Select Day', { exact: true }).click();
    await editor.getByLabel('Select Sales', { exact: true }).click();
    await expect(editor.getByRole('figure')).toHaveAccessibleName(/12 points/);
    // Long enough for the card of the field that was clicked, which must not come now
    await page.waitForTimeout(600);
    await expect(page.getByText('No empty cells')).toHaveCount(0);
    await pick(editor.getByLabel('Group Day by'), 'Quarter');
    await expect(editor.getByRole('figure')).toHaveAccessibleName(/4 points/);

    await editor.getByRole('button', { name: 'All charts' }).click();
    await expect(page.getByRole('button', { name: 'Gauge', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Gauge', exact: true })).toHaveCount(0);
    await expect(question).toHaveCount(0);

    await page.keyboard.press('Escape');
    await expect(question).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(question).toHaveCount(0);
    await expect(editor.getByText('Total Sales')).toBeVisible();

    await page.keyboard.press('Escape');
    await question.getByRole('button', { name: 'Discard' }).click();
    await expect(editor).toHaveCount(0);
});

test('work is never lost: comments, deleted widgets, views and stories', async ({ page }) => {
    await signUp(page);
    await upload(page, ORDERS);
    await open(page, 'New page');
    await page.getByRole('button', { name: 'Use this' }).first().click();
    await page.getByText('New widget').click();
    await addTable(page, ['Region', 'Sales']);
    await total(page, '60');

    const grid = page.locator('#dashboard-grid');
    const deleteWidget = async (title: string) => {
        const widget = grid.locator('.react-grid-item', { has: page.getByRole('heading', { name: title, exact: true }) });
        await widget.hover();
        await widget.getByRole('button', { name: 'Open widget menu' }).click();
        await page.getByRole('menuitem', { name: 'Delete' }).click();
    };

    await test.step('a comment asks before it is dropped, and leaves no empty pin', async () => {
        const comment = page.getByRole('dialog', { name: 'Comment' });
        const question = page.getByRole('alertdialog', { name: 'Discard your comment?' });
        const pins = page.getByRole('button', { name: /^Comment by/ });
        const spot = page.locator('.cursor-crosshair').first();
        await page.getByRole('button', { name: 'Change page mode' }).click();
        await page.getByText('Comment mode').click();
        await spot.click({ position: { x: 300, y: 500 } });
        await expect(comment).toBeVisible();
        await spot.click({ position: { x: 200, y: 600 } });
        await expect(pins).toHaveCount(1);
        await open(page, 'Data');
        await expect(comment).toHaveCount(0);

        await open(page, 'New page 1');
        await expect(pins).toHaveCount(0);
        await spot.click({ position: { x: 300, y: 500 } });
        await comment.getByLabel('Your comment').fill('Why so low?');
        await open(page, 'Data');
        await question.getByRole('button', { name: 'Keep writing' }).click();
        await expect(comment.getByLabel('Your comment')).toHaveValue('Why so low?');
        await comment.getByRole('button', { name: 'Send' }).click();
        await expect(comment.getByText('Why so low?')).toBeVisible();
        await comment.getByLabel('Your reply').fill('Ask Li');
        await open(page, 'Data');
        await question.getByRole('button', { name: 'Discard' }).click();
        await expect(comment).toHaveCount(0);

        await open(page, 'New page 1');
        await pins.click();
        await expect(comment.getByText('Why so low?')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(comment).toHaveCount(0);
        await page.getByRole('button', { name: 'Exit comment mode' }).click();
    });

    await test.step('a bookmark does not bring back the filter of a deleted control', async () => {
        const dialog = page.getByRole('dialog');
        await page.keyboard.press('/');
        await dialog.getByText('Add a control').click();
        await dialog.getByText('Filter by category or date').click();
        await dialog.getByText('Region', { exact: true }).click();
        await dialog.getByText('Dropdown', { exact: true }).click();
        await pick(page.getByLabel('Region', { exact: true }), 'East');
        await total(page, '40');
        await page.getByRole('button', { name: 'Open views menu' }).click();
        await page.getByText('Save this view').click();
        await dialog.getByRole('textbox').fill('Only East');
        await dialog.getByRole('button', { name: 'Save' }).click();
        await expect(page.getByText('View "Only East" saved.')).toBeVisible();

        await deleteWidget('Filter by Region');
        await total(page, '60');
        const bookmark = page.getByRole('button', { name: 'Only East', exact: true });
        if (!(await bookmark.isVisible())) await page.getByRole('button', { name: 'Open views menu' }).click();
        await bookmark.click();
        await expect(page.getByText('View "Only East" is on.')).toBeVisible();
        await total(page, '60');
    });

    await test.step('a story whose save fails keeps its slides', async () => {
        await open(page, 'Stories');
        await page.getByRole('button', { name: 'New story' }).click();
        await page.getByRole('button', { name: 'Add slide' }).click();
        await page.getByText('Text slide', { exact: true }).click();
        await page.getByPlaceholder('Annotation or content...').fill('East sells most');
        await page.route('**/stories', route => route.fulfill({ status: 500, body: '{}' }));
        await page.getByRole('button', { name: 'Save & close' }).click();
        await expect(page.getByText('The story is not saved.')).toBeVisible();
        await expect(page.getByPlaceholder('Annotation or content...')).toHaveValue('East sells most');

        await page.getByRole('button', { name: 'Back', exact: true }).click();
        await page.getByRole('alertdialog', { name: 'Discard your changes?' }).getByRole('button', { name: 'Keep editing' }).click();
        await page.unroute('**/stories');
        await page.getByRole('button', { name: 'Save & close' }).click();
        await expect(page.getByRole('heading', { name: 'Untitled story' })).toBeVisible();
        await expect(page.getByText('1 slide', { exact: true })).toBeVisible();
    });

    await test.step('undo brings back a deleted widget on a phone, after another change too', async () => {
        await open(page, 'New page 1');
        await page.setViewportSize({ width: 390, height: 844 });
        const title = 'Sales by Region';
        await deleteWidget(title);
        await expect(grid).toHaveCount(0);
        await page.getByRole('button', { name: 'Open sidebar' }).click();
        await page.getByRole('button', { name: 'Menu for New page 1' }).click();
        await page.getByRole('menuitem', { name: 'Rename' }).click();
        await page.keyboard.type('A mistake');
        await page.getByRole('button', { name: 'Cancel' }).click();
        await page.getByRole('button', { name: 'Menu for New page 1' }).click();
        await page.getByRole('menuitem', { name: 'Rename' }).click();
        await page.keyboard.type('Renamed');
        await page.keyboard.press('Enter');
        await expect(page.getByRole('button', { name: 'Renamed', exact: true })).toBeVisible();
        // The sidebar lies over the message, which waits below it
        await page.waitForTimeout(5500);
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Undo', exact: true }).click();
        await expect(page.getByRole('heading', { name: 'Renamed' })).toBeVisible();
        await expect(grid.getByRole('heading', { name: title, exact: true })).toBeVisible();
        await total(page, '60');
    });
});

test('clean messy columns, scroll through them, and refuse a name that is taken', async ({ page }) => {
    await signUp(page);
    const lines = Array.from({ length: 1500 }, (_, i) => `${String((i % 28) + 1).padStart(2, '0')}/02/2023,"$1,${String(i % 1000).padStart(3, '0')}",City ${i}`);
    await upload(page, csv('messy.csv', `When,Price,City\n01/02/2023,N/A,City x\n${lines.join('\n')}\n`));
    await open(page, 'Clean');
    const step = async (field: string, item: string) => {
        await page.locator('th', { hasText: field }).getByRole('button').last().click();
        await page.getByText(item, { exact: true }).click();
    };
    await step('Price', 'Treat as number');
    const row = page.locator('tbody tr').filter({ has: page.getByText('City 0', { exact: true }) });
    await expect(row).toContainText('2023-02-01');
    await expect(row).toContainText('1000');

    await step('City', 'Rename...');
    await page.getByLabel('New field name').or(page.getByRole('dialog').locator('input')).first().fill('Price');
    await page.getByRole('button', { name: 'Rename', exact: true }).click();
    await expect(page.getByText('There is already a field called "Price"')).toBeVisible();

    await page.locator('table').locator('..').evaluate(element => { element.scrollTop = element.scrollHeight; });
    await expect(page.getByText('City 1499', { exact: true })).toBeInViewport();
    await expect(page.locator('th', { hasText: 'City' })).toBeInViewport();

    await page.locator('table').locator('..').evaluate(element => { element.scrollTop = 0; });
    await step('Price', 'Filter rows...');
    const dialog = page.getByRole('dialog', { name: 'Filter rows' });
    await pick(dialog.getByLabel('Condition'), '<');
    await dialog.getByLabel('Value', { exact: true }).fill('0');
    await expect(dialog.getByRole('status')).toHaveText('No rows go. All 1,501 stay.');
    await dialog.getByLabel('Value', { exact: true }).fill('5000');
    await expect(dialog.getByRole('status')).toHaveText('1,500 of 1,501 rows go, 1 stay.');
    await dialog.getByLabel('Value', { exact: true }).fill('1010');
    await dialog.getByRole('button', { name: 'Add step' }).click();
    await expect(page.getByText('Remove rows where Price < 1010')).toBeVisible();
    await expect(page.getByText('City 0', { exact: true })).toHaveCount(0);
    await expect(page.getByText('City 9', { exact: true })).toHaveCount(0);
    await expect(page.getByText('City 10', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Remove step: Filter rows' }).click();
    await expect(page.getByText('City 0', { exact: true })).toBeVisible();
});

test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    test('the screen still answers after the cleaning panel closes', async ({ page }) => {
        await signUp(page);
        await upload(page, ORDERS);
        await open(page, 'Clean');
        await page.getByRole('button', { name: 'Steps and fields' }).click();
        await page.getByRole('button', { name: 'Calculated field' }).click();
        await page.getByRole('button', { name: 'Cancel' }).click();
        await page.getByRole('button', { name: 'Close' }).click();
        await open(page, 'Browse');
        await expect(page.getByPlaceholder('Search all rows')).toBeVisible();
    });

    test('join two sources without dragging', async ({ page }) => {
        await signUp(page);
        await upload(page, ORDERS);
        await upload(page, MANAGERS);
        await open(page, 'Join');
        const joins = page.getByRole('complementary', { name: 'Joins' });
        await expect(joins.getByText('Together: 4 rows')).toBeVisible();
        await joins.getByRole('button', { name: 'Join', exact: true }).click();
        await expect(joins.getByRole('heading', { name: 'Join details' })).toBeVisible();
    });

    test('a message covers neither a menu nor a dialog', async ({ page }) => {
        await signUp(page);
        await upload(page, ORDERS);
        await page.getByRole('button', { name: 'Create this page' }).click();
        const message = (text: string) => page.getByRole('status').getByText(text);

        await page.getByRole('button', { name: 'Open views menu' }).click();
        await page.getByRole('button', { name: 'Save this view' }).click();
        await page.getByRole('dialog', { name: 'Save this view' }).getByRole('button', { name: 'Save' }).click();
        await expect(message('View "View 1" saved.')).toBeVisible();
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Change page mode' }).click();
        // The message lies where the first line of the menu opens. It has to be on top while the message is still there.
        await page.getByText('View mode').click({ trial: true, timeout: 2000 });
        await expect(message('View "View 1" saved.')).toBeVisible();
        await page.keyboard.press('Escape');

        await page.getByRole('button', { name: 'Open page actions menu' }).click();
        await choose(page, 'Save page as template');
        const dialog = page.getByRole('dialog', { name: 'Save page as template' });
        await dialog.getByRole('button', { name: 'Save template' }).click();
        const box = (await message('Enter a template name.').boundingBox())!;
        expect(box.y + box.height).toBeLessThan((await dialog.boundingBox())!.y);
    });

    test('make a widget in three steps and see it on the page', async ({ page }) => {
        await signUp(page);
        await upload(page, ORDERS);
        await page.getByRole('button', { name: 'Open sidebar' }).click();
        await open(page, 'New page');
        await expect(page.getByRole('button', { name: 'Add data', exact: true })).toHaveCount(0);
        await page.getByRole('button', { name: 'Use this' }).first().click();
        await page.getByText('New widget').click();

        const editor = page.getByRole('dialog', { name: 'New widget' });
        const step = (name: string) => expect(editor.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');
        await step('Fields');
        await editor.getByRole('tab', { name: 'Fields' }).press('ArrowRight');
        await step('Chart');
        await page.keyboard.press('ArrowLeft');
        await step('Fields');
        await editor.getByLabel('Select Region', { exact: true }).click();
        await editor.getByLabel('Select Sales', { exact: true }).click();
        await editor.getByRole('button', { name: 'Next: Chart' }).click();
        await step('Chart');
        await editor.getByRole('button', { name: 'Next: Preview' }).click();
        await step('Preview');
        await expect(editor.getByRole('figure')).toHaveAccessibleName(/Sales by Region/);
        await editor.getByRole('button', { name: 'Close', exact: true }).click();
        await page.getByRole('alertdialog', { name: 'Discard this widget?' }).getByRole('button', { name: 'Keep editing' }).click();
        await editor.getByRole('button', { name: 'Save widget' }).click();

        await expect(editor).toHaveCount(0);
        await expect(page.getByRole('figure', { name: /Sales by Region/ })).toBeVisible();
    });
});

test('a renamed field keeps its widgets and its join, and losing a field is asked first', async ({ page }) => {
    await signUp(page);
    await upload(page, ORDERS);
    await open(page, 'Data');
    await upload(page, MANAGERS);

    await open(page, 'Join');
    const joins = page.getByRole('complementary', { name: 'Joins' });
    await expect(joins.getByText('Together: 4 rows')).toBeVisible();
    await joins.getByRole('button', { name: 'Join', exact: true }).click();
    await expect(joins.getByRole('heading', { name: 'Join details' })).toBeVisible();

    await open(page, 'New page');
    await page.getByRole('button', { name: 'Use this' }).first().click();
    await page.getByText('New widget').click();
    await addTable(page, ['Product', 'Manager', 'Sales']);
    // East 40 under Li, West 20 under Bo, each in its own column
    await total(page, '2040');

    const openClean = async () => {
        await open(page, 'Data');
        await open(page, 'Sources');
        await open(page, 'Clean orders.csv');
    };
    const fieldMenu = async (field: string, item: string) => {
        await page.getByRole('columnheader', { name: field }).getByRole('button').last().click();
        await page.getByText(item, { exact: true }).click();
    };
    const rename = async (from: string, to: string) => {
        await fieldMenu(from, 'Rename...');
        await page.getByRole('dialog').locator('input').fill(to);
        await page.keyboard.press('Enter');
        await expect(page.getByRole('columnheader', { name: to })).toBeVisible();
    };
    await openClean();
    await rename('Region', 'Area');
    await rename('Product', 'Item');
    await rename('Sales', 'Revenue');
    await open(page, 'New page 1');
    await expect(page.locator('table')).toContainText('Item');
    await expect(page.locator('table')).toContainText('Li');
    await total(page, '2040');

    await openClean();
    const question = page.getByRole('alertdialog', { name: 'Change your data?' });
    await fieldMenu('Revenue', 'Delete');
    await expect(question).toContainText('1 widget will stop working');
    await question.getByRole('button', { name: 'Cancel' }).click();

    await page.getByRole('button', { name: 'Merge columns' }).click();
    const merge = page.getByRole('dialog', { name: 'Merge columns' });
    await merge.getByText('Area', { exact: true }).click();
    await merge.getByText('Item', { exact: true }).click();
    await expect(merge.getByRole('list', { name: 'Preview' })).toContainText('East Lamp');
    await merge.getByRole('button', { name: 'Merge', exact: true }).click();
    await expect(page.getByRole('columnheader', { name: 'Area Item' })).toBeVisible();
});

test('a story that was not saved is still there after a reload, and gone once discarded', async ({ page }) => {
    const draftSaved = (draft: RegExp) => page.waitForResponse(r => r.request().method() === 'PATCH' && draft.test(r.request().postData() ?? ''));
    const title = page.locator('input').first();
    await signUp(page);
    await upload(page, ORDERS);
    await open(page, 'Stories');
    await open(page, 'New story');
    const kept = draftSaved(/"storyDraft":\{.*Quarter draft/);
    await title.fill('Quarter draft');
    await kept;
    await page.reload();
    await open(page, 'Stories');
    await expect(title).toHaveValue('Quarter draft');

    const dropped = draftSaved(/"storyDraft":null/);
    await page.getByRole('button', { name: /^(Cancel|Close|Back)/ }).first().click();
    await page.getByRole('button', { name: 'Discard', exact: true }).click();
    await dropped;
    await page.reload();
    await open(page, 'Stories');
    await expect(page.getByRole('button', { name: 'New story' }).first()).toBeVisible();
});

test('a join shows which source a name is from, and does not inflate its totals', async ({ page }) => {
    await signUp(page);
    await upload(page, ORDERS);
    await open(page, 'Data');
    await upload(page, csv('targets.csv', 'Region,Target\nEast,100\nWest,200\n'));
    await open(page, 'Join');
    const joins = page.getByRole('complementary', { name: 'Joins' });
    await expect(joins.getByText('It counts once in a total')).toBeVisible();
    await joins.getByRole('button', { name: 'Join', exact: true }).click();
    await expect(joins.getByRole('heading', { name: 'Join details' })).toBeVisible();

    await open(page, 'New page');
    await page.getByRole('button', { name: 'Use this' }).first().click();
    await page.getByText('New widget').click();
    await expect(page.getByLabel('Select Region (orders)', { exact: true })).toBeVisible();
    await addTable(page, ['Region (targets)', 'Target']);
    await expect(page.locator('table')).toContainText('Region (targets)');
    // Each region has two orders
    await expect(page.locator('table tr').last()).toHaveText(/Grand total\s*300$/);
});

test('an older Excel CSV keeps its letters, and says how they were read', async ({ page }) => {
    await signUp(page);
    const cafes = { name: 'cafes.csv', mimeType: 'text/csv', buffer: Buffer.from('Name,Sales\nCaf\xe9 M\xfcller,\x805\nBar,\x807\n', 'latin1') };
    await upload(page, cafes);
    await expect(page.getByText('read as Western European')).toBeVisible();
    await expect(page.getByText('12', { exact: true }).first()).toBeVisible(); // €5 and €7 are numbers
    await open(page, 'Browse');
    await expect(page.getByText('Café Müller').first()).toBeVisible();
    await expect(page.getByText('\ufffd')).toHaveCount(0);
});

test('signing out asks first when the last changes cannot be saved', async ({ page }) => {
    const signOut = async () => {
        await page.getByRole('button', { name: /My workspace Asha/ }).click();
        await choose(page, 'Sign out');
    };
    await signUp(page);
    await upload(page, ORDERS);
    await open(page, 'Stories');
    await open(page, 'New story');
    await page.route('**/api/workspaces/**', route => (route.request().method() === 'GET' ? route.continue() : route.fulfill({ status: 413, json: { message: 'Your storage is full.' } })));
    await page.locator('input').first().fill('Quarter draft');
    await signOut();
    await open(page, 'Stay');
    await expect(page.locator('input').first()).toHaveValue('Quarter draft');

    await page.unroute('**/api/workspaces/**');
    await signOut();
    await expect(page.getByRole('button', { name: 'Create an account' })).toBeVisible();
});

test('a file can be dropped anywhere, and never opens in the tab', async ({ page }) => {
    /** What the browser does when a file is dragged in from the desktop. */
    const drag = (types: string[], ...files: [string, string][]) => page.evaluate(([names, contents]) => {
        const dataTransfer = new DataTransfer();
        contents.forEach(([name, text]) => dataTransfer.items.add(new File([text], name)));
        return names.map(type => !document.body.dispatchEvent(new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true })));
    }, [types, files] as const);
    const sales: [string, string] = ['sales.csv', 'region,amount\nEast,10\nWest,20\n'];

    await page.goto('/');
    await expect(page.locator('#password')).toBeVisible();
    await page.getByRole('button', { name: 'Show password' }).click();
    await expect(page.locator('#password')).toHaveAttribute('type', 'text');
    // On the sign-in page it starts the trial
    expect(await drag(['dragover', 'drop'], sales)).toEqual([true, true]);
    await expect(page.getByText('sales.csv is ready (2 rows).')).toBeVisible();
    await open(page, 'Create an account to keep it');
    await page.evaluate(() => localStorage.clear());

    await signUp(page);
    await drag(['dragover'], sales);
    await expect(page.getByText('Drop to add it as data')).toBeVisible();
    await drag(['drop'], sales, ['more.csv', 'a\n1']);
    await expect(page.getByText('Drop one file at a time.')).toBeVisible();
    await drag(['drop'], sales);
    await expect(page.getByText('sales.csv is ready (2 rows).')).toBeVisible();
    await expect(page.getByText('Drop to add it as data')).toHaveCount(0);

    // A dialog takes the file for itself, and one without use for it refuses
    await open(page, 'Data');
    await page.getByRole('button', { name: 'Update sales.csv' }).click();
    await drag(['dragover'], sales);
    await expect(page.getByText('Drop to update sales.csv')).toBeVisible();
    await drag(['drop'], ['new.csv', 'region,amount\nEast,10\nWest,20\nNorth,5\n']);
    await expect(page.getByRole('dialog')).toContainText('new.csv');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: 'Delete sales.csv' }).click();
    const question = page.getByRole('alertdialog', { name: 'Delete sales.csv?' });
    await expect(question).toBeVisible();
    const saves: string[] = [];
    page.on('request', request => { if (request.method() === 'POST') saves.push(request.url()); });
    expect(await drag(['dragover', 'drop'], sales)).toEqual([true, true]);
    await expect(page.getByText('Drop to')).toHaveCount(0);
    await question.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('button', { name: /^Delete sales/ })).toHaveCount(1);
    expect(saves).toEqual([]);
});

test('a newer file updates the source, the page stays, and the update can be undone', async ({ page }) => {
    await signUp(page);
    await upload(page, csv('visits.csv', 'Day,Region,Sales\n2024-01-05,East,10\n2024-02-05,East,30\n2024-03-05,West,20\n'));
    await open(page, 'Create this page');
    const grid = page.locator('#dashboard-grid');
    await expect(grid.getByTitle('60', { exact: true })).toBeVisible();

    await open(page, 'Data');
    await page.getByLabel('Update visits.csv').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: 'Add rows' }).click();
    // The last row of the old file is in the new one too, and must not count twice
    await dialog.getByLabel('File with the new rows').setInputFiles(csv('visits-april.csv', 'Region,Day,Sales\nWest,2024-03-05,20\nNorth,2024-04-05,40\n'));
    await expect(dialog.getByText('Rows after')).toBeVisible();
    await dialog.getByRole('button', { name: 'Add rows' }).last().click();
    await expect(page.getByText('What is new since last time')).toBeVisible();
    await expect(page.getByText(/New in Region.*North/)).toBeVisible();

    await open(page, 'Open visits');
    await expect(grid.getByTitle('100', { exact: true })).toBeVisible();
    await page.reload();
    await open(page, 'visits');
    await expect(grid.getByTitle('100', { exact: true })).toBeVisible();

    // An update that was a mistake
    await open(page, 'Data');
    await page.getByLabel('Update visits.csv').click();
    await dialog.getByRole('radio', { name: 'Add rows' }).click();
    await dialog.getByLabel('File with the new rows').setInputFiles(csv('wrong.csv', 'Region,Day,Sales\nNorth,2024-05-05,900\n'));
    await dialog.getByRole('button', { name: 'Add rows' }).last().click();
    await expect(page.getByText(/^5 rows/)).toBeVisible();
    await open(page, 'Undo the update');
    await expect(page.getByText('What is new since last time')).toHaveCount(0);
    await open(page, 'visits');
    await expect(grid.getByTitle('100', { exact: true })).toBeVisible();
});

test('clean with suggestions, then take the page to Excel and a story to PowerPoint', async ({ page }) => {
    await signUp(page);
    await upload(page, csv('messy.csv', 'City,Shop,Sales\nBerlin,A,10\nBerlin,B,20\nberlin,C,30\nParis,A,5\nParis,B,15\n'));
    await page.getByRole('button', { name: 'See 1 cleaning suggestion' }).click();
    await page.getByRole('button', { name: 'Use one spelling' }).click();
    await expect(page.getByRole('button', { name: 'Use one spelling' })).toHaveCount(0);

    await open(page, 'New page');
    await page.getByRole('button', { name: 'Use this' }).first().click();
    await page.getByText('New widget').click();
    await addTable(page, ['City', 'Sales']);
    await expect(page.locator('table tbody tr')).toHaveCount(2);

    const widget = page.locator('[id^=widget-wrapper]').first();
    const chooseInMenu = async (name: string) => {
        await widget.hover();
        await widget.getByLabel('Open widget menu').click();
        await page.getByRole('menuitem', { name, exact: true }).click();
    };
    await chooseInMenu('Focus');
    const focus = page.getByRole('dialog');
    await focus.getByRole('tab', { name: 'Export' }).click();
    const [excel] = await Promise.all([page.waitForEvent('download'), focus.getByRole('button', { name: 'Export data to Excel' }).click()]);
    const sheet = XLSX.read(readFileSync(await excel.path())).Sheets['1 Sales by City'];
    const table = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1 });
    expect(table).toContainEqual(['Berlin', 60]);
    expect(table).toContainEqual(['Paris', 20]);
    await page.keyboard.press('Escape');

    await open(page, 'Stories');
    await open(page, 'New story');
    await page.getByRole('button', { name: 'Add slide' }).click();
    await page.getByText('Insight slide', { exact: true }).click();
    await page.getByRole('dialog').getByText('Sales by City', { exact: true }).click();
    await page.getByRole('button', { name: 'Save & close' }).click();
    const [deck] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save Untitled story as PowerPoint' }).click()]);
    expect(deck.suggestedFilename()).toBe('Untitled story.pptx');
    const slide = await (await JSZip.loadAsync(readFileSync(await deck.path()))).file('ppt/slides/slide1.xml')!.async('string');
    expect(slide).toContain('Berlin');
});

test('a file with more than 100,000 rows goes through the workers', async ({ page }) => {
    await signUp(page);
    const failures: string[] = [];
    page.on('console', message => { if (message.type() === 'error' && /worker|security policy/i.test(message.text())) failures.push(message.text()); });
    const rows = Array.from({ length: 150_000 }, (_, i) => `2024-0${1 + (i % 9)}-15,${['East', 'West'][i % 2]},Customer number ${i % 500},2`);
    const workers: string[] = [];
    page.on('worker', worker => workers.push(worker.url()));
    await upload(page, csv('many.csv', `Day,Region,Customer,Sales\n${rows.join('\n')}\n`));
    await expect(page.getByText(/^150,000 rows · 4 columns/)).toBeVisible();
    await open(page, 'Create this page');
    await expect(page.locator('#dashboard-grid').getByTitle('300,000', { exact: true })).toBeVisible();
    expect(workers.some(url => url.includes('openFile.worker'))).toBe(true);
    expect(workers.some(url => url.includes('findings.worker'))).toBe(true);
    expect(failures).toEqual([]);
});

test('a connected address refreshes, asks before a column goes missing, and can be undone', async ({ page }) => {
    // The server refuses addresses on this machine, so the answers of the API are given here. The API tests cover the server's part.
    const day = (n: number) => `2025-0${n}-03T09:30:00Z`;
    const rows = [1, 2, 3].map(n => ({ day: day(n), amount: n * 10, customer: { city: n % 2 ? 'Pune' : 'Oslo' } }));
    let answer: { status?: number; json: unknown } = { json: { columns: [{ name: 'day' }], result: { items: rows } } };
    let nextPage: typeof answer = { json: [] };
    await page.route(/\/api\/(proxy|data-sources\/[^/]+\/refresh)$/, route => route.fulfill(route.request().postDataJSON()?.page ? nextPage : answer));

    await signUp(page);
    await page.getByText('Connect a Google Sheet or REST API').click();
    await page.getByRole('dialog').getByText('REST API').first().click();
    await page.locator('input#name').fill('Orders');
    await page.fill('#baseUrl', 'https://api.example.com/orders');
    await page.getByRole('button', { name: 'Test', exact: true }).click();
    await expect(page.getByText('It works: 3 rows.')).toBeVisible();
    // The answer is there to look at, open at the list that was taken
    const line = (name: RegExp) => page.getByRole('tree', { name: 'Answer of the API' }).getByRole('treeitem', { name });
    await expect(line(/^items: 3 entries Your rows/)).toBeVisible();
    await expect(line(/^amount: 10/)).toBeVisible();
    await line(/^items/).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(line(/^amount/)).toBeHidden();
    await page.keyboard.press('ArrowLeft');
    await expect(line(/^result/)).toBeFocused();
    const works = answer;
    answer = { json: { error: { code: 'bad_plan', hint: 'Upgrade' } } };
    await page.getByRole('button', { name: 'Test', exact: true }).click();
    await expect(page.getByText('there is no list of records in it')).toBeVisible();
    await expect(line(/^error: 2 fields/)).toBeVisible();
    answer = works;
    await page.getByRole('button', { name: 'Connect', exact: true }).click();
    await page.getByRole('button', { name: 'Create this page' }).click();
    const grid = page.locator('#dashboard-grid');
    await expect(grid).toContainText('60');

    const refresh = async () => {
        await open(page, 'Data');
        await page.getByRole('button', { name: 'Refresh Orders' }).click();
    };
    const seePage = async (amount: string) => {
        await open(page, 'Orders');
        await expect(grid).toContainText(amount);
    };
    answer = { json: { result: { items: [...rows, { ...rows[0], day: day(4), amount: 40 }] } } };
    await refresh();
    await expect(page.getByText('Orders is updated.')).toBeVisible();
    await seePage('100');

    answer = { json: rows.map(({ amount, ...row }) => ({ ...row, sum: amount })) };
    await refresh();
    const question = page.getByRole('alertdialog', { name: 'Refresh Orders?' });
    await expect(question).toContainText('Not in the answer any more: amount.');
    await question.getByRole('button', { name: 'Cancel' }).click();
    await seePage('100');

    answer = { status: 502, json: { message: 'The API responded with status 503.' } };
    await refresh();
    await expect(page.getByText('The rows from before are still there.')).toBeVisible();
    await seePage('100');

    // Six rows of 210 in two pages, then a list that has more and does not say where
    answer = { json: { result: { items: rows }, next: '/orders?page=2' } };
    nextPage = { json: { result: { items: rows.map(row => ({ ...row, amount: row.amount + 30 })) }, next: null } };
    await refresh();
    // The list shows the new number of rows a moment before the app opens the summary
    await expect(page.getByText('2 more rows, 6 in total.')).toBeVisible();
    await seePage('210');
    answer = { json: { result: { items: rows }, has_more: true } };
    await refresh();
    await expect(page.getByText('Only the first 3 rows are loaded')).toBeVisible();
    await page.getByRole('button', { name: 'Undo the update' }).click();
    await expect(page.getByText('The rows from before the update are back.')).toBeVisible();
    await page.reload();
    await seePage('210');

    // Rows older than a day are fetched when the app opens, without leaving the page
    await open(page, 'Data');
    const saved = page.waitForResponse(response => response.request().method() === 'PATCH' && response.ok());
    await pick(page.getByLabel('When to refresh Orders'), 'Every day');
    await saved;
    answer = { json: { result: { items: [...rows, { ...rows[0], amount: 900 }] } } };
    await page.route(/\/api\/data-sources\?/, async route => {
        const response = await route.fetch();
        const sources = await response.json();
        await route.fulfill({ response, json: sources.map((source: object) => ({ ...source, lastSync: new Date(Date.now() - 2 * 24 * 60 * 60_000).toISOString() })) });
    });
    await page.reload();
    await expect(page.getByText('Orders is updated.')).toBeVisible();
    await page.getByRole('button', { name: 'See what is new' }).click();
    await expect(page.getByRole('button', { name: 'Undo the update' })).toBeVisible();
    await seePage('960');
});

test('a date and a number filter show the data they filter', async ({ page }) => {
    await signUp(page);
    // 60 days from 1 January 2024 to 29 February, with 1 to 60 sold
    const rows = Array.from({ length: 60 }, (_, i) => `${new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10)},${i + 1}`);
    await page.locator('input[type=file]').setInputFiles(csv('days.csv', `Day,Sales\n${rows.join('\n')}\n`));
    await page.getByRole('button', { name: 'Create this page' }).click();
    const card = (text: string) => expect(page.getByText(text, { exact: true }).first()).toBeAttached();
    await card('1,830');

    const addControl = async (kind: string, field: string) => {
        await page.keyboard.press('/');
        await page.getByRole('dialog').getByText('Add a control').click();
        await page.getByRole('dialog').getByText(kind).click();
        await page.getByRole('dialog').getByRole('button', { name: field, exact: true }).click();
        await expect(page.getByRole('dialog')).toBeHidden();
    };

    await test.step('presets count from the last day in the data', async () => {
        await addControl('Filter by category or date', 'Day');
        await page.getByRole('button', { name: 'Day: all dates' }).click();
        await page.getByRole('button', { name: 'Last 7 days' }).click();
        await card('399'); // 54 to 60
        await expect(page.getByRole('button', { name: /^Day: Feb 23/ })).toBeFocused();
    });

    await test.step('two days are picked with the keyboard', async () => {
        // Opened while it still fades out, it is the same calendar and remembers its last day
        await expect(page.getByRole('grid')).toBeHidden();
        await page.getByRole('button', { name: /^Day: Feb 23/ }).click();
        const day = (name: string) => page.getByRole('button', { name });
        await expect(day('Friday, February 23, 2024')).toBeFocused();
        await page.keyboard.press('PageUp');
        await expect(day('Tuesday, January 23, 2024')).toBeFocused();
        await page.keyboard.press('Enter');
        await page.keyboard.press('ArrowRight');
        await expect(day('Wednesday, January 24, 2024')).toBeFocused();
        await page.keyboard.press('Enter');
        await card('47'); // 23 and 24
        await page.getByRole('button', { name: /^Day: Jan 23/ }).click();
        await page.getByRole('button', { name: 'All dates' }).click();
        await card('1,830');
    });

    await test.step('the ends of the number slider keep the lowest and the highest row', async () => {
        await addControl('Filter by number', 'Sales');
        const highest = page.getByRole('slider', { name: 'Highest Sales' });
        await highest.focus();
        await page.keyboard.press('Home');
        await expect(highest).toHaveAttribute('aria-valuetext', '1');
        await card('1');
        await page.keyboard.press('End');
        await card('1,830');
        const handle = (await highest.boundingBox())!;
        await page.mouse.move(handle.x + 9, handle.y + 9);
        await page.mouse.down();
        await page.mouse.move(handle.x - 2000, handle.y + 9, { steps: 4 });
        await card('1,830'); // Only when it is let go
        await page.mouse.up();
        await card('1');
        // Both handles lie on the lowest row now. The pull says which one is meant.
        const stacked = (await highest.boundingBox())!;
        await page.mouse.move(stacked.x + 7, stacked.y + 9);
        await page.mouse.down();
        await page.mouse.move(stacked.x + 2000, stacked.y + 9, { steps: 4 });
        await page.mouse.up();
        await card('1,830');
    });
});

test('the first steps tick when they happen, and storage shows what fills it', async ({ page }) => {
    await signUp(page);
    const steps = page.getByRole('region', { name: 'First steps' });
    await expect(steps).toContainText('0 of 4');
    await expect(steps.getByRole('button', { name: 'Make a page' })).toBeDisabled();
    await page.locator('input[type=file]').setInputFiles(ORDERS);
    await expect(steps).toContainText('1 of 4');
    await page.getByRole('button', { name: 'Create this page' }).click();
    await expect(steps).toContainText('2 of 4');

    await steps.getByRole('button', { name: /^Filter the page/ }).click();
    const filters = page.getByRole('dialog', { name: 'Page filters' });
    await filters.getByText('Region', { exact: true }).click();
    // A dialog hides what lies under it from screen readers
    await expect(page.getByRole('region', { name: 'First steps', includeHidden: true })).toContainText('2 of 4');
    await pick(filters.getByLabel('Condition'), '=');
    await filters.getByLabel('Value').fill('East');
    await filters.getByRole('button', { name: 'Apply filters' }).click();
    await expect(steps).toContainText('3 of 4');

    await test.step('a step stays done, also after a reload', async () => {
        const chip = page.getByRole('button', { name: 'Remove Region' });
        await chip.click();
        await expect(chip).toBeHidden();
        await expect(steps).toContainText('3 of 4');
        await page.reload();
        await expect(steps).toContainText('3 of 4');
    });

    await open(page, 'Data');
    const meter = page.getByRole('meter', { name: 'Storage' });
    await expect(meter).toHaveAttribute('aria-valuetext', /of 25 MB used$/);
    await expect(page.getByRole('region', { name: 'Storage' })).toContainText('Pages');

    await steps.getByRole('button', { name: 'Hide first steps' }).click();
    await page.reload();
    await expect(page.getByRole('button', { name: 'New page' }).first()).toBeVisible();
    await expect(steps).toBeHidden();
});

test('slope, calendar, ridgeline and waffle show the data, and a click on a square filters the page', async ({ page }) => {
    const rows = ['2022', '2023'].flatMap(year => Array.from({ length: 12 }, (_, m) => `${year}-${String(m + 1).padStart(2, '0')}`)
        .flatMap(month => [`${month}-01,East,${month < '2023' ? 10 : 20}`, `${month}-28,East,10`, `${month}-28,West,5`]));
    await signUp(page);
    await upload(page, csv('sales.csv', `Day,Region,Sales\n${rows.join('\n')}\n`));
    await open(page, 'New page');
    await page.getByRole('button', { name: 'Use this' }).first().click();
    await page.getByText('New widget').click();
    const editor = page.getByRole('dialog', { name: 'New widget' });
    for (const field of ['Day', 'Region', 'Sales']) await editor.getByLabel(`Select ${field}`, { exact: true }).click();
    const picture = editor.getByRole('figure');
    const show = async (type: string, says: RegExp) => {
        await editor.getByRole('button', { name: 'All charts' }).click();
        await page.getByRole('button', { name: type, exact: true }).last().click();
        await expect(picture).toHaveAccessibleName(says);
    };
    await show('Slope', /slope chart\. 2022 to 2023: East from 240 to 360, West from 60 to 60\./);
    await show('Calendar', /calendar chart\. 48 points\. Highest: .*, 20\. Lowest: .*, 10\./);
    await editor.getByLabel('Select Day', { exact: true }).click();
    await show('Ridgeline', /ridgeline chart/);
    await show('Waffle', /waffle chart\. 2 points\. Highest: East, 600\. Lowest: West, 120\./);
    await editor.getByText('Behavior').click();
    await editor.getByText('Clicking this chart filters the page').click();
    await editor.getByRole('button', { name: 'Save Widget' }).click();
    await expect(editor).toBeHidden();

    await page.getByRole('button', { name: 'Change page mode' }).click();
    await page.getByText('Edit mode').click();
    await page.getByRole('button', { name: 'New widget' }).click();
    await addTable(page, ['Region', 'Sales']);
    await total(page, '720');
    const squares = (await page.getByRole('figure').locator('canvas').boundingBox())!;
    // The first group starts on the left, in the middle of the height. The gap between two squares is not a square.
    await expect(async () => {
        await page.mouse.click(squares.x + squares.width * 0.3, squares.y + (squares.height - 48) / 2);
        await total(page, '600');
    }).toPass({ timeout: 10_000 });
});

test('the trial keeps its work in the browser, and an account takes all of it over', async ({ page }) => {
    const toServer: string[] = [];
    page.on('request', request => { if (/\/api\/(?!auth|config)/.test(request.url())) toServer.push(request.url()); });
    await page.goto('/');
    await page.getByRole('button', { name: 'Try it without an account' }).click();
    await expect(page.getByText('Start with some data')).toBeVisible();
    await upload(page, csv('visits.csv', 'Day,Place,Visits\n2024-01-05,North,10\n2024-03-05,North,30\n2024-06-30,South,20\n'));
    await page.getByRole('button', { name: 'Create this page' }).click();
    const grid = page.locator('#dashboard-grid');
    await expect(grid.getByTitle('60', { exact: true })).toBeVisible();
    await upload(page, ORDERS);
    await upload(page, MANAGERS);
    await open(page, 'Join');
    const joins = page.getByRole('complementary', { name: 'Joins' });
    await pick(joins.getByLabel('First source'), 'orders.csv');
    await pick(joins.getByLabel('Second source'), 'managers.csv');
    await joins.getByRole('button', { name: 'Join', exact: true }).click();
    await expect(joins.getByRole('heading', { name: 'Join details' })).toBeVisible();
    await open(page, 'New page');
    await page.getByRole('button', { name: 'Use this' }).first().click();
    await page.getByText('New widget').click();
    await addTable(page, ['Manager', 'Sales']);
    await total(page, '60');
    await open(page, 'visits');
    await expect(page.getByText('Your work is only in this browser.')).toBeVisible();
    await page.waitForTimeout(1000); // Saved 0.8 s after the last change
    await page.reload();
    await open(page, 'visits');
    await expect(grid.getByTitle('60', { exact: true })).toBeVisible();
    expect(toServer).toEqual([]);

    await test.step('a failure on the way loses nothing and sends nothing twice', async () => {
        await open(page, 'Create an account to keep it');
        await expect(page.getByText('What you made in the trial moves into your account.')).toBeVisible();
        await page.fill('#name', 'Asha');
        await page.fill('#email', `journey-trial-${Date.now()}@example.com`);
        await page.fill('#password', PASSWORD);
        await page.route('**/api/widgets', route => route.fulfill({ status: 500, json: { message: 'Something broke.' } }));
        await page.getByRole('button', { name: 'Create account' }).click();
        await expect(page.getByRole('heading', { name: 'Your account is ready' })).toBeVisible();
        await expect(page.getByRole('alert')).toContainText('Something broke.');
        await page.unroute('**/api/widgets');
        // A reload goes on with it by itself
        await page.reload();
    });
    await open(page, 'visits');
    await expect(grid.getByTitle('60', { exact: true })).toBeVisible();
    await expect(page.getByText('Your work is only in this browser.')).toHaveCount(0);
    await open(page, 'New page 2');
    await expect(page.locator('table')).toContainText('Li');
    await total(page, '60');
    expect(await sourcesOf(page, await workspaceOf(page))).toEqual(['managers.csv', 'orders.csv', 'visits.csv']);
    expect(await page.evaluate(() => localStorage.getItem('pivotalProTrial'))).toBeNull();
});

test('a shared page opens without an account, holds only its columns, and ends when it is stopped', async ({ page, browser }) => {
    await signUp(page);
    await upload(page, csv('staff.csv', 'Region,Salary,Sales\nEast,4711.25,10\nEast,4712.25,30\nWest,4713.25,20\n'));
    await open(page, 'New page');
    await page.getByRole('button', { name: 'Use this' }).first().click();
    await page.getByText('New widget').click();
    await addTable(page, ['Region', 'Sales']);
    await total(page, '60');
    await page.getByRole('button', { name: 'Open page actions menu' }).click();
    await page.getByRole('menuitem', { name: 'Share page' }).click();
    const dialog = page.getByRole('dialog', { name: 'Share this page' });
    await expect(dialog).toContainText('Region, Sales');
    await expect(dialog).not.toContainText('Salary');
    await dialog.getByRole('button', { name: 'Create link' }).click();
    const link = await dialog.getByLabel('Link', { exact: true }).inputValue();

    const visitor = await (await browser.newContext()).newPage();
    const answer = visitor.waitForResponse(/\/api\/shared\//);
    await visitor.goto(link);
    // With decimals, because a random id can hold any row of digits
    expect(await (await answer).text()).not.toMatch(/471\d\.25|Salary/);
    await expect(visitor.getByRole('heading', { name: 'New page 1' })).toBeVisible();
    await total(visitor, '60');
    await expect(visitor.getByRole('button', { name: 'Open widget menu' })).toHaveCount(0);
    await expect(visitor.getByText('New page', { exact: true })).toHaveCount(0);
    await visitor.getByRole('button', { name: 'Page filters' }).click();
    await visitor.getByRole('dialog').getByText('Region', { exact: true }).click();
    await visitor.getByRole('dialog').getByText('East', { exact: true }).click();
    await visitor.getByRole('button', { name: 'Apply filters' }).click();
    await total(visitor, '40');
    await visitor.reload();
    await total(visitor, '60');

    await dialog.getByRole('button', { name: 'Stop sharing' }).click();
    await expect(dialog.getByRole('button', { name: 'Create link' })).toBeVisible();
    await visitor.reload();
    await expect(visitor.getByText('This link does not work any more.')).toBeVisible();
    await visitor.context().close();
});

test('a new password signs out other devices, and a site without email says who can help', async ({ page, browser }) => {
    const email = await signUp(page);
    const other = await (await browser.newContext()).newPage();
    await other.goto('/');
    await other.fill('#email', email);
    await other.fill('#password', PASSWORD);
    await other.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(other.getByText('Start with some data')).toBeVisible();

    await page.getByRole('button', { name: 'Settings' }).or(page.getByRole('button', { name: /My workspace/ })).first().click();
    await page.getByRole('menuitem', { name: 'Settings' }).click();
    await page.getByRole('button', { name: 'Sign out other devices' }).click();
    await expect(page.getByText('Your other devices are signed out.')).toBeVisible();
    await other.reload();
    await expect(other.getByRole('heading', { name: 'Sign in' })).toBeVisible();

    await other.getByRole('button', { name: 'Forgot your password?' }).click();
    await expect(other.getByText('This site does not send email.')).toBeVisible();
    await expect(other.getByRole('heading', { name: 'Forgot your password?' })).toBeFocused();
    await other.goto('/reset#not-a-link');
    await other.getByLabel('New password').fill('another password');
    await other.getByRole('button', { name: 'Save and sign in' }).click();
    await expect(other.getByRole('alert')).toContainText('This link has expired or was already used.');
    await other.context().close();
});

test('a widget is made with the keyboard alone, and its filter needs no dragging', async ({ page }) => {
    await signUp(page);
    await upload(page, ORDERS);
    await open(page, 'New page');
    await page.getByRole('button', { name: 'Use this' }).first().click();
    await page.getByText('New widget').click();
    const editor = page.getByRole('dialog', { name: 'New widget' });
    await expect(editor.getByText('Pick your fields', { exact: true })).toBeVisible();
    await expect(editor.getByRole('group', { name: 'Chart' })).toBeHidden();

    // A number alone is a number card. With a category it becomes bars.
    const chosen = (name: string) => expect(editor.getByRole('group', { name: 'Chart' }).getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true');
    await editor.getByLabel('Select Sales', { exact: true }).press('Space');
    await chosen('Kpi');
    await editor.getByLabel('Select Region', { exact: true }).press('Space');
    await chosen('Bar');

    await editor.getByRole('button', { name: 'Add to Filters' }).press('Enter');
    await expect(page.getByRole('menuitem', { name: 'Region' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: 'Product' })).toBeFocused();
    await page.keyboard.press('Enter');
    const filter = page.getByRole('dialog', { name: 'Configure filter: Product' });
    await expect(filter).toBeFocused();
    await filter.getByText('Lamp', { exact: true }).click();
    await filter.getByRole('button', { name: 'Save' }).click();
    await expect(editor.getByRole('button', { name: 'Add to Filters' })).toBeFocused();
    await expect(editor.getByRole('figure')).toHaveAccessibleName(/Highest: East, 10\. Lowest: West, 5/);

    await editor.getByRole('button', { name: 'Total Sales' }).press('Enter');
    await expect(page.getByRole('menuitemcheckbox', { name: 'Total', exact: true, checked: true })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Escape');
    await expect(editor.getByRole('button', { name: 'Total Sales' })).toBeFocused();
    await editor.getByRole('button', { name: 'Save widget' }).click();
    await expect(editor).toHaveCount(0);
    // The button that opened the editor is gone, so the page itself has the focus
    await expect(page.getByRole('main', { name: 'New page 1' })).toBeFocused();
});

test('month columns become rows, and a formula takes the total of each group', async ({ page }) => {
    await signUp(page);
    await upload(page, csv('budget.csv', 'Region,Jan,Feb,Mar\nEast,10,20,30\nWest,5,,15\n'));
    await page.getByRole('button', { name: 'See 1 cleaning suggestion' }).click();
    await page.getByRole('button', { name: /Turn them into rows/ }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Columns into rows' });
    await dialog.getByLabel('These months are in the year').fill('2024');
    await expect(dialog.getByRole('status')).toHaveText('2 rows become 5.');
    await dialog.getByRole('button', { name: 'Turn into rows' }).click();
    await expect(page.getByText(/Jan, Feb, Mar/).first()).toBeVisible();
    await expect(page.getByText('2024-03-01').first()).toBeVisible();

    await page.getByRole('button', { name: 'Calculated field' }).click();
    const formula = page.getByRole('dialog');
    await formula.getByLabel('Field name').fill('Share');
    await formula.locator('textarea').fill('[Value] / GROUP_SUM([Value], [Region])');
    await formula.getByRole('button', { name: 'Create field' }).click();
    await expect(formula).toBeHidden();
    await open(page, 'Browse');
    await expect(page.getByRole('columnheader', { name: 'Share' })).toBeVisible();
    await expect(page.locator('table')).toContainText('0.25');
});

test('a backup brings everything into another account, and views go from page to page as a file', async ({ page, browser }) => {
    await signUp(page);
    await upload(page, ORDERS);
    await open(page, 'New page');
    await page.getByRole('button', { name: 'Use this' }).first().click();
    await page.getByText('New widget').click();
    await addTable(page, ['Region', 'Sales']);
    await total(page, '60');

    const filter = async (to: Page, product: string) => {
        await to.getByRole('button', { name: 'Page filters' }).click();
        await to.getByRole('dialog').getByText('Product', { exact: true }).click();
        await to.getByRole('dialog').getByText(product, { exact: true }).click();
        await to.getByRole('button', { name: 'Apply filters' }).click();
    };
    const views = (on: Page) => on.getByRole('button', { name: 'Open views menu' }).click();
    const saveFile = async (click: () => Promise<void>) => {
        const [file] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }), click()]);
        expect(file.suggestedFilename()).toMatch(/\.pivotal$/);
        return { path: (await file.path())!, name: file.suggestedFilename() };
    };
    const choose = async (on: Page, name: string, path: string) => {
        const [chooser] = await Promise.all([on.waitForEvent('filechooser'), on.getByRole('button', { name, exact: true }).click()]);
        await chooser.setFiles(path);
    };

    await filter(page, 'Lamp');
    await total(page, '15');
    await views(page);
    await page.getByRole('button', { name: 'Save this view' }).click();
    await page.getByRole('dialog').getByRole('textbox').fill('Lamps');
    await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('View "Lamps" saved.')).toBeVisible();
    await expect(page.getByRole('dialog')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Export', exact: true })).toBeHidden();
    await views(page);
    const viewsFile = await saveFile(() => page.getByRole('button', { name: 'Export', exact: true }).click());

    await page.getByRole('button', { name: 'Open page actions menu' }).click();
    const pageFile = await saveFile(() => page.getByRole('menuitem', { name: 'Export page to a file' }).click());

    await openSettings(page);
    await page.getByRole('button', { name: 'Backup', exact: true }).click();
    const backup = await saveFile(() => page.getByRole('button', { name: 'Download backup' }).click());

    await test.step('the same account gets it beside what is there', async () => {
        await choose(page, 'Choose a file', backup.path);
        const question = page.getByRole('alertdialog', { name: 'Put this backup back?' });
        await expect(question).toContainText('1 page, 1 source with 4 rows, and 0 stories');
        const saved = page.waitForResponse(r => r.url().endsWith('/api/widgets') && r.request().method() === 'POST' && r.ok());
        await question.getByRole('button', { name: 'Put it back' }).click();
        await expect(page.getByText('Put back: 1 page, 1 source, 0 stories.')).toBeVisible();
        await saved;
        expect(await sourcesOf(page, await workspaceOf(page))).toEqual(['orders.csv', 'orders.csv (2)']);
    });

    await test.step('another account gets the page with its data, its filter and its view', async () => {
        const other = await (await browser.newContext()).newPage();
        await signUp(other);
        await choose(other, 'Put a backup back A .pivotal file from this app', backup.path);
        const saved = other.waitForResponse(r => r.url().endsWith('/api/widgets') && r.request().method() === 'POST' && r.ok());
        await other.getByRole('button', { name: 'Put it back' }).click();
        await saved;
        await other.reload();
        await open(other, 'New page 1');
        await total(other, '15');
        await views(other);
        await expect(other.getByRole('button', { name: 'Lamps', exact: true })).toBeVisible();

        // Without the view and the filter, they come back from the file with views
        await other.getByRole('button', { name: 'Delete view Lamps' }).click();
        await choose(other, 'Import', viewsFile.path);
        await expect(other.getByText('1 view added to "New page 1".')).toBeVisible();

        // The page alone asks which columns to use
        await open(other, 'All pages');
        await choose(other, 'Import', pageFile.path);
        await expect(other.getByRole('dialog')).toContainText('1 of 1 charts');
        await other.getByRole('button', { name: 'Create page' }).click();
        await total(other, '15');
        await other.context().close();
    });

    await test.step('a dropped or damaged file is not taken for data', async () => {
        await page.locator('input[type=file]').first().setInputFiles({ name: 'broken.pivotal', mimeType: '', buffer: Buffer.from('nonsense') });
        await expect(page.getByText('This file was not made by Pivotal Pro, or it is damaged.')).toBeVisible();
    });
});

test('a Google Sheet connects by its link, and refreshes', async ({ page }) => {
    // Google cannot be reached from here, so its answers are given. The form and the address that is asked for are real.
    let answer = { contentType: 'application/json', status: 200, body: '<!DOCTYPE html><title>Sign in</title>' };
    const asked: string[] = [];
    await page.route(/\/api\/(proxy|data-sources\/[^/]+\/refresh)$/, route => {
        asked.push(route.request().postDataJSON()?.url);
        return route.fulfill(answer);
    });
    await signUp(page);
    await page.getByText('Connect a Google Sheet or REST API').click();
    await page.getByRole('dialog').getByText('Google Sheet', { exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Connect a Google Sheet' });
    await dialog.getByLabel('Name').fill('Budget');
    await dialog.getByLabel('Link to the sheet').fill('https://example.com/sheet');
    await dialog.getByRole('button', { name: 'Test', exact: true }).click();
    await expect(dialog.getByRole('status')).toContainText('not a link to a Google Sheet');
    await dialog.getByLabel('Link to the sheet').fill('https://docs.google.com/spreadsheets/d/abc123/edit?usp=sharing#gid=7');
    await dialog.getByRole('button', { name: 'Test', exact: true }).click();
    await expect(dialog.getByRole('status')).toContainText('Anyone with the link');
    expect(asked).toEqual(['https://docs.google.com/spreadsheets/d/abc123/export?format=csv&gid=7']);

    answer = { ...answer, body: 'City,Sales\nPune,"1,200"\nOslo,300\n' };
    await dialog.getByRole('button', { name: 'Test', exact: true }).click();
    await expect(dialog.getByRole('status')).toHaveText('It works: 2 rows.');
    await dialog.getByRole('button', { name: 'Connect', exact: true }).click();
    await expect(page.getByText('2 rows · 2 columns')).toBeVisible();

    answer = { ...answer, body: 'City,Sales\nPune,1200\nOslo,300\nLima,50\n' };
    await open(page, 'Data');
    await page.getByRole('button', { name: 'Refresh Budget' }).click();
    await expect(page.getByText('1 more row, 3 in total.')).toBeVisible();
});

test('a chart takes notes, colours, an order and a new title without the editor, and its page has a real preview', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await signUp(page);
    await upload(page, csv('visits.csv', 'Day,Region,Sales\n2024-01-05,East,10\n2024-02-05,East,30\n2024-03-30,West,5\n2024-03-30,North,90\n'));
    await page.getByRole('button', { name: 'Create this page' }).click();
    const grid = page.locator('#dashboard-grid');
    const widget = (name: string) => grid.getByRole('group', { name, exact: true });

    const days = widget('Sales by Day');
    await days.hover();
    await days.getByRole('button', { name: 'Open widget menu' }).click();
    await page.getByRole('menuitem', { name: 'Notes and colors' }).click();
    const dialog = page.getByRole('dialog', { name: 'Notes and colors' });
    await pick(dialog.getByLabel('Where'), 'Feb 5, 2024');
    await dialog.getByLabel('What happened').fill('Price increase');
    await dialog.getByRole('button', { name: 'Add note' }).click();
    await expect(dialog.getByRole('listitem')).toHaveText('Feb 5, 2024 Price increase');
    await dialog.getByRole('button', { name: 'Edit note: Price increase' }).click();
    await dialog.getByLabel('What happened').fill('New prices');
    await dialog.getByRole('button', { name: 'Save note' }).click();
    await page.keyboard.press('Escape');
    await expect(days.getByRole('list', { name: 'Notes' })).toHaveText('1 Feb 5, 2024 New prices');

    // A right click on the bar in the middle
    const regions = widget('Sales by Region');
    const bars = (await regions.locator('canvas').boundingBox())!;
    await page.mouse.click(bars.x + bars.width * 0.4, bars.y + bars.height * 0.5, { button: 'right' });
    await page.getByText('Change the color').click();
    await expect(dialog.getByLabel('What to color')).toHaveText('East');
    await dialog.getByRole('button', { name: 'Color 3' }).click();
    await expect(dialog.getByRole('button', { name: 'Color 3' })).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await page.mouse.click(bars.x + bars.width * 0.4, bars.y + bars.height * 0.5, { button: 'right' });
    await page.getByText('Smallest first').click();

    // The title, with the keyboard alone
    await regions.getByRole('button', { name: 'Rename Sales by Region' }).focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Control+A');
    await page.keyboard.type('Where we sell');
    const saved = page.waitForResponse(r => r.url().includes('/api/widgets/') && r.request().method() === 'PATCH' && r.request().postData()!.includes('Where we sell') && r.ok());
    await page.keyboard.press('Enter');
    await expect(widget('Where we sell')).toBeVisible();
    await saved;

    await page.reload();
    await expect(page.locator('main img')).toHaveCount(2);
    await expect(page.locator('main').getByText('135', { exact: true })).toBeVisible();
    await page.locator('main').getByText('Where we sell').click();
    await expect(days.getByRole('list', { name: 'Notes' })).toHaveText('1 Feb 5, 2024 New prices');
});

test('pointing at a field in the editor shows what is in it, and the card goes again', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Try it without an account' }).click();
    await expect(page.getByText('Start with some data')).toBeVisible();
    await upload(page, ORDERS);
    await page.getByRole('button', { name: 'Create this page' }).click();
    await page.keyboard.press('Control+k');
    await page.getByRole('dialog').getByText('New widget').click();

    const editor = page.getByRole('dialog', { name: 'New widget' });
    const category = page.getByText('Category in orders');
    await editor.getByText('Region', { exact: true }).hover();
    await expect(category).toBeVisible();
    await expect(page.getByText('No empty cells')).toBeVisible();

    // A click focuses the field too. That once left a card nothing could close.
    await editor.getByLabel('Select Region', { exact: true }).click();
    await editor.getByText('Sales', { exact: true }).hover();
    await expect(page.getByText('Number in orders')).toBeVisible();
    await expect(category).toHaveCount(0);
    await editor.getByRole('heading', { name: 'New widget' }).hover();
    await expect(page.getByText('No empty cells')).toHaveCount(0);
    expect(problems).toEqual([]);
});

test('help goes past the parts of a screen one by one, on every screen, and gives the focus back', async ({ page }) => {
    await signUp(page);
    await upload(page, csv('visits.csv', 'Day,Region,Sales\n2024-01-05,East,10\n2024-02-05,East,30\n2024-03-30,West,5\n2024-03-30,North,90\n'));
    await page.getByRole('button', { name: 'Create this page' }).click();
    const help = page.getByRole('dialog');
    const mark = page.locator('[data-help-mark]');
    /** Walks to the end and says what was explained. The card never lies over the part it is about. */
    const walk = async () => {
        const titles: string[] = [];
        const count = Number((await help.getByText(/^1 of \d+$/).innerText()).split(' ').pop());
        for (let step = 1; step <= count; step++) {
            await expect(help.getByText(`${step} of ${count}`)).toBeVisible();
            titles.push(await help.getByRole('heading').innerText());
            const [a, b] = [(await help.boundingBox())!, (await mark.boundingBox())!];
            expect(a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height, titles.at(-1)).toBe(false);
            if (step < count) await page.keyboard.press('ArrowRight');
        }
        await page.keyboard.press('Escape');
        await expect(help).toHaveCount(0);
        return titles;
    };

    await test.step('from the page mode menu, with the buttons and the arrow keys', async () => {
        const mode = page.getByRole('button', { name: 'Change page mode' });
        await mode.click();
        await page.getByText('Help mode').click();
        await expect(page.getByRole('dialog', { name: 'Page filters' })).toBeFocused();
        await help.getByRole('button', { name: 'Next' }).click();
        await expect(help.getByRole('heading')).toHaveText('Filter with a click');
        await page.keyboard.press('ArrowLeft');
        await expect(help.getByRole('heading')).toHaveText('Page filters');
        await expect(help.getByRole('button', { name: 'Back' })).toHaveCount(0);
        await expect(help.getByRole('button', { name: 'Next' })).toBeFocused();
        expect(await walk()).toEqual(['Page filters', 'Filter with a click', 'Another chart', 'Widget menu', 'Why did it change?', 'Change the page', 'Saved views',
            'Share and export', 'Search', 'Undo', 'Data', 'Find what changed', 'Predict', 'Stories', 'Help']);
        await expect(mode).toBeFocused();
    });

    await test.step('from the sidebar on the other screens', async () => {
        const button = page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Help' });
        for (const [screen, first] of [['All pages', 'All pages'], ['Data', 'Add data'], ['Clean', 'Source'], ['Join', 'Joins'], ['Browse', 'Dataset'], ['Find what changed', 'Dataset'], ['Predict', 'Pick a question'], ['Stories', 'New story']]) {
            await open(page, screen);
            await expect(page.getByRole('main').getByText('Loading...')).toHaveCount(0);
            await button.click();
            await expect(help.getByRole('heading')).toHaveText(first);
            await walk();
            await expect(button).toBeFocused();
        }
    });

    await test.step('from the search, and on a phone', async () => {
        await page.keyboard.press('Control+k');
        await page.getByPlaceholder('Type a command or search...').fill('each part of this screen');
        await page.keyboard.press('Enter');
        await expect(help.getByRole('heading')).toHaveText('New story');
        await page.keyboard.press('Escape');

        await page.setViewportSize({ width: 390, height: 844 });
        const menu = page.getByRole('button', { name: 'Open sidebar' });
        await menu.click();
        await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'visits', exact: true }).click();
        await menu.click();
        await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Help' }).click();
        const titles = await walk();
        expect(titles.at(-1)).toBe('Menu');
        expect(titles).not.toContain('Undo');
        await expect(menu).toBeFocused();
    });
});

for (const who of ['a guest', 'an account']) test(`Predict answers ${who} at once, and keeps the answer that is saved until it is deleted`, async ({ page }) => {
    if (who === 'an account') await signUp(page);
    else {
        await page.goto('/');
        await page.getByRole('button', { name: 'Try it without an account' }).click();
        await expect(page.getByText('Start with some data')).toBeVisible();
    }
    const lines = Array.from({ length: 60 }, (_v, i) => `2024-${String((i % 12) + 1).padStart(2, '0')}-10,${i % 2 ? 'Lamp' : 'Desk'},${i % 7},${100 + (i % 12) * 20 + (i % 7) * 3}`);
    await upload(page, csv('sales.csv', `Date,Product,Visits,Sales\n${lines.join('\n')}\n`));
    await page.getByRole('button', { name: 'Create this page' }).click();
    await open(page, 'Predict');

    // A question, a field and an answer are there before anything is clicked
    const main = page.getByRole('main');
    await expect(page.getByRole('radio', { name: 'What comes next?' })).toBeChecked();
    await expect(page.getByRole('radio', { name: 'Which of two outcomes?' })).toBeEnabled();
    await expect(page.getByLabel('Which number?')).toHaveText(/Sales$/);
    await expect(main.getByRole('heading', { name: /Sales is likely to be about .* in Jan 2025/ })).toBeVisible();
    await page.getByRole('button', { name: 'Save answer' }).click();
    await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeDisabled();

    await page.getByRole('radio', { name: 'What explains a number?' }).check();
    await expect(main.getByRole('heading', { name: /An estimate of Sales from these fields is usually off by/ })).toBeVisible();
    for (const field of ['Product', 'Visits']) await page.getByLabel(field, { exact: true }).first().uncheck();
    await expect(page.getByText('Tick at least one field')).toBeVisible();

    // A saved answer opens next to the question, and closes again
    await page.getByRole('complementary', { name: 'Saved answers' }).getByRole('button', { name: /^Sales/ }).click();
    await expect(main.getByRole('heading', { name: /in Jan 2025/ })).toBeVisible();
    await page.getByText('How this was worked out').click();
    await expect(page.getByText('Time series forecast', { exact: true }).last()).toBeVisible();
    await page.getByRole('button', { name: 'Close saved answer' }).click();
    await expect(page.getByText('Tick at least one field')).toBeVisible();

    // Deleting can be taken back, and is still done after a reload
    const remove = page.getByRole('button', { name: 'Delete saved answer: What comes next? Sales' });
    await remove.click();
    await expect(remove).toHaveCount(0);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(remove).toBeVisible();
    await page.waitForTimeout(1500);
    await page.reload();
    await open(page, 'Predict');
    await remove.click();
    await page.waitForTimeout(1500);
    await page.reload();
    await open(page, 'Predict');
    await expect(page.getByRole('button', { name: 'Save answer' })).toBeEnabled();
    await expect(remove).toHaveCount(0);
});

test('keys go to what has the focus, and choosing what is chosen changes nothing', async ({ page }) => {
    await signUp(page);
    await upload(page, ORDERS);

    await test.step('Escape closes the suggestions of a formula, not its window', async () => {
        await open(page, 'Clean');
        await open(page, 'Calculated field');
        const formula = page.getByRole('textbox', { name: 'Formula' });
        await formula.fill('[Re');
        const suggestion = page.getByRole('dialog').getByText('Region', { exact: true });
        await expect(suggestion).toHaveCount(2); // in the list of fields too
        await page.keyboard.press('Escape');
        await expect(suggestion).toHaveCount(1);
        await expect(formula).toHaveValue('[Re');
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toBeHidden();
    });

    await test.step('a column menu opens at its button, also from the keyboard', async () => {
        const button = page.getByRole('button', { name: 'Options for Region column' });
        await button.focus();
        await page.keyboard.press('Enter');
        const menu = page.getByRole('menu', { name: 'Options for Region' });
        await expect(menu).toBeVisible();
        const [from, to] = [(await button.boundingBox())!, (await menu.boundingBox())!];
        expect(Math.abs(to.y - from.y - from.height)).toBeLessThan(12);
        await page.keyboard.press('Escape');
        await expect(button).toBeFocused();
    });

    await test.step('a letter on a closed list jumps to an option, and starts no shortcut', async () => {
        await page.getByRole('button', { name: /^My workspace/ }).click();
        await choose(page, 'Settings');
        await page.getByRole('button', { name: 'Defaults', exact: true }).click();
        const list = page.getByRole('combobox', { name: 'Default chart type' });
        await list.focus();
        await page.keyboard.press('Shift+N');
        await page.keyboard.press('/');
        await page.waitForTimeout(300);
        await expect(page.getByRole('dialog')).toHaveCount(0);
    });

    await test.step('the theme that is on stays on', async () => {
        await page.getByRole('button', { name: /^My workspace/ }).click();
        const light = page.getByRole('menuitemradio', { name: 'Light mode' });
        await expect(light).toBeChecked();
        await light.click();
        await page.waitForTimeout(300);
        await expect(light).toBeChecked();
        await page.getByRole('menuitemradio', { name: 'Dark mode' }).click();
        await expect(page.getByRole('menuitemradio', { name: 'Dark mode' })).toBeChecked();
    });
});

test('a page filter can be changed with the keyboard alone', async ({ page }) => {
    await signUp(page);
    await upload(page, ORDERS);
    await page.getByRole('button', { name: 'Create this page' }).click();
    const dialog = page.getByRole('dialog', { name: 'Page filters' });
    const card = dialog.getByRole('button', { name: /^Region/ });

    await page.getByRole('button', { name: 'Page filters' }).click();
    await dialog.getByRole('button', { name: 'Region', exact: true }).press('Enter');
    await expect(card).toBeFocused();
    await dialog.getByRole('checkbox', { name: 'East' }).press('Space');
    await dialog.getByRole('button', { name: 'Apply filters' }).press('Enter');

    await page.getByRole('button', { name: /Page filters/ }).first().click();
    await expect(card).toHaveAttribute('aria-expanded', 'false');
    await card.press('Enter');
    await expect(dialog.getByRole('checkbox', { name: 'East' })).toBeChecked();
});

test.describe('on a phone, with many columns', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test('the menu holds the focus, and a formula can be read while it is written', async ({ page }) => {
        await signUp(page);
        await upload(page, csv('wide.csv', `${Array.from({ length: 16 }, (_, i) => `Column ${i + 1}`).join(',')}\n${Array.from({ length: 16 }, (_, i) => i).join(',')}\n`));

        const opener = page.getByRole('button', { name: 'Open sidebar' });
        await opener.press('Enter');
        const menu = page.getByRole('dialog', { name: 'Menu' });
        await expect(menu).toBeVisible();
        for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
        await expect(menu.locator(':focus')).toHaveCount(1);
        await page.keyboard.press('Escape');
        await expect(opener).toBeFocused();

        await open(page, 'Clean');
        await page.getByRole('button', { name: 'Steps and fields' }).click();
        await page.getByRole('button', { name: 'Calculated field' }).click();
        expect((await page.getByRole('textbox', { name: 'Formula' }).boundingBox())!.height).toBeGreaterThan(80);
    });
});
