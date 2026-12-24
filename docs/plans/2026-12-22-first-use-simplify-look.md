# First use, Simplify, Look

**Goal:** Finish steps 2 to 4 of the frontend review: make the first session useful without an AI key, cut the app down to what people need, and remove decoration.

**Spec:** the "Review items" section below, copied from the review the owner approved. It outranks the task text.

**Stack:** React 18, TypeScript, Tailwind, framer-motion, lodash, lucide-react, ECharts in `src/`. NestJS and Prisma in `backend/`. Tests: vitest (`npx vitest run`), Playwright journeys in `e2e/`, backend jest.

## Review items

- 3. Phone editor broken. AI box sits under Cancel, title wraps, preview empty until you find "Fields". Fix: steps Fields, Chart, Preview, with Save at the bottom.
- 4. AI buttons lead nowhere without a key. Fix: no key = show "Connect AI" once, hide the other AI buttons. Real local insights (outliers, top movers) need no key and are the better default.
- 6. KPI cards say nothing. Add change against the last period, a sparkline, "15.9K" with the exact value on hover. A loss gets a sign plus colour. Drop "SUM(Sales)", the title already says it.
- Upload summary: rows, date range, empty cells, odd columns. Then suggested charts, made locally.
- 7. Navigation too wide. Group: Pages / Data / Analyze / Present. Data = one screen with tabs: Sources, Clean, Join, Browse.
- 8. Widget menu has 12 items. Show Edit, Focus, Duplicate, Delete. Put the analysis items under "Analyze".
- 9. Names drift. Pick one each: "Add data", "New page". "Experience Changer" becomes "Theme". "Discover Hidden Insights" becomes "Find what changed".
- 11. Templates half-empty: 6 categories with 1 item each. Remove the sidebar. Sort by "fits your data: 7 of 7 charts".
- 12. Looks like every AI dashboard: borders and cards everywhere. Remove the sidebar and filter card frames. Let data be the only thing framed.
- 13 and 14. One brand colour outside purple and a lighter dark chart palette. Already done, must not regress.
- 15. Dead motion and decoration: wiggle icon wrappers, glow on AI inputs, gradient AI button. Delete.
- 16. Themes: many to 3.

## Global Constraints

- Work only in `/home/user/Pivotal-Pro-AI`, on branch `claude/wizardly-ritchie-ladclf`. Commit there. Do not push, do not open pull requests, do not touch `/home/user/Pivotal-Pro-AI-backend`.
- End every commit message with these two lines and put no other tool or model name in the repository:
  `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_012BesGwDFjwaQf4qK9dnXyA`
- Smallest change that fully solves the task. Delete code that becomes unused: files, exports, props, types, CSS. No new dependencies.
- Words people see: plain, short, sentence case, no em dashes, no buzzwords, no exclamation marks. "Categories" and "Numbers", never "Dimensions" and "Measures".
- Never show an invented number. When something cannot be calculated honestly, leave it out.
- Accessibility must not regress: every icon button has a name, text contrast is at least 4.5:1, no colour-only meaning, anything on top of the page closes through `useEscape` in `src/hooks/useLayer.ts`. Every screen works at 390 px wide without sideways scrolling.
- Colours come from theme tokens (`text-muted-foreground`, `bg-card`), not from fixed hex values. Brand is deep green, data starts blue, never purple.
- Match on a field's `name`. Show `simpleName`.
- Saved workspaces from before this work must still open. Do not rename stored keys, field types, chart types or view ids that are saved.
- Comments explain why, in one or two lines, only where the code cannot.
- Before committing: `npx tsc --noEmit` and `npx vitest run` pass. Run independent checks in parallel. No script of yours runs longer than about a minute.
- To look at the app: `S=/tmp/claude-0/s/093082267838/scratchpad; bash $S/build.sh; bash $S/restart.sh` builds and serves on port 3100, with Postgres already running. `$S/lib.cjs` has Playwright helpers (`start`, `signup`, `upload`, `add`, `shot` into `$S/shots`), and `$S/v.cjs` is an example. Look at your own screenshots with the Read tool, desktop 1440x900 and phone 390x844. Put scratch files in `$S`, never in the repository. Stop the server when done: `kill $(cat $S/server.pid)`.
- Journeys: `DATABASE_URL=postgresql://pivotal:pivotal@localhost:5432/pivotal_test JWT_SECRET=$(head -c 32 /dev/urandom | base64) npx playwright test --trace off` after a build. A task that changes words or steps that `e2e/journey.spec.ts` uses updates that file and runs it.

