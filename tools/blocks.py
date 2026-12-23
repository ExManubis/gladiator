"""Finds the joints between the painted blocks in assets/travertine.jpg, 8 courses of 0.6 m in 4.8 m.
Prints the joint-free part of each block as [u, v, width, height] in metres for BLOCKS in src/moulding.js.
Run it again when the travertine texture changes: python3 tools/blocks.py"""
import numpy as np, os
from PIL import Image
a=np.asarray(Image.open(os.path.join(os.path.dirname(__file__),'..','assets','travertine.jpg')).convert('L')).astype(float)[::-1] # v runs up
S=a.shape[0]; row=S//8; out=[]
for r in range(8):
    m=a[r*row+row//6:(r+1)*row-row//6]; c=m.mean(0); near=np.median(np.stack([np.roll(c,s) for s in (-14,-10,-7,7,10,14)]),0); dark=near-c
    j=[]
    for x in np.argsort(-dark):
        if len(j)==4: break
        if dark[x]>8 and all(min(abs(x-y),S-abs(x-y))>S*.08 for y in j): j.append(int(x))
    j.sort()
    for p,q in zip(j,j[1:]+[j[0]+S]):
        out.append([round((p/S)*4.8+.03,2),round(r*.6+.03,2),round((q-p)/S*4.8-.06,2),.54])
print('['+', '.join(str(o).replace(' ','') for o in out)+']'); print(len(out))
