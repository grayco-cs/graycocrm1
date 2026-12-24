// SCOPEHOLE: runs the real page script of scope-test.html with stand-in phone parts; the clock is moved by hand.
// usage: node tools/tests/test_SCOPEHOLE_fn.cjs [repo]
const fs=require('fs'),vm=require('vm');const html=fs.readFileSync(require('path').join(process.argv[2]||'.','scope-test.html'),'utf8');
const scr=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
let NOW=Date.parse('2026-12-28T15:00:00Z');const RD=Date;class FD extends RD{constructor(...a){a.length?super(...a):super(NOW)}static now(){return NOW}}
const timers=[];const later=(f,ms)=>{timers.push({f,at:NOW+(ms||0)});return timers.length};
const flush=async()=>{for(let i=0;i<60;i++)await new Promise(r=>setImmediate(r));};
const go=async(sec,data=true)=>{const end=NOW+sec*1000;while(NOW<end){NOW+=1000;for(const t of timers.splice(0)){if(t.at<=NOW)t.f();else timers.push(t);}if(data&&(NOW/1000)%3===0)recs.filter(r=>r.state==='recording').forEach(r=>r.ondataavailable&&r.ondataavailable({data:{size:4000,arrayBuffer:async()=>new ArrayBuffer(8)}}));ticks.forEach(f=>f());await flush();}};
const recs=[],ticks=[],said=[];class MR{constructor(st,o){this.state='inactive';recs.push(this)}static isTypeSupported(){return true}start(){this.state='recording'}stop(){if(this.state==='inactive')return;this.state='inactive';this.onstop&&later(()=>this.onstop&&this.onstop())}}
const track=k=>({kind:k,readyState:'live',muted:false,stop(){this.readyState='ended'}});class MS{constructor(t){this.t=t||[]}getTracks(){return this.t}getAudioTracks(){return this.t.filter(x=>x.kind==='audio')}getVideoTracks(){return this.t.filter(x=>x.kind==='video')}}
const st={walks:new Map(),pieces:new Map()};let opened=[];
const idb={open(n,v){opened.push(n);const r={result:{createObjectStore:()=>({createIndex(){}}),close(){},transaction(){const t={objectStore:name=>{const M=st[name],Q=f=>{const q={};q.result=f();return q};return {put:o=>Q(()=>{M.set(o.id||o.k,structuredClone(o))}),getAll:()=>Q(()=>[...M.values()].map(x=>structuredClone(x))),delete:k=>Q(()=>M.delete(k)),clear:()=>Q(()=>M.clear()),index:()=>({getAll:c=>Q(()=>[...M.values()].filter(x=>x.c===c))})}}};setImmediate(()=>t.oncomplete&&t.oncomplete());return t}}};setImmediate(()=>r.onsuccess&&r.onsuccess());return r}};
const mk=tag=>{const h={};const e={tag,style:{},dataset:{},children:[],isConnected:true,h,innerHTML:'',textContent:'',addEventListener:(k,f)=>{h[k]=f},removeEventListener(){},setAttribute(){},getAttribute(){return null},appendChild(c){return c},remove(){},contains:()=>true,replaceWith(){},focus(){},querySelector:q=>q==='video'?vid:any(),querySelectorAll:()=>[],classList:{add(){},remove(){},toggle(){}},getContext:()=>({drawImage(){}}),toBlob(f){f(new Blob([new Uint8Array(9)]))},toDataURL:()=>''};return e;};
const any=()=>{const e=mk('x');e.querySelector=()=>any();return e;};const vid={videoWidth:640,videoHeight:480,readyState:4,play:async()=>{},style:{}};const ids={};
const load=()=>{const D={createElement:mk,getElementById:i=>i==='gcSw'?null:i==='gcsw-css'?mk('style'):(ids[i]=ids[i]||mk(i)),head:mk('head'),body:mk('body'),addEventListener(){},removeEventListener(){},visibilityState:'visible'};
 const W={document:D,navigator:{userAgent:'Mozilla/5.0 (Linux; Android 14)',onLine:true,mediaDevices:{getUserMedia:async o=>new MS([track(o.audio?'audio':'video')])}},indexedDB:idb,localStorage:{getItem:()=>null,setItem(){}},setTimeout:later,clearTimeout(){},setInterval:f=>{ticks.push(f);return ticks.length},clearInterval(){},Date:FD,MediaRecorder:MR,MediaStream:MS,Blob,URL:{createObjectURL:()=>'blob:x',revokeObjectURL(){}},Image:class{set src(v){setImmediate(()=>this.onerror())}},matchMedia:()=>({matches:false}),addEventListener(){},MutationObserver:class{observe(){}},structuredClone,Promise,console,scrollTo(){}};W.window=W;W.self=W;W.globalThis=W;vm.createContext(W);scr.forEach(s=>vm.runInContext(s,W));return {W,D};};