## Task 1: AI only where it works

**Files:** `backend/src/ai/ai.service.ts`, `backend/test/app.e2e-spec.ts`, `src/services/aiProvider.ts`, `src/utils/types.ts`, `src/contexts/DashboardProvider.tsx`, `src/hooks/dashboard/useDashboardAI.ts`, and the components listed below.

**Produces:** `isAiReady: boolean` on the dashboard context. `setView('settings', { tab: 'ai' })` opens the AI tab of Settings.

1. `GET /api/ai/config` and the `PUT` answer gain `sharedProviders: string[]`: providers that have a key paid by the site, using the same rule as `resolveKey` (enabled `Provider` row with a key, or the server's Gemini key). It is computed, never stored: drop it from what `updateConfig` saves. Add a test in `backend/test/app.e2e-spec.ts` next to the existing config test. No key may appear in the answer.
2. Add `sharedProviders?: string[]` to `AIConfig`. In `aiProvider.ts` export `isAiReady(config: AIConfig | null): boolean`: the active provider is enabled, a model is chosen, and it is Ollama, or has an `apiKey`, or is in `sharedProviders`. Unit test it.
3. When AI is not ready, these are not rendered at all: `NlpFilterBar` in `GlobalFilterShelf`, `AiPromptBar` in the widget editor, "Let AI suggest a dashboard" in `GettingStartedView`, the AI items in the menu of `Widget.tsx` (Discuss with AI, AI Summary, Anomaly Detection, Key Influencers, Clustering; What-If Analysis is a local model and stays), "Discuss with AI" in `BulkActionsBar`, every "Generate with AI" in `DataStoryView` and the generate annotation button, the formula generator in `AddFieldModal`, the AI tab in `FocusWidgetModal` (Data becomes the first tab), "Get AI Suggestions" in `DataStudioView`.
4. "Connect AI" appears once: the sidebar item "Chat with AI" becomes "Connect AI" when AI is not ready and opens Settings on the AI tab. Leave `InsightHubView` alone, Task 4 rewrites it.
5. The `if (!aiConfig)` guards in `useDashboardAI.ts` stay as a safety net but use one message: "Connect AI in Settings first."

## Task 2: The widget editor on a phone

**Files:** `src/components/modals/WidgetEditorModal.tsx`, `src/components/ui/Dialog.tsx` only if needed, `e2e/journey.spec.ts`.

**Consumes:** `isAiReady`.

1. Below 1024 px the editor fills the screen. Header: the title on one line and a named close button that does what Cancel does, including the discard question.
2. Under it three steps as real tabs (`role="tablist"`, arrow keys, `aria-selected`): "Fields", "Chart", "Preview". They replace the two side sheets. Fields shows `FieldsPanel`, with `AiPromptBar` above it only when AI is ready. Chart shows `ConfigurationPanel`. Preview shows `LivePreviewPanel`. It opens on Fields for a new widget and on Preview for an existing one. An empty Preview tells people to pick fields first.
3. A bar at the bottom that never scrolls away: "Next: Chart" or "Next: Preview" (not on Preview) and "Save widget", at least 44 px high.
4. A section widget (`displayMode === 'section'`) or control has no steps, only its settings and Save.
5. Desktop keeps its three columns. Without AI its header has no empty middle column.
6. Delete "Loading editor..." and its 100 ms wait if the editor works without it.
7. The button says "Save widget" everywhere, so update the tours and the journey. Add a journey at 390x844: upload, create a widget with two fields through the three steps, save, and see it on the page.

## Task 3: KPI cards that say something

**Files:** create `src/utils/dataProcessing/trend.ts` and `src/components/common/KpiCard.tsx` (moved out of `DataProcessor.tsx`). Modify `widgetProcessor.ts`, `types.ts`, `formatting.ts`, `DataProcessor.tsx`, `ConfigurationPanel.tsx`, `engine.test.ts`, `src/styles.css` if needed.

**Produces:**
```ts
export interface Trend {
    grain: DateGrain;
    points: { period: string; value: number | null }[];   // complete periods only, oldest first, gaps filled
    current: { period: string; value: number };
    previous: { period: string; value: number };
    /** (current - previous) / |previous|, or null when previous is 0 */
    change: number | null;
}
export const findTrend = (rows: Row[], dateField: string, value: Pill): Trend | null
export const isRiseGood = (name: string): boolean    // false for cost, expense, spend, refund, return, churn, defect, error, delay, complaint
export const formatCompact = (value, format?, aggregation?): string   // in formatting.ts
```
1. `findTrend` groups the rows with `suggestGrain`, `toPeriod` and `fillPeriods` and aggregates like charts do: an empty period is 0 for sum and count, null for the rest. It needs two complete periods next to each other whose value is known, otherwise null. Percent of total has no trend.
2. The last period only counts when it is complete, because half a month against a full month looks like a crash. It is complete when its last date lies at least as far into the period as is usual: compare the day offset of the last date in it with the median of that offset over earlier periods that have rows, minus 2 days. This also works for data dated on the first of each month. Day, hour and minute periods always count. An incomplete last period is left out of `points`.
3. `ProcessedData` of type `kpi` gains `trend?: Trend`. Only the KPI branch of `processWidgetData` calculates it, after filters. The date field is `widget.kpiSettings?.dateField`: a field name, `'none'` for no comparison, or undefined for automatic. Automatic needs to know which fields are dates, so `processWidgetData` gains a last optional parameter `dateFields: string[] = []` and uses the first one present in the rows. `DataProcessor` passes the date fields of the widget's dataset. Extend `kpiSettings` with `dateField?: string` and `riseIs?: 'good' | 'bad' | 'neutral'`, make its old fields optional or delete them if nothing uses them, and remove `secondaryValue` if nothing sets it.
4. `formatCompact`: from 10,000 up shows `15.9K`, `1.2M`, `3.4B` with at most one decimal, below that the normal format. Prefix and suffix are kept. A chosen `decimalPlaces` or percent of total means the normal format.
5. `KpiCard`: the compact number, large. Its exact value is in `title` and in the text for screen readers. A negative value uses the destructive colour as well as its minus sign. Below it one line such as "▼ 20.3% in Sep 2017" with a `title` like "Sep 2017: 1,234. Aug 2017: 1,548." When `change` is null say "Up from 0 in Sep 2017", and when nothing changed say "No change in Sep 2017". Green when the change is good, red when bad, muted when neutral. `riseIs` wins over `isRiseGood(simpleName)`. Below that a sparkline as plain SVG, straight lines, with a dot on the last point, hidden from screen readers, shown from three points and only when the card is tall enough (container query). No "SUM(Sales)" label. Text must fit a card of 4 columns by 4 rows (about 150 by 98 px of content).
6. In the editor, a KPI shows on its Settings tab "Compare over" (Automatic, None, each date field) and "A rise is" (Automatic, Good, Bad, Neutral).
7. Tests first for: change between two months, an incomplete last month left out, data dated on the first of each month, an empty month as 0 for sum, change from 0, null for one period, and `formatCompact`.

## Task 4: Insights without a key

**Files:** create `src/utils/insights.ts` and `src/utils/insights.test.ts`. Rewrite `src/views/InsightHubView.tsx`. Modify `types.ts`, `useDashboardAI.ts`, `DashboardProvider.tsx`.

**Consumes:** `findTrend`, `isRiseGood`, `isAiReady`.

**Produces:**
```ts
export const findInsights = (rows: Row[], fields: { dimensions: Field[]; measures: Field[] }): LocalInsight[]
export type LocalInsight = Pick<Insight, 'id' | 'title' | 'description' | 'type'> & { widget: WidgetState };  // id is stable for the same finding
export const isRate = (name: string): boolean      // price, rate, ratio, percent, discount, score, rating, age, temperature, margin %: average these, never add them up
openEditorWith(widget: WidgetState): void          // on the dashboard context
```
1. `findInsights` returns at most 8 findings, most useful first, from these checks:
   - Change: for each number, `findTrend` over the first date field. Report a change of at least 10 percent and name the category value that moved most in the same direction, when one explains at least a third of it.
   - Concentration: the largest value of a category with 3 to 50 values holds at least 40 percent of a total whose groups are all positive.
   - Loss: groups of a category whose total is below 0 while the overall number has both signs. Name the worst and how many there are.
   - Outliers: values more than 3 interquartile ranges outside the quartiles, with at least 20 rows and a range above 0. Say how many, the most extreme value, and its row's most telling category value.
   - Relation: two numbers with a correlation of at least 0.7 either way over at least 20 rows. Say "move together" or "move in opposite directions", never that one causes the other.
2. A sentence states its numbers, period and field, and nothing it did not calculate. No confidence score on local findings.
3. Speed: 100,000 rows and 10 fields under 500 ms. Calculate in `useMemo` for the active dataset.
4. `Insight` gains `widget?: WidgetState`. `InsightHubView` becomes a plain list titled "Find what changed" with `DatasetSelector`. It shows local findings at once, no button. Each has its title, sentence, "Make a chart" (opens the editor with its widget), Save and Dismiss, always visible. Tabs: "All" and "Saved". Saved or dismissed local findings are stored in `insights` by their id, so they keep their state after a reload. Earlier AI findings still show and still open in the editor through their prompt.
5. When AI is ready there is one secondary button, "Ask AI for more". When it is not, nothing about AI is on this screen.
6. When there is no data: say so and offer "Add data". When nothing stands out: say that plainly.
7. `openEditorWith` opens a filled editor for the active page, or the first page, or a new one, without leaving the screen. Saving then goes to that page. `saveEditingWidget` sets the page and view. Fix `inspectInsight` with it: today it always fails from this screen because opening the screen clears the active page.
8. Remove the confidence ring, gradient button, pro tip, glow and everything else that becomes unused.

## Task 5: A summary after every upload

**Files:** create `src/utils/dataSummary.ts`, `src/utils/dataSummary.test.ts`, `src/views/DataSummaryView.tsx`. Modify `MainView.tsx`, `DashboardProvider.tsx`, `types.ts`, `GettingStartedView.tsx`, `DataSourcesView.tsx`, `e2e/journey.spec.ts`.

**Consumes:** `isRate`, `suggestGrain`, KPI cards.

**Produces:**
```ts
export const summarize = (source: DataSource): { rows: number; columns: number; emptyCells: number; dates: { field: string; from: string; to: string }[]; notes: string[] }
export const suggestPage = (source: DataSource): Pick<DashboardPage, 'name' | 'widgets' | 'layouts'>
```
View id `'summary'`, opened with `setView('summary', { sourceId })`.

1. After a file, a sample or an API source is added, this screen opens instead of the templates. The success message "<file> is ready" stays.
2. Top: the name, then rows, columns, the date range of the first date field, and empty cells as a number with its percentage. One line of facts, not four cards.
3. "Worth a look": at most 5 notes, or "Nothing odd found". Notes for: columns that are completely empty; columns at least 20 percent empty, with the percentage; a column with one single value; a text column where at least 80 percent of the values are numbers, with an example of one that is not; dates kept as text because day and month cannot be told apart; exact duplicate rows with their count; number columns treated as categories because they are ids or years. Each links to the Clean screen for this source with one "Clean and edit" button for the whole list, not one per note.
4. "Suggested page": `suggestPage` makes up to 2 KPIs and up to 3 charts, drawn live with `DataProcessor` in the arrangement the page will have. Trend over the first date field, main number by its best category (2 to 12 values, else the 10 largest as a table), and a second number by another category. The main number is chosen by name (sales, revenue, amount, total, value, price times quantity is not invented) and otherwise is the first. Rates use the average. Without numbers, count rows by category. Layouts must exist for `lg` with no overlaps.
5. Buttons: "Create this page" (primary), "Use a template", "Start with an empty page". The preview cannot be clicked into.
6. `GettingStartedView` offers "Suggest charts from the data", which opens this screen for the active source. `DataSourcesView` rows get a "Summary" button.
7. 100,000 rows under 700 ms for `summarize` plus `suggestPage`. Update the journeys, and cover: upload, see the summary, create the page, see its charts.

## Task 6: One Data screen, four groups, one name each

**Files:** `Sidebar.tsx`, `ViewHeader.tsx`, `DataSourcesView.tsx`, `DataStudioView.tsx`, `DataModelerView.tsx`, `DataExplorerView.tsx`, `CommandPaletteModal.tsx`, `onboardingTours.ts`, `HelpOverlay.tsx`, `AppearanceSettings.tsx`, `DataStoryView.tsx`, `PredictiveStudioView.tsx`, `DashboardHomeView.tsx`, `DataProcessor.tsx`, `e2e/journey.spec.ts`, and any other file that shows one of the old names. Create `src/components/common/DataHeader.tsx`.

1. Sidebar groups and items: **Pages** (All pages, the pages, New page), **Data** (one item, "Data", active on all four data views and the summary), **Analyze** ("Find what changed", "Predict", and "Ask AI" or "Connect AI"), **Present** ("Stories"). Admins also see "Admin". The bottom button is "Add data". Nothing else. With one item a group needs no heading above a repeated word: choose what reads best.
2. `DataHeader` shows the title "Data", the tabs Sources, Clean, Join, Browse as links between the existing views (`datasources`, `studio`, `modeler`, `explorer`; the ids stay), and the controls of the current screen. Tabs that need data are disabled without it. Going from Clean to Browse keeps the source where that is possible. Remove the "Back", "Close" and "Close & Save" buttons on these screens.
3. Parameters move out of the sidebar to a button on the Clean tab, and stay in the command palette.
4. One name per thing, in every place it is shown: "Add data", "New page", "Find what changed", "Predict", "Stories", "Theme", Data with Sources, Clean, Join and Browse. "Dashboard" means nothing separate from a page: say "page". Leave code identifiers alone.
5. The command palette lists the same destinations with the same names, and Predict and Find what changed.
6. On a phone the four tabs fit at 390 px.

## Task 7: Short widget menu, templates that fit

**Files:** `Widget.tsx`, `TemplateLibraryView.tsx`, `templates.ts`, `templates.test.ts`, `constants.ts`, `types.ts`, `CreateTemplateModal.tsx`, `TemplatePreviewModal.tsx`, `FocusWidgetModal.tsx` if needed.

1. Widget menu, in this order: Edit, Focus, Duplicate, "Analyze" (opens a second level in the same popover with a Back item: What-if, Data lineage, and with AI ready Discuss with AI, Summary, Unusual values, What drives it, Groups), "Add to story", Delete. Keyboard and touch work, Escape closes it.
2. Templates: no category sidebar, no category filter, no sheet. A grid sorted by how well each fits the active data, then by name. Each card says "Fits your data: 7 of 7 charts", counted with `suggestMappings` and `fillTemplate`, so it is what people get. A guess that only fell back to any number column does not count as a fit. Without data the line is left out. "Blank" comes first. The user's own templates are included. Search only shows from 8 templates up.
3. Export `countFit(template, fields): { fits: number; total: number }` from `templates.ts`, with a test.
4. Ratings, downloads, difficulty, setup time, `includedWidgets`, tags and category are invented or unused: remove them from the data, types and screens, and stop asking for them when someone saves a page as a template. Saved user templates that still have those keys must open.

## Task 8: Frames and motion

**Files:** `MainView.tsx`, `src/components/ui/sidebar.tsx`, `Sidebar.tsx`, `DashboardView.tsx`, `DashboardHeader.tsx`, `GlobalFilterShelf.tsx`, `src/styles.css`, `Button.tsx`, `CommandPaletteModal.tsx`, `AnimatedStars.tsx`, `LoadingOverlay.tsx`, and every file with `icon-hover-anim`.

1. The sidebar is flat: no floating card, no radius, no shadow, one hairline on its right. The content uses the space this frees.
2. The filter bar loses its card. It is one quiet row under the header, with no separate frame. Groups of header buttons lose their boxes too. The only framed things on a page are the widgets.
3. Remove every `icon-hover-anim` wrapper (keep the icon) and its CSS, `animate-border-glow` and its CSS, the stars, bouncing dots, gradient text, hover lifts and hover scaling, and the spring on buttons. Motion that shows where something came from stays: dialogs, menus, the active marker in the sidebar.
4. Blur (`backdrop-blur`, glass) stays only behind dialogs. `glass-panel` and `glass-header` become solid surfaces.
5. Shadows only on things that float above the page.
6. Compare every main screen before and after, light and dark, desktop and phone.

## Task 9: Three themes

**Files:** `constants.ts`, `src/styles.css`, `AppearanceSettings.tsx`, `CommandPaletteModal.tsx`, `ThemeSwitcher.tsx`, `DashboardProvider.tsx` or wherever the theme is applied, `index.html` if it loads fonts, `DECISIONS.md`, `PRODUCT.md`, `README.md`, `MEMORY.md`, `AGENTS.md`.

1. Keep `pivotal-pro`, `graphite` and `executive`. Delete the other ten: definitions, CSS and fonts only they used.
2. Someone who saved a deleted theme gets `pivotal-pro` with their light or dark choice kept. Test this in a small pure function.
3. In all three themes, light and dark, text on background, muted text on card and background, button text on button, and primary text on card are at least 4.5:1. `$S/contrast.cjs` measures this. Adjust tokens where needed.
4. The command palette does not list a line for every theme and mode if three themes make that pointless: keep it short.
5. Bring the documents up to date with everything in this plan: the new names, KPI comparison and its rule for incomplete periods, local findings, the summary, three themes. Short and plain.
