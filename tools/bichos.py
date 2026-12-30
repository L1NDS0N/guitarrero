"""Figuras dos pedais: bichos de verdade, com ruga, verruga e pelo, esculpidos com talha.py no painel alto do pedal (x de -1,37 a 1,37; o que se vê vai de y -1,1 a 1,3).
Sem caveira (decisão do dono), menos a do boi. Figura nova: uma função que recebe a Talha e uma linha em FIG; ela serve a todos os estilos de estilos.py."""
import math

import numpy as np
from PIL import Image, ImageDraw
import talha as T
from talha import curve, WOOD, BONE, RED, COAL, GOLD, IRON, MOSS, FIRE, CLAY
CY=.555
def px(x,y): return T.W/2+x*T.R, T.H*CY-y*T.R
def within(self,pts):
    im=Image.new("L",(T.W,T.H)); ImageDraw.Draw(im).polygon([px(*p) for p in pts],fill=255); m=np.asarray(im)>127
    return m,np.where(m,self._tube([(x,y,1,0) for x,y in [*pts,pts[0]]],True)[0],0)
def _tube(self,pts,full=False):
    H,W=T.H,T.W; best=np.full((H,W),1e6,np.float32); out=[np.zeros((H,W),np.float32) for _ in range(4)]; s=0.
    for (x0,y0,r0,z0),(x1,y1,r1,z1) in zip(pts,pts[1:]):
        dx,dy=x1-x0,y1-y0; n=math.hypot(dx,dy) or 1e-6; g=9 if full else max(r0,r1)*1.7+.05
        a,b=px(min(x0,x1)-g,max(y0,y1)+g); c,d_=px(max(x0,x1)+g,min(y0,y1)-g); q=(slice(max(int(b),0),max(int(d_)+1,0)),slice(max(int(a),0),max(int(c)+1,0))); s+=n
        X,Y=T.XX[q],T.YY[q]
        if not X.size: continue
        t=(((X-x0)*dx+(Y-y0)*dy)/(n*n)).clip(0,1); r=r0+(r1-r0)*t; d=np.hypot(X-x0-t*dx,Y-y0-t*dy)/np.maximum(r,1e-4); m=d<best[q]; best[q][m]=d[m]
        for o,v in zip(out,(r,z0+(z1-z0)*t,s-n+t*n,np.sign((X-x0)*dy-(Y-y0)*dx)*d)): o[q][m]=np.broadcast_to(v,X.shape)[m]
    return [best if full else np.where(best>1,1+(best-1)*4,best),*out]
T.Talha.within=within; T.Talha._tube=_tube
def at(t,x,y): a,b=px(x,y); return float(t.h[int(np.clip(b,0,T.H-1)),int(np.clip(a,0,T.W-1))])
def strokes(t,lines,z,w=3,soft=1.1,tint=None,where=None,up=False):
    """Riscos finos de uma vez só: pelo, ruga, pena. Afundam (ou, com up, sobem)."""
    im=Image.new("L",(T.W,T.H)); d=ImageDraw.Draw(im)
    for l in lines: d.line([px(*p) for p in l],fill=255,width=w,joint="curve")
    g=T.gaussian_filter(np.asarray(im).astype(np.float32)/255,soft).clip(0,1)*(t.h>.05)
    if where is not None: g=g*where
    t.h+=g*z*(1 if up else -1)
    if tint is not None: t.c+=(T.TINT[tint]-t.c)*(g[...,None]*.8)
def fur(t,box,flow,n,l,z=.02,seed=1,w=3,where=None,bend=.25):
    r=np.random.default_rng(seed); L=[]
    for _ in range(n):
        x,y=r.uniform(*box[:2]),r.uniform(*box[2:]); a=flow(x,y)+r.normal(0,.16); q=l*r.uniform(.6,1.3); p=[(x,y)]
        for k in range(4): x+=q/4*math.cos(a); y+=q/4*math.sin(a); a+=r.normal(0,bend*.4); p.append((x,y))
        L.append(p)
    k=len(L)//2; strokes(t,L[:k],z,w,1.,where=where); strokes(t,L[k:],z*.9,w,1.,where=where,up=True)
def warts(t,n,box,rmin,rmax,seed,tint,skip=lambda x,y:False,low=.15):
    r=np.random.default_rng(seed)
    X,Y=T.XX,T.YY; k=0
    while k<n:
        x,y,q=r.uniform(*box[:2]),r.uniform(*box[2:]),r.uniform(rmin,rmax)**1; k+=1
        if at(t,x,y)<low or skip(x,y): continue
        a,b=px(x-q*2,y+q*2); c,d=px(x+q*2,y-q*2); s=(slice(max(int(b),0),int(d)),slice(max(int(a),0),int(c)))
        u=np.hypot(X[s]-x,Y[s]-y)/q; t.h[s]+=np.exp(-(u*1.25)**4)*q*.55-np.exp(-((u-1.25)/.25)**2)*q*.12
        t.c[s]+=(T.TINT[tint]-t.c[s])*(np.exp(-(u*1.4)**4)*.45)[...,None]
def eye(t,x,y,r,z,tint=GOLD,slit=None,a=0.,lid=None):
    if lid is not None: t.ball(x,y,r*1.5,r*1.4,r*1.5,z-r*.5,tint=lid,k=.03); t.hole(x,y,r*1.12,r*1.02,r*.9)
    t.ball(x,y,r,r,r*.8,z,tint=tint,k=.004)
    sx,sy=slit or (.45,.45); X,Y=T.XX-x,T.YY-y; u,v=X*math.cos(a)+Y*math.sin(a),Y*math.cos(a)-X*math.sin(a)
    t.c+=(np.array([8,6,6])-t.c)*np.clip((1-(u/(r*sx))**2-(v/(r*sy))**2)*4,0,1)[...,None]

def cururu(t):                                             # agachado, de frente, inchado
    for s in (1,-1):
        t.tube(curve([(s*.62,-.3,.3,.1),(s*1.1,-.28,.27,.12),(s*1.12,-.66,.2,.12),(s*.86,-.86,.14,.1)]),CLAY,.06)
        for x,y in ((1.3,-1.02),(1.12,-1.1),(.9,-1.12),(.7,-1.04)): t.tube(curve([(s*.94,-.84,.09,.12),(s*(x+.94)/2,(y-.8)/2,.055,.12),(s*x,y,.05,.08)]),CLAY,.03)
    t.ball(0,-.34,.98,.74,.42,tint=CLAY,k=.08); t.ball(0,-.3,.66,.56,.4,.12,tint=BONE,k=.12)              # papo
    t.ball(0,.36,.86,.52,.52,.1,tint=CLAY,k=.1); t.ball(0,.22,.7,.34,.6,.14,tint=CLAY,k=.1)
    for s in (1,-1):
        t.ball(s*.9,.12,.24,.42,.34,.2,a=-s*.5,tint=CLAY,k=.08)                                           # glândula
        t.ball(s*.5,.68,.28,.25,.4,.28,tint=CLAY,k=.08)
        eye(t,s*.54,.7,.17,.52,GOLD,(.85,.3)); t.tube(curve([(s*.3,.62,.05,.56),(s*.42,.86,.075,.66),(s*.62,.89,.07,.62),(s*.76,.72,.05,.5)]),CLAY,.03); t.tube(curve([(s*.34,.6,.035,.56),(s*.54,.5,.045,.58),(s*.74,.62,.035,.5)]),CLAY,.03)
        t.hole(s*.12,.42,.035,.025,.12)
        for i in range(3): t.cut(curve([(s*(.3+i*.12),-.0-i*.1),(s*(.6+i*.05),-.16-i*.12),(s*(.76+i*.06),-.4-i*.1)]),.03,.035)
    t.cut(curve([(-.86,.18),(-.6,.08),(-.3,.12),(0,.15),(.3,.12),(.6,.08),(.86,.18)]),.045,.13,COAL); t.tube(curve([(-.8,.07,.04,.42),(-.4,.02,.05,.58),(0,.05,.055,.64),(.4,.02,.05,.58),(.8,.07,.04,.42)]),CLAY,.04)
    no=lambda x,y: math.hypot(abs(x)-.54,y-.7)<.2 or (abs(y-.12)<.05 and abs(x)<.86) or (abs(x)<.6 and y<0 and y>-.8)
    warts(t,420,(-1.3,1.3,-1.1,1.),.012,.028,2,CLAY,no); warts(t,150,(-1.25,1.25,-.9,.95),.03,.07,3,WOOD,no); warts(t,600,(-.65,.65,-.85,-.0),.008,.018,4,BONE)
    for s in (1,-1):
        for i in range(26): r=np.random.default_rng(i); x,y=.9+r.normal(0,.1),.14+r.normal(0,.17); t.hole(s*x,y,.014,.014,.04)

