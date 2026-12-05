import numpy as np
from PIL import Image
from scipy import ndimage as ndi
d='/tmp/claude-0/ank/'
def floor(path,thr=27):
    im=Image.open(path).convert('RGB'); g=np.asarray(im.convert('L'),float)
    b=ndi.gaussian_filter(g,7)
    m=b>thr
    m=ndi.binary_opening(m,iterations=4); m=ndi.binary_closing(m,iterations=6)
    m=ndi.binary_fill_holes(m)
    lab,n=ndi.label(m); sz=ndi.sum(m,lab,range(1,n+1))
    keep=np.isin(lab,[i+1 for i,s in enumerate(sz) if s>6000])
    return keep,im
big=np.zeros((2048,3072),bool); ov=Image.new('RGB',(3072,2048))
for k,(x,y) in {'NW':(0,0),'NE':(1536,0),'SW':(0,1024),'SE':(1536,1024)}.items():
    m,im=floor(d+f'L2-{k}.png'); big[y:y+1024,x:x+1536]=m
    a=np.asarray(im).copy(); a[m]=(0.6*a[m]+0.4*np.array([0,255,0])).astype(np.uint8)
    ov.paste(Image.fromarray(a),(x,y))
np.save(d+'L2floor.npy',big)
ov.resize((1536,1024)).save(d+'out/L2overlay.png')
# grid 64px: cell walkable if >=50% floor
g=big.reshape(32,64,48,64).mean((1,3))>0.5
lab,n=ndi.label(g); print('L2 components',n,[int((lab==i).sum()) for i in range(1,n+1)])
np.save(d+'L2grid.npy',g)
