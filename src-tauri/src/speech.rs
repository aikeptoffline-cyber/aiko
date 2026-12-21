//! Her voice: an offline neural voice (Kokoro-82M, Apache-2.0, voice "Bella") run by sherpa-onnx, the same on
//! Windows, macOS and Linux. The voice model (a 304 MB download) is downloaded once into the app data folder;
//! after that everything runs locally. Text is phonemized with espeak-ng (via piper-phonemize, GPL-3.0).

use base64::Engine;
use sherpa_onnx::{GenerationConfig, OfflineTts, OfflineTtsConfig, OfflineTtsKokoroModelConfig, OfflineTtsModelConfig};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

// The full-precision model: on a Ryzen 5 4600H it spoke 3-4x faster than the smaller int8 one (which was
// slower than real time), so the bigger download is worth it.
pub const VOICE: &str = "kokoro-en-v0_19";
const URL: &str = "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-en-v0_19.tar.bz2";
/// The one Kokoro voice she uses: 1 = af_bella (0 af, 2 af_nicole, 3 af_sarah, 4 af_sky; 5-10 are male or British).
const SPEAKER: i32 = 1;
/// Voices from older versions, deleted once the new one is in place.
const OLD_VOICES: &[&str] = &["vits-piper-en_US-kristin-medium-int8"];

pub struct Speech {
    dir: PathBuf, // <app data>/voices
    tts: Mutex<Option<std::sync::Arc<OfflineTts>>>,
}

impl Speech {
    pub fn new(app_data: &Path) -> Self {
        Self { dir: app_data.join("voices"), tts: Mutex::new(None) }
    }

    fn voice_dir(&self) -> PathBuf { self.dir.join(VOICE) }

    pub fn installed(&self) -> bool { find_model(&self.voice_dir()).is_some() }

    /// Downloads and unpacks the voice if it isn't here yet; `progress` gets 0-100.
    pub fn install(&self, mut progress: impl FnMut(u32)) -> Result<(), String> {
        if self.installed() { return Ok(()); }
        std::fs::create_dir_all(&self.dir).map_err(|e| e.to_string())?;
        let resp = ureq::get(URL).call().map_err(|e| format!("voice download failed: {e}"))?;
        let total: u64 = resp.header("Content-Length").and_then(|v| v.parse().ok()).unwrap_or(319_000_000);
        // unpack while it downloads, into a temp folder, then rename, so a half-unpacked voice is never used
        let tmp = self.dir.join(format!("{VOICE}.part"));
        let _ = std::fs::remove_dir_all(&tmp);
        let counted = Counted { inner: resp.into_reader(), read: 0, total, last: 0, progress: &mut progress };
        tar::Archive::new(bzip2::read::BzDecoder::new(counted)).unpack(&tmp).map_err(|e| format!("voice download failed: {e}"))?;
        let inner = tmp.join(VOICE);
        let from = if inner.is_dir() { inner } else { tmp.clone() };
        let _ = std::fs::remove_dir_all(self.voice_dir());
        std::fs::rename(&from, self.voice_dir()).map_err(|e| e.to_string())?;
        let _ = std::fs::remove_dir_all(&tmp);
        for old in OLD_VOICES { let _ = std::fs::remove_dir_all(self.dir.join(old)); }
        if self.installed() { Ok(()) } else { Err("the voice archive had no model in it".into()) }
    }

    fn engine(&self) -> Result<std::sync::Arc<OfflineTts>, String> {
        let mut slot = self.tts.lock().unwrap();
        if let Some(t) = slot.as_ref() { return Ok(t.clone()); }
        let dir = self.voice_dir();
        let model = find_model(&dir).ok_or("voice not installed")?;
        let config = OfflineTtsConfig {
            model: OfflineTtsModelConfig {
                kokoro: OfflineTtsKokoroModelConfig {
                    model: Some(model.to_string_lossy().into_owned()),
                    voices: Some(dir.join("voices.bin").to_string_lossy().into_owned()),
                    tokens: Some(dir.join("tokens.txt").to_string_lossy().into_owned()),
                    length_scale: 1.0,
                    ..Default::default()
                },
                // Kokoro is heavier than the old Piper voice: half the cores (2 to 4) keeps her first word quick
                num_threads: std::thread::available_parallelism().map_or(2, |n| (n.get() / 2).clamp(2, 4)) as i32,
                ..Default::default()
            },
            ..Default::default()
        };
        let tts = std::sync::Arc::new(OfflineTts::create(&config).ok_or("couldn't load the voice")?);
        *slot = Some(tts.clone());
        Ok(tts)
    }

