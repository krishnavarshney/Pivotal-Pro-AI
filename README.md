<div align="center">

<img src="public/favicon.svg" width="64" alt="">

# Pivotal Pro AI

**Your spreadsheet, explained.**

Upload a file. Get a page of charts. See what changed, and where.

![React 19](https://img.shields.io/badge/React-19-0f6b4f?style=flat-square&logo=react&logoColor=white)
![TypeScript 5](https://img.shields.io/badge/TypeScript-5-0f6b4f?style=flat-square&logo=typescript&logoColor=white)
![NestJS 11](https://img.shields.io/badge/NestJS-11-0f6b4f?style=flat-square&logo=nestjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-0f6b4f?style=flat-square&logo=postgresql&logoColor=white)

[Website](https://krishnavarshney.github.io/Pivotal-Pro-AI/) · [Quick start](#quick-start) · [Features](#features) · [Publish it for free](#publish-it-for-free) · [Known limits](#known-limits)

<a href="brag-output/brag.mp4"><img src="docs/images/film.gif" width="100%" alt="Short film: coffee sales crash in December, the file is uploaded, a click filters the page, and the app names the South region as the reason"></a>

<sub><a href="brag-output/brag.mp4">Watch the full film with sound</a> (46 seconds)</sub>

</div>

## Why

You have a spreadsheet and a question. You do not have a data team, and you do not want to set up a data warehouse to learn why December was bad.

Pivotal Pro AI is for one person or a small group. It goes from file to charts, says what changed and which group moved most, and lets you present the answer. The charts, findings and forecasts are calculated from your rows, in your browser. None of it needs an AI key.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/dashboard-dark.png">
  <img src="docs/images/dashboard.png" alt="A page made from a coffee sales file: two number cards with the change in December, revenue by month, revenue by channel and units by region">
</picture>

## Features

### Click a bar, the whole page follows

Click South and every other chart shows South only. The chart you clicked keeps all its bars, so you still see the comparison. Click again to undo.

![South is selected, and the cards and charts show only South](docs/images/click-to-filter.png)

### Find what changed

Big changes, groups that make up much of a total, unusual values and numbers that move together. Each finding comes with its numbers and can become a chart.

![A list of findings. The second says revenue fell 36% and that South fell most, from 19,436 to 3,633](docs/images/find-what-changed.png)

### 18 chart types

Bar, line, area, pie, scatter, bubble, radar, gauge, heatmap, funnel, treemap, dual axis, box plot, Sankey, slope, calendar, ridgeline and waffle. Plus pivot tables, number cards and filter controls.

![Twelve charts made from the same file](docs/images/charts.png)

### And the rest of the work

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/pivot.png" alt="Pivot table by region, product and channel"><br><b>Pivot tables</b><br>Rows, columns, subtotals and grand totals. Open and close groups.</td>
<td width="50%" valign="top"><img src="docs/images/join.png" alt="Two files joined on Region"><br><b>Joins</b><br>Connect two files by a column. Repeated rows do not inflate your totals.</td>
</tr>
<tr>
<td valign="top"><img src="docs/images/map-values.png" alt="Products sorted into the groups Hot and Iced"><br><b>Clean and map</b><br>Clean columns, take out rows that do not belong, add calculated fields, sort values into your own groups.</td>
<td valign="top"><img src="docs/images/forecast.png" alt="Revenue with a three month forecast"><br><b>Predict</b><br>Forecasts, linear and logistic regression, what-if sliders. Tested on rows the model has not seen.</td>
</tr>
<tr>
<td valign="top"><img src="docs/images/story.png" alt="A slide called South is the reason, with a chart"><br><b>Stories</b><br>Slides with your charts on them. Present in the browser, or save as PowerPoint with charts you can edit there.</td>
<td valign="top" align="center"><img src="docs/images/phone.png" width="200" alt="The same page on a phone"><br><b>On your phone</b><br>Pages work on small screens, in light and dark.</td>
</tr>
</table>

### Next month, the same page

Give a source its newer file. It adds the new rows or replaces the old ones, skips rows you already have, and your pages stay as they are. Then it says what is new, and one click takes it back.

### Why did it change?

Pick "Explain the change" on a number or a month. It splits the difference by every category and shows which group moved most, then goes one level deeper. No AI.

### Share a page

A link opens a copy of the page for anyone, without an account. They can filter it and change nothing. You see first which columns go along. The link ends on its date, or when you stop it.

**Try it without an account.** The trial keeps its work in the browser and sends none of it anywhere. An account takes over what you made.

### Keep it, move it

Save the filters of a page as a view and go back to it with one click. Views and whole pages export to a file and open in another account. A backup holds everything: pages, views, data, cleaning steps and stories. Keys are never in it.

**Also included:** Google Sheets by link, month columns turned into rows, totals per group in formulas, notes and colours on a chart, running totals, change from the month or year before, moving averages and ranks, goals on charts and cards, colour rules in tables, cleaning suggestions with before and after, Excel files with real numbers, dates and subtotals, CSV, Excel and JSON APIs as sources, a summary after every upload, page templates that say how many charts fit your data, comments, PDF export, and three themes or your own colours.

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
- Excel files leave the app without bold headers or cell colours. The free version of the library cannot write them.
- In PowerPoint, bar, line, area and pie charts can be edited. Other chart types, and charts with a goal line, are pictures.
- A shared page is a copy, up to 3 MB compressed. It holds every row of the columns it uses, also rows that a filter hides. Fields made with a formula arrive as plain values.
- The trial lives in one browser. Clearing the browser's data deletes it. Connected addresses and AI need an account.

## Read more

| | |
| --- | --- |
| [AGENTS.md](AGENTS.md) | How the code is organised and its rules |
| [DECISIONS.md](DECISIONS.md) | Why it is built this way |
| [WORKFLOWS.md](WORKFLOWS.md) | How to make a change |
| [PRODUCT.md](PRODUCT.md) | Who it is for, and what it will not do |

## Licence

Free for personal use. No open-source licence has been chosen yet.
