# Decisions

**One service instead of two (December 2026).** The API serves the built frontend. One free host, no CORS, and the login cookie stays on one site. The API's history was merged into `backend/`.

**No Redis, no S3.** Neither was needed: rate limits live in memory and datasets live in Postgres. Revisit when there is more than one server instance.

**Calculations in the browser.** 100,000 rows pivot in about 0.1 seconds there, and it costs the free server nothing. The price is that all rows are downloaded.

**Datasets are stored gzipped, as one block.** They are only ever read whole. This also makes 1 GB of free storage go much further. The server sends and reads them in pieces of 256 KB and saves one at a time, because Prisma needs many times the size of a value in memory and whole datasets got the 512 MB server killed.

**One storage limit covers everything an account stores.** Each write is measured in the database, inside its own transaction, and undone when it goes past the limit. Changes that do not add anything always work, so a full account can clean up. Writes of one account go one after the other, so they cannot take all database connections from the others.

**A JSON request may be 5 MB.** 1 MB is not enough: all saved prediction models travel together at about 30 KB each, and collapsing a large table saves every group name.

**Only changes are saved.** Moving one widget sends one small request, not the whole workspace.

**Predictions are real local models.** They used to be written by the AI, which invents numbers. Now they are calculated and tested on rows the model has not seen.

**Charts group dates by period.** Plotting each date that has rows gave every gap the same width, so a trend looked faster or slower than it was. Charts now pick month, quarter and so on from the time covered, and empty periods stay on the axis. A sum or count of an empty period is 0, an average is a gap. Tables show every date until a period is chosen.

**Charts go with the theme.** One series gets the accent itself: blue in Pivotal Pro, with orange, its opposite on the colour wheel, as the second. Green and red stay free to mean good and bad on a KPI. Groups get clearly different hues, not shades of one, because shades read as more and less. Heatmaps do use shades, there the amount is the point. The colours were checked for colour blindness in light and dark. A custom theme's primary colour leads its charts. The group colour closest to it is dropped, the rest are ordered to stay apart, and a colour that cannot be seen on the card gets a lighter or darker shade.

**Render and Neon for free hosting.** Render deletes its own free databases after 30 days. Neon does not.

**`@e965/xlsx` instead of `xlsx`.** `xlsx` on npm stopped at 0.18.5, which has two known flaws. The fixed version is only on SheetJS's own server, and this package is that version, put on npm by someone else. The version is pinned.

**`pptxgenjs` writes PowerPoint files.** Writing charts that can be edited needs a workbook and a dozen linked parts per chart, too much to do by hand. It asks for an `image-size` with a known flaw, so `overrides` sets a fixed one. It also repeats the settings of a paragraph, which the format does not allow, so `slides.ts` takes the repeats out with `jszip`, which it brings along anyway.

**A worker for reading and checking large sources, not for charts.** Measured with 500,000 rows and 8 columns: the longest freeze was 3.0 seconds, now it is 0.4. Copying the rows to a worker costs 0.3 seconds, so small sources stay on the page. Charts stay there too: each takes 0.2 to 0.4 seconds, and a worker would hold all rows a second time. On a large page React answers between two charts instead.

**Four groups and one Data screen.** The sidebar had too much in it. The data screens are tabs of one screen, each thing has one name, and the widget menu keeps the common actions in front and the rest under Analyze.

**AI is only shown when a key works.** A button that ends in "no key" wastes a click. The server lists the providers the site pays for as `sharedProviders`, worked out on each read and never stored, so the app knows without seeing a key.

**Findings are calculated, not written by AI.** Most people have no key, and every number in a finding is counted from their rows. Relations are described as moving together, never as cause.

**No comparison rather than a false one.** A KPI leaves out an unfinished first or last period and uses a longer period when the data is too sparse for the short one. If that leaves nothing fair to compare, it shows none. Above 1000 percent it says "Up from 16", because the percentage says nothing.

**Weeks are ISO weeks.** They start on Monday, and the first one of a year holds its first Thursday. They are saved as "2026-W09", which sorts as text like the other periods.

**A summary after every upload.** Rows, dates, empty cells and odd columns come first, then a suggested page, made without AI. A wrong column is cheaper to fix before charts use it.

**Templates say what fits.** "Fits your data: 3 of 7 charts" counts a chart only when its fields match by name. A guess that just took any number column would promise too much.

