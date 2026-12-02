"""規則頁第一幕「晨霧松亭・登山門」：一幅直立長卷 → 鳥的視角往上飛的捲動影片。

不是 3D、也不是分層視差：整幅畫是一張平面圖，影片是一隻鳥的鏡頭沿石階往上飛。
白天、黑夜兩張畫構圖相同，共用同一組鏡頭。

穿過山門牌坊用「門洞取景」：鏡頭 A 一路飛向門洞，門洞裡看到的是鏡頭 B（前方的碑林，
帶霧，所以在牌坊站就隱約看得到石碑）。A 衝進門洞時門洞擴大到滿版，之後只剩鏡頭 B
繼續往碑林前進——沒有白畫面、沒有跳接。

usage:
  python3 render.py upscale  <weights.pth> <in.png> <out.png>   # Real-ESRGAN x4（../journey-video-v2/esrgan_onnx.py）
  python3 render.py align    <day.png> <night.png> <out.png>    # 黑夜版對齊白天版
  python3 render.py preview  <day.png> [night.png]               # 關鍵影格 → /tmp/rules_preview
  python3 render.py encode   <day.png> <night.png> <outdir>      # 四支 MP4＋海報＋camera.json

座標一律是「畫寬＝1」的比例：u＝畫寬比例、v＝畫高比例（左上原點），w＝視窗寬佔畫寬。
換更高解析度的原圖時，路徑與熱點都不用改。
"""
import json, math, os, subprocess, sys
import numpy as np
from PIL import Image

FPS = 30
FRAMES = 480                      # 16 秒
SIZES = {'desktop': (1600, 900), 'portrait': (810, 1440)}

# 停留站（文字與互動放這裡）：影片進度 p 範圍。卷一 標題／卷二 石燈籠／卷三 碑林／卷四 孤峰。牌坊不停留，只是轉場。
STATIONS = [('juan1_title', 0.00, 0.06), ('juan2_lanterns', 0.27, 0.36),
            ('juan3_steles', 0.70, 0.84), ('juan4_summit', 0.97, 1.00)]
TRANSITIONS = [('gate_transition', 0.40, 0.555)]   # 接近牌坊 → 穿過門洞

# 山門牌坊中間的門洞（u0, v0, u1, v1）
GATE_OPENING = (0.5468, 0.4737, 0.6200, 0.5050)
PORTAL = dict(show=0.40, fill=0.540, handoff=0.555, clear_from=0.48)   # 門洞顯示 B、溶成滿版、交給 B、霧開始散

# 鏡頭關鍵格 [p, cx, cy, w]，PCHIP 平滑（不過衝）。A＝門洞之前，B＝門洞裡與之後。
PATHS = {
    'desktop': {
        'A': [
            (0.000, 0.46, 0.860, 0.92),   # 卷一：溪邊、古松（大標）
            (0.060, 0.47, 0.853, 0.90),
            (0.130, 0.50, 0.822, 0.72),   # 壓低貼著石階
            (0.200, 0.59, 0.760, 0.58),   # 隨石階右彎
            (0.270, 0.63, 0.645, 0.62),   # 卷二：石燈籠
            (0.360, 0.62, 0.630, 0.60),
            (0.420, 0.585, 0.560, 0.52),  # 沿上段石階
            (0.480, 0.583, 0.486, 0.46),  # 牌坊：轉場（不停，門洞裡隱約是碑林）
            (0.520, 0.5834, 0.4885, 0.24),
            (0.555, 0.5834, 0.4890, 0.075),
        ],
        'B': [
            (0.400, 0.545, 0.300, 0.86),
            (0.480, 0.544, 0.302, 0.82),
            (0.555, 0.535, 0.318, 0.64),  # 穿過門洞後繼續向前
            (0.640, 0.525, 0.330, 0.50),
            (0.700, 0.515, 0.331, 0.44),  # 卷三：碑林（十二座碑＝十二條規則）
            (0.840, 0.515, 0.329, 0.43),
            (0.920, 0.540, 0.215, 0.78),  # 抬升
            (1.000, 0.500, 0.150, 0.92),  # 卷四：孤峰、亭、紅日、天空留白
        ],
    },
    'portrait': {
        'A': [
            (0.000, 0.40, 0.790, 0.56),
            (0.060, 0.41, 0.786, 0.54),
            (0.130, 0.49, 0.800, 0.42),
            (0.200, 0.60, 0.735, 0.38),
            (0.270, 0.62, 0.660, 0.38),
            (0.360, 0.615, 0.655, 0.37),
            (0.420, 0.585, 0.560, 0.34),
            (0.480, 0.583, 0.492, 0.27),
            (0.520, 0.5834, 0.4893, 0.12),
            (0.555, 0.5834, 0.4894, 0.042),
        ],
        'B': [
            (0.400, 0.530, 0.285, 0.32),
            (0.480, 0.530, 0.287, 0.31),
            (0.555, 0.524, 0.298, 0.29),
            (0.640, 0.520, 0.303, 0.275),
            (0.700, 0.515, 0.305, 0.27),
            (0.840, 0.515, 0.305, 0.27),
            (0.920, 0.580, 0.250, 0.42),
            (1.000, 0.620, 0.210, 0.46),   # 手機最後停在孤峰與亭（紅日在畫面外）
        ],
    },
}

