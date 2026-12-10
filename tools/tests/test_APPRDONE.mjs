// test_APPRDONE.mjs <build-dir> — patch APPRDONE, the CRM side (owner 12/10, ✅ Approvals with 21 cards: "did some of these already").
// Node only (no browser): the page's <script id="gc-patch-apprdone"> from index.html run against stand-ins for the CRM pieces it uses
// (the sign-up list, the CRM's fetch, 📜 approvals history, the sub matcher). Made-up subs only; nothing leaves this computer.
//   1. a decision on any CRM path (✅ Approvals, Subs → 🔨 Bid site requests, 🔐 Sub portal accounts: approve / deny / sign-in off /
//      delete) closes its card AT ONCE on this computer, and the call says where it was made (nothing else in the call changes)
//   2. a computer whose list is old re-checks (s-signups): the cards already done elsewhere close; logged once in 📜 approvals history
//      "closed — already done on <where> by <who>" (never twice: not after a reload, not when history already has the decision)
//   3. one card per e-mail; a card the server still lists 30 minutes after a local close comes back (nothing is hidden for good)
//   4. "🔗 already in CRM" never points at the record the CRM made from that same sign-up; a real CRM sub still matches
//   5. after the quick fix / a delete / a decision in 🔐 Sub portal accounts the new-account requests reload; the patch is idempotent
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const BUILD = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..'));
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const m = /<script id="gc-patch-apprdone">([\s\S]*?)<\/script>/.exec(html);
ok('0 the block is in index.html once, after patch SUBREACCT, with its marker', !!m && html.split('<script id="gc-patch-apprdone">').length === 2 && html.indexOf('id="gc-patch-subreacct"') < html.indexOf('id="gc-patch-apprdone"') && /\/\* APPRDONE \*\//.test(m[1]));
ok('0 patch APPRHIST knows the outcome "closed"', /closed: \['✔', 'Closed — already done'\] \};   \/\* APPRDONE \*\//.test(html));
ok('0 no alert() / confirm() / prompt() in the block', !/\b(alert|confirm|prompt)\s*\(/.test(m[1].replace(/W\.confirm/g, 'X')) && !/W\.confirm|window\.confirm/.test(m[1]));

/* ── stand-ins ── */
const LS = new Map(), LISTENERS = {}, CALLS = [], HIST = [], LOGGED = [];
let RAW = [], AT = Date.now(), SYNCS = 0, REACCT = 0, SERVER = { ids: ['u3'], done: [] };
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body, clone() { return res(status, body); } });
const W = {
  console: { log() {}, warn() {} }, JSON, Date, Math, Object, Array, String, Number, Promise, RegExp, isNaN, isFinite, parseInt, Error,
  setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {},
  localStorage: { getItem: k => (LS.has(k) ? LS.get(k) : null), setItem: (k, v) => LS.set(k, String(v)) },
  document: { hidden: false, addEventListener: (t, f) => { (LISTENERS[t] = LISTENERS[t] || []).push(f); } },
  __GC_AUTH__: { isAdmin: () => true, email: () => 'owner@grayco.test' },
  _crm: { users: [{ name: 'Olive Owner', email: 'owner@grayco.test' }, { name: 'Ofelia Office', email: 'office@grayco.test' }], vendors: [], subs: [] },
  _gcSubsBids: { list: () => RAW.slice(), at: () => AT, sync: () => { SYNCS++; return Promise.resolve(); } },
  _gcApprHist: { log: r => { LOGGED.push(r); HIST.push(Object.assign({ at: new Date().toISOString() }, r)); return r; }, all: () => HIST.slice() },
  _gcSubReacct: { load: () => { REACCT++; return Promise.resolve([]); } },
  _gcApprovalSetFresh() {}, _gcApprovalsRefresh() {},
  fetch: async (url, o) => {
    const b = o && o.body ? JSON.parse(o.body) : {}; CALLS.push({ url, b });
    if (/portal-access/.test(url) && b.action === 's-signups') return res(200, { ok: true, ids: SERVER.ids, done: SERVER.done, at: new Date().toISOString() });
    if (/portal-access/.test(url) && b.action === 's-bids-approve') return res(200, { ok: true, approved: b.approve !== false });
    if (/sub-accounts/.test(url)) return res(200, { ok: true });
    return res(404, { ok: false });
  }
};
/* the matcher stand-in: by e-mail, else by company name */
W._gcSubMatch = { match: (x, list) => { const e = String(x.email || '').toLowerCase(), c = String(x.company || '').toLowerCase(); const r = list.find(v => v && String(v.email || '').toLowerCase() === e) || list.find(v => v && String(v.name || '').toLowerCase() === c); return r ? { kind: 'strong', rec: r, why: String(r.email || '').toLowerCase() === e ? 'e-mail' : 'company name', cands: [] } : { kind: 'none', cands: [] }; } };
W._gcBidSubs = { matchSignup: b => W._gcSubMatch.match({ email: b.email, company: b.company }, W._crm.vendors), decisions: () => ({}) };
W.window = W;
const ctx = vm.createContext(W);
vm.runInContext(m[1], ctx);
const S = W._gcApprDone;
const tick = () => new Promise(r => setTimeout(r, 30));
const click = el => (LISTENERS.click || []).forEach(f => f({ target: { closest: sel => (sel.split(',').some(x => el.indexOf(x.trim()) > -1) ? {} : null) } }));
const ids = () => W._gcSubsBids.list().map(b => b.id);
const mk = (id, co, extra) => Object.assign({ id, company: co, name: 'Pat ' + co.split(' ')[0], email: id + '@' + co.toLowerCase().replace(/[^a-z]+/g, '') + '.test', trades: ['Drywall'] }, extra || {});
RAW = [mk('u1', 'Waller Heat Demo'), mk('u2', 'Tuck Ground Demo'), mk('u3', 'Sam Brick Demo'), mk('u4', 'Paint Demo'), mk('u5', 'Glass Demo'), mk('u6', 'Roof Demo')];

