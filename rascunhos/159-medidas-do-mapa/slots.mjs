// slots.mjs dir de ate : por semicolcheia, prova da guitarra, subida na guitarra, na bateria e na mistura
import fs from 'node:fs'; const [d,a,z]=[process.argv[2],+process.argv[3],+process.argv[4]];
let src=fs.readFileSync((process.env.JS||'v42_js')+'/ear.js','utf8').replace(/from '\.\//g,`from '${process.cwd()}/${process.env.JS||'v42_js'}/`)+'\nexport {flux,middle,doubts as D,trace,FPS as F,expertOf,level0};const level0=0;';
src=src.replace("const rate = Float64Array.from","globalThis.dbg={proof,at,force,sense,root,times,led};const rate = globalThis.dbg.rate= Float64Array.from");
fs.writeFileSync('/tmp/ear_dbg.mjs',src);
const E=await import('/tmp/ear_dbg.mjs'),T=await import('./v42_js/transcribe.js');
const read=f=>{const b=fs.readFileSync(f);return new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))};
const st=Object.fromEntries(['voz','bateria','baixo','guitarra'].map(k=>[k,read(`${d}/faixa_${k}.f32`)])),mix=read(d+'/mono.f32');
const r=E.listen(mix,st,['guitarra']).guitarra,g=globalThis.dbg;
const fl=Object.fromEntries([['mix',mix],...Object.entries(st)].map(([k,v])=>{const b=E.bands(v);return[k,E.flux(b,b.n)]}));
const ms=r.beats;const top=(f,t)=>{let v=0;for(let k=Math.max(0,t-4);k<=t+4;k++)v=Math.max(v,f[k]||0);return v};
for(let b=0;b<Math.min(g.root.length,ms.length-1);b++){ if(ms[b]<a*1000||ms[b]>=z*1000)continue;let s=`${(ms[b]/1000).toFixed(2)} b${b} r${g.root[b]}x${g.times[g.root[b]].length}${g.led[g.root[b]]?'S':' '} `;
 for(let q=0;q<4;q++){const i=b*4+q,t=Math.round((ms[b]+(ms[b+1]-ms[b])*q/4)*E.F/1000);const hit=r.notes[3].find(x=>Math.abs(x[0]-t*1000/E.F)<40);
 s+=`| ${g.proof[i].toFixed(1).padStart(4)} m${top(fl.mix,t).toFixed(2)} b${top(fl.bateria,t).toFixed(2)} g${top(fl.guitarra,t).toFixed(2)} ${hit?'#':' '}`}
 console.log(s)}