# 極輕微的飄動（畫寬比例）：週期很長、不旋轉，只讓停住時不是死畫面
DRIFT = dict(x=0.0025, y=0.0015, tx=11.0, ty=8.5)

# 互動／即時層用的畫面座標。碑林每一座碑：(u_center, v_top, v_bottom, half_width)
STELES = [
    (0.3908, 0.3255, 0.3388, 0.0060), (0.4076, 0.3185, 0.3373, 0.0075),
    (0.4237, 0.3251, 0.3388, 0.0055), (0.4392, 0.3164, 0.3373, 0.0080),
    (0.4584, 0.3242, 0.3373, 0.0060), (0.4789, 0.3129, 0.3426, 0.0095),
    (0.5031, 0.3233, 0.3426, 0.0070), (0.5261, 0.3120, 0.3420, 0.0090),
    (0.5503, 0.3239, 0.3414, 0.0065), (0.5720, 0.3145, 0.3414, 0.0090),
    (0.6017, 0.3201, 0.3414, 0.0075), (0.6253, 0.3254, 0.3420, 0.0065),
]
# 文字區（紅框）：各站停留時，影片畫面上適合放規則文字的位置（x, y, w, h，影片寬高比例，CSS cover 前）
TEXT_ZONES = {
    'desktop': {
        'juan1_title':     (0.71, 0.06, 0.26, 0.42),   # 大標「伺服器規則」
        'juan3_steles':   (0.18, 0.05, 0.64, 0.30),
        'juan4_summit':   (0.04, 0.24, 0.52, 0.70),
    },
    'portrait': {
        'juan1_title':     (0.06, 0.05, 0.60, 0.36),
        'juan3_steles':   (0.06, 0.05, 0.62, 0.38),
        'juan4_summit':   (0.05, 0.36, 0.46, 0.34),
    },
}
HOTSPOTS = {
    'pine': (0.22, 0.78), 'lantern_l': (0.50, 0.607), 'small_stele': (0.68, 0.64),
    'lantern_r': (0.75, 0.677), 'gate': (0.583, 0.46), 'gate_plaque': (0.583, 0.452),
    'pavilion': (0.76, 0.08), 'peak': (0.75, 0.17), 'sun': (0.21, 0.053),
}


# ── 鏡頭 ─────────────────────────────────────────────────────

_CACHE = {}


def _path(layout, name):
    key = (layout, name)
    if key not in _CACHE:
        from scipy.interpolate import PchipInterpolator
        a = np.array(PATHS[layout][name], float)
        _CACHE[key] = (a[0, 0], a[-1, 0], PchipInterpolator(a[:, 0], a[:, 1:], axis=0))
    return _CACHE[key]


def cam(layout, name, p):
    a, b, f = _path(layout, name)
    cx, cy, w = f(min(max(p, a), b))
    t = p * FRAMES / FPS
    cx += DRIFT['x'] * w * math.sin(2 * math.pi * t / DRIFT['tx'])
    cy += DRIFT['y'] * w * math.sin(2 * math.pi * t / DRIFT['ty'] + 0.7)
    return float(cx), float(cy), float(w)


