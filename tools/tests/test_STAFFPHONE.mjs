// test_STAFFPHONE.mjs <build-dir> — patch STAFFPHONE: ONE effective staff phone for every reader (owner 12/10: ⚙ Admin → Employees
// showed "—" for a Project Manager and an Estimator and the after-assignment note said "has no cell number": "I've put it in here
// before and it's in other places"). Made-up people (titles only), made-up 555 numbers; nothing leaves this computer.
//   A. node — netlify/functions/_lib/staffphone.js order (phone → cell → mobile → … → profile.phone); the text routing (smsalert
//      staffList / cellOf / resolve: the 🔔 Cell for texts first, then the record), the field call, the call chain, the Marketing
//      Manager thread read a number kept only in `cell` / `mobile`.
//   S. node — the REAL subportal.js (qaa_world): a GrayCo person's bid-site profile / PROJECT CONTACTS gets the number from the CRM
//      record's `cell` when `phone` is empty; an admin's still never reaches a sub.
//   B. browser (the offline harness) — an Owner on ⚙ Admin → 👤 Employees: a number kept in `cell` shows (marked "(cell)"); a number
//      only in the 🔔 Cell for texts shows (marked); nobody's → "—". ✏️ EDIT opens with the number in the Phone box; an EDIT opened
//      while the Phone box was empty, saved after a number arrived from the 🔔 box, keeps the number (no blank, no newer stamp);
//      an unchanged box writes no phone; a typed number is saved (stamped); no dialogs, no page errors, no navy.
// Usage: node tools/tests/test_STAFFPHONE.mjs <build-dir>   (GC_HARNESS = the offline harness_N.mjs)
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const d10 = v => String(v == null ? '' : v).replace(/\D/g, '').replace(/^1(\d{10})$/, '$1');
const LIB = path.join(build, 'netlify/functions/_lib');
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ═══ A. node ═══ */
console.log('A. node — the server readers');
const T = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
ok(T.includes('<script id="gc-patch-staffphone">') && T.split('<script id="gc-patch-staffphone">').length === 2, 'the STAFFPHONE block is in index.html once');
ok(T.includes('children:(window._gcStaffPhoneCell?window._gcStaffPhoneCell(ye):ye.phone)||"—"') && T.includes('window._gcStaffPhoneForm&&window._gcStaffPhoneForm(W,Ne)')
  && T.includes('window._gcStaffPhoneForm&&window._gcStaffPhoneForm(g,y)') && T.includes('Te.phone=window._gcStaffPhoneOpen(ye)'), 'the Employees list, ✏️ EDIT and Edit My Info use it');
const PH = require(path.join(LIB, 'staffphone.js'));
ok(PH.of({ phone: '', cell: '901-555-0101', mobile: '9015550102' }) === '9015550101' && PH.of({ phone: '(901) 555-0100', cell: '9015550101' }) === '9015550100'
  && PH.of({ mobile: '1-901-555-0102' }) === '9015550102' && PH.of({ profile: { phone: '9015550103' } }) === '9015550103' && PH.of({ phone: '555' }) === '' && PH.of(null) === ''
  && PH.of({ phone: '9015550100' }, '9015550109') === '9015550109', 'order: Cell for texts → phone → cell → mobile → … → profile.phone; a short number is no number');
ok(PH.pick({ phone: '', smsPhone: '9015550104' }).field === 'smsPhone' && PH.raw({ phone: '', cell: '901-555-0101' }) === '901-555-0101', 'pick says which field; raw keeps how it was typed');

