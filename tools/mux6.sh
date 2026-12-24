#!/bin/sh
# Mux picture and mix with ffmpeg 6: about -14 LUFS, standard yuv420p/bt709 for phones.  sh mux6.sh video.mp4 mix.wav out.mp4
set -e
ffmpeg -v error -y -i "$1" -i "$2" -map 0:v -map 1:a \
  -vf "scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p" -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -af "loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000" -c:v libx264 -preset medium -crf 20 -c:a aac -b:a 192k -movflags +faststart -shortest "$3"
echo "$3"