def smooth(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


def clamp_cam(cx, cy, w, aspect, out_w, out_h):
    vh = w * out_h / out_w
    k = min(1.0, 1.0 / w, aspect / vh)
    w *= k; vh *= k
    cx = min(max(cx, w / 2), 1 - w / 2)
    cy_abs = min(max(cy * aspect, vh / 2), aspect - vh / 2)
    return cx, cy_abs / aspect, w


def to_screen(u, v, c, aspect, out_w, out_h):
    cx, cy, w = c
    s = out_w / w
    return (u - cx) * s + out_w / 2, (v - cy) * aspect * s + out_h / 2


# ── 渲染 ─────────────────────────────────────────────────────

class Painting:
    def __init__(self, path, work_w):
        im = Image.open(path).convert('RGB')
        self.aspect = im.height / im.width
        self.W = work_w
        self.H = round(work_w * self.aspect)
        self.img = np.asarray(im.resize((self.W, self.H), Image.LANCZOS))
        flat = self.img.reshape(-1, 3).astype(np.float32)
        lum = flat.mean(1)
        self.paper = np.median(flat[lum >= np.quantile(lum, 0.6)], axis=0)   # 白天宣紙／黑夜夜霧

    def view(self, c, out_w, out_h):
        import cv2
        cx, cy, w = clamp_cam(*c, self.aspect, out_w, out_h)
        s = out_w / (w * self.W)
        M = np.array([[s, 0, out_w / 2 - cx * self.W * s], [0, s, out_h / 2 - cy * self.H * s]], np.float32)
        return cv2.warpAffine(self.img, M, (out_w, out_h), flags=cv2.INTER_CUBIC,
                              borderMode=cv2.BORDER_REFLECT101), (cx, cy, w)

    def frame(self, layout, p, out_w, out_h):
        """回傳 (影像, 可互動的鏡頭 cA 或 cB, 'A'|'B')。"""
        import cv2
        if p >= PORTAL['handoff']:
            img, cB = self.view(cam(layout, 'B', p), out_w, out_h)
            return img, cB, 'B'
        imgA, cA = self.view(cam(layout, 'A', p), out_w, out_h)
        if p < PORTAL['show']:
            return imgA, cA, 'A'
        imgB, _ = self.view(cam(layout, 'B', p), out_w, out_h)
        # 門洞遮罩（在 A 的畫面上）
        u0, v0, u1, v1 = GATE_OPENING
        x0, y0 = to_screen(u0, v0, cA, self.aspect, out_w, out_h)
        x1, y1 = to_screen(u1, v1, cA, self.aspect, out_w, out_h)
        mask = np.zeros((out_h, out_w), np.float32)
        cv2.rectangle(mask, (int(round(x0)), int(round(y0))), (int(round(x1)), int(round(y1))), 1.0, -1)
        feather = max(1.0, (x1 - x0) * 0.04)
        mask = cv2.GaussianBlur(mask, (0, 0), feather)
        appear = smooth((p - PORTAL['show']) / 0.04)            # 門洞裡的景淡入
        fill = smooth((p - PORTAL['fill']) / (PORTAL['handoff'] - PORTAL['fill']))   # 最後溶成滿版
        a = np.maximum(mask * appear, fill)[..., None]
        # 門洞裡的碑林帶霧：在牌坊站只是隱約，越靠近越清楚
        mist = 0.62 * (1 - smooth((p - PORTAL['clear_from']) / (PORTAL['handoff'] - PORTAL['clear_from'])))
        b = imgB.astype(np.float32) * (1 - mist) + self.paper * mist
        out = imgA.astype(np.float32) * (1 - a) + b * a
        return out.clip(0, 255).astype(np.uint8), cA, 'A'


def work_width(layout):
    out_w, _ = SIZES[layout]
    w_min = min(k[3] for name in 'AB' for k in PATHS[layout][name] if k[3] >= 0.25)
    return int(math.ceil(out_w / w_min * 1.1))


def camera_json(layout, theme, aspect):
    out_w, out_h = SIZES[layout]
    frames = []
    for i in range(FRAMES):
        p = i / (FRAMES - 1)
        layer = 'B' if p >= PORTAL['handoff'] else 'A'
        c = clamp_cam(*cam(layout, layer, p), aspect, out_w, out_h)
        frames.append([round(c[0], 5), round(c[1], 5), round(c[2], 5), layer])
    return {
        'version': 2, 'scene': 'rules-01', 'theme': theme, 'layout': layout,
        'fps': FPS, 'frames': FRAMES, 'size': [out_w, out_h], 'paintingAspect': round(aspect, 5),
        'cameraFields': ['cx', 'cy', 'w', 'layer'],
        'projection': '畫面座標 (u,v) → 螢幕 x = (u-cx)/w*W + W/2, y = (v-cy)*aspect/w*W + H/2'
                      '（W,H＝影片寬高，未經 CSS cover 裁切）',
        'portal': {'opening': GATE_OPENING, **PORTAL,
                   'note': f"p<{PORTAL['handoff']} 時碑林只出現在門洞裡（帶霧、不可點）；之後畫面全是鏡頭 B"},
        'stations': [{'id': s[0], 'from': s[1], 'to': s[2]} for s in STATIONS],
        'transitions': [{'id': s[0], 'from': s[1], 'to': s[2]} for s in TRANSITIONS],
        'steles': [{'u': s[0], 'vTop': s[1], 'vBottom': s[2], 'halfWidth': s[3]} for s in STELES],
        'hotspots': {k: list(v) for k, v in HOTSPOTS.items()},
        'textZones': TEXT_ZONES[layout],
        'camera': frames,
    }


def render_frames(painting, layout):
    out_w, out_h = SIZES[layout]
    for i in range(FRAMES):
        yield painting.frame(layout, i / (FRAMES - 1), out_w, out_h)[0]


def encode(painting, layout, out_mp4, crf=21):
    out_w, out_h = SIZES[layout]
    gop = 4 if layout == 'desktop' else 8
    cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24',
           '-s', f'{out_w}x{out_h}', '-r', str(FPS), '-i', '-',
           '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-preset', 'slow',
           '-crf', str(crf), '-g', str(gop), '-keyint_min', str(gop), '-sc_threshold', '0', '-bf', '0',
           '-an', '-movflags', '+faststart', out_mp4]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    first = last = None
    for img in render_frames(painting, layout):
        if first is None: first = img
        last = img
        proc.stdin.write(img.tobytes())
    proc.stdin.close()
    assert proc.wait() == 0, out_mp4
    return first, last


