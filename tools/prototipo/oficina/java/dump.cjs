const fs=require('fs'),{execFileSync:x}=require('child_process');const meta=JSON.parse(fs.readFileSync('../../rel/meta.json'));
(async()=>{const e=(await WebAssembly.instantiate(fs.readFileSync('t.wasm'),{})).instance.exports,m=meta.find(m=>m.n==='cururu'),W=m.w+m.w%2;
const g=x('python3',['-c',"import sys;from PIL import Image;sys.stdout.buffer.write(Image.open('../../rel/cururu.webp').convert('L').tobytes())"],{maxBuffer:1e8}),o=Buffer.alloc(10*m.w*m.h);
[0,1,2,3,4,7,5,6,8,9].forEach((k,i)=>{for(let y=0;y<m.h;y++)for(let a=0;a<m.w;a++)o[(k*m.h+y)*m.w+a]=g[((i>>1)*m.h+y)*W*2+(i%2)*W+a]});fs.writeFileSync('c.raw',o);
const p=e.fig_at(0,m.w,m.h);new Uint8Array(e.memory.buffer).set(o,p);const all=[];for(let s=0;s<20;s++){e.scene(357,616,130,178.5,342,1);e.stick(0,0,0,1,0);e.paint(s,0,0);all.push(Buffer.from(new Uint8Array(e.memory.buffer).slice(e.out_at(),e.out_at()+357*616*4)))}fs.writeFileSync('w.raw',Buffer.concat(all))})()
