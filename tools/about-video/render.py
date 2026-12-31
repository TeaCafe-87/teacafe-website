"""Render the About page's background film and loops from GPT's paintings.

One camera walks through the paintings: each has a depth map, so near things slide past far ones. Between two
paintings the ink dissolves into the paper and the next one soaks in. The film holds still at every stop; there the page shows that stop's
loop (water, leaves, mist), whose first frame is the frame the film stopped on.

usage:
  render.py prepare IN_DIR WORK midas.onnx          even paper and a depth map for every IN_DIR/<name>.png,
                                                    which are the originals through journey-video-v2/esrgan_onnx.py
  render.py frame   WORK FILM SECONDS OUT.png      one frame, to look at
  render.py film    WORK FILM OUT.mp4
  render.py loop    WORK FILM STOP OUT.mp4
FILM is day, night, day-portrait or night-portrait. Scenes, cameras and masks are in scenes.py.
"""
import subprocess
import sys
from functools import lru_cache
from multiprocessing import Pool
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from scenes import FILMS, FPS, LOOP, PAPER, STOPS, TURN  # noqa: E402

cv2.setNumThreads(1)
smooth = lambda t: (lambda t: t * t * t * (t * (6 * t - 15) + 10))(np.clip(t, 0, 1))


# ---- paintings ----
def depth_of(img, session):
    """Nearness 0..1, from MiDaS."""
    rgb = cv2.resize(img, (384, 384), interpolation=cv2.INTER_AREA)[..., ::-1].astype(np.float32) / 255
    rgb = (rgb - [.485, .456, .406]) / [.229, .224, .225]
    near = session.run(None, {session.get_inputs()[0].name: rgb.transpose(2, 0, 1)[None].astype(np.float32)})[0].squeeze()
    lo, hi = np.percentile(near, [2, 99.5])
    return np.clip((near - lo) / (hi - lo), 0, 1)


def prepare(raw, work, weights):
    import onnxruntime as ort
    session = ort.InferenceSession(weights)
    for f in sorted(raw.glob('*.png')):
        img = cv2.resize(cv2.imread(str(f)), (3072, 2048), interpolation=cv2.INTER_AREA).astype(np.float32)
        # Every painting on exactly the page's paper, so they meet each other and the page without an edge.
        was, paper = np.median(img[:200, -200:], (0, 1)), np.float32(PAPER['night' if 'night' in f.stem else 'day'])
        img = paper + (img - was) * 1.3 if 'night' in f.stem else img * paper / was   # GPT's night is a little dim
        far = cv2.GaussianBlur(np.abs(img - paper).max(2), (0, 0), 6)   # paper that is a shade off is paper
        img = paper + (img - paper) * smooth((far - 1.5) / 6)[..., None]
        x, y = np.linspace(0, 1, 3072, dtype=np.float32), np.linspace(0, 1, 2048, dtype=np.float32)
        edge = smooth(np.minimum(x, 1 - x) / .06)[None, :] * smooth(np.minimum(y, 1 - y) / .06)[:, None]
        img = np.clip(paper + (img - paper) * edge[..., None], 0, 255).astype(np.uint8)
        cv2.imwrite(str(work / f.name), img)
        if 'night' in f.stem:   # the same picture as by day, so it moves the same
            continue
        d = depth_of(img, session)
        d = cv2.resize(d.astype(np.float32), (768, 512), interpolation=cv2.INTER_CUBIC)
        # The near side a little fatter than it is, so outlines move with what they outline.
        # One tree fills the third painting: a soft slope, or its crown would tear.
        d = cv2.GaussianBlur(cv2.dilate(d, np.ones((7, 7))), (0, 0), 45 if 'tree' in f.stem else 4)
        cv2.imwrite(str(work / f'depth-{f.stem}.png'), np.clip(d * 255, 0, 255).astype(np.uint8))
        print(f.stem)


@lru_cache(None)
def painting(work, name):
    img = cv2.imread(f'{work}/{name}.png').astype(np.float32) / 255
    near = cv2.imread(f'{work}/depth-{name.removesuffix("-night")}.png', 0).astype(np.float32) / 255
    return img, near


