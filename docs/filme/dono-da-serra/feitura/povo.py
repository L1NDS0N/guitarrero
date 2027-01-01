from tts import *
S=superton();K=kokoro()
T=["Pois eu comprei o milho na feira e ainda sobrou para a pamonha de domingo.","Rapaz, a festa vai até de manhã, pode avisar lá em casa que eu demoro.","Menina, você viu o vestido dela? Uma beleza, todo de chita.","O sanfoneiro chegou cedo, já tomou dois cafés e quer outro.","Choveu lá para os lados da serra, o roçado está uma maravilha.","Traga mais um caldo para esta mesa, por favor, que o povo está com fome."]
for i,(t,e,sid) in enumerate(zip(T,(S,S,S,K,S,K),(5,7,2,42,8,43))):
    a,sr=say(e,t,sid=sid); sf.write(f"pov/{i}.wav",a,sr)
