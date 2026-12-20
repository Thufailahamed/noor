"""Measure original sheets without resampling the illustrations. Run from noor-together."""
import json,re,hashlib
from pathlib import Path
from PIL import Image
atlas={}
for key,file in dict(expressions='snow-care',snow='bloom',maple='maple',mist='mist',honey='honey',garden='garden').items():
    im=Image.open(f'apps/mobile/assets/{file}-v1.png')
    assert im.mode=='RGBA' and im.size==(1254,1254)
    frames=[None]*(16 if key in ('garden','expressions') else 12)
    hashes=set()
    for col in range(4):
        left=round(col*313.5)
        mask=im.getchannel('A').crop((left,0,left+313,1254)).point(lambda x:255 if x>26 else 0)
        spans=[m.span() for m in re.finditer('1+',''.join(map(str,mask.getprojection()[1]))) if m.end()-m.start()>30]
        assert len(spans)==4,(key,col,spans)
        for row,(top,bottom) in enumerate(spans[:len(frames)//4]):
            x,_,r,_=mask.crop((0,top,313,bottom)).getbbox()
            assert 0<x<r<313 and 80<bottom-top<310
            digest=hashlib.sha256(im.crop((left+x,top,left+r,bottom)).tobytes()).digest()
            assert digest not in hashes
            hashes.add(digest)
            frames[row*4+col]=[left+x-3,top-3,r-x+6,bottom-top+6]
    atlas[key]=frames
Path('apps/mobile/src/scene/crops.json').write_text(json.dumps(atlas,indent=None)+'\n')