@lru_cache(None)
def mask(name, kind, shapes, blur):
    m = np.zeros((512, 768), np.float32)
    for shape in shapes:
        cv2.fillPoly(m, [np.int32([[x * 768, y * 512] for x, y in shape])], 1)
    return cv2.GaussianBlur(m, (0, 0), blur)


@lru_cache(None)
def cloud(seed, w, h, size=(5, 3)):
    """Soft noise 0..1 that repeats sideways."""
    rng, out, amp = np.random.default_rng(seed), np.zeros((h, w), np.float32), 1.
    for k in range(5):
        nx, ny = size[0] * 2 ** k, size[1] * 2 ** k
        g = rng.random((ny + 3, nx)).astype(np.float32)
        g = np.concatenate([g, g[:, :3]], 1)
        x, y = np.meshgrid(np.linspace(0, nx, w, endpoint=False), np.linspace(0, ny, h))
        out += amp * cv2.remap(g, x.astype(np.float32), y.astype(np.float32), cv2.INTER_CUBIC)
        amp *= .5
    return (out - out.min()) / (out.max() - out.min())


def view(work, scene, pose, size, t):
    """The painting from one camera pose at moment t of its loop."""
    w, h = size
    img, near = painting(work, scene['image'])
    H, W = img.shape[:2]
    cx, cy, share, push = pose
    fx, fy = scene['focus']
    paper = np.float32(scene['paper']) / 255
    tall = share * (h / w) * (W / H)                       # the window's height as a share of the painting's
    X, Y = np.meshgrid(np.linspace(cx - share / 2, cx + share / 2, w, dtype=np.float32), np.linspace(cy - tall / 2, cy + tall / 2, h, dtype=np.float32))
    def look(m, x, y, how=cv2.INTER_LINEAR, edge=cv2.BORDER_REPLICATE):
        return cv2.remap(m, np.float32(x * m.shape[1] - .5), np.float32(y * m.shape[0] - .5), how, borderMode=edge, borderValue=tuple(map(float, paper)))
    x, y = X, Y
    for _ in range(8 if push else 1):
        k = 1 - push * look(near, x, y)
        x, y = fx + (X - fx) * k, fy + (Y - fy) * k
    turn = 2 * np.pi * t / LOOP
    if scene.get('water'):
        m = look(mask(scene['image'], 'water', scene['water'], 3), x, y)
        deep = np.clip((y - scene['shore']) / (1 - scene['shore']), .03, 1)     # ripples are finer far away
        wave = np.sin(52 * np.sqrt(deep) * 2 + 3 * turn + 5 * np.sin(x * 9)) + .6 * np.sin(97 * np.sqrt(deep) * 2 - 4 * turn + 7 * np.sin(x * 13 + 1))
        x = x + m * wave * .0011 * (.35 + deep)
        y = y + m * np.sin(61 * np.sqrt(deep) * 2 + 2 * turn + x * 21) * .0008 * (.3 + deep)
    if scene.get('leaves'):
        m = look(mask(scene['image'], 'leaves', scene['leaves'], 9), x, y)
        gust = cloud(3, 768, 512)
        phase = look(gust, x, y) * 9 + x * 5
        x = x + m * (np.sin(turn + phase) + .4 * np.sin(3 * turn + 2 * phase)) * .0013
        y = y + m * np.sin(2 * turn + phase * 1.7) * .0007
    # Bicubic: the camera sees the painting at about its own size.
    out = look(img, x, y, cv2.INTER_CUBIC, cv2.BORDER_CONSTANT)   # beyond the painting there is only paper
    if scene.get('falls'):
        m = look(mask(scene['image'], 'falls', scene['falls'], 1.5), x, y)
        n = cloud(5, 1024, 256, (9, 12))
        run = cv2.remap(n, np.float32((y * 2.4 - 3 * t / LOOP) % 1 * 1024), np.float32((x * 14) % 1 * 255), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
        out = out * (1 + (m * (run - .5) * .30)[..., None])
    for (px, py, wide, high, strength, pace) in scene.get('mist', ()):
        n = cloud(11, 1536, 256, (7, 3))
        def layer(s):
            u = ((x - px) / wide + pace * s / LOOP + 3) % 1
            return cv2.remap(n, (u * 1536).astype(np.float32), np.float32(np.clip((y - py) / high + .5, 0, 1) * 255), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
        mix = t / LOOP                                     # the drift starts over unseen: two copies, one fading in
        fog = layer(t) * (1 - mix) + layer(t - LOOP) * mix
        band = np.exp(-(((y - py) / high * 2.2) ** 2))
        a = (np.clip((fog - .35) * 2.1, 0, 1) * band * strength)[..., None]
        out = out * (1 - a) + paper * a
    return out


# ---- the film ----
def pose(scene, k):
    """k: -1 arriving, 0 standing, 1 leaving."""
    a, b, c = (np.float32(scene[n] or scene['stand']) for n in ('arrive', 'stand', 'leave'))
    if k <= 0:
        return b + (a - b) * (1 - np.sin((k + 1) * np.pi / 2)) if k > -1 else a
    return b + (c - b) * (1 - np.cos(min(k, 1) * np.pi / 2))


def compose(work, film, seconds, t=0.):
    f = FILMS[film]
    size, scenes = f['size'], f['scenes']
    i = max(j for j, at in enumerate(STOPS) if seconds >= at - 1e-6)
    if i == len(STOPS) - 1 or seconds <= STOPS[i] + 1e-6:
        return view(work, scenes[i], pose(scenes[i], 0), size, t)
    k = (seconds - STOPS[i]) / (STOPS[i + 1] - STOPS[i])
    here, there = scenes[i], scenes[i + 1]
    lo, hi = TURN
    m = (k - lo) / (hi - lo)
    w, h = size
    if m <= 0:
        out = view(work, here, pose(here, k / hi), size, 0)
    elif m >= 1:
        out = view(work, there, pose(there, (k - 1) / (1 - lo)), size, 0)
    else:
        n = cv2.resize(cloud(21 + i, 640, 360, (4, 3)), size, interpolation=cv2.INTER_CUBIC)
        a = view(work, here, pose(here, k / hi), size, 0)
        b = view(work, there, pose(there, (k - 1) / (1 - lo)), size, 0)
        show = smooth((m * 1.9 - .45 - n * 1.0 + .5) / .9 - .1)[..., None]
        fog = smooth(1 - abs(m * 2 - 1))
        air = np.float32(here['paper']) / 255
        out = a * (1 - show) + b * show
        veil = (fog * (.38 + .5 * n))[..., None]
        out = out * (1 - veil) + air * veil
    return out


GRAIN = np.random.default_rng(1).normal(0, .5, (1440, 1600, 1)).astype(np.float32)   # keeps skies from banding


def as_bytes(img):
    return np.clip(img * 255 + GRAIN[:img.shape[0], :img.shape[1]] + .5, 0, 255).astype(np.uint8)


def job(args):
    return as_bytes(compose(*args)).tobytes()


def encode(work, film, moments, out, crf, gop):
    w, h = FILMS[film]['size']
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{w}x{h}', '-r', str(FPS), '-i', '-',
        '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
        '-c:v', 'libx264', '-preset', 'slow', '-crf', str(crf), '-g', str(gop), '-bf', '0', '-movflags', '+faststart', '-an', str(out)], stdin=subprocess.PIPE)
    with Pool() as pool:
        for raw in pool.imap(job, [(work, film, *m) for m in moments], chunksize=2):
            p.stdin.write(raw)
    p.stdin.close()
    if p.wait():
        sys.exit('ffmpeg failed')


if __name__ == '__main__':
    todo, work, *rest = sys.argv[1:]
    if todo == 'prepare':
        prepare(Path(work), Path(rest[0]), rest[1])
    elif todo == 'frame':
        cv2.imwrite(rest[2], as_bytes(compose(work, rest[0], float(rest[1]))))
    elif todo == 'film':   # a short distance between key frames: it is scrubbed both ways
        encode(work, rest[0], [(n / FPS,) for n in range(round(STOPS[-1] * FPS) + 1)], rest[1], 23, 8)
    elif todo == 'loop':
        encode(work, rest[0], [(STOPS[int(rest[1])], n / FPS) for n in range(LOOP * FPS)], rest[2], 23, 60)