def urubu(t):                                              # de lado: cabeça pelada, bico de gancho, gola de pena
    t.plate(curve([(-.5,-1.3),(-.62,-.86),(-.3,-.46),(.2,-.3),(.8,-.1),(1.4,-.2),(1.4,-1.4),(-.5,-1.4)]),.3,.02,.3,tint=COAL)
    r=np.random.default_rng(2)
    t.tube(curve([(.2,.5,.33,.2),(.52,.24,.28,.22),(.58,-.12,.29,.2),(.44,-.5,.38,.16)]),IRON,.05,1,lambda s,d,q:.022*np.sin(s*34+np.sin(d*4)*1.4)+.012*np.sin(s*71+d*3))
    for row in range(5):                                   # penas da gola
        for i in range(11):
            a=math.radians(196+i*15+row*7); q=.34+row*.17; x,y=.42+q*.98*math.cos(a),-.3+q*.66*math.sin(a); a+=r.normal(0,.12); l=.27
            if y<-.02 or x<.1: t.tube([(x,y,.075,.44-row*.055),(x+l*math.cos(a),y+l*math.sin(a),.022,.34-row*.05)],COAL,.008,.6,lambda s,d,q:-.02*(np.abs(d)<.12)+.008*np.sin(s*90+np.abs(d)*16))
    t.ball(.1,.62,.5,.4,.42,.16,a=.15,tint=IRON,k=.05); t.ball(-.2,.56,.34,.26,.36,.18,a=.1,tint=IRON,k=.08)
    bk=curve([(-.26,.56,.23,.3),(-.62,.6,.19,.3),(-.94,.54,.15,.28),(-1.1,.34,.095,.24),(-1.08,.12,.012,.2)]); t.tube(bk,BONE,.02,1,lambda s,d,q:.006*np.sin(s*60))
    t.tube(curve([(-.24,.36,.13,.24),(-.6,.37,.1,.24),(-.92,.33,.04,.22)]),BONE,.015)
    t.cut(curve([(.0,.38),(-.3,.42),(-.7,.45),(-.98,.36)]),.03,.12,COAL); t.tube(curve([(-.34,.78,.035,.42),(-.3,.6,.035,.48),(-.28,.42,.03,.42)]),IRON,.02)
    t.hole(-.56,.65,.115,.045,.2,.05); t.ball(-.56,.63,.02,.03,.03,.36,tint=BONE,k=.004)
    eye(t,.08,.68,.085,.53,RED,(.5,.5),0,IRON)
    L=[]
    for i in range(13): a=.2+i*.17; L.append([(.08+.17*k*math.cos(a+k*.16)*(1+.1*(i%2)),.68+.15*k*math.sin(a+k*.16)) for k in (1.05,1.5,2.,2.5)])
    for i in range(12): x=.2+i*.03; L.append(curve([(x-.05,.92-i*.05,),(x+.12,.72-i*.05),(x+.06,.46-i*.05)],6))
    for i in range(7): L.append(curve([(-.24+i*.05,.87+i*.015),(-.2+i*.05,.76),(-.16+i*.03,.68+.02*i)],6))
    strokes(t,L,.035,5,2.); warts(t,170,(-.25,.65,.2,1.),.01,.026,6,RED,lambda x,y:math.hypot(x-.08,y-.68)<.14 or x+.3<abs(y-.6)*.3,.3)
    fur(t,(.0,.75,-.2,1.02),lambda x,y:-1.2,70,.09,.02,4,2)

def guaiamum(t):                                           # caranguejo visto de cima, uma pinça maior
    hair=lambda s,d,q:.012*np.sin(s*46+d*5)
    for s in (1,-1):
        for i,(y0,kx,ky,mx,my,tx,ty) in enumerate(((.2,.9,.38,1.16,.12,1.3,-.2),(.06,.96,.08,1.22,-.24,1.26,-.6),(-.1,.92,-.24,1.1,-.6,1.02,-.96),(-.24,.72,-.5,.8,-.84,.6,-1.1))):
            t.tube([(s*.5,y0-.06,.09,.14),(s*kx,ky,.1,.34)],IRON,.015,1,hair); t.tube([(s*kx,ky,.075,.33),(s*mx,my,.07,.24)],IRON,.012,1,hair); t.tube(curve([(s*mx,my,.055,.24),(s*(mx+tx)/2,(my+ty)/2,.045,.2),(s*tx,ty,.006,.06)]),COAL,.01)
            fur(t,tuple(sorted((s*(mx-.12),s*(mx+.12))))+(my-.35,my+.05),lambda x,y,s=s:-1.57+s*.5,60,.09,.016,i,2)
    for s,k in ((1,1.32),(-1,.86)):
        t.tube([(s*.46,.4,.12,.18),(s*.86,.56,.14*k,.3)],CLAY,.02); t.tube([(s*.86,.56,.15*k,.3),(s*.8,.8,.15*k,.32)],CLAY,.02)
        q=lambda u,v,r,z:(s*(.72+u*k*.95),.86+v*k*.8-(k>1)*.02,r*k,z)
        t.tube(curve([q(.1,-.04,.17,.34),q(.02,.12,.22,.36),q(-.12,.24,.17,.36)]),CLAY,.03)
        t.tube(curve([q(-.1,.3,.12,.38),q(-.32,.42,.1,.38),q(-.56,.34,.06,.36),q(-.7,.16,.012,.32)]),BONE,.03); t.tube(curve([q(-.14,.12,.09,.36),q(-.34,.13,.075,.36),q(-.54,.1,.045,.34),q(-.66,.03,.01,.32)]),BONE,.03)
        for i in range(5): t.ball(*q(-.26-i*.075,.27-i*.012,0,0)[:2],.028*k,.03*k,.05,.36,tint=BONE,k=.01); t.ball(*q(-.28-i*.07,.2-i*.015,0,0)[:2],.024*k,.024*k,.05,.35,tint=BONE,k=.01)
    shell=curve([(-.3,.56),(-.66,.46),(-.82,.18),(-.7,-.18),(-.42,-.46),(0,-.54),(.42,-.46),(.7,-.18),(.82,.18),(.66,.46),(.3,.56),(0,.52),(-.3,.56)])
    t.plate(shell,.34,.2,.42,tint=IRON,k=.03)
    for s in (1,-1):
        t.ball(s*.4,.22,.3,.22,.12,.46,a=s*.3,tint=IRON,k=.06); t.ball(s*.36,-.16,.24,.2,.1,.46,tint=IRON,k=.06)
        t.cut(curve([(s*.12,.4),(s*.16,.14),(s*.3,.0),(s*.62,.04)]),.035,.05); t.cut(curve([(s*.1,-.02),(s*.18,-.2),(s*.12,-.42)]),.035,.05)
        for i in range(9): x,y=shell[8+i*3]; t.ball(s*abs(x),y,.026,.026,.05,.24,tint=BONE,k=.01)
        t.tube([(s*.2,.52,.035,.4),(s*.24,.7,.04,.44)],COAL,.01); t.ball(s*.245,.73,.065,.06,.08,.44,tint=COAL,k=.01)
        for i in range(3): t.tube(curve([(s*(.05+i*.04),.52,.025,.36),(s*(.07+i*.04),.62,.022,.36),(s*(.03+i*.04),.68,.01,.34)]),BONE,.006)
    t.ball(0,.06,.13,.2,.08,.52,tint=IRON,k=.05); warts(t,520,(-.8,.8,-.52,.52),.008,.022,7,GOLD,low=.3); warts(t,200,(-1.3,1.3,.5,1.3),.008,.02,8,CLAY,low=.3)
    t.cut(shell,.02,.05)

