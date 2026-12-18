# Bob Tries — series bible

Daily stick-figure situational comedy, English. Each episode: Bob tries one ordinary task and it escalates absurdly.
One episode JSON → two videos: a vertical Short (≤ 60 s, `"short": true` beats only) and a horizontal long cut (all beats).

## Daily routine (what the scheduled session does)
0. `sh bootstrap.sh` (first run in a fresh container: library, Python/Node deps, voice model, 2 sample packs; ~5 min).
1. If the newest `episodes/epNNN.json` has no `episodes/epNNN/uploaded.json` yet, skip to step 3 with that episode (it was made but not posted).
   Otherwise read its `next` line: the new episode MUST be that promised task.
2. Write `episodes/epNNN.json` (copy the shape of `ep001.json`), id +1. Add props to `engine.js` DRAW if the story needs them.
3. `sh make.sh epNNN` → `episodes/epNNN/out/epNNN_short.mp4`, `epNNN_long.mp4`, `thumb.jpg`, `epNNN_long.srt`.
4. Check: short ≤ 59 s (`ffprobe`); render 3 stills of the Short (`node core/render/still.mjs <repo> 3 15 30 --q 'ep=epNNN&fmt=short' --size 1080x1920 --out stills` from the library dir) and look at them; fix and rebuild if anything overlaps or is off-screen.
5. If `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN` are set: `python3 upload.py epNNN`. If not, say so and stop after step 6.
6. Commit the episode JSON, any `engine.js` change and `uploaded.json` (build output is git-ignored) and push to `main`.

## Characters
- **Bob** (accent red-orange): cheerful, overconfident, never gives up. Speaks short, upbeat lines.
- **Nei** — the neighbour: dry, unimpressed, one line per episode, often the punchline.
- **Narrator N** (British, deadpan): sets up, undercuts. Most lines are his.
Voices are in the JSON `voices` map (Kokoro, offline, free).

## Story shape (18–22 beats, long ≈ 50–70 s, Short ≈ 35–55 s)
1. Hook in beat 1–3 (“This is Bob.” → goal → Bob's one-word line).
2. Try #1 fails small. Try #2 Bob “improves” it → fails bigger. Try #3 escalation (fire, flying object, chain reaction).
3. Unexpected payoff lands somewhere else (often with Nei). Final narrator button line + Bob's reaction.
4. `next`: "Tomorrow: Bob tries to …" — a new everyday task.
Mark the hook, each try's climax, the payoff and the button `"short": true`; skip slow setup beats.

## Beat format
`{id, who: N|bob|nei, text, short, hold?, cam: [x, zoom, secs?], do: [actions]}`
Actions (`a`): walk{who,to,d} cheer reach{prop,dx,dy} hold place{to} throw{to} tap peek{dir} jump panic facepalm shrug,
sym{s:'?'|'!'|'sweat'} word{text,x,y} smoke{x,y,end} splash sparks, set{prop,key,v,sfx} fly{prop,path,end,spin} show hide.
`at` is seconds into the beat, or `"bID+sec"` to anchor to another beat.
Props drawn in `engine.js` DRAW: ground counter toaster mug bread toast bowl clock sidewall tree table plate.
A new task usually needs 1–3 new props: add a DRAW function in `engine.js` (ink line art, accent only for Bob's things).

## Look (don't change)
Paper #F3F0EA, ink #24242C, one accent #EB4A2A, Jost font, even-hose stick figures, ink line-art props.
