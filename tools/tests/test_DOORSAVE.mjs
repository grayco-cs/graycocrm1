// test_DOORSAVE.mjs — saving, with the plain-words rule on: two computers, one made-up cloud, nothing leaves this machine.
//  1. a list that holds a text with code in it is not saved again and again by the page, also when this computer still has the older copy of it;
//  2. two computers do not write over each other for it: the last part of the watch has no write of that list;
//     "again" = a list sent with only what the cloud already had, or had before. A list that goes up once more, unchanged, right after opening is what the CRM did
//     before too; a text that goes back and forth is not;
//  3. every other row of the list, and every ordinary text in it, is in the cloud letter for letter as it was.
// SEC_OLD=<folder> = the page before (the first computer opens it first, so it has the old copy). Run: TZ=America/Chicago node tools/tests/test_DOORSAVE.mjs
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), OLD = process.env.SEC_OLD || HERE, NEW = process.env.SEC_ROOT || HERE;
let bad = 0; const ok = (c, m, x) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 900))); };
const sleep = ms => new Promise(r => setTimeout(r, ms)), now = '2026-12-20T15:00:00.000Z', CODE = '<img src=x onerror="window.__ran=1">', M = "Walls: north (10'); east (12'); 3'-6\" x 5' (x), a < b, <LUS28> & \"ok\"; señor (4');", MAIL = `<!DOCTYPE html><html><body style="background:url('a.png');margin:0"><p>Hello (12'); see page</p></body></html>`;
const rows = (n, f) => Array.from({ length: n }, (_, i) => Object.assign({ id: f.p + (i + 1), createdAt: now, updatedAt: now }, f.r(i)));
const users = [['admin', 'Admin'], ['office', 'Office Manager']].map(([n, r], i) => ({ id: 'u' + (i + 1), name: 'Sample ' + n, email: n + '@t.test', role: r, active: true, payType: 'salary' }));
const LISTS = { users,
  leads: rows(30, { p: 'L', r: i => ({ name: 'Porch ' + (i === 3 ? CODE : i), client: 'Pat Sample', address: (i + 1) + ' Sample Rd', source: 'Website', stage: 'New Lead', notes: i === 4 ? CODE + ' ' + M : M, message: MAIL, assignedTo: 'Sample admin', pm: 'Sample admin' }) }),
  projects: rows(12, { p: 'P', r: i => ({ name: 'Bath ' + i, client: 'Pat Sample', address: (i + 1) + ' Sample Rd', pm: 'Sample admin', status: 'active', type: 'Residential', contract: 1000 + i, notes: i === 2 ? CODE : M }) }),
  customers: rows(10, { p: 'C', r: i => ({ name: i === 1 ? 'Pat ' + CODE : 'Pat ' + i, phone: '', address: M }) }), subs: rows(6, { p: 'S', r: i => ({ name: 'Sample Sub ' + (i === 2 ? CODE : i), trade: 'Paint', notes: M }) }),
  expenses: rows(20, { p: 'E', r: i => ({ pid: 'P1', vendor: 'Sample Store', amount: 10 + i, date: '2026-12-01', description: i === 5 ? CODE : M, status: 'approved' }) }), invs: [], estimates: [], schedule: [], dailyLogs: [],
  gc_office_tasks: rows(8, { p: 'T', r: i => ({ title: i === 1 ? 'Call ' + CODE : M, at: now, by: 'Sample office' }) }) };
