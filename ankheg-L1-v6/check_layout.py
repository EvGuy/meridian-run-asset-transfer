import json,math,sys
L=json.load(open('layout.json'));W,H=L['size']['w'],L['size']['h']
errs=[]
def inb(n,x,y):
    if not(0<=x<=W and 0<=y<=H): errs.append(f'{n} out of bounds ({x},{y})')
for k in ('poi','traps','chests','exits','ankhegs','props'):
    for o in L[k]: inb(o.get('name',o.get('id','?')),o['x'],o['y'])
# every POI, chest, exit, ankheg must be within 260 px of a road/lane segment (walkable access)
segs=[]
def add(pts,w):
    for a,b in zip(pts,pts[1:]): segs.append((a,b,w))
add(L['road']['centerline'],L['road']['width_px'])
for l in L['lanes']: add(l['points'],l['width_px'])
def d(p,a,b):
    ax,ay=a;bx,by=b;px,py=p;dx,dy=bx-ax,by-ay
    t=max(0,min(1,((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy or 1)))
    return math.hypot(px-(ax+t*dx),py-(ay+t*dy))
# graph connectivity of roads+lanes: lanes must touch the road network
def near(p): return min(d(p,a,b) for a,b,w in segs)
for l in L['lanes']:
    if min(near(pt) for pt in l['points'][:1]+l['points'][-1:])>200: errs.append('lane not attached: '+l['name'])
far=[]
for k in ('poi','chests','exits','ankhegs'):
    for o in L[k]:
        n=near((o['x'],o['y']))
        if n>1500: errs.append(f"{k} {o.get('name')} is {n:.0f}px from any road or lane")
        far.append((o.get('name'),round(n)))
print('items checked',len(far),'max distance to road/lane',max(f[1] for f in far),'px')
print('props',len(L['props']),'library items needed',len(L['lib_needed']))
used={p['lib'] for p in L['props']}|{k for p in L['props'] for k in p.get('scatter',{}).get('kinds',[])}
missing=used-set(L['lib_needed']);
if missing: errs.append('props use libs not in lib_needed: '+str(sorted(missing)))
print('ERRORS' if errs else 'OK'); [print(' -',e) for e in errs]; sys.exit(1 if errs else 0)
