# Next features

> **Status, 31 December 2026:** releases 2 and 3 are built: 2 and 5 to 12. Still open: 1, 3 and 4.

**Goal:** a stranger can try the app in ten seconds, a monthly user never rebuilds a page, and the answer can be sent to someone else.

Everything here keeps the promises in `PRODUCT.md`: no AI key needed, free hosting, no company databases, and no number we cannot stand behind.

Size: S is a small change, M touches several screens or the server, L changes how the app works inside.

## Release 1: people can use it and come back

### 1. Try it without an account (M)
- **Missing today:** the website ends in a Docker command, and the app asks for an account before it shows anything.
- **Build:** a "Try the app" button opens a ready coffee page. Your own file works too, and its rows stay in the browser. Signing up saves the page you made.
- **Done when:** a new visitor clicks one button and filters a chart, without typing anything.
- **Needs:** the app online on Render and Neon. The free server sleeps, so the trial must load as static files that never wait for it.

### 2. Update a file, keep the pages (M)
- **Missing today:** only connected web addresses can refresh. A new month of a CSV or Excel file means a new source and new charts.
- **Build:** "Replace file" and "Add rows" on every source. Columns are matched by name, cleaning steps run again, and a preview shows missing or new columns before anything is saved.
- **Done when:** last month's page shows the new month after one upload, and adding the same file twice warns about repeated rows.

### 3. Send a page by link (M)
- **Missing today:** nobody else can see a page. The only way out is a PDF or CSV export.
- **Build:** a read-only link that can be switched off and can expire. It stores the finished charts, not the rows.
- **Limit:** the first version has no click to filter, because that would hand every row to whoever has the link.
- **Done when:** the link opens on a phone without an account, and no response from the server contains a source row.

### 4. Password reset by email (S)
- **Missing today:** a forgotten password loses the account, even for an admin.
- **Build:** a one-time link that expires, and signing out other devices when the password changes.
- **Needs:** an email service with a free tier, chosen by the owner. Do this before inviting strangers.

## Release 2: it answers "why"

### 5. Explain this change (M)
- **Missing today:** "Find what changed" names the group that moved most, but does not show the whole sum.
- **Build:** click any rise or fall and get a step chart from the old value to the new one, by region, product or channel. Click a step to go one level deeper.
- **Example:** 42,190 to 26,905 is -15,285. South is -15,803 and the other regions together are +518.
- **Done when:** the steps always add up to the change, also with joined files. Averages and rates are left out until they can be split honestly.

### 6. What is new since last time (S, after 2 and 5)
- **Build:** after a file is updated, one short summary: rows added, totals that moved, new names, names that disappeared.
- **Done when:** every sentence links to a chart that shows it.

### 7. Goals (S)
- **Build:** a goal on a number card or chart, per month or in total, with a line on the chart and "82% of goal" on the card.
- **Done when:** filters say clearly whether the goal still applies to what is shown.

### 8. Quick calculations (M)
- **Missing today:** only "% of Grand Total" exists. Dates cannot be grouped by week.
- **Build:** running total, change from the previous period, change from last year, moving average and rank, from the field menu. Add weeks.
- **Done when:** a gap in the dates gives no wrong comparison, and an unfinished last period is marked.

## Release 3: less work, more trust

### 9. Cleaning suggestions (M)
- **Build:** find "South", "south " and "Soouth", repeated rows, numbers saved as text and mixed dates. Each comes as a suggestion with a before and after, and one click turns it into a normal cleaning step.
- **Done when:** nothing changes without a click, and every step can be undone.

### 10. Colour rules for tables (S)
- **Missing today:** `WidgetTable.tsx` already draws colour rules, but no screen lets you set one.
- **Build:** "Below 0 is red", "top 10% is green", and a colour scale, in the widget editor.
- **Done when:** colour is never the only sign, so rules also show a mark or bold text.

### 11. Excel and PowerPoint files (M)
- **Build:** tables to Excel with subtotals and number formats, stories to PowerPoint with sharp charts and editable text.
- **Also:** replace `xlsx` 0.18.5, which has two known security flaws, while working here.
- **Done when:** the totals in the Excel file match the screen.

### 12. Big files without freezing (L)
- **Missing today:** all calculations run on the same thread as the screen.
- **Build:** measure 100,000, 500,000 and 1 million rows first. Move only the slow parts to a web worker, a second thread in the browser.
- **Done when:** the page still scrolls and reacts to clicks while 1 million rows are calculated. If the measurements are already fine, skip it.

## Not now

- More chart types. There are 15 and most pages use four.
- Editing together at the same time. It needs a server that never sleeps.
- Links to company databases. `PRODUCT.md` rules it out.
- More AI. The AI that exists has never been tested with a real key.

## First, a small repair

`dataSummary.test.ts` fails when 100,000 rows take more than 700 ms. GitHub's machine took 727 ms after the website merge, although the app had not changed. The same check passed on the pull request, so it depends on the speed of the machine. Compare the time for 100,000 rows with the time for 10,000 on the same machine instead of using a fixed limit.