const KV = new Map(Object.entries(LISTS).map(([k, v]) => [k, { key: k, value: v, updated_at: now }])), W = [];
/* a list without its time stamps: what is really in it */
const SEEN = {}, plain = v => JSON.stringify(v, (k, x) => /^(_?updated_?at|_?ts|_mod\w*|savedAt|lastSeen)$/i.test(k) ? undefined : x);
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'), jwt = m => b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: 'id-' + m, email: m, role: 'authenticated', exp: Math.floor(Date.now() / 1e3) + 36000 }) + '.x';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.txt': 'text/plain' };
async function computer(b, who, root){
  const S = { root, who }, mail = who + '@t.test', c = await b.newContext({ viewport: { width: 1366, height: 850 }, serviceWorkers: 'block' });
  const J = (r, o, s) => r.fulfill({ status: s || 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' }, body: JSON.stringify(o) });
  await c.route('**/*', async r => { const q = r.request(), u = new URL(q.url()), m = q.method(); if (m === 'OPTIONS') return J(r, {});
    if (/supabase\.co$/.test(u.hostname)) {
      const usr = { id: 'id-' + mail, email: mail, aud: 'authenticated', role: 'authenticated', user_metadata: {}, app_metadata: {} };
      if (/\/auth\/v1\/token/.test(u.pathname)) return J(r, { access_token: jwt(mail), refresh_token: 'r', token_type: 'bearer', expires_in: 36000, expires_at: Math.floor(Date.now() / 1e3) + 36000, user: usr });
      if (/\/auth\/v1\/user/.test(u.pathname)) return J(r, usr);
      const t = (/\/rest\/v1\/([^/]+)/.exec(u.pathname) || [])[1];
      if (t === 'gc_staff') { const l = users.map(x => ({ email: x.email, name: x.name, role: /admin/.test(x.email) ? 'admin' : 'staff', active: true, payroll: true })), e = decodeURIComponent(u.searchParams.get('email') || '').replace(/^\w+\./, '').toLowerCase(), z = e ? l.filter(x => x.email === e) : l; return J(r, /object/.test(q.headers().accept || '') ? z[0] : z); }
      if (t === 'gc_kv') {
        if (m === 'POST' || m === 'PATCH') { try { [].concat(q.postDataJSON()).forEach(x => { if (!x || !x.key) return; { const g = v => { try { return typeof v === 'string' ? JSON.parse(v) : v; } catch (e) { return v; } }, o = g((KV.get(x.key) || {}).value), z = g(x.value), m = l => new Map((Array.isArray(l) ? l : []).map(r => [r && r.id, plain(r)])), a = m(o), c = m(z), S = SEEN[x.key] = SEEN[x.key] || new Set();
          S.r = S.r || {}; const what = { flip: [...c.keys()].filter(i => a.has(i) && a.get(i) !== c.get(i) && S.r[i] && S.r[i].has(c.get(i))), add: [...c.keys()].filter(i => !a.has(i)), gone: [...a.keys()].filter(i => !c.has(i)), changed: [...c.keys()].filter(i => a.has(i) && a.get(i) !== c.get(i)), fields: {} }, now1 = plain(z); S.add(plain(o)); [a, c].forEach(M => M.forEach((v, i) => { (S.r[i] = S.r[i] || new Set()).add(v); }));
          what.changed.forEach(i => { const p = JSON.parse(a.get(i) || '{}'), q = JSON.parse(c.get(i) || '{}'); new Set(Object.keys(p).concat(Object.keys(q))).forEach(f => { if (JSON.stringify(p[f]) !== JSON.stringify(q[f])) what.fields[f] = (what.fields[f] || 0) + 1; }); });
          W.push({ t: Date.now(), who, key: x.key, what, again: S.has(now1) }); S.add(now1); } KV.set(x.key, Object.assign({}, x, { updated_at: x.updated_at || new Date().toISOString() })); }); } catch (e) {} return J(r, [], 201); }
        const k = u.searchParams.get('key') || '', cols = (u.searchParams.get('select') || 'key,value,updated_at').split(','); let l = [...KV.values()];
        if (/^eq\./.test(k)) l = l.filter(x => x.key === k.slice(3)); else if (/^in\./.test(k)) { const s = k.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); l = l.filter(x => s.includes(x.key)); } else if (/^like\./.test(k)) { const z = k.slice(5); l = l.filter(x => /^[*%]/.test(z) ? x.key.endsWith(z.slice(1)) : x.key.startsWith(z.replace(/[*%].*$/, ''))); }
        return J(r, l.map(x => Object.fromEntries(cols.map(y => [y, x[y]])))); }
      return J(r, []); }
    if (u.hostname === 'crm.grayco-cs.com') { if (/^\/\.netlify\/functions\//.test(u.pathname)) return J(r, { ok: true, items: [], rows: [], list: [] });
      const rel = decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname), f = path.join(S.root, rel); if (!f.startsWith(S.root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
      return r.fulfill({ status: 200, headers: { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }, body: fs.readFileSync(f) }); }
    return r.fulfill({ status: 200, contentType: /\.css|fonts\.googleapis/.test(u.href) ? 'text/css' : 'text/javascript', body: '' }); });
  await c.addInitScript(() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} });
  S.c = c; S.p = await c.newPage(); S.p.on('dialog', d => d.dismiss().catch(() => {}));
  S.open = async () => { await S.p.goto('https://crm.grayco-cs.com/index.html', { waitUntil: 'domcontentloaded', timeout: 90000 }); await S.p.waitForFunction(() => document.querySelector('#gc-auth-email') || [...document.querySelectorAll('aside nav button')].some(x => x.offsetParent), null, { timeout: 90000 });
    if (await S.p.$('#gc-auth-email')) { await sleep(1200); await S.p.fill('#gc-auth-email', mail); await S.p.fill('#gc-auth-password', 'Made-up-1'); await S.p.click('#gc-auth-submit'); }
    await S.p.waitForFunction(() => [...document.querySelectorAll('aside nav button')].some(x => x.offsetParent), null, { timeout: 90000 }); await sleep(6000); };
  S.pull = () => S.p.evaluate(async () => { try { if (window._gcPullNow) await window._gcPullNow(true); } catch (e) { return String(e); } return 'ok'; });
  return S;
}
const b = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const A = await computer(b, 'admin', OLD); await A.open(); await A.pull(); await sleep(3000); const w0 = W.length; A.root = NEW; await A.c.addInitScript(() => { window.__sawCode = 0; const t = setInterval(() => { try { if (window._crm && /onerror=/.test(JSON.stringify([_crm.projects, _crm.leads, _crm.customers, _crm.subs, _crm.expenses]))) window.__sawCode++; } catch (e) {} }, 60); setTimeout(() => clearInterval(t), 25000); }); await A.open();
  const saw = await A.p.evaluate(() => window.__sawCode); ok(!saw, 'the first opening after the update: the older copy on this computer never reaches the page with the code in it', saw);
  const B = await computer(b, 'office', NEW); await B.open(); await sleep(5000);
  for (let i = 0; i < 4; i++) { await A.pull(); await B.pull(); await sleep(6000); }
  /* ordinary work goes on: one job's note is changed on one computer, the other one gets it */
  await A.p.evaluate(() => { const l = window._crm.projects.map(x => x.id === 'P7' ? Object.assign({}, x, { notes: 'New note (9\'); done', updatedAt: new Date().toISOString() }) : x); window._setProjects(l); }); await sleep(8000);
  for (let i = 0; i < 3; i++) { await B.pull(); await A.pull(); await sleep(5000); }
  for (const S of [A, B]) { const kept = await S.p.evaluate(() => new Promise(res => { const q = indexedDB.open('grayco_crm', 3); q.onsuccess = () => { const g = q.result.transaction('kv', 'readonly').objectStore('kv'), a = g.getAll(), k = g.getAllKeys(); k.onsuccess = () => res(k.result.filter((x, i) => /onerror=/.test(JSON.stringify(a.result[i])))); }; q.onerror = () => res(['no database']); })); ok(!kept.length, S.who + ': the copy kept on this computer has no code in it either', kept); }
  const mark = Date.now(); for (let i = 0; i < 4; i++) { await A.pull(); await B.pull(); await sleep(5000); }
  const by = l => l.reduce((o, x) => { o[x.who + ' ' + x.key] = (o[x.who + ' ' + x.key] || 0) + 1; return o; }, {}), K = Object.keys(LISTS), late = W.filter(x => x.t > mark && K.includes(x.key)); console.log('  note   writes in all: ' + JSON.stringify(by(W.slice(w0).filter(x => K.includes(x.key)))));
  ok(!late.length, 'at rest, no list with such a text is written again (two computers, 8 looks at the cloud)', by(late));
  /* a list may go up again because something new is in it (the CRM makes to-dos by itself); it may not go up again with what the cloud already had */
  if (process.env.ALLW) console.log('  note   before: ' + W.slice(0, w0).filter(x => K.includes(x.key)).map(x => x.who + ' ' + x.key + (x.again ? ' AGAIN' : '') + ' +' + x.what.add.length + ' ~' + x.what.changed.length + ' ' + Object.entries(x.what.fields).map(f => f.join(':')).join(',')).join(' | '));
  const mine = W.slice(w0).filter(x => K.includes(x.key)), again = mine.filter(x => x.again); console.log('  note   what each write changed: ' + mine.map(x => x.who + ' ' + x.key + (x.again ? ' AGAIN' : '') + ' +' + x.what.add.length + ' -' + x.what.gone.length + ' ~' + x.what.changed.length + (x.what.changed.length ? ' ' + Object.entries(x.what.fields).map(f => f.join(':')).join(',') : '')).join(' | '));
const flip = mine.filter(x => x.what.flip.length); ok(!flip.length, 'no row goes back to an earlier wording (no fight between two computers, or with the copy this computer kept)', flip.map(x => [x.who, x.key, x.what.flip]));
  const twice = Object.entries(by(again)).filter(x => x[1] > 1); ok(!twice.length, 'no list goes up unchanged more than once per computer', twice);
  const dif = []; for (const k of K) { const c = KV.get(k).value, l = typeof c === 'string' ? JSON.parse(c) : c; for (const r of LISTS[k]) { const z = l.find(x => x && x.id === r.id); if (!z) { dif.push(k + ' ' + r.id + ' gone'); continue; } for (const f in r) if (typeof r[f] === 'string' && z[f] !== r[f] && !/updatedAt/.test(f) && !/onerror/.test(r[f]) && !(r.id === 'P7' && f === 'notes')) dif.push(k + ' ' + r.id + '.' + f + ': ' + String(z[f]).slice(0, 80)); } }
  ok(!dif.length, 'every row and every ordinary text is in the cloud as it was', dif.slice(0, 6));
  const p7 = KV.get('projects').value.find(x => x.id === 'P7').notes, b7 = await B.p.evaluate(() => (window._crm.projects.find(x => x.id === 'P7') || {}).notes); ok(p7 === "New note (9'); done" && b7 === p7, 'a change made on one computer is in the cloud and on the other one', { p7, b7 });
  for (const S of [A, B]) { const r = await S.p.evaluate(() => ({ ran: window.__ran || 0, n: (window._crm.projects || []).length, own: JSON.stringify(window._crm.projects).includes('onerror=') })); ok(!r.ran && r.n === 12 && !r.own, S.who + ': no outsider words ran, the list is whole', r); }
} catch (e) { ok(false, 'stopped: ' + (e && e.stack || e)); } finally { await b.close(); }
console.log(bad ? 'FAILED ' + bad : 'ALL PASS'); process.exit(bad ? 1 : 0);
