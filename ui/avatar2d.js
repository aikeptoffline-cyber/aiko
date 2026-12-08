// 2D avatar: poses on one shared canvas, each drawn in three soft-masked bands so she can move like a rig:
// the waist stays put, chest and shoulders breathe, the head rides on top, sways and turns to the cursor,
// and the irises (masked to the eye whites) look at it. Moods cross-fade; blinks and mouth flaps are instant.
const MOODS = { charming: 'master', joyful: 'joyful', laughing: 'laughing', teasing: 'teasing', angry: 'angry', surprised: 'surprised', sad: 'sad' };
const ACTIVITIES = { thinking: 'thinking', recalling: 'thinking', looking: 'tablet', searching: 'tablet', working: 'tablet', sleeping: 'sleepy' }; // state -> pose
const TALK = { master: 'talk', teasing: 'teasing_talk', angry: 'angry_talk', tablet: 'tablet_talk' }; // pose -> mouth-open pose
const POSES = ['master', 'blink', ...Object.values(MOODS).slice(1), 'thinking', 'tablet', 'sleepy', ...Object.values(TALK)];
// accessories she can wear over any pose: full-canvas cutouts (sprites/acc-<name>.png, cut by art/accessories.ps1),
// plus your own from her data folder. Each fills one slot (a new item replaces the one already there) and rides
// on the layer that moves like the part it's worn on: head (sways and turns), upper (breathes) or lower (still).
const ACCESSORIES = {
  sunglasses: { label: 'Sunglasses', slot: 'eyes', layer: 'head' },
  tape: { label: 'Tape', slot: 'mouth', layer: 'head', mute: true }, // no mouth under there to flap
};
const LAYERS = ['head', 'upper', 'lower'];
const ARMED = new Set(['master', 'talk', 'blink']); // drawn armless (art/arms.ps1); separate arms swing on top
const CANVAS = [687, 1024]; // source canvas, px
const EYE_Y = 0.26; // eye height as a fraction of the canvas, for aiming the look

