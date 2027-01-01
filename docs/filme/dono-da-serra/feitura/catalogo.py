from tts import *
import numpy as np, subprocess, os, json
F="Meu nome é Pitoco, moço, neto de Vó Bastiana. O que eu conto neste livro coube numa só semana."
N="um dois três quatro cinco seis sete oito nove dez".split()
S=superton();K=kokoro();C=piper("cadu-medium")
L=[("Supertonic, sid 6",S,6),("Supertonic, sid 9",S,9),("Supertonic, sid 7",S,7),("Supertonic, sid 5",S,5),("Kokoro, pm_alex",K,43),("Piper, cadu",C,0),
   ("Supertonic, sid 1",S,1),("Supertonic, sid 2",S,2),("Supertonic, sid 4",S,4),("Kokoro, pf_dora",K,42)]
os.makedirs("cat",exist_ok=True); fs=[]; t=0; table=[]
for i,(n,e,sid) in enumerate(L):
    parts=[]
    for txt in (f"Voz {N[i]}.",F):
        a,sr=say(e,txt,sid=sid); a=np.array(a); on=np.nonzero(abs(a)>.01*abs(a).max())[0]; a=a[max(0,on[0]-800):on[-1]+int(.08*sr)]
        parts+=[a,np.zeros(int(sr*.4))]
    f=f"cat/{i}.wav"; sf.write(f,np.concatenate(parts+[np.zeros(int(sr*.5))]),sr)
    subprocess.run(["ffmpeg","-v","error","-y","-i",f,"-af","loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100","-ac","1",f"cat/n{i}.wav"],check=True)
    d=sf.info(f"cat/n{i}.wav").duration; table.append((i+1,n,round(t,1))); t+=d; fs.append(f"cat/n{i}.wav")
open("cat/l.txt","w").write("".join(f"file '{os.path.abspath(f)}'\n" for f in fs))
subprocess.run(["ffmpeg","-v","error","-y","-f","concat","-safe","0","-i","cat/l.txt","-b:a","128k","dez-vozes.mp3"],check=True)
for r in table: print(*r)
print(t)
