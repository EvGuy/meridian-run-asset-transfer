from PIL import Image
import numpy as np
D='/mnt/user-data/uploads/Downloads/'
f={}
for r in range(1,5):
  for c,L in enumerate('ABCD'):
    n=f'{L}{r}'
    f[(c,r-1)]=D+('ankheg-L1-v6-pilot-B2-try2.png' if n=='B2' else 'ankheg-L1-v6-pilot-C2-try1.png' if n=='C2' else ('ankheg-L1-v6-pilot-C1-try2.png' if n=='C1' else 'ankheg-L1-v6-pilot-B4-try2.png' if n=='B4' else f'ankheg-L1-v6-pilot-{n}-try1.png'))
S=1254;step=S/1.125;mg=(S-step)/2;ov=int(round(2*mg))
T=int(round(4*step))
acc=np.zeros((T,T,3));wt=np.zeros((T,T,1))
ramp=np.linspace(0,1,ov)
diffs=[]
for (c,r),p in f.items():
  im=np.asarray(Image.open(p).convert('RGB').resize((S,S)),float)
  wx=np.ones(S);wy=np.ones(S)
  if c>0: wx[:ov]=ramp
  if c<3: wx[-ov:]=ramp[::-1]
  if r>0: wy[:ov]=ramp
  if r<3: wy[-ov:]=ramp[::-1]
  w=(wy[:,None]*wx[None,:])[:,:,None]+1e-6
  x0=int(round(c*step-mg));y0=int(round(r*step-mg))
  xs=max(0,x0);ys=max(0,y0);xe=min(T,x0+S);ye=min(T,y0+S)
  acc[ys:ye,xs:xe]+=im[ys-y0:ye-y0,xs-x0:xe-x0]*w[ys-y0:ye-y0,xs-x0:xe-x0]
  wt[ys:ye,xs:xe]+=w[ys-y0:ye-y0,xs-x0:xe-x0]
out=(acc/wt).clip(0,255).astype('uint8')
Image.fromarray(out).save('ground_4x4_stitched.png')
Image.fromarray(out).resize((1600,1600),Image.LANCZOS).save('ground_4x4_preview.png')
print(T,ov)
# seam diffs between neighbours
ims={k:np.asarray(Image.open(p).convert('RGB').resize((S,S)),float) for k,p in f.items()}
for (c,r) in f:
  if c<3: print('H',c,r,round(abs(ims[(c,r)][:,-ov:]-ims[(c+1,r)][:,:ov]).mean(),1))
  if r<3: print('V',c,r,round(abs(ims[(c,r)][-ov:,:]-ims[(c,r+1)][:ov,:]).mean(),1))