ok('1 the list every card is made from is wrapped once (✅ Approvals rows, APPROVE badge, field My Approvals)', !!S && W._gcSubsBids.list.__gcApprDone === true && JSON.stringify(ids()) === JSON.stringify(['u1', 'u2', 'u3', 'u4', 'u5', 'u6']));
/* 1. the CRM's own calls */
click('#gc-apx-mount');
await W.fetch('/.netlify/functions/portal-access', { method: 'POST', body: JSON.stringify({ action: 's-bids-approve', id: 'u1', approve: true }) });
await tick();
const c1 = CALLS.filter(c => c.b.action === 's-bids-approve').pop();
ok('1 ✅ Approvals ✅ Approve → the card closes at once; the call says "✅ Approvals" (id / approve unchanged)', !ids().includes('u1') && c1.b.where === '✅ Approvals' && c1.b.id === 'u1' && c1.b.approve === true, { ids: ids(), c1 });
click('[data-p="bids-no"]');
await W.fetch('/.netlify/functions/portal-access', { method: 'POST', body: JSON.stringify({ action: 's-bids-approve', id: 'u2', approve: false }) });
await tick();
ok('1 Subs → 🔨 Bid site requests ✕ → closed, where "Subs → 🔨 Bid site requests"', !ids().includes('u2') && CALLS.filter(c => c.b.action === 's-bids-approve').pop().b.where === 'Subs → 🔨 Bid site requests');
for (const [a, id, extra] of [['approve', 'u4', { approve: true }], ['disable', 'u5', {}], ['delete', 'u6', { confirm: 'x' }]]) {
  click('#gc-sa-sheet');
  await W.fetch('/.netlify/functions/sub-accounts', { method: 'POST', body: JSON.stringify(Object.assign({ action: a, id }, extra)) });
}
await tick(); const st = S.state(); await new Promise(r => setTimeout(r, 1000));
ok('1 🔐 Sub portal accounts: approve / sign-in off / delete → each card closed at once', JSON.stringify(ids()) === JSON.stringify(['u3']), ids());
ok('1 … and the list is re-read from the server (the CRM\'s own minute check), the new-account requests reloaded after a delete', SYNCS >= 1 && REACCT >= 1, { SYNCS, REACCT });
await W.fetch('/.netlify/functions/portal-access', { method: 'POST', body: JSON.stringify({ action: 's-thread', projectId: 'P1', party: 'c' }) });
ok('1 every other call goes through untouched', CALLS.slice(-1)[0].b.action === 's-thread' && !('where' in CALLS.slice(-1)[0].b));
ok('1 state(): what this computer closed (decision + where)', st.closed.u1.decision === 'approved' && st.closed.u1.where === '✅ Approvals' && st.closed.u2.decision === 'denied' && st.closed.u5.where === '🔐 Sub portal accounts', st.closed);