**Three themes.** Thirteen were too many to keep readable. A saved theme that is gone becomes Pivotal Pro, light or dark kept. Custom colours are now applied, and a card colour the text cannot be read on is not used.

**An AI key that can no longer be read does not break anything.** Someone's own key asks to be entered again instead of falling back to the shared key. An unreadable shared key is skipped.

**The key of a connected address stays on the server.** It is stored encrypted and shown masked. A refresh names the data source and perhaps the next page: the server takes the key from the database and refuses a page on another site, so nobody can have the key sent somewhere else. That is also why a saved address cannot be edited. A key inside the address itself (`?api_key=`) is not hidden, use the header for that.

**Text from files and AI is shown as text.** It is escaped where a library or our own code writes HTML, not when it is stored, so "A & B" stays "A & B" in exports and tables. Pictures in AI answers are left out, because their address can carry data out.

**A renamed field takes its widgets along.** Widgets, page filters, bookmarks, joins, findings and models all follow, and so does every undo step, because cleaning steps are not part of undo. A title nobody typed changes too, a typed one stays. Slides show live widgets, so they follow as well. The app asks before a field goes away that a widget uses, and names the widgets.

**A join does not inflate totals.** Matching a value that is there several times repeats the other side. Every joined row therefore remembers the source rows it was made from, and a number counts each of its own source rows once per group and once in the total. A manager's target shows in full for each product they sold, so those groups can add up to more than the total. The alternative, summing before joining, makes the person choose the level first. Findings, models and column statistics use a table without repeats. Two sources can only be linked once, a second link would do nothing.

**The source is part of a name only when needed.** After a join, two columns called Region are shown as "Region (orders)" and "Region (managers)". Saved widgets pick this up as they are drawn. A title that is already there stays.

**An unsaved story is kept on the server.** It is part of the workspace settings, not of the browser, where the next person on the computer could read it.

**No default login secret.** The server does not start without a `JWT_SECRET` of at least 16 characters, because a default in the code lets anyone forge a login. The API docs are only shown in development, so a plain start does not publish them.

**A refresh follows the rules of a newer file.** Fields keep their type, a missing column or half the rows gone asks first, what is new is shown and one click takes it back. It used to replace everything and report "up to date" while charts broke.

