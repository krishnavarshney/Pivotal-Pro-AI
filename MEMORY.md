# Traps

- The content security policy allows `unsafe-eval` because calculated fields compile with `new Function`. Do not remove it without replacing the formula engine.
- `npm run test:e2e` truncates tables. Never point it at real data.
- `backend/dist` must be rebuilt after a backend change. The frontend's `dist/` is read on each request.
- A field's `name` includes its source id, `simpleName` is what people see. Match on `name`.
- Scatter and bubble charts keep X in `columns` and Y in `rows`. Change types through `switchChartType`, or the fields end up in the wrong place.
- ECharts draws on a canvas and cannot read CSS variables. Its colours are repeated in `EChartsComponent.tsx`, and custom theme colours reach charts through `chartSurface` in `theme.ts`.
- Changing `ENCRYPTION_KEY` makes stored AI keys and the keys of connected addresses unreadable. People then have to enter them again.
- `gemini-flash-latest` is the default model so that a retired version does not break AI. It has not been tested with a real key.
- Git history before the merge contains a `.env` with real-looking keys. Treat them as leaked.
- A grouped date is text such as `2016-03` or `2016-Q1`. Filters and drill steps store that text, and `periods.ts` matches it against full dates.
- Anything that opens on top of the page needs `useEscape` from `useLayer.ts`. A listener of its own closes two layers at once.
- A new theme needs an entry in `THEME_DEFINITIONS`, or `resolveTheme` turns it back into Pivotal Pro. In `styles.css` it only needs the colours it changes.
- Names on screen changed, saved ids did not: `insightHub` is "Find what changed", `studio` is Clean, `modeler` is Join, `explorer` is Browse. Saved workspaces hold these ids.
- Change cleaning steps through `useFieldChanges`. `applyTransformations` alone only saves them, and widgets would lose their fields.
- Calculate from joined rows with `accumulateField`, or take rows from `getTableFor`. Adding up `getRows()` of a join counts rows several times.
- `getFieldFacts` only knows the array that `getRows` returned, not a filtered copy of it.
- `pptxgenjs` writes files that LibreOffice opens and a strict reader may not. Check the XML of a slide as well as how it looks, and see `keepFirstSettings` in `slides.ts`.
- A worker file must not import the file that starts it, so `openFile.ts` and `importData.ts` are apart.
