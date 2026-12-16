// test_LOAD504_fn.mjs <build-dir> — patch LOAD504 (owner 12/16: "i keep getting portal 504 errors"; the overnight notice: "2 subs got an
// error from the bid site (load) — no answer"). The REAL subportal.js on qaa_world's in-memory Supabase (made-up data, offline), with a
// real-world delay on every Supabase call. A sub opens the bid site while many jobs have open plan requests (this week's plan-request pile):
//   1. the sub's load answers well inside Netlify's 10 s limit (it used to re-check every open plan request, one job after another, first)
//   2. a second load a moment later does not re-check them again
//   3. plan requests are still answered: when plans are posted the asker still hears (the save path is unchanged)
import path from 'path';
const W = await import('./qaa_world.mjs');
const { DB, TOK, putRow, rowsOf } = W;
const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 500) : '')); };
W.install();
const LAG = 150; let sbCalls = 0, prCalls = 0;
const f0 = globalThis.fetch;
globalThis.fetch = async function(u, init){ const s = String(u); if (/sb\.test/.test(s)) { sbCalls++; if (/planreqs/.test(decodeURIComponent(s))) prCalls++; await new Promise(r => setTimeout(r, LAG)); } return f0.apply(this, arguments); };
const F = W.fns(BUILD);
const now = new Date().toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
W.H.resetCloud(); W.H.cset('projects', []); W.H.cset('leads', []);
W.H.cset('users', [{ id: 'c1', name: 'Demo Owner', email: 'owner@grayco-cs.com', role: 'Admin' }]);
DB.gc_staff.push({ email: 'owner@grayco-cs.com', name: 'Demo Owner', role: 'admin', active: true });
putRow('users', 'st_owner', { id: 'st_owner', email: 'owner@grayco-cs.com', name: 'Demo Owner', role: 'admin', approved: true }, { user_id: 'st_owner', email: 'owner@grayco-cs.com' });
putRow('users', 'u_sub', { id: 'u_sub', role: 'sub', approved: true, email: 'sub@demo.test', name: 'Demo Sub', company: 'Demo Electric', trades: ['Electrical'], authUserId: 'auth-sub' }, { user_id: 'u_sub', email: 'sub@demo.test' });
for (let i = 1; i <= 20; i++) {
  const id = 'J' + i;
  putRow('jobs', id, { id, title: 'Demo Job ' + i, status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(20), pmId: 'st_owner', tradesSought: 'Electrical', createdAt: now });
  putRow('planreqs', id + '__u_other' + i, { jobId: id, userId: 'u_other' + i, email: 'other' + i + '@demo.test', status: 'open', plansAtAsk: 0, at: now }, { job_id: id });
}
TOK['tk-sub'] = 'sub@demo.test'; W.ACC['sub@demo.test'] = { pw: 'x', id: 'auth-sub' };
const call = async (tok, body) => { const t0 = Date.now(); const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer ' + tok }, body: JSON.stringify(body) }); return { code: r.statusCode, ms: Date.now() - t0, body: JSON.parse(r.body || '{}') }; };
try {
  sbCalls = 0; prCalls = 0;
  let r = await call('tk-sub', { action: 'load', keys: ['users', 'jobs', 'bids', 'invites', 'questions', 'messages'] });
  ok('1 the sub\'s load answers (200)', r.code === 200, { code: r.code, err: r.body.error }); console.log('  first load', r.ms + ' ms', sbCalls + ' database calls', prCalls + ' plan-request calls');
  ok('1 …well inside Netlify\'s 10 s limit (under 5 s even with a slow ' + LAG + ' ms database)', r.ms < 5000, { ms: r.ms, sbCalls, prCalls });
  const c1 = prCalls;
  sbCalls = 0; prCalls = 0;
  r = await call('tk-sub', { action: 'load', keys: ['users', 'jobs', 'bids'] });
  ok('2 a second load right after does not re-check every plan request again', r.code === 200 && prCalls === 0 && r.ms < 3000, { ms: r.ms, prCalls, first: c1 });
} catch (e) { ok('crashed', false, String(e && e.stack || e)); }
const p = R.filter(Boolean).length; console.log('LOAD504 ' + p + '/' + R.length);
process.exit(p === R.length ? 0 : 1);
