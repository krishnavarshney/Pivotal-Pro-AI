# Product videos, version 4

Two videos about the same made-up coffee shop.

- `brag.mp4`: the film. 61 seconds, 1920x1080, 30 fps.
- `tour.mp4`: the app in use. 2:50, 1920x1080, 30 fps, with captions. The camera zooms in on each click.

## The film

| Time | What happens | Motion |
| --- | --- | --- |
| 0 | "2025", "A good year." | photo with depth, out of a letter full of beans |
| 4 | Twelve months as towers, December drops | 3D crane shot, crash on the beat |
| 8.5 | WHY? | one letter per hit, zoom through the dot |
| 10.5 | Drop in a file, get a page of charts | macro to orbit |
| 15 | Click, the whole page follows | push in, snap back |
| 19 | It finds the reason: South, -81% | tilted close-up, highlighter |
| 23.5 | Write it down, on the chart | swing |
| 27 | Month columns to rows | the table breaks into tiles |
| 30 | Pivot, Join, Map | hinge, two halves slam, flipping tiles |
| 36 | Forecast, Present | sideways track, slide on a dark stage |
| 40 | 18 chart types | flight through the charts |
| 44.5 | Save the view, send the link, day and night | deck of pages, a phone, a circle wipe |
| 53 | "Now you know why." and the name | slow push into the cup |

## The walkthrough

Start, Explore, Build, Clean up, Look ahead, Keep and share. `work/tour.json` has the time of every chapter.

## What is real

- Every app screen is a recording of the app. Its clock was stepped frame by frame, so animations run smoothly and waiting times are shorter than in life.
- The cursor and the click ring are drawn on, at the place of the real click. The yellow highlight in "It finds the reason" is added.
- The chapters were recorded one by one, in several test accounts with the same file. The "First steps" card was hidden.
- The towers are drawn, with the real monthly sums of `coffee-orders.csv`. All data is made up.
- 42,190 to 26,905 is -36%. South 19,436 to 3,633 is -81%.
- The coffee shots are still photos moved by software. The steam is drawn. See `work/photo/CREDITS.md`.
- The music is made by `work/music.py` and `work/tour_music.py`.

`brag.gif` is the whole film. `docs/images/film.gif` and `docs/images/tour.gif` are the short cuts in the README. `work/shots-readme.cjs` takes the README screenshots.

## Build again, in `work/`

1. `bash serve.sh` with a spare database, then `setup.cjs`, `feat.py` and `wall.py` fill it and `rec.cjs` records the clips into `rec/`. The clips are not in git. Run `setup.cjs` once per account.
2. `python3 photo.py a`, `b` and `c` write the coffee shots into `foot/` (needs opencv-python-headless).
3. `python3 music.py`, then `node draw.cjs frames 0 1830`.
4. `ffmpeg -framerate 30 -i fr/%05d.jpg -i music.wav -c:v libx264 -crf 21 -pix_fmt yuv420p -c:a aac -b:a 256k -shortest -movflags +faststart ../brag.mp4`

5. The walkthrough: `STATE=signin.json node tour.cjs <clip>` for every clip named in `tour.py`, `python3 tour.py plan`, `python3 tour_music.py`, `python3 tour.py video 4`, then
   `ffmpeg -i tour-silent.mp4 -i tour.wav -c:v copy -c:a aac -b:a 192k -shortest -movflags +faststart ../tour.mp4`
