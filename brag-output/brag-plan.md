# Product video, version 2

41 seconds, 1920x1080, 60 fps. One idea: the 2,528 rows of the sample file are 2,528 strips on one stage. They leave the sheet and become every chart, and at the end they become the name.

Motion rules: strips move with one ease (cubic in and out). Words rise from behind an edge and leave the same way. 120 BPM, and the main events land on a beat. Red is only for the drop and a missed target. Orange is for the second file and the forecast.

| Time | What happens | Where the numbers come from |
| --- | --- | --- |
| 0 | A question is typed into the sheet | rows of `coffee-orders.csv` (made-up data) |
| 2.5 | Rows fly into monthly bars, bars land on the real page | screen capture, bar positions read from the app |
| 9 | Pie, treemap, scatter, heatmap | sums of the same rows; "15 chart types" is the app's list without table, number card and control |
| 14 | December fell 36%. It was South | 42,190 to 26,905; South 19,436 to 3,633 |
| 19 | A click filters the page, the app names the reason | screen captures |
| 23.5 | Pivot with subtotals, then a join | sums of the rows; `region-targets.csv` |
| 28 | Values mapped into Hot, Iced and Gift | sums of the rows |
| 31 | Forecast | the values the app's own model gave |
| 33.5 | Story, then the name | screen captures |

The charts on the cream stage, the pivot, the join and the mapping are drawn for the video. They are not captures of the app.

Build again in `work/`: `python3 music.py`, `node draw.cjs frames 0 2460`, `bash mix.sh`. `film.html` draws any moment from its time alone.
