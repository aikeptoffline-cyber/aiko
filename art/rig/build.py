# Builds ui/rig (her moving rig) from her drawings in ui/sprites. Run it with build.sh, after changing her art.
# The rig is one armless body that bends as a mesh; each pose adds layers cut from its own drawing:
#   arms_*   arms, hands, tablet          eyes_* / mouth_*   the mood's eyes and resting mouth, and the talking mouths
#   iris_* / lids_*   a round iris that can look around, and the lids it slides under
#   brow_*   the mood's eyebrows          glasses            worn with the tablet
import json, sys
from pathlib import Path
import cv2, numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent; SPRITES = HERE.parent.parent / 'ui/sprites'; W, H = 687, 1024
rig = json.loads((HERE / 'rig.json').read_text()); BIG = (W * 2, H * 2)     # the rig works at twice the drawing size
yy, xx = np.mgrid[0:H, 0:W]
MOODS = ['joyful', 'laughing', 'teasing', 'angry', 'surprised', 'sad', 'thinking', 'tablet']
# where a hand crosses her face or neck, traced by hand; everywhere else it's found by comparing drawings
HANDS = {'teasing': [[(375, 354), (375, 336), (384, 333), (392, 338), (438, 383), (438, 402), (418, 402), (397, 382), (381, 367)]],
         'thinking': [[(295, 366), (299, 360), (310, 363), (318, 373), (322, 392), (322, 402), (295, 402)],
                      [(318, 402), (318, 396), (337, 379), (355, 370), (384, 377), (403, 395), (400, 402)]]}

def load(n): return Image.open(SPRITES / f'{n}.png').convert('RGBA')
def pose(n):
    """A pose with its irises drawn in."""
    im = load(n); p = SPRITES / f'{n}-iris.png'
    return Image.alpha_composite(im, Image.open(p).convert('RGBA')) if p.exists() else im
def big(im): return im.convert('RGBa').resize(BIG, Image.LANCZOS).convert('RGBA')      # premultiplied: no dark fringes
def poly(pts, blur=0, size=BIG):
    m = Image.new('L', size, 0); ImageDraw.Draw(m).polygon([tuple(p) for p in pts], fill=255)
    return m.filter(ImageFilter.GaussianBlur(blur)) if blur else m
def with_alpha(im, mask):
    im = im.copy(); im.putalpha(ImageChops.multiply(im.getchannel('A'), mask)); return im

def body():
    b = np.array(load('master_noarms')); b[(yy > 900) & ((xx < 138) | (xx > 552))] = 0       # leftover glove stumps
    return Image.alpha_composite(Image.fromarray(b), load('master-iris'))

def differs(a, b, limit=40):
    a, b = np.array(a).astype(int), np.array(b).astype(int)
    d = np.abs(a[..., :3] * (a[..., 3:] / 255) - b[..., :3] * (b[..., 3:] / 255)).sum(2) + np.abs(a[..., 3] - b[..., 3])
    return ((d > limit) & (a[..., 3] > 40)).astype('uint8')
def fill(m, least):
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((7, 7), 'uint8'))
    c, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    m = np.zeros_like(m); cv2.drawContours(m, [k for k in c if cv2.contourArea(k) > least], -1, 1, -1)
    return Image.fromarray(cv2.dilate(m, np.ones((3, 3), 'uint8')) * 255).filter(ImageFilter.GaussianBlur(.6))

def arms(name):
    p = pose(name); m = differs(p, body()); m[(yy < 402) & (xx > 215) & (xx < 475)] = 0
    for h in HANDS.get(name, []): cv2.fillPoly(m, [np.array(h)], 1)
    return big(with_alpha(p, fill(m, 250)))
def brow(name):
    p = pose(name); m = differs(p, load('master'), 60); m[(yy < 205) | (yy > 256) | (xx < 258) | (xx > 432)] = 0
    for e in rig['eyes']: cv2.fillPoly(m, [(np.array(e['roi']) / 2).round().astype(int)], 0)
    return big(with_alpha(p, fill(m, 12)))
