// test_PEOPLEKEEP.mjs <build-dir> — patch PEOPLEKEEP: what is typed on a person is never lost or hidden by an older copy of the
// people list (owner 12/10: "I entered their numbers, they're gone. Why is any info I'm typing in ever deleting?" — ⚙ Admin →
// 👤 Employees showed "—" for the Estimator's and the Project Manager's cell while the cloud's people list had both numbers).
// Made-up people (titles only), made-up 555 numbers; the offline harness — nothing leaves this computer.
//   A. node — the block is in index.html once; ✏️ EDIT and Edit My Info stamp; the block has no timers / network calls.
//   B. browser, one Owner — ⚙ Admin → 👤 Employees open with focus in a box: numbers saved elsewhere reach the list (it kept "—"
//      while the cloud and the disk had them); a pull whose copies carry the same save stamp; the merge rules on the page's code:
//      an older copy (re-stamped elsewhere) never blanks or rolls back a typed title / e-mail / phone, in either order; a field
//      cleared on purpose later stays cleared; a newer save of a field nobody stamped still wins (as before).
//   C. browser, two computers of the owners — the second one is off-line with the OLD list; on the first, ✏️ EDIT on the
//      Estimator: cell, title and e-mail typed into empty boxes → Save; on the second (still off-line) ✏️ EDIT on the same
//      Estimator: the vehicle typed → Save; back on-line it syncs. Every typed value is kept on both screens and in the cloud.
//   D. no dialogs, no page errors.
// Usage: NODE_PATH=<node_modules> node tools/tests/test_PEOPLEKEEP.mjs <build-dir>   (GC_HARNESS = the offline harness)
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const d10 = v => String(v == null ? '' : v).replace(/\D/g, '').replace(/^1(\d{10})$/, '$1');

console.log('A. node — index.html');
const T = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
ok(T.split('<script id="gc-patch-peoplekeep">').length === 2 && T.includes('__GC_PATCH_PEOPLEKEEP__'), 'the PEOPLEKEEP block is in index.html once');
ok(T.includes('window._gcPhoneStamp(kt,Ne))||{})/* PHONESAVE */,...((window._gcPeopleStamp&&window._gcPeopleStamp(kt,Ne))||{})/* PEOPLEKEEP */}')
  && T.includes('{...Ee,...y,..._ps,...((window._gcPeopleStamp&&window._gcPeopleStamp(Ee,y))||{})/* PEOPLEKEEP */}'), '✏️ EDIT and My Profile → Edit My Info stamp the fields they change');
