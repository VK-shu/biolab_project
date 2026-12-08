# 產生 assets/textures/ 的材質圖：python make_textures.py assets/textures
# 程式產生的可無縫拼接材質（numpy FFT 雜訊本身就是週期性的，所以邊緣接得起來）
import numpy as np
from PIL import Image, ImageFilter
import sys, os
out = sys.argv[1]
rng = np.random.default_rng(7)

def noise(n, beta=2.0, seed=None, shape=None):
    r = np.random.default_rng(seed) if seed is not None else rng
    h, w = shape or (n, n)
    fy = np.fft.fftfreq(h)[:, None]; fx = np.fft.fftfreq(w)[None, :]
    f = np.sqrt(fx**2 + fy**2); f[0, 0] = 1
    spec = (r.normal(size=(h, w)) + 1j * r.normal(size=(h, w))) / f**(beta / 2)
    spec[0, 0] = 0
    a = np.real(np.fft.ifft2(spec))
    a = (a - a.min()) / (a.max() - a.min())
    return a

def aniso(h, w, sx, sy, seed):
    r = np.random.default_rng(seed)
    fy = np.fft.fftfreq(h)[:, None]; fx = np.fft.fftfreq(w)[None, :]
    f = np.sqrt((fx * sx)**2 + (fy * sy)**2); f[0, 0] = 1
    spec = (r.normal(size=(h, w)) + 1j * r.normal(size=(h, w))) / f**1.6
    spec[0, 0] = 0
    a = np.real(np.fft.ifft2(spec)); return (a - a.min()) / (a.max() - a.min())

def save(arr, name, q=86):
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    img.save(os.path.join(out, name), quality=q, optimize=True)

def lerp(c0, c1, t):
    c0 = np.array(c0, float); c1 = np.array(c1, float)
    return c0 + (c1 - c0) * t[..., None]

# ---------- 磨石子：灰米色水泥底，夾大小不一的白、黑、紅褐、灰綠碎石
def terrazzo():
    n = 512
    base = lerp((150, 142, 128), (122, 115, 103), noise(n, 2.4, 1))
    base += (noise(n, 0.6, 2)[..., None] - 0.5) * 18
    img = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8))
    from PIL import ImageDraw
    r = np.random.default_rng(3)
    big = Image.new("RGB", (n * 3, n * 3)); 
    for i in range(3):
        for j in range(3): big.paste(img, (i * n, j * n))
    d = ImageDraw.Draw(big)
    pal = [((232, 226, 210), 0.34), ((205, 198, 182), 0.16), ((40, 38, 35), 0.16), ((88, 80, 70), 0.1),
           ((150, 82, 52), 0.1), ((120, 58, 40), 0.06), ((92, 110, 96), 0.05), ((190, 160, 120), 0.03)]
    cols = [p[0] for p in pal]; w = np.array([p[1] for p in pal]); w /= w.sum()
    for _ in range(2600):
        c = cols[r.choice(len(cols), p=w)]
        s = r.choice([1.2, 2, 3, 4, 6, 8, 11], p=[0.3, 0.24, 0.18, 0.12, 0.08, 0.05, 0.03])
        cx, cy = r.uniform(0, n, 2)
        k = r.integers(4, 8); ang = np.sort(r.uniform(0, 2 * np.pi, k))
        rad = s * r.uniform(0.6, 1.2, k)
        jit = np.array(c) + r.normal(0, 10, 3)
        col = tuple(int(v) for v in np.clip(jit, 0, 255))
        for ox in (0, n, 2 * n):
            for oy in (0, n, 2 * n):
                pts = [(cx + ox + rr * np.cos(a), cy + oy + rr * np.sin(a)) for a, rr in zip(ang, rad)]
                d.polygon(pts, fill=col)
    tile = np.array(big.crop((n, n, 2 * n, 2 * n))).astype(float)
    # 舊地板的污漬與磨亮
    tile *= (0.86 + 0.2 * noise(n, 2.2, 4))[..., None]
    save(tile, "terrazzo.jpg")

# ---------- 米黃灰泥牆：斑駁、水漬、黴點
def plaster(name, c0, c1, seed, stain=(92, 74, 48)):
    n = 512
    t = noise(n, 2.2, seed)
    a = lerp(c0, c1, t)
    a += (noise(n, 0.8, seed + 1)[..., None] - 0.5) * 14
    st = noise(n, 2.6, seed + 2)
    m = np.clip((st - 0.58) * 4, 0, 1)
    a = a * (1 - m[..., None] * 0.35) + np.array(stain) * m[..., None] * 0.35
    ring = np.clip(1 - np.abs(st - 0.6) * 40, 0, 1)
    a -= ring[..., None] * 16
    speck = (np.random.default_rng(seed + 3).random((n, n)) > 0.996)
    a[speck] *= 0.55
    save(a, name)

