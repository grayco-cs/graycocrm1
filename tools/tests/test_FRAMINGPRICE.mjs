// FRAMINGPRICE — framing from the estimate builder: labor never silently $0, owner $/LF-of-wall default,
// sizes + height on the lines, wood not counted twice, Quick Build priced in the right units.
import { computer, signIn, sleep, cset, resetCloud, ACCOUNTS } from '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const R=[]; const ok=(n,c,i)=>{R.push(!!c);console.log((c?'PASS ':'FAIL ')+n+(i!==undefined?'  '+JSON.stringify(i).slice(0,600):''));};
resetCloud();
const ADM=Object.keys(ACCOUNTS).find(e=>ACCOUNTS[e].role==='admin');   // the harness's owner sign-in
cset('users',[{id:'u1',name:'Owner Test',email:ADM,role:'Admin',payType:'owner',active:true}]);
const A=await computer(ADM,{build:process.argv[2]});
const errs=[]; A.page().on('pageerror',e=>errs.push(String(e.message).slice(0,200)));
await signIn(A,ADM,15000); await sleep(8000);
await A.ev(()=>window._setView('estbuilder')); await sleep(4000);
const calcTab=()=>A.ev(()=>{ const t=[...document.querySelectorAll('#gc-est-wrap .tab')].find(x=>/calc/i.test(x.textContent)); t&&t.click(); });
await calcTab(); await sleep(1500);
const set=async(id,v,ev='input')=>A.ev(([id,v,ev])=>{const e=document.getElementById(id); e.value=v; e.dispatchEvent(new Event(ev,{bubbles:true}));},[id,v,ev]);
const fr=()=>A.ev(()=>(cc2.fr&&cc2.fr.lines||[]).map(l=>({d:l.desc,c:+l.cost,q:+l.qty,t:l.type,u:l.unit||''})));
const ext=l=>l.c*l.q;

// ── owner setting ──
let st=await A.ev(()=>({v:settings.frWallLaborLF, rate:_frWallRate(), el:!!document.getElementById('set-fr-wall-lf'), dis:document.getElementById('set-fr-wall-lf')&&document.getElementById('set-fr-wall-lf').disabled}));
ok('owner setting: $5.00 per LF of WALL, in Settings', st.v===5&&st.rate===5&&st.el, st);
await A.ev(()=>loadSettingsUI()); st=await A.ev(()=>({dis:document.getElementById('set-fr-wall-lf').disabled, can:_frCanSetWallRate()}));
ok('owner can edit it', st.can===true&&st.dis===false, st);

// ── default labor choice is $/LF of wall at the owner rate ──
await set('fr-type','metal','change'); await sleep(300);
st=await A.ev(()=>({o:document.getElementById('fr-labor-opt').value, r:document.getElementById('fr-labor-rate').value}));
ok('framing labor defaults to $ per LF of wall at $5.00', st.o==='wall'&&st.r==='5.00', st);

