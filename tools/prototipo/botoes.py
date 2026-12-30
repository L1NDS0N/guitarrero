import sys, math, numpy as np
sys.path.insert(0,'/tmp/claude-0/s/040169983781/scratchpad/caixas/tools')
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import pins as P
from sculpt import blur, norm, noise
N,X,Y,Rr,TT=P.N,P.X,P.Y,P.R,P.T
S='/tmp/claude-0/s/040169983781/scratchpad/'
FIGS=['cururu','guaiamum','coruja','morcego','cascavel','boi']
NOMES=['Talha','Xilogravura','Ferro e brasa','Resina','Neon','Vitral','Psicodélico','Paetê']
def relevo(n):
    import estilos as E
    E.esculpe(n); ys,xs=np.nonzero(E.M>.5); x0,x1,y0,y1=xs.min(),xs.max(),max(ys.min(),200),min(ys.max(),1500); ys,xs=ys[(ys<1500)],xs[(ys<1500)]
    cx,cy=(x0+x1)/2,(y0+y1)/2; r=np.percentile(np.hypot(xs-cx,ys-cy),99.6)*1.03; np.savez(S+f'talha/rel-{n}.npz',**{k:np.asarray(v)[::2,::2].astype(np.float32) for k,v in dict(h=E.h,L=E.L,M=E.M,D=E.D,edge=E.edge,rim=E.rim).items()},c=np.array([cx/2,cy/2,r/2]))
tri=lambda u:np.abs((u%1)-.5)*2
soft=lambda a,w:np.clip(a/w+.5,0,1)
def cells(size,seed,x=X,y=Y):
    r=np.random.default_rng(seed); n=int(2.4/size)+4; o=-1.2-2*size; J=r.uniform(-.4,.4,(n,n,2)); ix,iy=np.floor((x-o)/size).astype(int),np.floor((y-o)/size).astype(int); a=np.full(x.shape,9.); b=a.copy(); k=np.zeros(x.shape,int); cx=a.copy(); cy=a.copy()
    for dx in(-1,0,1):
        for dy in(-1,0,1):
            u,v=(ix+dx).clip(0,n-1),(iy+dy).clip(0,n-1); px,py=o+(u+.5+J[v,u,0])*size,o+(v+.5+J[v,u,1])*size; d=np.hypot(x-px,y-py); m=d<a; b=np.where(m,a,np.minimum(b,d)); a=np.where(m,d,a); k=np.where(m,v*n+u,k); cx=np.where(m,px,cx); cy=np.where(m,py,cy)
    return a,b,k,cx,cy
