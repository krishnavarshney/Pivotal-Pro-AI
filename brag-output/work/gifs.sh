# The GIFs, the stills and the posters, from the two finished videos. bash gifs.sh
O=..; I=../../docs/images; S=../../site/img
gif(){ # in, out, width, fps, colors, from-to ...
 local in=$1 out=$2 w=$3 f=$4 c=$5 v= n=0 l=; shift 5
 for r in "$@"; do v="$v[0:v]trim=${r%-*}:${r#*-},setpts=PTS-STARTPTS[s$n];"; l="$l[s$n]"; n=$((n+1)); done
 ffmpeg -v error -y -i $in -filter_complex "$v$l concat=n=$n:v=1,fps=$f,scale=$w:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=$c:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle" $out; }
gif $O/brag.mp4 $O/brag.gif 600 8 96 0-61
gif $O/brag.mp4 $I/film.gif 600 10 128 5.5-9.9 11.4-14.6 15.6-18.3 19.4-23.2 41.8-44 57.5-60
# The chapters "filter" and "build" of the walkthrough, one after the other
gif $O/tour.mp4 $I/tour.gif 720 10 80 $(python3 tour.py when filter)  $(python3 tour.py when build)
still(){ ffmpeg -v error -y -ss $1 -i $O/brag.mp4 -frames:v 1 -vf scale=$3:-2:flags=lanczos -q:v ${4:-4} $2; }
rm -f $I/film/*.jpg
while read t n; do still $t $I/film/$n.jpg 1600 </dev/null; done <<L
1.9 01-2025
3.7 02-a-good-year
8.1 03-december
9.4 04-why
11.8 05-drop-a-file
14.3 06-page-of-charts
16.4 07-click
17.7 08-page-follows
21.05 09-reason
23.2 10-south
26.8 11-write-it-down
29.6 12-columns-to-rows
31.2 13-pivot
33.4 14-join
35.6 15-map
37.8 16-predict
39.7 17-present
41.4 18-chart-flight
44.2 19-chart-types
46.3 20-save-the-view
49.9 21-send-the-link
52.7 22-night
55.4 23-now-you-know
59.5 24-name
L
still 8.1 $O/brag.jpg 1920 3; still 59.5 $S/share.jpg 1200 3
ffmpeg -v error -y -ss 8.1 -i $O/brag.mp4 -frames:v 1 -c:v libwebp -quality 80 $S/film.webp
