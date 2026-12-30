# relevo dos 20 bichos -> relevos.bin (deflate): por bicho nx, ny, altura, classes; 100 pontos por raio
import sys,zlib,json,struct,numpy as np
sys.path.insert(0,'../caixas/tools')
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
import estilos as E, bichos as B
K=110/E.R
def um(n):
    E.esculpe(n); w,h=round(E.W*K),round(E.H*K); rs=lambda a:np.asarray(Image.fromarray(np.asarray(a,np.float32)).resize((w,h),Image.Resampling.BOX))
    M=rs(E.M); ys,xs=np.nonzero(M>.5); x0,x1,y0,y1=max(xs.min()-2,0),min(xs.max()+3,w),max(ys.min()-2,0),min(ys.max()+3,h)
    q=lambda a,lo,hi:np.clip((a-lo)/(hi-lo)*255+.5,0,255).astype(np.uint8)
    # L já tem a sombra dos vãos; a normal vai à parte, para a luz não girar com o adesivo
    ao=E.ao.clip(.1,1)
    P=[q(rs(E.n[...,0])*1,-1,1),q(rs(E.n[...,1]),-1,1),q(rs(np.minimum(E.h,1.2)),0,1.2),q(M,0,1),q(rs(E.edge),0,1),q(rs(np.maximum(E.red,0)),0,1),q(rs(E.horn),0,1),q(rs(ao),0,1)]
    P=[p[y0:y1,x0:x1] for p in P]; P=[(p>>2)<<2 if i in(3,4,5,6,7) else p for i,p in enumerate(P)]
    for i in(0,1,2,4,5,6,7): P[i]=np.where(P[3]>0,P[i],(128 if i<2 else 0)).astype(np.uint8)
    raw=b''.join(np.diff(p.astype(np.int16),axis=1,prepend=0).astype(np.uint8).tobytes() for p in P)
    return n,x1-x0,y1-y0,(x0+x1)/2-w/2,h*E.CY-(y0+y1)/2,zlib.compress(raw,9),[round(len(zlib.compress(np.diff(p.astype(np.int16),axis=1,prepend=0).astype(np.uint8).tobytes(),9))/1024,1) for p in P],[(a,b) for a,b in B.EYES.get(n,[])]
if __name__=='__main__':
    out=[];blob=b''
    with ProcessPoolExecutor(4) as p:
        for n,w,h,cx,cy,z,k,ey in p.map(um,B.FIG):
            print(n,w,h,round(cx),round(cy),len(z)//1024,'KB',k); out.append(dict(n=n,w=w,h=h,at=len(blob),size=len(z),cx=round(cx/110,3),cy=round(cy/110,3))); blob+=z
    open('relevos.bin','wb').write(blob); json.dump(out,open('relevos.json','w')); print(len(blob)//1024,'KB')