const SA = require(path.join(LIB, 'smsalert.js'));
const E = { own: 'owner1@grayco-cs.com', pm: 'projectmgr@grayco-cs.com', est: 'estimator@grayco-cs.com', mm: 'marketing@grayco-cs.com', no: 'nophone@grayco-cs.com' };
const PEOPLE = () => [
  { id: 'a1', name: 'Owner', email: E.own, role: 'Admin', payType: 'owner', active: true, phone: '9015550001' },
  { id: 'a2', name: 'Project Manager', email: E.pm, role: 'Project Manager', active: true, phone: '', cell: '901-555-0111' },
  { id: 'a3', name: 'Estimator', email: E.est, role: 'Estimator', active: true, phone: '', mobile: '(901) 555-0122' },
  { id: 'a4', name: 'Marketing Manager', email: E.mm, role: 'Marketing Manager', active: true, cellPhone: '9015550133' },
  { id: 'a5', name: 'Nobody', email: E.no, role: 'Project Manager', active: true, phone: '' }];
const KV = {};
SA._D.people = async () => ({ users: PEOPLE(), staff: [{ email: E.mm, name: 'Marketing Manager', role: 'staff', profile: 'marketing', mkt_active: true }] });
SA._D.kvGet = async k => KV[k];
{
  const L = SA.staffList({ users: PEOPLE(), staff: [] }), by = e => L.find(x => x.email === e) || {};
  ok(by(E.pm).phone === '9015550111' && by(E.est).phone === '9015550122' && by(E.mm).phone === '9015550133' && by(E.no).phone === '', 'text routing (staffList): a number in cell / mobile / cellPhone counts; none → none', L.map(x => [x.name, !!x.phone]));
  ok(await SA.cellOf(E.pm) === '9015550111' && await SA.cellOf(E.est) === '9015550122' && await SA.cellOf(E.no) === '', 'cellOf (the "has no cell number" note): cell / mobile found; nobody\'s → ""');
  KV.gc_sms_alerts = { people: { [E.pm]: { on: true, phone: '9015550199' } } };
  ok(await SA.cellOf(E.pm) === '9015550199', 'the 🔔 Cell for texts comes first');
  const v = await SA.personView(E.est);
  ok(v && v.cell.effective === '9015550122' && v.cell.crm === '9015550122', 'the 🔔 box of the Estimator shows the number from mobile', v && v.cell);
  delete KV.gc_sms_alerts;
}
{
  const FC = require(path.join(LIB, 'fieldcall.js')), CC = require(path.join(LIB, 'callchain.js')), MM = require(path.join(LIB, 'mmmsg.js'));
  const fcSrc = fs.readFileSync(path.join(LIB, 'fieldcall.js'), 'utf8'), ccSrc = fs.readFileSync(path.join(LIB, 'callchain.js'), 'utf8');
  ok(/staffphone\.js'\)\.of\(u\)/.test(fcSrc) && /staffphone\.js'\)\.of\(u\)/.test(ccSrc), 'the field call and the call chain read the one effective phone');
  let mg = []; try { mg = (MM.managers || (MM._t && MM._t.managers))({ users: PEOPLE(), staff: [{ email: E.mm, profile: 'marketing', mkt_active: true }] }); } catch (e) { mg = [{ err: String(e) }]; }
  ok(mg.length === 1 && mg[0].cell === '9015550133', 'the Marketing Manager thread finds a number kept in cellPhone', mg);
}

/* ═══ S. the bid site server (subportal.js) ═══ */
console.log('S. the bid site server — staff phones / PROJECT CONTACTS');
const W = await import('./qaa_world.mjs');
const { DB, TOK, putRow } = W;
W.install();
const F = W.fns(build);
W.H.resetCloud(); W.H.cset('projects', []); W.H.cset('leads', []); W.H.cset('schedule', []);
/* patch FAVPHONE (owner 12/11): only a ⭐ Preferred sub sees the PM's / estimator's phone — this sub is one (the CRM sub record) */
W.H.cset('subs', [{ id: 'S-DEMO', name: 'Demo Roofing', company: 'Demo Roofing', email: 'sub@demo.test', trade: 'Roofing', isSub: true, subFlag: 'preferred', subFlagAt: new Date().toISOString() }]);
W.H.cset('users', [{ id: 'c1', name: 'Demo Owner', email: 'owner@grayco-cs.com', role: 'Admin', phone: '', cell: '901-555-0100' },
  { id: 'c2', name: 'Pat Demo', email: 'pdemo@grayco-cs.com', role: 'Project Manager', title: 'Project Manager', phone: '', cell: '901-555-0200' },
  { id: 'c3', name: 'Evan Demo', email: 'edemo@grayco-cs.com', role: 'Estimator', title: 'Estimator', phone: '', mobile: '901-555-0300' }]);
