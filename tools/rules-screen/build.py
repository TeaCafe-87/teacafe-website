"""Prepare the rules page pictures (dist/assets/scenes/rules-02) from the painted originals.

    pip install pillow numpy
    python3 tools/rules-screen/build.py --lake lake.png --screen screen.png --room room.png --room-portrait room-portrait.png

Give only the pictures that changed. Each source is a daytime painting; this script
  - lake: mirrors it (rules read right to left, so spring starts at rule 1), matches its paper to the
    site's paper colour and writes a day and a night version;
  - screen: the painting across the twelve leaves of the folding screen, day and night;
  - rooms: finds the blank doorway in the middle, cuts it out so the lake shows through, writes day
    and night, and stores the doorway's position in rules.html (data-door).
Night is graded from the same picture, so the two versions line up exactly when the theme fades.
"""
import argparse
import re
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "dist/assets/scenes/rules-02"
PAGE = ROOT / "dist/rules.html"
DAY = np.array([242, 236, 221]) / 255    # --tc-paper, day and night (base.css)
NIGHT = np.array([12, 20, 35]) / 255
LEAF_DAY = np.array([246, 240, 225]) / 255    # --rs-leaf, day and night (rules-screen.css)
LEAF_NIGHT = np.array([57, 67, 90]) / 255
LUM = np.array([.30, .59, .11])


def step(a, b, x):
    x = np.clip((x - a) / (b - a), 0, 1)
    return x * x * (3 - 2 * x)


def save(name, rgb, alpha=None):
    data = (np.clip(rgb, 0, 1) * 255).round().astype(np.uint8)
    if alpha is not None:
        data = np.dstack([data, (alpha * 255).round().astype(np.uint8)])
    path = OUT / f"{name}.webp"
    Image.fromarray(data).save(path, quality=84, method=6)
    print(f"{path.relative_to(ROOT)}  {data.shape[1]}x{data.shape[0]}  {path.stat().st_size // 1024} KB")


def painting(im, name, day, night, pale=False):
    """Match a painting's paper to `day` and write its day and night versions. `pale`: light washes, drawn in moonlight at night."""
    px = np.asarray(im).astype(np.float32) / 255
    # The painting's own paper, estimated from its lightest surroundings, then levelled to one tone.
    small = im.resize((150, 75), Image.BOX).filter(ImageFilter.MaxFilter(25)).filter(ImageFilter.GaussianBlur(14))
    paper = np.asarray(small.resize(im.size, Image.BICUBIC)).astype(np.float32) / 255
    tone = np.median(paper.reshape(-1, 3), axis=0)
    px = np.clip(px * (tone / np.maximum(paper, .01)) * .35 + px * .65, 0, 1)
    # Split into pigment and paper: how much ink covers each point, and what colour that ink is.
    dark = np.max((tone - px) / tone, axis=2)
    light = np.max((px - tone) / (1 - tone), axis=2)
    ink = np.clip(np.maximum((dark - .035) / .965 * 1.9, (light - .10) / .9), 0, 1)[..., None]
    colour = np.clip(tone + (px - tone) / np.maximum(ink, 1e-3), 0, 1)
    save(f"{name}-day", day * (1 - ink) + colour * ink)
    if pale:
        # The darker the paint, the brighter the moonlight on it; paper grain is smoothed out first so it leaves no specks.
        soft = lambda a, r: np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255
        depth = soft(np.clip((tone * LUM).sum() - (px * LUM).sum(-1), 0, 1), .7)[..., None]
        light = step(.035, .20, depth) * .20 + np.clip(depth * .75, 0, .34)
        tint = np.array([.62, .74, .86]) + (px - (px * LUM).sum(-1, keepdims=True)) * [1.5, 1.5, 1.0]
        save(f"{name}-night", night + (np.clip(tint, 0, 1) - night) * light)
        return
    lum = (colour * LUM).sum(-1, keepdims=True)
    moonlit = np.array([.05, .075, .14]) * (1 - lum) + np.array([.66, .74, .88]) * lum + (colour - lum) * [.56, .75, .75]
    cover = ink * .9 * step(.08, .28, ink)      # faint stains on the paper would show against the dark
    save(f"{name}-night", night * (1 - cover) + np.clip(moonlit, 0, 1) * cover)


