// test_BIDCOI.mjs <build-dir> — patch BIDCOI (owner 12/9): "When we get a bid from a GC we work with AND a direct prime invite (same project),
// have a conflict-of-interest little warning and show who we bid to, and the GC as the second bidder, so we can choose … who, when, why, and
// if it was smart or not."
//   A  detection: a PRIME bid + a GC we work with (past jobs / bids) for the same project → ⚠ chip on the row (and on the GC's lead for that
//      project); a prime bid with no GC, or only a GC new to us → no chip
//   B  the panel: "invited as PRIME by <owner> and as a sub by <GC> (we've done N jobs / $X with them)"; Prime (direct) + the GC as another
//      bidder, Bid / Don't bid / Bid to both, nothing chosen; saving needs every row + a note; the panel stays until then
//   C  roles: a PM sees nothing (no chip, no panel, no Conflicts menu); the estimator chooses; Owners get an in-CRM To-Do (no text / e-mail)
//      when an estimator bids PRIME against our GC, until an Owner marks it ✓ Seen
//   D  the log: who (title), when, why; a changed decision is added (the first kept); after Won: "Was it smart?" 👍/👎 + note + relationship
//   E  Owner-only ⚠ Conflicts list; nothing about it leaves the CRM (no server / bid-site code reads it)
// Made-up data only; offline harness; nobody is contacted.
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const { computer, signIn, sleep, cset, cget, resetCloud, waitFor, ACCOUNTS } = H;
const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const acct = role => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].role === role && !/office/.test(e));
const OWNER = acct('admin'), EST = Object.keys(ACCOUNTS).find(e => /estimator/i.test(ACCOUNTS[e].name)), PM = Object.keys(ACCOUNTS).find(e => /^pm@/.test(e));
const nm = e => ACCOUNTS[e].name;
resetCloud();
const at = new Date(Date.now() - 864e5).toISOString(), due = new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10);
cset('users', [
  { id: 'u1', name: nm(OWNER), email: OWNER, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: nm(EST), email: EST, role: 'Estimator', active: true },
  { id: 'u3', name: nm(PM), email: PM, role: 'Project Manager', active: true }]);
cset('projects', [
  { id: 'P1', name: 'Zedd Clinic Reroof', client: 'Demo Builders LLC', contract: 120000, status: 'Complete', updatedAt: at },
  { id: 'P2', name: 'Zedd Office Repairs', client: 'Demo Builders', contract: 30000, status: 'Active', updatedAt: at },
  { id: 'P3', name: 'Zedd House', client: 'Sample Homeowner', contract: 9000, status: 'Active', updatedAt: at }]);
cset('schedule', []);
const L = (id, o) => Object.assign({ id, stage: 'New Lead', createdAt: at, updatedAt: at, bidDue: due, leadKind: 'Commercial' }, o);
const TITLE = 'SBC No. 900/011-01-2026 - Zedd Theatre Renovation';
cset('leads', [
  L('LEADIN-p1', { name: TITLE, source: 'Government', origin: 'watch', inboxId: 'LI-p1', bidRole: 'prime', owner: 'Demo State Building Commission', leadKind: 'Government', city: 'Demo City', estimator: nm(EST) }),
  L('LEADIN-s1', { name: TITLE, source: 'BuildingConnected', origin: 'email', inboxId: 'LI-s1', bidRole: 'sub', gc: 'Demo Builders', dueToCompany: 'Demo Builders', dueToEmail: 'est@demobuilders.test', city: 'Demo City', estimator: nm(EST) }),
  L('LEADIN-p2', { name: 'Zedd County Garage Roof', source: 'Government', origin: 'watch', inboxId: 'LI-p2', bidRole: 'prime', owner: 'Demo County', leadKind: 'Government' }),
  L('LEADIN-p3', { name: 'Zedd Library Addition', source: 'Government', origin: 'watch', inboxId: 'LI-p3', bidRole: 'prime', owner: 'Demo City Schools', leadKind: 'Government' }),
  L('LEADIN-s3', { name: 'Zedd Library Addition', source: 'PlanHub', origin: 'email', inboxId: 'LI-s3', bidRole: 'sub', gc: 'Brand New Builders', dueToCompany: 'Brand New Builders', dueToEmail: 'bids@brandnew.test' }),
  L('LOLD1', { name: 'Zedd Old Warehouse', source: 'BuildingConnected', bidRole: 'sub', gc: 'Demo Builders', dueToCompany: 'Demo Builders', bidStatus: 'Won', stage: 'Won', bidDue: '2026-03-01' })]);

