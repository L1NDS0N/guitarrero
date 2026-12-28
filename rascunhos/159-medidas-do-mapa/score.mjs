// mede contra a resposta: certas, acha, duplas em nota solta, direção da pista, riffs iguais
import fs from 'node:fs';import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';import {fileURLToPath} from 'node:url';
const bits=m=>m.toString(2).replace(/0/g,'').length,low=m=>31-Math.clz32(m&-m);
if(!isMainThread){const {js,dirs}=workerData;const {listen}=await import(js+'/ear.js');const read=f=>{const b=fs.readFileSync(f);return new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))};
 for(const dir of dirs){const stems=Object.fromEntries(['voz','bateria','baixo','guitarra'].map(k=>[k,read(`${dir}/faixa_${k}.f32`)]));const mix=read(dir+'/mono.f32'),P=JSON.parse(fs.readFileSync(dir+'/partes.json')),c=listen(mix,stems,['guitarra'],0).guitarra,want=P.guitarra;
  if(!c){parentPort.postMessage({dir,nada:1});continue}
  const r={dir:dir.split('/').pop(),bpm:Math.round(60000/((c.beats[24]-c.beats[8])/16)),real:P.bpm};
  for(const [name,k] of [['D',2],['X',3]]){const N=c.notes[k],near=t=>want.reduce((b,g)=>Math.abs(g[0]-t)<=60&&(!b||Math.abs(g[0]-t)<Math.abs(b[0]-t))?g:b,null),h=N.map(n=>near(n[0]));
   const o={n:N.length,certas:h.filter(Boolean).length,true:want.length,acha:want.filter(g=>N.some(n=>Math.abs(n[0]-g[0])<=60)).length};
   let sd=0,ds=0,ch=0,dc=0;h.forEach((g,i)=>{if(!g)return;const d=bits(N[i][4])>1;if(g[2].length>1){ch++;dc+=d}else{sd++;ds+=d}});Object.assign(o,{soltas:sd,duplaErrada:ds,acordes:ch,duplaCerta:dc});
   let dir_=0,ok=0;for(let i=1;i<N.length;i++){const a=h[i-1],b=h[i];if(!a||!b||a===b||a[2].length>1||b[2].length>1||b[0]-a[0]>700)continue;dir_++;const s=Math.sign(b[2][0]-a[2][0]),l=Math.sign(low(N[i][4])-low(N[i-1][4]));ok+=s===l}Object.assign(o,{pares:dir_,rumo:ok});
   let lo=0,lg=0,sh=0,sl=0;h.forEach((g,i)=>{if(!g)return;if(g[1]>=700){lo++;lg+=N[i][1]>=g[1]*.5}else if(g[1]<300){sh++;sl+=N[i][1]>0}});Object.assign(o,{longas:lo,longaOk:lg,curtas:sh,curtaLonga:sl});
   if(P.form){const L=8*60000/P.bpm,sec=[...P.form].map((f,i)=>[f,N.filter(n=>n[0]>=i*L-40&&n[0]<(i+1)*L-40).map(n=>[n[0]-i*L,n[4]])]);let same=0,all=0;for(const f of 'AB'){const s=sec.filter(x=>x[0]===f).map(x=>x[1]);for(let i=1;i<s.length;i++){all+=Math.max(s[0].length,s[i].length);same+=s[i].filter(n=>s[0].some(m=>Math.abs(m[0]-n[0])<=50&&m[1]===n[1])).length}}Object.assign(o,{rep:all,igual:same})}
   r[name]=o}
  parentPort.postMessage(r)}
}else{const [js,...a]=process.argv.slice(2),v=a[0]==='-v';const dirs=v?a.slice(1):a,out=[];
 await Promise.all([0,1,2,3].map(i=>new Promise((ok,no)=>{const w=new Worker(fileURLToPath(import.meta.url),{workerData:{js,dirs:dirs.filter((_,j)=>j%4===i)}});w.on('message',m=>out.push(m));w.on('exit',ok);w.on('error',no)})));
 const show=(t,rs)=>{for(const k of ['D','X']){const S={};for(const r of rs)if(r[k])for(const [a,b] of Object.entries(r[k]))S[a]=(S[a]??0)+b;const p=(a,b)=>S[b]?Math.round(100*S[a]/S[b])+'%':'-';console.log(t.padEnd(10),k,'n',S.n,'certas',p('certas','n'),'acha',p('acha','true'),'duplaEmSolta',p('duplaErrada','soltas'),'duplaEmAcorde',p('duplaCerta','acordes'),'rumo',p('rumo','pares'),'longaOk',p('longaOk','longas'),'curtaVirouLonga',p('curtaLonga','curtas'),'riffIgual',p('igual','rep'))}};
 const g={};for(const r of out)(g[(r.dir??'').replace(/\d+$/,'')]??=[]).push(r);if(v)for(const r of out.sort((a,b)=>a.dir<b.dir?-1:1))show(r.dir+' '+r.bpm+'/'+r.real,[r]);for(const k of Object.keys(g).sort())show(k,g[k]);for(const[n,f]of[['PESADAS',r=>r.real],['ANTIGAS',r=>!r.real]])show(n,out.filter(f))}
