#!/usr/bin/env sh
# The AppImage brings its own WebKit, which can't use the system's sound plugins, so her voice stays silent
# without these. Collects only what playing her voice (WAV) needs and prints the folder. Before building an AppImage:
#   export GSTREAMER_PLUGINS_DIR="$(./scripts/sound-plugins.sh)"
# Without it Tauri copies every plugin on this PC: it works, but the AppImage gets much bigger.
set -e
from="/usr/lib/$(uname -m)-linux-gnu/gstreamer-1.0"
to="$(cd "$(dirname "$0")/.." && pwd)/src-tauri/target/sound-plugins"
rm -rf "$to"; mkdir -p "$to"
for p in app coreelements typefindfunctions playback wavparse audioconvert audioresample audiofx volume autodetect pulseaudio alsa; do
  cp "$from/libgst$p.so" "$to/" # a missing one stops the build: apt install gstreamer1.0-plugins-base -good -alsa
done
echo "$to"
