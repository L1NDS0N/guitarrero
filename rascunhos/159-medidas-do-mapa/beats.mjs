// encaixe da grade na bateria, por pedaço de 20 s: beats.mjs JSDIR dirs
import fs from 'node:fs';const [js,...ds]=process.argv.slice(2);const src0=fs.readFileSync(js+"/ear.js","utf8");const src=fs.readFileSync(js+'/ear.js','utf8').replace(/from '\.\//g,`from '${fs.realpathSync(js)}/`)+`\nexport {flux,middle,pace,FPS as F,${src0.includes("function follow")?"follow":""}};`;const tmp=`/tmp/ear_b${process.pid}.mjs`;fs.writeFileSync(tmp,src);
const E=await import(tmp),T=await import(fs.realpathSync(js)+'/transcribe.js');
const read=f=>{const b=fs.readFileSync(f);return new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))};
for(const d of ds){const b=E.bands(read(d+'/faixa_bateria.f32')),f=E.flux(b,b.n),mid=E.middle(f,40),h=[],beat=E.rhythm(read(d+'/mono.f32'));
for(let t=3;t<f.length-3;t++)if(f[t]>mid[t]*1.5+.12&&[1,2,3].every(k=>f[t]>=f[t-k]&&f[t]>f[t+k]))h.push([t+(f[t-1]-f[t+1])/(2*(f[t-1]-2*f[t]+f[t+1])||1),f[t]]);
let sel;const k=f.subarray(0,beat.flux.length);const ms=T.grid(T.period?E.follow(beat.flux,k,sel=E.pace(k,T.period(beat.flux))):T.findBeats(beat.flux,p=>sel=E.pace(k,p)));
const res=(k,a,z)=>{let ok=0,w=0,c=0;for(const[t,v]of h){if(t<a*E.F||t>=z*E.F)continue;const q=T.tickAt(ms,t*1000/E.F)/192,x=q*k,i=Math.min(ms.length-2,Math.floor(q)),g=(ms[i+1]-ms[i])/k,e=Math.abs(x-Math.round(x))*g;w+=v;ok+=v*(e<18?1:0);c+=v*36/g}c/=w;return w?((ok/w-c)/(1-c)).toFixed(2):'-'};
const dur=b.n/E.F;console.log(d.split('/').pop().padEnd(10),'período',(sel.length?[...new Set(sel)]:[sel]).map(p=>(p*1000/E.F).toFixed(0)).join(','),'todo 1/2/4:',[1,2,4].map(k=>res(k,0,1e9)).join(' '),'| /4 por 20s:',Array.from({length:Math.ceil(dur/20)},(_,i)=>res(4,i*20,i*20+20)).join(' '))}
fs.unlinkSync(tmp);
