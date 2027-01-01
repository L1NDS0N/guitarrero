import sherpa_onnx as s, soundfile as sf, numpy as np, glob, sys, os
from scipy.signal import resample_poly
d=glob.glob("m/sherpa-onnx-whisper-small")[0]
r=s.OfflineRecognizer.from_whisper(encoder=d+"/small-encoder.int8.onnx",decoder=d+"/small-decoder.int8.onnx",tokens=d+"/small-tokens.txt",language="pt",task="transcribe",num_threads=4)
def f0(a,sr):
    o=[];n=int(sr*.04)
    for i in range(0,len(a)-n*2,n//2):
        w=a[i:i+n*2]; 
        if np.sqrt((w**2).mean())<.02: continue
        w=w-w.mean(); c=np.correlate(w,w,'full')[len(w)-1:]; lo,hi=int(sr/400),int(sr/60)
        k=lo+np.argmax(c[lo:hi]); 
        if c[k]>.45*c[0]: o.append(sr/k)
    o=np.array(o); return np.median(o), np.std(12*np.log2(o/np.median(o)))
for f in sys.argv[1:]:
    a,sr=sf.read(f); a=a if a.ndim==1 else a.mean(1)
    t=r.create_stream(); t.accept_waveform(16000,resample_poly(a,16000,sr).astype(np.float32)); r.decode_stream(t)
    m,v=f0(a,sr); print(f"{os.path.basename(f):26s} {m:4.0f}Hz ±{v:3.1f}st {len(a)/sr:4.1f}s | {t.result.text}")
