"""Prepare offline mip sources. See assets/wave/CREDITS.md for input names."""
from pathlib import Path
from PIL import Image
import hashlib, sys, json
import numpy as np
import xml.etree.ElementTree as ET

root=Path(sys.argv[1])
out=Path("assets/wave")
Image.MAX_IMAGE_PIXELS=100000000
palette=np.zeros(256**3,np.uint8)
for item in ET.parse(root/'wave-colors.xml').iter('ColorMapEntry'):
    if 'value' in item.attrib:
        depth=float(item.get('value')[1:].split(',')[0])
        palette[int.from_bytes(bytes(map(int,item.get('rgb').split(','))),'big')]=round(255*depth/(depth+9))
def cloud(name):
    rgb=np.array(Image.open(root/f'opt-{name}.png').convert('RGB'),np.uint32)
    return palette[rgb @ np.array([65536,256,1],np.uint32)]
coverage=Image.fromarray(np.maximum(cloud('Aqua'),cloud('Terra')//2))
day=Image.open(root/'noor-day.jpg')
night=Image.open(root/'noor-night.jpg')
manifest={}
for w in [1024,2048,4096]:
    dims=(w,w//2)
    r,g,b=np.asarray(night.resize(dims,Image.Resampling.LANCZOS),np.float32).transpose(2,0,1)
    lights=Image.fromarray(np.clip((r*.8+g*.2-b*.45-7)*1.55,0,255).astype('uint8'))
    for key,im in [('day',day),('city',lights),('cloud',coverage)]:
        file=out/f'{key}-{w}.jpg'
        im.resize(dims,Image.Resampling.LANCZOS).save(file,quality=93,optimize=True)
        manifest[file.stem]=hashlib.md5(file.read_bytes()).hexdigest()
(out/'maps.json').write_text(json.dumps(manifest,indent=2)+'\n')
