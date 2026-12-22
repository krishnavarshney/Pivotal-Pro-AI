# Traps

- The content security policy allows `unsafe-eval` because calculated fields compile with `new Function`. Do not remove it without replacing the formula engine.
- `npm run test:e2e` truncates tables. Never point it at real data.
- `backend/dist` must be rebuilt after a backend change. The frontend's `dist/` is read on each request.
- A field's `name` includes its source id, `simpleName` is what people see. Match on `name`.
- Scatter and bubble charts keep X in `columns` and Y in `rows`. Change types through `switchChartType`, or the fields end up in the wrong place.
- ECharts draws on a canvas and cannot read CSS variables. Its colours are repeated in `EChartsComponent.tsx`.
- Changing `ENCRYPTION_KEY` makes stored AI keys unreadable. People then have to enter them again.
- `gemini-flash-latest` is the default model so that a retired version does not break AI. It has not been tested with a real key.
- Git history before the merge contains a `.env` with real-looking keys. Treat them as leaked.
- A grouped date is text such as `2016-03` or `2016-Q1`. Filters and drill steps store that text, and `periods.ts` matches it against full dates.
- Anything that opens on top of the page needs `useEscape` from `useLayer.ts`. A listener of its own closes two layers at once.
- A new theme only needs the colours it changes. The `body` block at the top of `styles.css` fills in the rest.