def cmd_preview(day, night=None):
    os.makedirs('/tmp/rules_preview', exist_ok=True)
    for theme, path in (('day', day), ('night', night)):
        if not path: continue
        for layout, (ow, oh) in SIZES.items():
            pt = Painting(path, work_width(layout))
            for p in [i / 15 for i in range(16)]:
                img = pt.frame(layout, p, ow, oh)[0]
                Image.fromarray(img).save(f'/tmp/rules_preview/{theme}-{layout}-{round(p*100):03d}.jpg', quality=88)
    print('/tmp/rules_preview')


def cmd_encode(day, night, outdir):
    os.makedirs(outdir, exist_ok=True)
    for theme, path in (('day', day), ('night', night)):
        for layout in SIZES:
            pt = Painting(path, work_width(layout))
            stem = f'{outdir}/rules-{theme}-{layout}'
            first, _ = encode(pt, layout, stem + '.mp4', crf=23)
            Image.fromarray(first).save(stem + '-start.jpg', quality=86)
            if theme == 'day':   # night is aligned to day and shares its camera (rules-01.json rulesCamera)
                with open(stem + '.camera.json', 'w') as f:
                    json.dump(camera_json(layout, theme, pt.aspect), f, ensure_ascii=False, separators=(',', ':'))
            print(stem, os.path.getsize(stem + '.mp4') // 1024, 'KB')


def cmd_align(day, night, out):
    """黑夜版是由白天版重繪的，整體會有幾個像素的平移與些微縮放（實測上方約 2 px、下方約 17 px）。
    用格點小塊比對梯度找出對應點，以 RANSAC 擬合仿射，把黑夜版對齊到白天版，
    讓門洞遮罩與互動熱點在兩個版本都對得上。"""
    import cv2
    a = cv2.imread(day, 0).astype(np.float32)
    bc = cv2.imread(night)
    bc = cv2.resize(bc, (a.shape[1], a.shape[0]), interpolation=cv2.INTER_LANCZOS4)
    b = cv2.cvtColor(bc, cv2.COLOR_BGR2GRAY).astype(np.float32)

    def grad(x):
        x = cv2.GaussianBlur(x, (0, 0), 1.5)
        g = np.hypot(cv2.Sobel(x, cv2.CV_32F, 1, 0), cv2.Sobel(x, cv2.CV_32F, 0, 1))
        return g / (cv2.GaussianBlur(g, (0, 0), 25) + 1)

    ga, gb = grad(a), grad(b)
    H, W = a.shape
    ph, pw, R = int(H * 0.025), int(W * 0.06), int(W * 0.03)
    src, dst = [], []
    for y in range(R + ph, H - R - ph, ph):
        for x in range(R + pw, W - R - pw, pw):
            t = ga[y - ph:y + ph, x - pw:x + pw]
            if t.std() < 0.15: continue                       # 只用有筆觸的區塊
            sr = gb[y - ph - R:y + ph + R, x - pw - R:x + pw + R]
            res = cv2.matchTemplate(sr, t, cv2.TM_CCOEFF_NORMED)
            _, mv, _, ml = cv2.minMaxLoc(res)
            if mv > 0.6:
                src.append((x, y)); dst.append((x + ml[0] - R, y + ml[1] - R))
    M, inl = cv2.estimateAffine2D(np.float32(dst), np.float32(src), ransacReprojThreshold=3)
    cv2.imwrite(out, cv2.warpAffine(bc, M, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT101))
    print('matches', len(src), 'inliers', int(inl.sum()), 'affine', np.round(M, 4).tolist())


def cmd_upscale(weights, src, dst):
    here = os.path.dirname(os.path.abspath(__file__))
    subprocess.check_call([sys.executable, '-I', os.path.join(here, '..', 'journey-video-v2', 'esrgan_onnx.py'),
                           weights, src, dst])


if __name__ == '__main__':
    c, *a = sys.argv[1:]
    {'preview': cmd_preview, 'encode': cmd_encode, 'upscale': cmd_upscale, 'align': cmd_align}[c](*a)
