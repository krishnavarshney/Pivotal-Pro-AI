# Arc components: what to use and where

> **Status, 31 December 2026:** all four steps are built. Changes on the way: from the file dropzone only the drawing was used, the password field has no strength meter, the date picker shows one month in our own popover, the slider under the bars is still `rc-slider`, the storage meter is on the Data screen instead of in the settings, and the strip under a long chart with several lines is empty, since it could show only one of them. `DECISIONS.md` says why.

[Arc](https://uiarc.dev) is a React library with motion built in. 124 components and 15 blocks are free under MIT, which fits this public repository as long as the notice comes along. The rest is Arc Pro and stays out: its licence does not allow sharing the source.

**Goal:** take Arc where the app has a gap or a poor control. Do not swap parts that work.

## What the code says

Read in their registry on 31 December 2026, not only on their pages.

- **Colour names clash.** Arc's `foundation.css` sets `--background`, `--foreground`, `--border` and `--accent`, and so do we, with other meanings. Importing it would recolour the app. The Arc parts get their names inside an `.arc` class, filled from our themes, so they follow light, dark and custom colours.
- **It needs `motion`.** That is the new name of `framer-motion`, which 38 files use at version 11. Two copies would be waste, so the change of name comes first.
- **It brings a second icon set.** Most parts draw their icons through one file, `lib/icons.tsx`. We point it at `lucide-react`.
- **It is made for small data.** The histogram slider takes every value as a list and spreads it into `Math.min`, which crashes somewhere between 100,000 and 200,000 values unless the lowest and highest are given. We give both, and count the bars ourselves.

## Take from Arc

| # | Component | Where | Why | Size |
| --- | --- | --- | --- | --- |
| 1 | File dropzone | Start screen, "Add data", and a file dropped anywhere | The sign-in page says "Drop in a spreadsheet", but a file can only be chosen by clicking. This is a false promise today. | S |
| 2 | Date range picker | Date control on a page, "between" in filters | Two plain browser date fields today. Presets such as "last 3 months" count from the last date in the data, not from today. | M |
| 3 | Range histogram slider | Number control on a page | Shows where the values are before you drag. `rc-slider` stays, four other screens use it. | M |
| 4 | JSON viewer | "Test" when connecting an address | Shows the real answer and which list was taken. Today only a number of rows. | M |
| 5 | Animated counter | Number cards | The number rolls when a filter changes, so you see that it reacted. | S |
| 6 | Usage meter | Settings | Each account has 25 MB, and nobody sees how full it is until a save fails. Needs a small server route. | M |
| 7 | Onboarding checklist | First visit | Upload, first page, first filter, first story. Steps tick when they really happen, not by hand. | M |
| 8 | Password field and strength | Sign-up | Show the password, and say what is missing while typing. | S |

## Charts: the idea, not the code

Arc's charts are drawn as SVG for a few dozen points. They do not know click-to-filter, goals, colour rules, comparisons, or the export to PowerPoint. We already ship three chart engines, and a fourth would make it worse. ECharts can draw these itself:

| # | Chart | Answers | Size |
| --- | --- | --- | --- |
| 9 | Slope | Which groups went up or down between two periods. Fits "Explain the change". | M |
| 10 | Calendar heatmap | Which days are busy | M |
| 11 | Ridgeline | How values are spread in each group, readable for more groups than a box plot | M |
| 12 | Waffle | A share as 100 squares, easier to read than a ring | S |
| 13 | Overview strip under long lines | Zooming into a long period | S |

Not planned: streamgraph. It looks good and is hard to read, since nothing starts at zero.

**Also worth deciding:** remove ApexCharts and Recharts. They are the choice "Chart engine" in the settings, cost about 960 KB before compression when used, and every chart feature has to work three times. Saved charts keep working, their look changes for people who picked one of the two.

## Leave alone

- Button, dialog, menu, tabs, select, tooltip, toast, command palette, notifications: ours work, are tested and use our themes. Swapping them is risk without a gain people notice.
- Line, bar, ring, gauge, treemap, sparkline: we have them, with more features.
- Marketing blocks, countdown, carousel, signature pad, wave text: no place in a tool.

## Order

1. **Ground work:** `framer-motion` to `motion`, the `.arc` colours, icons, the MIT notice, a reason in `DECISIONS.md`. Then 1 and 8.
2. **Filters:** 2, 3 and 5.
3. **Data and first use:** 4, 6 and 7.
4. **Charts:** 9, 10, 13, then 11 and 12.

## Done when

- Light, dark, a custom theme and 390 px are looked at for every part.
- Each part works with the keyboard and stands still with reduced motion.
- Parts that take rows are tried with 500,000 of them.
- The first load does not grow by more than 30 KB compressed. New parts load with their screen.
- Each step has a journey, and all checks in `WORKFLOWS.md` pass.
