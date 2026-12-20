"""Renders the NOOR Wave Phase 1 globe preview: a seamless, lit, orthographic turn of the Earth.

Source: NASA Blue Marble Next Generation, December 2004, world.topo.bathy.200412.3x5400x2700.jpg
Usage:  python3 render-wave-earth.py <source.jpg> <output dir>   (needs numpy, Pillow and ffmpeg)

The sun is fixed relative to the viewer. This is an illustration, not today's day and night.
Frame 0 is centred on the longitude in src/wave/globe/contract.ts (PREVIEW_START_LONGITUDE).
"""
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

SIZE, FRAMES, FPS = 720, 1440, 30
START_LON, TILT = 39.8, 18.0
TEX_W = FRAMES * 2  # two texels a frame, so every step is exact and the loop closes
LIGHT = np.array([-0.74, 0.42, 0.52])


def texture(path):
    im = Image.open(path).convert('RGB').resize((TEX_W, TEX_W // 2), Image.LANCZOS)
    a = np.asarray(im, np.float32) / 255
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    lum = (a @ np.array([0.3, 0.55, 0.15], np.float32))[..., None]
    # Blue and dark is sea; blue and bright is shaded snow.
    ocean = np.clip((b - np.maximum(r, g * 0.92)) * 9, 0, 1)[..., None] * np.clip((0.46 - lum) * 8, 0, 1)
    # Land keeps its own colour, a little warmer and quieter. Oceans settle into midnight blue.
    land = (lum + (a - lum) * 0.82) * np.array([1.12, 1.0, 0.80], np.float32)
    land = np.clip(land * 1.02, 0, 1) ** 1.14
    sea = np.array([0.020, 0.062, 0.120], np.float32) + lum * np.array([0.16, 0.42, 0.62], np.float32)
    out = np.clip(land * (1 - ocean) + sea * ocean, 0, 1)
    soft = Image.fromarray((out * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.4))
    return out.astype(np.float32), np.asarray(soft, np.float32) / 255, ocean.astype(np.float32)


def main(source, outdir):
    out = Path(outdir)
    out.mkdir(parents=True, exist_ok=True)
    sharp, soft, ocean = texture(source)
    h = TEX_W // 2
    axis = (np.arange(SIZE) + 0.5) / SIZE * 2 - 1
    x, y = np.meshgrid(axis, -axis)
    r2 = x * x + y * y
    inside = r2 < 1
    z = np.sqrt(np.clip(1 - r2, 0, 1))
    t = np.radians(TILT)
    ny, nz = y * np.cos(t) + z * np.sin(t), z * np.cos(t) - y * np.sin(t)
    lat = np.degrees(np.arcsin(np.clip(ny, -1, 1)))
    lon = np.degrees(np.arctan2(x, nz))
    v = np.clip((90 - lat) / 180 * h - 0.5, 0, h - 1.001)
    u = (lon + START_LON + 180) / 360 * TEX_W - 0.5
    v0, u0 = np.floor(v).astype(int), np.floor(u).astype(int)
    fv, fu = (v - v0)[..., None].astype(np.float32), (u - u0)[..., None].astype(np.float32)
    light = LIGHT / np.linalg.norm(LIGHT)
    sun = x * light[0] + y * light[1] + z * light[2]
    day = np.clip((sun + 0.16) / 0.95, 0, 1) ** 0.85
    half = light + np.array([0, 0, 1.0])
    half /= np.linalg.norm(half)
    glint = np.clip(x * half[0] + y * half[1] + z * half[2], 0, 1) ** 26
    rim = (1 - z) ** 2.6
    grazing = np.clip((0.42 - z) / 0.42, 0, 1)[..., None].astype(np.float32)
    day3, glint3, rim3 = (k[..., None].astype(np.float32) for k in (day, glint, rim))
    lit = np.clip(sun + 0.35, 0, 1.2)[..., None].astype(np.float32)
    space = np.array([5, 8, 16], np.float32) / 255
    # One pixel of antialiasing at the limb.
    edge = np.clip((1 - np.sqrt(r2)) * SIZE / 2, 0, 1)[..., None].astype(np.float32)

    def sample(tex, shift):
        a, b = (u0 - shift) % TEX_W, (u0 + 1 - shift) % TEX_W
        top = tex[v0, a] * (1 - fu) + tex[v0, b] * fu
        low = tex[v0 + 1, a] * (1 - fu) + tex[v0 + 1, b] * fu
        return top * (1 - fv) + low * fv

    def frame(i):
        s = i * 2
        c = sample(sharp, s) * (1 - grazing) + sample(soft, s) * grazing
        sea = sample(ocean, s)
        night = c * np.array([0.045, 0.06, 0.10], np.float32) + np.array([0.008, 0.013, 0.028], np.float32)
        c = c * day3 * 1.12 + night * (1 - day3)
        c = c + glint3 * sea * np.array([0.34, 0.31, 0.24], np.float32)
        c = c + rim3 * lit * np.array([0.30, 0.50, 0.72], np.float32)
        c = np.where(inside[..., None], np.clip(c, 0, 1), space)
        c = c * edge + space * (1 - edge)
        return (c * 255 + 0.5).astype(np.uint8)

    still = Image.fromarray(frame(0))
    still.save(out / 'earth.webp', quality=86, method=6)
    if '--still' in sys.argv:
        return
    ff = subprocess.Popen(
        ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{SIZE}x{SIZE}', '-r', str(FPS), '-i', '-',
         '-an', '-c:v', 'libx264', '-preset', 'slower', '-crf', '29', '-g', '30', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
         '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-vf', 'scale=out_color_matrix=bt709',
         str(out / 'earth-turn.mp4')],
        stdin=subprocess.PIPE)
    with ThreadPoolExecutor(4) as pool:
        for start in range(0, FRAMES, 16):
            for f in pool.map(frame, range(start, min(FRAMES, start + 16))):
                ff.stdin.write(f.tobytes())
    ff.stdin.close()
    if ff.wait():
        raise SystemExit('ffmpeg failed')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
