# AIKO: a free, offline anime AI desktop companion

![AIKO, an anime AI desktop companion with long purple hair and a headset](art/readme/aiko-banner.jpg)

**AIKO** (**A**.**I**. **K**ept **O**ffline) is a free, open-source anime desktop companion whose AI runs entirely on your own computer. She sits on your taskbar in a transparent, always-on-top window. She chats with you through a local AI model ([Ollama](https://ollama.com)), remembers you, reads your notes and can look at your screen. She also talks with an offline voice. Her AI engine runs 100% offline. She connects to the internet only for tasks that need it: web searches, pages you ask her about, and the weather. She runs on Windows, macOS and Linux.

- **Private:** the AI model, your memories and your chats stay on your PC. No account, no subscription, no cloud AI.
- **Free and open source:** GPL-3.0, written in Rust with Tauri 2.
- **Light:** the small brain is 1.9 GB and runs without a graphics card. She moves out of your GPU while you game.
- **Alive:** she breathes, blinks, follows your cursor and switches between a dozen poses. She has a dry, teasing sense of humour.

## Install

Every installer asks which brain size you want and downloads only that one (plus the small `nomic-embed-text` model her memory uses):
- **4B, the default** (Google Gemma 4 E4B, `gemma4:e4b`, 6.6 GB): sharper, uses her tools more reliably, reads pictures better and understands more languages. Best with 6 GB+ of GPU memory or an Apple Silicon Mac with 16 GB; with less, part of it runs on the processor.
- **2B** (Qwen3-VL, `qwen3-vl:2b-instruct`, 1.9 GB): lighter and faster, runs on any computer, even without a graphics card.

You can switch later with the **2B / 4B** button; the other model downloads the first time you switch.

**Windows 10/11:** **[download AIKO-Setup-2.11.3-beta.exe](https://github.com/aikeptoffline-cyber/aiko/releases/download/v2.11.3/AIKO-Setup-2.11.3-beta.exe)** (all versions are on [Releases](../../releases)) and run it. It installs WebView2 and Ollama if they're missing. The beta isn't code-signed: choose "More info" and "Run anyway".

**macOS 11+ and Linux (x86_64):**
```bash
curl -fsSL https://raw.githubusercontent.com/aikeptoffline-cyber/aiko/main/installer/install.sh | bash
```
It installs Ollama if needed, downloads your chosen model, and installs the newest AIKO release (`.dmg` on macOS; `.deb`, `.rpm` or `.AppImage` on Linux). Add `-s -- --model 4b` after `bash` to skip the question. You can also download the packages from [Releases](../../releases) yourself. On macOS the beta isn't signed by Apple: the script clears the quarantine flag for you; if you install the `.dmg` by hand, right-click AIKO and choose Open the first time. macOS asks for Screen Recording permission the first time she looks at your screen.

## What she does
- **Talks, with personality:** dry, acidic humour; she questions your plans before agreeing, admits it with a joke when you prove her wrong, and turns gentle when you sound down.
- **Remembers you:** facts you tell her become long-term memories, recalled by meaning. ☰ → forget memories and chat older than a day, week, month or year.
- **Second brain:** drop `.md` or `.txt` notes in `Documents/AIKO Brain` (📚 opens it). She indexes them locally and cites the note she used. Say "note this down" and she writes one.
- **Learns from the web:** "search for…", "research…", or a pasted link runs a real search or reads the page. What she reads on trusted sites (official vendors, Wikipedia, `.gov`/`.edu`, major news; edit `trusted_sites` in `config.json`) is kept as notes in `AIKO Brain/Learned from the web`, with the source and date.
- **Sees your screen:** 👁 looks at all your monitors now; ◎ lets her glance every 45 s (15 s while you game) and react; 📓 is an opt-in screen journal.
- **Pictures:** paste one with Ctrl+V (Cmd+V) or drag it onto her.
- **Voice:** an offline neural voice (Kokoro, voice "Bella"), the same on every platform. She starts quiet (text only); the voice button cycles 🔇 quiet → 🤐 taped (no voice, no comments of her own) → 🔊 speaks. She downloads her voice once (304 MB) the first time she speaks.
- **Schedule:** "remind me to call mom tomorrow at 6", "I have a dentist appointment on Friday at 3pm", "what's on my schedule?". She reminds you on time, 15 minutes ahead for appointments set well in advance, and tells you what you missed while she was closed. ☰ → 📅 Schedule lists, adds and removes them.
- **Gaming breaks:** when she sees you've been playing for 1, 2 (default) or 3 hours (☰ to choose, or Off), she tells you to take a break, then again every 30 minutes.
- **Game mode (on by default):** while a game (Steam, Epic, Xbox, Riot, GOG, EA, Ubisoft, Rockstar, Battle.net) or a heavy graphics program (Blender, Photoshop, AutoCAD, SolidWorks, Fusion 360, Revit, Maya, DaVinci Resolve, Unreal, Unity…) runs, she moves out of your graphics card into regular RAM, and back when it closes. Toggle it in ☰. Add your own programs with `"heavy_apps": ["myapp"]` in config.json.
- **Share a clip:** ☰ → 🎬 writes a short narration of what she's been up to (no names or private details), you edit it, and she records a vertical video of herself saying it in her voice, plus a picture. Nothing is posted: you watch it, tick that nothing private is in it, and it's saved to `Videos/AIKO` for you to post.
- **Incognito:** ☰ → 🕶 Incognito: nothing from that chat is kept (no history, memories, web notes or journal). She wears sunglasses while it's on.
- **Feels alive:** she moves like a VTuber: she turns, tilts and leans, her hair swings, her eyes follow your cursor and her mouth follows her voice. She switches between a dozen poses and wears accessories (tape, sunglasses).

## AIKO compared with cloud AI companion apps
| | AIKO | Cloud companion apps (Character.AI, Replika and similar) |
|---|---|---|
| Where the AI runs | On your computer, through Ollama | On the company's servers |
| Your chats and memories | Stay on your computer | Sent to and stored by the company |
| Account | None | Required |
| Price | Free | Free tier, plus paid subscriptions |
| Works without internet | Yes, once installed (except web search and weather) | No |
| Lives on your desktop | Yes: a transparent window over your other apps | In a browser tab or phone app |
| Sees your screen | Yes, when you ask or switch it on | No |
| Source code | Open (GPL-3.0) | Closed |

## FAQ

### Is AIKO free?
Yes. AIKO is free and open source under the GPL-3.0. There is no account, subscription or paid tier.

### Does AIKO work offline?
Yes. Once AIKO and her model are installed, chatting, memory, notes, screen vision and her voice all run on your computer without internet. Only three things go online, and only when a question needs them: web searches (DuckDuckGo), web pages you ask her about, and the weather (Open-Meteo).

### What computer do I need to run AIKO?
The 2B brain (1.9 GB) runs on any Windows 10/11, macOS 11+ or x86_64 Linux computer, even without a graphics card. The 4B brain (6.6 GB) is smarter. It works best with 6 GB or more of GPU memory, or on an Apple Silicon Mac with 16 GB. Her voice is another 304 MB download.

### Which AI model does AIKO use?
AIKO uses models that can see images, through Ollama: Qwen3-VL 2B (`qwen3-vl:2b-instruct`) or Gemma 4 E4B (`gemma4:e4b`). Her memory uses `nomic-embed-text`. You can point `chat_model` in `config.json` at another Ollama model. For screen vision and pictures, choose a model that can see images.

### Will AIKO slow down my games?
Game mode is on by default. While a game or a heavy graphics program runs, she moves her model out of your graphics card into regular RAM. When it closes, she moves it back. Game mode recognises Steam, Epic, Xbox, Riot, GOG, EA, Ubisoft, Rockstar and Battle.net games, Wine and Proton games on Linux, and programs like Blender or Photoshop. Her model also unloads after 2 idle minutes.

### Can I rename her or change how she looks?
Yes. Set `name` in `config.json` to rename her. To give her a 3D look, drop a `.vrm` model file on her window. Her 2D poses are in `art/` with the scripts that make them.

### Why does Windows or macOS warn about the installer?
The beta isn't code-signed yet. On Windows, choose "More info" and then "Run anyway". On macOS, the install script clears the quarantine flag. If you install the `.dmg` by hand, right-click AIKO and choose Open the first time. You can read every line of the source here and build it yourself.

## Where things live
| | Windows | macOS | Linux |
|---|---|---|---|
| Settings, memories, chat, voice | `%APPDATA%\local.companion` | `~/Library/Application Support/local.companion` | `~/.local/share/local.companion` |
| Second brain | `Documents\AIKO Brain` | `~/Documents/AIKO Brain` | `~/Documents/AIKO Brain` |

`config.json` there takes `name`, `chat_model`, `embed_model`, `location` (default place for the weather), `brain_dir`, `trusted_sites` and `forget_after`. Only web search (DuckDuckGo), web pages you ask about, and the weather (Open-Meteo) go online, and only when a question needs them.

## Build from source
1. Install [Rust](https://rustup.rs) and [Ollama](https://ollama.com). Windows also needs the Visual Studio C++ Build Tools; Linux needs the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) plus `libpipewire-0.3-dev libgbm-dev libclang-dev` for screen capture (see `.github/workflows/build.yml`).
2. `ollama pull qwen3-vl:2b-instruct` and `ollama pull nomic-embed-text`.
3. Fetch the 3D libraries for the optional VRM mode: `./scripts/vendor.sh` (or `./setup.ps1` on Windows).
4. `cd src-tauri` and `cargo build --release`. The app is a single file with the UI built in.
   - Windows: if the project sits in a deep folder, linking fails with `LNK1104` (260-character path limit). Build to a short folder with `$env:CARGO_TARGET_DIR="$env:LOCALAPPDATA\companion-build"`, and since that folder isn't named `target`, also point `ESPEAK_NG_DATA_PATH` at the `espeak-ng-data.tar.bz2` that `piper-phonemize-sys` leaves in it.
5. Installers: `npx @tauri-apps/cli@2 build` makes the `.dmg`/`.deb`/`.rpm`/`.AppImage`; Windows uses Inno Setup (`installer/aiko.iss`). Pushing a `v*` tag runs `.github/workflows/build.yml`, which builds all of them and attaches them to the release.

## Art
Her poses live in `art/gen`, generated as edits of one master image so they share a canvas. `art/key.ps1` keys them off the green background into `ui/sprites`; `art/arms.ps1` cuts her arms into separate swinging layers; `art/accessories.ps1` cuts accessories (`art/accessories/<name>.png`, the master pose wearing the item) into overlays. To add a pose, generate it in Gemini as an edit of `art/gen/master.png` on the same #00FF00 background and run the scripts. Her moving rig (`ui/rig`) is built from those sprites by `art/rig/build.sh`: run it again after changing her art. PCs without WebGL show the plain sprites. Drop a `.vrm` file on her window to switch her to 3D.

**Accessories.** ☰ → 👗 Accessories puts items on her. Each item fills one spot (eyes, mouth, neck, head, waist…): a new item replaces the one already in that spot. Items move with the part of her they're worn on. Head items sway and turn with her head, chest and neck items breathe with her, and waist items stay still. To add your own, put a 687×1024 transparent PNG of the item, drawn on the master pose's canvas, in the `accessories` folder in her data (see "Where things live"). You can describe it in `accessories/accessories.json`:
```json
{ "choker": { "label": "Choker", "slot": "neck", "layer": "upper" } }
```
`layer` is `head`, `upper` (chest and neck) or `lower` (waist and legs).

## Light by design
- The AI model unloads from memory after 2 idle minutes; automatic glances skip the model when the screen hasn't changed.
- Screenshots are cut down to 1024 px; her past replies go back to the model cut short.

## License
AIKO is free software under the [GNU GPL v3.0 or later](LICENSE). She moves with the [mesh-avatar](https://github.com/shinshin86/mesh-avatar-studio) engine (MIT). Her voice uses [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) (Apache-2.0) and [piper-phonemize](https://crates.io/crates/piper-phonemize) with espeak-ng (GPL-3.0); the voice is [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0).
