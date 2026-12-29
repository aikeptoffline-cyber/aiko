import { createMeshAvatar } from './rig/mesh-avatar.js';
import { outfit } from './outfit.js';

// Her moving rig: one drawing bent as a mesh (head turns, breathing, swaying hair), with each mood's own eyes, brows,
// mouth and arms on top. The files in rig/ are built from her sprites by art/rig/build.sh.
// Each pose: h head [turn, nod, tilt], b brows [height, angle], form mouth shape (-1 wide to 1 round), lean towards you,
// lively how much she moves about, which arms, and which of them are raised.
const POSES = {
  charming: { h: [0, 0, 5], b: [0.1, 0], lively: 1 },
  joyful: { h: [5, 6, -11], form: -0.35, blush: 0.4, lean: 0.02, lively: 1.2, arms: 'joyful', smile: true, up: 'l' },
  laughing: { h: [0, 9, 10], form: -0.35, blush: 0.5, lively: 0.8, arms: 'laughing', smile: true, up: 'r' },
  teasing: { h: [-10, -5, -13], form: -0.2, blush: 0.1, lean: 0.045, lively: 0.7, arms: 'teasing', up: 'r' },
  angry: { h: [0, -9, 3], form: -0.3, lean: 0.04, lively: 0.8, arms: 'angry', up: 'lr' },
  surprised: { h: [0, 10, 0], form: 0.3, lean: -0.03, lively: 0.6 },
  sad: { h: [8, -14, 11], lean: -0.02, lively: 0.45 },
  thinking: { h: [7, 4, 9], lively: 0.6, arms: 'thinking', up: 'l' },
  tablet: { h: [0, -11, 3], lively: 0.5, arms: 'tablet', up: 'lr' },
  sleeping: { h: [6, -17, 13], lively: 0 },
};
const ACTIVITIES = { thinking: 'thinking', recalling: 'thinking', looking: 'tablet', searching: 'tablet', working: 'tablet', sleeping: 'sleeping' };
const MOODS = ['charming', 'joyful', 'laughing', 'teasing', 'angry', 'surprised', 'sad'];
const DRAWN = Object.keys(POSES).filter((p) => p !== 'sleeping'); // poses with their own face
const SMILES = ['joyful', 'laughing']; // drawn with closed eyes: when they open, they're her normal ones
const SIZE = [1374, 2048]; // the drawing, px
const FILL = 0.95; // her height in the window: a little room above for hopping and leaning in
const DIP = 16; // how far she stands below her highest hop, in drawing px
const EYE_Y = 0.26; // eye height as a fraction of the drawing, for aiming the look
const FPS = { busy: 24, asleep: 12, game: 12 };

const clamp = (x, a = -1, b = 1) => Math.min(b, Math.max(a, x));
// slow, never quite repeating movement, -1 to 1
const drift = (t, s) => (Math.sin(t * 0.9 + s) + 0.6 * Math.sin(t * 1.7 + s * 2.3) + 0.3 * Math.sin(t * 3.1 + s * 4.1)) / 1.9;
const between = (a, b) => a + Math.random() * (b - a);
// a spring: overshoots and settles, like the joints of a VTuber rig (hz how fast, damp 1 = no overshoot)
const spring = (x = 0) => ({ x, v: 0, to(target, hz, damp, dt) {
  const w = 2 * Math.PI * hz, n = Math.ceil(dt / 0.008), h = dt / n;
  for (let i = 0; i < n; i++) { this.v += (w * w * (target - this.x) - 2 * damp * w * this.v) * h; this.x += this.v * h; }
  return this.x;
} });
const json = (o) => `data:application/json,${encodeURIComponent(JSON.stringify(o))}`;

// an accessory at the size of the drawing
async function fitted(src) {
  const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; });
  const c = Object.assign(document.createElement('canvas'), { width: SIZE[0], height: SIZE[1] });
  c.getContext('2d').drawImage(img, 0, 0, ...SIZE);
  return c.toDataURL();
}

