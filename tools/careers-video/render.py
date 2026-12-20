"""職業指南「圓湖市集」：一張 2:1 盆地湖岸全景 → 捲動影片（鏡頭沿湖岸由左往右，五攤各停一次）。

和規則頁同一套做法（tools/rules-video/render.py），但只有一張畫、沒有門洞穿越。
停點和 dist/careers.html 的 data-scene-stops、dist/data/scenes/careers-01.json 的 beats 一致。

usage:
  python3 render.py preview <painting.png>            # 七個停點＋過場的關鍵影格 → /tmp/careers_preview
  python3 render.py encode  <painting.png> <outdir>   # 白天 desktop／portrait 兩支 MP4＋海報＋camera.json

座標：u＝畫寬比例、v＝畫高比例（左上原點）、w＝視窗寬佔畫寬。換更高解析度的同一張圖不用改。
原圖：Gemini 生成 1408×704 → 修掉小船與熱氣 → Real-ESRGAN anime_6B ×4（5632×2816）。
"""
import json, math, os, subprocess, sys
import numpy as np
from PIL import Image

FPS = 30
FRAMES = 480                      # 16 秒，和規則頁相同（捲動長度由 CSS 決定，格數只影響細緻度與檔案大小）
SIZES = {'desktop': (1600, 900), 'portrait': (810, 1440)}

# 五間主攤位（u 中心, v 中心），由左往右＝網站的幕次順序
STALLS = {
    'culinary':   (0.098, 0.74),   # 小吃攤：蒸籠、陶爐
    'artist':     (0.310, 0.74),   # 書畫攤：畫軸、畫桌
    'scribe':     (0.450, 0.75),   # 刻印攤：油紙傘、印章櫃
    'inventor':   (0.730, 0.73),   # 木工鐵匠工坊：鐵砧、爐
    'apothecary': (0.940, 0.72),   # 藥鋪：藥櫃、葫蘆
}
STOPS = [('culinary', 0.30), ('artist', 0.46), ('scribe', 0.62), ('inventor', 0.78), ('apothecary', 0.94)]
HOLD = 0.035                      # 停點前後的慢速段（鏡頭幾乎停住）


def _stall(name, layout, w, nudge=0.0):
    """攤位落在畫面下方（文字在中間偏上），回傳鏡頭 (cx, cy, w)。"""
    u, v = STALLS[name]
    vh = w * SIZES[layout][1] / SIZES[layout][0] / 0.5      # 視窗高佔畫高的比例（畫面 2:1）
    return (u + nudge, v - 0.19 * vh, w)


def _paths():
    out = {}
    for layout, w_close, title, picker in (
        ('desktop', 0.46, (0.50, 0.34, 0.62), (0.53, 0.50, 0.89)),
        ('portrait', 0.20, (0.50, 0.46, 0.28), (0.50, 0.52, 0.28)),
    ):
        k = [(0.00, *title), (0.06, title[0], title[1] + 0.01, title[2]),
             (0.11, *picker), (0.17, picker[0] + 0.005, picker[1], picker[2] * 0.985)]
        for name, s in STOPS:
            a = _stall(name, layout, w_close * 1.03, -0.006)
            b = _stall(name, layout, w_close, 0.006)
            k += [(s - HOLD, *a), (min(s + HOLD, 1.0), *b)]
        k.append((1.0, *_stall('apothecary', layout, w_close * 0.97, 0.008)))
        out[layout] = k
    return out


PATHS = _paths()
DRIFT = dict(x=0.0020, y=0.0012, tx=11.0, ty=8.5)   # 極輕微飄動，不旋轉、不晃

_CACHE = {}


def cam(layout, p):
    if layout not in _CACHE:
        from scipy.interpolate import PchipInterpolator
        a = np.array(PATHS[layout], float)
        _CACHE[layout] = PchipInterpolator(a[:, 0], a[:, 1:], axis=0)
    cx, cy, w = _CACHE[layout](min(max(p, 0.0), 1.0))
    t = p * FRAMES / FPS
    cx += DRIFT['x'] * w * math.sin(2 * math.pi * t / DRIFT['tx'])
    cy += DRIFT['y'] * w * math.sin(2 * math.pi * t / DRIFT['ty'] + 0.7)
    return float(cx), float(cy), float(w)


