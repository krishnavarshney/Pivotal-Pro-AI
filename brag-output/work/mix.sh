cp fr/00660.jpg ../brag.jpg; cp fr/00660.jpg fr/00000.jpg
ffmpeg -v error -y -framerate 60 -i fr/%05d.jpg -i music.wav -vf "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p" -c:v libx264 -preset medium -crf 18 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -c:a aac -b:a 256k -t 40 -movflags +faststart ../brag.mp4
