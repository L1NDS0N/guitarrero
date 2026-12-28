// separa em paralelo e guarda faixa_*.f32 (mono 22050) e mono.f32
import fs from 'node:fs'; import {fileURLToPath} from 'node:url'; import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
const R='/home/user/guitarrero/web/'; const {Engine,NETS,Sound}=await import(R+'js/separa.js');
const at=R+'assets/ouvido/', read=f=>{const b=fs.readFileSync(f);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)}; const sh=n=>new Float32Array(new SharedArrayBuffer(4*n));
if(!isMainThread){const{left,right,from,to,nets}=workerData,m=new WebAssembly.Module(read(at+'motor.wasm')),e=new Engine(m),s=new Sound(m,left,right),out=nets.map(()=>sh(left.length>>1));for(const k of nets)e.load(k,read(at+k+'.net'));for(let i=from;i<to;i++){const mag=s.piece(i);s.give(i,nets.map(k=>e.run(k,mag)),out)}parentPort.postMessage(out)}
else for(const dir of process.argv.slice(2)){const a=new Float32Array(read(dir+'/mix.f32')),n=a.length>>1,left=sh(n),right=sh(n),mix=new Float32Array(n>>1);for(let i=0;i<n;i++){left[i]=a[2*i];right[i]=a[2*i+1]}for(let i=0;i<mix.length;i++)mix[i]=(left[2*i]+left[2*i+1]+right[2*i]+right[2*i+1])/4;
const nets=[...NETS],count=new Sound(new WebAssembly.Module(read(at+'motor.wasm')),left,right).count,crew=Math.min(4,count);
const parts=await Promise.all(Array.from({length:crew},(_,i)=>new Promise((ok,no)=>{const w=new Worker(fileURLToPath(import.meta.url),{workerData:{left,right,nets,from:Math.floor(count*i/crew),to:Math.floor(count*(i+1)/crew)}});w.on('message',ok);w.on('error',no)})));
nets.forEach((k,i)=>{const o=Float32Array.from(parts[0][i]);for(const p of parts.slice(1))for(let j=0;j<o.length;j++)o[j]+=p[i][j];fs.writeFileSync(`${dir}/faixa_${k}.f32`,o)});fs.writeFileSync(dir+'/mono.f32',mix)}
