// test_PHONESAVE.mjs <build-dir> — patch PHONESAVE: a staff phone is saved in ONE place (the people list, gc_kv "users", field
// `phone`) and every reader sees it (owner 12/9: "It also keeps saying people dont have Phone numbers like it's not saving or
// something"). Made-up people (titles only), made-up 555 numbers; the offline harness — nothing leaves this computer.
//   A. node — the real server code (_lib/smsalert.js + terminate.js's piece-by-piece writer) on an in-memory gc_kv:
//      a cell saved from the 🔔 box / the 📱 card lands on the CRM record (phone + phoneAt); every server reader (text routing
//      cellOf / staffList, the call order, the field call) reads it; someone else's number: owners / the office only (by role);
//      the same number twice writes nothing; an empty 📱 box never clears the CRM number; a list kept in pieces is changed in place.
//   B. browser — the Project Manager on a phone (GrayCo Field → ⚙ Settings → 👤 My profile): "No phone on file" + a one-tap field
//      (no popup); Save → the people list on the page, the server's CRM record, the 🔔 box, the flyer lookup all have it; it
//      survives a reload and a stale copy of the people list pushed by another computer (and the page puts it back in the cloud).
//   C. browser — the Office Admin (desk): My Profile → ✏️ Edit My Info → Phone → 💾 Save: stamped, in the cloud, kept through a
//      stale remote copy; the office changes the Estimator's number in the 🔔 box (by role); a Project Manager cannot.
//   D. no dialogs, no page errors, no navy in the new field.
// Usage: NODE_PATH=<node_modules> node tools/tests/test_PHONESAVE.mjs <build-dir>   (GC_HARNESS = the offline harness_N.mjs)
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const d10 = v => String(v == null ? '' : v).replace(/\D/g, '').replace(/^1(\d{10})$/, '$1');
const FN_DIR = path.join(build, 'netlify/functions/_lib');
const SA = require(path.join(FN_DIR, 'smsalert.js')), EX = require(path.join(FN_DIR, 'exec.js'));
const CO = require(path.join(FN_DIR, 'callorder.js')), FC = require(path.join(FN_DIR, 'fieldcall.js'));