const blk = (T.split('<script id="gc-patch-peoplekeep">')[1] || '').split('</script>')[0];
ok(blk && !/setTimeout|setInterval|SETTIMEOUT|ST\.call|fetch\(|alert\(|confirm\(/.test(blk), 'the block has no timers, no network calls, no dialogs');
ok(T.indexOf('<script id="gc-patch-peoplekeep">') > T.indexOf('<script id="gc-patch-phonesave">'), 'it runs after PHONESAVE (its phone guard first, then field by field)');

const HP = process.env.GC_HARNESS || [process.cwd() + '/tools/tests/lib/wN/harness_PS.mjs', process.cwd() + '/tools/tests/lib/wN/harness_N.mjs'].find(p => fs.existsSync(p)) || '';
if (!HP || !fs.existsSync(HP)) { console.log('B–D skipped — no harness'); console.log((fail ? 'FAILED' : 'ALL PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); }
const H = await import(pathToFileURL(HP).href);
const sleep = H.sleep;
const ADM = Object.keys(H.ACCOUNTS).filter(e => H.ACCOUNTS[e].role === 'admin');
const OLD = '2026-11-01T00:00:00.000Z';
const EST = 'estimator.demo@grayco-cs.com', PM = 'pm.demo@grayco-cs.com';
const people = () => [
  { id: 'u1', name: H.ACCOUNTS[ADM[0]].name, email: ADM[0], role: 'Admin', payType: 'owner', active: true, phone: '9015550001', updatedAt: OLD },
  { id: 'u2', name: H.ACCOUNTS[ADM[1]].name, email: ADM[1], role: 'Admin', payType: 'owner', active: true, phone: '9015550002', updatedAt: OLD },
  { id: 'u3', name: 'Demo Estimator', email: EST, role: 'Estimator', title: 'Commercial Estimator', active: true, phone: '', vehicle: '', updatedAt: OLD, savedAt: OLD },
  { id: 'u4', name: 'Demo Roofing PM', email: PM, role: 'Project Manager', title: 'Roofing manager', active: true, phone: '', updatedAt: OLD, savedAt: OLD },
  { id: 'u5', name: 'Demo Office', email: 'office.demo@grayco-cs.com', role: 'Office', active: true, phone: '9015550005', updatedAt: OLD }];
H.resetCloud();
H.cset('users', people());
H.cset('projects', []); H.cset('leads', []);
const access = r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ sec2: true, admin: true, payroll: true, office: false }) });
const NOHELP = () => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} };
async function open(name, email){
  const A = await H.computer(name, { build, init: [NOHELP] });
  await A.ctx.route('**/rest/v1/rpc/gc_my_access', access);
  ok(await H.signIn(A, email, 25000), name + ': an Owner signed in');
  await H.waitFor(A, () => !!(window._setView && window._crm && (window._crm.users || []).length >= 5 && window._gcPhoneSave && window._gcUnionMerge), null, 90000);
  await sleep(3000);
  await A.ev(() => {
    window.__vis = e => { if (!e) return false; const r = e.getBoundingClientRect(); const st = getComputedStyle(e); return r.width > 1 && r.height > 1 && st.visibility !== 'hidden' && st.display !== 'none' && !!e.offsetParent; };
    window.__btn = (re, root) => [...(root || document).querySelectorAll('button')].filter(__vis).find(b => new RegExp(re).test((b.innerText || '').trim()));
    window.__row = name => [...document.querySelectorAll('#root tr')].filter(__vis).find(tr => (tr.innerText || '').includes(name));
    window.__setV = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
  });
  return A;
}
const openEmployees = A => A.ev(async () => {
  window._setView('admin'); await new Promise(z => setTimeout(z, 2500));
  for (let i = 0; i < 8 && !__row('Demo Estimator'); i++) { const bk = __btn('Back to Employees'); if (bk) bk.click(); else { const b = __btn('Employees'); if (b) b.click(); } await new Promise(z => setTimeout(z, 1000)); }
  return !!__row('Demo Estimator');
});
/* the Employees list: the Phone column (3rd) of a person's row */
const phoneCell = (A, n) => A.ev(n => { const tr = __row(n); const td = tr && tr.querySelectorAll('td')[2]; return td ? String(td.innerText || '').trim() : 'no row'; }, n);
const editRow = (A, n) => A.ev(async n => { const tr = __row(n); if (!tr) return false; const b = [...tr.querySelectorAll('button')].find(x => /EDIT/.test(x.innerText || '')); if (!b) return false; b.click(); await new Promise(z => setTimeout(z, 900)); return true; }, n);
const setField = (A, label, v) => A.ev(([l, v]) => {
  const lab = [...document.querySelectorAll('#root label, #root div')].filter(x => x.children.length && (x.firstChild && (x.firstChild.textContent || '').trim() === l));
  const inp = lab.map(x => x.querySelector('input')).filter(Boolean)[0]; if (!inp) return false; __setV(inp, v); return true; }, [label, v]);
const save = A => A.ev(async () => { const b = __btn('^Save Changes$'); if (!b) return false; b.click(); await new Promise(z => setTimeout(z, 1200)); return true; });
const pageRec = (A, id) => A.ev(i => { const u = ((window._crm && window._crm.users) || []).find(x => x && x.id === i) || {}; return { phone: d(u.phone), title: String(u.title || ''), email: String(u.email || ''), vehicle: String(u.vehicle || '') }; function d(v){ return String(v || '').replace(/\D/g, ''); } }, id);
const cloudRec = id => { const u = (H.cget('users') || []).find(x => x && x.id === id) || {}; return { phone: d10(u.phone), title: String(u.title || ''), email: String(u.email || ''), vehicle: String(u.vehicle || '') }; };