def glasses():
    """The frames, by darkness along their outline, so the lenses stay clear."""
    m = Image.new('L', (W * 4, H * 4), 0); d = ImageDraw.Draw(m); k = lambda *v: [x * 4 for x in v]
    d.rounded_rectangle(k(258, 246, 335.5, 294), 44, outline=255, width=26); d.rounded_rectangle(k(355, 246, 432.5, 294), 44, outline=255, width=26)
    d.line(k(330, 268, 338, 264, 345, 262.5, 352, 264, 360, 268), fill=255, width=30); d.line(k(253, 259.5, 262, 259.5), fill=255, width=34); d.line(k(428, 259.5, 438, 259.5), fill=255, width=34)
    t = load('tablet'); lum = np.array(t.convert('L')).astype(float)
    return big(with_alpha(t, ImageChops.multiply(m.resize((W, H), Image.LANCZOS), Image.fromarray((np.clip((150 - lum) / 90, 0, 1) * 255).astype('uint8')))))

def lids(base):
    """Skin behind the open eyes, from her closed-eye drawing without its lash lines."""
    a = np.array(big(load('blink')).convert('RGB')).astype(int)
    for e in rig['eyes']:
        m = poly(e['roi']); s = np.median(a[np.array(m) > 0], axis=0); f = a.copy(); f[np.abs(a - s).sum(2) > 70] = s
        base.paste(Image.fromarray(f.astype('uint8')).filter(ImageFilter.GaussianBlur(2)).convert('RGBA'), (0, 0), m.filter(ImageFilter.GaussianBlur(1.5)))
    return base

if sys.argv[1] == 'source':
    big(body()).save(sys.argv[2]); sys.exit()
project, out = Path(sys.argv[2]), Path(sys.argv[3]); built = project / 'built'
for d in ('sprites', 'overlays'): (out / d).mkdir(parents=True, exist_ok=True)
save = lambda im, n: im.save(out / f'{n}.webp', quality=90, method=6, alpha_quality=95)
layers = json.loads((built / 'layers.json').read_text())
save(lids(Image.open(built / 'base.png').convert('RGBA')), 'base'); save(Image.open(built / 'hairmask.png').convert('RGB'), 'hairmask')
for n in layers['layers']: save(Image.open(built / f'{n}.png').convert('RGBA'), n)

sheet = {}
def sprite(im, mask, n):
    im = with_alpha(im, mask); box = mask.getbbox(); box = [max(0, box[0] - 2), max(0, box[1] - 2), box[2] + 2, box[3] + 2]
    save(im.crop(box), f'sprites/{n}'); sheet[n] = [box[0], box[1], box[2] - box[0], box[3] - box[1]]
def eyes(n, p):
    for i, e in enumerate(rig['eyes']): sprite(big(pose(p)), poly(e['roi'], 1.5), f'eyes_{n}_{i}')

def iris_of(name):
    """Where each drawn iris is: its mask without the stray lines along the lid, and its box."""
    a = np.array(Image.open(SPRITES / f'{name}-iris.png').convert('RGBA'))[..., 3]; out = []
    for lo, hi in ((250, 345), (345, 440)):
        m = ((a > 60) & (xx >= lo) & (xx < hi)).astype('uint8'); m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((5, 5), 'uint8'))
        ys, xs = np.nonzero(m); out.append((m, xs.min(), xs.max() + 1, ys.min(), ys.max() + 1))
    return out
