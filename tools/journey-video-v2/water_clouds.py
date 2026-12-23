"""Repaint the home film's waterfall and cloud sea (replaces those two parts of additions.py).

- one unbroken fall that widens as it drops and dissolves into mist at the foot; no ledge, no stream
- a cloud sea made from folded noise lit from above; no ellipses
Writes work/layers/fall.png and work/layers/cloud_{a,b,c}.png at the sizes render.py already expects.
"""
import sys
import numpy as np, cv2
from PIL import Image

K = 4


def noise(h, w, cy, cx, seed):
    """Smooth value noise in 0..1 with cells of cy x cx pixels."""
    g = np.random.default_rng(seed).random((int(h / cy) + 4, int(w / cx) + 4)).astype(np.float32)
    big = cv2.resize(g, (int(g.shape[1] * cx), int(g.shape[0] * cy)), interpolation=cv2.INTER_CUBIC)
    return np.clip(big[:h, :w], 0, 1)


def fbm(h, w, cy, cx, seed, octaves=5, puffy=False, gain=.5):
    out, amp, tot = np.zeros((h, w), np.float32), 1., 0.
    for i in range(octaves):
        if cy < 1.5 or cx < 1.5: break
        n = noise(h, w, cy, cx, seed + i * 17)
        out += amp * ((1 - np.abs(2 * n - 1)) if puffy else n)
        tot += amp; amp *= gain; cy /= 2.03; cx /= 2.03
    return out / tot


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def over(rgb, a, col, sa):
    oa = sa + a * (1 - sa)
    return (col * sa[..., None] + rgb * (a * (1 - sa))[..., None]) / np.maximum(oa, 1e-5)[..., None], oa


