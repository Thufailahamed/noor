#!/usr/bin/env python3
"""Builds lightweight widget artwork from NOOR Together's own original sprite sheets and scenes.

Output: apps/mobile/widgets/assets/ (source of truth, copied into the iOS asset catalog and
Android drawable-nodpi by the Expo config plugin). Run: python3 scripts/build-widget-art.py
No generative step: crops and resizes existing in-house art only (see WIDGET_ASSET_GUIDE.md).
"""
import hashlib, json, os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MOBILE = os.path.join(ROOT, 'apps', 'mobile')
OUT = os.path.join(MOBILE, 'widgets', 'assets')
os.makedirs(OUT, exist_ok=True)
crops = json.load(open(os.path.join(MOBILE, 'src', 'scene', 'crops.json')))
sheets = {'snow': 'bloom-v1.png', 'maple': 'maple-v1.png', 'mist': 'mist-v1.png', 'honey': 'honey-v1.png'}
# Frame meaning in every companion sheet (see src/scene/Residents.tsx).
poses = {'curious': 0, 'playing': 2, 'garden': 3, 'sitting': 8, 'resting': 9, 'sleeping': 10, 'eating': 11}
manifest = {'version': 1, 'source': 'NOOR Together original in-house art (apps/mobile/assets)', 'assets': []}

def save(img, name, fmt='PNG', **kw):
    path = os.path.join(OUT, name)
    img.save(path, fmt, optimize=True, **kw)
    data = open(path, 'rb').read()
    manifest['assets'].append({'name': name, 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()[:16], 'size': list(img.size)})

for species, sheet in sheets.items():
    src = Image.open(os.path.join(MOBILE, 'assets', sheet)).convert('RGBA')
    for pose, frame in poses.items():
        x, y, w, h = crops[species][frame]
        img = src.crop((x, y, x + w, y + h))
        img.thumbnail((240, 240), Image.LANCZOS)
        # 256-colour palette with alpha keeps each pose small for widget memory and download budgets.
        save(img.quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE), f'pet-{species}-{pose}.png')

for name, file in {'env-nook': 'nook.png', 'env-terrace': 'terrace.png'}.items():
    img = Image.open(os.path.join(MOBILE, 'assets', file)).convert('RGB')
    img.thumbnail((720, 720), Image.LANCZOS)
    save(img, f'{name}.jpg', 'JPEG', quality=78, progressive=True)

json.dump(manifest, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1)
print(len(manifest['assets']), 'assets,', sum(a['bytes'] for a in manifest['assets']) // 1024, 'KiB')
