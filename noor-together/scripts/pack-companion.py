"""Pack offline Blender outputs, preserving identical camera framing."""
from pathlib import Path
from PIL import Image
import sys,json,math
root=Path(sys.argv[1])
frames=json.loads((root/'frames.json').read_text())
cols=math.ceil(math.sqrt(len(frames)))
sheet=Image.new('RGBA',(256*cols,256*math.ceil(len(frames)/cols)))
for i,f in enumerate(frames):
    im=Image.open(root/f['file'])
    assert im.size==(256,256) and im.mode=='RGBA'
    x,y=i%cols*256,i//cols*256
    f['rect']=[x,y,256,256]
    sheet.paste(im,(x,y))
sheet.save(root/'atlas.png',optimize=True)
(root/'atlas.json').write_text(json.dumps(frames,indent=2))
