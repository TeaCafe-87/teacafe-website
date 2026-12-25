"""Turn GPT's book pictures into the files the Wiki opening uses (docs/scenes/wiki-book/README.md).

    pip install pillow numpy        (ffmpeg on the PATH)
    python3 tools/wiki-book/build.py <folder with wiki-flip.mp4, wiki-first-16x9.png, wiki-last-16x9.png, wiki-3-pages.png>

The open book ends with curved pages. The page zooms into a flat rectangle, so the film gets FLAT extra
frames in which the pages settle flat; wood the curve used to cover is painted in from just above it."""
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[2] / 'dist/assets/scenes/wiki-book'
W, H, FPS = 1920, 1080, 60
KEEP, FLAT = 350, 50                      # frames of the original film, then the settling
PAGE = [(305, 645), (1160, 647), (1216, 918), (120, 918)]  # the flat pages; BOOK in wiki-opening.js is the same quad
COVER = 962                               # bottom edge of the page block
# How far the painted edge lies below (+) or above (-) the flat one, across the spread (0..1).
TOP = [(0, -3), (.17, 2), (.27, -9), (.38, -24), (.42, -20), (.462, -4), (.497, 19), (.52, 1), (.56, -10), (.626, -16), (.72, -7), (.825, 3), (1, 0)]
FOOT = [(0, 0), (.164, 4), (.28, -5), (.39, -15), (.43, -7), (.47, 12), (.504, 42), (.54, 5), (.58, -6), (.63, -10), (.72, -4), (.80, 2), (1, 0)]


def homography(src, dst):
    a, b = [], []
    for (x, y), (u, v) in zip(src, dst):
        a += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
        b += [u, v]
    return np.append(np.linalg.solve(np.array(a, float), b), 1).reshape(3, 3)


def curve(points, u):
    grid = np.linspace(0, 1, 1001)
    x, y = zip(*points)
    smooth = np.convolve(np.pad(np.interp(grid, x, y), 15, 'edge'), np.hanning(31) / np.hanning(31).sum(), 'valid')
    return np.interp(u, grid, smooth, 0, 0)


def rows(image, y):
    """Sample every column of the image at fractional rows."""
    y = np.clip(y, 0, H - 1.001)
    i, cols = y.astype(int), np.arange(W)[None]
    part = (y - i)[..., None]
    return image[i, cols] * (1 - part) + image[i + 1, cols] * part


def flatten(last):
    x, y = np.meshgrid(np.arange(W, dtype=float), np.arange(H, dtype=float))
    m = homography(PAGE, [(0, 0), (1, 0), (1, 1), (0, 1)])

    def place(py):
        d = m[2, 0] * x + m[2, 1] * py + m[2, 2]
        return (m[0, 0] * x + m[0, 1] * py + m[0, 2]) / d, (m[1, 0] * x + m[1, 1] * py + m[1, 2]) / d

    def bend(py):
        u, v = place(py)
        v01 = np.clip(v, 0, 1)
        return (curve(TOP, u) * (1 - v01) + curve(FOOT, u) * v01) * np.clip((COVER - py) / (COVER - 918), 0, 1)

    edge = 616                            # clean wood above the highest point of the pages
    wood = rows(last, np.where((y > edge) & (y < 700), edge - (y - edge) * .4, y))
    for n in range(1, FLAT + 1):
        t = n / FLAT
        left = 1 - t * t * (3 - 2 * t)    # curvature still there
        flat = y
        for _ in range(6):
            flat = y - left * bend(flat)
        u, v = place(flat)
        page = rows(last, flat + bend(flat))
        cover = np.clip(v * 271 + .5, 0, 1)[..., None]      # one soft pixel along the top edge
        book = page * cover + wood * (1 - cover)
        inside = ((u > 0) & (u < 1) & (y > 600) & (y < COVER))[..., None]
        yield np.where(inside, book, last)


def main(source):
    OUT.mkdir(parents=True, exist_ok=True)
    first, last = (Image.open(source / f'wiki-{n}-16x9.png').convert('RGB') for n in ('first', 'last'))
    first.save(OUT / 'closed.webp', quality=82, method=6)
    # Paper grain, as shades of white: it multiplies the page colour, by day and by night.
    sheet = np.asarray(Image.open(source / 'wiki-3-pages.png').convert('L')).astype(float)[250:762, 100:612]
    low = np.asarray(Image.fromarray(sheet.astype('uint8')).resize((8, 8), Image.BOX).resize((512, 512), Image.BICUBIC)).astype(float)
    grain = sheet - low
    fade = np.clip(np.minimum(np.arange(512), 511 - np.arange(512)) / 48, 0, 1)
    fade = np.minimum(fade[:, None], fade[None])
    grain = (grain * fade + np.roll(grain, (256, 256), (0, 1)) * (1 - fade)) / np.sqrt(fade ** 2 + (1 - fade) ** 2)
    Image.fromarray(np.clip(251 + grain * 1.2, 0, 255).astype('uint8') & 254).save(OUT / 'paper.webp', lossless=True, method=6)  # lossy leaves visible blocks

    raw = ['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS)]
    colour = 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p'
    enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', *raw, '-i', '-', '-vf', colour, '-c:v', 'libx264', '-preset', 'slow', '-crf', '24',
                            '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', str(OUT / 'flip.mp4')], stdin=subprocess.PIPE)
    dec = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', str(source / 'wiki-flip.mp4'), '-frames:v', str(KEEP), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
    size = W * H * 3
    count = 0
    while frame := dec.stdout.read(size):
        assert len(frame) == size
        enc.stdin.write(frame)
        count += 1
    assert count == KEEP, f'the film has only {count} frames'
    for frame in flatten(np.asarray(last).astype(np.float32)):
        enc.stdin.write(np.clip(frame + .5, 0, 255).astype('uint8').tobytes())
    enc.stdin.close()
    assert enc.wait() == 0 and dec.wait() == 0
    for f in sorted(OUT.iterdir()):
        print(f.name, f.stat().st_size)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]))
