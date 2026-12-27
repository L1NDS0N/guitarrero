#!/usr/bin/env python3
"""A música de fábrica: Na Gruta do Rei da Montanha, de Edvard Grieg (1875, domínio público).

Arranjo (guitarra, baixo, bateria e sanfona), som, notas e letra são da casa; nada vem de gravação de outra pessoa.
Três andamentos, cada um mais rápido, como no original. Notas de guitarra e de baixo. As de demo_songs.py ficaram só para os testes.
"""
import json
import sys
import wave
from pathlib import Path

import numpy as np

from common import ROOT
from demo_songs import RES, SR, Mix, accordion, tone

LANE = {0: 0, 3: 1, 5: 2, 6: 3, 7: 4}                         # baixo: a fundamental de cada acorde, do grave para o agudo
CHORD = {0: "Bm", 3: "D", 5: "Em", 6: "F", 7: "F#"}       # semitons acima de si
NAME = "Na Gruta do Rei da Montanha"


def generate(dest):
    """Escreve a pasta da música em dest e devolve o caminho."""
    D = Path(dest) / NAME
    src = max(Path(__file__).stat().st_mtime, (ROOT / f"assets/lyrics/{NAME}.txt").stat().st_mtime)
    if (D / "lyrics.lrc").exists() and (D / "lyrics.lrc").stat().st_mtime > src:
        return D
    D.mkdir(parents=True, exist_ok=True)
    R=59  # si
    a=[(0,1,0,0),(1,1,2,1),(2,1,3,2),(3,1,5,3),(4,1,7,4),(5,1,3,2),(6,2,7,4)]
    a2=[(0,1,6,3),(1,1,2,1),(2,2,6,3),(4,1,5,2),(5,1,1,0),(6,2,5,2)]
    b=[(0,1,0,0),(1,1,2,1),(2,1,3,2),(3,1,5,3),(4,1,7,3),(5,1,3,2),(6,1,7,3),(7,1,12,4)]
    b2=[(0,1,10,4),(1,1,7,3),(2,1,3,2),(3,1,7,3),(4,4,10,4)]
    c=[(p,d,s+7+(s==3),l) for p,d,s,l in a]; c2=[(0,1,15,4),(1,1,11,2),(2,2,15,4),(4,1,14,3),(5,1,11,1),(6,2,14,3)]; c3=c2[:3]+[(4,4,14,3)]
    A=[(a,(0,0)),(a2,(6,5)),(b,(0,0)),(b2,(3,3))]; C=[(c,(7,7)),(c2,(3,7)),(c,(7,7)),(c3,(3,7))]
    form=[(x,0) for x in A+A]+[(x,1) for x in A+A+C+A]+[(x,2) for x in A+C+A+A]
    bpm=[118,150,186]; L=sum(240/bpm[p] for _,p in form); T=L+6
    hz=lambda m:440*2**((m-69)/12)
    m,lead,rh=Mix(T),Mix(T),Mix(T); rng=np.random.default_rng(4); nz=rng.standard_normal(SR)
    def env(n,k): return np.exp(-np.arange(n)/k)
    t=np.arange(int(.3*SR))/SR; kick=np.sin(2*np.pi*(48*t+7*(1-np.exp(-t*34))))*np.exp(-t*13)
    sn=nz[3000:12000]*env(9000,1900)*.7+np.sin(2*np.pi*185*np.arange(9000)/SR)*env(9000,1100); hh=np.diff(nz[:2401])*env(2400,380); oh=np.diff(nz[:9001])*env(9000,2600); cr=np.diff(nz[:44100])*env(44099,11000)
    rows=[];tri=[];low=[];chords=[];tempo=[];t0=0.;tick=0;last=-1;lr=[];hold=[];sung=[]
    for i,((mel,ch),p) in enumerate(form):
        e=30/bpm[p]
        if p!=last: tempo.append((tick,bpm[p])); m.add(t0,cr,.16 if p else .05); 
        last=p; fill=i+1<len(form) and form[i+1][1]!=p
        for h,root in enumerate(ch):
            if not chords or chords[-1][1]!=root: chords.append((tick+h*384,root))
        for q in range(8):
            root=ch[q//4]
            if q in ((0,2,4,6) if p==0 and not fill else range(8) if fill else (0,2,3,4,6,7)): low.append((tick+q*96,f"N {LANE[root]} 0"))      # o som toca as oito; aqui, o galope, e as oito só na virada
            if p==0:
                if q%4==0: m.add(t0+q*e,kick,.55)
                m.add(t0+q*e,hh,.05,.3)
                m.add(t0+q*e,tone(hz(R-24+root),e*.55,6,9),.34)
            else:
                if q in ((0,3,4) if p==1 else (0,1,3,4,5,7)): m.add(t0+q*e,kick,.75)
                if q in (2,6) or (fill and q>3): m.add(t0+q*e,sn,.30)
                if fill and q>3: m.add(t0+(q+.5)*e,sn,.24)
                m.add(t0+q*e,oh if p==2 and q%2==0 else hh,.055,.3)
                m.add(t0+q*e,tone(hz(R-24+root),e*.95,7,3),.30)
                if p==2 or q in (0,3,4,6,7):
                    long=q%4==0
                    for iv in (0,7,12): rh.add(t0+q*e,tone(hz(R-12+root+iv),e*(.98 if long else .5),12,2 if long else 9),.30)
        for s,d,n,l in mel:
            sung.append([round((t0+s*e)*1000), round(d*e*970), R+n])          # a melodia, para quem canta (web/js/sing.js)
            lead.add(t0+s*e,tone(hz(R+n+(12 if p==2 else 0)),d*e*.97,14,1.4 if d>1 else 3,.25 if d>1 else 0),.62)
            if p==2: lead.add(t0+s*e,tone(hz(R+n),d*e*.97,10,2),.3)
            if p: m.add(t0+s*e,accordion(hz(R+n+12),d*e*.92),.075,.45)
            tk=tick+s*96; ln=d*96-60 if d>1 else 0
            rows.append((tk,f"N {l} {ln}"))
            if (p==2 and s==0) or (p and d==4): rows.append((tk,f"N {(l+2)%5} {ln}"))
            if p and s==0 and i%2==0:                       # combinação de três, que no celular arrasta
                tri+=[(tk,f"N {x} {ln}") for x in range(5) if x not in (l,(l+2)%5)][:1]+([(tk,f"N {(l+2)%5} {ln}")] if p==1 else [])
        if i in(1,2,34,35): rows.append((tick,"S 2 768"))
        if i%2==0: lr.append((t0,2*8*e))
        t0+=8*e; tick+=768
    # final: três pancadas e o acorde que sobra
    e=30/bpm[2]; 
    for q,d in ((0,1),(2,1),(4,1),(6,12)):
        for iv in (0,7,12): rh.add(t0+q*e,tone(hz(R-12+iv),d*e*(1 if d>1 else .7),12,1),.34)
        m.add(t0+q*e,kick,.8); m.add(t0+q*e,sn,.3); m.add(t0+q*e,cr,.14); low.append((tick+q*96,f"N 0 {900 if d>1 else 0}")); rows+=[(tick+q*96,f"N 0 {900 if d>1 else 0}"),(tick+q*96,f"N 2 {900 if d>1 else 0}")]; tri+=[(tick+q*96,f"N 1 {900 if d>1 else 0}")]+([(tick+q*96,"N 3 900")] if d>1 else [])
    k=np.hanning(9);k/=k.sum(); cab=lambda x:np.stack([np.convolve(x[:,j],k,"same") for j in(0,1)],1)
    g=cab(np.tanh(rh.b*3.5))*.30; dl=int(.017*SR); g[dl:,1]=g[dl:,1]*.6+g[:-dl,0]*.6; l=cab(np.tanh(lead.b*3))*.36; dd=int(.24*SR); l[dd:]+=l[:-dd]*.22
    out=np.tanh((m.b+g+l)*.95)*.9
    with wave.open(str(D/'song.wav'),'wb') as w: w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes((out.clip(-1,1)*32767).astype('<i2').tobytes())
    so=768*24; rows+=[(so+768*8,"E solo"),(so+768*12,"E soloend")]
    X=["[Song]","{",'  Name = "Na Gruta do Rei da Montanha"','  Artist = "Grieg (1875), versão rock"',"  Offset = 0",f"  Resolution = {RES}","}","[SyncTrack]","{","  0 = TS 4"]+[f"  {a} = B {b*1000}" for a,b in tempo]+["}","[Events]","{"]+[f'  {a} = E "chord {CHORD[c]}"' for a,c in chords]+["}"]
    quick=lambda a:sum(1 for x,_ in tempo if a>=x)==3 and a%768 in (96,288)      # no Difícil, a parte corrida perde duas notas por compasso
    for df,st in(("Expert",1),("Hard",1),("Medium",192),("Easy",384)):
        use=sorted(rows+(tri if st==1 else []),key=lambda x:x[0])
        X+=[f"[{df}Single]","{"]+[f"  {a} = {r}" for a,r in use if r[0]!='N' or a%st==0 and not (df=="Hard" and quick(a))]+["}"]
    X+=["[ExpertDoubleBass]","{"]+[f"  {a} = {r}" for a,r in low]+["}"]        # as outras dificuldades do baixo saem desta (chart_reducer.py)
    (D/'notes.chart').write_text("\r\n".join(X)+"\r\n",encoding='utf-8')
    (D/'melody.json').write_text(json.dumps(sung))
    W=(ROOT/"assets/lyrics/Na Gruta do Rei da Montanha.txt").read_text(encoding="utf-8").splitlines()
    f=lambda t:f"[{int(t//60):02d}:{t%60:05.2f}]"
    (D/'lyrics.lrc').write_text("\n".join(f(t+.05)+w for (t,d),w in zip(lr,W))+"\n"+f(t0+4)+"\n",encoding='utf-8')
    return D


if __name__ == "__main__":
    print(generate(sys.argv[1]))
