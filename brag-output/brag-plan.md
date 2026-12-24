# Product video, version 3

46 seconds, 1920x1080, 30 fps. A coffee shop has a good year until December. The app says why.

| Time | What happens | Motion |
| --- | --- | --- |
| 0 | "2025" over beans and a cup | photo with depth, whip pan |
| 2 | "A good year." | the camera pulls out of a letter full of beans |
| 4 | Twelve months as towers, December drops | 3D crane shot, crash on the beat |
| 8.5 | WHY? | one letter per hit, zoom through the dot |
| 10.5 | Drop in a file, get a page of charts | macro to orbit |
| 15 | Click, the whole page follows | push in, snap back |
| 19 | It finds the reason: South, -81% | tilted close-up, highlighter |
| 23.5 | Pivot, Join, Map | hinge swing, two halves slam, flipping tiles |
| 29.5 | Forecast, Present | sideways track, slide on a dark stage |
| 33.5 | 15 chart types | flight through twelve charts |
| 38 | "Now you know why." and the name | slow push into the cup |

## What is real

- Every app screen is a recording of the app, played on 3D panels. The app's clock was stepped frame by frame, the cursor is drawn on and the yellow highlight in the "It finds the reason" shot is added.
- The towers are drawn, with the real monthly sums of `coffee-orders.csv`. That file is made-up data.
- 42,190 to 26,905 is -36%. South 19,436 to 3,633 is -81%.
- "15 chart types" is the app's list without table, number card and control. Twelve are shown.
- The coffee shots are still photos moved by software. The steam is drawn. See `work/photo/CREDITS.md`.
- The soundtrack is made by `work/music.py`.

The GIFs are made from the finished film: `brag.gif` is all of it, `docs/images/film.gif` is the short cut in the README. `work/shots-readme.cjs` takes the README screenshots.

## Build again, in `work/`

1. `bash serve.sh` with a spare database, then `setup.cjs`, `feat.py` and `wall.py` fill it and `rec.cjs` records the clips into `rec/`. The clips are not in git (151 MB).
2. `python3 photo.py a`, `b` and `c` write the coffee shots into `foot/` (needs opencv-python-headless).
3. `python3 music.py`, then `node draw.cjs frames 0 1380`.
4. `ffmpeg -framerate 30 -i fr/%05d.jpg -i music.wav -c:v libx264 -crf 21 -pix_fmt yuv420p -c:a aac -b:a 256k -shortest -movflags +faststart ../brag.mp4`