export async function start(el, voice) {
  const data = await (await fetch('rig/rig.json')).json();
  // the canvas is wider than she is (hair swings out); the area that drags the window stays her own size
  el.classList.add('moving');
  el.innerHTML = '<div class="grab" data-tauri-drag-region></div>';
  const grab = el.firstChild;

  const own = {}; // your accessories: name -> { layer, url }
  let av, canvas, building = 0;
  async function build() {
    const mine = ++building;
    // drawn in this order: face, what's on her head, arms, what's on her body
    const items = (body) => Object.keys(own).filter((n) => (own[n].layer !== 'head') === body).map((n) => `own_${n}`);
    const arms = data.overlays.filter((n) => n.startsWith('arms_'));
    const order = [...data.overlays.filter((n) => !arms.includes(n)), ...items(false), ...arms, ...items(true)];
    const files = Object.fromEntries(order.map((n, i) => [n, `o${i}`]));
    const assets = { 'layers.json': json(data.layers), 'sprites/sprites.json': json(data.sprites),
      'overlays/overlays.json': json({ version: 1, overlays: order.map((name) => ({ name, file: files[name] })) }) };
    for (const n of ['base', 'hairmask', ...Object.keys(data.layers.layers)]) assets[`${n}.png`] = `rig/${n}.webp`;
    for (const n of Object.keys(data.sprites.layers)) assets[`sprites/${n}.png`] = `rig/sprites/${n}.webp`;
    for (const n of order) assets[`overlays/${files[n]}`] = n.startsWith('own_') ? own[n.slice(4)].url : `rig/overlays/${n}.webp`;
    const next = document.createElement('canvas');
    el.prepend(next);
    try {
      const made = await createMeshAvatar(next, { rig: data.rig, assets, manual: true, viewport: view(next),
        // "bare" keeps her own closed mouth: under tape, or between words when the mood's mouth is wide open
        customExpressions: DRAWN.flatMap((p) => ['', '_bare'].map((bare) => ({ name: `p_${p}${bare}`,
          eyes: `eyes_${SMILES.includes(p) ? 'charming' : p}`, ...(bare || p === 'charming' ? {} : { mouth: `mouth_${p}` }) }))) });
      if (mine !== building) { made.destroy(); next.remove(); return; }
      made.setAutoIdle(false); made.setAutoMotion(false); made.setSwayGain(1.3);
      av?.destroy(); canvas?.remove();
      av = made; canvas = next; face = '';
    } catch (e) { next.remove(); throw e; }
    // the graphics driver can drop the canvas (sleep, driver reset): draw her on a new one
    next.addEventListener('webglcontextlost', () => { if (canvas === next) build().catch((e) => console.warn('rig:', e)); });
  }
  // she stands on the window's bottom edge; lean makes her larger (closer), side and dip move her
  function view(c, lean = 0, side = 0, dip = 0) {
    const scale = (el.clientHeight * FILL * (1 + lean)) / SIZE[1];
    const w = c.clientWidth || el.clientWidth, h = c.clientHeight || el.clientHeight;
    return { scale, x: SIZE[0] / 2 - w / 2 / scale - side, y: SIZE[1] - h / scale - Math.max(0, dip) };
  }
  const fit = () => { grab.style.width = `${(SIZE[0] * el.clientHeight * FILL) / SIZE[1]}px`; };
  fit();

  let mood = 'charming', state = 'idle', sawScreen = false, calmTimer, worn = {}, taped = false, game = false;
  let face = '', shown = 'charming', since = 0, last = 0, t = 0, blinkAt = 3, mouth = 0, eyes = '';
  const aim = [0, 0], now = { b: [0.1, 0], form: 0, blush: 0 };
  // head and body [turn, nod, tilt] / [side, tilt], hop up and down, lean, eyes: each its own spring
  const head = [0, 0, 0].map(spring), body = [0, 0].map(spring), hop = spring(DIP), lean = spring(), gaze = [spring(), spring()];
  let stance = { h: [0, 0, 0], b: [0, 0] }, shiftAt = 0, glance = [0, 0], glanceAt = 2, beatAt = 0, soft = 0, side = 1, oldArms = null, armsAt = 0;

  // your own accessories need a rebuilt rig; until it's ready she keeps the old one
  let adding = Promise.resolve();
  const clothes = outfit((name, it) => {
    if (data.overlays.includes(name)) return;
    adding = adding.then(async () => { own[name] = { layer: it.layer, url: await fitted(it.src) }; }).catch((e) => console.warn(name, e));
  }, (w) => { worn = w; taped = Object.values(w).some((it) => it.mute); });
  const add = (list) => { clothes.add(list); if (list.length) adding.then(build).catch((e) => console.warn('rig:', e)); };

  // replies about the screen keep the tablet out while she talks
  const pose = () => (state === 'talking' && sawScreen ? 'tablet' : ACTIVITIES[state] ?? mood);

  function frame(dt) {
    t += dt;
    const name = pose(), p = POSES[name], talking = state === 'talking', asleep = name === 'sleeping', live = p.lively;
    if (name !== shown) { // a new pose lands with a little hop
      if ((POSES[shown].arms ?? 'rest') !== (p.arms ?? 'rest')) { oldArms = POSES[shown].arms ?? 'rest'; armsAt = t; }
      shown = name; since = t; shiftAt = t + 1.5; stance = { h: [0, 0, 0], b: [0, 0] };
      if (!asleep) hop.v += name === 'sad' ? 60 : name === 'surprised' ? -330 : -200;
    }
    const age = t - since, glide = (rate) => 1 - Math.exp(-dt * rate);
    for (let i = 0; i < 2; i++) now.b[i] += ((p.b?.[i] ?? 0) - now.b[i]) * glide(8);
    now.form += ((p.form ?? 0) - now.form) * glide(6); now.blush += ((p.blush ?? 0) - now.blush) * glide(5);

    // her mouth follows her voice; with the voice off it moves in made-up syllables
    const heard = voice.level();
    const loud = taped || !talking ? 0 : heard ?? (voice.speaking() ? 0 : Math.max(0, 0.5 * Math.sin(t * 17) + 0.35 * Math.sin(t * 7.3)));
    mouth += (loud - mouth) * glide(loud > mouth ? 40 : 18); soft += (loud - soft) * glide(5);
    // a stressed syllable: she nods into it, bounces, and now and then tips her head the other way
    if (loud > soft + 0.22 && t > beatAt) {
      beatAt = t + between(0.28, 0.6);
      head[1].v -= between(60, 130) * live; hop.v += between(50, 110); body[1].v += side * between(10, 25);
      if (Math.random() < 0.45) { side = -side; stance = { h: [side * between(3, 10), between(-3, 4), side * between(5, 13)], b: [side * between(2, 5), side * between(2, 5)] }; }
    }
    // she never holds still for long: shifts her weight and picks a new way to hold her head
    if (t > shiftAt) {
      shiftAt = t + (talking ? between(1, 2.4) : between(2, 5)); side = Math.random() < 0.7 ? -side : side;
      stance = { h: [side * between(2, 12), between(-5, 6), side * between(3, 15)], b: [side * between(2, 7), side * between(1, 7)] };
    }
    // and her eyes dart off now and then, before coming back to the cursor
    if (t > glanceAt) {
      const away = glance[0] || glance[1];
      glance = away ? [0, 0] : [between(-0.8, 0.8), between(-0.4, 0.4)]; glanceAt = t + (away ? between(2, 6) : between(0.4, 1.1));
    }

    // eyes go first, the head follows and overshoots, the body comes last
    const look = asleep ? [0, 0] : [clamp(aim[0] + glance[0]), clamp(aim[1] + glance[1])];
    const gx = gaze[0].to(look[0], 5, 0.9, dt), gy = gaze[1].to(-look[1], 5, 0.9, dt);
    const laugh = name === 'laughing' && (talking || age < 2.5 || t % 6 < 1.5) ? 1 : 0, wave = name === 'joyful' && (age < 2.4 || t % 8 < 1.6);
    const goal = [p.h[0] + 17 * look[0] + live * (stance.h[0] + 4 * drift(t, 1)), p.h[1] - 12 * look[1] + live * (stance.h[1] + 3 * drift(t, 4)),
      p.h[2] + 6 * look[0] + live * (stance.h[2] + 4 * drift(t * 0.8, 7))];
    head[0].to(goal[0], 1.5, 0.5, dt); head[1].to(goal[1] + laugh * 9 * Math.sin(t * 24), 1.9, 0.45, dt); head[2].to(goal[2], 1.25, 0.45, dt);
    body[0].to(5 * look[0] + live * (stance.b[0] + 2 * drift(t * 0.8, 2)), 0.8, 0.5, dt);
    body[1].to(p.h[2] * 0.25 + live * (stance.b[1] + 2.5 * drift(t * 0.7, 9)) + (wave ? 3 * Math.sin(t * 6) : 0), 0.85, 0.45, dt);
    hop.to(DIP + laugh * 8 * Math.sin(t * 24) + (wave ? 7 * Math.sin(t * 12) : 0) + (asleep ? 14 : 0), 2.2, 0.35, dt);
    lean.to((p.lean ?? 0) + 0.008 * live * drift(t * 0.6, 5), 1.3, 0.5, dt);

    // whole drawings swap, as in cel animation: a smile with closed eyes comes and goes, a laugh keeps it
    const smiling = p.smile && (name === 'laughing' || age < 1.4 || (t % 7) < 1.1) ? 1 : 0;
    if (t > blinkAt + 0.13) blinkAt = t + (Math.random() < 0.2 ? 0.12 : between(1.8, 5)); // sometimes twice
    const open = smiling || t > blinkAt ? 0 : asleep ? 0.5 : 1;

    const bare = taped || (talking && ['joyful', 'laughing', 'surprised'].includes(name));
    const want = asleep ? 'neutral' : `p_${name}${bare ? '_bare' : ''}`;
    if (want !== face) av.setExpression(face = want, { parameters: false });
    const drawn = SMILES.includes(name) ? 'charming' : name;
    // the new arms fade in, then the old ones fade out, so an arm that stays never turns see-through; the face swaps at once
    const melt = oldArms ? (t - armsAt + dt) / 0.22 : 1;
    if (melt >= 1) oldArms = null;
    av.setOverlays([...(oldArms ? [`arms_${oldArms}@${Math.min(1, 2 - 2 * melt).toFixed(2)}`] : []), `arms_${p.arms ?? 'rest'}@${Math.min(1, melt * 2).toFixed(2)}`, ...(open === 1 ? [`iris_${drawn}`, `lids_${drawn}`] : []), `brow_${name}`,
      ...(name === 'tablet' && !worn.sunglasses ? ['glasses'] : []), ...Object.keys(worn).map((n) => (n in own ? `own_${n}` : n))]);

    // hanging arms trail the body's sway
    const swing = (s, k) => (p.up?.includes(s) ? 0 : clamp(k * body[1].v * 0.03 + 0.5 * live * drift(t * 0.9, k) + (talking ? 0.5 * k * mouth : 0)));
    const angle = (s) => clamp(s.x, -30, 30), breath = 0.5 + 0.5 * Math.sin(t * (asleep ? 0.9 : 1.7));
    av.setParameters({
      angleX: angle(head[0]), angleY: angle(head[1]), angleZ: angle(head[2]),
      bodyAngleX: clamp(body[0].x, -12, 12), bodyAngleZ: clamp(body[1].x, -11, 11), breath: 2 * breath,
      eyeLOpen: open, eyeROpen: open, eyeSmile: smiling, eyeSmileL: smiling, gazeX: clamp(gx), gazeY: clamp(gy),
      browY: now.b[0] + 0.7 * mouth * live, browAngle: now.b[1],
      mouthOpen: mouth, mouthForm: clamp(now.form + 0.5 * drift(t * 6, 2)), blush: now.blush,
      armSwingL: swing('l', 1), armSwingR: swing('r', -1), elbowBendL: 0, elbowBendR: 0, wave: wave ? 0.24 * Math.sin(t * 12) : 0,
    });
    av.setViewport(view(canvas, lean.x, body[0].x * 2.4, hop.x));
    av.advance(dt, 1 / dt); // one step, so a slow frame rate costs less
    if (`${open}${smiling}${want}` !== eyes) { eyes = `${open}${smiling}${want}`; av.advance(0); } // no half-faded eyes
  }

  await build();
  addEventListener('resize', fit);
  // sleeps between frames; a hidden window stops requestAnimationFrame, and her with it
  requestAnimationFrame(function loop(ms) {
    const gap = (ms - last) / 1000;
    last = ms;
    frame(Math.min(Math.max(gap, 0.001), 0.1));
    const fps = game ? FPS.game : state === 'sleeping' ? FPS.asleep : FPS.busy;
    setTimeout(() => requestAnimationFrame(loop), 1000 / fps - 12);
  });

  return {
    ...clothes,
    add,
    state(s) { // idle | thinking | recalling | looking | searching | working | talking | sleeping
      if (s === 'looking' || s === 'searching') sawScreen = true;
      if (s === 'idle' || s === 'sleeping') sawScreen = false;
      state = s;
      el.dataset.state = s;
    },
    emotion(e) {
      if (!MOODS.includes(e)) return;
      mood = e;
      clearTimeout(calmTimer);
      calmTimer = setTimeout(() => { mood = 'charming'; }, 30000);
    },
    // cursor position in window CSS px (can be far outside the window)
    look(x, y) {
      const r = grab.getBoundingClientRect();
      aim[0] = clamp((x - (r.left + r.width / 2)) / 400);
      aim[1] = clamp((y - (r.bottom - r.height * (1 - EYE_Y))) / 300);
    },
    // a game or heavy program is running: draw her less often
    light(on) { game = on; },
  };
}