def lacrau(t):                                             # escorpião de cima, cauda por cima do corpo
    for s in (1,-1):
        for (kx,ky,mx,my,tx,ty,y0) in ((.62,.34,.98,.42,1.28,.2,.2),(.64,.08,1.02,.02,1.26,-.3,.06),(.6,-.18,.98,-.38,1.14,-.74,-.08),(.5,-.38,.8,-.7,.84,-1.06,-.2)):
            t.tube([(s*.2,y0,.06,.16),(s*kx,ky,.075,.3)],GOLD,.01); t.tube([(s*kx,ky,.06,.3),(s*mx,my,.052,.24)],GOLD,.01); t.tube(curve([(s*mx,my,.04,.24),(s*(mx+tx)/2+s*.03,(my+ty)/2,.03,.18),(s*tx,ty,.006,.06)]),GOLD,.01)
        t.tube(curve([(s*.16,.4,.08,.2),(s*.5,.56,.09,.28),(s*.84,.62,.085,.3)]),GOLD,.02); t.tube([(s*.86,.64,.1,.3),(s*.8,.92,.085,.32)],GOLD,.02)
        t.tube(curve([(s*.8,.92,.11,.32),(s*.72,1.06,.155,.34),(s*.58,1.12,.12,.34)]),CLAY,.02)
        t.tube(curve([(s*.62,1.18,.075,.36),(s*.38,1.24,.055,.36),(s*.16,1.12,.01,.32)]),CLAY,.015); t.tube(curve([(s*.6,1.04,.055,.35),(s*.4,1.06,.042,.35),(s*.2,1.02,.01,.32)]),CLAY,.015)
    for i in range(8):                                     # anéis do corpo
        y=.2-i*.115; w=.27-abs(i-2.6)*.018-(i>5)*(i-5)*.03; t.ball(0,y,w,.1,.16,.18+.0*i,tint=COAL if i%2 else GOLD,k=.012); strokes(t,[[(-w,y-.05),(w,y-.05)]],.03,4,1.5)
    t.plate(curve([(-.18,.62),(-.27,.4),(-.25,.2),(0,.16),(.25,.2),(.27,.4),(.18,.62),(0,.57),(-.18,.62)]),.16,.2,.14,tint=GOLD,k=.01)
    for s in (1,-1): t.ball(s*.045,.42,.032,.032,.05,.36,tint=COAL,k=.004); t.cut(curve([(s*.08,.56),(s*.09,.4),(s*.18,.24)]),.02,.03); t.tube(curve([(s*.07,.6,.05,.3),(s*.08,.72,.045,.3),(s*.03,.76,.012,.28)]),CLAY,.01)
    tail=curve([(0,-.68),(.05,-.94),(.36,-1.02),(.62,-.8),(.66,-.5),(.5,-.24),(.24,-.1)],2); p=tail
    for i in range(0,len(p)-2,2):
        x0,y0=p[i]; x1,y1=p[i+2]; z=.2+i*.036; r=.105-i*.002
        t.tube([(x0,y0,r*.82,z),(x0*.35+x1*.65,y0*.35+y1*.65,r,z+.03),(x1,y1,r*.8,z+.03)],GOLD if i%4 else CLAY,.006,1,lambda s,d,q:-.02*(np.abs(np.abs(d)-.45)<.09))
    x,y=p[-1]; t.ball(x-.05,y+.03,.14,.115,.16,.6,a=-.5,tint=CLAY,k=.01); t.tube(curve([(x-.14,y+.07,.06,.68),(x-.3,y+.09,.035,.66),(x-.4,y-.03,.004,.56)]),COAL,.01)
    warts(t,360,(-1.3,1.3,-1.,1.3),.007,.016,9,GOLD,low=.2); fur(t,(-1.3,1.3,-1.1,1.25),lambda x,y:math.atan2(y,x),260,.05,.012,5,2)

def chibarro(t):                                           # bode vivo, de frente
    for s in (1,-1):
        t.tube(curve([(s*.18,.72,.16,.3),(s*.34,1.08,.155,.32),(s*.72,1.26,.13,.3),(s*1.08,1.1,.1,.26),(s*1.2,.78,.065,.24),(s*1.08,.56,.012,.22)]),COAL,.02,1,lambda u,d,q:.026*np.abs(np.sin(u*24+np.abs(d)*1.2))-.01+.006*np.sin(u*110))
        t.tube(curve([(s*.38,.44,.1,.24),(s*.72,.4,.15,.24),(s*1.0,.22,.12,.2),(s*1.16,-.0,.02,.16)]),WOOD,.03,.7); t.tube(curve([(s*.5,.42,.05,.32),(s*.76,.36,.07,.33),(s*1.02,.16,.02,.26)]),CLAY,.02,-.4)
    t.tube(curve([(0,-.3,.5,.02),(0,-.9,.62,.0),(0,-1.3,.66,.0)]),WOOD,.04,.5)
    t.ball(0,.5,.42,.4,.44,.18,tint=WOOD,k=.05); t.tube(curve([(0,.4,.36,.26),(0,.0,.27,.36),(0,-.36,.22,.36),(0,-.5,.2,.34)]),WOOD,.08)
    t.tube(curve([(0,.62,.13,.52),(0,.2,.12,.56),(0,-.2,.12,.52)]),BONE,.09,.6)
    for s in (1,-1):
        t.ball(s*.3,.36,.16,.14,.2,.36,a=s*.4,tint=WOOD,k=.06); eye(t,s*.315,.33,.092,.48,GOLD,(.8,.26),s*.25)
        t.tube(curve([(s*.18,.36,.035,.54),(s*.27,.45,.05,.6),(s*.38,.43,.045,.54),(s*.43,.32,.03,.44)]),WOOD,.02); t.tube(curve([(s*.2,.29,.022,.52),(s*.31,.22,.03,.52),(s*.42,.29,.022,.44)]),WOOD,.02)
        t.ball(s*.1,-.44,.11,.085,.12,.46,a=s*.4,tint=COAL,k=.04); t.hole(s*.105,-.43,.05,.024,.12,-s*.55)
        t.cut(curve([(s*.02,-.6),(s*.12,-.62),(s*.22,-.56)]),.025,.07,COAL)
    t.cut([(0,-.47),(0,-.6)],.018,.05,COAL); t.ball(0,-.68,.13,.07,.12,.38,tint=WOOD,k=.03)
    def flow(x,y): return -math.pi/2+max(-1,min(1,x*(1.5 if y>-.3 else .5))) if y<.62 else math.pi/2-x
    fur(t,(-1.1,1.1,-1.4,.95),flow,1500,.11,.02,3,3,where=((t.c-T.TINT[COAL]).__abs__().sum(2)>40)*np.clip((np.hypot(np.abs(T.XX)-.315,T.YY-.33)-.1)*30,0,1)*np.clip((np.hypot(T.XX,T.YY+.46)-.2)*12,0,1))
    r=np.random.default_rng(7)
    for i in range(24): x=r.normal(0,.075); t.tube(curve([(x,-.7,.035,.42),(x*1.5+r.normal(0,.03),-.9,.032,.4),(x*1.3+r.normal(0,.05),-1.12-r.random()*.16,.004,.3)],5),WOOD if i%3 else BONE,.006)
    for i in range(12): x=(i-5.5)*.035; t.tube(curve([(x,.84,.03,.5),(x*1.4,.7,.03,.6),(x*1.7+r.normal(0,.02),.5,.004,.6)],5),WOOD,.006)

