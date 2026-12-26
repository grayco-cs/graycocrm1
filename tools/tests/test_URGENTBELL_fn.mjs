/* An emergency from the customer portal that waits on Approvals: the office gets the 🔔 even when no phone is signed up, a ping nobody received is
   tried again (3 times), a PM whose text and e-mail both failed too, and at night an emergency goes while an ordinary one waits.
   Real code (_lib/apprping.js run, _lib/textrules.js), made-up people. run: TZ=America/Chicago node tools/tests/test_URGENTBELL_fn.mjs */
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
const req = createRequire(import.meta.url), FN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..') + '/netlify/functions/';
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'x', CRM_URL: 'https://crm.test' });
let KV = {}, NOW = Date.parse('2027-01-06T10:00:00-06:00'); const res = (st, b) => new Response(b === null ? null : JSON.stringify(b), { status: st });
const il = v => v.startsWith('in.') ? v.slice(4, -1).split(',').map(x => x.replace(/"/g, '')) : [v.slice(3)];
globalThis.fetch = async (u, i = {}) => { u = new URL(String(u)); if (u.host !== 'sb.test') throw new Error('blocked'); if (u.pathname !== '/rest/v1/gc_kv') return res(200, []); const m = (i.method || 'GET').toUpperCase();
  if (m === 'POST') { [].concat(JSON.parse(i.body)).forEach(r => { KV[r.key] = { value: r.value, updated_at: r.updated_at || new Date(NOW).toISOString() }; }); return res(201, []); }
  const ks = il(u.searchParams.get('key') || 'eq.'); if (m === 'PATCH') { const b = JSON.parse(i.body); ks.forEach(k => { KV[k] = { value: b.value, updated_at: b.updated_at || new Date(NOW).toISOString() }; }); return res(200, ks.map(k => ({ key: k, ...KV[k] }))); }
  return res(200, ks.filter(k => KV[k]).map(k => ({ key: k, ...KV[k] }))); };
const PG = req(FN + '_lib/apprping.js'), AW = req(FN + '_lib/away.js'), SQ = req(FN + '_lib/staffquiet.js'); AW.activeNow = async () => ({});
let bad = 0, n = 0; const ok = (c, t, x) => { n++; if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + t + (c ? '' : '  ' + JSON.stringify(x === undefined ? '' : x).slice(0, 300))); };
const OFF = 'office@grayco-cs.com', PM = 'pm.one@grayco-cs.com', users = [{ id: '1', name: 'Ann Admin', email: 'admin.one@grayco-cs.com', role: 'Admin', active: true }, { id: '2', name: 'Olive Office', email: OFF, role: 'Office Manager', active: true }, { id: '3', name: 'PM One', email: PM, role: 'Project Manager', active: true }];
let BOX = {}, ev = [], reach = false, mailOk = false; PG.D.now = SQ.D.now = () => NOW; PG.D.collect = async () => ({ box: JSON.parse(JSON.stringify(BOX)), base: 'https://crm.test', data: { users } });
PG.D.push = async to => { ev.push('push'); return { to: reach ? [].concat(to) : [] }; }; PG.D.text = async () => { ev.push('text'); return { sent: 0 }; }; PG.D.mail = async () => { ev.push('mail'); return { ok: mailOk }; }; PG.D.bell = async (to, o) => { ev.push('bell ' + o.title); return { added: to }; };
const em = { key: 'ap2:em', title: 'EMERGENCY water coming in - Job B', raw: { id: 'em', kind: 'preq_change', meta: { urgency: 'emergency' } } }, calm = { key: 'ap2:calm', title: 'Service call - Job A', raw: { id: 'calm', kind: 'preq_change', meta: { urgency: 'emergency', calm: true } } };
const start = (who, it) => { KV = { gc_appr_ping: { value: { at: new Date(NOW - 36e5).toISOString(), seen: {}, last: {} }, updated_at: new Date(NOW - 36e5).toISOString() } }; if (PG.STATE) KV[PG.STATE] = KV.gc_appr_ping; BOX = { [who]: [it] }; ev = []; SQ._reset(); };
const go = async m => { NOW += m * 60e3; const k = ev.length; await PG.run({ force: true }); return ev.slice(k); };
start(OFF, em); let x = await go(0); ok(x.some(y => /^bell .*EMERGENCY/.test(y)), 'the office hears of an emergency on the 🔔, no phone signed up', x);
x = await go(6); ok(x.includes('push') && !x.some(y => /^bell/.test(y)), 'nobody was reached: tried again, the 🔔 rings once', x);
reach = true; x = await go(6); ok(x.includes('push'), 'the phone is back: it arrives', x); x = await go(20); ok(!x.length, 'and then it is quiet', x); reach = false;
start(OFF, em); await go(0); await go(6); await go(6); x = await go(20); ok(!x.length, 'never reached: 3 tries, then the 🔔 and the card stay', x);
start(PM, em); await go(0); mailOk = true; x = await go(6); ok(x.includes('mail'), 'a PM whose push, text and e-mail all failed: tried again', x); x = await go(20); ok(!x.length, 'reached: done', x); mailOk = false;
NOW = Date.parse('2027-01-06T22:00:00-06:00'); reach = true; start(PM, em); x = await go(0); ok(x.includes('push'), '10 PM, an emergency: it goes', x);
start(PM, calm); x = await go(6); ok(!x.includes('push') && !x.includes('text'), '10 PM, a 24 to 48 hour service call: it waits', x);
console.log(bad ? bad + ' of ' + n + ' FAILED' : 'all ok ' + n); process.exit(bad ? 1 : 0);
