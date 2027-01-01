<div align="center">

<img src="public/favicon.svg" width="64" alt="">

# Pivotal Pro AI

**Your spreadsheet, explained.**

Upload a file. Get a page of charts. See what changed, and where.

![React 19](https://img.shields.io/badge/React-19-2450e6?style=flat-square&logo=react&logoColor=white)
![TypeScript 5](https://img.shields.io/badge/TypeScript-5-2450e6?style=flat-square&logo=typescript&logoColor=white)
![NestJS 11](https://img.shields.io/badge/NestJS-11-2450e6?style=flat-square&logo=nestjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-2450e6?style=flat-square&logo=postgresql&logoColor=white)

[Website](https://krishnavarshney.github.io/Pivotal-Pro-AI/) · [Quick start](#quick-start) · [Features](#features) · [Publish it for free](#publish-it-for-free) · [Known limits](#known-limits)

<a href="brag-output/brag.mp4"><img src="docs/images/film.gif" width="100%" alt="Short film: coffee sales crash in December, the file is uploaded, a click filters the page, and the app names the South region as the reason"></a>

<sub><a href="brag-output/brag.mp4">Watch the film with sound</a> (1 minute) · <a href="brag-output/tour.mp4">See the app in use</a> (3 minutes)</sub>

</div>

## Why

You have a spreadsheet and a question. You do not have a data team, and you do not want to set up a data warehouse to learn why December was bad.

Pivotal Pro AI is for one person or a small group. It goes from file to charts, says what changed and which group moved most, and lets you present the answer. The charts, findings and forecasts are calculated from your rows, in your browser. None of it needs an AI key.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/dashboard-dark.png">
  <img src="docs/images/dashboard.png" alt="A page made from a coffee sales file: two number cards with the change in December, revenue by month and region, revenue by channel, units by region and revenue by product">
</picture>

This page came from one upload. The app reads the columns and picks charts that suit them: an area for months, a ring for shares, bars for a ranking, tiles for products.

## See it in use

<a href="brag-output/tour.mp4"><img src="docs/images/tour.gif" width="100%" alt="Screen recording: a click on South filters the page, then a new chart is built by ticking three fields and turned into a heatmap and a Sankey"></a>

<sub><a href="brag-output/tour.mp4">Watch the whole walkthrough with captions and music</a> (3 minutes): upload, filter, explain, build, clean, join, predict, present, share and update.</sub>

## Features

[Find the reason](#find-the-reason) · [Build](#build-your-own-charts) · [Bring and clean data](#bring-your-data-and-clean-it) · [Predict and present](#predict-and-present) · [Share and keep](#share-it-keep-it)

### Find the reason

**Click, and the whole page follows.** Click South and every other chart shows South only. Bars, slices, tiles and table rows all work. The chart you clicked keeps everything and fades the rest, so you still see the comparison. South keeps its color. Click again to undo.

![South is selected, and the cards and charts show only South](docs/images/click-to-filter.png)

**Explain the change.** Pick it on a number or a month. It splits the difference by every category, shows which group moved most, then goes one level deeper. No AI.

![Revenue went down by 15,285 from November to December. South is -15,803, the other three regions hardly moved](docs/images/explain.png)

**Find what changed.** It looks through the whole file for you: big changes, groups that make up much of a total, unusual values and numbers that move together. Each finding comes with its numbers and its chart, and can go on your page.

![A list of findings, each with a small chart. The second says revenue fell 36% and that South fell most, from 19,436 to 3,633](docs/images/find-what-changed.png)

### Build your own charts

**Tick the fields, and the chart builds itself.** Change its shape with one click. Running totals, change from the month or year before, moving averages, ranks and goals are in the same window.

![The chart editor. Product, Channel and Revenue are ticked, and a bar chart is ready](docs/images/editor.png)

**18 chart types.** Bar, line, area, pie, scatter, bubble, radar, gauge, heatmap, funnel, treemap, dual axis, box plot, Sankey, slope, calendar, ridgeline and waffle. Plus pivot tables, number cards and filter controls.

![Eighteen charts made from the same file](docs/images/charts.png)

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/pivot.png" alt="Pivot table by region, product and channel, with subtotals"><br><b>Pivot tables</b><br>Rows, columns, subtotals and grand totals. Open and close groups. Color rules for cells.</td>
<td width="50%" valign="top"><img src="docs/images/notes.png" alt="A note on December 2025 that says South fell 81%"><br><b>Notes and colors</b><br>Write down what happened, on the month where it happened. Give each name its own color.</td>
</tr>
</table>

### Bring your data, and clean it

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/add-data.png" alt="Add data: a file, a Google Sheet or a REST API"><br><b>Files, Google Sheets, web addresses</b><br>CSV, TSV, Excel and JSON. A shared Google Sheet by its link. A public API that answers with JSON or CSV, read page by page, and refreshed on a schedule while the app is open.</td>
<td width="50%" valign="top"><img src="docs/images/months-to-rows.png" alt="Twelve month columns become a date column and a value column"><br><b>Month columns into rows</b><br>Many spreadsheets have a column per month, and no chart can use that. The app spots it and turns them into rows with one click.</td>
</tr>
<tr>
<td valign="top"><img src="docs/images/map-values.png" alt="Products sorted into the groups Hot and Iced"><br><b>Clean, group, calculate</b><br>Cleaning suggestions with before and after. Sort values into your own groups. Write formulas, also with totals per group.</td>
<td valign="top"><img src="docs/images/join.png" alt="Two files joined on Region, with the number of rows that match"><br><b>Joins</b><br>Connect two files by a column. You see how many rows match before you trust the result, and repeated rows do not inflate your totals.</td>
</tr>
</table>

**Next month, the same page.** Give a source its newer file. It adds the new rows or replaces the old ones, skips rows you already have, and your pages stay as they are. Then it says what is new, and one click takes it back.

![After adding January: 215 more rows, revenue up from 423,639 to 465,582](docs/images/what-is-new.png)

### Predict and present

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/predict.png" alt="The question What explains a number? and its answer: an estimate of revenue is usually off by about 11.3, guessing the average by about 99.1"><br><b>Predict</b><br>Ask what comes next, what explains a number, or which of two outcomes to expect. The answer is a sentence with its usual error, next to that of a plain guess. In this file, the fields explain revenue well. A forecast is no better than a guess, and the app says so.</td>
<td width="50%" valign="top"><img src="docs/images/story.png" alt="A slide called South is the reason, with a chart"><br><b>Stories</b><br>Slides with your charts on them. Present in the browser, or save as PowerPoint with charts you can edit there.</td>
</tr>
</table>

### Share it, keep it

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/share.png" alt="The share window lists the columns that everyone with the link can get"><br><b>Share a page</b><br>A link opens a copy of the page for anyone, without an account. They can filter it and change nothing. You see first which columns go along. The link ends on its date, or when you stop it.</td>
<td width="50%" valign="top" align="center"><img src="docs/images/shared-phone.png" width="210" alt="The shared page on a phone"><br><b>On their phone</b><br>This is what they get. Your own pages work on a phone too.</td>
</tr>
<tr>
<td valign="top"><img src="docs/images/views.png" alt="The views menu with two saved views, Espresso Blend and Only South"><br><b>Views</b><br>Save the filters of a page and go back to them with one click. Export views to a file and import them elsewhere.</td>
<td valign="top"><img src="docs/images/all-pages.png" alt="All pages, each with a small picture of its real charts"><br><b>All your pages, and a backup</b><br>Each page shows a small picture of what is on it. Pages move between accounts as a file. One backup holds pages, views, data, cleaning steps and stories. Keys are never in it.</td>
</tr>
</table>

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/sign-in.png" alt="The sign-in page, with a button to try the app without an account"><br><b>Try it without an account</b><br>The trial keeps its work in the browser and sends none of it anywhere. An account takes over what you made.</td>
<td width="50%" valign="top"><img src="docs/images/help.png" alt="Help points at the menu of a chart and says how to find out why a number changed. Step 5 of 15"><br><b>Help on every screen</b><br>Click Help in the sidebar. It goes through the screen you are on, one step at a time.</td>
</tr>
</table>

**Also included:** Excel files with real numbers, dates and subtotals, PDF export, page templates that say how many charts fit your data, a summary after every upload, comments, light and dark, and three themes or your own colors.

**AI is optional.** Chat, suggested charts and written summaries work with your own Gemini, OpenAI or Anthropic key, or with Ollama on your own computer. Until one is set up, the app shows "Connect AI" instead of its AI buttons.

<sub>The coffee sales in the pictures are made-up sample data.</sub>

## Quick start

You need [Docker](https://docs.docker.com/get-docker/).

```bash
git clone https://github.com/krishnavarshney/Pivotal-Pro-AI.git
cd Pivotal-Pro-AI
cp .env.example .env        # then set JWT_SECRET, see below
docker compose up --build   # http://localhost:3000
```

`JWT_SECRET` signs the logins. `openssl rand -hex 32` makes a good one.

Choose "Try it without an account", or create one, and upload a file. No file at hand? Try [`coffee-orders.csv`](brag-output/work/coffee-orders.csv), the one in the pictures.

<details>
<summary><b>Run it for development</b> (Node 22 and Postgres)</summary>

```bash
npm install
cp .env.example backend/.env   # then fill in JWT_SECRET
npm run migrate -w backend
npm run dev                    # http://localhost:5173
```

Check a change:

```bash
npm run typecheck && npm run lint && npm test
npm run test:e2e       # API tests. Empties the database in DATABASE_URL, so give it a separate one.
npm run build && npm run test:journey   # a real browser going through the app
```

</details>

## Publish it for free

1. Create a free Postgres database on [Neon](https://neon.com) and copy its connection string.
2. On [Render](https://render.com), choose New, Blueprint, and pick this repository. It reads `render.yaml`.
3. Paste the connection string when Render asks for `DATABASE_URL`.
4. Sign up in your new app, then make yourself admin. Run this on your computer: `DATABASE_URL="..." npm run make-admin -- you@example.com`

What free means in practice:

- The site sleeps after 15 minutes without visitors. The next visit takes about a minute.
- Neon's free database holds 1 GB. Each account may use 25 MB for its data, pages, stories and settings together (as stored, compressed), so about 40 full accounts fit. An admin can close sign-ups.
- Do not use Render's own free Postgres. It is deleted after 30 days.
- Password links by email need a free [Brevo](https://www.brevo.com) account: set `BREVO_API_KEY` and `MAIL_FROM`. Without it, an admin makes the link under Settings, Admin.
- Leave `GEMINI_API_KEY` empty unless you want to pay for everyone's AI use.

## How it works

```mermaid
flowchart LR
  F[CSV, Excel, JSON API] --> B
  subgraph B[Your browser]
    E[Filters, pivots, joins, findings, models] --> C[Charts, tables, stories]
  end
  B <-->|save and load| S[One Node server: React app and NestJS API]
  S <--> P[(Postgres)]
```

- **The browser does the calculating.** Files over 5 MB and sources over 100,000 rows are read and checked in a worker, so the page keeps answering. 100,000 rows pivot in about 0.1 seconds, and the free server stays small.
- **One server, one database.** Nothing else to run.
- **Each account sees only its own data.** AI keys are stored encrypted and shown masked.

## Known limits

- Files up to 10 MB compressed, which is 500,000 to 1 million rows for most tables. All rows are held in the browser's memory.
- With 500,000 rows an upload takes about 5 seconds and a new page a few more. A click then answers in under a second.
- A connected address refreshes by hand, or every 15 minutes, hour or day while the app is open. Nothing runs when it is closed: a free server sleeps, and calculations are done in the browser.
- An address that sends its rows in pages is read to the end, up to 100 pages. When the app cannot get the rest, or the API counts more than it gives, the app says so.
- On a phone, sources are joined with a form. The canvas with the lines between them needs a larger screen.
- Excel files leave the app without bold headers or cell colors. The free version of the library cannot write them.
- In PowerPoint, bar, line, area and pie charts can be edited. Other chart types, and charts with a goal line, are pictures.
- A shared page is a copy, up to 3 MB compressed. It holds every row of the columns it uses, also rows that a filter hides. Fields made with a formula arrive as plain values.
- The trial lives in one browser. Clearing the browser's data deletes it. Connected addresses and AI need an account.

## Read more

| | |
| --- | --- |
| [AGENTS.md](AGENTS.md) | How the code is organized and its rules |
| [DECISIONS.md](DECISIONS.md) | Why it is built this way |
| [WORKFLOWS.md](WORKFLOWS.md) | How to make a change |
| [PRODUCT.md](PRODUCT.md) | Who it is for, and what it will not do |

## License

Free for personal use. No open-source license has been chosen yet.
