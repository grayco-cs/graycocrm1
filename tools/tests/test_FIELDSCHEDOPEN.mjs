// test_FIELDSCHEDOPEN.mjs <build-dir> [shot-dir] — patch FIELDSCHEDOPEN on a phone (390x844, touch; offline harness, made-up
// people / jobs / schedule only):
//   1. admin (by role): ONE schedule card (patch HOMEDUP v2, owner 12/11) that opens on 👤 My schedule (my own row), with 👤 Mine /
//      🏢 Company toggles; 🏢 Company = the jobs' work, today + tomorrow only (Today / Tomorrow headers; 2 days out not shown), no
//      duplicates, "Show all n" (6 drawn) expands in place
//   2. a card tap opens that entry's job page (the Jobs job page) — by its pid, or by job name when the row has no id;
//      ✏️ Edit schedule opens the schedule editor; a row with no job → the editor
//   3. the job page has 📅 Schedule & Inspections
//   4. admin with only company rows: My schedule says "Nothing on your schedule…", 🏢 Company shows them; admin with nothing: the
//      company view's empty line + its schedule link
//   5. a PM (not admin): his 📅 Today list as before (same title, same rows), with the new card behavior
//   6. no page errors, no dialogs, the card fits 390 px (no overlap, ✏️ ≥ 40 px tall, no sideways scroll)
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || '';
if (SHOTS) try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const sleep = H.sleep;
const acct = name => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === name);
const NICK = acct('Nick Gray'), PM = acct('Demo PM');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const ymd = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const row = (id, o) => Object.assign({ id, type: 'work', scope: 'company', updatedAt: ago(1) }, o);
function world(sched){
  H.resetCloud();
  H.cset('users', [
    { id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true },
    { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', payType: 'salary_commission', active: true }]);
  H.cset('projects', [
    { id: 'P1', name: 'Clara Roth', client: 'Sample Homeowner A', address: '101 Demo St', type: 'Residential Reno', pm: 'Demo PM', status: 'Active', contract: 30000, contractSigned: true, updatedAt: ago(1) },
    { id: 'P2', name: 'Roof - Oak', client: 'Sample Homeowner B', address: '202 Demo Ave', type: 'Roofing', pm: 'Demo PM', status: 'Active', contractSigned: true, updatedAt: ago(2) },
    { id: 'P3', name: 'Office TI - Elm', client: 'Sample Biz', address: '303 Demo Blvd', type: 'Commercial TI', pm: 'Other PM', status: 'Active', contractSigned: true, updatedAt: ago(3) }]);
  H.cset('schedule', sched);
  H.cset('leads', []); H.cset('invoices', []); H.cset('projectDocs', []); H.cset('punch', []); H.cset('timesheets', []);
}
const FULL = [
  row('SM1', { pid: 'P2', title: 'Owner walk', date: ymd(0), time: '7:00 AM', assignee: 'Nick Gray' }),
  row('SC1', { pid: 'P1', title: 'Install new patio cover', date: ymd(0), time: '8:30 AM', vendor: 'Faithful fixes' }),
  row('SCN', { title: 'Gutter check', date: ymd(0), time: '9:00 AM', jobName: 'Roof - Oak', vendor: 'Sample Electric' }),
  row('SCX', { title: 'Supplier pickup', date: ymd(0), time: '10:00 AM', customer: 'Nobody Known', vendor: 'Sample Electric' }),
  row('SC4', { pid: 'P3', title: 'Framing', date: ymd(0), time: '11:00 AM', vendor: 'Sample Electric' }),
  row('SC5', { pid: 'P3', title: 'Electrical rough', date: ymd(0), time: '1:00 PM', vendor: 'Sample Electric' }),
  row('SC6', { pid: 'P3', title: 'Plumbing rough', date: ymd(0), time: '2:00 PM', vendor: 'Sample Electric' }),
  row('ST1', { pid: 'P1', title: 'Paint touch-up', date: ymd(1), time: '8:00 AM', vendor: 'Faithful fixes' }),
  row('SD2', { pid: 'P1', title: 'Two days out', date: ymd(2), time: '8:00 AM', vendor: 'Faithful fixes' }),
  row('SD10', { pid: 'P3', title: 'Ten days out', date: ymd(10), time: '8:00 AM', vendor: 'Sample Electric' })];
const OPEN = [];
async function phone(email, who){
  const c = await H.computer(who, { build, mobile: true }); OPEN.push(c);
  await H.signIn(c, email, 9000);
  await H.waitFor(c, () => !!document.querySelector('#_gcJobPick.gc-fh .gc-pmf') && (window._crm && window._crm.projects || []).length >= 3, null, 60000);
  await sleep(2500);
  return c;
}
const home = async c => { await c.ev(() => { document.querySelectorAll('.gc-ra-sheet,._gcSheetOv,#_gcJobDash,.gcji-page').forEach(o => o.remove()); window._gcJobPicker(); }); await H.waitFor(c, () => !!document.querySelector('#_gcJobPick .gc-pmf'), null, 10000); await sleep(800); };
const read = c => c.ev(() => {
  const d = document.querySelector('#_gcJobPick .gc-pmf'); if (!d) return null;
  const b = d.querySelector('.gc-pmf-tw[data-tw="mine"]');
  const card = b ? { view: b.getAttribute('data-hd-view'), title: b.querySelector('.fh-sec > span').textContent, heads: [...b.querySelectorAll('.gc-pmf-dh')].map(x => x.textContent),
    ids: [...b.querySelectorAll('[data-pmf-a="itemjob"]')].map(x => x.getAttribute('data-id')), more: (b.querySelector('[data-pmf-a="twall"]') || {}).textContent || '',
    empty: (b.querySelector('.gc-pmf-none') || {}).textContent || '', link: !!b.querySelector('.gc-pmf-none [data-pmf-a="schedw"]'),
    toggles: [...b.querySelectorAll('[data-hd-v]')].map(x => x.getAttribute('data-hd-v') + (x.classList.contains('on') ? '*' : '')) } : null;
  return { card, co: !!d.querySelector('.gc-pmf-tw[data-tw="co"]'), secs: [...d.querySelectorAll('.fh-sec > span')].map(x => x.textContent), today: [...d.querySelectorAll('.gc-pmf-today [data-pmf-a="item"]')].map(b => b.getAttribute('data-id')) };
});
/* the card's 🏢 Company / 👤 Mine toggle */
const view = async (c, v) => { await c.ev(v => { const b = document.querySelector('#_gcJobPick [data-hd-v="' + v + '"]'); if (b) b.click(); }, v); await sleep(500); };
async function tapAt(c, sel, where){
  const L = c.page().locator(sel).first(); await L.evaluate(e => e.scrollIntoView({ block: 'center' })).catch(() => {}); await sleep(300);
  const bb = await L.boundingBox(); if (!bb) return false;
  /* a floating button (🎤 / 💎) over the spot: a person scrolls it clear — the test taps the element itself */
  const free = await L.evaluate((e, p) => { const h = document.elementFromPoint(p.x, p.y); return !!h && (h === e || e.contains(h)); }, { x: where === 'left' ? bb.x + 30 : bb.x + bb.width / 2, y: bb.y + bb.height / 2 }).catch(() => false);
  if (!free) { await L.evaluate(e => e.click()).catch(() => {}); await sleep(1500); return 'click'; }
  const x = where === 'left' ? bb.x + 30 : bb.x + bb.width / 2, y = bb.y + bb.height / 2;
  const hit = await c.ev(p => { const e = document.elementFromPoint(p.x, p.y); return e ? (e.closest('[data-pmf-a]') || {}).outerHTML || e.tagName : ''; }, { x, y });
  await c.page().touchscreen.tap(x, y); await sleep(1500); return hit;
}
const state = c => c.ev(() => ({ dash: !!document.getElementById('_gcJobDash'), job: window._gcCurrentJob ? window._gcCurrentJob.id : null, form: !!document.querySelector('.gc-pmf-sheet[data-pmf-sheet="form"]'), view: !!document.querySelector('.gc-pmf-sheet[data-pmf-sheet="view"]'), home: !!document.querySelector('#_gcJobPick.gc-fh'), schedTile: !!document.querySelector('#_gcJobDash [data-fp="sched"]') }));

try {
  /* ════ 1. admin: one card — 👤 My schedule first, 🏢 Company = the jobs' work ════ */
  console.log('1. admin: 👤 My schedule first, 🏢 Company toggle (today + tomorrow)');
  world(FULL);
  const nk = await phone(NICK, 'NICK');
  let r = await read(nk);
  ok(r && r.card && r.card.view === 'me' && /^👤 My schedule \(1\)$/.test(r.card.title) && r.card.ids.join() === 'SM1' && r.card.heads.join() === 'Today', '👤 My schedule first: my own row, under "Today"', r && r.card);
  ok(r.card.toggles.join() === 'mine*,co' && !r.co, 'one card with 👤 Mine / 🏢 Company (no separate company section)', r);
  if (SHOTS) { await nk.page().locator('.gc-pmf-tw[data-tw="mine"]').scrollIntoViewIfNeeded().catch(() => {}); await sleep(300); await nk.page().screenshot({ path: path.join(SHOTS, 'fieldschedopen_admin_mine_390.png') }); }
  await view(nk, 'co');
  r = await read(nk);
  ok(r.card.view === 'co' && /^🏢 Company schedule \(8\)$/.test(r.card.title) && r.card.toggles.join() === 'mine,co*', '🏢 Company: today + tomorrow on the jobs (8)', r.card);
  ok(r.card.ids.length === 6 && /Show all 8/.test(r.card.more) && new Set(r.card.ids).size === r.card.ids.length, 'company: 6 drawn + "Show all 8", no duplicates', r.card);
  ok(!JSON.stringify(r).includes('SD2') && !JSON.stringify(r).includes('SD10'), 'an entry 2 days out (and 10 days out) is not shown');
  ok(r.card.ids.includes('SC1') && r.card.heads.join() === 'Today', 'an entry for today shows, under "Today"', r.card);
  await tapAt(nk, '.gc-pmf-tw[data-tw="mine"] [data-pmf-a="twall"]');
  r = await read(nk);
  ok(r.card.ids.length === 8 && !r.card.more && r.card.ids.includes('ST1') && r.card.heads.join() === 'Today,Tomorrow', '"Show all" draws the rest in place: tomorrow\'s entry under "Tomorrow"', r.card);
  const tm = await nk.ev(() => { const t = [...document.querySelectorAll('.gc-pmf-tw[data-tw="mine"] .gc-pmf-today > *')].map(e => e.classList.contains('gc-pmf-dh') ? '#' + e.textContent : e.getAttribute('data-id')); return t.join(); });
  ok(/^#Today,(SM1|SC1|SCN|SCX|SC4|SC5|SC6)(,(SM1|SC1|SCN|SCX|SC4|SC5|SC6)){6},#Tomorrow,ST1$/.test(tm), 'the day headers sit above their own rows', tm);
  // layout at 390 px
  const lay = await nk.ev(() => { const c = document.querySelector('.gc-pmf-itj[data-id="SC1"]'), e = c.querySelector('.gc-pmf-ied'), tx = c.querySelector('.tx'), cr = c.getBoundingClientRect(), er = e.getBoundingClientRect(), tr = tx.getBoundingClientRect();
    return { cl: cr.left, cr: cr.right, el: er.left, er: er.right, eh: er.height, txr: tr.right, sw: document.documentElement.scrollWidth, pw: document.querySelector('#_gcJobPick').scrollWidth, pcw: document.querySelector('#_gcJobPick').clientWidth, label: e.textContent.trim(), small: (c.querySelector('.tx small') || {}).textContent }; });
  ok(lay.cl >= 0 && lay.cr <= 390 && lay.el >= lay.cl && lay.er <= lay.cr && lay.txr <= lay.el && lay.eh >= 40 && lay.sw <= 390 && lay.pw <= lay.pcw, 'the card fits 390 px: ✏️ inside the card, beside the text (no overlap), ≥ 40 px tall, no sideways scroll', lay);
  ok(lay.label === '✏️ Edit schedule' && lay.small === 'Clara Roth · Faithful fixes · PM Demo PM', 'the card: "✏️ Edit schedule" · "Clara Roth · Faithful fixes · PM Demo PM" (patch HOMESCHED: + the job\'s PM on 🏢 Company)', lay);
  if (SHOTS) { await nk.page().locator('.gc-pmf-tw[data-tw="mine"]').scrollIntoViewIfNeeded().catch(() => {}); await sleep(300); await nk.page().screenshot({ path: path.join(SHOTS, 'fieldschedopen_admin_390.png') }); }
  // a card tap → the job
  await tapAt(nk, '.gc-pmf-itj[data-id="SC1"]', 'left');
  let st = await state(nk);
  ok(st.dash && st.job === 'P1' && !st.form && !st.home, 'tapping the card opens its job (Clara Roth), not the schedule editor', st);
  ok(st.schedTile, 'the job page has 📅 Schedule & Inspections');
  // ✏️ Edit schedule → the editor
  await home(nk); await view(nk, 'co');
  await tapAt(nk, '.gc-pmf-itj[data-id="SC1"] .gc-pmf-ied');
  st = await state(nk);
  ok(st.form && !st.dash && st.home, '✏️ Edit schedule opens the schedule editor (the job page does not open)', st);
  // by job name (no id on the row)
  await home(nk); await view(nk, 'co'); await tapAt(nk, '.gc-pmf-tw[data-tw="mine"] [data-pmf-a="twall"]').catch(() => {});
  await tapAt(nk, '.gc-pmf-itj[data-id="SCN"]', 'left');
  st = await state(nk);
  ok(st.dash && st.job === 'P2', 'a row with no job id but a job name opens that job', st);
  // no job → the editor
  await home(nk); await view(nk, 'co'); await tapAt(nk, '.gc-pmf-tw[data-tw="mine"] [data-pmf-a="twall"]').catch(() => {});
  ok(await nk.ev(() => { const c = document.querySelector('.gc-pmf-itj[data-id="SCX"]'); return !!c && c.getAttribute('data-pid') === '' && getComputedStyle(c.querySelector('.go')).visibility === 'hidden'; }), 'a row with no job: no › on it (a blank of its width keeps the ✏️ lined up)');
  await tapAt(nk, '.gc-pmf-itj[data-id="SCX"]', 'left');
  st = await state(nk);
  ok(st.form && !st.dash, 'a row whose job cannot be found: the tap opens the schedule editor (as before)', st);
  // my own row → its job
  await home(nk); await view(nk, 'me'); await tapAt(nk, '.gc-pmf-itj[data-id="SM1"]', 'left');
  st = await state(nk);
  ok(st.dash && st.job === 'P2', 'my schedule card opens its job too', st);
  ok(!nk.errs.length, 'admin: no page errors', nk.errs.slice(0, 4));
  ok(!nk.dialogs.length, 'admin: no dialogs', nk.dialogs);
  await nk.close();

  /* ════ 2. admin: only company rows ════ */
  console.log('2. admin: only company rows');
  world(FULL.filter(x => x.id !== 'SM1'));
  const n2 = await phone(NICK, 'NICK2');
  r = await read(n2);
  ok(r && r.card && r.card.view === 'me' && /^👤 My schedule \(0\)$/.test(r.card.title) && /Nothing on your schedule today or tomorrow/.test(r.card.empty) && r.card.link, 'My schedule: "Nothing on your schedule today or tomorrow" + the schedule link', r && r.card);
  await view(n2, 'co');
  r = await read(n2);
  ok(r.card.view === 'co' && r.card.ids.length === 6 && /Show all 7/.test(r.card.more), '🏢 Company shows the jobs\' work (6 drawn + "Show all 7")', r.card);
  ok(!n2.errs.length, 'no page errors', n2.errs.slice(0, 4));
  await n2.close();

  /* ════ 3. admin: nothing today or tomorrow ════ */
  console.log('3. admin: nothing today or tomorrow');
  world(FULL.filter(x => /^SD/.test(x.id)));
  const n3 = await phone(NICK, 'NICK3');
  await view(n3, 'co');
  r = await read(n3);
  ok(r && r.card && /^🏢 Company schedule \(0\)$/.test(r.card.title) && /Nothing on the company schedule today or tomorrow/.test(r.card.empty) && r.card.link, 'the company view (patch HOMESCHED: everyone\'s day): "Nothing on the company schedule today or tomorrow" + the schedule link', r && r.card);
  await tapAt(n3, '.gc-pmf-none [data-pmf-a="schedw"]');
  ok(await n3.ev(() => !!document.querySelector('.gc-pmf-sheet[data-pmf-sheet="sched"]')), 'the link opens the schedule');
  ok(!n3.errs.length, 'no page errors', n3.errs.slice(0, 4));
  await n3.close();

  /* ════ 4. a PM: his list as before ════ */
  console.log('4. PM (not admin): his Today list as before');
  world(FULL);
  const pm = await phone(PM, 'PM');
  r = await read(pm);
  ok(r && !r.card && !r.co && /^📅 Today \(\d+\)$/.test(r.secs[0]), 'PM: the single "📅 Today (n)" list, no admin sections', r);
  ok(r.today.includes('SC1') && !r.today.includes('ST1') && !r.today.includes('SD2'), 'PM: today\'s rows on his jobs (today only, as before)', r.today);
  await tapAt(pm, '.gc-pmf-itj[data-id="SC1"]', 'left');
  st = await state(pm);
  ok(st.dash && st.job === 'P1', 'PM: the card opens the job', st);
  await home(pm); await tapAt(pm, '.gc-pmf-itj[data-id="SC1"] .gc-pmf-ied');
  st = await state(pm);
  ok(st.form && !st.dash, 'PM: ✏️ Edit schedule opens the editor', st);
  ok(!pm.errs.length, 'PM: no page errors', pm.errs.slice(0, 4));
  await pm.close();
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
for (const c of OPEN) await c.close().catch(() => {});
try { const b = OPEN[0] && OPEN[0].b; if (b) await b.close(); } catch (e) {}
console.log(`FIELDSCHEDOPEN ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
