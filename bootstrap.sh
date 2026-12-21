#!/bin/sh
# One-time setup in a fresh container: render/voice library + its deps + voice model + 3 sample packs.  sh bootstrap.sh
set -e
LIB=${LIB:-$HOME/lemo-opuscar}
PIN=439b98af08b04400f8fd8a8dd19cd773c0c96532   # tested library commit; bump only after a test build
if [ ! -d "$LIB/.git" ]; then
  git clone --quiet --filter=blob:none --no-checkout https://github.com/lemomo-ai/lemo-opuscar.git "$LIB"
  git -C "$LIB" sparse-checkout set --no-cone '/*' '!/styles/' '!/styleboard/' '!/docs/'
  git -C "$LIB" checkout --quiet $PIN
fi
export LEMO_OPUSCAR_HOME="$LIB"
sh "$LIB/plugin/skills/lemo-opuscar/scripts/setup.sh" deps voice
(cd "$LIB" && for p in freepats vsco2ce vcsl; do [ -d core/audio/instruments/$p ] || sh tools/fetch.sh instruments $p; done)
python3 -I "$(dirname "$0")/tools/fetch_assets.py" "$(cd "$(dirname "$0")" && pwd)"   # Poly Haven CC0 models, textures, sky (~40 MB)
echo "LIB=$LIB ready"
