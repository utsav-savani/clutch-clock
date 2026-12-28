#!/usr/bin/env bash
# Joins the cut frames, captions (with fades) and sound into the final 1080p H.264 video.
# Usage: bash tools/video/mux.sh /tmp/cut out.mp4
set -euo pipefail
cut="$1"; out="$2"
FF=/usr/bin/ffmpeg
inputs=(-framerate 30 -i "$cut/frames/%06d.jpg" -i "$cut/sound.wav")
filter=""; last="0:v"; i=2
while read -r png a b; do
  inputs+=(-loop 1 -framerate 30 -i "$png")
  fo=$(python3 -c "print(round($b - 0.3, 2))")
  filter+="[$i:v]format=rgba,fade=t=in:st=$a:d=0.3:alpha=1,fade=t=out:st=$fo:d=0.3:alpha=1[c$i];"
  filter+="[$last][c$i]overlay=0:0:enable='between(t,$a,$b)':shortest=1[v$i];"
  last="v$i"; i=$((i+1))
done < "$cut/overlay.txt"
filter+="[$last]format=yuv420p[vout]"
"$FF" -y -hide_banner -loglevel error "${inputs[@]}" -filter_complex "$filter" -map "[vout]" -map 1:a -af volume=2.0 \
  -c:v libx264 -preset medium -crf 18 -profile:v high -r 30 -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart "$out"
"$FF" -hide_banner -i "$out" 2>&1 | grep -E "Duration|Stream" || true
