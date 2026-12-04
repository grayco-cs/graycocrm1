// test_FOLLOWFIX.mjs <build-dir> — patch FOLLOWFIX in the real page (offline harness, made-up data only):
//  1. GrayCo Field, the 📣 Post sheet: while it is open on the owner's phone another phone saves the job (progress 40 → 60 %, a site
//     note). Before: tapping Post put the phone's older copy back over it (the cloud went back to 40 %). Now the post is added to
//     the newest copy: the cloud and the screen keep 60 % and the note, and have the post.
//  2. The schedule change history: the page no longer drops the oldest entries of gc_sched_history (it kept the newest 4 000);
//     an old entry this computer still has but the cloud's live list no longer has (archived by the server) goes up once and
//     is then not kept on this computer.
// Usage: node tools/tests/test_FOLLOWFIX.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs)
import { pathToFileURL } from 'url';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = process.argv[2];
if (!build) { console.error('usage: node test_FOLLOWFIX.mjs <dir with index.html>'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 500) : '')); } };
const sleep = H.sleep;
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const today = new Date().toISOString().slice(0, 10);
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: 'Sample PM', email: 'sbiffle@grayco-cs.com', role: 'Project Manager', active: true }]);
H.cset('projects', [{ id: 'P1', po: 'PO-1001', name: 'Demo Kitchen Remodel', client: 'Sample Homeowner', address: '100 Demo St, Bartlett TN', pm: 'Sample PM', status: 'Active',
  contract: 25000, contractSigned: true, pct: 40, portalUrl: 'https://app.local/portal.html#t=' + 'A'.repeat(43), updatedAt: ago(1) }]);
H.cset('schedule', [{ id: 'SC1', pid: 'P1', projectId: 'P1', date: today, title: 'Demo drywall hang', scope: 'company', updatedAt: ago(1) }]);
H.cset('invs', []); H.cset('cos', []);
/* 4 100 history entries in the cloud's live list (more than the page's old 4 000 cut) */
const HIST = []; for (let i = 0; i < 4100; i++) HIST.push({ id: 'SHseed' + i, pid: 'P1', at: ago(300 - i * 0.05), kind: 'changed', how: 'manual', by: 'Demo PM', title: 'Demo task', text: 'seed ' + i });
H.cset('gc_sched_history', HIST);
const L = k => { let v = H.cget(k); if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } } return Array.isArray(v) ? v : []; };
const P = () => L('projects').find(p => p.id === 'P1') || {};
const W = [];
try {
  const O = await H.computer('OWN', { build, mobile: true }); W.push(O);
  ok(await H.signIn(O, 'wjohnson@grayco-cs.com', 9000), 'owner signed in on a phone');
  await H.waitFor(O, () => !!(window._gcPortal && window._gcPortal.post && window._setProjects), null, 40000);
  await sleep(4000);
  // ── 1. 📣 Post while another phone saves the job ──
  await O.ev(() => window._gcPortal.post('P1')); await sleep(600);
  ok(await O.ev(() => !!document.getElementById('gcq-post-text')), 'the 📣 Post sheet is open');
  await O.page().locator('#gcq-post-text').tap(); await O.page().keyboard.type('FF test: cabinets are in', { delay: 20 });
  { const l = L('projects'); l[0] = Object.assign({}, l[0], { pct: 60, siteNote: 'FF test: gate code 1234', updatedAt: new Date().toISOString() }); H.cset('projects', l); }   /* the other phone's save */
  await sleep(9000);   /* the sheet stays open a while (typing, photos) */
  await O.page().keyboard.type('. Countertops Thursday.', { delay: 20 });
  await O.page().locator('#gcq-post-go').tap();
  let done = false; for (let i = 0; i < 60 && !done; i++) { await sleep(500); done = (P().portalPosts || []).some(x => /FF test: cabinets are in/.test(x.text)); }
  await sleep(4000);
  const c = P();
  ok(done, 'the post reached the job in the cloud', (c.portalPosts || []).map(x => x.text));
  ok(c.pct === 60 && c.siteNote === 'FF test: gate code 1234', 'the other phone\'s save made while the sheet was open is kept in the cloud (60 %, the note)', { pct: c.pct, note: c.siteNote });
  const scr = await O.ev(() => { const p = (window._crm.projects || []).find(x => x.id === 'P1') || {}; return { pct: p.pct, note: p.siteNote, posts: (p.portalPosts || []).length }; });
  ok(scr.pct === 60 && scr.note === 'FF test: gate code 1234' && scr.posts === 1, 'this phone\'s screen has the newest job + the post', scr);
  ok(!O.dialogs.length, 'no pop-ups', O.dialogs);

  // ── 2. schedule history: nothing dropped by the page ──
  await H.waitFor(O, () => window._gcSchedHist && window._gcSchedHist.state().armed, null, 40000);
  /* an old entry still on this computer that the server already archived (not in the cloud's live list) */
  await O.ev(() => { const l = JSON.parse(Storage.prototype.getItem.call(localStorage, 'gc_sched_history') || '[]'); l.unshift({ id: 'SHarchived', pid: 'P1', at: new Date(Date.now() - 700 * 864e5).toISOString(), kind: 'changed', how: 'manual', by: 'Demo PM', title: 'Old', text: 'old one' }); Storage.prototype.setItem.call(localStorage, 'gc_sched_history', JSON.stringify(l)); });
  await O.page().locator('body').tap({ position: { x: 5, y: 5 } }).catch(() => {});   /* a person is using this computer */
  await O.ev(() => window._setSchedule(l => l.map(r => r.id === 'SC1' ? Object.assign({}, r, { title: 'Demo drywall hang + tape', updatedAt: new Date().toISOString() }) : r)));
  let n = 0; for (let i = 0; i < 40; i++) { await sleep(500); n = L('gc_sched_history').length; if (n > 4100) break; }
  const hl = L('gc_sched_history');
  ok(hl.length >= 4101 && hl.some(x => x.id === 'SHseed0') && hl.some(x => /Demo drywall hang \+ tape/.test(x.text)), 'the new change is recorded and the oldest live entries are still there (no 4 000 cut)', { n: hl.length, first: hl[0] && hl[0].id });
  ok(hl.some(x => x.id === 'SHarchived'), 'an old entry only this computer had goes up once (the server archives it — nothing lost)');
  const local = await O.ev(() => JSON.parse(Storage.prototype.getItem.call(localStorage, 'gc_sched_history') || '[]').map(x => x.id));
  ok(!local.includes('SHarchived') && local.includes('SHseed0'), 'and is then not kept on this computer (the live list stays small)', { n: local.length, has: local.includes('SHarchived') });
  ok(!O.errs.length, 'no page errors', O.errs);
} catch (e) { fail++; console.log('  ✗ FAIL threw ' + (e && e.stack || e)); }
for (const c of W) await c.b.close().catch(() => {});
console.log(fail ? 'FAILED ' + pass + '/' + (pass + fail) : 'ALL ' + pass + ' PASSED');
process.exit(fail ? 1 : 0);
