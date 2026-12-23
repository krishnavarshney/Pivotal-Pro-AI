# Pivotal Pro AI

Upload a spreadsheet, build charts and pivot tables from it, and arrange them into pages and stories. Free to run for yourself or a small group.

The sidebar has four groups: Pages, Data, Analyze (Find what changed, Predict, Ask AI) and Present (Stories). Data is one screen with four tabs: Sources, Clean, Join and Browse.

- **Data:** CSV, Excel and JSON APIs. Clean columns, add calculated fields, join files. After an upload, a summary shows rows, dates, empty cells and odd columns, and suggests a page of charts.
- **Pages:** 15 chart types and pivot tables, page filters, cross-filtering, comments, bookmarks and PDF export. KPI cards show the change against the last period. Templates say how many of their charts fit your data.
- **Find what changed:** big changes, groups that hold much of a total or are below 0, unusual values and numbers that move together. No AI key needed.
- **Predict:** linear and logistic regression, forecasts and what-if sliders. These run in your browser and need no AI key.
- **Themes:** Pivotal Pro, Graphite and Executive, each light or dark, or your own colours.
- **AI (optional):** chat, suggested charts and summaries with your own Gemini, OpenAI or Anthropic key, with a key the site provides, or with Ollama on your own computer. Until one of these is set up, the app shows "Connect AI" instead of its AI buttons.

## Run it on your computer

With Docker:

```bash
cp .env.example .env      # then fill in JWT_SECRET
docker compose up --build # http://localhost:3000
```

For development you need Node 22 and Postgres:

```bash
npm install
cp .env.example backend/.env   # then fill in JWT_SECRET
npm run migrate -w backend
npm run dev                    # http://localhost:5173
```

## Publish it for free

1. Create a free Postgres database on [Neon](https://neon.com) and copy its connection string.
2. On [Render](https://render.com), choose New, Blueprint, and pick this repository. It reads `render.yaml`.
3. Paste the connection string when Render asks for `DATABASE_URL`.
4. Sign up in your new app, then make yourself admin. Run this on your computer: `DATABASE_URL="..." npm run make-admin -- you@example.com`

What free means in practice:

- The site sleeps after 15 minutes without visitors. The next visit takes about a minute.
- Neon's free database holds 1 GB. Each account may use 25 MB for its data, pages, stories and settings together (as stored, compressed), so about 40 full accounts fit. An admin can close sign-ups.
- Do not use Render's own free Postgres. It is deleted after 30 days.
- Leave `GEMINI_API_KEY` empty unless you want to pay for everyone's AI use.

## Check a change

```bash
npm run typecheck && npm run lint && npm test
npm run test:e2e       # API tests. Empties the database in DATABASE_URL, so give it a separate one.
npm run build && npm run test:journey   # a real browser going through the app
```

## Known limits

- Files up to 10 MB compressed, which is roughly 1 million small rows. All rows are held in the browser's memory.
- Dates cannot be grouped by week.
- Joining tables needs dragging, so it probably does not work on phones.
- Excel files are read with `xlsx` 0.18.5, the last version on npm, which has two known security flaws. A crafted file could affect the browser tab of the person opening it, not the server.
- Changing a password does not sign out other devices. They stay signed in for up to 7 days.
- There is no password reset by email. An admin cannot recover a password either.

[AGENTS.md](AGENTS.md) explains the code.
