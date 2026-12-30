import sys, math, inspect, re
sys.path.insert(0,__file__.rsplit('/',2)[0])
import numpy as np, talha as T
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from vida_art import carve, shape, N, BONE, line
W,H=1100,1900; R=W/2.75; CY=.555
T.W,T.H,T.R=W,H,R
yy,xx=np.mgrid[0:H,0:W].astype(np.float32); X=(xx-W/2)/R; Y=(H*CY-yy)/R
T.XX,T.YY=X,Y
import bichos as B
NOME=sys.argv[1]; t=T.Talha(5,T.COAL,.85); t.h=np.zeros((H,W),np.float32); B.FIG[NOME][0](t); t.h=np.maximum(t.h,0)
h=t.h; g=T.gaussian_filter; nz=T.noise
M=np.clip((h-.03)/.03,0,1)
def normal(a,k=.8):
    gy,gx=np.gradient(a*R); n=np.dstack([-gx,-gy,np.full_like(gx,k)]); return n/np.linalg.norm(n,axis=2,keepdims=True)
def lam(n,l): l=np.array(l,float); return (n@(l/np.linalg.norm(l))).clip(0)
hs=g(h,1.6); n=normal(hs); ao=1-sum(((g(hs,s)-hs)*w).clip(0,.5) for s,w in ((6,5),(20,2.4)))
L=(lam(n,(-.5,-.6,.62))*1.1+.06)*ao.clip(.1,1)                 # tom, sem cor
red=np.clip(1-np.abs(t.c-T.TINT[T.RED]).sum(2)/90,0,1)*M; horn=np.clip(1-np.abs(t.c-T.TINT[T.COAL]).sum(2)/40,0,1)*M
L=L*(1-.45*horn)
gy,gx=np.gradient(g(h,1.2)*R); edge=np.clip((np.hypot(gx,gy)-2.2)/1.2,0,1)
edge=np.maximum(edge,(t.c.sum(2)<45)*M).astype(np.float32); rim=np.clip(g((M>.5).astype(np.float32),5)*2,0,1)               # contorno por fora
# distância até a silhueta, por passos (aproxima)
def dist(mask,step=8,n=150):
    small=np.asarray(Image.fromarray((mask*255).astype(np.uint8)).resize((W//5,H//5)))>127
    pts=np.argwhere(small&~(np.roll(small,1,0)&np.roll(small,-1,0)&np.roll(small,1,1)&np.roll(small,-1,1))); q=np.argwhere(np.ones((H//5,W//5),bool)).astype(np.float32)
    d=np.full(len(q),1e9,np.float32)
    for k in range(0,len(pts),40): d=np.minimum(d,((q[:,None]-pts[None,k:k+40])**2).sum(2).min(1))
    return np.asarray(Image.fromarray(np.sqrt(d).reshape(H//5,W//5)).resize((W,H),Image.Resampling.BICUBIC))*5/R
D=dist(M>.5)
rgb=lambda *c: np.array(c,np.float32)
mix=lambda a,b,k: a+(b-a)*np.clip(k,0,1)[...,None]
tri=lambda u: np.abs((u%1)-.5)*2
flat=lambda c: np.ones((H,W,3),np.float32)*rgb(*c)
ang=np.arctan2(Y,X)
def soft(a,w): return np.clip(a/w+.5,0,1)

def xilo():
    paper=flat((226,206,164))*(1+nz(1,40)*.03+nz(2,1.5)*.025)[...,None]
    ray=tri(ang*18/math.tau*1+.25+nz(3,25)*.03); q=np.hypot(X,Y)
    bg=soft(ray-(.34+.22*np.clip(q-1,0,1.6)),.05)                # raios talhados
    sun=soft(1.18-q+nz(4,20)*.01,.01)
    line_=tri(Y*24+h*26+nz(5,30)*.12)                         # o buril acompanha o volume
    ink=soft(line_-(L*1.5-.16),.12)
    ink=np.maximum(ink,edge*.95); white=M
    k=np.where(white>.5,ink,1-bg*(1-sun)); k=np.maximum(k,(rim>.3)*(M<.5)*1.)
    k*=1-np.clip((nz(6,1.6)+nz(7,14)*.6-2.),0,1)*.9
    out=mix(paper,flat((150,26,18)),sun*(M<.5)*(rim<.3)*(.92+nz(8,3)*.05))
    k=np.where((sun>.5)&(M<.5)&(rim<.3),soft(tri(q*13+nz(9,20)*.04)-.78,.08),k)
    out=mix(out,flat((26,18,16)),k); return mix(out,flat((150,26,18)),red*.95)
def couro():
    r=np.random.default_rng(3); peb=np.clip(nz(11,4.5),-1.5,1.5)
    orn=np.exp(-((tri(D*3.2)-.5)/.1)**2)*(D>.12)*(D<1.0)*.0
    vine=(M<.5)*np.exp(-(np.abs(np.sin(X*7+np.sin(Y*5)*1.2)*np.cos(Y*6+np.sin(X*4)))-.42)**2/.004)*(D>.14)
    a=np.minimum(h,.75)*.42+vine*.035-peb*.012*(M<.5)*(1-vine)-np.exp(-(D/.03)**2)*.05*(M<.5)-edge*.01
    nn=normal(g(a+nz(12,1.4)*.0012+nz(13,60)*.01,1.2)); dif=lam(nn,(-.5,-.6,.7)); sp=lam(nn,(-.28,-.34,.9))**24
    base=mix(flat((60,30,18)),flat((148,84,42)),np.clip(M*.9+vine*.55+nz(14,30)*.05,0,1)); base=mix(base,flat((52,24,18)),horn*.75); base=mix(base,flat((122,24,18)),red)
    base*=(1+nz(15,10)*.05)[...,None]; o=base*(dif*1.35+.12)[...,None]*(1-((g(a,7)-a)*9).clip(0,.6))[...,None]+sp[...,None]*rgb(120,96,70)*.7
    im=Image.fromarray(o.clip(0,255).astype(np.uint8)); d=ImageDraw.Draw(im)      # costura
    m=54; path=[(x,m) for x in range(m+20,W-m-10,40)]+[(W-m,y) for y in range(m+20,H-m-10,40)]+[(x,H-m) for x in range(W-m-20,m+10,-40)]+[(m,y) for y in range(H-m-20,m+10,-40)]
    for x,y in path:
        v=y>m and y<H-m; dx,dy=(3,13) if v else (13,3)
        d.ellipse((x-dx-6,y-dy-6,x+dx+6,y+dy+6),fill=(26,12,8)); d.rounded_rectangle((x-dx-2,y-dy-2,x+dx+2,y+dy+2),5,fill=(214,184,128)); d.line((x-dx,y-dy,x+dx-1,y+dy-6 if v else y-dy),fill=(246,226,180),width=2)
    return np.asarray(im).astype(np.float32)
def metal():
    br=g(np.random.default_rng(5).standard_normal((H,W)).astype(np.float32),(.6,60)); br/=br.std()
    sheen=.62+.3*np.exp(-((X*.6+Y*.35-.35)/.5)**2)+.16*np.exp(-((X*.6+Y*.35+1.1)/.4)**2)
    o=flat((196,158,92))*(sheen+br*.035)[...,None]
    a=tri(Y*33+h*36+X*4); b=tri(X*33-h*30+Y*5)
    ink=np.maximum(soft(a-(L*1.7-.1),.16),soft(b-(L*2.6+.05),.16))*M
    gui=np.zeros((H,W),np.float32)
    for k,(cx,cy) in enumerate(((0,0),)):
        q=np.hypot(X,Y*.9); gui=np.maximum(gui,soft(tri(q*9+.35*np.sin(ang*16+q*3))-.86,.1)); gui=np.maximum(gui,soft(tri(q*9-.35*np.sin(ang*16-q*3))-.86,.1))
    ink=np.maximum(ink,gui*(M<.5)*(rim<.3)); ink=np.maximum(ink,edge); ink=np.maximum(ink,(rim>.35)*(M<.5)*1.)
    pat=np.clip(nz(21,28)*.5+nz(22,6)*.3+np.clip(np.maximum(np.abs(X)-1.1,np.abs((yy/H-.5)*2)-.86)*3,0,1)-.35,0,1)
    o=mix(o,flat((58,118,100))*(1+nz(23,3)*.1)[...,None],pat*.75); o=mix(o,flat((34,22,14)),ink*.93)
    lit=np.roll(ink,(-2,-2),(0,1)); o+=(np.clip(ink-lit,-1,0)*-1)[...,None]*50
    return mix(o,flat((140,30,20)),red*.7)
def psico():
    pal=[(236,64,122),(250,150,30),(252,214,70),(60,176,150),(74,48,140),(28,16,60)]
    wx=.16*np.sin(Y*3.1+1)+.09*np.sin(X*6-Y*2); wy=.18*np.sin(X*3.3)+.08*np.sin(Y*7+X*3)
    def warp(a,k=1):
        u=np.clip(xx+wx*k*R,0,W-1).astype(int); v=np.clip(yy+wy*k*R,0,H-1).astype(int); return a[v,u]
    d=warp(D,1.)*np.where(M>.5,0,1)+D*.4; band=d*6.6+.35*np.sin(ang*5+d*2)
    k=np.floor(band).astype(int); o=np.array(pal,np.float32)[k%6]; o=mix(o,flat((24,12,40)),soft(tri(band+.5)-.9,.05))
    # derretendo
    Lp=L+nz(31,14)*.03; tone=np.digitize(Lp,[.24,.46,.72,.95]); sk=np.array([(52,20,96),(206,40,110),(250,130,40),(254,216,96),(255,246,206)],np.float32)[tone]
    hr=np.array([(24,12,40),(38,96,130),(56,176,156),(150,226,170),(236,250,206)],np.float32)[np.digitize(Lp*1.6,[.24,.46,.72,.95])]
    s=mix(sk,hr,(horn>.5)*1.); o=np.where((M>.5)[...,None],s,o)
    o=mix(o,flat((24,12,40)),np.maximum(edge,(rim>.25)*(M<.5)));
    for ex,ey in B.EYES.get(NOME,[]):
        q=np.hypot(X-ex,Y-ey); o=mix(o,flat((250,240,120)),soft(.055-q,.01)*(np.abs(X-ex)>.01))
    return o*(1+nz(33,1.2)*.035-np.clip(nz(34,2)+nz(35,20)*.7-2.3,0,1)*.4)[...,None]
def azulejo():
    s=W/3; gx_=(xx%s)/s-.5; gy_=((yy-H*CY+s*1.5)%s)/s-.5; ix=np.floor(xx/s).astype(int); iy=np.floor((yy-H*CY+s*1.5)/s).astype(int)
    tint=np.random.default_rng(8).uniform(-.05,.04,(40,12))[iy%40,ix%12]
    o=flat((232,232,220))*(1+tint+nz(41,50)*.02)[...,None]
    brush=nz(42,3,12)*.05+nz(43,30)*.05
    dens=np.clip(1.02-L*1.25+brush,0,1)*M; dens=np.where(M>.5,np.round(dens*4)/4*.6+dens*.4,0)
    q=np.hypot(X,Y); petal=np.zeros((H,W),np.float32)          # cercadura e ramos
    cx,cy=np.abs(gx_),np.abs(gy_); rr=np.hypot(.5-cx,.5-cy); aa=np.arctan2(.5-cy,.5-cx)
    corner=np.maximum(soft(.018-np.abs(rr-.27-.03*np.cos(aa*8)),.012),np.maximum(soft(.012-np.abs(rr-.36),.01),soft(.13+.06*np.cos(aa*8)-rr,.012)*.85))
    vol=soft(.012-np.abs(np.hypot(cx-.2,cy-.0)-.11-.02*np.sin(np.arctan2(cy,cx-.2)*3)),.012)
    pat=np.maximum(corner,vol*.8)*(M<.5)*np.clip((D-.08)*14,0,1)
    dens=np.maximum(dens,pat*(.8+brush*2)); dens=np.maximum(dens,np.maximum(edge,(rim>.4)*(M<.5))*(.92+brush))
    halo=np.exp(-(D/.12)**2)*(M<.5)*.35; dens=np.maximum(dens,halo+brush*.3)
    o=mix(mix(o,flat((96,140,200)),dens*1.7),flat((18,40,112)),(dens-.42)*1.6)
    rnd=np.random.default_rng(9); a=np.full((H//2,W//2),9.,np.float32); b=a.copy()              # craquelado
    ux,uy=X[::2,::2]+nz(44,8)[::2,::2]*.01,Y[::2,::2]+nz(45,8)[::2,::2]*.01
    for _ in range(330):
        px,py=rnd.uniform(-1.5,1.5),rnd.uniform(-2.3,2.8); d=np.hypot(ux-px,uy-py); b=np.where(d<a,a,np.minimum(b,d)); a=np.minimum(a,d)
    cr=np.asarray(Image.fromarray(np.clip(1-(b-a)/.007,0,1)).resize((W,H))); o=mix(o,flat((116,96,70)),cr*.5)
    e=np.maximum(np.abs(gx_),np.abs(gy_)); bump=np.clip((.5-e)/.03,0,1); gr=(e>.487)
    broke=((np.hypot(xx-W*.985,yy-H*.79)+nz(46,10)*14)<150)|((np.hypot(xx-W*.02,yy-H*.33)+nz(47,10)*14)<105)
    nn=normal(np.sqrt(bump)*.045*(~broke)+nz(48,40)*.004,.8); o=o*(.55+.62*lam(nn,(-.5,-.6,.7)))[...,None]+(lam(nn,(-.2,-.3,.93))**60)[...,None]*70
    o=np.where(gr[...,None],flat((112,100,84))*(1+nz(49,2)*.1)[...,None],o); return np.where(broke[...,None],flat((150,128,100))*(.8+nz(50,3)*.09+nz(51,12)*.08)[...,None],o)
def rupestre():
    rel=nz(61,60)*.05+nz(62,18)*.016+nz(63,5)*.006+nz(64,1.6)*.0025; ck=np.zeros((H,W),np.float32)
    rock=flat((186,142,96))*(1+nz(65,80)*.08)[...,None]; rock=mix(rock,flat((214,186,146)),np.clip(nz(66,45)*.5,0,1)); rock=mix(rock,flat((120,72,48)),np.clip(nz(67,26,70)*.5-.35,0,1))
    im=Image.new('L',(W,H)); d=ImageDraw.Draw(im); P=lambda x,y:(W/2+x*R,H*CY-y*R)
    def pl(pts,f=255): d.polygon([P(*p) for p in pts],fill=f)
    def ln(pts,w,f=255):
        d.line([P(*p) for p in pts],fill=f,width=round(w*R),joint='curve')
        for x,y in (pts[0],pts[-1]): a,b=P(x,y); d.ellipse((a-w*R/2,b-w*R/2,a+w*R/2,b+w*R/2),fill=f)
    C=T.curve
    def bull(ox,oy,k,fl=1):
        Q=lambda l:[(ox+fl*x*k,oy+y*k) for x,y in l]
        pl(Q(C([(-1.05,.1),(-.8,.42),(-.2,.36),(.3,.52),(.66,.4),(.8,.2),(.7,-.05),(.3,-.2),(-.3,-.26),(-.85,-.2),(-1.05,.1)])))
        pl(Q(C([(.62,.4),(.86,.42),(1.14,.16),(1.1,.04),(.9,.06),(.68,.02),(.62,.4)])))
        for a in ([(.8,.36),(.86,.66),(1.06,.84)],[(.72,.38),(.66,.72),(.8,.96)]): ln(Q(C(a)),.055*k)
        for a in ([(-.86,0),(-.92,-.46),(-.8,-.8)],[(-.6,-.1),(-.56,-.5),(-.66,-.82)],[(.44,-.1),(.4,-.5),(.5,-.82)],[(.62,0),(.7,-.42),(.62,-.8)]): ln(Q(C(a)),.09*k)
        ln(Q(C([(-1.02,.2),(-1.22,-.02),(-1.18,-.4)])),.04*k)
        for i in range(8): x=-.86+i*.19; ln(Q([(x,.26),(x+.09,.02),(x,-.16)]),.034*k,0)                 # o corpo riscado
        ln(Q([(-.92,.05),(.62,.12)]),.03*k,0); a,b=P(*Q([(.86,.25)])[0]); d.ellipse((a-.04*k*R,b-.04*k*R,a+.04*k*R,b+.04*k*R),fill=0)
    bull(0,.02,1.1)
    def man(x,y,k,arm):
        a,b=P(x,y+.3*k); d.ellipse((a-.07*k*R,b-.08*k*R,a+.07*k*R,b+.08*k*R),fill=255); ln([(x,y+.22*k),(x,y-.1*k)],.075*k)
        ln([(x,y-.08*k),(x-.13*k,y-.26*k),(x-.1*k,y-.46*k)],.05*k); ln([(x,y-.08*k),(x+.14*k,y-.24*k),(x+.2*k,y-.44*k)],.05*k)
        ln([(x,y+.14*k),(x+arm*.2*k,y+.24*k),(x+arm*.36*k,y+.16*k)],.042*k); ln([(x,y+.12*k),(x-arm*.18*k,y),(x-arm*.3*k,y+.1*k)],.042*k); ln([(x+arm*.36*k,y+.52*k),(x+arm*.36*k,y-.2*k)],.022*k)
    for i,x in enumerate((-1.0,-.62,-.24,.14,.52,.96)): man(x,-1.42+.04*(i%2),.62,1 if i%2 else -1)
    man(-.98,1.36,.8,1); man(-.5,1.5,.66,1); bull(.62,1.36,.4,-1)
    for i in range(7):                                       # contagem e grafismo
        ln([(-.3+i*.1,1.02),(-.3+i*.1,1.13)],.03)
    m=np.asarray(im).astype(np.float32)/255; m=g(np.roll(m,0),2.0); m=soft(m-.5+nz(68,4)*.09+nz(69,1.6)*.05,.25); m*=np.clip(1.12-np.clip(nz(70,9)*.6+nz(71,2)*.5-.85,0,1)*1.2+nz(72,30)*.08,0,1)
    o=mix(rock,flat((126,34,20))*(1+nz(73,14)*.1)[...,None],m*.9); nn=normal(g(rel-.012*m*0,1)); return o*(.25+1.0*lam(nn,(-.55,-.5,.66)))[...,None]*(1-((g(rel,20)-rel)*6).clip(0,.45))[...,None]
def lambe():
    o=flat((26,25,27))*(1+nz(81,3)*.08+nz(82,40)*.12)[...,None]
    sp=soft(np.hypot(X,Y*.9)-0,1)*0; spray=np.exp(-((np.hypot(X/1.1,(Y-.15))/.98)**6))*(1+nz(83,1.5)*.12); drip=np.zeros((H,W),np.float32)
    for x,w,l in ((-.7,.02,1.5),(-.3,.016,1.95),(.24,.022,1.7),(.62,.016,1.35)): drip=np.maximum(drip,soft(w*(1-.3*(-Y/l).clip(0,1))-np.abs(X-x),.008)*(Y<-.3)*(Y>-l))
    o=mix(o,flat((238,34,112)),np.maximum(spray,drip)*.96)
    tear=lambda y0,s: y0+nz(s,40)[0][None]*.035+nz(s+1,6)[0][None]*.012
    c,s=math.cos(.05),math.sin(.05); u,v=X*c+Y*s,Y*c-X*s
    for (x0,x1,y0,y1,sd,col) in ((-1.22,1.2,-1.3,1.4,85,(228,220,200)),):
        dx=np.minimum(u-x0+nz(sd,18)*.012,x1-u+nz(sd+1,18)*.012); dy=np.minimum(v-y0+nz(sd+2,18)*.014,y1-v+nz(sd+3,18)*.014); e=np.minimum(dx,dy)
        o*=(1-.5*np.exp(-(np.minimum(e+.03,0)/.03)**2)*(e<0))[...,None]; o=mix(o,flat((250,246,236)),soft(e,.006)); inn=soft(e-.02-nz(sd+4,7)*.008,.008)
        o=mix(o,flat(col)*(1+nz(88,60)*.05)[...,None],inn)
    p=.026; a=.6; gu,gv=(X*math.cos(a)+Y*math.sin(a))/p,(Y*math.cos(a)-X*math.sin(a))/p; cell=np.hypot(gu%1-.5,gv%1-.5)
    tone=np.where(M>.5,np.clip((L-.32)*1.7+.2,0,1),np.clip(.96-np.exp(-(D/.3)**2)*.55,0,1)); dots=soft(np.sqrt((1-tone)*.62)-cell,.16)
    k=np.maximum(dots,np.maximum(edge,(rim>.4)*(M<.5))); k=np.maximum(k,soft(.2-tone,.08)); k*=np.clip(1-np.clip(nz(89,2)*.5+nz(90,40,3)*.6-1.25,0,1),0,1)
    o=mix(o,flat((20,18,20)),k*inn)
    st=lambda pts: pts
    im=Image.new('L',(W,H)); d=ImageDraw.Draw(im); P=lambda x,y:(W/2+x*R,H*CY-y*R)
    d.polygon([P(*q) for q in ((-1.3,-.94),(1.34,-.8),(1.34,-1.08),(-1.3,-1.22))],fill=255)          # tarja nos olhos
    F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',92); tx=Image.new('L',(W,130)); ImageDraw.Draw(tx).text((W/2,62),'RASGA NOITE',font=F,fill=255,anchor='mm'); tx=tx.rotate(2.6,resample=3,expand=True); im.paste(0,(0,0),Image.new('L',(W,H))); im.paste(0,(W//2-tx.width//2,int(H*CY+1.01*R-tx.height/2)),tx)
    m=np.asarray(im)/255.; m=m*np.clip(1-np.clip(nz(91,2)*.5+nz(92,3)*.3-1.2,0,1),0,1); return mix(o,flat((246,214,20)),m*.97)
def talhado():
    b=T.Talha(5); m=t.h<.02; t.h=np.where(m,b.h,t.h); t.c=np.where(m[...,None],b.c,t.c); t.glow=np.zeros((H,W),np.float32); return np.asarray(t.light()).astype(np.float32)

def cells(size,seed,jit=.42):                              # cacos: dist. ao 1o e 2o ponto, número e centro
    r=np.random.default_rng(seed); nx,ny=int(2.8/size)+4,int(5/size)+4; ox,oy=-1.4-2*size,-2.2-2*size; J=r.uniform(-jit,jit,(ny,nx,2)).astype(np.float32)
    ix=np.floor((X-ox)/size).astype(int); iy=np.floor((Y-oy)/size).astype(int); a=np.full((H,W),9.,np.float32); b=a.copy(); k=np.zeros((H,W),int); cx,cy=a.copy(),a.copy()
    for dx in(-1,0,1):
        for dy in(-1,0,1):
            u,v=(ix+dx).clip(0,nx-1),(iy+dy).clip(0,ny-1); px_,py_=ox+(u+.5+J[v,u,0])*size,oy+(v+.5+J[v,u,1])*size; d=np.hypot(X-px_,Y-py_); m=d<a
            b=np.where(m,a,np.minimum(b,d)); a=np.where(m,d,a); k=np.where(m,v*nx+u,k); cx=np.where(m,px_,cx); cy=np.where(m,py_,cy)
    return a,b,k,cx,cy
def pick(a,cx,cy): return a[np.clip(H*CY-cy*R,0,H-1).astype(int),np.clip(W/2+cx*R,0,W-1).astype(int)]
P=lambda *c: np.array(c,np.float32)
Ls=g(L,5)
def tones(l,pal,cuts): return pal[np.digitize(l,cuts)]
def label(txt,size,x,y,font='DejaVuSans-Bold',rot=0):
    im=Image.new('L',(W,H)); ImageDraw.Draw(im).text((x,y),txt,font=ImageFont.truetype(f'/usr/share/fonts/truetype/dejavu/{font}.ttf',size),fill=255,anchor='mm'); return np.asarray(im.rotate(rot,resample=3,center=(x,y)))/255.
def linhas():
    im=Image.new('RGB',(W,H),(10,9,12)); d=ImageDraw.Draw(im); q=np.arange(0,W,3); r=np.random.default_rng(4); hh=g(hs,2.2)
    for y in range(40,H+200,15):
        yy_=min(y,H-1); u=(q-W/2)/R; env=np.exp(-(u/1.05)**4); w=np.convolve(r.standard_normal(len(q)+20),np.hanning(11),'same')[10:10+len(q)]*2.6*env
        a=hh[yy_,q]*175; z=y-a-w*(a<4)*(1+.0*u)-3; pts=list(zip(q.tolist(),z.tolist()))
        d.polygon([*pts,(W,H+400),(0,H+400)],fill=(10,9,12))
        for i in range(len(pts)-1):
            k=min(1,a[i]/110); d.line([pts[i],pts[i+1]],fill=(int(236-k*2),int(228-k*130),int(208-k*170)),width=4)
    return np.asarray(im).astype(np.float32)
def opart():
    inn=soft(tri(X*15+hs*9)-.5,.12); q=np.hypot(X,Y); out_=soft(tri(q*9+ang*4/math.tau+.12*np.sin(ang*6))-.5,.1); k=np.where(M>.5,inn,out_); k=np.maximum(k*(rim<.4),0) if 0 else k
    k=np.where((M<.5)&(rim>.25),0,k); k=np.maximum(k,edge*M); o=mix(flat((240,236,224)),flat((14,12,16)),k); return mix(o,flat((214,24,30)),red)
def vitral():
    a,b,k,cx,cy=cells(.2,3); r=np.random.default_rng(5); warm=P((150,20,24),(204,70,20),(232,140,30),(248,206,90),(255,240,190)); cold=P((14,40,96),(20,84,140),(16,110,104),(60,30,110),(10,64,70))
    j=r.integers(0,5,k.max()+1)[k]; t_=pick(Ls,cx,cy); f=tones(t_+r.uniform(-.1,.1,k.max()+1)[k],warm,[.15,.35,.6,.9]); f=np.where((horn>.5)[...,None],tones(t_,P((40,16,50),(90,30,90),(150,60,120),(210,120,150)),[.12,.25,.4]),f)
    lead=np.maximum(soft(.022-(b-a),.012),np.maximum((rim>.12)*(M<.5)*1.,edge*M)); lead=np.maximum(lead,soft(tri(X/1.1+.5)-.975,.01)*0); s=1-g(lead,3); 
    glow=1.18-.5*np.hypot(X/1.6,(Y-.2)/2.6)+nz(6,16)*.05+nz(7,3,40)*.05; o=np.where((M>.5)[...,None],f,cold[j])*(glow*(.75+.35*np.sin(k*2.4)*.3+.25*s))[...,None]; o+=(np.clip(nz(8,5)-2,0,1)*70)[...,None]
    nn=normal(g(lead,3)*.05,.8); return mix(o,flat((66,64,70))*(.2+1.3*lam(nn,(-.5,-.6,.6)))[...,None],lead)
def cacos():
    a,b,k,cx,cy=cells(.056,3,.38); r=np.random.default_rng(8); v=r.uniform(-1,1,(k.max()+1,3)); t_=pick(Ls,cx,cy); mm=pick(M,cx,cy)>.5; hc=pick(horn,cx,cy)>.5; q=np.hypot(cx,cy)
    fig=tones(t_+v[k,0]*.09,P((96,14,22),(176,34,30),(224,84,40),(244,160,70),(252,226,160)),[.16,.36,.6,.9]); fig=np.where(hc[...,None],tones(t_,P((30,24,34),(70,60,80),(130,120,140)),[.15,.35]),fig)
    bgp=P((24,96,130),(40,140,150),(150,200,196),(18,60,100),(30,78,120)); bi=np.floor(q*4+np.arctan2(cy,cx)*3/math.tau*2+v[k,1]*.35).astype(int)%5; o=np.where(mm[...,None],fig,bgp[bi])
    pat=soft(tri(np.where(k%3==0,(X*np.cos(k)+Y*np.sin(k))*22,.0))-.7,.1)*(k%5==0)*(~mm); o=mix(o,flat((30,60,130)),pat*.8)
    gr=np.maximum(soft(.012-(b-a),.007),np.maximum(edge*M,(rim>.35)*(M<.5))); o*=(1-.45*np.exp(-(D/.1)**2)*(M<.5))[...,None]; nn=normal(np.minimum((b-a),.03)*.9+(X-cx)*v[k,1]*.14+(Y-cy)*v[k,2]*.14,.8); o=o*(.35+.95*lam(nn,(-.5,-.6,.65)))[...,None]*(1+v[k,2]*.1)[...,None]+(lam(nn,(-.3,-.36,.88))**40*90)[...,None]
    return mix(o,flat((70,60,54))*(1+nz(9,2)*.12)[...,None],gr)
def areia():
    r=np.random.default_rng(3); jx=np.clip(xx+r.normal(0,2.2,(H,W)),0,W-1).astype(int); jy=np.clip(yy+r.normal(0,2.2,(H,W)),0,H-1).astype(int); S_=lambda a:a[jy,jx]
    pal=P((224,190,130),(176,72,40),(244,232,206),(96,40,72),(226,140,60),(44,104,116),(120,44,30),(238,206,150)); ph=Y*3.4+.32*np.sin(X*3+Y*2)+.16*np.sin(X*8.5-Y*3)+.5*np.exp(-(D/.35)**2); o=pal[S_(np.floor(ph).astype(int)%8)]
    zz=S_(soft(.05-np.abs((ph%1)-.5-.16*(tri(X*7)-.5)),.02)); o=mix(o,pal[S_((np.floor(ph).astype(int)+3)%8)],zz)
    f=tones(S_(Ls),P((34,20,22),(104,44,28),(178,92,44),(228,168,98),(250,236,206)),[.12,.32,.56,.86]); m=S_(M)>.5; o=np.where(m[...,None],f,o); o=mix(o,flat((34,20,22)),S_(np.maximum(edge*M,(rim>.3)*(M<.5)))*.9)
    o*=(1+r.normal(0,.13,(H,W))+nz(4,1.3)*.08)[...,None]; o=mix(o,flat((250,246,236)),(r.random((H,W))>.985)*.5)
    gl=np.exp(-((X+1.02)/.07)**2)*.34+np.exp(-((X-1.16)/.03)**2)*.3+.0; e=np.clip((np.abs(X)-1.0)/.38,0,1)**2; return o*(1-e*.55)[...,None]+(gl*(1+0*Y))[...,None]*P(210,226,220)[None]
def ponto():
    c=15; ix,iy=(xx//c).astype(int),(yy//c).astype(int); sx,sy=np.minimum(ix*c+c//2,W-1),np.minimum(iy*c+c//2,H-1); u,v=(xx%c)/c-.5,(yy%c)/c-.5
    nxc=W//c; mm=np.abs(ix-nxc//2); S_=lambda a:a[sy,sx]; o=flat((222,208,178))*(1+.07*np.sin(xx*1.4)*1+.07*np.sin(yy*1.4)+nz(3,2)*.03)[...,None]
    f=tones(S_(Ls),P((52,22,20),(122,46,30),(186,94,46),(230,170,96),(250,234,200)),[.14,.32,.54,.82]); f=np.where((S_(horn)>.5)[...,None],tones(S_(Ls),P((20,20,34),(48,56,84),(104,116,140)),[.12,.28]),f); on=S_(M)>.5; col=np.where(S_(red)[...,None]>.5,P(190,20,30),f)
    e=S_(edge*M)>.5; col=np.where(e[...,None],P(34,16,18),col)
    q=mm+(iy%18-9).__abs__(); q2=((mm%18)-9).__abs__()+((iy%18)-9).__abs__(); st=(q2==9)|(q2==5)|((q2<=1)); far=S_(D)>.1; bcol=np.where((q2==9)[...,None],P(170,24,34),np.where((q2==5)[...,None],P(24,70,110),P(206,140,40))); use=on|(st&far); col=np.where(on[...,None],col,bcol)
    d1,d2=np.abs(u-v)/1.41,np.abs(u+v)/1.41; ins=np.maximum(np.abs(u),np.abs(v))<.5; t1=soft(.16-d1,.05)*ins; t2=soft(.16-d2,.05)*ins; sh=np.maximum(t1,t2)
    o*=(1-.35*use*np.roll(sh,(3,2),(0,1)))[...,None]; tw=1+.16*np.sin((u+v)*30); o=mix(o,col*((.62+.42*(1-d1/.16))*tw)[...,None],t1*use); return mix(o,col*((.75+.5*(1-d2/.16))*tw)[...,None],t2*use)
def paete():
    s=19; row=np.floor(yy/(s*.8)).astype(int); r=np.random.default_rng(2); best=np.zeros((H,W,3),np.float32)+P(20,8,26)*(1+nz(3,1.5)*.25)[...,None]
    for dr in(-1,0,1):                                     # as de baixo por cima das de cima
        rr=row+dr; ox=(rr%2)*s/2; cxi=np.round((xx-ox)/s); cx,cy=cxi*s+ox,(rr+.5)*s*.8; u,v=(xx-cx)/(s*.6),(yy-cy)/(s*.6); q=u*u+v*v; sx,sy=np.clip(cx,0,W-1).astype(int),np.clip(cy,0,H-1).astype(int); S_=lambda a:a[sy,sx]
        idn=(rr*131+cxi*17).astype(int)%997; tl=r.uniform(-1,1,(997,2))[idn] if dr==-1 else np.random.default_rng(2).uniform(-1,1,(997,2))[idn]
        band=np.floor(S_(D)*8.5+.5*np.sin(S_(ang)*8)).astype(int); bp=P((214,160,40),(150,14,40),(150,14,40),(16,70,150),(240,226,190),(16,70,150),(12,120,80),(214,160,40)); c=np.where((S_(M)>.5)[...,None],tones(S_(Ls),P((40,14,60),(140,20,90),(222,90,40),(250,190,70),(255,248,220)),[.13,.32,.56,.86]),bp[band%8])
        c=np.where(((S_(horn)>.5))[...,None],tones(S_(Ls),P((10,40,70),(20,110,130),(120,220,210)),[.13,.32]),c); c=np.where((S_(edge*M)>.55)[...,None],P(18,8,30),c); empty=(S_(rim)>.4)&(S_(M)<.5)
        li=.55+.45*np.clip(-(u*(.6+tl[...,0])+v*(.8+tl[...,1])),-1,1); sp=np.clip(1-((u+.35+tl[...,0]*.4)**2+(v+.4+tl[...,1]*.4)**2)*5,0,1)**2*(tl[...,0]>-.3); col=c*(li*1.15+.12)[...,None]+sp[...,None]*190; col=np.where((q<.045)[...,None],c*.12,col); col*=(1-np.clip((q-.72)*2.2,0,.6))[...,None]
        m=(q<1)&~empty; best=np.where(m[...,None],col,best)
    return best
def neon():
    b=np.floor(yy/64); bx=(xx+(b%2)*70)%140; by=yy%64; mort=np.maximum(np.maximum(1-bx/5,1-by/5),0)>0; rnd=np.random.default_rng(3).uniform(.75,1.15,997)[(b*31+np.floor((xx+(b%2)*70)/140)*7).astype(int)%997]
    o=flat((40,24,30))*(rnd*(1+nz(4,3)*.12+nz(5,20)*.1))[...,None]; o=np.where(mort[...,None],P(20,15,20),o)
    sm=g(hs,5); gy_,gx_=np.gradient(sm*R); lap=np.clip(-(g(sm,3)-sm),0,1); cre=np.clip((g(edge*M,4)-.3)/.06,0,1); s1=soft(.021-np.abs(np.where(M>.5,D,-D)-.0),.008); s2=cre*(D>.045)
    for m,c in ((s1,(255,40,120)),(s2,(40,220,255))):
        for k,w in ((60,1.5),(22,1.1),(8,.8)): o+=(g(m.astype(np.float32),k)*w)[...,None]*P(*c)
        core=np.clip(g(m.astype(np.float32),1.5),0,1); o=mix(o,flat(tuple(200+.22*v for v in c)),core*.95); o+=(np.clip(g(m.astype(np.float32),3.5)-core,0,1))[...,None]*P(*c)
    return o
def barro():
    q=np.hypot(X,Y-.05); key=np.maximum(soft(.12-np.abs(tri(D*2.6)-.5),.04)*(D>.1),0); u,v=(X*4.2)%1-.5,(Y*4.2)%1-.5; sp_=np.maximum(np.abs(u),np.abs(v)); mea=soft(tri(sp_*5+np.where(np.arctan2(v,u)>0,.0,.25))-.5,.12)*(D>.12)
    base=mix(flat((226,204,164)),flat((134,48,26)),mea); base=np.where((M>.5)[...,None],P(184,92,52),base); base=mix(base,flat((36,26,24)),np.maximum(horn,0)); base=mix(base,flat((36,24,22)),np.maximum((rim>.3)*(M<.5),0)*.9)
    a,b,k,_,_=cells(.24,12); cr=np.clip(1-(b-a)/.012,0,1); hh=np.minimum(h,.8)*.55+nz(13,30)*.008+nz(14,2)*.0016-cr*.02; nn=normal(g(hh,1.3),.85); base*=(1+nz(15,40)*.07+nz(16,1.5)*.04)[...,None]
    o=base*(.16+1.15*lam(nn,(-.5,-.6,.68)))[...,None]*(1-((g(hh,9)-hh)*8).clip(0,.6))[...,None]; o+=(lam(nn,(-.3,-.35,.88))**16*26)[...,None]; return mix(o,flat((50,26,18)),cr*.7)
def ferro():
    pat=nz(21,34)*.6+nz(22,9)*.35+nz(23,3)*.2; pe=(pat>.35)&(M<.5); rust=mix(flat((92,40,20)),flat((176,84,30)),np.clip(nz(24,14)*.4+.5+nz(25,2)*.15,0,1)); paint=flat((34,86,82))*(1+nz(26,50)*.1)[...,None]
    base=np.where(pe[...,None],rust,paint); st=flat((96,92,90))*(1+nz(27,1,30)*.09)[...,None]; fr=np.clip(nz(28,24)*.5+nz(29,6)*.3+.25-L*.25,0,1); base=np.where((M>.5)[...,None],mix(st,rust,fr),base); base=mix(base,flat((200,170,60)),0*M)
    weld=(rim>.2)*(M<.5); hh=h*.8+(~pe)*.02*(M<.5)+nz(30,2)*.003*(pe|(M>.5))+weld*.05*(.6+.4*np.sin(ang*160)); 
    for bx in(-1.2,1.2):
        for by in(2.42,-1.95): qq=np.hypot(X-bx,Y-by); hh=np.maximum(hh,.13*np.sqrt(np.clip(1-(qq/.08)**2,0,1))); base=np.where((qq<.08)[...,None],P(120,110,104),base)
    base=np.where((weld>0)[...,None],P(110,100,100),base); nn=normal(g(hh,1.1),.8); o=base*(.14+1.2*lam(nn,(-.5,-.6,.65)))[...,None]*(1-((g(hh,10)-hh)*6).clip(0,.65))[...,None]+(lam(nn,(-.28,-.34,.9))**26*90*((M>.5)*(1-fr)+.15))[...,None]
    dr=np.clip(g((pe*1.).astype(np.float32),(60,3))-.35,0,1)*(M<.5)*(~pe); return mix(o,flat((110,52,22)),dr*.9)
def prancha():
    o=flat((232,218,184))*(1+nz(31,70)*.035+nz(32,2)*.018)[...,None]; o=mix(o,flat((170,120,66)),np.clip(nz(33,50)*.4-.45+np.clip(np.maximum(np.abs(X)-1.05,np.abs(Y-.23)-1.95)*2.4,0,1),0,.7)); a,b,k,cx,cy=cells(.0135,4,.45)
    ton=pick(L,cx,cy); rr=np.sqrt(np.clip(.95-ton*1.5,0,1))*.0098; st=soft(rr-a,.004)*(M>.5); wash=t.c*1.15+40; o=mix(o,wash,g(M,1.5)*(.62+nz(35,20)*.06)*(M>.5)); hat=soft(tri((X+Y)*32)-.62,.12)*np.exp(-((D)/.12)**2)*(M<.5)*((X-0>0)|(Y<-.3)); k_=np.maximum(np.maximum(st,edge*.95),np.maximum((rim>.55)*(M<.5),hat*.6))
    fr=np.maximum(np.abs(X)-1.24,np.abs(Y-.23)-2.2); k_=np.maximum(k_,soft(.004-np.abs(fr),.004)); k_=np.maximum(k_,soft(.0025-np.abs(fr+.03),.004)); k_=np.maximum(k_,label('Coragyps\n atratus',46,W*.17,H*.73,'DejaVuSerif-Italic' if __import__('os').path.exists('/usr/share/fonts/truetype/dejavu/DejaVuSerif-Italic.ttf') else 'DejaVuSerif')*.9*(NOME=='urubu')); k_=np.maximum(k_,label('Est. XIII',34,W*.82,H*.2,'DejaVuSerif')*.9*0); return mix(o,flat((44,30,24)),k_)
def nada(): return talhado()
def vhs():
    sky=mix(flat((20,8,60)),flat((255,60,130)),np.clip((2.2-Y)/3.4,0,1)); sky=mix(sky,flat((255,170,60)),np.clip((-Y-.1)/1.4,0,1)); q=np.hypot(X,Y-.25); sun=soft(1.12-q,.01)*(1-soft(tri(Y*7)-(.98-np.clip(.6-Y,0,1.8)*.42),.05)*(Y<.6)); o=mix(sky,mix(flat((255,220,90)),flat((255,50,140)),np.clip((1.1-Y)/2,0,1)),sun)
    f=mix(mix(flat((14,6,44)),flat((90,30,190)),L*2.4),flat((80,250,250)),(L-.42)*1.9); o=np.where((M>.5)[...,None],f,o); o=mix(o,flat((255,60,170)),np.maximum(edge*0,(rim>.3)*(M<.5))); o=mix(o,flat((255,40,60)),red); r=np.random.default_rng(3)
    tx=np.maximum(label('PLAY',58,150,H-90),label('SP 0:13:06',44,W-190,H-88)); o=mix(o,flat((240,240,240)),tx); sh=(np.convolve(r.standard_normal(H+40),np.hanning(31),'same')[20:-20]*1.6).astype(int)
    for y0,hg,dx in((620,26,60),(1010,16,-46),(1330,44,90),(1700,12,-70)): sh[y0:y0+hg]+=dx
    ix=(np.arange(W)[None]+sh[:,None]); rows=np.arange(H)[:,None]; out_=np.stack([o[rows,np.clip(ix+s_,0,W-1),c] for c,s_ in((0,-11),(1,0),(2,12))],2); out_=g3(out_); out_*=(.8+.28*(np.floor(yy/4)%2))[...,None]
    for y0,hg in((612,40),(1322,60)): out_[y0:y0+hg]+=(r.random((hg,W))>.72)[...,None]*120*np.repeat(np.repeat(r.random((hg//4,1)),4,0),W,1)[...,None]
    return out_+nz(5,1.4)[...,None]*9
def g3(o): return np.stack([g(o[...,c],(.6,2.6)) for c in range(3)],2)
def pedal(art):
    im=art.clip(0,255).astype(np.uint8); im=Image.fromarray(im); k=H/95.                              # 95 x 55 medidas
    ro=Image.new('L',(W,H)); ImageDraw.Draw(ro).rounded_rectangle((0,0,W-1,H-1),50,fill=255)
    e=np.asarray(ro.filter(ImageFilter.GaussianBlur(9))).astype(np.float32)/255; nn=normal(np.sqrt(e.clip(0,1))*.05,.9); s=lam(nn,(-.5,-.6,.7))/.67
    a=np.asarray(im)*(.25+.75*s)[...,None]; im=Image.fromarray(a.clip(0,255).astype(np.uint8)).convert('RGBA'); im.putalpha(ro)
    def turn(d,q,s_):
        for i in range(3): x=50+(i-1)*16; d.ellipse(q(x-6,16,x+6,28),fill=(34,30,30))
    def mark(d,q,s_):
        for i in range(3): x,b=50+(i-1)*16,math.radians((-60,25,-110)[i]); line(d,q,s_,(x+math.cos(b),22+math.sin(b),x+4.8*math.cos(b),22+4.8*math.sin(b)),BONE,1.2)
    lay=Image.new('RGBA',(N,N))
    for q in (carve(turn,0,4,round_=3),shape(mark),shape(lambda d,q,s_:(d.ellipse(q(47,6,53,12),fill=(170,166,156)),d.ellipse(q(47.9,6.9,52.1,11.1),fill=(150,16,10)))),carve(lambda d,q,s_:d.ellipse(q(42,79,58,95),fill=(150,146,140)),0,2,round_=2.4),carve(lambda d,q,s_:d.ellipse(q(45,82,55,92),fill=(196,192,184)),0,2,round_=2.8)): lay.alpha_composite(q)
    big=lay.resize((round(100*k),round(100*k)),3); box=(round(50*k-W/2),round(2.5*k)); big=big.crop((*box,box[0]+W,box[1]+H))
    sh=Image.new('RGBA',(W,H)); sh.paste((0,0,0,170),(10,16),big.getchannel('A')); im.alpha_composite(Image.composite(sh.filter(ImageFilter.GaussianBlur(9)),Image.new('RGBA',(W,H)),ro)); im.alpha_composite(big); return im
S=[('Entalhado',talhado),('Xilogravura',xilo),('Couro lavrado',couro),('Metal gravado',metal),('Psicodélico 70',psico),('Azulejo',azulejo),('Rupestre',rupestre),('Lambe-lambe',lambe)]
S+=[('Linhas de som',linhas),('Op art',opart),('Vitral',vitral),('Cacos',cacos),('Areia colorida',areia),('Ponto-cruz',ponto),('Paetê',paete),('Neon',neon),('Barro',barro),('Ferro velho',ferro),('Prancha',prancha),('Fita VHS',vhs)]
pedal(S[int(sys.argv[2]) if len(sys.argv)>2 else B.FIG[NOME][1]][1]()).save(f'build/bicho-{NOME}-{sys.argv[2]}.png')