def cascavel(t):                                           # enrodilhada, de cima, chocalho em pé
    def skin(s,d,q): return -.026*np.maximum(np.abs(((s*15+d*2.2)%1)-.5)>.42,np.abs(((s*15-d*2.2)%1)-.5)>.42)+.01*(np.abs(d)<.1)
    dye=(lambda s,d:np.clip((.72-(np.abs(((s*2.7)%1)-.5)*2.1+np.abs(d)*.8))*8,0,1)*.95,COAL)
    for a0,a1,q0,q1,z in ((.6,6.9,1.12,.98,.06),(6.9,12.6,.92,.66,.16),(12.6,17.2,.6,.34,.28)):
        n=60; t.tube([( (q0+(q1-q0)*u)*1.0*math.cos(a0+(a1-a0)*u),.04+(q0+(q1-q0)*u)*.98*math.sin(a0+(a1-a0)*u),.215 if z<.3 else .2,z) for u in np.linspace(0,1,n)],CLAY,.012,1,skin,dye)
    t.tube(curve([(.2,-.26,.19,.4),(-.14,-.16,.17,.5),(-.2,.1,.13,.56)]),CLAY,.02,1,skin,dye)
    hd=[(-.2,.02),(-.4,.14),(-.44,.34),(-.34,.58),(-.2,.76),(-.06,.76),(.06,.58),(.12,.34),(.04,.12),(-.2,.02)]
    t.plate(curve(hd),.3,.46,.2,tint=CLAY,k=.02); X,Y=T.XX,T.YY
    for s in (1,-1):
        c=lambda u,v:(-.14+s*u+.0*v,v); t.ball(*c(.13,.46),.06,.1,.08,.72,tint=CLAY,k=.02); eye(t,*c(.17,.45),.048,.71,GOLD,(.22,.9)); t.hole(*c(.14,.6),.028,.028,.06); t.hole(*c(.06,.72),.014,.014,.05)
        t.tube(curve([(*c(.08,.36),.03,.74),(*c(.13,.5),.03,.78),(*c(.1,.62),.02,.74)]),CLAY,.012); strokes(t,[curve([c(.05,.3),c(.12,.2),c(.2,.14)],6)],.04,12,2,COAL)
    r=np.random.default_rng(3); strokes(t,[[(x-.02,y-.02),(x,y+.012),(x+.02,y-.02)] for x,y in zip(r.uniform(-.44,.12,330),r.uniform(.05,.72,330))],.022,3,1.)
    t.tube(curve([(-.13,.78,.018,.6),(-.1,.92,.016,.6),(-.12,1.02,.014,.6)]),COAL,.004); 
    for s in (1,-1): t.tube(curve([(-.12,1.02,.014,.6),(-.12+s*.06,1.12,.01,.6),(-.12+s*.13,1.16,.003,.6)]),COAL,.004)
    tx=curve([(.86,.62,.13,.3),(1.0,.86,.085,.36),(.98,1.04,.07,.4)]); t.tube(tx,COAL,.01)
    for i in range(8): u=i/7; t.ball(.97-.2*u,1.08+.24*u-.0,.085-.03*u,.05,.09,.42,a=-.75,tint=BONE,k=.006)

def morcego(t):                                            # cara de perto: orelha, folha do nariz, ruga
    t.ball(0,-.4,.95,.78,.3,tint=WOOD,k=.08); t.ball(0,-.02,.66,.6,.46,.1,tint=WOOD,k=.08)
    for s in (1,-1):
        ear=curve([(s*.16,.36),(s*.3,.86),(s*.7,1.26),(s*1.06,1.22),(s*1.24,.8),(s*1.1,.3),(s*.72,.0),(s*.4,.1)]); t.plate(ear,.26,.12,.12,tint=WOOD,k=.02)
        inn=[(x*.86+s*.09,y*.88+.09) for x,y in ear]; m,d=t.within(inn); d=(d/.24).clip(0,1); t.h-=np.where(m,.24*np.sqrt(d),0); t.c+=(T.TINT[CLAY]*.8-t.c)*(d*.9)[...,None]
        for i in range(8): u=.24+i*.075; t.tube(curve([(s*.5,.2,.012,.18),(s*(.4+u*.8),.3+u*.8-.1*i*.4,.014,.16),(s*(.44+u*1.05),1.05-abs(i-3)*.02-i*.085,.012,.22)]),RED if i%3==0 else CLAY,.006)
        for i in range(5): t.tube(curve([(s*(.5+i*.02),.3+i*.17,.016,.16+.02*i),(s*(.8),.26+i*.17,.02,.14),(s*1.06,.36+i*.15,.014,.2)]),CLAY,.012)
        t.tube(curve([(s*.52,.14,.07,.3),(s*.62,.4,.05,.34),(s*.64,.62,.008,.32)]),CLAY,.02)
        t.ball(s*.36,.02,.2,.16,.2,.38,a=s*.5,tint=WOOD,k=.06); eye(t,s*.38,.08,.066,.5,COAL,(.1,.1)); t.ball(s*.36,.1,.016,.016,.02,.555,tint=BONE,k=.002); t.tube(curve([(s*.28,.06,.022,.54),(s*.37,.17,.036,.56),(s*.48,.08,.022,.5)]),CLAY,.02); t.tube(curve([(s*.3,.02,.018,.54),(s*.39,-.02,.025,.53),(s*.47,.04,.018,.5)]),CLAY,.02)
        for i in range(4): t.tube(curve([(s*(.13+i*.075),.02-i*.09,.03,.56-i*.03),(s*(.22+i*.085),-.16-i*.085,.036,.58-i*.03),(s*(.2+i*.1),-.36-i*.06,.03,.5-i*.03)]),CLAY,.025)
    t.ball(0,-.24,.34,.3,.4,.24,tint=CLAY,k=.07)
    t.plate(curve([(-.11,-.12),(-.15,.1),(-.08,.32),(0,.52),(.08,.32),(.15,.1),(.11,-.12),(0,-.16),(-.11,-.12)]),.1,.6,.07,tint=CLAY,k=.02); t.cut([(0,.42),(0,-.02)],.03,.04)
    t.tube(curve([(-.12,-.06,.03,.62),(-.24,-.14,.035,.6),(-.2,-.29,.035,.62),(0,-.36,.035,.65),(.2,-.29,.035,.62),(.24,-.14,.035,.6),(.12,-.06,.03,.62)]),CLAY,.02)
    for s in (1,-1): t.hole(s*.075,-.2,.045,.06,.16,s*.4); t.ball(s*.13,-.5,.17,.11,.2,.4,a=-s*.35,tint=CLAY,k=.04)
    m,d=t.within(curve([(-.36,-.56),(-.16,-.6),(0,-.58),(.16,-.6),(.36,-.56),(.24,-.82),(0,-.9),(-.24,-.82),(-.36,-.56)])); d=(d/.06).clip(0,1); t.h=t.h*(1-d)+.22*d; t.c+=(np.array([54,12,12])-t.c)*d[...,None]
    t.ball(0,-.78,.16,.1,.12,.24,tint=RED,k=.02); t.tube(curve([(-.36,-.6,.035,.38),(-.22,-.86,.045,.42),(0,-.94,.055,.46),(.22,-.86,.045,.42),(.36,-.6,.035,.38)]),CLAY,.03)
    for s in (1,-1):
        t.tube([(s*.17,-.57,.034,.46),(s*.155,-.72,.005,.44)],BONE,.005); t.tube([(s*.05,-.57,.022,.46),(s*.045,-.63,.006,.46)],BONE,.005); t.tube([(s*.15,-.86,.026,.42),(s*.14,-.75,.005,.42)],BONE,.005)
        for i in range(3): t.tube([(s*(.23+i*.045),-.57,.02,.42),(s*(.225+i*.045),-.62,.005,.4)],BONE,.005)
    warts(t,90,(-.5,.5,-1.,-.2),.01,.022,3,CLAY,low=.4)
    f=np.clip((np.hypot(T.XX/1.05,(T.YY+.16)/.95)-.46)*9,0,1)*(np.abs(t.c-T.TINT[WOOD]).sum(2)<40)
    fur(t,(-1.,1.,-1.3,.6),lambda x,y:math.atan2(y+.1,x)+.0,1700,.13,.026,6,3,where=f)

