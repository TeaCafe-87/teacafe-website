"""Turn GPT's book pictures into the files the Wiki opening uses (docs/scenes/wiki-book/README.md).

    pip install pillow numpy        (ffmpeg on the PATH)
    python3 tools/wiki-book/build.py <folder with wiki-flip.mp4, wiki-first-16x9.png, wiki-last-16x9.png, wiki-3-pages.png>

The film is recut so nothing waits: the first leaf lifts while the cover is still landing, the run of leaves
starts while the first one lands, and the run is cut to its two ends. In the source the left half of the book
jumps from a flat cover to a thick stack; here the stack grows out of the cover as the leaves come over.

The open book ends with curved pages. The page zooms into a flat rectangle, so the film gets FLAT extra
frames in which the pages settle flat; wood the curve used to cover is painted in from just above it."""
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[2] / 'dist/assets/scenes/wiki-book'
W, H, FPS = 1920, 1080, 60
FLAT = 50                                 # extra frames in which the pages settle
COVER_IN, COVER_DOWN, LEAF_UP = 4, 71, 73 # source frames: the cover starts, has landed; the first leaf starts
LIFT = 52                                 # cover frame at which the first leaf already lifts
RUN_AT, LEAF_DOWN = 131, 143              # first-leaf frame at which the run starts; the leaf has landed
RUN, RUN_OUT, TAIL, END = 145, 172, 280, 343  # the run: RUN..RUN_OUT, then TAIL..END
BLEND = 3                                 # frames that soften the cut
GROW, THICK = 156, .94                    # the left stack grows from GROW to RUN_OUT, to this share of its final height
LAID = [(292, 683), (731, 683), (674, 955), (106, 955)]    # the first leaf, lying on the cover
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


def soften(a, r):
    for axis in (0, 1):
        pad = [(r + 1, r) if n == axis else (0, 0) for n in range(a.ndim)]
        total = np.pad(a, pad, 'edge').cumsum(axis, dtype=np.float64)
        n = total.shape[axis]
        a = (total.take(range(2 * r + 1, n), axis) - total.take(range(n - 2 * r - 1), axis)) / (2 * r + 1)
    return a.astype(np.float32)


def recut(film, last):
    """film: source frame number -> picture. Yields the shortened film up to the open book."""
    at = lambda n: film[n].astype(np.float32)
    x, y = np.arange(W), np.arange(H)[:, None]
    spine = np.where(y < 643, 732, 732 - (y - 643) * 58 / 317)
    left = np.clip(spine - x, 0, 1)[..., None]              # 1 on the left half
    laid, bare = at(LEAF_DOWN), at(RUN - 1)             # the left page: as the leaf leaves it, as the run paints it

    def outline(quad, bow):                                 # top and bottom of the left page in every column
        (x0, y0), (x1, y1), (x2, y2), (x3, y3) = quad
        top = np.interp(x, [x3, x0, x1], [y3, y0, y1])
        foot = np.interp(x, [x3, x2], [y3, y2])
        if bow:
            top = top + np.where(x > x0, curve(TOP, (x - x0) / (x1 - x0)), 0)
            foot = foot + curve(FOOT, (x - x3) / (x2 - x3))
        return top, foot
    (top0, foot0), (top1, foot1) = outline(LAID, False), outline(PAGE, True)

    def stack(k):                                           # the left half with k of its final height
        top, foot, board = top0 + (top1 - top0) * k, foot0 + (foot1 - foot0) * k, 958 + 12 * k
        src = np.where(y < top, y - top + top1, np.where(y < foot, top1 + (y - top) / np.maximum(foot - top, 1) * (foot1 - top1),
              np.where(y < board, foot1 + (y - foot) / np.maximum(board - foot, 1) * (970 - foot1), y - board + 970)))
        src = np.where(y < top, np.where(y > top - 40, src, y), src)
        return rows(last, np.where((x < 100) | (y < 600), y, src))

    for n in range(COVER_IN, LIFT):
        yield at(n)
    for n in range(LEAF_UP, RUN_AT):                        # cover landing on the left, leaf lifting on the right
        cover = LIFT + n - LEAF_UP
        yield at(n) if cover >= COVER_DOWN else at(cover) * left + at(n) * (1 - left)
    for n in range(RUN, RUN_OUT + BLEND):
        t = np.clip((n - GROW) / (RUN_OUT - GROW), 0, 1)
        k = THICK * t * t * (3 - 2 * t)
        frame, first = at(n), RUN_AT + n - RUN
        under = at(first) if first < LEAF_DOWN else laid
        if k > 0:
            fade = min(1, k * 5)
            under = under * (1 - fade) + stack(k) * fade
        # Where a leaf of the run covers the left page: everything above its outline, the lowest sharp change in the column.
        change = (frame - bare).mean(2)
        sharp = np.abs(change - soften(change, 12)) > 13
        sharp &= (soften(sharp.astype(np.float32), 1) > .3) & (x < spine - 12) & (y < 946)
        low = np.where(sharp.any(0), H - 1 - sharp[::-1].argmax(0), 0).astype(float)
        low = np.median(np.lib.stride_tricks.sliding_window_view(np.pad(low, 7, 'edge'), 15), 1)
        if low.max() > 895:                                 # once over, a leaf reaches from its free edge to the spine
            near = low.argmax()
            low[near:740] = low[near]
        leaf = np.clip(low + 1.5 - y, 0, 1)[..., None]
        shade = soften(np.where(leaf[..., 0] > 0, 0, change), 14) / np.maximum(soften((leaf[..., 0] == 0).astype(np.float32), 14), .05)
        shade = 1 + (np.clip(shade, -60, 0) / 230 * (y > 600))[..., None] * [.85, 1, 1.2]   # warm, like the painted ones
        if k > 0:                                           # the leaves ride on the growing stack
            up = (foot0 - foot1) * k * np.clip((y - 560) / 395, 0, 1) * np.clip((spine - x) / 25, 0, 1)
            frame, leaf = rows(frame, y + up), rows(np.broadcast_to(leaf, (H, W, 1)), y + up)
        half = frame * leaf + under * shade * (1 - leaf)
        frame = half * left + at(n) * (1 - left)
        if n >= RUN_OUT:
            t = (n - RUN_OUT + 1) / (BLEND + 1)
            frame = frame * (1 - t) + at(TAIL + n - RUN_OUT) * t
        yield frame
    for n in range(TAIL + BLEND, END):
        yield at(n)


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
    dec = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', str(source / 'wiki-flip.mp4'), '-frames:v', str(END), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
    film = {}
    for n in range(END):
        frame = dec.stdout.read(W * H * 3)
        assert len(frame) == W * H * 3, f'the film has only {n} frames'
        if n < RUN_OUT + BLEND or n >= TAIL:
            film[n] = np.frombuffer(frame, 'uint8').reshape(H, W, 3)
    last = np.asarray(last).astype(np.float32)
    count = 0
    for frame in recut(film, last):
        enc.stdin.write(np.clip(frame + .5, 0, 255).astype('uint8').tobytes())
        count += 1
    print(f'open after {count / FPS:.2f} s (ZOOM_AT in wiki-opening.js)')
    for frame in flatten(last):
        enc.stdin.write(np.clip(frame + .5, 0, 255).astype('uint8').tobytes())
    enc.stdin.close()
    assert enc.wait() == 0 and dec.wait() == 0
    for f in sorted(OUT.iterdir()):
        print(f.name, f.stat().st_size)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]))
