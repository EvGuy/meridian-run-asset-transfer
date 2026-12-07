"""Compose props over the stitched ground from layout.json (+ seeded scatter on open grass).
Writes composed_L1.png (6144^2), composed_preview.jpg, placements.json (every prop: lib, x, y, w) for Foundry tiles."""
import json,random,math,os,numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
HERE=os.path.dirname(os.path.abspath(__file__))
G=os.environ.get('GROUND',HERE+'/ground_4x4_stitched_v2.jpg')
L=json.load(open(HERE+'/layout.json'));W=L['size']['w']
ground=Image.open(G).convert('RGB').resize((W,W),Image.LANCZOS)
lib=lambda n:Image.open(f'{HERE}/props/{n}.png').convert('RGBA')
ALIAS={'carriage-wrecked-b':'wagon-wrecked-b','sinkhole-xl':'sinkhole-xl','tree-oak':'tree-oak-m','reeds':'reeds','house-thatch':'house-thatch'}
# default target widths (px at 64 px/square, ~42 px per metre)
DEF={'tree-oak-l':700,'tree-oak-m':520,'tree-birch':330,'tree-dead':420,'clump-copse':760,'clump-autumn':820,
 'boulder-s':110,'boulder-m':180,'boulder-l':420,'boulder-cluster':420,'outcrop-ridge':700,'outcrop-small':440,
 'hedge-clump':260,'reeds':210,'haystack':230,'barrels':140,'crates':170,'woodpile':190}
CENTER={'sinkhole-s','sinkhole-m','sinkhole-xl','sinkhole-bones','crater-wreck','ditch-puddle'}
placed=[]
def put(name,x,y,w,center=None):
    name=ALIAS.get(name,name);p=lib(name);s=w/p.width;p=p.resize((max(1,int(p.width*s)),max(1,int(p.height*s))),Image.LANCZOS)
    c=(name in CENTER) if center is None else center
    ox=int(x-p.width/2);oy=int(y-p.height/2) if c else int(y-p.height*0.9)
    ground.alpha_composite(p,(ox,oy)) if ground.mode=='RGBA' else ground.paste(p,(ox,oy),p)
    placed.append({'lib':name,'x':int(x),'y':int(y),'w':int(w),'center':c})
# anchor the ground to RGBA for compositing
ground=ground.convert('RGBA')
# 1. layout props (large first so smaller ones sit over them), back to front by y
lay=sorted(L['props'],key=lambda p:p['y'])
for p in lay:
    w=p['w'] if p['w']>10 else DEF.get(ALIAS.get(p['lib'],p['lib']),400)
    put(p['lib'],p['x'],p['y'],w)
# 2. scatter on open grass
a=np.asarray(ground.convert('RGB').resize((W//32,W//32),Image.BOX)).astype(float)
grass=(a[...,1]>a[...,0]*1.0)&(a[...,1]>a[...,2]*1.25)&(a[...,1]>70)
from scipy import ndimage as ndi
open_=ndi.uniform_filter(grass.astype(float),size=3)>0.55
# keep clear of road, lanes, POIs
yy,xx=np.mgrid[0:W//32,0:W//32]*32+16
clear=np.ones_like(open_)
def mark(x,y,r):
    global clear
    clear&=((xx-x)**2+(yy-y)**2)>r*r
for i in range(len(L['road']['centerline'])-1):
    (x0,y0),(x1,y1)=L['road']['centerline'][i:i+2]
    for t in np.linspace(0,1,40): mark(x0+(x1-x0)*t,y0+(y1-y0)*t,330)
for l in L['lanes']:
    pts=l['points']
    for i in range(len(pts)-1):
        (x0,y0),(x1,y1)=pts[i:i+2]
        for t in np.linspace(0,1,30): mark(x0+(x1-x0)*t,y0+(y1-y0)*t,170)
for it in L['poi']+L['chests']+L['exits']+L['traps']+L['ankhegs']: mark(it['x'],it["y"],300)
print('open',open_.sum(),'clear&open',(open_&clear).sum(),'grass',grass.sum())
cand=np.argwhere(open_&clear);random.seed(7);random.shuffle(cand)
kinds=[('clump-copse',760,10),('clump-autumn',820,9),('tree-oak-l',700,10),('tree-oak-m',520,18),('tree-birch',330,16),('boulder-cluster',420,8),('outcrop-ridge',700,4),('outcrop-small',440,6),('boulder-l',420,5),('boulder-m',180,14),('boulder-s',110,14),('tree-dead',420,3),('hedge-clump',260,10)]
placed_sc=[]
def free(x,y,r): return all((x-a)**2+(y-b)**2>((r+ra)*0.8)**2 for a,b,ra in placed_sc)
base=open_&clear
for name,w,n in kinds:
    it=max(1,int(w*0.14/32))
    m=ndi.binary_erosion(base,iterations=it)
    c=np.argwhere(m)
    if len(c)==0: print('no room for',name);continue
    for _ in range(n):
        idx=list(range(len(c)));random.shuffle(idx)
        for k in idx:
            gy,gx=c[k]
            x=gx*32+16+random.randint(-10,10);y=gy*32+16+random.randint(-10,10)+int(w*0.25)
            if free(x,y,w*0.30): placed_sc.append((x,y,w*0.30));put(name,x,y,w);break
placed.sort(key=lambda p:p['y'])
json.dump(placed,open(HERE+'/placements.json','w'),indent=1)
out=ground.convert('RGB');out.save(HERE+'/composed_L1.png');out.resize((1600,1600),Image.LANCZOS).save(HERE+'/composed_preview.jpg',quality=88)
print(len(placed),'props placed')
