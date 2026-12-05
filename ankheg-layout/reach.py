import numpy as np, json
from scipy import ndimage as ndi
d='/tmp/claude-0/ank/'
g=np.load(d+'L2grid.npy')  # 32 rows x 48 cols
lab,n=ndi.label(g)
sizes={i:int((lab==i).sum()) for i in range(1,n+1)}
big=[i for i,s in sizes.items() if s>=20]
print('big components',[(i,sizes[i],[int(v) for v in np.argwhere(lab==i).mean(0)[::-1]*64]) for i in big])
# which quadrant each big component covers
for i in big:
    ys,xs=np.where(lab==i)
    q=set(('N' if y<16 else 'S')+('W' if x<24 else 'E') for y,x in zip(ys,xs))
    print(i,sizes[i],sorted(q))
# seam gap detection: along seam columns/rows list floor runs each side
def runs(v):
    r=[];s=None
    for i,b in enumerate(v):
        if b and s is None:s=i
        if not b and s is not None:r.append((s,i-1));s=None
    if s is not None:r.append((s,len(v)-1))
    return r
print('NW|NE seam (col 23|24) rows:',runs(g[:16,23]),runs(g[:16,24]))
print('SW|SE seam rows:',runs(g[16:,23]),runs(g[16:,24]))
print('NW/SW seam (row 15|16) cols:',runs(g[15,:24]),runs(g[16,:24]))
print('NE/SE seam cols:',runs(g[15,24:]),runs(g[16,24:]))
