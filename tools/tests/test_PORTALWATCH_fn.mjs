// test_PORTALWATCH_fn.mjs — patch PORTALWATCH, the server side (netlify/functions/portalwatch.js) on its own. Nothing leaves the machine:
// gc_kv, sp_rows and the sign-in check are an in-memory stand-in; the notice / push / quiet-hour parts are swapped. Made-up people only.
//   · guards: 4 KB, bad JSON / device / kind, another site → 403, GET list needs an Owner / admin, rate limits per device
//   · storing + grouping by kind + where + build; who only from a real sign-in token (company name kept, never the e-mail); secrets scrubbed
//   · the notice: a hard failure once per 24 h; any failure when ≥ 2 devices hit it, once; a wrong password never
//   · quiet hours: employees from 6 PM (an ordinary problem holds the Owners too); "portal down" reaches Owners until 9 PM
//   · ✓ Fixed archives (never purges) and a failure after the fix opens a new round (and is "new" again)
//   · Drive link check: a private file becomes a 'drive' failure; checked once per file
//   · stops after the end date (2027-01-15; PORTALWATCH_UNTIL moves it); the list still works
//   node tools/tests/test_PORTALWATCH_fn.mjs
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
process.env.SUPABASE_URL = 'https://sb.test';
process.env.SUPABASE_SERVICE_KEY = 'svc-key-test';
process.env.SUPABASE_ANON_KEY = 'anon-test';
delete process.env.PORTALWATCH_UNTIL; delete process.env.PORTALWATCH_OFF;
process.env.PORTALWATCH_PUSH = '1';   /* patch WATCHQUIET: the push is off by default now; these checks cover the quiet-hour rules when it is on */
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } };

/* gc_kv (with updated_at compare-and-set), sp_rows, /auth/v1/user — in memory */
const KV = new Map(); let SEQ = 0;
const TOKENS = { 'tok-sub1': 'owner@acme-roofing.test', 'tok-sub2': 'pm@bluedrywall.test', 'tok-sub3': 'x@third-co.test' };
const SP = { 'users|owner@acme-roofing.test': { company: 'Acme Roofing LLC' }, 'users|pm@bluedrywall.test': { company: 'Blue Drywall' }, 'users|x@third-co.test': { company: 'Third Co' }, 'jobs/JOB123': { title: 'Clarendon Library' } };
globalThis.fetch = async (url, init) => {
  init = init || {}; const u = new URL(url); const h = init.headers || {}; const m = init.method || 'GET';
  const res = (status, body, hd) => ({ ok: status >= 200 && status < 300, status, headers: { get: k => (hd || {})[k.toLowerCase()] || null }, json: async () => body, text: async () => JSON.stringify(body) });
  if (u.host !== 'sb.test') throw new Error('unexpected host ' + u.host);
  if (u.pathname === '/auth/v1/user') { const t = String(h.Authorization || '').replace(/^Bearer /, ''); return TOKENS[t] ? res(200, { id: 'x', email: TOKENS[t] }) : res(401, {}); }
  if (h.apikey !== 'svc-key-test') return res(401, { message: 'no key' });
  if (u.pathname === '/rest/v1/sp_rows') {
    const key = (u.searchParams.get('key') || '').replace(/^eq\./, ''), em = (u.searchParams.get('email') || '').replace(/^eq\./, '');
    const d = key ? SP[key] : SP['users|' + em]; return res(200, d ? [{ data: d }] : []);
  }
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m === 'GET') {
      const k = u.searchParams.get('key') || '';
      if (/^like\./.test(k)) { const pre = k.slice(5).replace(/\*$/, ''); const since = (u.searchParams.get('updated_at') || '').replace(/^gte\./, '');
        return res(200, [...KV.entries()].filter(([kk, v]) => kk.startsWith(pre) && (!since || v.updated_at >= since)).map(([kk, v]) => ({ key: kk, value: JSON.parse(JSON.stringify(v.value)), updated_at: v.updated_at }))); }
      const r = KV.get(k.replace(/^eq\./, '')); return res(200, r ? [{ value: JSON.parse(JSON.stringify(r.value)), updated_at: r.updated_at }] : []);
    }
    if (m === 'POST') { const r = JSON.parse(init.body); if (KV.has(r.key)) return res(409, {}); KV.set(r.key, { value: r.value, updated_at: r.updated_at + '#' + (++SEQ) }); return res(201, [r]); }
    if (m === 'PATCH') { const k = (u.searchParams.get('key') || '').replace(/^eq\./, ''), at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); const cur = KV.get(k);
      if (!cur || cur.updated_at !== at) return res(200, []); const b = JSON.parse(init.body); KV.set(k, { value: b.value, updated_at: b.updated_at + '#' + (++SEQ) }); return res(200, [{ key: k }]); }
  }
  return res(404, {});
};
const fn = require(path.join(ROOT, 'netlify/functions/portalwatch.js')); const T = fn._test, D = T.D;
const SQreal = require(path.join(ROOT, 'netlify/functions/_lib/staffquiet.js'));
let NOW = Date.parse('2026-12-16T15:00:00Z');   /* Wednesday 9 AM Central */
D.now = () => NOW;
const tick = ms => { NOW += ms; };
/* the people, by role (the real recipients() reads the CRM people list; swapped here) */
const PEOPLE = [{ e: 'owner1@grayco-cs.com', id: 'u1', n: 'Owner One' }, { e: 'office1@grayco-cs.com', id: 'u2', n: 'Office One' }];
D.recipients = async () => PEOPLE;
const POSTS = [], PUSHES = [], HELD = [];
D.post = async msg => { POSTS.push(msg); return true; };
D.push = async (to, payload) => { PUSHES.push({ to: to.slice(), payload }); return { sent: to.length, none: [] }; };
D.quiet = () => ({ settings: async () => SQreal.DEF, owners: async () => ({ 'owner1@grayco-cs.com': true }), tierOf: SQreal.tierOf, quiet: SQreal.quiet,
  hold: async (list, rec) => { HELD.push({ to: list.slice(), rec }); return { held: list.length }; } });
D.staffAuth = async ev => { const t = String((ev.headers || {}).authorization || ''); if (t === 'Bearer staff-admin') return { ok: true, email: 'owner1@grayco-cs.com', role: 'admin', admin: true };
  if (t === 'Bearer staff-pm') return { ok: true, email: 'pm1@grayco-cs.com', role: 'pm', admin: false }; return { ok: false, code: 401, error: 'Sign in' }; };
let PROBES = 0; D.driveProbe = async (type, id) => { PROBES++; return id.startsWith('PRIV') ? { open: false, status: 302 } : { open: true, status: 200 }; };

