// test_PHONEGONE.mjs <build-dir> — patch PHONEGONE: ⚙ Admin's "<a PM> (Project Manager) has no phone number" card only when the
// number is really missing (owner 12/10, after PEOPLEKEEP: the card came back for the Project Manager — "again wtf" — while the
// cloud's people list had his number, typed and stamped).
// Made-up people (titles only), made-up 555 numbers; the offline harness — nothing leaves this computer.
//   A. node — the block is in index.html once, before ADM; the card and Admin's redraw use it; no timers / network / dialogs.
//   B. browser, one Owner — the loss as the owner saw it: this computer opened ⚙ Admin with the people list of the time (the PM
//      without a number), then slept (no connection); meanwhile the PM's number was typed elsewhere and reached the cloud. The
//      computer opens again (its first pull not through yet): the card said the PM has no phone number while the cloud had it.
//      Once the pull is in: the number is on the screen, no card, the cloud still has it.
//      The Employees list's sources: a PM whose number is in the cell field (the Employees list shows it) gets no card.
//      A PM with no number anywhere still gets the card (after the first pull).
//   C. no dialogs, no page errors.
// Usage: node tools/tests/test_PHONEGONE.mjs <build-dir>   (GC_HARNESS = the offline harness)
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const d10 = v => String(v == null ? '' : v).replace(/\D/g, '').replace(/^1(\d{10})$/, '$1');