const OPEN = [], errs = [];
async function login(email, who){
  const c = await computer(who, { build: BUILD }); OPEN.push(c);
  c.page().on('pageerror', e => errs.push(who + ': ' + String(e.message).slice(0, 200)));
  await signIn(c, email, 15000); await sleep(6000);
  const ready = () => waitFor(c, () => document.readyState === 'complete' && typeof window._setView === 'function' && !!window._gcBidCoi && !!window._gcLeadsHub, null, 120000);
  await ready(); await sleep(5000); await ready();   /* the page reloads once after sign-in; a busy machine takes a while */
  await c.ev(() => window._setView('leads')); await sleep(3500);
  await waitFor(c, () => !!document.querySelector('#gc-leads-hub tr.gcl-lr'), null, 20000);
  return c;
}
const chips = c => c.ev(() => Object.fromEntries([...document.querySelectorAll('#gc-leads-hub tr.gcl-lr')].map(r => [r.getAttribute('data-gcl-id'), (r.querySelector('.coi-chip') || {}).textContent || ''])));
const openLead = async (c, id) => { await c.ev(id => window._gcLeadsHub.open(id), id); await sleep(1500); };
const box = c => c.ev(() => { const b = document.querySelector('#gcl-drawer [data-coi-box]'); return b ? { t: b.innerText, rows: [...b.querySelectorAll('[data-coi-row]')].map(r => r.getAttribute('data-coi-row')), on: b.querySelectorAll('.coi-b.on').length, btn: [...b.querySelectorAll('[data-coi]')].map(x => x.getAttribute('data-coi') + ':' + (x.getAttribute('data-coi-v') || '')) } : null; });
const click = (c, sel) => c.ev(sel => { const b = document.querySelector(sel); if (b) b.click(); return !!b; }, sel);
const typeIn = (c, sel, v) => c.ev(([sel, v]) => { const t = document.querySelector(sel); if (!t) return false; t.value = v; t.dispatchEvent(new Event('input', { bubbles: true })); return true; }, [sel, v]);
const lead = (c, id) => c.ev(id => JSON.parse(JSON.stringify((window._gcLeadsHubKit.all().find(l => l.id === id) || {}).bidCoi || null)), id);
const todo = c => c.ev(() => [].concat(...(window._gcTodoExt || []).map(f => { try { return f() || []; } catch (e) { return []; } })).filter(x => /^bidcoi:/.test(x.key)).map(x => x.title));

