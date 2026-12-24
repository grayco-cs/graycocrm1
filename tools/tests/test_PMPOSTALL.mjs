// test_PMPOSTALL.mjs <build-dir> [shots-dir] — patch PMPOSTALL (owner 12/21): "I want PMs to be able to post on every job; APMs and supers
// don't see any money things with these jobs." + "they can see sub bids and sub signed contracts but not final bids numbers" + "APMs don't
// have to be assigned to a job officially to add info or help run the project" + "APMs and supers don't see or edit any customer portal info
// and they only have access to the documents without pricing" + "they can see questions, comments etc from the portal in their messages
// and reply from messages, but they can't click the portal".
// Made-up people (example.com), made-up job; the offline harness; nothing is sent. Roles, never names.
//   U. server: _lib/nomoney.js (APM / super = no customer money, admin / office / PM never); the customer-portal staff calls refuse an
//      APM / super (gc-portal gcp-state, portal-cfg get, gc-docs state) and still answer a PM; the customer thread for an APM / super
//      comes back without amounts or priced papers; portal.js / portal-access.js carry the rule; the patch re-run is a no-op.
//   A. a PM NOT on the job (desktop): the job is in his Projects list and opens; the phone job screen gives him photos + messages;
//      he posts a note, a photo / file and an expense on it → in the store.
//   B. an APM NOT on the job: the same (posts land) — and no customer money anywhere, no customer portal.
//   C. a Superintendent on the job (desktop + phone 390 px): no contract / invoice / payment / CO / estimate amounts on the job page,
//      the Projects list or the phone job screen; no 💰 / customer portal; priced papers hidden, the plan shown; posts a note.
//   D. 💬 Messages as the APM: a portal link in a message row is removed; the money in the text is not shown.
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_PMPOSTALL.mjs <repo> [shots]
import path from 'path'; import fs from 'fs'; import os from 'os'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
import { execFileSync } from 'child_process';
const BUILD = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || path.join(os.tmpdir(), 'pmpostall-shots');
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
const require = createRequire(import.meta.url);
const FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 500) : '')); };
const D = '@example.com';
const P = { admin: 'oowner', pm: 'ppm', pm2: 'qpm', apm: 'aapm', super: 'ssuper' };
const USERS = [
  { id: 'u1', name: 'Olive Owner', email: P.admin + D, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Pat Pm', email: P.pm + D, role: 'Project Manager', active: true },
  { id: 'u3', name: 'Quinn Pm', email: P.pm2 + D, role: 'Project Manager', active: true },
  { id: 'u4', name: 'Amy Apm', email: P.apm + D, role: 'Assistant Project Manager', active: true },
  { id: 'u5', name: 'Sam Super', email: P.super + D, role: 'Superintendent', active: true }];
const MONEY = ['48,765', '12,345', '2,222', '33,333', '4,321', '43,210', '50,987'];

/* ═════════════ U. server ═════════════ */
{
  let NM = null; try { NM = require(path.join(FN, '_lib/nomoney.js')); } catch (e) {}
  ok('U1 _lib/nomoney.js: APM and Superintendent are "no customer money"; PM, admin, office, owner are not', !!NM
    && NM.isNoMoneyRole('Assistant Project Manager') && NM.isNoMoneyRole('APM') && NM.isNoMoneyRole('Superintendent') && NM.isNoMoneyRole('Field Supervisor')
    && !NM.isNoMoneyRole('Project Manager') && !NM.isNoMoneyRole('Admin') && !NM.isNoMoneyRole('Office Manager') && !NM.isNoMoneyRole(''));
  ok('U1 PMs and APMs post on every job (postAll); a super / estimator by that rule does not', !!NM && NM.postAll('Project Manager') && NM.postAll('Assistant PM') && !NM.postAll('Superintendent') && !NM.postAll('Estimator') && !NM.postAll('Admin'));
  ok('U1 priced papers: proposal / invoice / customer contract / CO hidden; plans, sub contract, sub bid, permit shown', !!NM
    && ['Proposal - Demo Clinic.pdf', 'Invoice INV-1', 'Signed contract.pdf', 'Change Order CO-1'].every(t => NM.docPriced({ name: t }))
    && ['Floor plan A1.pdf', 'Sub contract - Ace Drywall.pdf', 'Sub bid Ace Drywall', 'Building permit.pdf'].every(t => !NM.docPriced({ name: t })));
  const th = NM ? NM.thread({ ok: true, messages: [{ text: 'Can we add a closet? Is it still $4,500?', files: [{ name: 'Proposal rev2.pdf' }, { name: 'closet photo.jpg' }] }] }) : null;
  ok('U2 the customer thread for an APM / super: the question stays, no amount, no priced paper', !!th && /add a closet/.test(th.messages[0].text) && !/\$\s?4,500/.test(th.messages[0].text) && th.messages[0].files.length === 1 && th.messages[0].files[0].name === 'closet photo.jpg', th);

  const core = require(path.join(FN, 'portal.js'))._core;
  const DATA = { users: USERS, projects: [{ id: 'P1', name: 'Demo Clinic TI', pm: 'Quinn Pm', superintendent: 'Sam Super', contract: 48765 }] };
  const who = k => ({ ok: true, email: P[k] + D, role: 'staff', name: k, admin: k === 'admin' });
  const keep = { a: core.gcStaffAuth, d: core.crmData };
  let ME = 'apm'; core.gcStaffAuth = async () => who(ME); core.crmData = async () => DATA;
  const ev = b => ({ httpMethod: 'POST', headers: { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer x' }, body: JSON.stringify(b) });
  const call = async (f, b) => { try { const h = require(path.join(FN, f)).handler; const r = await h(ev(b)); return r.statusCode; } catch (e) { return 'err ' + String(e && e.message || e).slice(0, 80); } };
  const out = {};
  for (const k of ['apm', 'super', 'pm2']) { ME = k; out[k] = { gcp: await call('gc-portal.js', { action: 'gcp-state', projectId: 'P1' }), cfg: await call('portal-cfg.js', { action: 'get', projectId: 'P1' }) }; }
  const GDA = require(path.join(FN, 'gc-docs.js'))._A; const keepGd = { a: GDA.auth, l: GDA.level };
  GDA.auth = async () => who(ME); GDA.level = async () => 'pm';
  for (const k of ['apm', 'super']) { ME = k; out[k].docs = await call('gc-docs.js', { op: 'state', pid: 'P1' }); }
  GDA.auth = keepGd.a; GDA.level = keepGd.l; core.gcStaffAuth = keep.a; core.crmData = keep.d;
  ok('U3 an APM / super: the customer / owner portal staff calls are refused (gc-portal gcp-state, portal-cfg get) — 403', ['apm', 'super'].every(k => out[k].gcp === 403 && out[k].cfg === 403), out);
  ok('U3 an APM / super: the GC paperwork (the SOV — GrayCo\'s prices) is refused — 403', ['apm', 'super'].every(k => out[k].docs === 403), out);
  ok('U3 the job\'s PM is not refused by the rule', out.pm2.gcp !== 403 && out.pm2.cfg !== 403, out.pm2);
  const src = f => fs.readFileSync(path.join(FN, f), 'utf8');
  ok('U4 portal.js customer-portal staff actions refuse an APM / super (sub sharing stays); portal-access s-thread strips the customer thread for them; s-send unchanged',
    /if \(action !== 'subshare'\) \{[^\n]*nomoney\.js'\)\.noMoney\(who, nmD\)\) return reply\(403/.test(src('portal.js')) && /if \(s\(body\.party\) === 'c'\) \{[^\n]*\n[^\n]*\n\s*return require\('\.\/_lib\/nomoney\.js'\)\.noMoney\(who, data\) \? require\('\.\/_lib\/nomoney\.js'\)\.thread/.test(src('portal-access.js')));

  const HTML = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
  const blk = (HTML.match(/<script id="gc-patch-pmpostall">[\s\S]*?<\/script>/) || [''])[0];
  ok('U5 the page carries the block once, word for word tools/pmpostall.js; no alert / confirm / prompt, no timers, no navy, no names',
    HTML.split('<script id="gc-patch-pmpostall">').length === 2 && blk.indexOf(fs.readFileSync(path.join(BUILD, 'tools/pmpostall.js'), 'utf8').trim()) > 0
    && !/\balert\(|\bconfirm\(|\bprompt\(|setInterval|setTimeout/.test(blk) && !/navy|#0f2440|#0a1628/i.test(blk) && !/\b(Wesley|Nick|Juan)\b/.test(blk));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pmpostall-')); const f = path.join(tmp, 'index.html'); fs.copyFileSync(path.join(BUILD, 'index.html'), f);
  const o2 = execFileSync('python3', [path.join(BUILD, 'tools', 'patch_PMPOSTALL.py'), f], { encoding: 'utf8' });
  ok('U5 the patch re-run says "already patched" and changes nothing', /already patched/.test(o2) && fs.readFileSync(f, 'utf8') === HTML, o2);
  fs.rmSync(tmp, { recursive: true, force: true });
}

/* ═════════════ A–D. the CRM ═════════════ */
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(BUILD, 'tools/tests/lib/wN/harness_N.mjs')).href);
H.ACCOUNTS[P.admin + D] = { id: 'u-o', name: 'Olive Owner', role: 'admin' };
for (const k of ['pm', 'pm2', 'apm', 'super']) H.ACCOUNTS[P[k] + D] = { id: 'u-' + k, name: k, role: 'staff' };
function seed(){
  H.resetCloud();
  const at = new Date(Date.now() - 864e5).toISOString();
  H.cset('users', USERS);
  H.cset('projects', [{ id: 'P1', name: 'Demo Clinic TI', client: 'Demo Clinic LLC', type: 'Commercial TI', status: 'active', contractStatus: 'signed', pm: 'Quinn Pm', superintendent: 'Sam Super',
    address: '1 Demo Plaza, Memphis, TN', contract: 48765, drawSchedule: '50/50', depositPaid: true, source: 'grayco', autoPO: 'A101', created: '2026-12-01', createdAt: at, updatedAt: at,
    subs: [{ id: 'r1', subId: 'S1', name: 'Ace Drywall', trade: 'Drywall', status: 'Awarded', bid: 7777, amount: 7777 }] }]);
  const INV = [{ id: 'I1', pid: 'P1', num: 'INV-1', amount: 12345, total: 12345, status: 'sent', date: '2026-12-01' }];
  const COS = [{ id: 'CO1', pid: 'P1', amt: 2222, amount: 2222, status: 'approved', desc: 'Add closet', date: '2026-12-02' }];
  H.cset('invs', INV); H.cset('invoices', INV); H.cset('cos', COS); H.cset('changeOrders', COS);
  H.cset('estimates', [{ id: 'E1', projectId: 'P1', pid: 'P1', name: 'Clinic estimate', total: 33333, status: 'approved', items: [{ desc: 'Drywall', qty: 10, price: 4321, total: 43210 }] }]);
  H.cset('projectDocs', [{ id: 'PD1', pid: 'P1', name: 'Proposal - Demo Clinic.pdf', title: 'Proposal - Demo Clinic', kind: 'estimate', at }, { id: 'PD2', pid: 'P1', name: 'Floor plan A1.pdf', title: 'Floor plan A1', kind: 'plan', at }]);
  ['leads', 'vendors', 'subs', 'timesheets', 'punch', 'expenses', 'schedule'].forEach(k => H.cset(k, []));
}
seed();
H.onFn('texts', () => ({ ok: true }));
const OPEN = [];
async function boot(k, mobile){
  const c = await H.computer(k, { build: BUILD, mobile: !!mobile, init: [() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(x => localStorage.setItem(x, '1')); } catch (e) {} }] }); OPEN.push(c);
  await H.signIn(c, P[k] + D, 9000);
  await H.waitFor(c, () => !!(window._setView && window._gcPostOther && window._crm && (window._crm.projects || []).length >= 1 && (window._crm.users || []).length >= 5 && window._gcRP && window._gcRP.role() && window._gcProjViewer && (window._gcProjViewer() || {}).name), null, 90000);
  await H.sleep(3000);
  return c;
}
const onJob = c => c.ev(() => [...document.querySelectorAll('main button')].some(b => /^\s*←\s*All Projects\s*$/.test(b.textContent || '')));
const openJob = async c => { for (let i = 0; i < 3; i++) { await c.ev(() => { try { window._setView('projects'); } catch (e) {} }); await H.sleep(1500); await c.ev(() => { const j = window._crm.projects.find(x => x.id === 'P1'); window._openJobDetail(j); }); await H.sleep(3000); if (await onJob(c)) return true; } return false; };
const bodyMoney = c => c.ev(M => { const t = document.body.innerText; return M.filter(x => t.includes(x)); }, MONEY);
const storeHas = async (key, f, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 60000)) { const v = H.cget(key); if (Array.isArray(v) && v.some(f)) return true; await H.sleep(500); } return false; };
async function posts(c, who){
  const tag = who + '-' + Date.now().toString(36);
  await c.ev(([t, w]) => { try { const p = (window._crm.projects || []).find(x => x.id === 'P1') || {}; window._gcxPatchJob('P1', { notes: (p.notes || '') + '\n' + w + ' note ' + t }, 'test note'); } catch (e) {} }, [tag, who]);
  await c.ev(([t, w]) => { try { window._setProjectDocs(d => [...(d || []), { id: 'PH-' + t, pid: 'P1', name: 'site photo ' + t + '.jpg', type: 'photo', kind: 'photo', by: w, at: new Date().toISOString() }]); } catch (e) {} }, [tag, who]);
  const photo = await storeHas('projectDocs', x => x.id === 'PH-' + tag && x.pid === 'P1');
  console.log('  (rescued saves: ' + await c.ev(() => window.__gcLateN || 0) + ')');
  if (!photo) console.log('  (photo not in the cloud) ' + JSON.stringify(await c.ev(async () => ({ screen: (window._gcProjectDocs || []).map(d => d.id), device: ((await window.idbGet('projectDocs')) || []).map(d => d.id), file: window._gcFileWindowOpen && window._gcFileWindowOpen(), entry: window._gcEntryInProgress && window._gcEntryInProgress(), waiting: window._gcSyncQ && window._gcSyncQ.waiting() }))));
  await c.ev(([t, w]) => { try { window._setExpenses(d => [...(d || []), { id: 'EX-' + t, pid: 'P1', vendor: 'Demo Supply', desc: 'screws ' + t, amt: 19.5, date: '2026-12-21', by: w }]); } catch (e) {} }, [tag, who]);
  return { note: await storeHas('projects', x => x.id === 'P1' && (x.notes || '').includes(who + ' note ' + tag)),
    photo: photo, exp: await storeHas('expenses', x => x.id === 'EX-' + tag && x.pid === 'P1') };
}
try {
  for (const k of ['pm', 'apm']) {
    console.log((k === 'pm' ? 'A. a PM' : 'B. an APM') + ' not on the job');
    const c = await boot(k);
    /* BEFORE→AFTER (PMOWNWORK, owner 12/22): the job is not in a PM's list any more; he picks it with ＋ Post on another job, then it opens */
    if (k === 'pm') { ok('PM0 another PM\'s job is not in the PM\'s list', await c.ev(() => !(window._gcProjScope(window._crm.projects) || []).some(x => x.id === 'P1'))); await c.ev(() => window._gcPostOther.pick('P1')); await H.sleep(1500); }
    const g = await c.ev(() => { const me = window._gcProjViewer ? window._gcProjViewer() : null; const P1 = window._crm.projects.find(x => x.id === 'P1');
      return { list: (window._gcProjScope(window._crm.projects) || []).some(x => x.id === 'P1'), can: !!window._gcCanSeeProject(me || window._gcMeUser(), P1), perms: window._gcFP ? window._gcFP.perms('P1') : null }; });
    ok(k.toUpperCase() + '1 the job someone else runs opens (an APM: also in the Projects list; by role)', (k === 'pm' || g.list) && g.can, g);
    ok(k.toUpperCase() + '1 the phone job screen gives photos + messages on it', !!g.perms && g.perms.photos && g.perms.msg, g.perms);
    await openJob(c);
    const op = await c.ev(() => [...document.querySelectorAll('main button')].some(b => /^\s*←\s*All Projects\s*$/.test(b.textContent || '')) && document.querySelector('main').innerText.includes('Demo Clinic TI'));
    ok(k.toUpperCase() + '2 the job page opens', op);
    if (k === 'apm') {
      const m = await bodyMoney(c);
      ok('B3 the APM sees no customer money on the job page (contract, invoices, COs, estimate prices)', m.length === 0, m);
      ok('B3 the APM has no customer portal / money in the phone job screen rules', !!g.perms && !g.perms.cust && !g.perms.money, g.perms);
    }
    const ps = await posts(c, k);
    ok(k.toUpperCase() + '4 posts on that job land: a note, a photo / file, an expense', ps.note && ps.photo && ps.exp, ps);
    if (k === 'apm') {
      /* D. 💬 Messages: a portal question shows; no way into the portal; no amount */
      await c.ev(() => { try { window._setView('messages'); } catch (e) {} }); await H.sleep(1500);
      const msg = await c.ev(async () => { const m = document.querySelector('main') || document.body; const row = document.createElement('div'); row.id = 'pmpTestRow';
        row.innerHTML = '<p>Customer: Can we add a closet? Is it still $4,500?</p><a href="https://portal.grayco-cs.com/portal.html#t=xyz">Open the portal</a> <button>👁 View as customer</button> <button>Reply</button>'; m.appendChild(row);
        await new Promise(r => setTimeout(r, 800)); const a = row.querySelector('a'), b = row.querySelectorAll('button');
        const out = { text: row.innerText, link: !!a.offsetParent, view: !!b[0].offsetParent, reply: !!b[1].offsetParent, dbg: [localStorage.getItem('grayco_view'), a.getAttribute('data-gc-nm'), window._gcNoCustMoney && window._gcNoCustMoney(), !!row.closest('main')] }; row.remove(); return out; });
      ok('D1 💬 Messages as the APM: the customer question shows with its Reply, no portal link / "view as customer", no amount', /add a closet/.test(msg.text) && !/\$4,500/.test(msg.text) && !msg.link && !msg.view && msg.reply, msg);
    }
    await c.ev(() => { try { window._setView('projects'); } catch (e) {} }); await H.sleep(800);
    if (k === 'pm') await c.page().screenshot({ path: path.join(SHOTS, 'desk-pm-unassigned.png') }).catch(() => {});
    await c.close(); OPEN.splice(OPEN.indexOf(c), 1);
  }
  console.log('C. the Superintendent on the job');
  seed();
  const S = await boot('super');
  await S.ev(() => { try { window._setView('projects'); } catch (e) {} }); await H.sleep(2000);
  const lm = await bodyMoney(S);
  ok('C1 the Projects list: no contract / profit amounts for the super', lm.length === 0, lm);
  await openJob(S);
  const jm = await bodyMoney(S);
  const tabs = await S.ev(() => [...document.querySelectorAll('main button')].filter(b => b.offsetParent).map(b => (b.innerText || '').replace(/\s+/g, ' ').trim()).filter(t => t && t.length < 40));
  ok('C2 the job page: no contract, invoice, payment, CO or estimate amounts', jm.length === 0, jm);
  ok('C2 no 💰 Invoices & Payments / Estimates / Expenses tabs, no Generate Proposal, no customer portal button', !tabs.some(t => /invoice|payment|estimate|expense|proposal|customer portal/i.test(t)), tabs);
  const subsTab = await S.ev(async () => { const b = [...document.querySelectorAll('main button')].find(x => /^Subs\/Vendors/.test((x.innerText || '').trim())); if (!b) return null; b.click(); await new Promise(r => setTimeout(r, 1200)); return document.querySelector('main').innerText; });
  ok('C3 the Subs / Vendors tab is not scrubbed (a sub\'s bid / contract amount may show there)', subsTab === null || !/\$—/.test(subsTab), (subsTab || '').slice(0, 300));
  const docs = await S.ev(async () => { const b = [...document.querySelectorAll('main button')].find(x => /^Files & Docs/.test((x.innerText || '').trim())); if (!b) return null; b.click(); await new Promise(r => setTimeout(r, 1500));
    const d2 = [...document.querySelectorAll('main button')].find(x => /^Docs \(/.test((x.innerText || '').trim())); if (d2) { d2.click(); await new Promise(r => setTimeout(r, 1500)); }
    const vis = e => !!e && !!e.offsetParent; const leaves = [...document.querySelectorAll('main *')].filter(e => vis(e) && e.children.length <= 1).map(e => (e.textContent || '').trim());
    return { all: document.querySelector('main').innerText, labels: leaves.filter(t => t.length < 30) }; });
  ok('C4 Files & Docs: the proposal is not shown; no Contracts / Change Orders / Receipts folders; Plans / Drawings, Permits and Sub Docs stay',
    !!docs && !/Proposal - Demo Clinic/.test(docs.all) && !docs.labels.some(t => /^(Contracts|Change Orders|Receipts)$/.test(t)) && ['Plans/Drawings', 'Permits', 'Sub Docs'].every(x => docs.labels.includes(x)), docs && [/Proposal - Demo Clinic/.test(docs.all) ? (docs.all.match(/.{0,200}Proposal - Demo Clinic.{0,80}/) || [''])[0] : 'no proposal'].concat(docs.labels.slice(Math.max(0, docs.labels.findIndex(x => /^Docs \(/.test(x))), 200)));
  const nav = await S.ev(() => [...document.querySelectorAll('nav button, aside button')].filter(b => b.offsetParent).map(b => (b.innerText || '').replace(/\s+/g, ' ').trim()));
  ok('C5 the left menu: no 👤 Customer portals, Estimates, Invoices, Payments', !nav.some(t => /customer portals?|^\W*estimates|^\W*invoices|^\W*payments/i.test(t)), nav);
  await S.ev(() => { try { window._setView('projects'); } catch (e) {} }); await H.sleep(500); await openJob(S);
  await S.page().screenshot({ path: path.join(SHOTS, 'desk-super-job.png') }).catch(() => {});
  const sp = await posts(S, 'super');
  ok('C6 the super still posts a note on the job', sp.note, sp);
  await S.close(); OPEN.splice(OPEN.indexOf(S), 1);

  /* phones (390 × 844 @2): the super and the APM on the phone job screen */
  for (const k of ['super', 'apm', 'pm']) {
    const c = await H.computer(k + '-phone', { build: BUILD, mobile: true, deviceScaleFactor: 2, init: [() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(x => localStorage.setItem(x, '1')); } catch (e) {} }] }); OPEN.push(c);
    await H.signIn(c, P[k] + D, 9000);
    await H.waitFor(c, () => !!(window._crm && (window._crm.projects || []).length >= 1 && typeof window._gcJobDashboard === 'function' && window._gcPostOther), null, 90000); await H.sleep(3000);
    await c.ev(kk => { try { if (kk === 'pm') window._gcPostOther.pick('P1'); else window._gcJobDashboard('P1'); } catch (e) {} }, k); await H.sleep(2500);
    const pm = await bodyMoney(c);
    if (k !== 'pm') ok('P-' + k + ' the phone job screen: no customer money (contract, invoices, COs)', pm.length === 0, pm);
    else {
      /* the unassigned PM posts a note from the phone */
      const pp = await c.ev(() => window._gcFP ? window._gcFP.perms('P1') : null); ok('P-pm the unassigned PM: photos + messages on the phone job screen', !!pp && pp.photos && pp.msg, pp);
    }
    await c.page().screenshot({ path: path.join(SHOTS, 'phone-' + k + '-job.png') }).catch(() => {});
    await c.close(); OPEN.splice(OPEN.indexOf(c), 1);
  }
} catch (e) { ok('no crash: ' + String(e && e.stack || e).slice(0, 300), false); }
finally { for (const c of OPEN) { try { await c.close(); } catch (e) {} } }
const pass = R.filter(Boolean).length, fail = R.length - pass;
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
