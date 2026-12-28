# med.py musica arquivo... : por trecho de 8 compassos, notas/s, duplas, longas contra a força do som
import json,sys,numpy as np
d=sys.argv[1]; R=22050
st={k:np.fromfile(f'{d}/faixa_{k}.f32',dtype='<f4') for k in('voz','bateria','baixo','guitarra')}; mix=np.fromfile(f'{d}/mono.f32',dtype='<f4')
def db(v,a,z): v=v[int(a*R/1000):int(z*R/1000)]; return 20*np.log10(np.sqrt((v**2).mean())+1e-6) if len(v) else -99
C={f:json.load(open(f'{d}/{f}.json')) for f in sys.argv[2:]}
b=C[sys.argv[2]]['beats']; step=16
print(d,'batida',round(np.median(np.diff(b))),'ms')
print('trecho     mix  gui  voz  bat |'+' | '.join(f'{f:^25}' for f in C)+'   (Dificil n/s dup% lon% ; Expert n/s dup% lon%)')
T={f:np.zeros(7) for f in C}
for i in range(0,len(b)-1,step):
  a,z=b[i],b[min(i+step,len(b)-1)]
  if a>len(mix)/R*1000: break
  row=f'{int(a/60000)}:{int(a/1000)%60:02d}-{int(z/60000)}:{int(z/1000)%60:02d} '+' '.join(f'{db(v,a,z):4.0f}' for v in(mix,st["guitarra"],st["voz"],st["bateria"]))+' |'
  for f,c in C.items():
    for D in(2,3):
      n=[x for x in c['notes'][D] if a<=x[0]<z]; k=max(1,len(n))
      row+=f' {len(n)/(z-a)*1000:4.1f} {100*sum(bin(x[5]).count("1")>1 for x in n)//k:3d} {100*sum(x[1]>0 for x in n)//k:3d}'
    row+=' |'
  print(row)
for f,c in C.items():
  for D in(0,1,2,3):
    n=c['notes'][D]; s=len(mix)/R; print(f,'FMDE'[D],len(n),f'{len(n)/s:.2f}/s dup {100*sum(bin(x[5]).count("1")>1 for x in n)/len(n):.0f}% longas {100*sum(x[1]>0 for x in n)/len(n):.0f}% tempo segurando {100*sum(x[1] for x in n)/1000/s:.0f}%')