DB.gc_staff.push({ email: 'owner@grayco-cs.com', name: 'Demo Owner', role: 'admin', active: true }, { email: 'pdemo@grayco-cs.com', name: 'Pat Demo', role: 'pm', active: true }, { email: 'edemo@grayco-cs.com', name: 'Evan Demo', role: 'estimator', active: true });
const staffRow = (id, email, name) => putRow('users', id, { id, email, name, phone: '', title: '', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: id, email });
staffRow('st_owner', 'owner@grayco-cs.com', 'Demo Owner'); staffRow('st_pdemo', 'pdemo@grayco-cs.com', 'Pat Demo'); staffRow('st_edemo', 'edemo@grayco-cs.com', 'Evan Demo');
W.ACC['sub@demo.test'] = { pw: 'Sub-Pass-1', id: 'auth-sub' }; TOK['tk-sub'] = 'sub@demo.test'; W.ACC['owner@grayco-cs.com'] = { pw: 'Admin-Pass-1', id: 'auth-owner' }; TOK['tk-owner'] = 'owner@grayco-cs.com';
putRow('users', 'u_sub', { id: 'u_sub', role: 'sub', approved: true, email: 'sub@demo.test', name: 'Demo Sub', company: 'Demo Roofing', trades: ['Roofing'], authUserId: 'auth-sub' }, { user_id: 'u_sub', email: 'sub@demo.test' });
putRow('subdocs', 'u_sub', { items: [] }, { user_id: 'u_sub' });
putRow('jobs', 'J1', { id: 'J1', title: 'Warehouse Reroof Demo', visibility: 'public', draft: false, status: 'won', wonAt: new Date().toISOString(), pmId: 'st_pdemo', estimatorId: 'st_edemo', grayCoRole: 'gc', tradesSought: 'Roofing', createdAt: new Date().toISOString() }, { job_id: 'J1' });
putRow('bids', 'b1', { id: 'b1', jobId: 'J1', userId: 'u_sub', userCompany: 'Demo Roofing', amount: 1000, status: 'awarded', submittedAt: new Date().toISOString() }, { job_id: 'J1', user_id: 'u_sub' });
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer ' + tok }, body: JSON.stringify(body) }); return { code: r.statusCode, b: JSON.parse(r.body) }; };
{
  const r = await call('tk-sub', { action: 'load', keys: ['users', 'jobs'] }), su = id => ((r.b.data || {}).users || []).find(u => u.id === id) || {};
  ok(r.code === 200 && su('st_pdemo').phone === '901-555-0200' && su('st_edemo').phone === '901-555-0300', 'a sub sees the PM\'s and the Estimator\'s numbers kept only in cell / mobile (PROJECT CONTACTS)', [su('st_pdemo').phone, su('st_edemo').phone]);
  ok(!su('st_owner').phone && su('st_owner').msgOnly === true && !JSON.stringify(r.b).includes('901-555-0100'), 'an admin\'s number (even in cell) never reaches a sub');
  const a = await call('tk-owner', { action: 'load', keys: ['users'] }), au = id => ((a.b.data || {}).users || []).find(u => u.id === id) || {};
  ok(a.code === 200 && au('st_owner').phone === '901-555-0100' && au('st_pdemo').phone === '901-555-0200', 'GrayCo staff on the bid site see them all');
}