**From Arc we take parts, not the library.** [Arc](https://uiarc.dev) is MIT and its notice lies next to the code in `src/components/arc/`. Its colour names clash with ours, so they are translated inside `.arc` and nowhere else. Its file dropzone is 30 KB of source for lists of many files, we load one, so only its sheets of paper came along. Its password field came without the strength meter: that calls "Password123!" strong and lists rules our server does not have. `motion` replaced `framer-motion`, it is the same library at the same version under its new name.

**From Arc's filters we took the look and the idea, not the machinery.** The slider reads its bars with `Math.min(...data)`, which crashes in the browser somewhere above 100,000 rows, and brings its own drag physics. Ours counts in one pass (about 60 ms for 500,000 rows) and uses the slider of the whole app. The rolling number is 30 lines of our own, runs only when a value changes, and is plain text again after half a second.

**ECharts draws every chart.** ApexCharts and Recharts were a choice in the settings. They drew 7 of the 18 chart types, did not know goals, and every feature had to be built and checked three times. Saved charts do not store the choice, so they all keep working. The small bars beside a field and in the admin overview are plain HTML (`ui/MiniBars.tsx`), so they do not load a chart library.

**Slope, calendar, ridgeline and waffle are drawn with ECharts.** They follow the ideas of Arc's charts, not their code, so click to filter, explaining a change, Excel and PowerPoint work as for any chart. A slope compares the first and the last complete period, and takes years when there are two, so that a January is not compared with a December. Each hill of a ridgeline has the same height: it shows how the values of a group are spread, not how many there are. A waffle refuses averages and values below 0, which are not parts of a whole. What is left out is said under the chart. The list of chart icons, which existed four times, is now in `ui/chartIcons.tsx`.

**The JSON tree, the storage meter and the first steps are ours, after Arc's.** Their three parts are 100 KB of source with a second icon set. The tree only looks at what is open, so a large answer costs nothing. The meter counts exactly like the limit does and is on the Data screen, next to the sizes and the delete buttons. The steps tick from what is in the account, not by hand, and are remembered on the device.

**The controls are shadcn/ui's.** Its parts are files in `src/components/ui/`, written for our colours, on top of Radix, cmdk (search lists) and react-day-picker (calendar). They replaced our own dialog, menus, popovers, slider, calendar, checkbox, switch and the browser's select, because Radix already solves what we solved by hand: focus, arrow keys, Escape, screen readers and the edge of the screen. A few things differ from the originals, on purpose:
- `SelectField` is a plain list up to 12 options, and a list with a search box above that. A file with 60 columns needs the search.
- Something that runs a command is a menu, something with fields or several buttons in a row is a popover.
- A question before something is lost has the role `alertdialog`, starts on the safe button, and a click beside it does not answer it.
- Outside a dialog menus are not modal, so a click beside one closes it and reaches what was clicked.
- Every open layer is counted in `hooks/useLayer.ts`. Page shortcuts stay quiet under one, and a message waits behind it.
- Messages keep our own toast. It can wait, be undone, and be used over a dialog, which is why the others were not taken.
- File fields and the system's color picker stay the browser's. There is no better one.

**One search field and empty state for the whole app, after Arc's.** Nine search boxes and about twenty "No ..." texts were written by hand, each a little different. All 139 free parts have a verdict in `docs/plans/2026-12-31-arc-components.md`. Arc's skill is installed with `npx shadcn@latest add https://uiarc.dev/r/arc-skill.json` (it is not on GitHub, so `skills-lock.json` cannot name it). Its rule to import `foundation.css` does not hold here, for the reason above.

**"Last 30 days" counts from the last day in the data.** Counted from today, a file from last year would show an empty page.

**A file dropped anywhere counts.** Before, a file that missed the button opened in the tab and closed the app. A dialog that wants a file takes it first, one that does not refuses it, so nothing typed is lost.

**The browser follows the pages of an API, the server fetches them one by one.** So the server never holds more than one page. All pages arrive or none: half a list gives totals that look right and are not. When an API never lets you finish, turn off "Load all pages". The rules in `apiPages.ts` were tried on GitLab, crates.io, npm, RubyGems and Google Cloud Storage. crates.io counts 1,361 and stops at 1,000 without a word, so the count is compared as well.

**New rows are only fetched while the app is open.** A job on the server would have to load whole datasets on 512 MB, on a host that sleeps. A refresh that runs by itself never moves you to another page and never opens a dialog.

**The sign-in page tells the product in four scenes.** Sheet, bars, fall, reason: the same 48 totals of the sample file change shape on one canvas, so nothing in it is made up. It can be paused, stands still for people who asked for less motion, and never delays the form. The page lifts off with the browser's own view transition, because all state is thrown away when the account changes. A browser without it just switches.

**Unique values and median are only collected when asked for.** Totals and averages need five numbers per group, these two need the values themselves. An empty cell is not a value. Unique counts do not add up (one customer buys in two regions), so there is no running total, no waffle and no "explain this change" for them, and a monthly goal is not turned into a yearly one.

**Filtering rows while cleaning treats empty cells differently from a page filter.** A page filter leaves them out. The cleaning step takes rows out of every chart, so "keep what is not Test" keeps a row without a status. If a newer file has no such column, the step does nothing: otherwise every cell would count as empty and all rows could go.

**A phone joins with the form alone.** The canvas needs dragging, which touch screens cannot do here, and it hid the form that does not.

**The trial runs the whole app on a small server inside the browser.** `localServer.ts` answers the same paths as the API and stores in IndexedDB, so no screen has a second way to save. Anything that needs our server (connected addresses, AI) says that it needs an account. Signing up sends everything to the new account step by step. Each finished step is remembered, so a broken connection neither loses anything nor sends it twice.

**A shared page is a copy, not a window into the account.** The public address reads one table and never touches anyone's data sources. Only the columns the page uses go along, and the dialog lists them, with a warning that filtered rows are in there too. Cleaning steps and formulas stay behind: a formula is run as code, and a shared page must not be able to bring code. Changes show after "Update the copy", so nobody publishes by accident.

**Reset links work once, for 24 hours.** They hold the number of the person's current sign-in round, which every new password raises. The same number signs out other devices. "Forgot your password?" gives the same answer for an address we do not know, otherwise it would tell who has an account. Email goes through Brevo with one `fetch`, because free hosts block the usual mail ports.

**The widget editor starts with fields.** Empty places for rows, columns, values and filters asked for a decision before there was anything to see. Now one tick draws a chart, up to four fitting charts are buttons and the rest is one click away. Empty places only show while something is dragged. Every place also has a button, for the keyboard and for touch. The chart follows the fields until somebody picks one.

**Checked with a screen reader, not only with a checklist.** Orca in Chromium read the trial, the widget editor, a page, sharing, the data table, sign-in and reset. An automatic check found missing labels and headings. Only listening showed the rest: four buttons in a row all called "Open widget menu", silence after every change of screen, and a lost place after each dialog. Now a widget is a named group, a new screen says its name, and the focus goes back to where it was or to the page itself. Not checked: NVDA, VoiceOver and TalkBack. A bar cannot be clicked with the keyboard, page filters do the same.

**A backup adds, it never replaces.** One `.pivotal` file, gzipped lines of JSON, holds the whole account, one page or the views of a page. Everything in it is read by name and checked, because a file can come from anyone. Keys are not in it, so an address that needs one comes back as plain data until it is connected again. If one part cannot be saved, what was already added is taken out again.

**What were bookmarks are views.** The same thing under the name people look for. An imported view keeps the filters whose fields the page has and says which it left out.

**A Google Sheet is an address like any other.** The link becomes Google's own CSV export and goes through the same guarded fetch. Google sign-in would need an app that Google has reviewed, so the sheet has to be open to anyone with the link, and the app says so.

**A note belongs to a month or a bar, not to a place on the screen.** So it stays right after a filter, a new file or a change from months to quarters, and waits in the list when its bar is gone. The numbers on the chart lead to a list below it, which a screen reader and a phone can read. Notes go along with a shared page, and the dialog says so.

**The cards on "All pages" draw the page itself.** One chart after the other, only when the card is in view and the browser is idle, and kept until the numbers change. Above 300,000 rows only the title shows.

**The sign-in page does not wait for the app.** It loads about 125 KB compressed instead of 340, and the rest arrives while somebody types. Opening a page directly needs as much as before, about 345 KB, plus the chart engine. `lodash-es` replaced `lodash`, so only the functions in use are sent.

**The chart engine is connected by hand.** `echarts-for-react` lost a change of size that came while a chart was starting, which left charts at a third of their width on a phone, and failed when a chart closed before it was ready. Thirty lines replaced it.


**The sidebar is the frame, and it is dark in every theme.** The sign-in page had a look of its own and the app behind it had none. `.ink` in `styles.css` sets the same colour names again for everything inside the frame, so no part of the sidebar knows that it is dark. The mark for "you are here" is the only bright colour in it.

**The four Data tabs are one bar that stays.** Each screen used to draw its own, so the focus was lost on every click and the line could not move. Now the bar lives in `MainView`, and a screen hands over its buttons with `DataTools`. The source is picked with the same button in the same place on Clean and Browse. The numbers on the tabs count sources, cleaning steps and joins.

**A card about a field opens beside the list, after a pause.** Over the list it hid the names somebody was reading. On a touch screen it does not open, because a tap ticks the field. A popup that fails says so and can be closed: one error in a card once took the whole app down.

**Predict answers at once, and keeps only what you save.** The screen used to ask for a model first and stay empty until a run, and every run was saved for good. Now it starts with a plain question and fields taken from the data, and the answer follows each change. The sentence on top says how far off it usually is next to guessing the average. Method names and the formula are under "How this was worked out". The stored model types keep their old names, because saved answers hold them.

**Help is read, not hunted for.** Four dots on a dimmed page explained four things. Now "Help" in the sidebar goes through the screen you are on, one part at a time, and leaves out what is not there. The texts are in `helpSteps.ts`. A new or renamed part of a screen needs a look at them, because they promise what it does.

**A chosen color fills, a readable one writes.** People can pick any primary color, also nearly black in dark mode. Buttons keep it as it is. Words, icons, lines and bars use `--primary-text`, which moves toward the text color until it reads. So `text-primary` is safe everywhere, and a bar without words on it is `bg-primary-mark`. The accent only tints the row that is pointed at.

**On a phone, what came last lies on top.** A message used to cover the menu that was just opened. Now the menu covers the message, and the message waits with its time stopped, so "Undo" is still there when the menu closes.
