# Maple Corner — series bible

One street corner, built once in three.js with real-looking materials (Poly Haven CC0 textures, models and sky),
and **every day one short, funny story happens there**. Flat 2D cartoon characters stand in the 3D street like cut-outs
with real shadows. Big white word-by-word captions, a narrator plus character lines (English).
One episode JSON → a vertical YouTube Short (≤ 59 s, `"short": true` beats only) and a horizontal long cut.

## Daily routine (what the scheduled session does)
0. `sh bootstrap.sh` (fresh container: render library + deps, voice model, sample packs, Poly Haven assets; ~6 min).
1. If the newest `episodes/epNNN.json` has no `episodes/epNNN/uploaded.json`, skip to step 3 with that episode.
   Otherwise read its `next` line: today's story MUST be the one it promised.
2. Write `episodes/epNNN.json` (copy the shape of `ep001.json`), id +1. Use the spots below; add a prop to `scene.js`
   only if the story cannot happen without it (a Poly Haven model via `tools/fetch_assets.py`, or simple geometry).
3. `sh make.sh epNNN` → `episodes/epNNN/out/epNNN_short.mp4`, `epNNN_long.mp4`, `thumb.jpg`, `epNNN_long.srt` (~75 min).
4. Check: Short ≤ 59 s (`ffprobe`). Before the full build, render stills of every beat of the Short from the library dir
   (`node core/render/still.mjs <repo> <t…> --q 'ep=epNNN&fmt=short' --size 1080x1920 --out stills`) and look at them:
   the speaker must be in frame, the camera never inside a tree, the fountain or a wall, nothing covering a face.
   The Short frame is narrow (about 3 m wide at distance 7): keep one speaker per shot, two only side by side.
5. If `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN` are set: `python3 upload.py epNNN`. If not, say so.
6. Commit the episode JSON, any code change and `uploaded.json` (build output and assets are git-ignored), push to `main`.

## The corner (`scene.js`, `SPOT`; x runs along the main street, z = 0 its centre line, cameras look from +z)
- North side, left to right: **the bakery** (`bakery`, café tables, crates), the side street going away,
  **Bob's yellow house** (`bob_house`, door spot `bob_door`), a lilac house, a peach brick house.
- The street with a zebra **crossing** at x = 8 (`cross_n`, `cross_s` kerbs), lamp posts, a hydrant, a bin.
- South side: **the bus stop** (`bus_stop`), **Nei's mint house** (`nei_house`) and **the park** (`park`, `park_sun`,
  `fountain`, `bench`). Also `corner`, `street`, `center`, `far_west`, `far_east`.
- Squash-and-spring props: `fountain`, `bench`, `bus_stop`, `bob_house`, `nei_house`.

## People (`chars.js` `LOOKS`)
- **Bob**: round head, a full orange mop with three tufts, green eyes, freckles, coral hoodie, blue jeans. Cheerful, overconfident, kind.
- **Nei**, his neighbour: black bob with a fringe, round glasses, blue eyes, mint sweater. Dry, unimpressed, often the punchline.
- **Narrator `N`** (British, deadpan): tells most of the story.
- A guest: a new `cast` entry with `"look": "guest"` (or add a look to `LOOKS`).
- `ghost: true` makes a 2D shadow character (episode 1): `lying: true` starts it flat on the ground,
  `stand` peels it up into a dark figure with white eyes, `lie` lays it back down.
Voices (Kokoro, offline, free): N `bm_fable` 0.95, Bob `am_echo` 1.0, Nei `af_bella`, the shadow `am_onyx` 0.88; others in the episode's `voices`.
Face design: `"style": "A"` (Soft round: round head, glossy coloured eyes, small nose, full hair with a shine). Keep A for every episode.

## Story shape (what keeps people watching a Short)
18–24 beats; Short 50–57 s, long cut 60–80 s.
- **Conflict in the first 3 seconds**, shown, not explained (ep. 1: Bob waves, his shadow doesn't, then "I quit.").
- **Mostly dialogue.** The narrator only bridges (one short line at a time); characters argue, react, answer back.
- **Every line short** (2–8 words), one idea, a clear speaker. Questions and comebacks beat statements.
- **Three escalating gags** in the middle, each bigger than the last, each with a reaction shot.
- **Nei gets the dry punchline** at least once.
- **A turn** (someone says thank you / sorry / the truth), then **a role-reversal button that echoes the opening line**,
  so the end loops back into the start and people watch again.
- `next`: "Tomorrow on Maple Corner: …" promising tomorrow's problem.
Mark every beat `"short": true` except slow bridges; cut bridges first when the Short runs long.
## Episode format
`{id, title, next, names, voices, cast: {id: {at, look, face, noShadow, ghost, lying, copy, scale}}, beats, open, close, thumb_t}`
Beat: `{id, who: N|<cast id>, text, short, hold?, cam?: [spot, dist, yaw°, up] | [x, z, dist, yaw°, up], cam_s?, cut?, do: [...]}`
Camera: dist 6–8 one character, 10–14 two or a place, 18–20 for the closing shot (farther puts the camera behind a row of houses); yaw turns the camera around the target
(0 = from the street side); `up` raises it (m) to look down at the ground.
Actions: `walk {who, to, d, face?}`, `look {who, to | at_who}`, `wave`, `cheer`, `jump`, `panic`, `shrug`, `facepalm`,
`tap`, `lie`, `stand` (each `{who, at, d}`), `squash {prop, at}`. `at` = seconds into the beat or `"bID+sec"`.
Faces follow the action (panic, happy, flat, closed, annoyed) and mouths move on the character's own lines.

## Look (fixed)
Bright afternoon, the sun low from the left (long shadows to the right), soft depth of field, warm saturated grade. A dense, lived-in street: flower boxes and curtains in every window, lanterns and house numbers by the doors, bunting across the street, parked cars. Hard cut on every beat (`"cuts": true`) with a slow push-in, close shots (dist 4–5) for lines.
Captions: Baloo 2, white with a thick dark outline, one or two words at a time in the middle of the Short;
Bob's lines yellow, the shadow's lilac. Series tag top-left: `MAPLE CORNER · DAY NN`.