console.log('A. node — index.html');
const T = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
ok(T.split('<script id="gc-patch-phonegone">').length === 2 && T.split('__GC_PATCH_PHONEGONE__').length >= 2, 'the PHONEGONE block is in index.html once');
ok(T.indexOf('<script id="gc-patch-phonegone">') > 0 && T.indexOf('<script id="gc-patch-phonegone">') < T.indexOf('<script id="gc-patch-adm">'), 'it comes before ADM (Admin draws its cards while the page still loads)');
ok(T.includes("(typeof W._gcPmPhoneMissing === 'function' ? W._gcPmPhoneMissing(u) : !s(u.phone))") && T.includes('pgSig !== top.__pg'), 'the PM card asks _gcPmPhoneMissing; Admin draws the cards again when it may change');
const blk = (T.split('<script id="gc-patch-phonegone">')[1] || '').split('</script>')[0];
ok(blk && !/setTimeout|setInterval|SETTIMEOUT|ST\.call|fetch\(|alert\(|confirm\(|localStorage\.setItem|idbSet/.test(blk), 'the block has no timers, no network calls, no dialogs, writes nothing');
ok(blk && !/#0f2440|navy|claude|opus|sonnet|haiku/i.test(blk), 'no navy colour, no model names');

const HP = process.env.GC_HARNESS || [process.cwd() + '/tools/tests/lib/wN/harness_PS.mjs', process.cwd() + '/tools/tests/lib/wN/harness_N.mjs'].find(p => fs.existsSync(p)) || '';
if (!HP || !fs.existsSync(HP)) { console.log('B–C skipped — no harness'); console.log((fail ? 'FAILED' : 'ALL PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); }
const H = await import(pathToFileURL(HP).href);
const sleep = H.sleep;
const ADM = Object.keys(H.ACCOUNTS).filter(e => H.ACCOUNTS[e].role === 'admin');
const OLD = '2026-11-01T00:00:00.000Z', MORNING = '2026-12-10T10:00:00.000Z';
const PM = 'Demo Roofing PM', PMCELL = 'Demo Cell PM', PMNONE = 'Demo New PM';
const people = typed => [
  { id: 'u1', name: H.ACCOUNTS[ADM[0]].name, email: ADM[0], role: 'Admin', payType: 'owner', active: true, phone: '9015550001', updatedAt: OLD },
  { id: 'u2', name: H.ACCOUNTS[ADM[1]].name, email: ADM[1], role: 'Admin', payType: 'owner', active: true, phone: '9015550002', updatedAt: OLD },
  typed ? { id: 'u4', name: PM, email: 'pm.demo@grayco-cs.com', role: 'Project Manager', title: 'Roofing manager', active: true, phone: '(901) 555-0104', phoneAt: typed, _pfAt: { phone: typed }, updatedAt: typed, savedAt: OLD }
        : { id: 'u4', name: PM, email: 'pm.demo@grayco-cs.com', role: 'Project Manager', title: 'Roofing manager', active: true, phone: '', updatedAt: MORNING, savedAt: OLD },
  { id: 'u6', name: PMCELL, email: 'pm.cell@grayco-cs.com', role: 'Project Manager', active: true, phone: '', cell: '901-555-0106', updatedAt: OLD },
  { id: 'u7', name: PMNONE, email: 'pm.new@grayco-cs.com', role: 'Project Manager', active: true, phone: '', updatedAt: OLD },
  { id: 'u5', name: 'Demo Office', email: 'office.demo@grayco-cs.com', role: 'Office', active: true, phone: '9015550005', updatedAt: OLD }];
H.resetCloud();
H.cset('users', people(null));
H.cset('projects', []); H.cset('leads', []);
const access = r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ sec2: true, admin: true, payroll: true, office: false }) });
const NOHELP = () => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} };
const ready = A => H.waitFor(A, () => !!(window._setView && window._crm && (window._crm.users || []).length >= 6), null, 90000);
/* the ⚙ Admin cards as drawn: which of the three PMs has a "has no phone number" card */
const cards = A => A.ev(([a, b, c]) => { const t = String((document.getElementById('gc-adm-top') || {}).innerText || ''); const card = n => t.includes(n + ' (Project Manager) has no phone number');
  return { drawn: !!document.getElementById('gc-adm-top'), pm: card(a), cell: card(b), none: card(c) }; }, [PM, PMCELL, PMNONE]);
const screenPhone = A => A.ev(() => { const u = ((window._crm && window._crm.users) || []).find(x => x && x.id === 'u4') || {}; return String(u.phone || '').replace(/\D/g, '').length; });
const cloudPhone = () => d10(((H.cget('users') || []).find(x => x && x.id === 'u4') || {}).phone).length;
async function admin(A){ await A.ev(() => window._setView('admin')); for (let i = 0; i < 20; i++) { await sleep(1000); const c = await cards(A); if (c.drawn) return true; } return false; }

console.log('B. one Owner — a computer that opens with the people list of the morning');
const A = await H.computer('A', { build, init: [NOHELP] });
await A.ctx.route('**/rest/v1/rpc/gc_my_access', access);
ok(await H.signIn(A, ADM[0], 25000), 'an Owner signed in');
await ready(A);
await sleep(3000);
ok(await admin(A), '⚙ Admin is open (its cards drawn)');
let c0 = null; for (let i = 0; i < 15; i++) { await sleep(1500); c0 = await cards(A); if (c0.none && c0.pm) break; }
ok(c0.pm && c0.none, '(the morning: the cloud has no number for the PM — the card is right)', c0);
ok(!c0.cell, 'a PM whose number is in the cell field (the 👤 Employees list shows it) gets no card', c0);
/* the computer sleeps; the PM's number is typed elsewhere and reaches the cloud */
const OFF = r => r.abort();
await A.ctx.route('**/rest/v1/gc_kv**', OFF);
H.cset('users', people('2026-12-10T16:30:37.533Z'));
await sleep(2000);
/* it opens again — the first pull not through yet (busy database / slow line) */
await A.ev(() => location.reload());
await sleep(4000);
await ready(A);
ok(await admin(A), 'opened again: ⚙ Admin is open (its cards drawn), the first pull not in yet');
let seen = false, c1 = null;
for (let i = 0; i < 8; i++) { await sleep(1500); c1 = await cards(A); if (c1.pm) seen = true; }
ok(!seen, 'no "' + PM + ' (Project Manager) has no phone number" card while the cloud has the number (it was there until the pull came in)', c1);
ok(cloudPhone() === 10, '(the cloud has the number)', cloudPhone());
await A.ctx.unroute('**/rest/v1/gc_kv**', OFF);
let c2 = null, sp = 0;
for (let i = 0; i < 30; i++) {
  await sleep(2000);
  if (i % 5 === 4) { try { await A.ev(() => window._gcPullNow && window._gcPullNow()); } catch (e) {} }
  c2 = await cards(A); sp = await screenPhone(A);
  if (c2.none && sp === 10 && !c2.pm) break;
}
ok(sp === 10, 'the first pull is in: the PM\'s number is on the screen', sp);
ok(!c2.pm, '… and no card for the PM', c2);
ok(c2.none, 'a PM with no number anywhere still gets the card (after the first pull)', c2);
ok(!c2.cell, 'the PM whose number is in the cell field still gets no card', c2);
await sleep(3000);
ok(cloudPhone() === 10, 'the cloud still has the PM\'s number', cloudPhone());

console.log('C. no dialogs, no page errors');
const errs = A.errs.filter(e => !/favicon|ERR_|net::|Failed to load resource|Failed to fetch/i.test(String(e)));
ok(!A.dialogs.length, 'no dialogs (no alert / confirm / prompt)', A.dialogs);
ok(!errs.length, 'no page errors', errs.slice(0, 5));
await A.close();
console.log((fail ? 'FAILED' : 'ALL PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
