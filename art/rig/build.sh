#!/usr/bin/env sh
# Rebuilds ui/rig from ui/sprites and art/rig/rig.json. Needs uv, Node and a checkout of
# https://github.com/shinshin86/mesh-avatar-studio (MIT; built and reviewed at cbe7020) with `npm ci --ignore-scripts` done:
#   art/rig/build.sh ../mesh-avatar-studio
set -e
here=$(cd "$(dirname "$0")" && pwd); ui=$here/../../ui; studio=$(cd "$1" && pwd); project=$studio/projects/aiko-app
py="uv run -q --with numpy --with pillow --with opencv-python-headless"
mkdir -p "$project/work" "$ui/rig"; cd "$studio"
$py "$here/build.py" source "$project/source.png"
cp "$here/rig.json" "$project/rig.draft.json"
npm run -s validate-rig -- "$project/rig.draft.json"
$py tools/build-layers.py projects/aiko-app --rig rig.draft.json
$py "$here/build.py" assets "$project" "$ui/rig"
# the engine as one file, with its licence
{ echo '/*! mesh-avatar engine, https://github.com/shinshin86/mesh-avatar-studio (cbe7020)'; cat LICENSE; echo '*/'; } > "$project/work/banner.txt"
# Changes to it, all for layers of her own (see patch.py)
rm -rf "$project/work/src"; cp -r packages/runtime/src "$project/work/src"
python3 "$here/patch.py" "$project/work/src/engine"
npx --no-install esbuild "$project/work/src/engine/index.ts" --bundle --format=esm --minify --target=es2022 --legal-comments=inline --outfile="$project/work/engine.js"
cat "$project/work/banner.txt" "$project/work/engine.js" > "$ui/rig/mesh-avatar.js"