def zebu(t):                                               # boi vivo, de frente: pele frouxa, orelha caída
    for s in (1,-1):
        t.tube(curve([(s*.24,.8,.15,.26),(s*.56,.92,.15,.28),(s*.98,1.0,.115,.3),(s*1.22,1.22,.06,.3),(s*1.2,1.38,.01,.3)]),COAL,.02,1,lambda u,d,q:.014*np.sin(u*50)*(u<.45)+.004*np.sin(d*20))
        t.tube(curve([(s*.4,.58,.09,.2),(s*.72,.46,.17,.2),(s*1.02,.16,.16,.16),(s*1.16,-.2,.02,.12)]),WOOD,.03,.7); t.tube(curve([(s*.56,.5,.05,.3),(s*.82,.32,.1,.29),(s*1.06,-.0,.02,.22)]),CLAY,.02,-.5)
    t.tube(curve([(0,-.2,.62,.0),(0,-.8,.6,.0),(0,-1.4,.5,.0)]),BONE,.05,.5)
    for i in range(5): t.tube(curve([((i-2)*.2,-.5,.07,.24),((i-2)*.17+.03,-.9,.09,.27),((i-2)*.13,-1.4,.07,.24)]),BONE,.04)
    t.ball(0,.62,.42,.36,.44,.14,tint=BONE,k=.05); t.tube(curve([(0,.5,.39,.2),(0,.1,.31,.3),(0,-.3,.27,.34),(0,-.52,.27,.32)]),BONE,.08)
    t.tube(curve([(0,.6,.16,.46),(0,.1,.15,.54),(0,-.24,.17,.48)]),BONE,.1,.6)
    t.ball(0,-.52,.35,.24,.44,.2,tint=COAL,k=.06)
    for s in (1,-1):
        t.ball(s*.33,.34,.17,.16,.22,.3,a=s*.5,tint=BONE,k=.06); eye(t,s*.35,.32,.082,.45,COAL,(.1,.1)); t.ball(s*.33,.35,.018,.018,.02,.51,tint=BONE,k=.002)
        for k in range(3): t.tube(curve([(s*(.22-k*.03),.33+k*.06,.028,.52-k*.0),(s*.33,.44+k*.075,.042,.56-k*.02),(s*(.46+k*.02),.34+k*.07,.028,.42)]),BONE,.02); t.tube(curve([(s*(.24-k*.02),.25-k*.05,.022,.5),(s*.35,.19-k*.07,.032,.5-k*.01),(s*(.46+k*.01),.26-k*.07,.022,.4)]),BONE,.02)
        t.ball(s*.17,-.46,.16,.12,.14,.52,a=s*.6,tint=COAL,k=.04); t.hole(s*.185,-.45,.085,.045,.2,-s*.7); t.tube(curve([(s*.08,-.42,.022,.62),(s*.16,-.36,.028,.62),(s*.27,-.4,.02,.54)]),COAL,.02)
        for i in range(5): t.cut(curve([(s*.1,.0-i*.075),(s*.2,-.03-i*.075),(s*.29,.02-i*.075)]),.025,.03)
    t.cut(curve([(-.3,-.64),(-.12,-.7),(0,-.66),(.12,-.7),(.3,-.64)]),.03,.1,COAL); t.ball(0,-.78,.22,.1,.2,.26,tint=BONE,k=.04)
    warts(t,300,(-.24,.24,-.66,-.36),.008,.017,4,IRON,lambda x,y:math.hypot((abs(x)-.185)/1.3,y+.45)<.06,.4)
    X,Y=T.XX,T.YY; fur(t,(-1.1,1.1,-1.4,.95),lambda x,y:-math.pi/2+max(-1,min(1,x*1.4)) if y<.6 else math.pi/2-x*2,1500,.075,.012,3,3,where=(np.abs(t.c-T.TINT[COAL]).sum(2)>60)*np.clip((np.hypot(np.abs(X)-.35,Y-.32)-.1)*30,0,1))
    r=np.random.default_rng(1)
    for i in range(16): x=r.normal(0,.1); t.tube(curve([(x*.8,.98,.035,.44),(x*1.2,.84,.035,.54),(x*1.5+r.normal(0,.02),.6-r.random()*.1,.004,.56)],5),WOOD,.006)

def mortalha(t):                                             # coruja rasga-mortalha + escamas e círculos
    size = .19
    row = np.floor(-T.YY / size * 1.25); best = np.full((T.H, T.W), -1., np.float32); line = np.zeros((T.H, T.W), np.float32)
    for q in (0, 1, 2):                                      # penas em fileira, uma por cima da outra
        rw = row - q
        cx = (np.floor(T.XX / size + (rw % 2) * .5) + .5 - (rw % 2) * .5) * size
        dy = -T.YY - (rw + .2) * size / 1.25
        d = np.hypot((T.XX - cx) / (size * .56), np.where(dy > 0, dy / (size * 1.3), 0))
        h = np.where(d < 1, .1 + .1 * (dy / size).clip(0, 1.4) + .05 * (1 - d * d), -1)
        up = h > best
        line = np.where(up, np.maximum((np.abs(d - .72) < .06) * 1., (np.abs(T.XX - cx) < .008) * (d < .7)), line); best = np.maximum(best, h)
    m, d = t.within(curve([(0, .3), (.5, .5), (.98, .98), (1.32, .8), (1.28, .1), (1.0, -.5), (.52, -.72), (.24, -.96), (0, -1.02), (-.24, -.96), (-.52, -.72), (-1.0, -.5), (-1.28, .1), (-1.32, .8), (-.98, .98), (-.5, .5), (0, .3)]))
    body = .2 * np.exp(-(T.XX / .36) ** 2)
    t.add(np.where(m, (best - line * .03 + body) * (d / .05).clip(0, 1) ** .4, -1), COAL, .01)
    t.c += (T.TINT[GOLD] - t.c) * (line * m)[..., None] * .85
    t.ball(0, .42, .62, .5, .34, .2, tint=COAL, k=.05)
    for s in (1, -1):
        t.tube(curve([(s * .06, .42, .06, .5), (s * .3, .78, .09, .5), (s * .56, 1.02, .02, .4)]), COAL, .03)
        x, y = s * .28, .42
        g = np.hypot(T.XX - x, T.YY - y)
        t.add(np.where(g < .3, .5 + .03 * np.cos(g * 96) - g * .1, -1), COAL, .01); t.c += (T.TINT[GOLD] - t.c) * ((g < .3) * (np.cos(g * 96) > .1))[..., None] * .85
        t.ball(x, y, .11, .11, .14, .5, tint=RED, k=.01); t.hole(x, y, .045, .045, .1)
        for u in (-.09, 0, .09): t.tube(curve([(s * .2 + u * .6, -.84, .05, .3), (s * .2 + u, -.96, .045, .34), (s * .2 + u * 1.2, -1.04, .01, .26)]), GOLD, .01)
    t.tube(curve([(0, .44, .075, .52), (0, .28, .07, .66), (0, .08, .008, .6)]), GOLD, .02)

def rendeira(t):                                             # aranha + renda de bilro
    n = 16
    for i in range(n):
        a = i * math.tau / n; b, m = a + math.tau / n, a + math.pi / n
        t.tube([(0, 0, .012, .04), (1.5 * math.cos(a), 1.15 * math.sin(a), .014, .04)], BONE, .005)
        for q in (.5, .72, .94, 1.14):
            E = lambda ang, k: (q * k * 1.16 * math.cos(ang), q * k * math.sin(ang))
            t.tube(curve([(*E(a, 1), .016, .04), (*E(m, .88), .016, .04), (*E(b, 1), .016, .04)], 4), BONE, .005)
        t.ball(.94 * 1.16 * math.cos(a), .94 * math.sin(a), .035, .035, .05, .03, tint=RED if i % 2 else BONE, k=.005)
    hair = lambda s, side, d: .012 * np.sin(s * 90 + side * 20)
    for s in (1, -1):
        for p in ([(.1, .24), (.44, .76), (.62, .98)], [(.14, .16), (.7, .5), (1.12, .74)], [(.14, .04), (.74, .08), (1.18, -.3)], [(.12, -.04), (.6, -.3), (.86, -.96)]):
            (x0, y0), (x1, y1), (x2, y2) = p
            t.tube([(s * x0, y0, .06, .2), (s * x1, y1, .06, .44)], COAL, .01, 1, hair); t.tube([(s * x1, y1, .055, .44), (s * x2, y2, .02, .08)], COAL, .01, 1, hair)
            t.ball(s * x1, y1, .065, .065, .07, .43, tint=RED, k=.01)
        t.tube(curve([(s * .07, .3, .05, .34), (s * .13, .48, .05, .38), (s * .06, .62, .012, .34)]), COAL, .01)
    t.ball(0, -.36, .38, .46, .5, .16, tint=COAL, k=.03); t.ball(0, .14, .24, .22, .34, .18, tint=COAL, k=.03)
    t.ball(0, -.34, .15, .2, .08, .62, tint=RED, k=.004); t.hole(0, -.34, .05, .14, .1)
    for i in range(5): t.cut(curve([(-.26 + i * .02, -.1 - i * .15), (0, -.02 - i * .16), (.26 - i * .02, -.1 - i * .15)]), .014, .04, GOLD)
    for x, y, r in ((-.09, .24, .035), (.09, .24, .035), (-.035, .28, .045), (.035, .28, .045), (-.14, .18, .025), (.14, .18, .025)): t.ball(x, y, r, r, .05, .48, tint=FIRE, k=.004)

