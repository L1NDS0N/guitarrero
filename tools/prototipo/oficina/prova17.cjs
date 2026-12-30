const fs=require('fs'),{execFileSync:x}=require('child_process');const meta=JSON.parse(fs.readFileSync('rel/meta.json'));
const NAMES='xilo neon vitral entalhado couro metal psico azulejo rupestre lambe linhas opart cacos areia ponto paete barro ferro prancha vhs'.split(' ');
const looks='entalhado:cururu couro:cabras metal:buzio psico:cascavel azulejo:cigarra rupestre:zebu lambe:baiacu linhas:morcego opart:coruja cacos:urubu areia:arua ponto:aranha paete:zebu barro:tatu ferro:guaiamum prancha:pirilampo vhs:urubu'.split(' ');
const cor=[0x2f9e3f,0xc8351f,0xe8b522,0x2c62c8,0xe07a1f,0x7a3aa8];
(async()=>{const e=(await WebAssembly.instantiate(fs.readFileSync('tinta.wasm'),{})).instance.exports;const mem=()=>new Uint8Array(e.memory.buffer);
const load=n=>{const m=meta.find(m=>m.n===n),W=m.w+m.w%2,g=x('python3',['-c',`import sys;from PIL import Image;sys.stdout.buffer.write(Image.open('rel/${n}.webp').convert('L').tobytes())`],{maxBuffer:1e8});const p=e.fig_at(0,m.w,m.h),o=mem();[0,1,2,3,4,7,5,6,8,9].forEach((k,i)=>{for(let y=0;y<m.h;y++)for(let a=0;a<m.w;a++)o[p+(k*m.h+y)*m.w+a]=g[((i>>1)*m.h+y)*W*2+(i%2)*W+a]});return m};
const w=357,h=616,A=[],B=[],b=300;let log='';looks.forEach((l,q)=>{const[s,n]=l.split(':'),k=NAMES.indexOf(s),m=load(n);let t=[];for(let r=0;r<4;r++){const a=performance.now();e.scene(w,h,130,w/2,h*.555,1);e.stick(0,m.cx,m.cy,1,0);e.paint(k,0,0);t.push(performance.now()-a)}log+=`${s} ${Math.min(...t).toFixed(0)}  `;A.push(Buffer.from(mem().slice(e.out_at(),e.out_at()+w*h*4)));
 e.scene(b,b,112,b/2,b/2,.62);e.stick(0,0,0,1,0);e.paint(k,1,cor[q%6]);B.push(Buffer.from(mem().slice(e.out_at(),e.out_at()+b*b*4)))});
console.log(log);fs.writeFileSync('p17.raw',Buffer.concat(A));fs.writeFileSync('b17.raw',Buffer.concat(B))})()