def botao(concept,lane,scale=1):
    z=np.load(S+f'talha/rel-{FIGS[lane]}.npz'); cx,cy,r=z['c']; F=.62; col=np.array(P.LANES[lane],float)
    def tex(k,x=X,y=Y):
        a=z[k]; i=np.clip(cy-y/F*r,0,a.shape[0]-1).astype(int); j=np.clip(cx+x/F*r,0,a.shape[1]-1).astype(int); v=a[i,j]; return np.where(np.hypot(x,y)<F*1.03,v,{'D':.6}.get(k,0.))
    h,L,M,D,edge,rim=[tex(k) for k in('h','L','M','D','edge','rim')]
    dark,pale=col*.16+8,col*.35+np.array([255,240,206])*.65
    one=np.ones((N,N,1)); H=np.zeros((N,N)); A=one*np.array([226,164,74]); metal=np.zeros((N,N)); glow=np.zeros((N,N,3)); gloss=np.full((N,N),.3)
    body=Rr<.76; face=Rr<.70; mix=lambda a,b,k:a+(b-a)*np.clip(k,0,1)[...,None]
    dome=.24+.12*np.sqrt((1-(Rr/.86)**2).clip(0,1))
    # aro
    if concept in(0,1): H=np.sqrt((1-((Rr-.905)/.088)**2).clip(0,1))*(.15+.034*np.sin(TT*30+(Rr-.9)*46)); metal=np.ones((N,N)); H=np.maximum(H,(Rr<.82)*.1)
    elif concept in(2,4,5):
        H=np.maximum((Rr<.99)*.12*P.smooth(1.,.94,Rr),(Rr<.80)*.1); A=one*np.array([74,68,70]); metal=np.ones((N,N))*.7
        a=(TT/(math.tau/12)%1-.5)*math.tau/12*.89; q=np.hypot(Rr-.885,a); H=np.maximum(H,.12+.07*np.sqrt((1-(q/.05)**2).clip(0,1))*(q<.05)); A=np.where((q<.05)[...,None],np.array([150,140,132]),A)
    else: H=np.sqrt((1-((Rr-.9)/.09)**2).clip(0,1))*.17; A=one*(np.array([196,150,70]) if concept!=6 else np.array([30,14,44])); metal=np.ones((N,N))*(concept!=6); gloss[:]=.8
    side=col*.85; H=np.where(body,dome,H); A=np.where(body[...,None],side,A); metal=np.where(body,0,metal); gloss=np.where(body,.8,gloss)
    q=np.where(face,1,0)
    if concept==0:                                          # madeira pintada, bicho talhado
        g=P.FIBER; H=np.where(face,.27+np.minimum(h,.8)*.36*(M>.3),H); base=col*(.62+.3*g[...,None]); fig=mix(one*np.array([240,214,160]),one*np.array([255,236,196]),g); worn=soft(np.hypot(*np.gradient(H))/P.STEP-1.6,.8)
        A=np.where(face[...,None],mix(base,fig*(.75+.25*g[...,None]),M),A); A=mix(A,one*np.array([44,24,16]),(rim*(1-M)*.75+edge*M*.7)*face); gloss=np.where(face,.2,.5)
    elif concept==1:                                        # carimbo preto na cor
        ray=soft(tri(TT*14/math.tau)-.55+.1*(Rr-.4),.1); line=tri(Y*17+h*9); ink=np.maximum(soft(line-(L*1.5-.1),.2),edge)*M
        A=np.where(face[...,None],mix(col*one,one*np.array([18,12,12]),ray*(1-M)*(rim<.3)*.9),A); fg=mix(one*np.array([255,242,212]),one*np.array([18,12,12]),ink); A=np.where((face&(M>.5))[...,None],fg,A); A=mix(A,one*np.array([18,12,12]),(rim>.3)*(M<.5)*face); H=np.where(face,H+.02*(1-ink)*M,H); gloss=np.where(face,.25,.8)
    elif concept==2:                                        # chapa de ferro vazada, brasa da cor por dentro
        cut=np.clip(M-edge*1.3,0,1)*face; ring=np.clip(1-np.abs(Rr-.73)/.022,0,1); H=np.where(body,.30-.10*cut,H); n_=noise(N,N,[(9,9),(40,40)],4); A=np.where(body[...,None],np.array([66,60,62])*(.7+.6*n_[...,None]),A); metal=np.where(body,.75*(1-cut),metal); gloss=np.where(body,.4,gloss)
        lit=cut*(.35+.9*L.clip(0,1)); glow=lit[...,None]*(col*1.1)+(np.clip(lit-.75,0,1)*1.6)[...,None]*np.array([255,240,200])+(blur(cut,14)*(1-cut)*.55*body)[...,None]*col; edge_=np.clip(ring*body,0,1); glow+=edge_[...,None]*col*1.3; A=np.where((cut>.5)[...,None],col*.2,A)
    elif concept==3:                                        # bicho preso na resina
        H=np.where(body,.24+.30*np.sqrt((1-(Rr/.80)**2).clip(0,1)),H); deep=np.clip(1-Rr/.76,0,1); A=np.where(body[...,None],col*(.55+.6*deep[...,None]),A); fig=mix(one*(col*.10),one*(col*.62+60),np.clip(L*1.3-.12,0,1)); A=np.where((face&(M>.5))[...,None],fig,A); A=mix(A,one*(col*.25),blur(M,10)*(1-M)*face*.8)
        glow=(body*(1-M)*(.15+.35*P.smooth(.35,-.65,Y)))[...,None]*(col*.8+30); r=np.random.default_rng(lane)
        for _ in range(16): a,b,s=r.uniform(-.55,.55),r.uniform(-.55,.55),r.uniform(.01,.03); w=np.hypot(X-a,Y-b); A=mix(A,one*np.array([255,255,255]),np.clip(1-np.abs(w-s)/.007,0,1)*.6*(M<.5))
        gloss=np.where(body,1.6,gloss)
    elif concept==4:                                        # neon
        A=np.where(body[...,None],np.array([26,20,28]),A); H=np.where(body,.28,H); cre=blur(edge*M,3); s1=soft(.030-np.abs(np.where(M>.5,D,-D)),.012)*face; s2=soft(cre-.42,.1)*(D>.09)*face*.8; ring=np.clip(1-np.abs(Rr-.725)/.022,0,1)**.5; t=np.maximum(np.maximum(s1,s2),ring)
        glow=t[...,None]*(col*.6+255*.45)+(blur(t,10)*1.2+blur(t,30)*1.0)[...,None]*col*(Rr<.99)[...,None]; gloss=np.where(body,.5,gloss)
    elif concept==5:                                        # vitral aceso
        a,b,k,px,py=cells(.12,3+lane); r=np.random.default_rng(5).uniform(-1,1,k.max()+1)[k]; tn=tex('L',px,py); lead=np.maximum(soft(.012-(b-a),.01),np.maximum((rim>.35)*(M<.5),edge*M))*face; fg=mix(one*(col*.55+60),one*np.array([255,246,214]),np.clip(tn*1.1+r*.12,0,1)); bg=col*(.34+.16*r[...,None]); c=np.where((M>.5)[...,None],fg,bg)
        A=np.where(face[...,None],c*.35,A); A=mix(A,one*np.array([40,38,42]),lead); glow=np.where(face[...,None],c*.85*(1-lead[...,None]),0); H=np.where(face,.28+.03*lead,H); gloss=np.where(face,.7,gloss)
    elif concept==6:                                        # faixas em volta do bicho
        pal=np.array([col,[255,238,190],col*.5,col*.75+60,[30,14,44]]); b=np.where(M>.5,0,D)*9+.3*np.sin(TT*5); c=pal[np.floor(b).astype(int)%5]; tone=np.array([[30,14,44],col*.55,col,col*.45+140,[255,250,226]])[np.digitize(L,[.14,.32,.56,.86])]; A=np.where(face[...,None],np.where((M>.5)[...,None],tone,c),A); A=mix(A,one*np.array([24,10,38]),np.maximum(edge*M,(rim>.25)*(M<.5))*face); gloss=np.where(face,.6,gloss)
    else:                                                   # paetê
        s=.062; best=np.zeros((N,N)); C=one*(col*.12); Hs=np.zeros((N,N)); row=np.floor(Y/(s*.8)).astype(int)
        for dr in(1,0,-1):
            rr=row+dr; ox=(rr%2)*s/2; ci=np.round((X-ox)/s); px,py=ci*s+ox,(rr+.5)*s*.8; u,v=(X-px)/(s*.6),(Y-py)/(s*.6); w=u*u+v*v; idn=(rr*131+ci*17).astype(int)%997; tl=np.random.default_rng(2).uniform(-1,1,(997,2))[idn]; tm,tl_,te=tex('M',px,py)>.5,tex('L',px,py),tex('edge',px,py)*tex('M',px,py)>.5
            c=np.where(tm[...,None],np.array([col*.12,col*.12+np.array([60,40,50]),[230,190,120],[255,238,190],[255,252,235]])[np.digitize(tl_,[.1,.25,.45,.8])],col*(.8+.25*tl[...,:1])); c=np.where((te|((tex('rim',px,py)>.35)&~tm))[...,None],col*.1,c)
            li=.6+.5*(-(u*(.5+tl[...,0])+v*(.7+tl[...,1]))); sp=np.clip(1-((u+.3+tl[...,0]*.4)**2+(v-.35+tl[...,1]*.4)**2)*5,0,1)**2; m=(w<1)&(np.hypot(px,py)<.7); C=np.where(m[...,None],c*(li*1.1+.1)[...,None]+sp[...,None]*150,C); C=np.where((m&(w<.05))[...,None],c*.12,C); 
        A=np.where(face[...,None],C.clip(0,255),A); gloss=np.where(face,.5,gloss)
    # luz
    s=blur(H,2); ao=(1-(blur(s,26)-s).clip(0,1)*5.5).clip(.25,1); gy,gx=np.gradient(s+(P.HAMMER-.5)*.01*(metal>.5),P.STEP); n=np.dstack([-gx,-gy,np.ones_like(gx)]); n/=np.linalg.norm(n,axis=-1,keepdims=True)
    hit,x,y,far,eye=P.march(s,0); lk=lambda a:P.look(a,x,y); n=lk(n); n/=np.linalg.norm(n,axis=-1,keepdims=True); alb,mt,gl,gw,ao=lk(A),lk(metal)[...,None],lk(gloss)[...,None],lk(glow),lk(ao)
    key,fire,moon=norm((-.42,-.38,.84)),norm((.25,.92,.42)),norm((.85,-.25,.38)); dot=lambda l:(n@l).clip(0,1)[...,None]
    c=alb*(.24+.84*dot(key)+dot(fire)*np.array([.55,.32,.14])+dot(moon)*np.array([.05,.08,.16])); r=2*(n@eye)[...,None]*n-eye
    sky=np.interp(r[...,2],[-1,-.15,.05,.3,.55,.8,1],[18,26,46,120,235,150,90])[...,None]*np.array([1,.95,.88])+((r[...,1]-.35).clip(0,1)*210)[...,None]*np.array([1,.52,.16]); c=c*(1-mt*.58)+mt*sky*alb/255*.95
    half=lambda l:(n@norm(l+eye)).clip(0,1); c+=gl*(half(key)[...,None]**90*np.array([255,250,238])+half(key)[...,None]**12*26+half(fire)[...,None]**34*np.array([150,84,32])); c*=ao[...,None]**1.25; c+=gw
    al=np.where(hit,255.,150*P.smooth(1.13,.92,far)); im=np.dstack([c.clip(0,255)*hit[...,None],al]).reshape(P.H,P.SS,P.W,P.SS,4).mean((1,3)); q=im[...,3:]; im[...,:3]=im[...,:3]*255/q.clip(1); return Image.fromarray(im.clip(0,255).astype(np.uint8),'RGBA')