def louva(t):                                                # louva-a-deus de frente, de mãos postas
    t.tube(curve([(0, .3, .1, .3), (0, -.2, .13, .3), (0, -.6, .2, .28), (0, -1.1, .22, .26)]), MOSS, .03, 1, lambda s, side, d: .02 * np.sin(s * 26) * (s > .7))
    for s in (1, -1):
        t.tube([(s * .08, .04, .06, .34), (s * .52, -.3, .085, .42)], MOSS, .02)
        t.tube(curve([(s * .52, -.3, .1, .42), (s * .66, .1, .1, .44), (s * .58, .52, .06, .42)]), MOSS, .02)
        t.tube(curve([(s * .58, .54, .05, .46), (s * .4, .3, .05, .52), (s * .3, -.06, .012, .5)]), MOSS, .01)
        for i in range(6): y = -.16 + i * .1; t.tube([(s * .58, y, .022, .5), (s * .47, y + .05, .003, .54)], BONE, .004)
        for y, v in ((-.42, -.72), (-.66, -1.0)): t.tube([(s * .14, y, .04, .3), (s * .7, y + .14, .035, .34)], MOSS, .01); t.tube([(s * .7, y + .14, .03, .34), (s * 1.12, v, .012, .16)], MOSS, .01)
        t.tube(curve([(s * .06, .86, .018, .36), (s * .3, 1.02, .014, .3), (s * .7, 1.0, .006, .24)]), MOSS, .006)
    t.plate(curve([(-.44, .78), (-.2, .86), (0, .82), (.2, .86), (.44, .78), (.3, .54), (.08, .28), (-.08, .28), (-.3, .54), (-.44, .78)]), .26, .3, .16, tint=MOSS)
    for s in (1, -1): t.ball(s * .33, .74, .16, .13, .2, .44, a=s * .5, tint=RED, k=.01); t.hole(s * .31, .73, .025, .04, .08); t.cut([(s * .02, .34), (s * .12, .46)], .016, .06, COAL)
    t.cut([(0, .78), (0, .5)], .014, .05, COAL)

def tatu(t):                                                 # tatu-bola + espiral
    pts = []
    for u in np.linspace(0, 1, 110):
        a = -.5 + u * math.tau * 2.1
        q = .14 + .74 * u
        pts.append((q * 1.12 * math.cos(a) - .06, q * .98 * math.sin(a), .07 + .13 * u, .34 - .2 * u))
    t.tube(pts, CLAY, .01, 1, lambda s, side, d: -.05 * (np.abs(((s * 5) % 1) - .5) < .07) + .012 * np.cos(side * 12) * (d < .9), (lambda s, side: ((s * 5) % 2 < 1) * .75, COAL))
    x, y, r, z = pts[-1]
    t.tube(curve([(x, y, .2, .16), (x + .1, y + .26, .17, .22), (x + .06, y + .5, .1, .24), (x - .08, y + .7, .045, .22)]), WOOD, .04)
    for q in (.0, .16): t.ball(x + .16 - q * 1.5, y + .2 + q * .2, .07, .15, .16, .26, a=.4, tint=WOOD, k=.01)
    t.ball(x - .02, y + .42, .035, .035, .05, .33, tint=RED, k=.004)
    for i in range(3): t.tube([(x + .14, y - .2 - i * .11, .045, .16), (x + .3, y - .28 - i * .12, .008, .1)], BONE, .008)

def arua(t):                                                 # sapo-boi + água parada
    t.ball(0, .06, .98, .5, .5, .06, tint=MOSS, k=.06)
    for s in (1, -1):
        t.ball(s * .48, .4, .32, .27, .42, .28, tint=MOSS, k=.08); t.ball(s * .5, .38, .21, .17, .28, .5, tint=FIRE, k=.01); t.hole(s * .5, .38, .035, .14, .1)
        t.tube(curve([(s * .16, .34, .06, .58), (s * .4, .57, .08, .7), (s * .66, .55, .07, .64), (s * .8, .36, .04, .5)]), MOSS, .03); t.hole(s * .12, .2, .04, .03, .14)
    skin = np.random.default_rng(6)
    for _ in range(90):
        x, y, r = skin.uniform(-1, 1), skin.uniform(-.2, .7), skin.uniform(.02, .055); q = at(t, x, y)
        if .2 < q and math.hypot(abs(x) - .5, y - .38) > .25: t.ball(x, y, r, r * .9, r * .8, float(q) - r * .1, tint=MOSS, k=.012)
    q = np.hypot(T.XX * .62, (T.YY + .16) * 1.5)
    water = T.YY < -.1 - .05 * np.cos(T.XX * 2.4)
    t.add(np.where(water, .36 + .05 * np.sin(q * 34) - (-.1 - T.YY).clip(0) * .06, -1), IRON, .02)
    t.c += (T.TINT[COAL] - t.c) * (water * (np.sin(q * 34) < -.2))[..., None] * .8
    for s in (1, -1): t.plate([(s * (.62 + .3 * math.cos(a)), -.72 + .13 * math.sin(a)) for a in np.linspace(.5, math.tau - .3, 24)], .06, .4, .03, tint=MOSS); t.cut([(s * .62, -.72), (s * .4, -.72)], .014, .05); t.cut([(s * .62, -.72), (s * .7, -.62)], .014, .05)

def bumba(t):                                                # caveira de boi + renda
    for s in (1, -1):
        t.tube(curve([(s * .28, .36, .15, .3), (s * .68, .42, .15, .34), (s * 1.04, .56, .115, .36), (s * 1.14, .84, .06, .36), (s * 1.0, 1.02, .012, .34)]), COAL, .03, 1, lambda u, side, d: .016 * np.sin(u * 46) * (u < .62))
        t.ball(s * .4, .2, .2, .09, .16, .14, a=-s * .4, tint=BONE)
    t.ball(0, .3, .45, .4, .44, .12, tint=BONE); t.ball(0, .02, .36, .4, .42, .16, tint=BONE, k=.1)
    t.tube([(0, .1, .3, .3), (0, -.4, .22, .26), (0, -.78, .24, .24)], BONE, .08); t.ball(0, -.84, .27, .17, .3, .2, tint=BONE, k=.06)
    for s in (1, -1):
        t.tube(curve([(s * .1, .24, .05, .54), (s * .28, .3, .06, .54), (s * .44, .2, .05, .42)]), BONE, .04)
        t.hole(s * .28, .1, .13, .12, .46, s * .4); t.ball(s * .27, .1, .05, .05, .08, .24, tint=RED, k=.01)
        t.hole(s * .1, -.7, .06, .17, .4, -s * .25); t.cut([(s * .2, -.05), (s * .13, -.45)], .035, .09)
    for i in range(8):                                       # a flor da renda, riscada na testa
        a = i * math.tau / 8
        t.cut([(.02 * math.cos(a), .42 + .02 * math.sin(a)), (.13 * math.cos(a + .28), .42 + .13 * math.sin(a + .28)), (.19 * math.cos(a), .42 + .19 * math.sin(a)), (.13 * math.cos(a - .28), .42 + .13 * math.sin(a - .28)), (.02 * math.cos(a), .42 + .02 * math.sin(a))], .016, .05, RED)
    for y in (-.1, -.2, -.3, -.4): t.cut([(-.09, y + .04), (0, y - .02), (.09, y + .04)], .018, .05, RED)