// ── Owner's example: two metal partition zones, 3-5/8" 20ga, 95 LF @ 16ft and 50 LF @ 5ft ──
// (the bid that went out as "Metal studs 1,424 LF / track 190 LF / studs 240 LF / track 100 LF" and no labor)
await A.ev(()=>{ frZones=[]; });
await set('fr-stud-size','0.650','change'); await set('fr-track-size','0.625','change');
await set('fr-oc','16','change');
await set('fr-lf','95'); await set('fr-ht','16'); await sleep(200); await A.ev(()=>addFrZone()); await sleep(400);
await set('fr-lf','50'); await set('fr-ht','5'); await sleep(200); await A.ev(()=>addFrZone()); await sleep(400);
let L=await fr();
console.log('OWNER EXAMPLE lines:'); L.forEach(l=>console.log('   ',l.t.padEnd(8),('$'+ext(l).toFixed(2)).padStart(10),' ',l.d));
const st1=L.find(l=>/metal studs/i.test(l.d)&&/1,424 LF of stud/.test(l.d));
ok('zone 1 studs: 3-5/8" 20ga, 16ft walls, 89 pcs × 16ft = 1,424 LF of stud, 95 LF of wall — $925.60 (OWNANS: $0.65/LF)', st1&&/3-5\/8"? 20ga/.test(st1.d)&&/16ft walls/.test(st1.d)&&/89 pcs/.test(st1.d)&&/95 LF of wall/.test(st1.d)&&Math.abs(ext(st1)-925.6)<0.01, st1);
const tr1=L.find(l=>/metal track/i.test(l.d)&&/= 190 LF/.test(l.d));
ok('zone 1 track: 3-5/8" 20ga, top + bottom 2 × 95 LF of wall = 190 LF — $118.75', tr1&&/3-5\/8" 20ga/.test(tr1.d)&&Math.abs(ext(tr1)-118.75)<0.01, tr1);
const st2=L.find(l=>/240 LF of stud/.test(l.d)), tr2=L.find(l=>/= 100 LF/.test(l.d)&&/track/i.test(l.d));
ok('zone 2 studs 240 LF ($156.00) and track 100 LF ($62.50), sized, 5ft walls', st2&&tr2&&/5ft walls/.test(st2.d)&&Math.abs(ext(st2)-156)<0.01&&Math.abs(ext(tr2)-62.5)<0.01, [st2,tr2]);
const lab=L.filter(l=>l.t==='labor');
ok('labor is there: 95 LF × $5 × 1.5 (16ft = tall wall, OWNANS) = $712.50 and 50 LF × $5 = $250 (LF of wall, not stud LF)', lab.length===2&&lab.some(l=>Math.abs(l.c-712.5)<0.01&&/95 LF of wall/.test(l.d))&&lab.some(l=>Math.abs(l.c-250)<0.01&&/50 LF of wall/.test(l.d)), lab);
const matPre=L.filter(l=>l.t==='material').reduce((s,l)=>s+ext(l),0), labC=lab.reduce((s,l)=>s+ext(l),0);
const sell=await A.ev(([m,l])=>({sell:taxed(m)*settings.matMult+l*settings.labMult, mm:settings.matMult, lm:settings.labMult, tax:settings.tax}),[matPre,labC]);
console.log('OWNER EXAMPLE totals: material pre-tax $'+matPre.toFixed(2)+', labor cost $'+labC.toFixed(2)+', sell $'+sell.sell.toFixed(2), sell);
ok('material $1,262.85 pre-tax (studs at $0.65); labor $962.50 (tall wall × 1.5)', Math.abs(matPre-1262.85)<0.01&&Math.abs(labC-962.5)<0.01, [matPre,labC]);

// a zone saved on "floor SF" with no Floor SF (the way these bids lost their labor) now prices its wall run
await A.ev(()=>{ frZones=[{id:'fzX',name:'Old zone',lf:95,ht:16,oc:16,doors:0,wins:0,type:'metal',laborOpt:'sf',laborMode:'floor',laborRate:5.5,floorSF:0,studSize:0.625,trackSize:0.625,waste:5,mult:'type'}]; renderFrZones(); });
L=await fr();
ok('old floor-SF zone with no Floor SF: labor 95 LF × $5 × 1.5 (16ft tall wall) = $712.50 (was "no labor"), size found from price', L.some(l=>l.t==='labor'&&Math.abs(l.c-712.5)<0.01), L);
ok('old zone studs still get a size label', L.some(l=>/3-5\/8" 20ga/.test(l.d)&&/1,424 LF of stud/.test(l.d)), L.map(l=>l.d));
await A.ev(()=>{ frZones=[]; renderFrZones(); });

// ── Worked example: 2,000 SF house, 200 LF wall, 9ft, 16" OC, wood ──
await set('fr-type','wood','change'); await sleep(300);
await set('fr-lf','200'); await set('fr-ht','9'); await set('fr-oc','16','change'); await set('fr-doors','0'); await set('fr-wins','0'); await sleep(300);
L=await fr();
console.log('WOOD 200 LF @ 9ft, labor by LF of wall:'); L.forEach(l=>console.log('   ',l.t.padEnd(8),('$'+ext(l).toFixed(2)).padStart(10),' ',l.d,'| qty',l.q,'@',l.c));
const studLines=L.filter(l=>/stud/i.test(l.d)&&l.t==='material');
ok('wood: ONE stud line (was counted twice): 183 studs × 9ft + 400 LF top plate = 2,047 LF', studLines.length===1&&studLines[0].q===2047, studLines);
const plates=L.filter(l=>/plate/i.test(l.d)&&l.t==='material');
ok('wood: bottom plate 200 LF once, no second "Plates 2 top + 1 bottom" line', plates.filter(l=>/bottom/i.test(l.d)).length===1&&!L.some(l=>/Plates 2 top/.test(l.d)), plates);
ok('wood labor default: 200 LF of wall × $5 = $1,000', L.some(l=>l.t==='labor'&&Math.abs(l.c-1000)<0.01), L.filter(l=>l.t==='labor'));
await set('fr-labor-opt','sf','change'); await sleep(300);
L=await fr();
ok('new construction with no Floor SF: labor not dropped — 200 LF × $5 = $1,000', L.some(l=>l.t==='labor'&&Math.abs(l.c-1000)<0.01), L.filter(l=>l.t==='labor'));
await set('fr-floorsf','2000'); await sleep(300);
L=await fr();
console.log('WOOD 200 LF @ 9ft, new construction 2,000 floor SF:'); L.forEach(l=>console.log('   ',l.t.padEnd(8),('$'+ext(l).toFixed(2)).padStart(10),' ',l.d));
ok('new construction 2,000 floor SF × $5.50 = $11,000', L.some(l=>l.t==='labor'&&Math.abs(l.c-11000)<0.01), L.filter(l=>l.t==='labor'));
await set('fr-floorsf',''); await set('fr-labor-opt','wall','change'); await sleep(200);

// ── metal single calc has sizes too ──
await set('fr-type','metal','change'); await sleep(300); await set('fr-stud-size','0.650','change'); await set('fr-track-size','0.625','change');
await set('fr-lf','200'); await set('fr-ht','9'); await sleep(300);
L=await fr();
console.log('METAL 200 LF @ 9ft:'); L.forEach(l=>console.log('   ',l.t.padEnd(8),('$'+ext(l).toFixed(2)).padStart(10),' ',l.d));
ok('metal: stud line says 3-5/8" 20ga, 9ft walls, LF of stud vs 200 LF of wall; labor $1,000', L.some(l=>/Metal studs 3-5\/8"? 20ga, 9ft walls/.test(l.d)&&/200 LF of wall/.test(l.d))&&L.some(l=>/Metal track 3-5\/8" 20ga/.test(l.d)&&l.q===400)&&L.some(l=>l.t==='labor'&&Math.abs(l.c-1000)<0.01), L);

// ── Quick Build ──
const qb=await A.ev(()=>{ const s=(id,v)=>{const e=document.getElementById(id); if(e) e.value=v;};
  s('qb-lf','200'); s('qb-ht','9'); s('qb-oc','16'); s('qb-floorsf',''); s('qb-doors','0'); s('qb-frtype','metal');
  ['qb-drywall','qb-insulation','qb-paint','qb-floor','qb-ceiling'].forEach(id=>{const e=document.getElementById(id); if(e) e.checked=false;});
  const n0=lines.length; buildQuick(); return lines.slice(n0).map(l=>({d:l.desc,c:+l.cost,q:+l.qty,t:l.type})); });
console.log('QUICK BUILD metal 200 LF @ 9ft:'); qb.forEach(l=>console.log('   ',l.t.padEnd(8),('$'+(l.c*l.q).toFixed(2)).padStart(10),' ',l.d));
ok('Quick Build: studs/track priced (were $0), labor 200 LF of wall × $5 = $1,000 (was $5.50 × 1,800 wall SF)', qb.some(l=>/Metal studs/.test(l.d)&&l.c>0&&l.q>0)&&qb.some(l=>/Metal track/.test(l.d)&&l.c>0)&&qb.some(l=>l.t==='labor'&&Math.abs(l.c-1000)<0.01), qb);

ok('no page errors', !errs.length, errs.slice(0,5));
console.log('RESULT', R.filter(Boolean).length+'/'+R.length);
process.exit(0);
