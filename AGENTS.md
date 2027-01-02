# Working on Pivotal Pro AI

One Node process serves the React app and the API. Postgres is the only other service.

| Where | What |
| --- | --- |
| `src/utils/dataProcessing/` | The engine: filters, pivots, joins, formulas, models. Pure functions, tested. |
| `src/contexts/DashboardProvider.tsx` | App state, put together from `src/hooks/dashboard/` |
| `src/services/` | API calls. `workspaceService.ts` works out what changed and saves only that. |
| `src/components/ui/` | The controls, shadcn/ui on Radix. Use these, not a browser `<select>` or a new popup |
| `src/components/charts/` | ECharts draws every chart |
| `backend/src/` | NestJS modules, one folder per subject |
| `backend/prisma/` | Database schema and migrations |
| `e2e/` | The user journey in a real browser |

## Rules

1. Calculations stay in the browser. The free server has little memory and must not load datasets.
2. Every query on user data filters by the signed-in user. Add a case to `backend/test/app.e2e-spec.ts` where a second user is refused.
3. No secrets in the repository or in answers from the API. AI keys are stored encrypted and shown masked.
4. The server never fetches an address a user typed except through `proxy/safe-fetch.ts`.
5. Heavy libraries (charts, Excel, PDF) load with `import()` when first needed.
6. One pass over the rows. No `filter` inside a loop over groups.
7. Prefer deleting code to adding it. New dependencies need a reason in `DECISIONS.md`.
8. Nothing in the interface may pretend: no fake delays, ratings or results.
9. An AI control is not rendered at all unless `isAiReady`.

Before you call something done, run the checks in `WORKFLOWS.md` and look at the screen you changed.

Also read: [MEMORY.md](MEMORY.md) for traps, [DECISIONS.md](DECISIONS.md) for why, [PRODUCT.md](PRODUCT.md) for who it is for, `docs/solutions/` for bugs already solved. `docs/archive/` describes older plans and is out of date.