/* 2. an old list (this computer's minute check stuck): re-check */
RAW = [mk('u3', 'Sam Brick Demo'), mk('u7', 'Waller Heating Demo'), mk('u8', 'Tucker Ground Demo'), mk('u9', 'Stale Fence Demo')];
AT = Date.now() - 9 * 3600e3;
SERVER = { ids: ['u3', 'u9'], done: [
  { id: 'u7', email: 'u7@x.test', company: 'Waller Heating Demo', decision: 'approved', why: 'approved', where: 'the bid site', by: 'office@grayco.test', at: new Date(Date.now() - 3600e3).toISOString() },
  { id: 'u8', email: 'u8@x.test', company: 'Tucker Ground Demo', decision: 'denied', why: 'sign-in turned off', where: '🔐 Sub portal accounts', by: 'owner@grayco.test', at: new Date(Date.now() - 7200e3).toISOString() }] };
ids();   /* the cards were shown */
await S.check(true); await tick();
ok('2 the list is 9 h old → re-checked (s-signups): the cards done elsewhere close, the waiting ones stay', JSON.stringify(ids()) === JSON.stringify(['u3', 'u9']), ids());
const L7 = LOGGED.find(r => r.key === 'bp:su:u7'), L8 = LOGGED.find(r => r.key === 'bp:su:u8');
ok('2 📜 history: "closed — already done on the bid site by Ofelia Office"', !!L7 && L7.decision === 'closed' && L7.note === 'closed — already done on the bid site by Ofelia Office' && /Waller Heating Demo/.test(L7.title), L7);
ok('2 📜 history: "closed — already done on 🔐 Sub portal accounts by Olive Owner (sign-in turned off)"', !!L8 && L8.note === 'closed — already done on 🔐 Sub portal accounts by Olive Owner (sign-in turned off)', L8);
const n0 = LOGGED.length;
await S.check(true); await tick();
ok('2 checking again logs nothing more (idempotent)', LOGGED.length === n0, LOGGED.length - n0);
/* a reload (new page, same computer): the ledger keeps it once */
HIST.length = 0;
const W2 = Object.assign({}, W, { __GC_PATCH_APPRDONE__: false, _gcApprDone: null, _gcSubsBids: { list: () => RAW.slice(), at: () => AT, sync: () => Promise.resolve() }, _gcBidSubs: { matchSignup: () => null, decisions: () => ({}) } });
W2.window = W2; W2.fetch = W.fetch.__gcApprDone ? async (u, o) => { const b = o && o.body ? JSON.parse(o.body) : {}; if (/s-signups/.test(o.body)) return res(200, { ok: true, ids: SERVER.ids, done: SERVER.done }); return res(200, { ok: true }); } : W.fetch;
const ctx2 = vm.createContext(W2); vm.runInContext(m[1], ctx2);
W2._gcSubsBids.list(); await W2._gcApprDone.check(true); await tick();
ok('2 after a reload: not logged a second time', LOGGED.length === n0, LOGGED.slice(n0));
/* a decision history already has (made on another computer, logged there) → no "closed" line */
LS.clear(); HIST.length = 0;
HIST.push({ key: 'bp:su:u10', decision: 'approved', at: new Date(Date.now() - 1800e3).toISOString() });
RAW = [mk('u10', 'Logged Elsewhere Demo')]; AT = Date.now() - 3600e3; ids();
SERVER = { ids: [], done: [{ id: 'u10', company: 'Logged Elsewhere Demo', decision: 'approved', why: 'approved', where: '✅ Approvals', by: 'office@grayco.test', at: new Date(Date.now() - 1800e3).toISOString() }] };
const n1 = LOGGED.length; await S.check(true); await tick();
ok('2 a decision already in 📜 history (made on another computer) → the card closes, no second history line', !ids().includes('u10') && LOGGED.length === n1, LOGGED.slice(n1));
/* a sign-up never shown here and decided normally → nothing logged; one closed for a rule (archived) → logged */
SERVER = { ids: [], done: [{ id: 'u11', company: 'Never Shown Demo', decision: 'approved', why: 'approved', where: '✅ Approvals', by: 'office@grayco.test', at: new Date().toISOString() },
  { id: 'u12', company: 'Archived Demo', decision: 'denied', why: 'archived', where: '🔐 Sub portal accounts', by: 'owner@grayco.test', at: new Date().toISOString() }] };
