from tts import *
import numpy as np, os
os.makedirs("fal",exist_ok=True); S=superton()
L={"n1":(9,"Em Pedra do Causo, quando a lua enche, a serra tem dono.",.92),"n2":(9,"Dizem que ele desce pelo mato sem pisar em folha seca.",.95),"n3":(9,"Quase nunca.",.92),
"z1":(1,"Nenzinha! Isso foi lobisomem?",1.0),"e1":(4,"Foi não, Zefinha. É Tião afinando a guitarra.",1.0),"z2":(1,"Pois hoje afinou melhor do que ontem.",.97)}
for k,(sid,t,v) in L.items():
    for take in range(3):
        a,sr=say(S,t,sid=sid,speed=v,steps=24+take*4); a=np.array(a); on=np.nonzero(abs(a)>.012*abs(a).max())[0]; a=a[max(0,on[0]-900):on[-1]+3000]; sf.write(f"fal/{k}_{take}.wav",a,sr)
