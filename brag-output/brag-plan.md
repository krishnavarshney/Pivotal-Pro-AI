# Product videos, version 5

Two videos about the same made-up coffee shop, recorded from the app with the dark sidebar.

- `brag.mp4`: the film. 61 seconds, 1920x1080, 30 fps.
- `tour.mp4`: the app in use. 3:02, 1920x1080, 30 fps, with captions. The camera zooms in on each click.

## The film

| Time | What happens | Motion |
| --- | --- | --- |
| 0 | "2025", "A good year." | photo with depth, out of a letter full of beans |
| 4 | Twelve months as towers, December drops | 3D crane shot, crash on the beat |
| 8.5 | WHY? | one letter per hit, zoom through the dot |
| 10.5 | Drop in a file, get a page of charts | macro to orbit |
| 15 | Click, the whole page follows | push in, snap back |
| 19 | It finds the reason: South, -81% | close-up with a highlighter, then the chart beside it |
| 23.5 | Write it down, on the chart | swing |
| 27 | Month columns to rows | the table breaks into tiles |
| 30 | Pivot, Join, Map | hinge, two halves slam, flipping tiles |
| 36 | Predict, Present | from the question to the answer, slide on a dark stage |
| 40 | 18 chart types | flight through the charts |
| 44.5 | Save the view, send the link, day and night | deck of pages, a phone, a circle wipe |
| 53 | "Now you know why." and the name | slow push into the cup |

## The walkthrough

Start, Explore, Build, Clean up, Look ahead, Keep and share (with Help). `work/tour.json` has the time of every chapter.

## What is real

- Every app screen is a recording of the app. Its clock was stepped frame by frame, so animations run smoothly and waiting times are shorter than in life.
- The cursor and the click ring are drawn on, at the place of the real click. The yellow highlight in "It finds the reason" is added.
- The chapters were recorded one by one, in several test accounts with the same file. The "First steps" card was hidden, and so was the test address (`...@example.com`) in the account menu.
- The towers are drawn, with the real monthly sums of `coffee-orders.csv`. All data is made up.
- Predict: the app itself says that the forecast for this file is no better than a guess (off by about 12,300, the average by about 7,640). The walkthrough shows that sentence. The film and the README show "What explains a number?", which this file answers well: off by about 11.3, the average by about 99.1.
- 42,190 to 26,905 is -36%. South 19,436 to 3,633 is -81%.
- The coffee shots are still photos moved by software. The steam is drawn. See `work/photo/CREDITS.md`.
- The music is made by `work/music.py` and `work/tour_music.py`.

`brag.gif` is the whole film. `docs/images/film.gif` and `docs/images/tour.gif` are the short cuts in the README. `work/shots-readme.cjs` takes the README screenshots and `work/pictures.py` makes the website pictures from them.

## Build again, in `work/`

1. `bash serve.sh` with a spare database, then `setup.cjs`, `feat.py` and `wall.py` fill it and `rec.cjs` records the clips into `rec/`. The clips are not in git. Run `setup.cjs` once per account, one after the other. The clips `rows`, `map`, `join`, `build` and `update` change the data, so each of them needs its own account.
2. `python3 photo.py a`, `b` and `c` write the coffee shots into `foot/` (needs opencv-python-headless).
3. `python3 music.py`, then `node draw.cjs frames 0 1830`.
4. `ffmpeg -framerate 30 -i fr/%05d.jpg -i music.wav -c:v libx264 -crf 22 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest -movflags +faststart ../brag.mp4`

5. The walkthrough: `STATE=signin.json node tour.cjs <clip>` for every clip named in `tour.py`, `python3 tour.py plan`, `python3 tour_music.py`, `python3 tour.py video 4`, then
   `ffmpeg -i tour-silent.mp4 -i tour.wav -c:v copy -c:a aac -b:a 192k -shortest -movflags +faststart ../tour.mp4`

6. `bash gifs.sh` makes the GIFs, the film stills and the posters from the two videos.
7. The pictures: `TILES=tiles STATE=signin.json node shots-readme.cjs dashboard click charts ...` (the names are in the file; `update`, `map`, `join` and `months` last), then `python3 pictures.py tiles`.
