# Maple Corner — series bible

One small street corner, built once as a Memphis-style tabletop model in three.js (`place.js`). **Every day one small,
gentle, funny story happens somewhere on that corner.** English narration (a deadpan British narrator) plus short
character lines. One episode JSON → a vertical YouTube Short (≤ 59 s, `"short": true` beats only) and a horizontal long cut.

## Daily routine (what the scheduled session does)
0. `sh bootstrap.sh` (fresh container: render library, Python/Node deps, voice model, 3 sample packs; ~6 min).
1. If the newest `episodes/epNNN.json` has no `episodes/epNNN/uploaded.json`, skip to step 3 with that episode.
   Otherwise read its `next` line: today's story MUST be the one it promised.
2. Write `episodes/epNNN.json` (copy the shape of `ep001.json`), id +1. Use the spots and props below; add a new prop
   to `place.js` only if the story cannot happen without it (keep it in the look: flat colour, ink outline, patterns).
3. `sh make.sh epNNN` → `episodes/epNNN/out/epNNN_short.mp4`, `epNNN_long.mp4`, `thumb.jpg`, `epNNN_long.srt` (~40 min of rendering).
   Pick `thumb_t` (seconds in the long cut) at the funniest readable moment.
4. Check: Short ≤ 59 s (`ffprobe`). Render 4 stills of each format from the library dir
   (`node core/render/still.mjs <repo> <t…> --q 'ep=epNNN&fmt=short' --size 1080x1920 --out stills`) and look at them:
   the action must be in frame and not hidden behind a tree or a house; fix `cam` / positions and rebuild if not.
5. If `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN` are set: `python3 upload.py epNNN`. If not, say so.
6. Commit the episode JSON, any code change and `uploaded.json` (build output is git-ignored) and push to `main`.

## The corner (`place.js`, `SPOT`; x runs along the main street, z = 0 is its centre line, the camera looks from +z)
- North side, left to right: **the bakery** (sign BAKERY, striped awning, spot `bakery`), the side street going away,
  **Bob's yellow house** (`bob_house`, door spot `bob_door`), a lilac house, an orange house.
- The main street with a zebra **crossing** at x = 8 (`cross_n` north kerb, `cross_s` south kerb), lamp posts.
- South side: **the bus stop** (`bus_stop`), **Nei's mint house** (`nei_house`), and **the pocket park**
  (`park`, `park_sun` the sunny lawn, `fountain`, `bench`). Other spots: `corner`, `street`, `center`, `far_west`, `far_east`.
- Props an episode can squash-and-spring (`{"a": "squash", "prop": …}`): `fountain`, `bench`, `bus_stop`, `bob_house`, `nei_house`.
- Small things always moving: trees in the wind, the fountain, birds, two far walkers.

## People
- **Bob** (coral body, cobalt hat): cheerful, overconfident, kind; the one things happen to.
- **Nei** (mint body, yellow hat), Bob's neighbour: dry, unimpressed, one line, often the punchline.
- **Narrator `N`** (British, deadpan): tells the story; most lines are his.
- A special guest per episode is fine (a new `cast` entry with its own colours). `ghost: true` makes a character a flat
  2D shadow figure on the ground (episode 1's runaway shadow); `copy: {of, until, lag}` makes one mimic another until a beat.
Voices: Kokoro (offline, free), set in the episode's `voices` map: N `bm_george` 0.95, Bob `am_puck`, Nei `af_bella`.

## Story shape (style: the place is the hero; people stay small, no close-ups)
18–26 beats; long cut 60–80 s, Short 45–57 s. Hook in the first 2 beats → a small problem on the corner →
it grows by three steps → it lands somewhere unexpected on the corner → a one-line narrator button → `next`:
"Tomorrow on Maple Corner: …". Mark the hook, each step's peak, the landing and the button `"short": true`.
Tell it with where the camera goes (`cam`), how people move and what the place does (a squash, the fountain), not with acting.

## Episode format
`{id, title, next, names, voices, cast: {id: {at, col, hat, face, noShadow, ghost, copy, scale}}, beats: [...], thumb_t}`
Beat: `{id, who: N|<cast id>, text, short, hold?, cam?: [spot, distance] | [x, z, distance], cam_s?, do: [actions]}`
Actions: `walk {who, to: spot|[x,z], d, face?}`, `look {who, to | at_who}`, `wave`, `cheer`, `jump`, `panic`, `shrug`,
`facepalm`, `tap`, `lie`, `stand` (each `{who, at, d}`), `squash {prop, at}`.
`at` is seconds into the beat, or `"bID+sec"`. Camera distance: 14–20 close on one spot, 24–30 a street, 90 the whole corner.

## Look (fixed; Memphis Diorama)
Flat Memphis colour, ink outlines, hard purple halftone shadows, the sun low from the left (every shadow lies long to the
right), a grainy frame that grows open and draws in, three lines of type under it (title / the spoken line / DAY NN).