const n2 = LOGGED.length; await S.check(true); await tick();
ok('2 never shown here + decided the normal way → not logged here (its own history line is where it was made); archived → logged once', LOGGED.length === n2 + 1 && LOGGED[n2].key === 'bp:su:u12', LOGGED.slice(n2));

/* 3. one card per e-mail; a local close the server never confirms comes back after 30 min */
SERVER = { ids: [], done: [] }; AT = Date.now(); S.state();
RAW = [mk('u20', 'Twin Demo'), Object.assign(mk('u21', 'Twin Demo'), { email: mk('u20', 'Twin Demo').email }), mk('u22', 'Other Demo')];
ok('3 two sign-ups with one e-mail → one card', JSON.stringify(ids()) === JSON.stringify(['u20', 'u22']), ids());
S.closeLocal('u22', 'approved', '✅ Approvals');
ok('3 closed here → hidden while the server catches up', !ids().includes('u22'));
const real = Date.now; Date.now = () => real() + 31 * 60000; AT = Date.now();
ok('3 the server still lists it 30 min on (its list is newer) → shown again (never hidden for good)', ids().includes('u22'));
Date.now = real;

/* 4. "🔗 already in CRM" */
const SIGN = mk('u30', 'Waller Heat Demo');
W._crm.vendors = [{ id: 'SBP' + SIGN.email.replace(/[^a-z0-9]+/g, '').slice(0, 24), name: 'Waller Heat Demo', email: SIGN.email, source: 'portal', portalHold: true, bidPortalUserId: 'u30' }];
const m1 = W._gcBidSubs.matchSignup(SIGN);
ok('4 the only "match" is the record the CRM made from this same sign-up → no "already in CRM"', m1 && m1.kind === 'none', m1);
W._crm.vendors.push({ id: 'VEN1', name: 'Waller Heat Demo', email: 'office@wallerheat.test', source: 'manual' });
const m2 = W._gcBidSubs.matchSignup(SIGN);
ok('4 a real CRM sub of that name still matches ("already in CRM: Waller Heat Demo")', m2 && m2.kind === 'strong' && m2.rec.id === 'VEN1', m2);
ok('4 S.shadow: a hand-made CRM record is never treated as the sign-up\'s own', S.shadow(W._crm.vendors[0], SIGN) === true && S.shadow(W._crm.vendors[1], SIGN) === false);

/* 5. new-account requests reload after the quick fix; idempotent */
const r0 = REACCT;
await W.fetch('/.netlify/functions/sub-accounts', { method: 'POST', body: JSON.stringify({ action: 'set-password', id: 'u3', generate: true }) });
await new Promise(r => setTimeout(r, 400));
ok('5 the quick fix (🎲 temporary password) → the new-account requests reload (the server closed the request)', REACCT === r0 + 1);
const f0 = W.fetch, l0 = W._gcSubsBids.list;
vm.runInContext(m[1], ctx);
ok('5 running the block again changes nothing (one wrapper each)', W.fetch === f0 && W._gcSubsBids.list === l0);
const py = path.join(BUILD, 'tools/patch_APPRDONE.py');
ok('5 tools/patch_APPRDONE.py is there (re-run prints "already patched")', fs.existsSync(py) && /already patched/.test(fs.readFileSync(py, 'utf8')));

const spHtml = fs.readFileSync(path.join(BUILD, 'subportal/index.html'), 'utf8'), bun = (/assets\/(index-[A-Za-z0-9_-]+\.js)/.exec(spHtml) || [])[1];
ok('6 the bid site (built) answers a closed new-account request: "GrayCo already fixed your account"', !!bun && /data-reacct-closed/.test(fs.readFileSync(path.join(BUILD, 'subportal/assets', bun), 'utf8')), bun);
const n = R.filter(Boolean).length; console.log('\nAPPRDONE ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
