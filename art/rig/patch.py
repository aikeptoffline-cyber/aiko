# Small changes to the mesh-avatar engine for Aiko's layers. Stops if the engine's code is no longer what it expects.
#   arms_*   an arm layer swings whole from the shoulder and the body stays put (the engine cuts arm from body along a
#            line, which leaves jagged edges); raised hands don't tilt with her head; her waving hand turns at the wrist;
#            'arms_rest@0.5' shows a layer half faded
#   iris_*   slides with her gaze
import sys
D = sys.argv[1]
def swap(file, old, new):
    s = open(f'{D}/{file}').read()
    if s.count(old) != 1: sys.exit(f'{file} changed, check patch.py: {old}')
    open(f'{D}/{file}', 'w').write(s.replace(old, new))
swap('rig.js', 'arms: ARMS.weights(x, y)', 'arms: [{ arm: 0, forearm: 0 }, { arm: 0, forearm: 0 }]')
swap('overlays.js', 'weights.push({ ...w, brow: 0, jaw: 0 });', """const x = mesh.rest[i], y = mesh.rest[i + 1], own = item.name.startsWith('arms_');
      const arm = own ? smooth(960, 1280, y) : 0;
      // a raised hand and forearm, as opposed to the upper arm next to it
      const out = Math.min(x, 1374 - x), hand = own ? 1 - smooth(0, 50, out - Math.max(305, Math.min(400, 400 - (y - 880) * 0.6))) : 0;
      weights.push({ ...w, brow: 0, jaw: 0, arms: [{ arm: x < 450 ? arm : 0, forearm: 0 }, { arm: x > 924 ? arm : 0, forearm: 0 }],
        ...(item.name === 'arms_joyful' && x < 687 || item.name === 'arms_angry' ? { head: w.head * (1 - hand), turn: w.turn * (1 - hand) } : {}),
        wave: item.name === 'arms_joyful' && x < 687 ? (1 - smooth(1120, 1200, y)) * hand : 0 });""")
swap('overlays.js', 'items.set(item.name, { mesh, weights, layer });', "items.set(item.name, { mesh, weights, layer, iris: item.name.startsWith('iris_') });")
swap('overlays.js', 'const { mesh, weights, layer } of items.values()', 'const { mesh, weights, layer, iris } of items.values()')
swap('overlays.js', 'deformBase(mesh.rest[i * 2], mesh.rest[i * 2 + 1], weights[i], P, phys, out);', """let x = mesh.rest[i * 2], y = mesh.rest[i * 2 + 1];
          if (iris) { x += P.gazeX * 17; y -= P.gazeY * 8; }
          if (weights[i].wave && P.wave) {
            const a = P.wave * weights[i].wave, c = Math.cos(a), s = Math.sin(a), dx = x - 226, dy = y - 1150;
            x = 226 + dx * c - dy * s; y = 1150 + dx * s + dy * c;
          }
          deformBase(x, y, weights[i], P, phys, out);""")
swap('overlays.js', '/** [x, y, w, h] around', 'const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };\n/** [x, y, w, h] around')
swap('overlays.js', 'const selected = new Set(names);', "const selected = new Map([...names].map((n) => n.split('@')));")
swap('overlays.js', 'item.layer.visible = selected.has(name);', '{ item.layer.visible = selected.has(name); item.layer.alpha = Number(selected.get(name) ?? 1); }')