def um(a): return a,botao(*a)
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    import os
    todo=[n for n in FIGS if not os.path.exists(S+f'talha/rel-{n}.npz')]
    with ProcessPoolExecutor(4) as p:
        list(p.map(relevo,todo)); art=dict(p.map(um,[(c,l) for c in range(8) for l in range(6)]))
    d=P.deck(); d=d if isinstance(d,Image.Image) else Image.fromarray(d); W_,rh=2000,232; o=Image.new('RGBA',(W_,rh*8),(40,30,26,255)); d=d.convert('RGBA')
    for x in range(0,W_,d.width):
        for y in range(0,rh*8,d.height): o.paste(d,(x,y))
    o=Image.blend(o,Image.new('RGBA',o.size,(14,8,8,255)),.45); F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',26); dr=ImageDraw.Draw(o)
    for c in range(8):
        dr.text((24,c*rh+rh/2),NOMES[c].replace(' e ',' e\n'),font=F,fill=(240,224,188),anchor='lm')
        for l in range(6): im=art[c,l]; o.alpha_composite(im,(226+l*232,c*rh+20)); sm=im.resize((90,68),3); o.alpha_composite(sm,(1650+(l%3)*108,c*rh+44+(l//3)*78))
        dr.line((0,c*rh,W_,c*rh),fill=(90,60,40),width=2)
    o.convert('RGB').save(S+'talha/botoes.png')