def besouro(t):                                              # besouro + couro e corda da zabumba
    for i in range(20):
        a, b = i * math.tau / 20, (i + .5) * math.tau / 20
        t.tube([(1.24 * math.cos(a), 1.0 * math.sin(a), .035, .08), (.86 * math.cos(b), .72 * math.sin(b), .035, .12), (1.24 * math.cos(b * 2 - a), 1.0 * math.sin(b * 2 - a), .035, .08)], RED if i % 2 else BONE, .006)
    for k, r in ((1, .06), (.68, .05)): t.tube([(1.26 * k * math.cos(a), 1.02 * k * math.sin(a), r, .1) for a in np.linspace(0, math.tau, 60)], WOOD, .01, 1, lambda s, side, d: .01 * np.sin(s * 30 + side * 4))
    for s in (1, -1):
        for p in ([(.3, .28), (.7, .5), (.92, .84)], [(.4, -.04), (.88, .04), (1.14, -.16)], [(.36, -.34), (.74, -.56), (.86, -.94)]):
            for (x0, y0), (x1, y1), r in zip(p, p[1:], (.06, .045)): t.tube([(s * x0, y0, r, .3), (s * x1, y1, r * .7, .26)], COAL, .01)
            for u in (.3, .5, .7, .9): x, y = p[1][0] + (p[2][0] - p[1][0]) * u, p[1][1] + (p[2][1] - p[1][1]) * u; t.tube([(s * x, y, .016, .28), (s * (x + .08), y - .05, .003, .26)], COAL, .003)
    t.ball(0, -.3, .5, .64, .46, .16, tint=COAL, k=.02)
    m = ((T.XX / .47) ** 2 + ((T.YY + .3) / .61) ** 2 < 1) & (T.YY < .12)
    z = np.abs(((T.YY + np.abs(((T.XX * 6) % 2) - 1) * .1) * 5.4) % 1 - .5)
    t.h -= m * (z < .1) * .025; t.c += (T.TINT[GOLD] - t.c) * (m * (z < .15))[..., None] * .9
    t.cut([(0, .14), (0, -.92)], .03, .1, COAL)
    t.ball(0, .3, .42, .24, .42, .2, tint=RED, k=.02); t.ball(0, .56, .24, .16, .3, .22, tint=COAL, k=.02)
    t.tube(curve([(0, .6, .11, .42), (.02, .84, .085, .5), (-.02, 1.02, .02, .46)]), COAL, .03)
    for s in (1, -1):
        t.ball(s * .2, .54, .06, .055, .08, .4, tint=FIRE, k=.006); t.tube(curve([(s * .14, .66, .045, .34), (s * .34, .84, .045, .34), (s * .22, 1.0, .01, .32)]), COAL, .01)
        t.ball(s * .2, .32, .09, .07, .04, .56, a=s * .4, tint=GOLD, k=.006); t.hole(s * .2, .32, .035, .035, .06)

def pirilampo(t):                                          # vaga-lume de cima, asas abrindo, a barriga acesa
    for s in (1,-1):
        for p in ([(.2,.42),(.62,.74),(.9,1.12)],[(.22,.1),(.8,.14),(1.16,-.2)],[(.2,-.2),(.72,-.5),(.98,-1.0)]):
            for (x0,y0),(x1,y1),r in zip(p,p[1:],(.055,.04)): t.tube([(s*x0,y0,r,.24),(s*x1,y1,r*.7,.22)],COAL,.01)
        t.plate(curve([(s*.12,.3),(s*.5,.1),(s*1.0,-.36),(s*1.1,-.82),(s*.82,-.96),(s*.46,-.62),(s*.16,-.1),(s*.12,.3)]),.05,.12,.03,tint=BONE)
        for i in range(5): t.tube(curve([(s*.18,.2,.014,.17),(s*(.5+i*.07),-.2-i*.03,.012,.17),(s*(1.06-i*.12),-.5-i*.1,.006,.16)]),WOOD,.004)
    for i in range(7):
        y=.12-i*.17; w=.31-abs(i-2.5)*.022-(i>4)*(i-4)*.05; t.ball(0,y,w,.13,.24,.16,tint=GOLD if i>2 else COAL,k=.012)
    for s in (1,-1):
        e=curve([(s*.03,.42),(s*.3,.42),(s*.46,.2),(s*.62,-.34),(s*.58,-.78),(s*.44,-.86),(s*.24,-.3),(s*.05,.16),(s*.03,.42)]); t.plate(e,.2,.3,.14,tint=COAL,k=.01)
        for i in range(3): t.cut(curve([(s*(.12+i*.07),.32),(s*(.3+i*.07),-.1),(s*(.42+i*.045),-.68)]),.016,.03)
        t.tube([(x,y,.018,.33) for x,y in e],GOLD,.006)
        t.tube(curve([(s*.07,.86,.032,.4),(s*.26,1.08,.028,.36),(s*.56,1.2,.012,.28)]),COAL,.01,1,lambda u,d,q:.01*np.sin(u*60))
        t.ball(s*.13,.8,.085,.075,.1,.4,tint=RED,k=.01)
    t.plate(curve([(-.36,.42),(-.34,.68),(-.16,.84),(0,.87),(.16,.84),(.34,.68),(.36,.42),(0,.36),(-.36,.42)]),.2,.32,.2,tint=GOLD,k=.01); t.ball(0,.58,.13,.17,.06,.5,tint=RED,k=.02); t.cut([(0,.82),(0,.42)],.02,.04)
    warts(t,220,(-.6,.6,-.85,.85),.006,.013,3,COAL,low=.4)

def cigarra(t):                                            # de cima, asas de vidro com as nervuras
    for s in (1,-1):
        for w,z in (([(.1,.3),(.5,.1),(.86,-.42),(.78,-.76),(.46,-.6),(.16,-.1),(.1,.3)],.08),([(.14,.5),(.6,.46),(1.1,-.02),(1.3,-.66),(1.16,-1.02),(.84,-.86),(.5,-.24),(.14,.24),(.14,.5)],.14)):
            p=curve([(s*x,y) for x,y in w]); t.plate(p,.05,z,.04,tint=BONE); t.tube([(x,y,.024,z+.03) for x,y in p],WOOD,.006)
        for x,y in ((1.24,-.5),(1.24,-.84),(1.06,-.96),(.86,-.84),(.68,-.52)): t.tube(curve([(s*.2,.42,.02,.2),(s*(x*.55+.1),y*.4+.16,.017,.2),(s*x,y,.01,.18)]),WOOD,.004)
        for a,b in (((.62,.14),(.5,-.06)),((.86,-.1),(.72,-.32)),((1.04,-.4),(.9,-.56))): t.tube([(s*a[0],a[1],.013,.2),(s*b[0],b[1],.013,.2)],WOOD,.004)
        for p in ([(.3,.62),(.6,.86),(.52,1.16)],[(.32,.4),(.74,.56),(.98,.86)]):
            for (x0,y0),(x1,y1),r in zip(p,p[1:],(.06,.045)): t.tube([(s*x0,y0,r,.2),(s*x1,y1,r*.6,.2)],MOSS,.01)
    for i in range(8): y=-.02-i*.125; w=.33-i*.026-(i>5)*(i-5)*.04; t.ball(0,y,w,.105,.26,.18,tint=COAL if i%2 else MOSS,k=.012)
    t.ball(0,.34,.4,.4,.38,.16,tint=MOSS,k=.03); t.ball(0,.72,.4,.18,.3,.2,tint=MOSS,k=.03); t.ball(0,.82,.17,.13,.2,.34,tint=MOSS,k=.03)
    for s in (1,-1):
        t.ball(s*.4,.8,.12,.11,.17,.26,tint=RED,k=.012); t.tube(curve([(s*.16,.92,.022,.3),(s*.24,1.06,.012,.26),(s*.36,1.12,.004,.22)]),COAL,.005)
        t.cut(curve([(s*.06,.6),(s*.13,.34),(s*.05,.1)]),.035,.05,COAL); t.cut(curve([(s*.2,.58),(s*.28,.36),(s*.22,.12)]),.035,.05,COAL); t.cut(curve([(s*.05,.78),(s*.2,.74),(s*.34,.66)]),.022,.04,COAL)
        t.ball(s*.07,.86,.028,.028,.04,.52,tint=RED,k=.004)
    t.ball(0,.9,.028,.028,.04,.5,tint=RED,k=.004)
    for i in range(6): t.cut(curve([(-.12,.88-i*.022),(0,.86-i*.026),(.12,.88-i*.022)]),.008,.02)
    warts(t,260,(-.4,.4,-.9,.9),.006,.014,5,MOSS,low=.34)

