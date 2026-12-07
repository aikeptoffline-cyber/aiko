//! Game mode: while a game or a heavy graphics program runs, her model moves out of the graphics card into
//! regular RAM (Ollama on the CPU), and back when they close. Found from the running programs: games by
//! the launcher folders they're installed in, graphics programs by name (plus `heavy_apps` in config.json).

use std::path::Path;
use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};

/// Folders games are installed in, lowercase with forward slashes.
const GAME_DIRS: [&str; 10] = ["/steamapps/common/", "/epic games/", "/xboxgames/", "/riot games/", "/gog galaxy/games/",
    "/gog games/", "/ea games/", "/ubisoft game launcher/games/", "/rockstar games/", "/battle.net/games/"];
/// Launchers and helpers inside those folders that aren't games.
const NOT_GAMES: [&str; 8] = ["/epic games/launcher/", "/steamworks shared/", "/steam linux runtime", "/riot client/",
    "launcher", "crashreport", "easyanticheat", "unitycrashhandler"];

/// Heavy graphics programs, by process name (lowercase, without .exe): a name matches when it starts with one.
const HEAVY_APPS: [&str; 27] = ["blender", "photoshop", "afterfx", "adobe premiere pro", "adobe after effects",
    "adobe substance 3d", "resolve", "acad", "sldworks", "fusion360", "revit", "rhino", "3dsmax", "maya",
    "cinema 4d", "unrealeditor", "ue4editor", "ue5editor", "unity", "houdini", "zbrush", "sketchup", "inventor",
    "keyshot", "marvelousdesigner", "substance painter", "nuke"];

/// What's running that wants the graphics card, if anything: a display name like "Blender" or "Cyberpunk2077".
pub fn find(extra: &[String]) -> Option<String> {
    let mut sys = System::new();
    sys.refresh_processes_specifics(ProcessesToUpdate::All, true, ProcessRefreshKind::nothing().with_exe(UpdateKind::OnlyIfNotSet));
    sys.processes().values().find_map(|p| {
        let name = p.name().to_string_lossy().to_lowercase();
        classify(name.trim_end_matches(".exe"), p.exe(), extra)
    })
}

/// The program's file name without its extension. Splits on both `/` and `\`, since Linux's `Path` treats a
/// Windows path (a Wine or Proton game, or the tests) as one long name.
fn stem(name: &str, exe: Option<&Path>) -> String {
    let file = exe.map(|e| e.to_string_lossy().rsplit(['/', '\\']).next().unwrap_or_default().to_string());
    match file.filter(|f| !f.is_empty()) {
        Some(f) => Path::new(&f).file_stem().map_or(f.clone(), |s| s.to_string_lossy().into_owned()),
        None => name.to_string(),
    }
}

/// Whether one process is a game or heavy program; its display name if so.
pub fn classify(name: &str, exe: Option<&Path>, extra: &[String]) -> Option<String> {
    if HEAVY_APPS.iter().any(|a| name.starts_with(a))
        || extra.iter().any(|a| !a.trim().is_empty() && name.starts_with(&a.trim().to_lowercase())) {
        return Some(stem(name, exe));
    }
    let path = exe?.to_string_lossy().to_lowercase().replace('\\', "/");
    (GAME_DIRS.iter().any(|d| path.contains(d)) && !NOT_GAMES.iter().any(|n| path.contains(n))).then(|| stem(name, exe))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn games_and_apps() {
        let c = |name: &str, path: &str| classify(name, Some(Path::new(path)), &[]);
        assert_eq!(c("blender", r"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe").as_deref(), Some("blender"));
        assert_eq!(c("photoshop", r"C:\Program Files\Adobe\Adobe Photoshop 2026\Photoshop.exe").as_deref(), Some("Photoshop"));
        assert_eq!(c("acad", r"C:\Program Files\Autodesk\AutoCAD 2026\acad.exe").as_deref(), Some("acad"));
        assert_eq!(c("cyberpunk2077", r"D:\SteamLibrary\steamapps\common\Cyberpunk 2077\bin\x64\Cyberpunk2077.exe").as_deref(), Some("Cyberpunk2077"));
        assert_eq!(c("fortniteclient-win64-shipping", r"C:\Program Files\Epic Games\Fortnite\FortniteGame\Binaries\Win64\FortniteClient-Win64-Shipping.exe").is_some(), true);
        assert_eq!(c("epicgameslauncher", r"C:\Program Files (x86)\Epic Games\Launcher\Portal\Binaries\Win64\EpicGamesLauncher.exe"), None);
        assert_eq!(c("steam", r"C:\Program Files (x86)\Steam\steam.exe"), None);
        assert_eq!(c("notepad", r"C:\Windows\notepad.exe"), None);
        assert_eq!(c("hl2_linux", "/home/a/.local/share/Steam/steamapps/common/Half-Life 2/hl2_linux").as_deref(), Some("hl2_linux"));
        assert_eq!(classify("bambu-studio", None, &["Bambu".into()]).as_deref(), Some("bambu-studio"));
    }

    #[test]
    #[ignore] // prints what's running now
    fn running_now() { println!("{:?}", find(&[])); }
}
