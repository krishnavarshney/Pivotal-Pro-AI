# Workflows

**A change**
1. Write a failing test first if it is logic in `src/utils` or the API.
2. Make the smallest change that works.
3. `npm run typecheck && npm run lint && npm test`
4. API change: `npm run test:e2e` with a separate database in `DATABASE_URL`.
5. Interface change: `npm run build && npm run test:journey`, then look at it in light, dark and phone width.
6. Solved something surprising? Add a short file to `docs/solutions/`.

**A database change:** edit `schema.prisma`, run `npx prisma migrate dev --name what_changed` in `backend/`, commit the migration. It is applied when the app starts.

**A new chart type:** add it to `ChartType`, calculate it in `widgetProcessor.ts`, draw it in `EChartsComponent.tsx`, and tell `switchChartType` where its fields go.

**A release:** push to `main`. CI checks it and Render deploys it.

**Agent skills** are listed in `skills-lock.json`. Install them with `npx skills install`. Useful here: `ponytail` for small changes, `systematic-debugging` for bugs, `verification-before-completion` before calling it done, `better-ui` and `design-taste-frontend` for screens.
