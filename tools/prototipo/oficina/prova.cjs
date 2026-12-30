const fs=require('fs'),{execFileSync:x}=require('child_process');const meta=JSON.parse(fs.readFileSync('rel/meta.json'));
(async()=>{const e=(await WebAssembly.instantiate(fs.readFileSync('tinta.wasm'),{})).instance.exports;const mem=()=>new Uint8Array(e.memory.buffer);
const load=(s,n)=>{const m=meta.find(m=>m.n===n),W=m.w+m.w%2;const g=x('python3',['-c',`import sys;from PIL import Image;sys.stdout.buffer.write(Image.open('rel/${n}.webp').convert('L').tobytes())`],{maxBuffer:1e8});const p=e.fig_at(s,m.w,m.h),o=mem(),ord=[0,1,2,3,4,7,5,6];ord.forEach((k,i)=>{for(let y=0;y<m.h;y++)for(let a=0;a<m.w;a++)o[p+(k*m.h+y)*m.w+a]=g[((i>>1)*m.h+y)*W*2+(i%2)*W+a]});return m};
const w=357,h=616,R=130,looks=[[0,'cururu'],[1,'lacrau'],[2,'louva'],[0,'boi'],[1,'morcego'],[2,'cascavel']],all=[];
for(const [s,n] of looks){const m=load(0,n);let t=[];for(let k=0;k<5;k++){const a=performance.now();e.scene(w,h,R,w/2,h*.555,1);e.stick(0,m.cx,m.cy,1,0);e.paint(s,0,0);t.push(performance.now()-a)}console.log(n,s,'ms',t.map(v=>v.toFixed(0)).join(' '));all.push(Buffer.from(mem().slice(e.out_at(),e.out_at()+w*h*4)))}
fs.writeFileSync('p.raw',Buffer.concat(all))})()