export function start(el) {
  el.classList.add('sprite');
  el.innerHTML = `<div class="rig">
    <div class="band lower"></div>
    <div class="band upper breathe"></div>
    <div class="arms breathe"><div class="arm l"><img src="sprites/arm_l.png" alt="" draggable="false"></div>
      <div class="arm r"><img src="sprites/arm_r.png" alt="" draggable="false"></div></div>
    <div class="breathe head-ride"><div class="sway"><div class="band head"></div><div class="acc-layer head"></div></div></div>
    <div class="acc-layer lower"></div><div class="acc-layer upper breathe"></div>
  </div>`;
  const rig = el.querySelector('.rig');
  const bands = [...el.querySelectorAll('.band')];
  const poses = {};
  for (const p of POSES) {
    poses[p] = bands.map((band) => {
      const pose = document.createElement('div');
      pose.className = 'pose';
      pose.innerHTML = `<img src="sprites/${p}${ARMED.has(p) ? '_noarms' : ''}.png" alt="" draggable="false" data-tauri-drag-region>` + (band.classList.contains('head')
        ? `<div class="eyes" style="-webkit-mask-image: url(sprites/${p}-eyes.png); mask-image: url(sprites/${p}-eyes.png)">
             <img src="sprites/${p}-iris.png" alt="" draggable="false"></div>` : '');
      band.append(pose);
      return pose;
    });
  }
  // accessories: unmasked layers that move like their band, so an item crossing a band edge is never cut
  const items = {}; // name -> { label, slot, layer, mute, img }
  const outfit = {}, forced = {}; // slot -> name: what you picked, and what a mode puts on (tape, sunglasses)
  function add(name, a) {
    items[name]?.img.remove();
    const layer = LAYERS.includes(a.layer) ? a.layer : 'head';
    const img = Object.assign(document.createElement('img'), { className: 'acc', src: a.src ?? `sprites/acc-${name}.png`, alt: '', draggable: false });
    el.querySelector(`.acc-layer.${layer}`).append(img);
    items[name] = { label: a.label ?? name, slot: a.slot ?? name, layer, mute: !!a.mute, img };
  }
  // show what each slot holds: a mode's item wins while the mode is on, then your own pick comes back
  function dress() {
    taped = false;
    for (const [name, it] of Object.entries(items)) {
      const on = (forced[it.slot] ?? outfit[it.slot]) === name;
      it.img.classList.toggle('on', on);
      if (on && it.mute) taped = true;
    }
  }
  for (const [name, a] of Object.entries(ACCESSORIES)) add(name, a);
  // shoulder pivots, as canvas fractions
  fetch('sprites/arms.json').then((r) => r.json()).then((piv) => {
    for (const side of ['l', 'r']) el.querySelector(`.arm.${side}`).style.transformOrigin = `${piv[side][0] * 100}% ${piv[side][1] * 100}%`;
  }).catch(() => {});
  const fit = () => el.style.setProperty('--s', rig.clientWidth / CANVAS[0]);
  addEventListener('resize', fit);
  fit();

  let current = 'master', mood = 'charming', state = 'idle', sawScreen = false, calmTimer, taped = false;
  poses.master.forEach((q) => q.classList.add('on'));
  rig.classList.add('armed');
  function show(p, instant = false) {
    if (!poses[p] || p === current) return;
    for (const q of [...poses[current], ...poses[p]]) q.classList.toggle('instant', instant);
    poses[current].forEach((q) => q.classList.remove('on'));
    poses[p].forEach((q) => q.classList.add('on'));
    current = p;
    rig.classList.toggle('armed', ARMED.has(p));
  }
  // replies about the screen keep the tablet out while she talks
  const base = () => (state === 'talking' && sawScreen ? 'tablet' : ACTIVITIES[state] ?? MOODS[mood]);

  // blink every 2-6s, only on the resting face (other poses have their own eyes)
  (function blink() {
    setTimeout(() => {
      if (current === 'master') {
        show('blink', true);
        setTimeout(() => { if (current === 'blink') show('master', true); }, 130);
      }
      blink();
    }, 2000 + Math.random() * 4000);
  })();

  // mouth flaps while talking, on poses that have a mouth-open twin; the rest talk with a head nod
  setInterval(() => {
    const b = base(), open = TALK[b];
    if (state !== 'talking' || !open || taped) return; // taped: no mouth under there to flap
    show(current === open ? b : open, true);
  }, 140);

  const clamp = (v) => Math.max(-1, Math.min(1, v));
  return {
    // a mode puts an accessory on or takes it off (tape while taped, sunglasses in incognito)
    wear(name, on) {
      const slot = items[name]?.slot;
      if (!slot) return;
      if (on) forced[slot] = name;
      else if (forced[slot] === name) delete forced[slot];
      dress();
    },
    // you put an item on (replacing whatever was in its slot) or take it off
    choose(name, on) {
      const slot = items[name]?.slot;
      if (!slot) return;
      if (on) outfit[slot] = name;
      else if (outfit[slot] === name) delete outfit[slot];
      dress();
    },
    // more items: [{ name, label, slot, layer, src }], e.g. your own from her data folder
    add(list) { for (const a of list) add(a.name, a); dress(); },
    wardrobe: () => Object.entries(items).map(([name, it]) => ({ name, label: it.label, slot: it.slot, on: outfit[it.slot] === name })),
    state(s) { // idle | thinking | looking | working | talking | sleeping
      if (s === 'looking' || s === 'searching') sawScreen = true;
      if (s === 'idle' || s === 'sleeping') sawScreen = false;
      state = s;
      el.dataset.state = s;
      show(base());
    },
    emotion(e) {
      if (!MOODS[e]) return;
      mood = e;
      show(base());
      clearTimeout(calmTimer);
      calmTimer = setTimeout(() => { mood = 'charming'; show(base()); }, 30000);
    },
    // cursor position in window CSS px (can be far outside the window)
    look(x, y) {
      const r = rig.getBoundingClientRect();
      const eyeY = r.top + r.height * EYE_Y;
      el.style.setProperty('--lx', clamp((x - (r.left + r.width / 2)) / 400).toFixed(3));
      el.style.setProperty('--ly', clamp((y - eyeY) / 300).toFixed(3));
    },
  };
}