/* ═══ B. the CRM page ═══ */
const HP = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
if (!fs.existsSync(HP)) { console.log('B skipped — no harness at ' + HP); console.log((fail ? 'FAILED' : 'ALL PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); }
const H = await import(pathToFileURL(HP).href);
console.log('B. the CRM page — ⚙ Admin → 👤 Employees (an Owner)');
const ADM = Object.keys(H.ACCOUNTS).filter(e => H.ACCOUNTS[e].role === 'admin');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const U = [
  { id: 'u1', name: H.ACCOUNTS[ADM[0]].name, email: ADM[0], role: 'Admin', payType: 'owner', active: true, phone: '9015550001', updatedAt: ago(3) },
  { id: 'u2', name: H.ACCOUNTS[ADM[1]].name, email: ADM[1], role: 'Admin', payType: 'owner', active: true, phone: '9015550002', updatedAt: ago(3) },
  { id: 'u3', name: 'Pam Cellonly', email: 'pam.cellonly@grayco-cs.com', role: 'Project Manager', title: 'Project Manager', active: true, phone: '', cell: '901-555-0111', updatedAt: ago(3) },
  { id: 'u4', name: 'Eli Textsonly', email: 'eli.textsonly@grayco-cs.com', role: 'Estimator', title: 'Estimator', active: true, phone: '', updatedAt: ago(3) },
  { id: 'u5', name: 'Nora Nophone', email: 'nora.nophone@grayco-cs.com', role: 'Project Manager', title: 'Project Manager', active: true, phone: '', updatedAt: ago(3) },
  { id: 'u6', name: 'Gus Late', email: 'gus.late@grayco-cs.com', role: 'Estimator', title: 'Estimator', active: true, phone: '', updatedAt: ago(3) },
  { id: 'u7', name: 'Kim Keep', email: 'kim.keep@grayco-cs.com', role: 'Project Manager', title: 'Project Manager', active: true, phone: '(901) 555-0177', updatedAt: ago(3) }];
H.resetCloud();
H.cset('users', U);
H.cset('projects', [{ id: 'P1', po: 'PO-1001', name: 'Sample Roof Job', client: 'Sample Client', address: '1 Sample St', type: 'Roofing', pm: 'Pam Cellonly', status: 'Active', contract: 18000, createdAt: ago(20), updatedAt: ago(1) }]);
H.cset('leads', []);
let ALERTS = 0;
H.onFn('texts', async ({ query }) => { if (query.alerts) { ALERTS++; return { ok: true, settings: { people: { 'eli.textsonly@grayco-cs.com': { on: true, phone: '9015550144' } } }, staff: [] }; } return { ok: true }; });
const A = await H.computer('owner', { build, init: [() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} }] });
await A.ctx.route('**/rest/v1/rpc/gc_my_access', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ sec2: true, admin: true, payroll: true, office: false }) }));
ok(await H.signIn(A, ADM[0], 25000), 'the Owner signed in');
await H.waitFor(A, () => !!(window._setView && window._crm && (window._crm.users || []).length >= 7 && window._gcStaffPhoneCell), null, 90000);
await sleep(3000);
await A.ev(() => {
  window.__vis = e => { if (!e) return false; const r = e.getBoundingClientRect(); const st = getComputedStyle(e); return r.width > 1 && r.height > 1 && st.visibility !== 'hidden' && st.display !== 'none' && !!e.offsetParent; };
  window.__btn = (re, root) => [...(root || document).querySelectorAll('button')].filter(__vis).find(b => new RegExp(re).test((b.innerText || '').trim()));
  window.__row = name => [...document.querySelectorAll('#root tr')].filter(__vis).find(tr => (tr.innerText || '').includes(name));
  window.__setV = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
});
const openEmployees = () => A.ev(async () => {
  window._setView('admin'); await new Promise(z => setTimeout(z, 2500));
  for (let i = 0; i < 8 && !__row('Pam Cellonly'); i++) { const bk = __btn('Back to Employees'); if (bk) bk.click(); else { const b = __btn('Employees'); if (b) b.click(); } await new Promise(z => setTimeout(z, 1000)); }
  return !!__row('Pam Cellonly');
});
const rowText = name => A.ev(n => { const tr = __row(n); return tr ? tr.innerText.replace(/\s+/g, ' ') : ''; }, name);
ok(await openEmployees(), '⚙ Admin → 👤 Employees opens with the team list');
ok(/\(901\) 555-0111 \(cell\)/.test(await rowText('Pam Cellonly')), 'a number kept in `cell` shows on the list, marked "(cell)"', await rowText('Pam Cellonly'));
ok(/\(901\) 555-0177/.test(await rowText('Kim Keep')) && !/\(cell/.test(await rowText('Kim Keep')), 'a number in Phone shows as before, unmarked');
await sleep(2500);   /* the list's first draw read the 🔔 cells once (no timer) */
await A.ev(async () => { const b = __btn('Back to Employees'); if (b) b.click(); window._setView('dashboard'); await new Promise(z => setTimeout(z, 800)); });
await openEmployees();
ok(ALERTS >= 1 && /\(901\) 555-0144 \(cell for texts\)/.test(await rowText('Eli Textsonly')), 'a number only in the 🔔 Cell for texts (read for the Owner) shows, marked "(cell for texts)"', { ALERTS, row: await rowText('Eli Textsonly') });
const N0 = await A.ev(() => window.__gcStaffPhoneTextsRead || 0);
await A.ev(async () => { const b = __btn('Back to Employees'); if (b) b.click(); window._setView('dashboard'); await new Promise(z => setTimeout(z, 800)); });
await openEmployees(); await sleep(1500);
ok(ALERTS === 1 && N0 === 1 && (await A.ev(() => window.__gcStaffPhoneTextsRead || 0)) === 1, 'the Cell-for-texts read happens once per page open (opening Employees again reads nothing)', { ALERTS, N0 });
const timerSrc = (T.split('<script id="gc-patch-staffphone">')[1] || '').split('</script>')[0];
ok(!/setTimeout|setInterval|SETTIMEOUT|ST\.call/.test(timerSrc), 'the STAFFPHONE block has no timers');
ok(/—/.test(await rowText('Nora Nophone')) && !/555/.test(await rowText('Nora Nophone')), 'nobody\'s number → "—"');

const editRow = name => A.ev(async n => {
  const tr = __row(n); if (!tr) return { err: 'no row' };
  const b = [...tr.querySelectorAll('button')].find(x => /EDIT/.test(x.innerText || '')); if (!b) return { err: 'no EDIT' }; b.click();
  await new Promise(z => setTimeout(z, 900));
  const lab = [...document.querySelectorAll('#root label, #root div')].filter(x => x.children.length && (x.firstChild && (x.firstChild.textContent || '').trim() === 'Phone'));
  const inp = lab.map(l => l.querySelector('input')).filter(Boolean)[0];
  window.__phoneIn = inp || null;
  return { phone: inp ? inp.value : null };
}, name);
const setField = (label, v) => A.ev(([l, v]) => {
  const lab = [...document.querySelectorAll('#root label, #root div')].filter(x => x.children.length && (x.firstChild && (x.firstChild.textContent || '').trim() === l));
  const inp = lab.map(x => x.querySelector('input')).filter(Boolean)[0]; if (!inp) return false; __setV(inp, v); return true; }, [label, v]);
const save = () => A.ev(async () => { const b = __btn('^Save Changes$'); if (!b) return false; b.click(); await new Promise(z => setTimeout(z, 1200)); return true; });
const rec = id => A.ev(i => { const u = (window._crm.users || []).find(x => x.id === i) || {}; return { phone: String(u.phone || ''), phoneAt: String(u.phoneAt || ''), title: String(u.title || ''), cell: String(u.cell || '') }; }, id);

/* 1. EDIT of the cell-only person opens with the number in Phone; Save (title changed) puts it in the Phone field */
let e1 = await editRow('Pam Cellonly');
ok(e1.phone && d10(e1.phone) === '9015550111', '✏️ EDIT opens with the number from `cell` in the Phone box', e1);
await setField('Title', 'Senior Project Manager'); ok(await save(), 'Save Changes');
let r3 = await rec('u3');
ok(d10(r3.phone) === '9015550111' && r3.title === 'Senior Project Manager', '… saved: the number is now in the Phone field too (one home), the title changed', r3);

/* 2. the wipe: EDIT opened while the Phone box was empty; the 🔔 box saves a number meanwhile; Save (title changed) must keep it */
await openEmployees();
let e2 = await editRow('Gus Late');
ok(e2.phone === '', 'EDIT of a person with no number opens with an empty Phone box', e2);
ok(await A.ev(() => window._gcPhoneSave.local('gus.late@grayco-cs.com', '9015550166')), 'meanwhile the 🔔 "📱 Cell for texts" box saves his number (the people list on this page)');
await setField('Title', 'Senior Estimator'); ok(await save(), 'Save Changes (the Phone box still empty)');
let r6 = await rec('u6');
ok(d10(r6.phone) === '9015550166' && r6.title === 'Senior Estimator', 'the number is KEPT — an empty Phone box that opened empty never blanks it', r6);
await sleep(4000);
const c6 = (H.cget('users') || []).find(u => u.id === 'u6') || {};
ok(d10(c6.phone) === '9015550166' && c6.title === 'Senior Estimator', '… and in the cloud', { phone: c6.phone, title: c6.title });

/* 3. an unchanged Phone box writes no phone (a newer number saved elsewhere is not rolled back) */
await openEmployees();
await editRow('Kim Keep');
await A.ev(() => window._gcPhoneSave.local('kim.keep@grayco-cs.com', '9015550178'));
await setField('Title', 'Lead Project Manager'); await save();
let r7 = await rec('u7');
ok(d10(r7.phone) === '9015550178' && r7.title === 'Lead Project Manager', 'an unchanged Phone box does not put the old number back over a newer one', r7);

/* 4. a typed number is saved and stamped */
await openEmployees();
await editRow('Nora Nophone');
await setField('Phone', '901-555-0155'); await save();
let r5 = await rec('u5');
ok(d10(r5.phone) === '9015550155' && !!r5.phoneAt, 'a number typed in ✏️ EDIT → Phone is saved and stamped', r5);
await openEmployees();
ok(/\(?901\)?[ -]?555-0155/.test(await rowText('Nora Nophone')), '… and shows on the list');

/* 5. clearing a number that was in the box still clears it */
await editRow('Nora Nophone');
await setField('Phone', ''); await save();
ok(d10((await rec('u5')).phone) === '', 'clearing a number that was in the Phone box still clears it');

const navy = await A.ev(() => { const isNavy = c => { const m = /rgba?\((\d+), (\d+), (\d+)/.exec(c || ''); if (!m) return false; const r = +m[1], g = +m[2], b = +m[3]; return b >= 60 && b <= 160 && r < 60 && g < 80 && b - r > 40; };
  const tr = __row('Pam Cellonly'); return tr ? [...tr.querySelectorAll('td')].some(td => isNavy(getComputedStyle(td).color) || isNavy(getComputedStyle(td).backgroundColor)) : false; });
ok(!navy, 'no navy in the staff list row');
ok((A.dialogs || []).length === 0, 'no alert / confirm dialogs', A.dialogs);
ok((A.errs || []).length === 0, 'no page errors', A.errs);
try { await A.close(); } catch (e) {}
console.log((fail ? 'FAILED' : 'ALL PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