try {
  /* A + B: the Owner */
  let O = await login(OWNER, 'owner');
  const dbg = await O.ev(() => { const l = window._gcLeadsHubKit.all().find(x => x.id === 'LEADIN-p1'); const r = window._gcLeadsHubKit.coiRow(l); return { role: r.role, pk: r.pk, bc: r.bc, rel: window._gcBidCoi.rel('Demo Builders') }; });
  console.log('    p1 row: ' + JSON.stringify(dbg).slice(0, 400));
  let ch = await chips(O);
  ok('A: the PRIME bid shows "⚠ Conflict of interest" (Demo Builders invited us too; 2 jobs with them)', ch['LEADIN-p1'] === '⚠ Conflict of interest', ch);
  ok('A: the GC\'s own lead for the same project shows it too', ch['LEADIN-s1'] === '⚠ Conflict of interest', ch);
  ok('A: a prime bid with no GC, and one whose GC is new to us → no chip', ch['LEADIN-p2'] === '' && ch['LEADIN-p3'] === '' && ch['LEADIN-s3'] === '', ch);
  await openLead(O, 'LEADIN-p1');
  let b = await box(O);
  ok('B: the panel: invited as PRIME by the owner and as a sub by the GC (2 jobs / $150,000; 1 past bid)', b && /invited as PRIME by Demo State Building Commission and as a sub by Demo Builders \(we've done 2 jobs \/ \$150,000 with them\)/.test(b.t), b);
  ok('B: who we bid to: Prime (direct) + the GC as another bidder, each Bid / Don\'t bid / Bid to both — nothing chosen', b && b.rows.length === 2 && b.rows[0] === 'prime' && /^gc:/.test(b.rows[1]) && b.on === 0 && b.btn.filter(x => /^pick:/.test(x)).length === 6, b);
  await click(O, '#gcl-drawer [data-coi="save"]'); await sleep(600); b = await box(O);
  ok('B: Save with nothing chosen → "choose on every row", nothing saved, the panel stays', b && /every row/.test(b.t) && !(await lead(O, 'LEADIN-p1')), b && b.t.slice(0, 300));
  await openLead(O, 'LEADIN-s1'); b = await box(O);
  ok('B: the GC\'s lead points to the prime bid (the decision is kept there)', b && /also a 🏛 PRIME invitation/.test(b.t) && b.btn.includes('go:'), b);
  const menu = await O.ev(() => { document.querySelector('#gcl-drawer') && window._gcLeadsHub.close && window._gcLeadsHub.close(); const m = [...document.querySelectorAll('button')].find(x => /^⋯|More/.test(x.textContent.trim()) && x.closest('#gc-leads-hub')); if (m) m.click(); return !!document.querySelector('[data-gcl-bidcoi]') ? document.querySelector('[data-gcl-bidcoi]').textContent : (typeof window._gcBidCoi.count === 'function' ? 'count:' + window._gcBidCoi.count() : ''); });
  ok('E: Owners: "⚠ Conflicts (1)" in the Leads ⋯ menu (or its count)', /Conflicts \(1\)|count:1/.test(menu), menu);

  /* C: a PM sees nothing */
  const P = await login(PM, 'pm');
  ch = await chips(P);
  const pmv = await P.ev(() => ({ tier: window._gcBidCoi.tier(), panel: window._gcBidCoi.panel(window._gcLeadsHubKit.all().find(x => x.id === 'LEADIN-p1')), open: !!window._gcBidCoi.open(), menu: window._gcBidCoi.isOwner() }));
  ok('C: a PM: no chip, no panel, no Conflicts list', Object.values(ch).every(v => v === '') && pmv.tier === '' && pmv.panel === '' && !pmv.open && !pmv.menu, { ch, pmv });

  /* C + D: the estimator chooses PRIME against our GC */
  const E = await login(EST, 'est');
  ch = await chips(E);
  ok('C: the estimator sees the chip', ch['LEADIN-p1'] === '⚠ Conflict of interest', ch);
  await openLead(E, 'LEADIN-p1');
  await click(E, '#gcl-drawer [data-coi-row="prime"] [data-coi-v="bid"]'); await sleep(300);
  await click(E, '#gcl-drawer [data-coi-row^="gc:"] [data-coi-v="no"]'); await sleep(300);
  await click(E, '#gcl-drawer [data-coi="save"]'); await sleep(600); b = await box(E);
  ok('D: no note → "the note is required", nothing saved', b && /note is required/.test(b.t) && b.on === 2 && !(await lead(E, 'LEADIN-p1')), b && b.t.slice(0, 400));
  await typeIn(E, '#gcl-drawer [data-coi-why]', 'Owner asked us directly; the GC is only bidding the roof');
  await click(E, '#gcl-drawer [data-coi="save"]'); await sleep(2500);
  let rec = await lead(E, 'LEADIN-p1');
  const d0 = rec && rec.decisions && rec.decisions[0];
  ok('D: saved on the bid: who (Estimator + name), when, why, Prime bid / GC not, PRIME against our GC', d0 && d0.byTier === 'est' && d0.byTitle === 'Estimator' && d0.by && d0.at && /asked us directly/.test(d0.why) && d0.choices.prime === 'bid' && d0.choices.gcs[0].choice === 'no' && d0.primeVsGc === true, rec);
  b = await box(E); ch = await chips(E);
  ok('D: the panel folds to the decision + the log; the chip says decided', b && /decided/.test(b.t) && /Bid to PRIME · not to Demo Builders/.test(b.t) && ch['LEADIN-p1'] === '⚠ COI · decided', { t: b && b.t.slice(0, 300), ch: ch['LEADIN-p1'] });
  ok('C: the estimator gets no Owner To-Do', (await todo(E)).length === 0, await todo(E));
  await sleep(3000);

  /* C: the Owner is told in the CRM; ✓ Seen clears it */
  await O.page().reload({ timeout: 240000 }); await sleep(9000); await waitFor(O, () => typeof window._setView === 'function' && !!window._gcBidCoi, null, 90000); await O.ev(() => window._setView('leads')); await sleep(3500);
  let td = await todo(O);
  ok('C: the Owner has an in-CRM To-Do: the estimator chose to bid PRIME against Demo Builders', td.length === 1 && /Estimator .* chose to bid PRIME against Demo Builders/.test(td[0]), td);
  await openLead(O, 'LEADIN-p1');
  ok('C: …with "✓ Seen (Owner)" on the bid', await click(O, '#gcl-drawer [data-coi="seen"]'));
  await sleep(2000);
  rec = await lead(O, 'LEADIN-p1'); td = await todo(O);
  ok('C: Seen is logged (Owner, when) and the To-Do is gone', rec.decisions[0].seen.length === 1 && rec.decisions[0].seen[0].byTitle === 'Owner' && td.length === 0, { seen: rec.decisions[0].seen, td });

  /* D: a changed decision is added; the first one kept */
  await click(O, '#gcl-drawer [data-coi="edit"]'); await sleep(400);
  b = await box(O);
  ok('D: Change decision opens the choices with the last one picked', b && b.on === 2, b);
  await click(O, '#gcl-drawer [data-coi-row="prime"] [data-coi-v="both"]'); await sleep(300);
  await typeIn(O, '#gcl-drawer [data-coi-why]', 'Talked with the GC — we give them a number too');
  await click(O, '#gcl-drawer [data-coi="save"]'); await sleep(2500);
  rec = await lead(O, 'LEADIN-p1');
  ok('D: the new decision (Bid to both, Owner) is added; the estimator\'s first one is kept', rec.decisions.length === 2 && rec.decisions[0].byTier === 'est' && rec.decisions[1].both === true && rec.decisions[1].byTitle === 'Owner' && rec.decisions[1].choices.gcs[0].choice === 'bid', rec.decisions.map(d => [d.byTitle, d.both]));

  /* D: after Won — was it smart? */
  await O.ev(() => window._gcLeadsHub.patchLead('LEADIN-p1', x => { x.stage = 'Won'; x.bidStatus = 'Won'; })); await sleep(1500);
  await openLead(O, 'LEADIN-p1'); b = await box(O);
  ok('D: after the bid is Won: "Was it smart?" 👍 / 👎 inline', b && /Won — was it smart\?/.test(b.t) && b.btn.includes('smart:up') && b.btn.includes('smart:down'), b && b.t.slice(0, 500));
  await click(O, '#gcl-drawer [data-coi="review"]'); await sleep(500); b = await box(O);
  ok('D: the review needs 👍/👎', b && /Tap 👍 or 👎/.test(b.t));
  await click(O, '#gcl-drawer [data-coi="smart"][data-coi-v="down"]'); await sleep(300);
  await typeIn(O, '#gcl-drawer [data-coi-onote]', 'Won prime but the GC stopped sending us invites');
  await O.ev(() => { const s = document.querySelector('#gcl-drawer [data-coi-rel]'); s.value = 'worse'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await click(O, '#gcl-drawer [data-coi="review"]'); await sleep(2500);
  rec = await lead(O, 'LEADIN-p1');
  const o0 = rec.outcomes && rec.outcomes[0];
  ok('D: the review is kept: Won, 👎, the note, Demo Builders — hurt, who / when', o0 && o0.result === 'Won' && o0.smart === 'down' && /stopped sending/.test(o0.note) && o0.rel[0].name === 'Demo Builders' && o0.rel[0].effect === 'worse' && o0.byTitle === 'Owner' && o0.at, rec.outcomes);
  b = await box(O);
  ok('D: the log on the bid shows both decisions and the review', b && /Decision log \(3\)/.test(b.t), b && b.t.slice(-400));

  /* E: the Owner-only Conflicts list */
  const lst = await O.ev(() => { const o = window._gcBidCoi.open(); return o ? o.innerText : ''; });
  ok('E: ⚠ Conflicts: the decision (Owner, why), the result, 👎 + note, the relationship over time', /Zedd Theatre Renovation/.test(lst) && /Bid to PRIME \+ Demo Builders/.test(lst) && /Won/.test(lst) && /stopped sending/.test(lst) && /Demo Builders: hurt/.test(lst) && /2 decisions in the log/.test(lst), lst.slice(0, 900));
  await O.ev(() => window._gcBidCoi.close());

  /* E: private — the record is not read by the server / bid site code */
  const server = [];
  const walk = d => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) { if (!/node_modules/.test(p)) walk(p); } else if (/\.(js|mjs|html)$/.test(f.name) && fs.readFileSync(p, 'utf8').includes('bidCoi')) server.push(path.relative(BUILD, p)); } };
  for (const d of ['netlify', 'subportal']) if (fs.existsSync(path.join(BUILD, d))) walk(path.join(BUILD, d));
  ok('E: no server function and nothing on the bid site reads the conflict record', server.length === 0, server);
  let cloud = null; for (let i = 0; i < 60; i++) { cloud = cget('leads').find(l => l.id === 'LEADIN-p1'); if (cloud && cloud.bidCoi && (cloud.bidCoi.outcomes || []).length) break; await sleep(500); }   /* the save goes up a few seconds later on a busy computer */
  ok('E: the record is on the CRM lead (synced like any lead field)', cloud && cloud.bidCoi && cloud.bidCoi.decisions.length === 2 && cloud.bidCoi.outcomes.length === 1, cloud && cloud.bidCoi);
  ok('no page errors', !errs.length, errs);
} catch (e) { ok('ran without throwing: ' + String(e && e.stack || e).slice(0, 400), false); }
for (const c of OPEN) { try { await c.close(); } catch (e) {} }
const n = R.filter(Boolean).length; console.log('BIDCOI ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
