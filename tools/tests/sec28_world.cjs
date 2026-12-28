/* tools/tests/sec28_world.cjs: an in-memory stand-in for the database and every other host, with made-up people. No request leaves the process. */
process.env.SUPABASE_URL='https://fake.invalid'; process.env.SUPABASE_ANON_KEY='anon'; process.env.SUPABASE_SERVICE_KEY='made-up-svc';
delete process.env.RESEND_API_KEY; process.env.TZ='America/Chicago';
const T={}, LOG=[], AUTH=[]; const TOK={}; let n=1;
const resp=(st,o,h)=>new Response(st===204?null:(typeof o==='string'?o:JSON.stringify(o)),{status:st,headers:h||{'content-type':'application/json'}});
function match(row,k,v){ let m;
  const f=x=>{ if(/^data->>?/.test(k)){let o=row.data;return o&&o[k.replace(/^data->>?/,'')];} return row[k]; }; const val=f();
  if(v.startsWith('not.')) return !match(row,k,v.slice(4));
  if(m=/^eq\.(.*)$/s.exec(v)) return String(val)===m[1].replace(/^"|"$/g,'');
  if(m=/^neq\.(.*)$/s.exec(v)) return String(val)!==m[1];
  if(m=/^is\.(.*)$/.exec(v)) return m[1]==='null'?val==null:String(!!val)===m[1];
  if(m=/^in\.\((.*)\)$/s.exec(v)) return m[1].split(',').map(x=>x.replace(/^"|"$/g,'')).includes(String(val));
  if(m=/^gt\.(.*)$/.exec(v)) return String(val)>m[1]; if(m=/^gte\.(.*)$/.exec(v)) return String(val)>=m[1];
  if(m=/^lt\.(.*)$/.exec(v)) return val!=null&&String(val)<m[1]; if(m=/^lte\.(.*)$/.exec(v)) return val!=null&&String(val)<=m[1];
  return true; }
global.fetch=async function(u,o){ o=o||{}; u=new URL(String(u&&u.url||u)); const M=(o.method||'GET').toUpperCase(); let b=null; try{b=o.body?JSON.parse(o.body):null;}catch(e){b=o.body;}
  LOG.push({m:M,u:u.origin+u.pathname+u.search,b});
  if(u.hostname!=='fake.invalid') return resp(200,{id:'x_'+(n++)});
  if(u.pathname==='/auth/v1/user'){ const a=(new Headers(o.headers)).get('authorization').replace(/^Bearer /,''); return TOK[a]?resp(200,TOK[a]):resp(401,{}); }
  if(u.pathname==='/auth/v1/admin/users'){ if(M==='POST'){ if(AUTH.find(x=>x.email===b.email)) return resp(422,{msg:'User already registered'}); const x={id:'uid'+(n++),email:b.email,password:b.password,confirmed:!!b.email_confirm,app_metadata:b.app_metadata||{},user_metadata:b.user_metadata||{}}; AUTH.push(x); return resp(200,x);} return resp(200,{users:AUTH}); }
  let m; if(m=/^\/auth\/v1\/admin\/users\/(.+)$/.exec(u.pathname)){ const i=AUTH.findIndex(x=>x.id===m[1]); if(M==='DELETE'){ if(i>-1) AUTH.splice(i,1); return resp(200,{});} if(i>-1&&b) Object.assign(AUTH[i],b); return i>-1?resp(200,AUTH[i]):resp(404,{}); }
  if(m=/^\/rest\/v1\/(\w+)$/.exec(u.pathname)){ const t=T[m[1]]=T[m[1]]||[]; const F=[...u.searchParams].filter(([k])=>!['select','order','limit','offset','on_conflict','or','and','columns'].includes(k)); const hit=r=>F.every(([k,v])=>match(r,k,v));
    if(M==='GET'||M==='HEAD'){ let r=t.filter(hit); const L=u.searchParams.get('limit'); const rg=(new Headers(o.headers)).get('range'); if(rg){const a=+rg.split('-')[0]; r=r.slice(a);} if(L) r=r.slice(0,+L); return resp(200,r); }
    if(M==='POST'){ const pk=(u.searchParams.get('on_conflict')||'').split(',').filter(Boolean); (Array.isArray(b)?b:[b]).forEach(r=>{ const i=pk.length?t.findIndex(x=>pk.every(k=>x[k]===r[k])):-1; if(i>-1) Object.assign(t[i],r); else t.push(Object.assign({},r)); }); return resp(201,Array.isArray(b)?b:[b]); }
    if(M==='PATCH'){ const h=t.filter(hit); h.forEach(r=>Object.assign(r,b)); return resp(200,h); }
    if(M==='DELETE'){ const h=t.filter(hit); T[m[1]]=t.filter(r=>!hit(r)); return resp(200,h); } }
  if(/^\/rest\/v1\/rpc\//.test(u.pathname)) return resp(404,{message:'no rpc'});
  return resp(404,{message:'not here'}); };
exports.T=T; exports.LOG=LOG; exports.AUTH=AUTH; exports.TOK=TOK;
exports.login=(tok,email)=>{TOK[tok]={id:'uid_'+tok,email,email_confirmed_at:'2026-01-01'};};
exports.kv=(k,v)=>{ (T.gc_kv=T.gc_kv||[]).push({key:k,value:v,updated_at:'2026-12-27T00:00:00Z'}); };
exports.ev=(body,tok,extra)=>Object.assign({httpMethod:'POST',headers:Object.assign({'content-type':'application/json',origin:'https://crm.grayco-cs.com','x-nf-client-connection-ip':'203.0.113.'+(n++%200)},tok?{authorization:'Bearer '+tok}:{}),queryStringParameters:{},body:JSON.stringify(body)},extra||{});
exports.people=()=>{ exports.login('T_FIELD','field@grayco-cs.com'); exports.login('T_ADMIN','boss@grayco-cs.com'); exports.login('T_FIRED','gone@grayco-cs.com'); exports.login('T_CUST','cust@example.test');
  T.gc_staff=[{email:'field@grayco-cs.com',name:'Made Up Field',role:'staff',active:true},{email:'boss@grayco-cs.com',name:'Made Up Boss',role:'admin',active:true},{email:'gone@grayco-cs.com',name:'Gone',role:'staff',active:false}];
  exports.kv('users',[{id:'u1',email:'field@grayco-cs.com',name:'Made Up Field',role:'Field Crew',payType:'hourly',active:true},{id:'u2',email:'boss@grayco-cs.com',name:'Made Up Boss',role:'Admin',active:true}]); };
const ROOT=process.env.SEC_ROOT||require('path').resolve(__dirname,'../..'); exports.fn=f=>require(ROOT+'/netlify/functions/'+f+'.js');