# ---------- 古早綠漆（護牆）：剝落露出底下的灰泥
def teal_paint():
    n = 512
    paint = lerp((64, 108, 100), (44, 82, 78), noise(n, 2.3, 21))
    paint += (noise(n, 0.7, 22)[..., None] - 0.5) * 12
    under = lerp((178, 168, 146), (140, 130, 110), noise(n, 2, 23))
    p = noise(n, 2.8, 24)
    peel = np.clip((p - 0.66) * 9, 0, 1)
    edge = np.clip(1 - np.abs(p - 0.66) * 60, 0, 1)
    a = paint * (1 - peel[..., None]) + under * peel[..., None]
    a -= edge[..., None] * 40
    a *= (0.85 + 0.2 * noise(n, 2.4, 25))[..., None]
    save(a, "paint_teal.jpg")

# ---------- 深色舊木頭：直紋
def wood(name, c0, c1, seed, h=512, w=256):
    g = aniso(h, w, 0.12, 8, seed)
    fine = aniso(h, w, 0.2, 30, seed + 1)
    t = 0.65 * g + 0.35 * fine
    a = lerp(c0, c1, t)
    streak = aniso(h, w, 0.5, 40, seed + 2)
    a *= (0.8 + 0.3 * streak)[..., None]
    save(a, name)

# ---------- 紅漆鐵門：生鏽、刮痕
def rust():
    n = 512
    paint = lerp((132, 38, 26), (96, 26, 18), noise(n, 2.2, 31))
    rustc = lerp((92, 50, 24), (150, 84, 40), noise(n, 1.2, 32))
    p = noise(n, 2.5, 33)
    m = np.clip((p - 0.6) * 5, 0, 1)
    a = paint * (1 - m[..., None]) + rustc * m[..., None]
    streak = aniso(n, n, 0.08, 1.0, 34)   # 往下流的鏽水
    a *= (0.78 + 0.32 * streak)[..., None]
    a += (noise(n, 0.5, 35)[..., None] - 0.5) * 16
    save(a, "iron_red.jpg")

# ---------- 天花板：泛黃的水泥，一圈一圈的漏水痕
def ceiling():
    plaster("ceiling.jpg", (120, 112, 98), (96, 88, 76), 41, stain=(70, 52, 30))

# ---------- 皮沙發：龜裂、磨損
def leather():
    n = 256
    a = lerp((116, 74, 40), (82, 48, 24), noise(n, 2.0, 51))
    cr = noise(n, 1.0, 52)
    crack = np.clip(1 - np.abs(cr - 0.5) * 30, 0, 1)
    a -= crack[..., None] * 30
    a *= (0.86 + 0.2 * noise(n, 2.4, 53))[..., None]
    save(a, "leather.jpg")

# ---------- 花布（舊沙發墊、窗簾）：暗紅底小碎花
def floral():
    n = 256
    from PIL import ImageDraw
    im = Image.new("RGB", (n, n), (96, 40, 32)); d = ImageDraw.Draw(im)
    r = np.random.default_rng(61)
    for k in range(8):
        for j in range(8):
            cx = (k + 0.5 + (j % 2) * 0.5) * n / 8 % n; cy = (j + 0.5) * n / 8
            for ox in (-n, 0, n):
                for oy in (-n, 0, n):
                    x, y = cx + ox, cy + oy
                    for t in range(5):
                        a = t / 5 * 2 * np.pi + j
                        d.ellipse([x + 5 * np.cos(a) - 4, y + 5 * np.sin(a) - 4, x + 5 * np.cos(a) + 4, y + 5 * np.sin(a) + 4], fill=(150, 92, 66))
                    d.ellipse([x - 2.5, y - 2.5, x + 2.5, y + 2.5], fill=(176, 140, 86))
                    d.ellipse([x + 9, y - 13, x + 15, y - 9], fill=(70, 96, 64))
    a = np.array(im).astype(float) * (0.8 + 0.25 * noise(n, 2, 62))[..., None]
    save(a, "floral.jpg")

terrazzo()
plaster("plaster_cream.jpg", (196, 180, 148), (160, 144, 114), 11)
teal_paint()
wood("wood_dark.jpg", (78, 44, 24), (44, 24, 12), 71)
wood("wood_red.jpg", (112, 34, 20), (64, 16, 8), 72)
rust()
ceiling()
leather()
floral()