def waterfall():
    U0, V0, U1, V1 = 250, 150, 520, 480
    h, w = (V1 - V0) * K, (U1 - U0) * K
    y = (np.arange(h) / K + V0)[:, None].astype(np.float32); x = (np.arange(w) / K + U0)[None].astype(np.float32)
    top, foot = 175., 392.
    t = np.clip((y - top) / (foot - top), 0, 1)
    xc = 326 + 7.4 * t ** 1.25 + .9 * np.sin(t * 7.5) * t
    hw = 1.5 + 4.3 * t ** .9 + .5 * np.sin(t * 11 + 1)
    dx = (x - xc) + (fbm(h, w, 34 * K, 5 * K, 3, 3) - .5) * 2.2 * (.3 + t)
    r = np.abs(dx) / hw
    body = ss(1.12, .55, r) * ss(top - 1, top + 9, y) * ss(foot + 8, foot - 14, y)
    # long silk threads: noise carried along the fall, so they follow its line
    uu = (dx / hw * 3.2 + 40)
    g = np.random.default_rng(5).random((9, 400)).astype(np.float32)
    silk = cv2.remap(g, np.broadcast_to(uu * 4, (h, w)).astype(np.float32).copy(), np.broadcast_to(t * 7, (h, w)).astype(np.float32).copy(), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
    silk = np.clip(silk, 0, 1)
    water = body * (.5 + .5 * ss(.12, .75, silk))
    shade = ss(2.5, .9, r) * ss(top + 4, top + 26, y) * ss(foot - 8, foot - 50, y) * (1 - body)
    rgb = np.zeros((h, w, 3), np.float32) + np.array([246, 243, 233], np.float32); a = np.zeros((h, w), np.float32)
    rgb, a = over(rgb, a, np.array([84, 104, 120], np.float32), shade * .2 * (.4 + .6 * noise(h, w, 9 * K, 3 * K, 8)))
    rgb, a = over(rgb, a, np.array([247, 245, 237], np.float32), water * .95)
    rgb, a = over(rgb, a, np.array([150, 172, 184], np.float32), body * ss(.38, .1, silk) * .3)
    # the foot: low mist that spreads along the rocks and thins out to nothing
    n = fbm(h, w, 9 * K, 30 * K, 21, 5); p = fbm(h, w, 8 * K, 15 * K, 41, 5, True)
    m = np.zeros((h, w), np.float32)
    for cx, cy, rx, ry, s in [(334, 398, 66, 13, .8), (314, 405, 60, 12, .5), (362, 408, 74, 12, .45), (334, 389, 14, 12, .8)]:
        d = ((x - cx) / rx) ** 2 + ((y - cy) / np.where(y < cy, ry, ry * .8)) ** 2
        m = np.maximum(m, s * ss(1.05, 0, np.sqrt(d) + (n - .5) * .55) ** 1.25)
    m = np.clip(m * (.78 + .3 * p), 0, .93)
    rgb, a = over(rgb, a, np.array([246, 243, 234], np.float32), m)
    a *= ss(U0, U0 + 14, x)
    Image.fromarray(np.dstack([np.clip(rgb, 0, 255), np.clip(a, 0, 1) * 255]).astype(np.uint8), 'RGBA').save('work/layers/fall.png', compress_level=3)


def bank(name, u0, u1, v0, v1, scale, rim, seed, size, rows, step, thin):
    """A sea of mist the way shan-shui paints it: soft crests one behind another, each pale along its
    edge, sharp in places and lost in others, thinning into the one below."""
    q = min(1, 3 / scale)                                        # painted at up to 3 px a unit, then enlarged: mist is soft
    s = scale * q; h, w = int((v1 - v0) * s), int((u1 - u0) * s)
    y = (np.arange(h) / s + v0)[:, None].astype(np.float32); x = np.arange(w)[None] / w
    rgb = np.zeros((h, w, 3), np.float32) + np.array([246, 243, 234], np.float32); a = np.zeros((h, w), np.float32)

    def curve(cell, sd, puffy=False):                            # one smooth line along the bank, 0..1
        n = max(4, int((u1 - u0) / cell) + 3)
        g = np.random.default_rng(sd).random(n).astype(np.float32)
        c = cv2.resize(g[None], (w, 1), interpolation=cv2.INTER_CUBIC)[0]
        return np.clip(1 - np.abs(2 * c - 1) ** 1.6, 0, 1) if puffy else np.clip(c, 0, 1)

    paper = fbm(h, w, size * .5 * s, size * 2.4 * s, seed + 300, 5)
    for r in range(rows):
        sd = seed * 100 + r * 7
        heads = .50 * curve(size * 4.6, sd) + .34 * curve(size * 2.1, sd + 1, True) + .16 * curve(size * .85, sd + 2, True)
        crest = rim + r * step - (heads - .5) * size * 1.35 * (1 - .06 * r)
        d = (y - crest[None]) + (paper - .5) * size * .16        # distance below the crest, in painting px
        lost = curve(size * 3.1, sd + 3)[None]                   # where the edge is drawn and where it melts
        edge = ss(-size * .03, size * (.10 + 1.1 * ss(.25, .85, lost)), d)
        fall = np.exp(-np.clip(d, 0, None) / (size * .95))
        body = edge * (.16 + .70 * fall) * (1 - .55 * ss(.45, 1, lost))
        t = np.clip(fall * 1.05 * (.86 + .28 * paper), 0, 1)[..., None]
        col = np.array([222, 224, 219], np.float32) * (1 - t) + np.array([251, 249, 242], np.float32) * t
        rgb, a = over(rgb, a, col, body)
    # thin strands of mist drifting across the hills above the crests
    g = np.random.default_rng(seed + 700); long = fbm(h, w, size * .16 * s, size * 3.2 * s, seed + 701, 4)
    for u in np.arange(u0, u1, size * 2.6):
        cx, cy, rx, ry = u + g.uniform(0, 2) * size, rim - g.uniform(.45, 1.5) * size, g.uniform(1.0, 2.3) * size, g.uniform(.13, .30) * size
        d = np.sqrt(((x * (u1 - u0) + u0 - cx) / rx) ** 2 + ((y - cy - size * .07 * np.sin((x * (u1 - u0) + u0) / size * .9 + seed)) / ry) ** 2)
        rgb, a = over(rgb, a, np.array([250, 248, 240], np.float32), ss(1.1, 0, d + (long - .5) * 1.3) * g.uniform(.22, .5))
    a *= 1 - ss(rim + thin, v1 - 6, y)                           # thins into haze further down instead of stopping
    a *= ss(0, .1, x) * ss(1, .9, x) * .97
    img = np.dstack([np.clip(rgb, 0, 255), np.clip(a, 0, 1) * 255]).astype(np.uint8)
    if q < 1: img = cv2.resize(img, (int((u1 - u0) * scale), int((v1 - v0) * scale)), interpolation=cv2.INTER_CUBIC)
    Image.fromarray(img, 'RGBA').save(f'work/layers/{name}.png', compress_level=3)


if __name__ == '__main__':
    if 'clouds' not in sys.argv: waterfall()
    if 'fall' not in sys.argv:
        # size follows how close each bank is to the camera in the last scene (about 90, 320 and 570 units across the screen)
        bank('cloud_a', 600, 1700, 60, 420, 6, 122, 4, 10, 8, 5.5, 205)
        bank('cloud_b', 500, 2100, 60, 420, 4, 122, 9, 25, 7, 12, 190)
        bank('cloud_c', 300, 2600, 60, 400, 3, 124, 23, 44, 6, 21, 170)
