# o que fica por cima da pintura: pedal, amplificador, botões sem figura, e a tábua
import sys,math,numpy as np
sys.path[:0]=['../caixas/tools','..']
from concurrent.futures import ProcessPoolExecutor
from PIL import Image,ImageDraw,ImageFilter
def pedal():
    import pedais_art as A, estilos as E
    A.WIDE,A.TALL=504,864
    a,b=[np.asarray(A.caixa(np.full((E.H,E.W,3),v,np.float32),2)).astype(float) for v in(0,255)]
    T=((b-a)[...,:3].mean(2)/255).clip(0,1)*(a[...,3]/255); al=a[...,3]/255; box=np.zeros_like(al); x0=round(504/2-E.W/E.H*.95*864/2); box[round(.025*864):round(.975*864),x0:504-x0]=1
    k=np.where(box>0,al*(1-T),al); c=np.where(box[...,None]>0,a[...,:3]/np.maximum(1-T,.02)[...,None],a[...,:3])
    Image.fromarray(np.dstack([c.clip(0,255),k*255]).astype(np.uint8),'RGBA').save('site/pedal.webp',quality=86,method=6)
def amp():
    from vida_art import BONE,IRON,N,carve,line,shape
    S=N/100; gold=(196,150,66); o=Image.new('RGBA',(N,N))
    def panel(d,q,s): d.rounded_rectangle(q(7,13,93,27),2.2*s,fill=(58,46,40))
    def rim(d,q,s): d.rounded_rectangle(q(7,30.5,93,93),2*s,outline=gold,width=round(1.3*s))
    def handle(d,q,s): d.rounded_rectangle(q(33,1.4,67,6.2),2.4*s,fill=(48,30,22)); d.rounded_rectangle(q(30.5,2.6,35,9),1*s,fill=gold); d.rounded_rectangle(q(65,2.6,69.5,9),1*s,fill=gold)
    def corners(d,q,s):
        for x in(0,1):
            for y in(0,1):
                p=[(2.6,7.6),(12,7.6),(10,10.4),(5.4,15),(2.6,17)]; d.polygon([(( 100-a if x else a)*s,((105-b) if y else b)*s) for a,b in p],fill=gold)
    def corners2(d,q,s): pass
    xs=[33,45,57,69,81]
    def turn(d,q,s):
        for x in xs: d.ellipse(q(x-4.3,15.6,x+4.3,24.2),fill=(30,26,26))
    def mark(d,q,s):
        for i,x in enumerate(xs): a=math.radians((-120,-60,25,-95,-20)[i]); line(d,q,s,(x+math.cos(a),19.9+math.sin(a),x+3.6*math.cos(a),19.9+3.6*math.sin(a)),BONE,1)
    def lamp(d,q,s): d.ellipse(q(11.4,17.2,16.8,22.6),fill=(176,170,156)); d.ellipse(q(12.6,18.4,15.6,21.4),fill=(240,60,30))
    def jack(d,q,s): d.ellipse(q(20,16.8,26.2,23),fill=(150,146,140)); d.ellipse(q(21.7,18.5,24.5,21.3),fill=(16,12,12))
    for l in(carve(handle,.02,3,round_=2),carve(panel,.05,2,round_=2),carve(rim,0,2,round_=2),carve(corners,0,2,round_=2),carve(turn,0,4,round_=3),shape(mark),shape(lamp),shape(jack)): o.alpha_composite(l)
    sh=Image.new('RGBA',(N,N)); sh.paste((0,0,0,150),(round(.5*S),round(.9*S)),o.getchannel('A')); m=Image.new('L',(N,N)); ImageDraw.Draw(m).rounded_rectangle([v*S for v in(2,7,98,98)],3*S,fill=255); m2=Image.new('RGBA',(N,N)); m2=Image.composite(sh.filter(ImageFilter.GaussianBlur(.6*S)),m2,m); m2.alpha_composite(o); m2.resize((720,720),3).save('site/amp.webp',quality=86,method=6)