def looking_eyes(n, p):
    """Open eyes in three layers: the white, a whole round iris (the surprised drawing has one), and the lids over it."""
    im = load(p); rgb = np.array(im.convert('RGB')).astype(int); irises = Image.new('RGBA', BIG); lids = Image.new('L', BIG, 0); white = big(im)
    whole = Image.open(SPRITES / 'surprised-iris.png').convert('RGBA'); full = iris_of('surprised')
    for i, (m, x0, x1, y0, y1) in enumerate(iris_of(p)):
        # the opening, up to the lash line: all that's neither skin nor lash, with what's left of the old iris under the lid
        near = (abs(xx - (x0 + x1) / 2) < 33) & (yy > (y0 + y1) / 2 - 24) & (yy < (y0 + y1) / 2 + 22)
        inside = ((rgb[..., 0] - rgb[..., 2] <= 12) & (rgb.max(2) >= 52) | (m > 0)) & near
        k, lab = cv2.connectedComponents(inside.astype('uint8'), connectivity=4)
        c = lab == np.bincount(lab[(m > 0) & (lab > 0)]).argmax()
        hull = cv2.convexHull(np.argwhere(c)[:, ::-1].astype('int32'))[:, 0]
        cut = poly([((x + .5) * 2, (y + .5) * 2) for x, y in hull]); cut = ImageChops.lighter(cut, ImageChops.offset(cut, 0, -2))
        opening = cut.filter(ImageFilter.GaussianBlur(.8))
        ball = Image.new('RGBA', BIG, (238, 239, 243, 255))
        ball.paste((196, 200, 214, 255), (0, 0), ImageChops.subtract(cut, ImageChops.offset(cut, 0, 8)))      # the lid's shadow
        ball.paste((196, 200, 214, 255), (0, 0, BIG[0], int(hull[:, 1].min() * 2)))
        white.paste(ball.filter(ImageFilter.GaussianBlur(1)), (0, 0), opening)
        _, a0, a1, b0, b1 = full[i]; size = round((x1 - x0) * 2 * 1.02)
        r = whole.crop((a0, b0, a1, b1)); r.putalpha(ImageChops.multiply(r.getchannel('A'), poly([(a1 - a0) / 2 + (a1 - a0) / 2 * np.array([np.cos(t), np.sin(t) * (b1 - b0) / (a1 - a0)]) + (0, ((b1 - b0) - (a1 - a0)) / 2) for t in np.linspace(0, 6.28, 40)], .4, r.size)))
        r = r.convert('RGBa').resize((size, round(size * (b1 - b0) / (a1 - a0))), Image.LANCZOS).convert('RGBA')
        spot = Image.new('RGBA', BIG); spot.alpha_composite(r, (round(x0 + x1 - size / 2), round(min(y1 * 2 - r.height + 2, y0 + y1 - r.height / 2 + 4))))
        # what the gaze can bring into view stays (17 px sideways, 8 up or down); the lids reach as far as it can then stick out
        grow = lambda w, h: Image.fromarray(cv2.dilate(np.array(poly([(x * 2, y * 2) for x, y in hull])), np.ones((h, w), 'uint8')))
        irises.alpha_composite(with_alpha(spot, grow(37, 21)))
        around = grow(75, 45).filter(ImageFilter.GaussianBlur(2))
        lids = ImageChops.lighter(lids, ImageChops.subtract(around, opening))
        sprite(white, poly(rig['eyes'][i]['roi'], 1.5), f'eyes_{n}_{i}')
    overlay(irises, f'iris_{n}'); overlay(with_alpha(big(im), lids), f'lids_{n}')
names = []
def overlay(im, n): save(im, f'overlays/{n}'); names.append(n)
a = rig['mouth']['area']; area = Image.new('L', BIG, 0)
ImageDraw.Draw(area).ellipse([a['cx'] - a['rx'], a['cy'] - a['ry'], a['cx'] + a['rx'], a['cy'] + a['ry']], fill=255)
# never the tip of her microphone (it would stretch with the mouth): the still one underneath shows
mic = poly([(712, 708), (718, 688), (733, 676), (772, 674), (860, 668), (860, 745), (735, 736), (720, 724)], 1.5)
area = ImageChops.subtract(area.filter(ImageFilter.GaussianBlur(4)), mic)
for n, p in dict(closed='blink', half='sleepy', smile='joyful').items(): eyes(n, p)
for n, p in dict(charming='master', **{m: m for m in MOODS if m not in ('joyful', 'laughing')}).items(): looking_eyes(n, p)
for n, p in dict(a='joyful', a_half='talk', e='talk', i='teasing_talk', o='surprised', u='surprised', **{m: m for m in MOODS}, sleepy='sleepy').items():
    sprite(big(pose(p)), area, f'mouth_{n}')

for m in MOODS: overlay(brow(m), f'brow_{m}')
overlay(glasses(), 'glasses')
for n in ('sunglasses', 'tape'): overlay(big(load(f'acc-{n}')), n)
overlay(arms('master'), 'arms_rest')
for m in ('joyful', 'laughing', 'teasing', 'angry', 'thinking', 'tablet'): overlay(arms(m), f'arms_{m}')
(out / 'rig.json').write_text(json.dumps({'rig': json.loads((project / 'rig.json').read_text()), 'layers': layers,
    'sprites': {'version': 1, 'layers': sheet}, 'overlays': names}, separators=(',', ':')))