console.log('A. node — the server');
const T = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
ok(T.includes('<script id="gc-patch-phonesave">') && /W\._gcPhoneSave = \{/.test(T) && /W\._gcStaffPhone = function/.test(T), 'the PHONESAVE block is in index.html');
ok(/window\._gcPhoneStamp&&window\._gcPhoneStamp\(g,y\)/.test(T) && /window\._gcPhoneStamp&&window\._gcPhoneStamp\(kt,Ne\)/.test(T), 'My Profile and ✏️ EDIT stamp a phone change');
ok(typeof SA.usersPhone === 'function' && /PHONESAVE/.test(fs.readFileSync(path.join(build, 'netlify/functions/texts.js'), 'utf8')), 'smsalert.usersPhone + texts.js copy-over are there');

/* an in-memory gc_kv behind exec.js's Supabase seam (what terminate.js's piece-by-piece writer uses) */
function fakeSb(store, writes){
  return async (p, opts) => {
    opts = opts || {}; const m = String(opts.method || 'GET').toUpperCase(), u = new URL('http://x/' + p);
    const res = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
    if (u.pathname !== '/gc_kv') return res(404, {});
    const kf = u.searchParams.get('key') || '';
    if (m === 'GET') { const keys = kf.startsWith('in.(') ? kf.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')) : [kf.slice(3)];
      return res(200, keys.map(k => { const r = store.get(k); return r ? { key: k, value: JSON.parse(JSON.stringify(r.value)), updated_at: r.updated_at } : null; }).filter(Boolean)); }
    const b = JSON.parse(opts.body || '{}');
    if (m === 'PATCH') { const k = kf.slice(3), at = (u.searchParams.get('updated_at') || '').slice(3), r = store.get(k);
      if (!r || r.updated_at !== at) return res(200, []); store.put(k, b.value, b.updated_at); if (writes) writes.push(k); return res(200, [{ key: k }]); }
    if (m === 'POST') { store.put(b.key, b.value, b.updated_at); if (writes) writes.push(b.key); return res(201, []); }
    return res(405, {});
  };
}
const ACC = { owner: 'owner1@grayco-cs.com', owner2: 'owner2@grayco-cs.com', office: 'officeadmin@grayco-cs.com', pm: 'projectmgr@grayco-cs.com', est: 'estimator@grayco-cs.com' };
function people(E){ return [
  { id: 'u1', name: 'Owner', email: E.owner, role: 'Admin', payType: 'owner', active: true, phone: '9015550001' },
  { id: 'u2', name: 'Co-Owner', email: E.owner2, role: 'Admin', payType: 'owner', active: true, phone: '(901) 555-0002' },
  { id: 'u3', name: 'Office Admin', email: E.office, role: 'Office Admin', active: true, phone: '' },
  { id: 'u4', name: 'Project Manager', email: E.pm, role: 'Project Manager', active: true, phone: '' },
  { id: 'u5', name: 'Estimator', email: E.est, role: 'Estimator', active: true, phone: '' }]; }
const MEM = new Map(), KV = {}, W1 = [];
const memStore = { get: k => MEM.get(k), put: (k, v, at) => MEM.set(k, { value: v, updated_at: at }) };
let USERS_OF = () => { const r = MEM.get('users'); return r ? r.value : []; };
const sbOrig = EX._D.sb;
EX._D.sb = fakeSb(memStore, W1);
SA._D.people = async () => ({ users: JSON.parse(JSON.stringify(USERS_OF())), staff: [] });
SA._D.kvGet = async k => KV[k];
SA._D.kvCas = async (k, f) => { const nv = f(KV[k]); if (nv !== undefined) KV[k] = nv; return nv; };
MEM.set('users', { value: people(ACC), updated_at: '2026-12-01T00:00:00.000Z' });
const rec = email => USERS_OF().find(u => u.email === email) || {};
{
  let r = await SA.savePerson(ACC.pm, { phone: '901-555-0104' }, { email: ACC.pm });
  ok(r.ok && d10(rec(ACC.pm).phone) === '9015550104' && rec(ACC.pm).phoneAt, 'their own cell from the 🔔 box → on the CRM record (phone + phoneAt)', { ok: r.ok, has: !!rec(ACC.pm).phone, at: !!rec(ACC.pm).phoneAt });
  ok(KV[SA.KEY] && KV[SA.KEY].people[ACC.pm] && d10(KV[SA.KEY].people[ACC.pm].phone) === '9015550104', 'the text-alerts row has the same number');
  ok((await SA.cellOf(ACC.pm)) === '9015550104', 'text routing (cellOf) reads it');
  ok((SA.staffList(await SA._D.people()).find(x => x.email === ACC.pm) || {}).phone === '9015550104', 'staffList (every staff text) reads it');
  ok(CO.userPhone(rec(ACC.pm)) === '9015550104' && FC.userPhone(rec(ACC.pm)) === '9015550104', 'the call order and the field call read it');
  const v = await SA.personView(ACC.pm);
  ok(v && v.cell.crm === '9015550104' && v.cell.effective === '9015550104', 'the 🔔 box shows it as the CRM number', v && v.cell && Object.keys(v.cell));
  const n0 = W1.length; r = await SA.savePerson(ACC.pm, { phone: '(901) 555-0104' }, { email: ACC.pm });
  ok(r.ok && W1.length === n0, 'the same number again writes nothing (idempotent)', W1.slice(n0));
  r = await SA.savePerson(ACC.est, { phone: '9015550105' }, { email: ACC.pm });
  ok(!r.ok && r.code === 403 && !rec(ACC.est).phone, 'a Project Manager cannot change someone else\'s number (403, nothing written)', r);
  r = await SA.savePerson(ACC.est, { phone: '9015550105' }, { email: ACC.office, office: true });
  ok(r.ok && d10(rec(ACC.est).phone) === '9015550105', 'the office (role) can — on the Estimator\'s CRM record');
  await SA.save({ people: { [ACC.office]: { on: true, phone: '9015550103' }, [ACC.owner]: { on: true, phone: '' } } }, ACC.owner);
  ok(d10(rec(ACC.office).phone) === '9015550103' && d10(rec(ACC.owner).phone) === '9015550001', 'the 📱 card: a typed cell lands on the record; an empty box (= follow the record) never clears it');
  { const L2 = people(ACC).concat([{ id: 'U5', name: 'Office', email: ACC.office, role: 'Office', active: true, payType: 'salary' }]); L2[2].phone = '(901) 555-0103';
    const x2 = SA.staffList({ users: L2, staff: [] }).find(x => x.email === ACC.office);
    ok(x2 && x2.phone === '9015550103', 'two records of one e-mail (the built-in "Office" default beside the real one): the number still counts', x2 && x2.phone ? 'has' : 'none'); }
  /* a people list kept in pieces (the CRM's chunk format): the piece with the person is changed in place */
  const L = people(ACC);
  MEM.clear(); MEM.set('users', { value: [], updated_at: '2026-01-01T00:00:00.000Z' });
  MEM.set('users__manifest', { value: { chunked: true, count: 2 }, updated_at: '2026-12-02T00:00:00.000Z' });
  MEM.set('users__chunk0', { value: L.slice(0, 3), updated_at: '2026-12-02T00:00:00.000Z' }); MEM.set('users__chunk1', { value: L.slice(3), updated_at: '2026-12-02T00:00:00.000Z' });
  r = await SA.usersPhone(ACC.est, '9015550115', ACC.office);
  ok(r.ok && r.changed && d10(MEM.get('users__chunk1').value.find(u => u.email === ACC.est).phone) === '9015550115' && MEM.get('users').value.length === 0, 'a chunked list: the piece is changed, the single row untouched');
}
EX._D.sb = sbOrig;

/* ── B / C: the browser ── */
const HP = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
if (!fs.existsSync(HP)) { console.log('B–D skipped — no harness at ' + HP); console.log((fail ? 'FAILED' : 'ALL PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); }
const H = await import(pathToFileURL(HP).href);
const sleep = H.sleep;
const mail = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ofRole = r => Object.keys(H.ACCOUNTS).filter(e => H.ACCOUNTS[e].role === r);   /* the harness's sign-ins, picked by role (titles only) */
const E = { owner: ofRole('admin')[0], owner2: ofRole('admin')[1], office: mail('u-office'), pm: mail('u-pm'), est: ofRole('staff').find(e => H.ACCOUNTS[e].id !== 'u-pm') };
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
H.resetCloud();
H.cset('users', people(E));
H.cset('projects', [{ id: 'P1', po: 'PO-1001', name: 'Sample Roof Job', client: 'Sample Client', address: '1 Sample St', type: 'Roofing', pm: 'Project Manager', status: 'Active', contract: 18000, createdAt: ago(20), updatedAt: ago(1) }]);
H.cset('leads', []);
/* the server: the real smsalert rules on the harness cloud (its gc_kv "users" row, through terminate.js's writer) */
const cloudStore = { get: k => { const r = H.cloud.get(k); return r ? { value: r.value, updated_at: r.updated_at } : undefined; }, put: (k, v, at) => H.cloud.set(k, { key: k, value: JSON.parse(JSON.stringify(v)), updated_at: at }) };
EX._D.sb = fakeSb(cloudStore, null);
USERS_OF = () => H.cget('users') || [];
for (const k of Object.keys(KV)) delete KV[k];
const WHO = { pm: { email: E.pm }, office: { email: E.office, office: true } };
const POSTS = [];
H.onFn('texts', async ({ query, body, method, A }) => {
  const who = WHO[A.name] || {};
  if (query.nprefs) {
    const target = String((method === 'POST' ? body.email : query.email) || who.email).toLowerCase(), self = target === who.email, boss = !!(who.admin || who.office);
    if (!self && !boss) return { status: 403, body: { ok: false, error: 'You can see only your own notifications.' } };
    if (method === 'POST') { POSTS.push({ by: A.name, email: target, patch: body.patch }); const r = await SA.savePerson(target, body.patch || {}, who); if (!r.ok) return { status: r.code || 400, body: r }; }
    const v = await SA.personView(target); if (!v) return { status: 404, body: { ok: false, error: 'Not an active staff member.' } };
    return Object.assign({ ok: true, canAppr: !!who.admin, canEdit: self || boss, canWelcome: !!who.admin, self }, v);
  }
  return { ok: true };
});
const access = rec0 => async r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(Object.assign({ sec2: true, admin: false, payroll: false, office: false }, rec0)) });
/* one person = every record of their e-mail (a built-in default can sit beside the real one): the one with a number */
const cloudRec = email => { const l = (H.cget('users') || []).filter(u => u && String(u.email).toLowerCase() === email); return l.find(u => d10(u.phone).length === 10) || l[0] || {}; };
const pageRec = (A, email) => A.ev(e => { const l = ((window._crm && window._crm.users) || []).filter(x => x && String(x.email).toLowerCase() === e); const u = l.find(x => String(x.phone || '').replace(/\D/g, '').length >= 10) || l[0] || {}; return { phone: String(u.phone || ''), phoneAt: String(u.phoneAt || '') }; }, email);
const isNavy = `(c => { const m = /rgba?\\((\\d+), (\\d+), (\\d+)/.exec(c || ''); if (!m) return false; const r = +m[1], g = +m[2], b = +m[3]; return b >= 60 && b <= 160 && r < 60 && g < 80 && b - r > 40; })`;
const IPH = `(() => { const d = (o, k, v) => { try { Object.defineProperty(o, k, { get: () => v, configurable: true }); } catch (e) {} }; d(Navigator.prototype, 'userAgent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'); d(Navigator.prototype, 'platform', 'iPhone'); d(Navigator.prototype, 'maxTouchPoints', 5); })()`;
/* another computer pushes its old copy of the people list: everyone's number as it was before (no phoneAt), a newer save stamp */
function pushStale(){ const t = new Date().toISOString(); H.cset('users', people(E).map(u => Object.assign({}, u, { updatedAt: t, notes: undefined }))); }

console.log('B. the Project Manager on a phone — ⚙ Settings → 👤 My profile');
const P = await H.computer('pm', { build, mobile: true, init: IPH });
await P.ctx.route('**/rest/v1/rpc/gc_my_access', access({}));
ok(await H.signIn(P, E.pm, 25000), 'the Project Manager signed in');
await H.waitFor(P, () => !!(window._crm && (window._crm.users || []).length >= 5 && window._gcPhoneSave && window._gcFP && window._gcFP.settings), null, 90000);
await sleep(4000);
const drawSettings = A => A.ev(() => { let o = document.getElementById('t-ps-set'); if (o) o.remove(); o = document.createElement('div'); o.id = 't-ps-set'; o.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:#fff;overflow:auto;padding:12px'; o.innerHTML = '<div class="acts"></div>'; document.body.appendChild(o); window._gcFP.settings(o, {});
  const sec = o.querySelector('[data-sec="profile"]'); return { text: sec ? sec.innerText : '', field: !!(sec && sec.querySelector('.gcps [data-gcps-in]')), where: !!(sec && sec.querySelector('[data-gcps-where="me"]')) }; });
let s1 = await drawSettings(P);
ok(/No phone on file/.test(s1.text) && s1.field && /Add your cell/.test(s1.text), 'no number: "No phone on file" and a one-tap field right there (says what it is for)', s1);
const pg = P.page();
await pg.locator('#t-ps-set .gcps [data-gcps-in]').fill('901 555 0104');
await pg.locator('#t-ps-set .gcps [data-gcps-go]').tap();
const said = await H.waitFor(P, () => { const m = document.querySelector('#t-ps-set .gcps [data-gcps-msg]'); return m && /Saved/.test(m.textContent) ? m.textContent : ''; }, null, 15000);
ok(/✓ Saved — \(901\) 555-0104/.test(said), 'one tap: "✓ Saved — (901) 555-0104" inline', said);
let pr = await pageRec(P, E.pm);
ok(d10(pr.phone) === '9015550104' && pr.phoneAt, 'the people list on this page has it (phone + phoneAt)', pr);
ok(POSTS.some(x => x.by === 'pm' && x.email === E.pm && d10(x.patch.phone) === '9015550104'), 'the server got ONE person\'s number (texts ?nprefs=1)');
ok(await (async () => { for (let i = 0; i < 20; i++) { if (d10(cloudRec(E.pm).phone) === '9015550104') return true; await sleep(1500); } return false; })(), 'the CRM record in the cloud has it (the server wrote it; a whole-list upload from this phone landing after it is put right)');
ok((await SA.cellOf(E.pm)) === '9015550104', 'staff texts go to it (cellOf)');
const rd = await P.ev(async () => { const me = ((window._crm.users || []).find(u => /project manager/i.test(u.role || '') ) || {});
  const box = document.createElement('div'); document.body.appendChild(box); await window._gcNotifProf.render(box, me.email, { self: true });
  const out = { staff: window._gcStaffPhone(me), flyer: window._gcPersonPhone ? window._gcPersonPhone('Project Manager') : 'n/a', cell: (box.querySelector('[data-np-cell]') || {}).value || '', warn: !!box.querySelector('.gcnp-warn') }; box.remove(); return out; });
ok(rd.staff === '(901) 555-0104' && rd.flyer === '(901) 555-0104', 'the page\'s readers: the staff phone and the flyer / job-sheet lookup', rd);
ok(rd.cell === '(901) 555-0104' && !rd.warn, 'the 🔔 Notifications box shows it and no "no cell" warning', rd);
s1 = await drawSettings(P);
ok(/\(901\) 555-0104/.test(s1.text) && !s1.field && !/No phone on file/.test(s1.text), '⚙ Settings → 👤 My profile now shows the number (no field)', s1);
await sleep(8000);
await P.goto();
await H.waitFor(P, () => !!(window._crm && (window._crm.users || []).length >= 5 && window._gcPhoneSave), null, 90000);
await sleep(5000);
pr = await pageRec(P, E.pm);
ok(d10(pr.phone) === '9015550104', 'after a reload it is still there', pr);
pushStale();
ok(!d10(cloudRec(E.pm).phone), '(another computer pushed its old copy: the cloud has no number for the Project Manager now)');
await P.ev(() => window._gcPullNow && window._gcPullNow(true)); await sleep(6000);
pr = await pageRec(P, E.pm);
ok(d10(pr.phone) === '9015550104', 'the remote people-list merge keeps the number on this page', pr);
const back = await (async () => { for (let i = 0; i < 40; i++) { if (d10(cloudRec(E.pm).phone) === '9015550104') return true; try { await P.ev(() => window._gcPushAll && window._gcPushAll()); } catch (e) {} await sleep(1500); } return false; })();
ok(back, 'and it is put back in the cloud (a phone\'s field guard holds whole-list uploads: the server puts the number back)', { cloud: !!cloudRec(E.pm).phone, resent: await P.ev(() => window.__gcPhoneResent || 0), server: await P.ev(() => window.__gcPhoneServer || 0), checks: await P.ev(() => [window.__gcPhoneChecks || 0, window.__gcPhoneBumped || 0]), unsent: await P.ev(() => window._gcUnsent ? window._gcUnsent().map(x => x.key) : null) });
const mg = await P.ev(() => { const L = [{ id: 'u4', email: 'x@grayco-cs.com', phone: '(901) 555-0104', phoneAt: '2026-12-09T10:00:00.000Z', updatedAt: '2026-12-09T10:00:00.000Z' }];
  const stale = [{ id: 'u4', email: 'x@grayco-cs.com', phone: '', updatedAt: '2026-12-09T11:00:00.000Z', title: 'changed elsewhere' }];
  const cleared = [{ id: 'u4', email: 'x@grayco-cs.com', phone: '', phoneAt: '2026-12-09T12:00:00.000Z', updatedAt: '2026-12-09T12:00:00.000Z' }];
  const a = window._gcUnionMerge('users', L, stale)[0], b = window._gcUnionMerge('users', stale, L)[0], c = window._gcUnionMerge('users', L, cleared)[0];
  return { a: a.phone, aT: a.title, b: b.phone, c: c.phone }; });
ok(mg.a === '(901) 555-0104' && mg.aT === 'changed elsewhere' && mg.b === '(901) 555-0104', 'the merge rule: a newer copy without a number keeps the number (its other changes still come through), either order', mg);
ok(mg.c === '', 'a number cleared on purpose (a newer phoneAt) stays cleared', mg);
const refuse = await P.ev(async (e) => window._gcPhoneSave.save(e, '9015550199'), E.est);
ok(refuse && !refuse.ok && /office/i.test(refuse.error) && !d10(cloudRec(E.est).phone), 'a Project Manager cannot change someone else\'s number (told to ask the office; nothing saved)', refuse);
const navyP = await P.ev(`(() => { const box = document.createElement('div'); box.innerHTML = window._gcPhoneSave.field(window._gcPhoneSave.me()); document.body.appendChild(box); const n = [...box.querySelectorAll('*')].map(e => getComputedStyle(e)).filter(st => ${isNavy}(st.backgroundColor) || ${isNavy}(st.color) || ${isNavy}(st.borderTopColor)).length; box.remove(); return n; })()`);
ok(!navyP, 'no navy in the one-tap field');
const dlgP = P.dialogs.slice(), errP = P.errs.filter(e => !/favicon|ERR_|net::|Failed to load resource/i.test(String(e)));
await P.close();

console.log('C. the Office Admin (desk) — My Profile → ✏️ Edit My Info; the Estimator\'s number in 🔔');
const O = await H.computer('office', { build, viewport: { width: 1440, height: 900 } });
await O.ctx.route('**/rest/v1/rpc/gc_my_access', access({ payroll: true, office: true }));
ok(await H.signIn(O, E.office, 25000), 'the Office Admin signed in');
await H.waitFor(O, () => !!(window._crm && (window._crm.users || []).length >= 5 && window._gcPhoneSave && window._setView), null, 90000);
await sleep(5000);
const opened = await O.ev(async () => {
  window._setView('myprofile');
  const vis = e => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; };
  for (let i = 0; i < 30; i++) { const b = [...document.querySelectorAll('button')].filter(vis).find(x => /Edit My Info/.test(x.innerText || '')); if (b) { b.click(); break; } await new Promise(z => setTimeout(z, 300)); }
  for (let i = 0; i < 30; i++) {
    const lab = [...document.querySelectorAll('label, div, span')].filter(vis).find(x => (x.textContent || '').trim() === 'Phone' && x.children.length === 0 && x.parentElement && x.parentElement.querySelector('input'));
    const inp = lab && lab.parentElement.querySelector('input'); if (inp) { inp.setAttribute('data-t-ph', '1'); return true; }
    await new Promise(z => setTimeout(z, 300));
  }
  return false;
});
ok(opened, 'My Profile → ✏️ Edit My Info → the Phone box');
const op = O.page();
await op.locator('[data-t-ph]').fill('(901) 555-0103');
await O.ev(() => { const b = [...document.querySelectorAll('button')].find(x => /Save Changes/.test(x.innerText || '')); if (b) b.click(); });
await sleep(1500);
let orc = await pageRec(O, E.office);
ok(d10(orc.phone) === '9015550103' && orc.phoneAt, 'saved on the page with its stamp (phoneAt)', orc);
const up = await (async () => { for (let i = 0; i < 40; i++) { if (d10(cloudRec(E.office).phone) === '9015550103') return true; try { await O.ev(() => window._gcPushAll && window._gcPushAll()); } catch (e) {} await sleep(1500); } return false; })();
ok(up, 'it reaches the cloud\'s people list');
ok((await SA.cellOf(E.office)) === '9015550103' && CO.userPhone(cloudRec(E.office)) === '9015550103', 'the server readers (staff texts, call order) see it');
pushStale();
await O.ev(() => window._gcPullNow && window._gcPullNow(true)); await sleep(6000);
orc = await pageRec(O, E.office);
ok(d10(orc.phone) === '9015550103', 'a stale remote copy of the people list does not blank it', orc);
await O.goto();
await H.waitFor(O, () => !!(window._crm && (window._crm.users || []).length >= 5 && window._gcNotifProf && window._gcPhoneSave), null, 90000);
await sleep(5000);
orc = await pageRec(O, E.office);
ok(d10(orc.phone) === '9015550103', 'and after a reload', orc);
/* the office changes the Estimator's number (by role) in the 🔔 box of the Estimator's profile */
await O.ev(async (e) => { const box = document.createElement('div'); box.id = 't-np'; document.body.appendChild(box); await window._gcNotifProf.render(box, e, {}); }, E.est);
const warnE = await O.ev(() => (document.querySelector('#t-np .gcnp-warn') || {}).innerText || '');
ok(/has no cell number — type it in the 📱 box above and press Save cell/.test(warnE), 'someone else\'s missing number: the note says where (the box right above)', warnE);
await op.locator('#t-np [data-np-cell]').fill('901-555-0105');
await op.locator('#t-np [data-np-go="cell"]').click();
await H.waitFor(O, () => /Saved/.test((document.querySelector('#t-np [data-np-msg="cell"]') || {}).innerText || ''), null, 10000);
const er = await pageRec(O, E.est);
ok(d10(er.phone) === '9015550105' && d10(cloudRec(E.est).phone) === '9015550105', 'the office saved the Estimator\'s number: on this page AND on the CRM record in the cloud', { page: !!er.phone, cloud: !!cloudRec(E.est).phone });
const note = await O.ev(() => { window._gcNoCellNote({ noCell: true, noCellName: 'Project Manager' }, 'Project Manager'); const n = [...document.querySelectorAll('[data-gc-nocell]')].pop(); return n ? n.innerText : ''; });
ok(/has no cell number — add it in ⚙ Admin → 👤 Employees → 👁 Profile → 🔔 Notifications → 📱 Cell for texts/.test(note), 'the after-assignment note tells the office where to add it', note);

console.log('D. no dialogs, no page errors');
const errO = O.errs.filter(e => !/favicon|ERR_|net::|Failed to load resource/i.test(String(e)));
ok(!dlgP.length && !O.dialogs.length, 'no dialogs (no alert / confirm / prompt)', dlgP.concat(O.dialogs));
ok(!errP.length && !errO.length, 'no page errors', errP.concat(errO).slice(0, 5));
await O.close();
EX._D.sb = sbOrig;
console.log((fail ? 'FAILED' : 'ALL PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
