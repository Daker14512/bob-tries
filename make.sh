#!/bin/sh
# Maple Corner (3D) — build one episode, both formats:  sh make.sh ep001   → episodes/ep001/out/{ep001_short.mp4, ep001_long.mp4, thumb.jpg, ep001_long.srt}
set -e
EP=${1:?usage: sh make.sh <episode id>}
HERE=$(cd "$(dirname "$0")" && pwd); LIB=${LIB:-$HOME/lemo-opuscar}; export LIB
PY="$LIB/.venv/bin/python"; D="$HERE/episodes/$EP"; WK=${WORKERS:-4}
mkdir -p "$D/voice" "$D/out"
# voice (Kokoro, offline and free): one wav per beat
python3 - "$HERE/episodes/$EP.json" "$D/voice/lines.json" <<'PY'
import json, os, sys
E = json.load(open(sys.argv[1]))
if E.get('silent'):   # captions only: each line stays up long enough to read (about 14 characters a second)
    json.dump({b['id']: round(max(1.1, .5 + len(b['text']) / 14), 2) for b in E['beats']}, open(os.path.dirname(sys.argv[2]) + '/dur.json', 'w')); sys.exit()
json.dump([{'id': b['id'], 'text': b['text'], 'voice': E['voices'][b['who']][0], 'speed': E['voices'][b['who']][1],
            'lang': 'en-gb' if E['voices'][b['who']][0][0] == 'b' else 'en-us'} for b in E['beats']], open(sys.argv[2], 'w'), indent=1)
PY
[ -f "$D/voice/dur.json" ] && [ "$D/voice/dur.json" -nt "$HERE/episodes/$EP.json" ] || (cd "$LIB" && "$PY" core/tts/tts.py "$D/voice/lines.json" "$D/voice")
cd "$LIB"
for F in ${FMTS:-long short}; do
  case $F in long|short) ;; *) continue ;; esac   # FMTS=none: voice only
  SZ=1920x1080; [ $F = short ] && SZ=1080x1920
  node core/render/events.mjs "$HERE" --size $SZ --q "ep=$EP&fmt=$F" --out "$D/events_$F.json"
  node core/render/video.mjs "$HERE" --size $SZ --q "ep=$EP&fmt=$F" --fps 30 --workers $WK --out "$D/out/video_$F.mp4"
  "$PY" "$HERE/mix.py" "$EP" $F
  if [ "$(ffmpeg -version | sed -n '1s/^ffmpeg version n\{0,1\}\([0-9]*\).*/\1/p')" = 6 ]; then sh "$HERE/tools/mux6.sh" "$D/out/video_$F.mp4" "$D/out/mix_$F.wav" "$D/out/${EP}_$F.mp4"   # Ubuntu's ffmpeg 6.1: the library's mux needs 7
  else sh core/render/mux.sh "$D/out/video_$F.mp4" "$D/out/mix_$F.wav" "$D/out/${EP}_$F.mp4" 30 0; fi
done
[ -f "$D/events_long.json" ] || { echo "done $EP (no long cut: no subtitles or thumbnail)"; exit 0; }
# subtitles for the long version, a thumbnail
python3 - "$HERE/episodes/$EP.json" "$D/events_long.json" "$D/out/${EP}_long.srt" <<'PY'
import json, sys
E = json.load(open(sys.argv[1])); B = {b['id']: b for b in E['beats']}; ev = [e for e in json.load(open(sys.argv[2]))['ev'] if e['type'] == 'vo']
f = lambda t: '%02d:%02d:%02d,%03d' % (t // 3600, t % 3600 // 60, t % 60, round(t % 1 * 1000) % 1000)
open(sys.argv[3], 'w').write('\n'.join(f"{i + 1}\n{f(e['t'])} --> {f(ev[i + 1]['t'] - .05 if i + 1 < len(ev) else e['t'] + 3)}\n{('' if B[e['id']]['who'] == 'N' else B[e['id']]['who'].upper() + ': ') + B[e['id']]['text']}\n" for i, e in enumerate(ev)))
PY
TT=$(python3 -c "import json;E=json.load(open('$HERE/episodes/$EP.json'));print(E.get('thumb_t',''))")
[ -n "$TT" ] || TT=$(python3 -c "import json;print(round(json.load(open('$D/events_long.json'))['dur']*.45,2))")
ffmpeg -v error -y -ss "$TT" -i "$D/out/${EP}_long.mp4" -frames:v 1 -q:v 2 "$D/out/thumb.jpg"
echo "done $EP"
