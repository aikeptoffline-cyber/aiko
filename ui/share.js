// Share clip: a vertical 720x1280 video of her, narrating in her own voice what she's been up to, with captions
// and a GitHub end card. Drawn on a canvas and recorded in real time with MediaRecorder (MP4 where the web view
// can, else WebM), plus a still picture of her. Nothing is posted: the user checks the clip and saves it.
const { invoke } = window.__TAURI__.core;

const W = 720, H = 1280, FPS = 30;
const POSE = { charming: 'master', joyful: 'joyful', laughing: 'laughing', teasing: 'teasing', surprised: 'surprised' };
const TALK = { master: 'talk', teasing: 'teasing_talk' }; // poses with a mouth-open twin
const TAGLINE = 'anime A.I. desktop companion · 100% offline';
const LINK = 'github.com/aikeptoffline-cyber/aiko';

const load = (src) => new Promise((ok, fail) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = () => fail(new Error(`missing ${src}`));
  img.src = src;
});

// a pose with its irises drawn in, looking straight ahead (the avatar masks them to the eye whites)
async function pose(name) {
  const [body, eyes, iris] = await Promise.all([load(`sprites/${name}.png`), load(`sprites/${name}-eyes.png`), load(`sprites/${name}-iris.png`)]);
  const c = document.createElement('canvas');
  c.width = body.width; c.height = body.height;
  const g = c.getContext('2d');
  const e = document.createElement('canvas');
  e.width = body.width; e.height = body.height;
  const eg = e.getContext('2d');
  eg.drawImage(iris, 0, 0);
  eg.globalCompositeOperation = 'destination-in';
  eg.drawImage(eyes, 0, 0);
  g.drawImage(body, 0, 0);
  g.drawImage(e, 0, 0);
  return c;
}

const sentences = (text) => (text.match(/[^.!?…]+[.!?…]*/g) ?? []).map((s) => s.trim()).filter(Boolean);

function wrap(g, text, width) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (g.measureText(next).width > width && line) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function box(g, lines, y, size, fg, bg) {
  g.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const lh = size * 1.3;
  const w = Math.max(...lines.map((l) => g.measureText(l).width)) + 40;
  const h = lines.length * lh + 22;
  g.fillStyle = bg;
  g.beginPath();
  g.roundRect((W - w) / 2, y - h / 2, w, h, 16);
  g.fill();
  g.fillStyle = fg;
  lines.forEach((l, i) => g.fillText(l, W / 2, y - h / 2 + 11 + lh * (i + 0.5)));
}

function pickType() {
  for (const [type, ext] of [['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'mp4'], ['video/mp4', 'mp4'],
    ['video/webm;codecs=vp9,opus', 'webm'], ['video/webm', 'webm']]) {
    if (window.MediaRecorder?.isTypeSupported(type)) return { type, ext };
  }
  return null;
}

/// Makes the clip. onStatus gets short progress lines. Returns { video, ext, picture } (Blobs).
export async function makeClip(text, mood, onStatus = () => {}) {
  const fmt = pickType();
  if (!fmt) throw new Error("this system can't record video");
  const lines = sentences(text);
  if (!lines.length) throw new Error('nothing to say');

  onStatus('getting her voice ready…');
  const ctx = new AudioContext();
  const audio = [];
  for (const [i, line] of lines.entries()) {
    onStatus(`recording her voice ${i + 1}/${lines.length}…`);
    const b64 = await invoke('speak', { text: line });
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    audio.push(await ctx.decodeAudioData(bytes.buffer));
  }

  const base = POSE[mood] ?? 'master';
  const [still, talk, blink] = await Promise.all([pose(base), TALK[base] ? pose(TALK[base]) : null, base === 'master' ? pose('blink') : null]);

  // timeline: a short lead, the sentences back to back, then the end card
  const LEAD = 0.5, GAP = 0.2, END = 2.5;
  let t = LEAD;
  const parts = audio.map((buf, i) => { const p = { start: t, end: t + buf.duration, text: lines[i] }; t += buf.duration + GAP; return p; });
  const total = t - GAP + END;

  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#1b1030'); sky.addColorStop(0.55, '#3a1d4f'); sky.addColorStop(1, '#e0708a');
  const s = 960 / still.height; // her height on the canvas
  const fw = still.width * s;

  function draw(now) {
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.font = '800 88px "Segoe UI", system-ui, sans-serif';
    g.fillText('AIKO', W / 2, 130);
    g.font = '500 28px "Segoe UI", system-ui, sans-serif';
    g.fillStyle = '#e9d9ff';
    g.fillText(TAGLINE, W / 2, 178);

    const part = parts.find((p) => now >= p.start && now < p.end);
    let frame = still;
    if (part && talk && Math.floor(now * 7) % 2 === 0) frame = talk;
    else if (!part && blink && now % 3.7 < 0.13) frame = blink;
    const breathe = 1 + Math.sin(now * 2.2) * 0.006;
    const nod = part && !talk ? Math.sin(now * 9) * 3 : 0;
    g.drawImage(frame, (W - fw * breathe) / 2, H - 960 * breathe + nod, fw * breathe, 960 * breathe);

    g.font = '600 38px "Segoe UI", system-ui, sans-serif';
    if (part) box(g, wrap(g, part.text, W - 120), 1040, 38, '#ffffff', 'rgba(15, 10, 25, .78)');
    if (now > total - END) {
      g.font = '600 34px "Segoe UI", system-ui, sans-serif';
      box(g, ['Free & open source', LINK], 1040, 34, '#1b1030', 'rgba(255, 255, 255, .92)');
    }
  }

  // the still: her mid-sentence, caption on
  draw(parts[0].start + 0.05);
  const picture = await new Promise((ok) => canvas.toBlob(ok, 'image/png'));

  onStatus('recording the clip…');
  const out = ctx.createMediaStreamDestination();
  const stream = new MediaStream([...canvas.captureStream(FPS).getVideoTracks(), ...out.stream.getAudioTracks()]);
  const rec = new MediaRecorder(stream, { mimeType: fmt.type, videoBitsPerSecond: 4_000_000 });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise((ok) => { rec.onstop = ok; });

  await ctx.resume();
  const t0 = ctx.currentTime + 0.1;
  audio.forEach((buf, i) => {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(out);
    src.start(t0 + parts[i].start);
  });
  draw(0);
  rec.start(500);
  const timer = setInterval(() => {
    const now = ctx.currentTime - t0;
    draw(Math.max(0, now));
    onStatus(`recording the clip… ${Math.max(0, Math.ceil(total - now))} s`);
    if (now >= total) { clearInterval(timer); rec.stop(); }
  }, 1000 / FPS);
  await stopped;
  ctx.close();
  return { video: new Blob(chunks, { type: fmt.type.split(';')[0] }), ext: fmt.ext, picture };
}