def baiacu(t):                                             # inchado, de frente, cheio de espinho
    for s in (1,-1):
        fin=curve([(s*.8,.1),(s*1.12,.34),(s*1.34,.22),(s*1.34,-.16),(s*1.14,-.32),(s*.8,-.14)]); t.plate([*fin,fin[0]],.08,.1,.06,tint=GOLD)
        for i in range(6): t.cut([(s*.86,.02-i*.01),(s*1.32,.22-i*.09)],.018,.04)
    t.plate(curve([(-.26,.9),(-.2,1.2),(0,1.28),(.2,1.2),(.26,.9)]),.1,.1,.06,tint=GOLD)
    for i in range(5): t.cut([((i-2)*.07,.92),((i-2)*.09,1.24)],.016,.04)
    t.ball(0,-.02,1.02,.98,.62,.06,tint=CLAY,k=.05); t.ball(0,-.34,.84,.64,.5,.2,tint=BONE,k=.2)
    r=np.random.default_rng(4)
    for i in range(5): t.cut(curve([(-.7+i*.1,.7-i*.02),(-.3+i*.12,.6+.05*(i%2)),(.1+i*.1,.72),(.4+i*.08,.6)]),.03,.025,WOOD)
    for q in (.34,.52,.7,.86,.98):
        n=round(q*30)
        for i in range(n):
            a=(i+.5*(round(q*50)%2)+r.uniform(-.2,.2))*math.tau/n; x,y=q*1.0*math.cos(a),-.02+q*.95*math.sin(a)
            if math.hypot(abs(x)-.46,y-.34)<.27 or math.hypot(x/1.3,y+.02)<.26: continue
            z=at(t,x,y); l=.05+.13*q; t.tube([(x,y,.036,z-.01),(x+l*math.cos(a),y+l*math.sin(a),.004,z+.12*(1.1-q))],BONE,.01)
    for s in (1,-1):
        eye(t,s*.46,.34,.17,.52,GOLD,(.5,.5),0,CLAY); t.ball(s*.42,.39,.03,.03,.03,.64,tint=BONE,k=.002); t.hole(s*.13,.24,.03,.025,.1)
        t.tube(curve([(s*.24,.42,.03,.56),(s*.44,.58,.05,.6),(s*.68,.42,.03,.5)]),CLAY,.02)
    t.ball(0,-.02,.27,.2,.2,.56,tint=CLAY,k=.05); t.tube(curve([(-.18,-.0,.05,.68),(0,.09,.06,.72),(.18,0,.05,.68),(.12,-.12,.05,.68),(0,-.16,.055,.7),(-.12,-.12,.05,.68),(-.18,0,.05,.68)]),RED,.02); t.hole(0,-.03,.12,.07,.16)
    for s in (1,-1): t.tube([(s*.04,.04,.038,.66),(s*.038,-.04,.03,.66)],BONE,.004); t.tube([(s*.035,-.11,.034,.64),(s*.033,-.06,.026,.64)],BONE,.004)

def buzio(t):                                              # búzio de soprar, em pé, com a boca virada para cá
    for i,(y,w,r) in enumerate(((1.2,.05,.06),(1.08,.1,.085),(.94,.17,.105),(.78,.27,.125),(.59,.4,.15),(.36,.6,.19))):
        t.tube(curve([(-w,y-w*.16,r*.7,.1),(-w*.4,y,r,.2),(w*.4,y+w*.1,r,.2),(w,y+w*.1,r*.7,.1)]),CLAY if i%2 else BONE,.02,1.3,lambda u,d,q:.012*np.sin(d*14))
        if i>1:
            for j in range(-2,3): x=j*w*.42; t.ball(x,y+w*.05-abs(j)*.01+r*.2,.05+w*.07,.05+w*.06,.1,.28+r*.6-abs(j)*.05,tint=BONE,k=.02)
    t.plate(curve([(-.74,.26),(-.6,.42),(0,.4),(.62,.44),(1.0,.3),(1.12,-.06),(.98,-.5),(.6,-.86),(.2,-1.14),(-.06,-1.2),(-.3,-.86),(-.6,-.36),(-.74,.26)]),.46,.06,.5,tint=BONE,k=.03)
    X,Y=T.XX,T.YY
    for i in range(9): t.cut(curve([(-.7+i*.02,.2-i*.1),(-.34+i*.03,.12-i*.11),(.04+i*.02,.14-i*.12)]),.026,.03,CLAY if i%2 else None)
    for j in range(5): x=-.62+j*.3; t.ball(x,.3+.02*(j%2),.12,.1,.16,.34+.07*(j in(1,2,3)),tint=CLAY,k=.03)
    lip=curve([(.24,.28),(.62,.36),(.96,.2),(1.02,-.1),(.86,-.46),(.5,-.8),(.14,-1.06),(.04,-1.0),(.2,-.62),(.12,-.2),(.24,.28)]); m,d=t.within(lip); d=(d/.26).clip(0,1); t.h=np.where(m,t.h*(1-d)+(.34-.22*d)*d,t.h); t.c+=(T.TINT[RED]*1.1-t.c)*(np.sqrt(d)*.9)[...,None]
    t.tube([(x,y,.05,.44) for x,y in lip],CLAY,.03)
    for i in range(8): u=i/7; t.cut(curve([(.94-.34*u,.12-.72*u),(.74-.24*u,.06-.68*u)]),.022,.03)

def cabras(t):                                             # dois bodes, um em cima e o outro embaixo, como em carta de baralho
    chibarro(t); k=.66; H,W=T.H,T.W; X,Y=T.XX,T.YY; h,c=t.h.copy(),t.c.copy(); oh=np.zeros_like(h); oc=c*0+T.TINT[COAL]
    for s in (1,-1):
        x,y=s*X/k,(s*(Y-.1)-.0)/k-.52; on=(y>-.72-.0*x); i=np.clip(H*CY-y*T.R,0,H-1).astype(int); j=np.clip(W/2+x*T.R,0,W-1).astype(int); v=np.where(on&(np.abs(x)<1.37),h[i,j]*k,0); m=(v>oh)&(s*(Y-.1)>-.0)
        oh=np.where(m,v,oh); oc=np.where(m[...,None],c[i,j],oc)
    t.h,t.c=oh.astype(np.float32),oc
    t.tube([(-1.5,.1,.05,.24),(1.5,.1,.05,.24)],RED,.01,1,lambda u,d,q:.012*np.sin(u*60+d*3))

EYES=dict(cascavel=[(.03,.45),(-.31,.45)])                 # olho acendido por cima, no estilo psicodélico
# figura -> escultura, nome na prancha e o que o cartaz grita
FIG=dict(cururu=(cururu,"Rhinella\n jimi","OLHA O SAPO"),urubu=(urubu,"Coragyps\n atratus","CARNIÇA"),guaiamum=(guaiamum,"Cardisoma\n guanhumi","DO MANGUE"),lacrau=(lacrau,"Tityus\n stigmurus","NÃO PISE"),chibarro=(chibarro,"Capra\n hircus","BODE SOLTO"),
         cascavel=(cascavel,"Crotalus\n durissus","CHOCALHO"),morcego=(morcego,"Phyllosto-\nmidae","RASGA NOITE"),zebu=(zebu,"Bos\n indicus","BOI BRABO"),coruja=(mortalha,"Tyto\n furcata","MAU AGOURO"),besouro=(besouro,"Scarabaei-\ndae","CASCA DURA"),
         aranha=(rendeira,"Lasiodora\n parahybana","TECE E ESPERA"),louva=(louva,"Mantodea","REZE"),tatu=(tatu,"Tolypeutes\n tricinctus","CAVA FUNDO"),arua=(arua,"Anura","COAXA"),boi=(bumba,"Bos\n indicus","BOI BRABO"),
         pirilampo=(pirilampo,"Lampyridae","ACENDE"),cigarra=(cigarra,"Cicadidae","CANTA ATÉ RACHAR"),baiacu=(baiacu,"Sphoeroides\n testudineus","SOPRO FORTE"),buzio=(buzio,"Strombidae","TOCA O BÚZIO"),cabras=(cabras,"Capra\n hircus","DOIS CABRAS"))
