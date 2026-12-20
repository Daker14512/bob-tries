# Maple Corner

A daily animated series: one small street corner, built as a Memphis-style tabletop model in three.js,
and every day one small story happens there. One episode JSON → a YouTube Short (vertical) and a long cut (horizontal).

```sh
sh bootstrap.sh          # once per fresh machine
sh make.sh ep001         # build both videos → episodes/ep001/out/
python3 upload.py ep001  # needs YT_CLIENT_ID / YT_CLIENT_SECRET / YT_REFRESH_TOKEN
```
`SERIES.md`: the place, the people, story rules and the episode format. Credits and licences: `NOTICE.md`.