    /// One sentence as a 16-bit mono WAV, base64-encoded for the page to play.
    pub fn say(&self, text: &str) -> Result<String, String> {
        self.say_as(text, SPEAKER)
    }

    fn say_as(&self, text: &str, sid: i32) -> Result<String, String> {
        let tts = self.engine()?;
        let lang = match tts.lang() { l if l.is_empty() => "en-us".to_string(), l => l };
        let ph = piper_phonemize::phonemize(text, &lang).ok_or("couldn't phonemize that")?;
        let codepoints: Vec<Vec<i32>> = (0..ph.num_sentences()).filter_map(|i| ph.get_phonemes(i)).filter(|p| !p.is_empty()).collect();
        if codepoints.is_empty() { return Ok(String::new()); }
        let config = GenerationConfig { sid, speed: 1.0, phoneme_codepoints: Some(codepoints), ..Default::default() };
        let audio = tts.generate_with_config("", &config, None::<fn(&[f32], f32) -> bool>).ok_or("speech failed")?;
        Ok(base64::engine::general_purpose::STANDARD.encode(wav(audio.samples(), audio.sample_rate() as u32)))
    }
}

/// Passes the download through, reporting how far along it is (0-100).
struct Counted<'a, R, F: FnMut(u32)> { inner: R, read: u64, total: u64, last: u32, progress: &'a mut F }

impl<R: Read, F: FnMut(u32)> Read for Counted<'_, R, F> {
    fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
        let n = self.inner.read(buf)?;
        self.read += n as u64;
        let pct = (self.read * 100 / self.total.max(1)).min(100) as u32;
        if pct != self.last { self.last = pct; (self.progress)(pct); }
        Ok(n)
    }
}

/// The voice's .onnx file, wherever the archive put it.
fn find_model(dir: &Path) -> Option<PathBuf> {
    std::fs::read_dir(dir).ok()?.flatten().map(|e| e.path())
        .find(|p| p.extension().is_some_and(|x| x == "onnx"))
        .filter(|_| dir.join("tokens.txt").exists() && dir.join("voices.bin").exists())
}

fn wav(samples: &[f32], rate: u32) -> Vec<u8> {
    let data = (samples.len() * 2) as u32;
    let mut out = Vec::with_capacity(44 + data as usize);
    out.extend_from_slice(b"RIFF");
    out.extend_from_slice(&(36 + data).to_le_bytes());
    out.extend_from_slice(b"WAVEfmt ");
    out.extend_from_slice(&16u32.to_le_bytes());
    out.extend_from_slice(&1u16.to_le_bytes()); // PCM
    out.extend_from_slice(&1u16.to_le_bytes()); // mono
    out.extend_from_slice(&rate.to_le_bytes());
    out.extend_from_slice(&(rate * 2).to_le_bytes());
    out.extend_from_slice(&2u16.to_le_bytes());
    out.extend_from_slice(&16u16.to_le_bytes());
    out.extend_from_slice(b"data");
    out.extend_from_slice(&data.to_le_bytes());
    for s in samples { out.extend_from_slice(&((s.clamp(-1.0, 1.0) * 32767.0) as i16).to_le_bytes()); }
    out
}

#[cfg(test)]
mod tests {
    /// Downloads the real voice (304 MB) into a temp folder and speaks a sentence in each female voice,
    /// saved as hello-<sid>.wav to compare them: `cargo test -- --ignored`
    #[test]
    #[ignore]
    fn speaks() {
        let dir = std::env::temp_dir().join("aiko-voice-test");
        let s = super::Speech::new(&dir);
        s.install(|_| {}).unwrap();
        for sid in 0..5 {
            let t = std::time::Instant::now();
            let b64 = s.say_as("Hello! I'm Aiko. I run entirely on your computer, so nothing you tell me leaves it. Shall we get to work?", sid).unwrap();
            let wav = base64::Engine::decode(&base64::engine::general_purpose::STANDARD, b64).unwrap();
            eprintln!("voice {sid}: {:.2} s of speech in {:.2} s", (wav.len() - 44) as f32 / 48000.0, t.elapsed().as_secs_f32());
            assert!(wav.len() > 44 + 48000, "expected over a second of audio, got {} bytes", wav.len());
            std::fs::write(dir.join(format!("hello-{sid}.wav")), wav).unwrap();
        }
    }

    #[test]
    fn wav_header() {
        let w = super::wav(&[0.0, 1.0, -1.0], 22050);
        assert_eq!(&w[..4], b"RIFF");
        assert_eq!(w.len(), 44 + 6);
        assert_eq!(&w[44..], &[0, 0, 0xFF, 0x7F, 0x01, 0x80]);
    }
}