let P;const SW=()=>P.W._gcScopeWalk,X=()=>SW().state();
const tap=async(a,v='')=>{const root=lastRoot();const b=mk('button');b.getAttribute=k=>k==='data-a'?a:k==='data-v'?v:null;b.closest=()=>b;root.h.click({target:b,preventDefault(){},stopPropagation(){}});await flush();};
let roots=[];const lastRoot=()=>roots[roots.length-1];const boot=()=>{ticks.length=0;recs.forEach(r=>r.state='inactive');recs.length=0;timers.length=0;P=load();const ap=P.D.body;ap.appendChild=c=>{roots.push(c);return c;};};
const state=()=>[...st.walks.values()].map(w=>({state:w.state,mode:w.mode,quiet:w.quiet,gaps:w.gaps,clips:w.clips.map(c=>c.kind+' '+Math.round(c.start)+'-'+Math.round(c.end))}));
let ok=0,bad=0;const t=(m,c,x)=>{c?ok++:bad++;console.log((c?'  ok   ':'  FAIL ')+m+(c?'':'  '+JSON.stringify(x)));};
const fresh=async()=>{st.walks.clear();st.pieces.clear();boot();await flush();await SW().open('TEST1');await flush();};
(async()=>{
 /* the app is closed in the just-photos time, later a call takes the microphone: both holes are named */
 await fresh();await tap('go','voice');await go(60);await tap('turn','photo');await go(63);
 boot();await flush();await SW().open('TEST1');await flush();await tap('goon',X().walks[0].id);await tap('resume');await go(60);
 SW()._halt('a call or another app took the microphone');await flush();await go(300,false);await tap('resume');await go(60);await tap('done');await go(5);
 let w=state()[0];t('app closed in the just-photos time, then a call: the call is in the list',w.gaps.some(g=>/call/.test(g.why)&&g.end-g.start>=299),w);t('and the time the app was closed',w.gaps.some(g=>/closed/.test(g.why)),w);
 await fresh();await tap('go','voice');await go(60);await tap('turn','photo');await go(5);await tap('oneend');await go(5);
 t('voice, just photos, none taken, Done: the list opens, the walk is finished',X().screen==='list'&&state()[0].state==='look',state());
 await fresh();await tap('go','voice');await go(30);await tap('turn','photo');await go(60);await tap('turn','voice');await go(30);SW()._halt('a call');await flush();await go(120,false);await tap('resume');await go(30);await tap('done');await go(5);
 w=state()[0];t('just photos by choice is no hole, the call after it is',w.gaps.length===1&&w.gaps[0].why==='a call',w);
 /* another tab changed the walk after this one read it */
 const id=[...st.walks.keys()][0],o=st.walks.get(id);st.walks.set(id,Object.assign(structuredClone(o),{name:'Changed in tab two',ch:(o.ch||0)+5000}));
 await SW().kept();await flush();await SW().up();await go(3);t('two tabs: the older one does not write over the newer walk',st.walks.get(id).name==='Changed in tab two',st.walks.get(id).name);
 console.log('SCOPEHOLE_fn '+ok+'/'+(ok+bad));process.exit(bad?1:0);
})().catch(e=>{console.log('THREW',e.stack.split('\n').slice(0,4).join(' | '));process.exit(1)});