/* ═══ B ═══ */
console.log('B. one Owner — the pull and the merge rules');
const A = await open('A', ADM[0]);
/* 0. the live case: the Employees list is open, a box has focus (the tab search box takes it when the CRM opens); the numbers
      are saved elsewhere (the server's 🔔 Cell-for-texts writer: phone + phoneAt + updatedAt) and reach the cloud */
{
  ok(await openEmployees(A), '⚙ Admin → 👤 Employees opens');
  const foc = await A.ev(() => { const i = [...document.querySelectorAll('input')].filter(__vis).find(x => !x.closest('form,[role="dialog"],#gc-otv-goals,#gc-otv-lobbycard')); /* not the 📺 office TV strip: it takes its own boxes off the page for a moment by itself */ if (!i) return ''; i.focus(); return document.activeElement === i ? (i.placeholder || i.type || 'box') : ''; });
  ok(!!foc, 'a box on the page has focus (' + foc + ')');
  const t0 = new Date().toISOString();
  H.cset('users', people().map(u => u.id === 'u3' ? Object.assign({}, u, { phone: '(901) 555-0103', phoneAt: t0, updatedAt: t0 }) : u.id === 'u4' ? Object.assign({}, u, { phone: '(901) 555-0104', phoneAt: t0, updatedAt: t0 }) : u));
  await A.ev(() => window._gcPullNow && window._gcPullNow(true));
  let cells = null, disk = null;
  for (let i = 0; i < 15; i++) { await sleep(2000); cells = [await phoneCell(A, 'Demo Estimator'), await phoneCell(A, 'Demo Roofing PM')]; if (cells.every(c => d10(c).length === 10)) break; }
  disk = await A.ev(async () => ((await window.idbGet('users')) || []).filter(u => /^u[34]$/.test(u.id)).map(u => String(u.phone || '').replace(/\D/g, '').length));
  ok(disk.every(n => n === 10), '(this computer\'s disk has both numbers after the pull)', disk);
  ok(cells.every(c => d10(c).length === 10), 'the Employees list shows both numbers while the box still has focus (it kept "—")', cells.map(c => d10(c).length));
  ok(await A.ev(() => !!document.activeElement && document.activeElement.tagName === 'INPUT'), '… and the box kept its focus');
}
/* 1. this computer's copy and the cloud's carry the SAME save stamp; only the cloud's has the numbers */
{
  const T0 = '2026-12-10T17:29:00.000Z', P = '2026-12-10T16:31:11.360Z';
  const mine = people().map(u => Object.assign({}, u, /^u[34]$/.test(u.id) ? { updatedAt: T0 } : {}));
  const cloud = mine.map(u => u.id === 'u3' ? Object.assign({}, u, { phone: '(901) 555-0103', phoneAt: P }) : u.id === 'u4' ? Object.assign({}, u, { phone: '(901) 555-0104', phoneAt: P }) : u);
  /* the pull's own steps, on the page's own code: the union merge, then the last step */
  const steps = await A.ev(async ([mine, cloud]) => { const R = window._gcUnionMerge('users', mine, cloud); const out = await window._gcPullMerge('users', R, mine);
    const g = (l, i) => String((l.find(x => x.id === i) || {}).phone || '').replace(/\D/g, '').length; return { union: g(R, 'u3'), last: [g(out, 'u3'), g(out, 'u4')] }; }, [mine, cloud]);
  ok(steps.last[0] === 10 && steps.last[1] === 10, 'a pull whose copies carry the same save stamp: the cloud\'s numbers survive the pull\'s last step', steps);
  /* … end to end: this page has the old copy on disk and on screen, the cloud the numbered one */
  await A.ev(async mine => { await window.idbSet('users', mine); window._setUsers(mine.slice()); }, mine);
  await sleep(1500);
  H.cset('users', cloud);
  await A.ev(() => window._gcPullNow && window._gcPullNow(true));
  let got = null; for (let i = 0; i < 12; i++) { await sleep(1500); got = [await pageRec(A, 'u3'), await pageRec(A, 'u4')]; if (got[0].phone.length === 10 && got[1].phone.length === 10) break; }
  ok(got[0].phone.length === 10 && got[1].phone.length === 10, '… end to end: after a pull the page has both numbers', got.map(x => x.phone.length));
  ok(await openEmployees(A), '⚙ Admin → 👤 Employees opens');
  const c3 = await phoneCell(A, 'Demo Estimator'), c4 = await phoneCell(A, 'Demo Roofing PM');
  ok(d10(c3).length === 10 && d10(c4).length === 10 && !/—/.test(c3 + c4), 'the Employees list shows both numbers (it showed "—")', [c3.length, c4.length, /—/.test(c3 + c4)]);
}
/* 2-5. the merge rules (the page's own union merge — the one pull, push and the save queue use) */
{
  const r = await A.ev(async () => {
    const M = (a, b) => window._gcUnionMerge('users', a, b)[0];
    const base = { id: 'x3', name: 'Demo Estimator', email: '', title: 'Commercial Estimator', phone: '', updatedAt: '2026-12-10T16:00:00.000Z' };
    /* typed here: e-mail, cell, title (✏️ EDIT stamps them) */
    const typedNe = { email: 'estimator.typed@grayco-cs.com', phone: '(901) 555-0103', title: 'Senior Estimator' };
    const typed = Object.assign({}, base, typedNe, (window._gcPhoneStamp && window._gcPhoneStamp(base, typedNe)) || {}, (window._gcPeopleStamp && window._gcPeopleStamp(base, typedNe)) || {});
    /* an older copy re-stamped later on another computer (a sweep / an edit of something else) */
    const stale = Object.assign({}, base, { updatedAt: '2099-01-01T00:00:00.000Z', vehicle: 'White truck' });
    const a = M([typed], [stale]), b = M([stale], [typed]);
    const pick = x => ({ email: x.email, phone: String(x.phone || '').replace(/\D/g, '').length, title: x.title, vehicle: x.vehicle || '' });
    /* cleared on purpose later: the e-mail box emptied in ✏️ EDIT */
    await new Promise(z => setTimeout(z, 20));
    const clrNe = { email: '' };
    const cleared = Object.assign({}, typed, clrNe, (window._gcPeopleStamp && window._gcPeopleStamp(typed, clrNe)) || {});
    const c = M([typed], [cleared]), c2 = M([cleared], [typed]);
    /* a newer save of a field nobody stamped (as before: the newer copy wins it) */
    const plainOld = { id: 'x5', title: 'Estimator', updatedAt: '2026-12-01T00:00:00.000Z' }, plainNew = { id: 'x5', title: 'Lead Estimator', updatedAt: '2026-12-05T00:00:00.000Z' };
    const d = M([plainOld], [plainNew]).title, d2 = M([plainNew], [plainOld]).title;
    return { a: pick(a), b: pick(b), c: c.email, c2: c2.email, d, d2, stamp: !!typed._pfAt && !!typed._pfAt.title };
  });
  ok(r.stamp, 'a ✏️ EDIT save stamps the fields it typed (_pfAt)', r);
  const good = x => x.email === 'estimator.typed@grayco-cs.com' && x.phone === 10 && x.title === 'Senior Estimator' && x.vehicle === 'White truck';
  ok(good(r.a) && good(r.b), 'an older copy re-stamped elsewhere never blanks or rolls back the typed e-mail, cell and title (either order); its own vehicle comes through', r);
  ok(r.c === '' && r.c2 === '', 'a field cleared on purpose later stays cleared (either order)', r);
  ok(r.d === 'Lead Estimator' && r.d2 === 'Lead Estimator', 'a newer save of a field nobody stamped still wins, as before', r);
}

