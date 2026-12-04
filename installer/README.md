# Install AIKO

The ready-made installers are on the **[Releases page](https://github.com/aikeptoffline-cyber/aiko/releases)**, not in this folder (this folder holds the scripts they're built from).

## Windows 10/11

**[Download AIKO-Setup-2.10.0-beta.exe](https://github.com/aikeptoffline-cyber/aiko/releases/download/v2.10.0/AIKO-Setup-2.10.0-beta.exe)** and run it.

It installs WebView2 and Ollama if they're missing, asks **2B or 4B** and downloads only the model you pick. The beta isn't code-signed yet: when Windows warns you, choose "More info", then "Run anyway".

## macOS and Linux

```bash
curl -fsSL https://raw.githubusercontent.com/aikeptoffline-cyber/aiko/main/installer/install.sh | bash
```

Or download the package yourself from the [Releases page](https://github.com/aikeptoffline-cyber/aiko/releases): `.dmg` for Apple Silicon (`aarch64`) or Intel (`x64`) Macs; `.deb`, `.rpm` or `.AppImage` for Linux.

## What's in this folder

| File | What it is |
|---|---|
| `aiko.iss` | Inno Setup script that builds the Windows installer |
| `setup-deps.ps1` | Run by the Windows installer: installs WebView2, Ollama and the model |
| `install.sh` | The macOS and Linux installer above |
| `TESTERS.txt` | Notes for beta testers |