def base(j):
    import botoes as B, pins as P
    c,l=j; N,R,TT=P.N,P.R,P.T; col=np.array(P.LANES[l],float); one=np.ones((N,N,1)); body=R<.76; face=R<.70
    if c==0: H=np.sqrt((1-((R-.905)/.088)**2).clip(0,1))*(.15+.034*np.sin(TT*30+(R-.9)*46)); H=np.maximum(H,(R<.82)*.1); A=one*np.array([226,164,74]); metal=np.ones((N,N)); gloss=np.full((N,N),.3)
    else:
        H=np.maximum((R<.99)*.12*P.smooth(1.,.94,R),(R<.80)*.1); A=one*np.array([74,68,70]); metal=np.ones((N,N))*.7; a=(TT/(math.tau/12)%1-.5)*math.tau/12*.89; q=np.hypot(R-.885,a); H=np.maximum(H,.12+.07*np.sqrt((1-(q/.05)**2).clip(0,1))*(q<.05)); A=np.where((q<.05)[...,None],np.array([150,140,132]),A); gloss=np.full((N,N),.3)
    edge=.30*np.sqrt((1-((R-.70)/.06).clip(0,1)**2)); H=np.where(body,np.maximum(edge,.1),H); A=np.where(body[...,None],col*(.85 if c!=1 else .45),A); metal=np.where(body,0,metal); gloss=np.where(body,.8,gloss)
    s=B.blur(H,2); ao=(1-(B.blur(s,26)-s).clip(0,1)*5.5).clip(.25,1); gy,gx=np.gradient(s+(P.HAMMER-.5)*.01*(metal>.5),P.STEP); n=np.dstack([-gx,-gy,np.ones_like(gx)]); n/=np.linalg.norm(n,axis=-1,keepdims=True)
    hit,x,y,far,eye=P.march(s,0); lk=lambda a:P.look(a,x,y); n=lk(n); n/=np.linalg.norm(n,axis=-1,keepdims=True); alb,mt,gl,ao=lk(A),lk(metal)[...,None],lk(gloss)[...,None],lk(ao)
    key,fire,moon=B.norm((-.42,-.38,.84)),B.norm((.25,.92,.42)),B.norm((.85,-.25,.38)); dot=lambda l:(n@l).clip(0,1)[...,None]
    k=alb*(.24+.84*dot(key)+dot(fire)*np.array([.55,.32,.14])+dot(moon)*np.array([.05,.08,.16])); r=2*(n@eye)[...,None]*n-eye
    sky=np.interp(r[...,2],[-1,-.15,.05,.3,.55,.8,1],[18,26,46,120,235,150,90])[...,None]*np.array([1,.95,.88])+((r[...,1]-.35).clip(0,1)*210)[...,None]*np.array([1,.52,.16]); k=k*(1-mt*.58)+mt*sky*alb/255*.95
    half=lambda l:(n@B.norm(l+eye)).clip(0,1); k+=gl*(half(key)[...,None]**90*np.array([255,250,238])+half(key)[...,None]**12*26+half(fire)[...,None]**34*np.array([150,84,32])); k*=ao[...,None]**1.25
    al=np.where(hit,255.,150*P.smooth(1.13,.92,far)); im=np.dstack([k.clip(0,255)*hit[...,None],al]).reshape(P.H,P.SS,P.W,P.SS,4).mean((1,3)); q=im[...,3:]; im[...,:3]=im[...,:3]*255/q.clip(1); return c,l,Image.fromarray(im.clip(0,255).astype(np.uint8),'RGBA')
def run(j): return {'p':pedal,'a':amp}[j]() if isinstance(j,str) else base(j)
if __name__=='__main__':
    import pins as P
    print('meio do rosto na folha: y =',P.MID-.30*.8660254*P.UNIT,'raios',.70*P.UNIT,.70*P.UNIT*.5)
    sh=Image.new('RGBA',(256*6,192*2))
    with ProcessPoolExecutor(4) as p:
        for r in p.map(run,['p','a']+[(c,l) for c in(0,1) for l in range(6)]):
            if r: sh.paste(r[2],(r[1]*256,r[0]*192))
    sh.save('site/aros.webp',quality=86,method=6); d=P.deck(); d=(d if isinstance(d,Image.Image) else Image.fromarray(d)).convert('RGB'); print(d.size); d.save('site/tabua.webp',quality=70)
