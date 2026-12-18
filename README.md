# bob-tries
**Bob Tries** — a daily stick-figure comedy. One episode JSON → a YouTube Short (vertical) and a long cut (horizontal).

```sh
sh bootstrap.sh          # once per fresh machine
sh make.sh ep001         # build both videos → episodes/ep001/out/
python3 upload.py ep001  # needs YT_CLIENT_ID / YT_CLIENT_SECRET / YT_REFRESH_TOKEN
```
See `SERIES.md` for the characters, story rules and episode format. Font: Jost (SIL OFL).
