# aproveita relevos.bin já escrito: os tamanhos saíram na ordem de FIG
import zlib,numpy as np,io,json,sys
from PIL import Image
D="""cururu 302 246 0 -8
urubu 286 282 8 -24
guaiamum 290 284 0 19
lacrau 286 272 0 11
chibarro 286 374 0 -30
cascavel 277 286 -4 11
morcego 280 276 0 7
zebu 289 365 0 -28
coruja 300 234 0 0
besouro 294 242 0 0
aranha 302 259 0 0
louva 253 266 0 -16
tatu 251 205 12 -6
arua 302 313 0 -76
boi 276 232 0 0
pirilampo 266 252 0 10
cigarra 296 251 0 7
baiacu 302 269 0 8
buzio 210 278 20 3
cabras 302 284 0 11"""
b=open('relevos.bin','rb').read(); meta=[]; tot={}
for l in D.split('\n'):
    n,w,h,cx,cy=l.split(); w,h=int(w),int(h); d=zlib.decompressobj(); r=d.decompress(b); b=d.unused_data
    p=np.cumsum(np.frombuffer(r,np.uint8).reshape(8,h,w).astype(np.int64),axis=2).astype(np.uint8)
    np.save(f'rel/{n}.npy',p)
    # quatro inteiras (nx,ny,altura,quinas) e quatro pela metade (figura vai inteira por ser a silhueta)
    order=[0,1,2,3,4,7,5,6]; W=w+w%2; sheet=np.zeros((h*4,W*2),np.uint8)
    for i,k in enumerate(order): y,x=i//2*h,i%2*W; sheet[y:y+h,x:x+w]=p[k]
    for q in (60,75,85):
        f=io.BytesIO(); Image.fromarray(sheet).convert('RGB').save(f,'WEBP',quality=q,method=6); tot[q]=tot.get(q,0)+f.tell()
        if q==75: open(f'rel/{n}.webp','wb').write(f.getvalue())
    meta.append(dict(n=n,w=w,h=h,cx=int(cx)/110,cy=int(cy)/110))
json.dump(meta,open('rel/meta.json','w')); print({k:f'{v//1024} KB' for k,v in tot.items()},len(b))