def lake(source):
    im = ImageOps.mirror(Image.open(source).convert("RGB"))
    if im.width > 2400:
        im = im.resize((2400, round(im.height * 2400 / im.width)), Image.LANCZOS)
    painting(im, "lake", DAY, NIGHT)


def screen(source):
    im = Image.open(source).convert("RGB")
    if not 1.3 < im.width / im.height < 1.8:
        raise SystemExit(f"the screen painting must be about 3:2, got {im.width}x{im.height}")
    if im.width > 1800:
        im = im.resize((1800, round(im.height * 1800 / im.width)), Image.LANCZOS)
    painting(im, "screen", LEAF_DAY, LEAF_NIGHT, pale=True)


def doorway(px):
    """Edges of the blank opening: walk out from its middle until the picture stops being blank."""
    h, w = px.shape[:2]
    cx, cy = w // 2, int(h * .4)
    blank = np.median(px[cy - h // 40:cy + h // 40, cx - w // 40:cx + w // 40].reshape(-1, 3), axis=0)
    same = np.abs(px - blank).max(axis=2) < .09

    def edge(line, start, way):
        i = start
        while 0 < i < len(line) - 1 and (line[i] or line[i + way]):
            i += way
        return i
    rows = [int(h * f) for f in (.30, .35, .40, .45, .50)]
    cols = [int(w * f) for f in (.42, .46, .50, .54, .58)]
    x0, x1 = (int(np.median([edge(same[y], cx, d) for y in rows])) for d in (-1, 1))
    y0, y1 = (int(np.median([edge(same[:, x], cy, d) for x in cols])) for d in (-1, 1))
    if not (.3 < (x1 - x0) / w < .97 and .2 < (y1 - y0) / h < .8):
        raise SystemExit(f"doorway not found (got {x0},{y0} to {x1},{y1} of {w}x{h}): the opening must be plain and blank")
    return x0, y0, x1, y1


def room(source, name):
    im = Image.open(source).convert("RGB")
    if max(im.size) > 2000:
        im.thumbnail((2000, 2000), Image.LANCZOS)
    px = np.asarray(im).astype(np.float32) / 255
    h, w = px.shape[:2]
    x0, y0, x1, y1 = doorway(px)
    alpha = np.ones((h, w), np.float32)
    alpha[y0:y1 + 1, x0:x1 + 1] = 0
    save(f"{name}-day", px, alpha)
    lum = (px * LUM).sum(-1, keepdims=True)
    lo, hi = np.percentile(lum[alpha > 0], (2, 98))     # pale paintings need their full range, or beams and paper merge
    t = step(lo, hi, lum)
    save(f"{name}-night", np.array([.045, .062, .108]) * (1 - t) + np.array([.165, .212, .318]) * t + (px - lum) * .16, alpha)
    door = ",".join(f"{v:.4f}" for v in (x0 / w, y0 / h, (x1 + 1) / w, (y1 + 1) / h))
    page = PAGE.read_text(encoding="utf-8")
    page, n = re.subn(rf'(data-room="{name}"[^>]*? data-size=")[^"]*(" data-door=")[^"]*"', rf'\g<1>{w},{h}\g<2>{door}"', page)
    if n != 1:
        raise SystemExit(f'rules.html has no data-room="{name}"')
    PAGE.write_text(page, encoding="utf-8", newline="\n")
    print(f"{name}: doorway {door}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--lake")
    ap.add_argument("--screen")
    ap.add_argument("--room")
    ap.add_argument("--room-portrait")
    a = ap.parse_args()
    if not (a.lake or a.screen or a.room or a.room_portrait):
        ap.error("give at least one picture")
    OUT.mkdir(parents=True, exist_ok=True)
    if a.lake:
        lake(a.lake)
    if a.screen:
        screen(a.screen)
    if a.room:
        room(a.room, "room")
    if a.room_portrait:
        room(a.room_portrait, "room-portrait")
