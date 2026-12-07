"""Cut a magenta-background prop sheet into transparent PNGs.
usage: extract_props.py sheet.png outdir name1 name2 ...  (names in reading order, row-major)"""
import sys,numpy as np
from PIL import Image
from scipy import ndimage as ndi
sheet,out,*names=sys.argv[1:]
im=np.asarray(Image.open(sheet).convert('RGB')).astype(float)
R,G,B=im[...,0],im[...,1],im[...,2]
m=np.minimum(R,B)-G
alpha=np.clip((115-m)/40,0,1)
# despill magenta from edge pixels
lim=G+12
sp=m>8
R2=np.where(sp,np.minimum(R,lim),R);B2=np.where(sp,np.minimum(B,lim),B)
rgba=np.dstack([R2,G,B2,alpha*255]).astype('uint8')
mask=ndi.binary_dilation(alpha>0.3,iterations=int(__import__("os").environ.get("DIL","12")))
lab,n=ndi.label(mask)
objs=[]
for i in range(1,n+1):
    ys,xs=np.where((lab==i)&(alpha>0.3))
    if len(ys)<4000: continue
    objs.append((ys.mean(),xs.mean(),i,ys.min(),ys.max(),xs.min(),xs.max()))
# row-major: group by y bands
objs.sort(key=lambda o:o[0])
rows=[];
for o in objs:
    if rows and abs(o[0]-np.mean([r[0] for r in rows[-1]]))<im.shape[0]*0.12: rows[-1].append(o)
    else: rows.append([o])
ordered=[o for r in rows for o in sorted(r,key=lambda o:o[1])]
print(len(ordered),'objects found,',len(names),'names')
for o,nm in zip(ordered,names):
    _,_,i,y0,y1,x0,x1=o
    a=rgba[y0:y1+1,x0:x1+1].copy()
    a[...,3]=np.where(lab[y0:y1+1,x0:x1+1]==i,a[...,3],0)
    p=Image.fromarray(a);p.save(f'{out}/{nm}.png');print(nm,p.size)
