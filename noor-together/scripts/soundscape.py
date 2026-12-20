"""Original seamless filtered noise loops, no music or recorded samples."""
from math import sin,tau
from random import Random
from array import array
import wave
rng=Random(310)
rate=22050
for kind in ('rain','wind'):
    slow=fast=0
    samples=array('h')
    for i in range(rate*8):
        v=rng.uniform(-1,1)
        slow+=0.015*(v-slow)
        fast+=0.5*(v-fast)
        phase=tau*i/(rate*8)
        value=(fast-slow)*9800 if kind=='rain' else slow*24000
        samples.append(int(value*(.8+.12*sin(phase)+.08*sin(3*phase))))
    with wave.open('apps/mobile/assets/'+kind+'.wav','wb') as out:
        out.setparams((1,2,rate,0,'NONE','not compressed'))
        out.writeframes(samples.tobytes())