const call = async (body, o) => { o = o || {}; const raw = typeof body === 'string' ? body : JSON.stringify(body);
  const headers = Object.assign({ origin: 'https://bids.grayco-cs.com', 'content-type': 'text/plain', 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1' }, o.headers || {});
  const r = await fn.handler({ httpMethod: o.method || 'POST', headers, body: o.method === 'GET' ? '' : raw, queryStringParameters: o.q || {}, isBase64Encoded: false }); let j = null; try { j = JSON.parse(r.body); } catch (e) {} return { status: r.statusCode, j }; };
const rep = o => Object.assign({ v: 1, app: 'bids', dev: 'pwdevA1234', kind: 'plan-file', where: 'subportal:file-url', status: 403, msg: 'No such file.', build: 'index-vifyANAA', path: '/', job: 'JOB123', on: true }, o || {});
const groups = () => [...KV.entries()].filter(([k]) => k.startsWith('gc_pw_g_')).map(([, v]) => v.value);
const step = () => tick(3000);

console.log('1 · guards');
{ let r = await call('', { method: 'GET', q: { ping: '1' } }); ok(r.status === 200 && r.j.active === true && r.j.until === '2027-01-15', 'ping: active through 2027-01-15 by default', r);
  r = await call(rep(), { headers: { origin: 'https://evil.example' } }); ok(r.status === 403 && !groups().length, 'a browser call from another site → 403, nothing stored');
  r = await call(JSON.stringify(rep({ msg: 'x'.repeat(5000) }))); ok(r.status === 413 && !groups().length, 'over 4 KB → 413');
  r = await call('{nope'); ok(r.status === 400, 'bad JSON → 400');
  r = await call(rep({ dev: '../etc' })); ok(r.status === 400, 'bad device id → 400');
  r = await call(rep({ dev: 'pwdevK1234', kind: 'whatever' })); ok(r.status === 400, 'an unknown kind → 400');
  r = await call(rep(), { method: 'PUT' }); ok(r.status === 405, 'PUT → 405');
  r = await call('', { method: 'GET', q: { op: 'list' } }); ok(r.status === 401, 'the list without a sign-in → 401');
  r = await call('', { method: 'GET', q: { op: 'list' }, headers: { authorization: 'Bearer staff-pm' } }); ok(r.status === 403, 'the list for a non-admin (by role) → 403');
  r = await call({ op: 'fixed', sig: '0123456789abcdef' }, { headers: { authorization: 'Bearer staff-pm' } }); ok(r.status === 403, '✓ Fixed for a non-admin → 403');
  ok(T.originOk({ headers: { origin: 'https://portal.grayco-cs.com' } }) && T.originOk({ headers: { origin: 'https://deploy-preview-3--graycocrm1.netlify.app' } }) && !T.originOk({ headers: { origin: 'https://grayco-cs.com.evil.test' } }), 'origins: the portal and previews yes, a look-alike no'); }

console.log('2 · storing, who, scrubbing');
{ step();
  const r = await call(rep({ msg: 'Failed https://sb.test/storage/v1/object/sign/x.pdf?token=eyJabcdefgh.ijklmnopqr.stu for owner@acme-roofing.test call 901-555-1234 $1,250' }), { headers: { authorization: 'Bearer tok-sub1' } });
  ok(r.status === 200 && r.j.ok, 'a report is accepted', r);
  const g = groups(); ok(g.length === 1, 'one group', g.length);
  const x = g[0] || {};
  ok(x.kind === 'plan-file' && x.where === 'subportal:file-url' && x.build === 'index-vifyANAA' && x.count === 1 && x.devs.length === 1, 'grouped by kind + where + build', x);
  ok(x.subs && x.subs[0].c === 'Acme Roofing LLC' && x.job && x.job.title === 'Clarendon Library', 'the company (from the checked sign-in) and the job title are kept', x);
  ok(x.ua && x.ua['iPhone Safari'] === 1, 'phone / browser type kept', x.ua);
  const all = JSON.stringify([...KV.values()]);
  ok(!/acme-roofing\.test|eyJabc|901-555|1,250|token=|tok-sub1|svc-key/.test(all), 'no e-mail, token, phone, amount or key is stored', all.slice(0, 400));
  ok(!all.includes('pwdevA1234'), 'the device id is kept only as a one-way hash');
  step(); const r2 = await call(rep({ dev: 'pwdevB1234', email: 'owner@acme-roofing.test' }));
  const g2 = groups()[0]; ok(r2.status === 200 && g2.count === 2 && g2.devs.length === 2 && g2.subs.length === 1, 'an e-mail in the body is never trusted (no token → no company)', g2.subs);
  step(); await call(rep({ dev: 'pwdevA1234', build: 'index-NEWBUILD' }));
  ok(groups().length === 2, 'another build → another group'); }

console.log('3 · the notice — once');
{ /* group 1 (plan-file, a hard failure): first report → "new" notice; the 2nd device came in 24 h → "multi" notice; nothing more */
  const pf = POSTS.filter(p => /couldn’t open plans/.test(p.text));
  ok(pf.length === 2, 'a plan-file failure: one "new" notice, then one when a 2nd device hit it', POSTS.map(p => p.text));
  ok(pf[0] && /new — 1 sub couldn’t open plans on job “Clarendon Library” — 403 on the plan file · Acme Roofing LLC/.test(pf[0].text), 'the words: plain summary with the job and the company', pf[0] && pf[0].text);
  ok(pf[0] && pf[0].notify.map(n => n.e).join(',') === 'owner1@grayco-cs.com,office1@grayco-cs.com' && pf[0].pid === 'portalwatch', '🔔 For you: admins + the office (by role)', pf[0]);
  ok(!/@acme|owner@/.test(JSON.stringify(POSTS)), 'no sub e-mail in a notice');
  const before = POSTS.length; step(); await call(rep({ dev: 'pwdevC1234' })); step(); await call(rep({ dev: 'pwdevA1234' }));
  ok(POSTS.length === before, 'more reports of the same failure the same day: no more notices', POSTS.length - before);
  /* an ordinary 4xx on one device: nothing; a second device: one notice */
  const b2 = POSTS.length; step(); await call(rep({ dev: 'pwdevA1234', kind: 'call', where: 'subportal:save', status: 400, msg: 'Pick a trade', job: '' }));
  ok(POSTS.length === b2, 'an ordinary failed call on one device: no notice yet');
  step(); await call(rep({ dev: 'pwdevB1234', kind: 'call', where: 'subportal:save', status: 400, msg: 'Pick a trade', job: '' }));
  ok(POSTS.length === b2 + 1 && /2 subs got an error from the bid site \(save\)/.test(POSTS[POSTS.length - 1].text), '…a second device: one notice', POSTS[POSTS.length - 1] && POSTS[POSTS.length - 1].text);
  /* a wrong password: never a notice */
  const b3 = POSTS.length; for (const d of ['pwdevA1234', 'pwdevB1234', 'pwdevC1234']) { step(); await call(rep({ dev: d, kind: 'signin-denied', where: 'auth:token-password', status: 400, msg: 'Invalid login credentials', job: '' })); }
  ok(POSTS.length === b3, 'wrong e-mail / password (3 devices): stored, never a notice', POSTS.length - b3);
  ok(T.hard({ kind: 'call', status: 502 }) && !T.hard({ kind: 'call', status: 404 }) && T.hard({ kind: 'boot', status: 0 }) && !T.hard({ kind: 'plan-file', status: 0 }) && !T.hard({ kind: 'js', status: 0 }), 'hard failures: 5xx, boot, plan file (with an answer), not a 404 / js / no-signal');
  ok(PUSHES.length >= 1 && PUSHES[0].to.length === 2 && !HELD.length, 'in work hours the push goes to them now', { PUSHES: PUSHES.length, HELD: HELD.length }); }

console.log('4 · quiet hours');
{ PUSHES.length = 0; HELD.length = 0;
  NOW = Date.parse('2026-12-17T01:00:00Z');   /* Wednesday 7 PM Central: employees quiet, Owners not */
  await call(rep({ dev: 'pwdevA1234', kind: 'call', where: 'subportal:load', status: 503, msg: 'Server busy', job: '' }));
  ok(!PUSHES.length && HELD.length === 1 && HELD[0].to.length === 2, '7 PM, an ordinary problem: everyone held (the employees\' hours), the 🔔 notice still posted', { PUSHES, HELD });
  PUSHES.length = 0; HELD.length = 0; step();
  await call(rep({ dev: 'pwdevA1234', kind: 'boot', where: 'page:blank', status: 0, msg: 'blank', job: '' })); step();
  await call(rep({ dev: 'pwdevB1234', kind: 'boot', where: 'page:blank', status: 0, msg: 'blank', job: '' }));
  const last = POSTS[POSTS.length - 1];
  ok(/🚨 Portal down\?/.test(last.text) && /the bid site did not open for 2 subs/.test(last.text), '2 devices cannot open the site: "Portal down?"', last.text);
  ok(PUSHES.some(p => p.to.join() === 'owner1@grayco-cs.com') && HELD.some(h => h.to.join() === 'office1@grayco-cs.com') && !PUSHES.some(p => p.to.includes('office1@grayco-cs.com')), '7 PM, portal down: the Owner gets the push now, the employee\'s waits', { PUSHES, HELD });
  PUSHES.length = 0; HELD.length = 0;
  NOW = Date.parse('2026-12-17T04:00:00Z');   /* 10 PM Central: everyone quiet */
  await call(rep({ dev: 'pwdevA1234', kind: 'signin', where: 'auth:signup', status: 500, msg: 'x', job: '' })); step();
  await call(rep({ dev: 'pwdevB1234', kind: 'signin', where: 'auth:signup', status: 500, msg: 'x', job: '' }));
  ok(!PUSHES.length && HELD.length >= 1, '10 PM, even "portal down": held until 7 AM', { PUSHES, HELD }); }

console.log('5 · rate limits');
{ NOW = Date.parse('2026-12-18T15:00:00Z');
  const st = []; for (let i = 0; i < 7; i++) st.push((await call(rep({ dev: 'pwdevR1234', kind: 'js', where: 'promise', status: 0, job: '' }))).status);
  ok(st.slice(0, 6).every(x => x === 200) && st[6] === 429, 'a burst: 6 from one device in 30 s, the 7th → 429', st);
  tick(30001); let last = 200, n = 6; while (last === 200 && n < 80) { tick(6000); last = (await call(rep({ dev: 'pwdevR1234', kind: 'js', where: 'promise', status: 0, job: '' }))).status; if (last === 200) n++; }
  ok(n === T.LIMITS.DEV_DAY && last === 429, 'at most ' + T.LIMITS.DEV_DAY + ' reports a device a day', n); }

console.log('6 · ✓ Fixed archives; a failure after the fix opens a new round');
{ step(); let r = await call('', { method: 'GET', q: { op: 'list' }, headers: { authorization: 'Bearer staff-admin', origin: 'https://crm.grayco-cs.com' } });
  ok(r.status === 200 && r.j.groups.length >= 5, 'an admin lists the groups', r.j && r.j.groups && r.j.groups.length);
  const pg = r.j.groups.find(g => g.kind === 'plan-file' && g.build === 'index-vifyANAA');
  ok(pg && pg.count === 4 && pg.devices === 3 && pg.subs[0] === 'Acme Roofing LLC' && /couldn’t open plans/.test(pg.summary) && pg.ua['iPhone Safari'] === 4 && pg.first && pg.last, 'a group: counts, devices, companies, phone / browser, first / last seen', pg);
  r = await call({ op: 'fixed', sig: pg.sig }, { headers: { authorization: 'Bearer staff-admin', origin: 'https://crm.grayco-cs.com' } });
  ok(r.status === 200 && r.j.group.resolved && r.j.group.resolved.by === 'owner1@grayco-cs.com', '✓ Fixed marks it resolved (who / when)', r.j);
  ok(KV.has('gc_pw_g_' + pg.sig), 'the row is kept (never purged)');
  r = await call('', { method: 'GET', q: { op: 'list' }, headers: { authorization: 'Bearer staff-admin' } });
  const after = r.j.groups.find(g => g.sig === pg.sig); ok(after && after.resolved && r.j.groups[r.j.groups.length - 1].resolved, 'still listed, as fixed (after the open ones)', after);
  const b = POSTS.length; step(); await call(rep({ dev: 'pwdevA1234' }));
  const g = KV.get('gc_pw_g_' + pg.sig).value;
  ok(!g.resolved && g.count === 1 && g.arch.length === 1 && g.arch[0].count === 4 && g.arch[0].resolved.by === 'owner1@grayco-cs.com', 'it came back: the fixed round is archived in the row, a new round starts', g);
  ok(POSTS.length === b + 1 && /new — /.test(POSTS[POSTS.length - 1].text), '…and it is a "new" notice again', POSTS.length - b); }

console.log('7 · Drive link check');
{ step(); const p0 = PROBES, b = POSTS.length;
  let r = await call({ v: 1, app: 'bids', dev: 'pwdevD1234', op: 'drive', type: 'file', id: 'PRIVfile_abcdefghij' }, { headers: { authorization: 'Bearer tok-sub2' } });
  ok(r.status === 200 && r.j.open === false, 'a private Drive file → open: false', r.j);
  const dg = groups().find(x => x.kind === 'drive');
  ok(dg && dg.ref === 'file:PRIVfile_abcdefghij' && dg.subs[0].c === 'Blue Drywall' && POSTS.length === b + 1 && /Request access/.test(POSTS[POSTS.length - 1].text), 'stored as a "drive" failure with a notice', dg);
  step(); r = await call({ v: 1, app: 'bids', dev: 'pwdevE1234', op: 'drive', type: 'file', id: 'PRIVfile_abcdefghij' });
  ok(PROBES === p0 + 1 && r.j.cached, 'the same file again: checked once (6 h)', PROBES - p0);
  step(); r = await call({ v: 1, app: 'bids', dev: 'pwdevE1234', op: 'drive', type: 'folder', id: 'OPENfolder_abcdefg' });
  ok(r.j.open === true && !groups().some(x => x.ref === 'folder:OPENfolder_abcdefg'), 'an open link: nothing stored');
  step(); r = await call({ v: 1, app: 'bids', dev: 'pwdevE1234', op: 'drive', type: 'file', id: 'bad/../id' }); ok(r.status === 400, 'a bad Drive id → 400'); }

console.log('8 · stops after the end date');
{ NOW = Date.parse('2027-01-16T18:00:00Z'); const n0 = groups().length;
  let r = await call(rep({ dev: 'pwdevZ1234', kind: 'js', where: 'late', status: 0 }));
  ok(r.status === 200 && r.j.off === true && r.j.until === '2027-01-15' && groups().length === n0, 'after 2027-01-15: the page is told to stop, nothing stored', r.j);
  r = await call('', { method: 'GET', q: { op: 'list' }, headers: { authorization: 'Bearer staff-admin' } });
  ok(r.status === 200 && r.j.active === false && r.j.groups.length > 0, 'the CRM list still works (active: false)');
  process.env.PORTALWATCH_UNTIL = '2027-02-01'; step();
  r = await call(rep({ dev: 'pwdevZ1234', kind: 'js', where: 'late', status: 0 }));
  ok(r.status === 200 && r.j.ok && r.j.until === '2027-02-01' && groups().length === n0 + 1, 'PORTALWATCH_UNTIL moves the date', r.j);
  process.env.PORTALWATCH_OFF = '1'; step();
  r = await call(rep({ dev: 'pwdevZ1234', kind: 'js', where: 'late2', status: 0 })); ok(r.j && r.j.off === true, 'PORTALWATCH_OFF=1 stops it at once');
  delete process.env.PORTALWATCH_OFF; delete process.env.PORTALWATCH_UNTIL; }

console.log('9 · no service key → nothing written');
{ NOW = Date.parse('2026-12-20T15:00:00Z'); const k = process.env.SUPABASE_SERVICE_KEY; delete process.env.SUPABASE_SERVICE_KEY; const n0 = KV.size;
  const r = await call(rep({ dev: 'pwdevN1234' })); ok(r.status === 500 && KV.size === n0, 'no service key → 500', r); process.env.SUPABASE_SERVICE_KEY = k; }

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