def clamp_cam(cx, cy, w, aspect, out_w, out_h):
    vh = w * out_h / out_w
    k = min(1.0, 1.0 / w, aspect / vh)
    w *= k; vh *= k
    cx = min(max(cx, w / 2), 1 - w / 2)
    cy_abs = min(max(cy * aspect, vh / 2), aspect - vh / 2)
    return cx, cy_abs / aspect, w


class Painting:
    def __init__(self, path):
        im = Image.open(path).convert('RGB')
        self.aspect = im.height / im.width
        self.W, self.H = im.size
        self.img = np.asarray(im)

    def frame(self, layout, p):
        import cv2
        out_w, out_h = SIZES[layout]
        cx, cy, w = clamp_cam(*cam(layout, p), self.aspect, out_w, out_h)
        s = out_w / (w * self.W)
        M = np.array([[s, 0, out_w / 2 - cx * self.W * s], [0, s, out_h / 2 - cy * self.H * s]], np.float32)
        return cv2.warpAffine(self.img, M, (out_w, out_h), flags=cv2.INTER_AREA if s < 1 else cv2.INTER_CUBIC,
                              borderMode=cv2.BORDER_REFLECT101), (cx, cy, w)


def camera_json(layout, aspect):
    out_w, out_h = SIZES[layout]
    return {
        'version': 2, 'scene': 'careers-01', 'theme': 'day', 'layout': layout,
        'fps': FPS, 'frames': FRAMES, 'size': [out_w, out_h], 'paintingAspect': round(aspect, 5),
        'cameraFields': ['cx', 'cy', 'w'],
        'projection': '畫面座標 (u,v) → 螢幕 x = (u-cx)/w*W + W/2, y = (v-cy)*aspect/w*W + H/2（W,H＝影片寬高，未經 CSS cover 裁切）',
        'stops': [{'id': n, 'at': s} for n, s in STOPS],
        'stalls': {k: list(v) for k, v in STALLS.items()},
        'camera': [[round(x, 5) for x in clamp_cam(*cam(layout, i / (FRAMES - 1)), aspect, out_w, out_h)]
                   for i in range(FRAMES)],
    }


def encode(pt, layout, out_mp4, crf=27):
    out_w, out_h = SIZES[layout]
    gop = 4 if layout == 'desktop' else 8
    cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24',
           '-s', f'{out_w}x{out_h}', '-r', str(FPS), '-i', '-',
           '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-preset', 'slow',
           '-crf', str(crf), '-g', str(gop), '-keyint_min', str(gop), '-sc_threshold', '0', '-bf', '0',
           '-an', '-movflags', '+faststart', out_mp4]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    first = last = None
    for i in range(FRAMES):
        img = pt.frame(layout, i / (FRAMES - 1))[0]
        first = img if first is None else first
        last = img
        proc.stdin.write(img.tobytes())
    proc.stdin.close()
    assert proc.wait() == 0, out_mp4
    return first, last


def cmd_preview(path):
    os.makedirs('/tmp/careers_preview', exist_ok=True)
    pt = Painting(path)
    marks = [0.0, 0.14] + [s for _, s in STOPS] + [0.22, 0.54, 0.70]
    for layout in SIZES:
        for p in marks:
            Image.fromarray(pt.frame(layout, p)[0]).save(f'/tmp/careers_preview/{layout}-{round(p*100):03d}.jpg', quality=86)
    print('/tmp/careers_preview')


def cmd_encode(path, outdir):
    os.makedirs(outdir, exist_ok=True)
    pt = Painting(path)
    for layout in SIZES:
        stem = f'{outdir}/careers-day-{layout}'
        first, last = encode(pt, layout, stem + '.mp4')
        Image.fromarray(first).save(stem + '-start.webp', quality=82)
        Image.fromarray(last).save(stem + '-end.webp', quality=82)
        with open(stem + '.camera.json', 'w') as f:
            json.dump(camera_json(layout, pt.aspect), f, ensure_ascii=False, separators=(',', ':'))
        print(stem, os.path.getsize(stem + '.mp4') // 1024, 'KB')


if __name__ == '__main__':
    # 自我檢查：鏡頭關鍵格的時間要遞增，否則 PCHIP 會報錯或亂跳
    for lay, ks in PATHS.items():
        ts = [k[0] for k in ks]
        assert ts == sorted(ts) and len(set(ts)) == len(ts), (lay, ts)
    c, *a = sys.argv[1:]
    {'preview': cmd_preview, 'encode': cmd_encode}[c](*a)
