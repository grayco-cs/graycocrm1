/* The customer portal's holidays (owner 12/31/2026: "We can have the holiday themed stuff on customer portals too"): the website's own calendar,
   colors, banner, countdown and fireworks (grayco-website: landing/holiday-head.mjs, holiday.js, holiday/), copied by tools/sync_holiday.py.
   A normal day loads nothing more than this file. Nothing here takes a tap; "reduce motion" gets the still version. A page that opens to sign a
   paper, a staff preview, a payment coming back: the colors, no fireworks. */
(function(w,d){try{if(w.__GC_PREVIEW__||/[#&?](sign|pay|paid|session_id|co)=/.test(location.hash+location.search))sessionStorage.setItem('gc_hol_open','quiet');}catch(e){}
var s=d.createElement('style');s.textContent='#gcHoliday{padding-top:calc(10px + env(safe-area-inset-top,0px))!important;z-index:5}html[data-holiday]:has(#gcHoliday) header{padding-top:14px;background:#fff}@media(max-width:999px){html[data-holiday]:has(#gcHoliday) header{padding-top:64px}html[data-holiday]:has(#gcHoliday) .hbtns{top:14px}}html[data-holiday] header{border-bottom:3px solid var(--accent)}html[data-holiday] nav.tabs button[aria-selected="true"]{box-shadow:inset 0 -3px 0 var(--accent)}html[data-holiday] .call{border-color:var(--accent)}@media(min-width:1000px){html[data-holiday] nav.tabs button[aria-selected="true"]{box-shadow:none;border-color:var(--accent)}}@media print{#gcHoliday,.gc-hd{display:none!important}}';d.head.appendChild(s);
/* owner 12/31: "If they click around on portal a firework happens but if they are scrolling or pushing buttons looking through it doesn't spam
   fireworks": a tap on an EMPTY spot = one firework there, then a pause of 6 seconds. A button, a link, a card that opens something, a field, a
   window, a drawing or a photo: never. A scroll or a swipe is no tap. */
var lastTap=0;d.addEventListener('click',function(e){var G=w.GCHoliday,t=e.target,n=Date.now(),a=d.activeElement;
if(!G||!G.nyTap||G.active()!=='newyear'||!e.isTrusted||e.defaultPrevented||n-lastTap<6000||!t||!t.closest)return;
if(t.closest('a,button,input,select,textarea,label,summary,details,canvas,img,video,iframe,dialog,[role],[onclick],[tabindex],[aria-modal],[contenteditable],#gcHoliday')&&!t.matches('main,body,html'))return;
if(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)||d.querySelector('[aria-modal=true],dialog[open]')||w.getSelection&&String(w.getSelection()))return;
if(w.getComputedStyle(t).cursor==='pointer')return;lastTap=n;G.nyTap(e.clientX,e.clientY)});
})(window,document);
(function(w,d){if(w.GCHoliday)return;var h=d.documentElement,cur='',txt='',st=null,ban=null,cn=null,got={},over={},age=0,hr=0,q='';
function p2(n){return(n<10?'0':'')+n}
function ymd(t){return t.getFullYear()+'-'+p2(t.getMonth()+1)+'-'+p2(t.getDate())}
function day(y,m,a){return new Date(y,m-1,a,12)}
function add(t,n){var x=new Date(t.getTime());x.setDate(x.getDate()+n);return x}
/* today in Memphis, wherever the visitor is */
function mem(){var t=new Date(),a;try{a=t.toLocaleDateString('en-US',{timeZone:'America/Chicago'}).split('/');if(a[2]>2e3)t=day(a[2],a[0],a[1])}catch(e){}return t}
function nth(y,m,o,n){var t=day(y,m,1);while(t.getDay()!==o)t=add(t,1);return add(t,7*(n-1))}
function last(y,m,o){var t=day(y,m+1,0);while(t.getDay()!==o)t=add(t,-1);return t}
function sp(f,e){return function(y){var t=f(y);return[add(t,-3-(e||0)),add(t,1)]}}
function on(m,a,e){return sp(function(y){return day(y,m,a)},e)}
var B='#gcHoliday{background:',US=B+'linear-gradient(90deg,#b22234 0 33%,#0a3161 33% 67%,#b22234 67%)}',N='html[data-holiday=newyear]';
var CAL={
newyear:['New Year',function(y){var r=on(1,1,1)(y);if(y===2027)r[1]=day(y,1,3);return r},'Happy New Year from all of us at GrayCo!','#0C1030','#8F6508','8,11,36','newyear',
N+'{--hHi:#EBC56E;--dark-2:#161C4C}'+N+' .top2 h1 em{color:var(--hHi)}'+N+' .top2 .k2,'+N+' .hero .kick{color:#E9D9A6}'+N+' .top2 .b2.o,'+N+' .hero .btn.o,'+N+' .callbar a:first-child,'+N+' .bar a:first-child{background:var(--hHi);color:#0C1030}'+N+' #gcHoliday{color:#F3DFA2;background:radial-gradient(60% 150% at 50% 50%,#0C1030 30%,rgba(12,16,48,0)),repeating-linear-gradient(135deg,rgba(235,197,110,.26) 0 1px,transparent 1px 9px),repeating-linear-gradient(45deg,rgba(235,197,110,.26) 0 1px,transparent 1px 9px),#0C1030}#gcHolC{margin:0 .45em;font-variant-numeric:tabular-nums}#gcHolC b{font-weight:500;display:inline-block}#gcHolC i{display:inline-block;min-width:1.3em;margin-left:.3em;text-align:right;font-style:normal;font-weight:800;color:#fff}@media(max-width:374px){#gcHoliday{font-size:13px;padding:10px 40px 10px 12px}}',1],
memorial:['Memorial Day',sp(function(y){return last(y,5,1)}),'This Memorial Day we honor those who gave everything for our country.','#0a3161','#b22234','10,30,72','',US],
july4:['4th of July',on(7,4),'Happy 4th of July from GrayCo Construction Services!','#0a3161','#b22234','10,30,72','',US],
labor:['Labor Day',sp(function(y){return nth(y,9,1,1)}),'Happy Labor Day — thank you to every tradesperson who builds this country.','#0a3161','#b22234','10,30,72','',US],
halloween:['Halloween',on(10,31),'Happy Halloween from GrayCo!','#3b0764','#ea580c','32,6,52','',B+'#1c0533;color:#fdba74}'],
veterans:['Veterans Day',on(11,11),'Thank you to every veteran. Happy Veterans Day.','#0a3161','#b22234','10,30,72','',US],
thanksgiving:['Thanksgiving',sp(function(y){return nth(y,11,4,4)}),'Happy Thanksgiving from our family to yours.','#431407','#b45309','58,22,6','',B+'#7c2d12;color:#fde68a}'],
christmas:['Christmas',on(12,25,1),'Merry Christmas from all of us at GrayCo!','#14532d','#c8102e','10,52,30','',B+'repeating-linear-gradient(135deg,#c8102e 0 18px,#a00d24 18px 36px)}']};
function ok(v){return /^20\d\d-[01]\d-[0-3]\d$/.test(String(v||''))}
/* which day is it? The CRM may turn a day off or give it other dates (those count for that year only) */
function pick(o,now){o=o||{};var t=ymd(now),y=now.getFullYear(),k,s,e,j,x;
for(k in CAL){if(o[k+'Off']===true)continue;s=o[k+'Start'];e=o[k+'End'];
if(ok(s)&&ok(e)&&e>=ymd(add(now,-60))){if(s<=t&&t<=e)return k;continue}
for(j=0;j<2;j++){x=CAL[k][1](y+j);if(ymd(x[0])<=t&&t<=ymd(x[1]))return k}}return ''}
/* New Year: [the year it is about, seconds until it begins in Memphis (midnight there = 06:00 world time, wherever the visitor is)] */
function ny(){var n=Date.now(),y=new Date(n+158e8).getFullYear();return[y,Math.ceil((Date.UTC(y,0,1,6)-n)/1e3)]}
/* a page left open looks at the calendar once an hour */
function tick(){var u=Math.floor(Date.now()/36e5),was=hr;hr=u;if(was&&was!==u)apply();if(!cn)return;var a=ny(),s=a[1],f=function(v,u){return'<i>'+p2(v|0)+'</i>'+u},t=s>0?a[0]+' starts in <b>'+(s<86400?'':f(s/86400,'d'))+f(s/3600%24,'h')+f(s/60%60,'m')+(w.matchMedia&&w.matchMedia('(prefers-reduced-motion:reduce)').matches?'':f(s%60,'s'))+'</b>':'Happy New Year '+a[0];if(t!==cn.t)cn.innerHTML=cn.t=t}
function js(f){if(got[f])return;got[f]=1;var s=d.createElement('script');s.src=f;s.async=false;d.head.appendChild(s)}
function bar(){if(ban&&!ban.parentNode&&d.body)d.body.insertBefore(ban,d.body.firstChild)}
/* apply(): today's day with what is remembered; apply(changes): the CRM's switches just read (null = none) */
function apply(o){if(o!==undefined){over=o||{};try{localStorage.setItem('gc_hol',JSON.stringify({t:Date.now(),o:over}))}catch(e){}}
var k=CAL[q]?q:pick(over,mem()),c=CAL[k],own=k?String(over[k+'Banner']||'').slice(0,160):'',words=own||(k?c[2]:''),T,x,shut=0;
if(k===cur&&words===txt)return k;
if(st)st.remove();if(ban)ban.remove();st=ban=cn=null;if(cur&&k!==cur&&G.off)G.off();
cur=k;txt=words;if(!k){h.removeAttribute('data-holiday');return ''}
h.setAttribute('data-holiday',k);T=c[5];st=d.createElement('style');st.id='gc-holiday-css';
st.textContent='html[data-holiday]{--ink:'+c[3]+';--accent:'+c[4]+';--dark:rgb('+T+')}html[data-holiday] .top2::after{background:linear-gradient(90deg,rgba('+T+',.94) 0%,rgba('+T+',.78) 42%,rgba('+T+',.15) 100%),linear-gradient(0deg,rgba('+T+',.85),transparent 45%)}'+
B+'var(--ink);color:#fff;font:700 15px/1.4 system-ui,-apple-system,"Segoe UI",Arial,sans-serif;text-align:center;padding:10px 44px;position:relative;letter-spacing:.01em}#gcHoliday button{position:absolute;right:8px;top:50%;transform:translateY(-50%);background:transparent;border:0;color:inherit;font-size:20px;width:36px;height:36px;cursor:pointer}'+(c[7]||'');
d.head.appendChild(st);
try{shut=sessionStorage.getItem('gc_hol_x')===k+'|'+words}catch(e){}
if(!shut){ban=d.createElement('div');ban.id='gcHoliday';ban.setAttribute('role','note');if(c[8]){cn=d.createElement('span');cn.id='gcHolC';ban.appendChild(cn);tick()}if(own||!cn)ban.appendChild(d.createTextNode(words));
x=d.createElement('button');x.setAttribute('aria-label','Close');x.textContent='×';
x.onclick=function(){try{sessionStorage.setItem('gc_hol_x',k+'|'+words)}catch(e){}if(ban)ban.remove()};ban.appendChild(x);bar()}
js('/holiday.js');js('/holiday/'+(c[6]||'classic')+'.js');if(G.dress)G.dress();return k}
var G=w.GCHoliday={apply:apply,pick:pick,CAL:CAL,ymd:ymd,ny:ny,tick:tick,active:function(){return cur},words:function(){return txt}};
try{q=new URLSearchParams(location.search).get('holiday')||''}catch(e){}
try{var m=JSON.parse(localStorage.getItem('gc_hol')||'null');if(m&&m.o){over=m.o;age=m.t||0}}catch(e){}
if(apply()){
/* the banner is in the page before the first paint; a page change opens from where the visitor tapped */
if(!d.body)new MutationObserver(function(l,ob){if(d.body){ob.disconnect();bar()}}).observe(h,{childList:true});
try{var c=(sessionStorage.getItem('gc_hxy')||'').split(',');if(c.length===2){h.style.setProperty('--hx',c[0]+'px');h.style.setProperty('--hy',c[1]+'px')}}catch(e){}}
})(window,document);