/* ═══ C ═══ */
console.log('C. two computers — the second one off-line with the old list');
H.cset('users', people());
await A.ev(async l => { await window.idbSet('users', l); window._setUsers(l.slice()); }, people());
const B = await open('B', ADM[1]);
await sleep(3000);
const OFF = r => r.abort();
await B.ctx.route('**/rest/v1/gc_kv**', OFF);
ok(await openEmployees(A), 'computer 1: ⚙ Admin → 👤 Employees');
ok(await editRow(A, 'Demo Estimator'), 'computer 1: ✏️ EDIT on the Estimator');
ok(await setField(A, 'Phone', '901-555-0103') && await setField(A, 'Title', 'Senior Estimator') && await setField(A, 'Email', 'estimator.typed@grayco-cs.com'), 'computer 1: cell, title and e-mail typed into the boxes');
ok(await save(A), 'computer 1: Save Changes');
const up = await (async () => { for (let i = 0; i < 30; i++) { const c = cloudRec('u3'); if (c.phone.length === 10 && c.title === 'Senior Estimator') return true; try { await A.ev(() => window._gcPushAll && window._gcPushAll()); } catch (e) {} await sleep(1500); } return false; })();
ok(up, 'computer 1: it reaches the cloud', cloudRec('u3'));
ok(await openEmployees(B), 'computer 2 (off-line, the old list): ⚙ Admin → 👤 Employees');
ok(await editRow(B, 'Demo Estimator'), 'computer 2: ✏️ EDIT on the same Estimator (its old copy)');
await B.ev(async () => { const b = __btn('Additional'); if (b) b.click(); await new Promise(z => setTimeout(z, 600)); });
ok(await setField(B, 'Vehicle', 'White F-250'), 'computer 2: 📋 Additional → the vehicle typed');
ok(await save(B), 'computer 2: Save Changes');
await sleep(3000);
await B.ctx.unroute('**/rest/v1/gc_kv**', OFF);
let fin = null;
for (let i = 0; i < 30; i++) {
  try { await B.ev(() => window._gcPushAll && window._gcPushAll()); } catch (e) {}
  await sleep(2000);
  try { await A.ev(() => window._gcPullNow && window._gcPullNow(true)); await B.ev(() => window._gcPullNow && window._gcPullNow(true)); } catch (e) {}
  await sleep(2000);
  fin = { cloud: cloudRec('u3'), A: await pageRec(A, 'u3'), B: await pageRec(B, 'u3') };
  if (i >= 4 && [fin.cloud, fin.A, fin.B].every(x => x.vehicle === 'White F-250' && x.title === 'Senior Estimator')) break;
}
const all = x => x.phone.length === 10 && x.title === 'Senior Estimator' && x.email === 'estimator.typed@grayco-cs.com';
const view = x => ({ phone: x.phone.length, title: x.title === 'Senior Estimator', email: x.email === 'estimator.typed@grayco-cs.com', vehicle: x.vehicle === 'White F-250' });
ok(all(fin.cloud) && fin.cloud.vehicle === 'White F-250', 'the cloud keeps computer 1\'s cell, title and e-mail AND computer 2\'s vehicle', view(fin.cloud));
ok(all(fin.A) && fin.A.vehicle === 'White F-250', 'computer 1\'s screen: everything typed on both', view(fin.A));
ok(all(fin.B) && fin.B.vehicle === 'White F-250', 'computer 2\'s screen: everything typed on both', view(fin.B));
await openEmployees(A);
const cA = await phoneCell(A, 'Demo Estimator');
ok(d10(cA).length === 10, 'computer 1: the Employees list shows the cell', cA.length);

console.log('D. no dialogs, no page errors');
const errs = A.errs.concat(B.errs).filter(e => !/favicon|ERR_|net::|Failed to load resource|Failed to fetch/i.test(String(e)));
ok(!A.dialogs.length && !B.dialogs.length, 'no dialogs (no alert / confirm / prompt)', A.dialogs.concat(B.dialogs));
ok(!errs.length, 'no page errors', errs.slice(0, 5));
await A.close(); await B.close();
console.log((fail ? 'FAILED' : 'ALL PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
