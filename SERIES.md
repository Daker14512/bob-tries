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
- Squash-and-spring props: `fountain`, `bench`, `bus_stop`, `sundial`, `bob_house`, `nei_house`.

## People (`chars.js` `LOOKS`; face style A for everyone)
| id | name | look | voice | role |
|---|---|---|---|---|
| `bob` | Bob | orange mop, coral hoodie | `am_echo` 1.0 | cheerful, overconfident, says what he shouldn't |
| `nei` | Nei | black bob, round glasses, mint sweater | `af_bella` 1.0 | dry, unimpressed, the punchline |
| `baker` | Mr. Bun | chef's toque, moustache, white jacket (cast `scale` 1.28) | `bm_lewis` 0.95 | proud baker, small fibs |
| `granny` | Granny Rose | grey bun, glasses, purple cardigan (`scale` 0.92) | `bf_emma` 0.9 | sweet, fierce about her croissant |
| `leo` | Leo | backwards blue cap, yellow tee (`scale` 0.74) | `am_puck` 1.12 | the kid who blurts everything |
| `dot` | Dot | mail carrier: blue uniform and cap, ponytail, satchel | `af_sarah` 1.0 | brisk, secretly afraid of the dog |
| `dog` | Biscuit | a small tan dog (side view) | `am_onyx` 0.82 | thinks in a deep, very serious voice |
| `N` | narrator | | `bm_fable` 0.95 | short bridges only |
Use 4+ characters per episode. Set the cast's `look` to one of these ids (the id itself works too).
Thoughts: a beat with `"thought": true` is heard as a thought (bubble over the head, pale-blue slanted caption,
echo in the mix, mouth closed). Lines a character says aloud have no flag.
Built-in life (no JSON needed): listeners turn toward whoever is speaking, talkers gesture, everyone blinks,
everyone startles when a thought slips out, and when the narrator has a thought (`"who": "N", "thought": true`)
the whole cast stares into the camera. A meta twist like that makes a strong last beat.

## Format: "What if there were no ___?"
Every episode asks one question: what would happen if something everyday disappeared or stopped
(shadows, gravity, money, the internet, colours, sound, the bus, bread, keys, night…), and Maple Corner lives through it.
Title: `What If ___?` (≤ 40 chars). `kicker`: `MAPLE CORNER · WHAT IF #N`.
Shape (Short 50–57 s, long cut 55–75 s, 18–22 beats):
1. **The question in the first line**, over a picture that already shows it starting (ep. 1: "What if every shadow on Earth disappeared?").
2. **It happens to Bob first**, personally and funny (his shadow quits).
3. **It spreads to the whole corner** with one big visual (every shadow on the street fades: `shadowsOff`).
4. **Two or three real facts**, each one line from the narrator, each immediately *shown* as a gag on the corner
   (no shadows → the brain can't tell what touches the ground → Bob and Nei float; shadows told time → the sundial is blank).
   Facts must be true and simple; no numbers you are not sure of.
5. **Dialogue between the facts**: Bob panics, Nei gets the dry punchline ("Ask your shadow.").
6. **The fix**, small and human (a thank-you), and the world comes back.
7. **A button that echoes the opening** (Nei greets the shadow, not Bob), so the end loops into the start.
8. `next`: "Next time on Maple Corner: what if ___?"
Lines short (2–10 words), one idea each. Mark every beat `"short": true` except slow bridges; cut those first when the Short runs long.
Tools for the world changing: `shadowsOff: [from, to]` (all cast shadows fade out and back), `float {who, at, until}`,
`until: "bID+sec"` on any action, props to squash (`fountain`, `bench`, `bus_stop`, `sundial`, the houses).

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
