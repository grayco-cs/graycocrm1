// test_POLISHBTN.mjs <repo> [shot-dir] — patch POLISHBTN (owner 12/18: "all the buttons need to be uniform ... don't take its look away, just
// shape it up a little better"). Made-up people, leads and jobs on the offline harness; nothing leaves this computer; never live data. Gated by
// ROLE (Admin, Office Manager, Project Manager, Assistant Project Manager, Estimator, Field Technician, Marketing Manager), never by name.
//   A. node: index.html carries tools/polishbtn_block.js word for word; the block has no pop-ups / timers / cloud calls / navy;
//      the patch re-run says "already patched" (on a temp copy).
//   B. browser, every role at 1280 px (desktop) + Admin, PM and Field at 390 px (an iPhone), on each main screen it can open
//      (Home, My day, Leads, the lead drawer, Jobs, the job page, Estimates + the Estimate Builder, Schedule, To-Do, Settings, Payroll / Time, Invoices):
//      B1 every button on the screen's main area is in the family (data-gcbtn with exactly one tier: act / sm / chip / icon; square tabs and
//         big tiles are left alone on purpose: data-gcbtn-no)
//      B2 one tier = one shape: the same min height, corner radius, font size and font weight for every button of that tier
//      B3 at most ONE primary (pri) per row
//      B4 the LOOK is kept: each button's background color, gradient, box-shadow, text and border color are exactly what they are with the
//         family switched off for a moment
//      B5 nothing is hidden or moved away: the same buttons are on the screen with the family on and off
//      B6 every button has a name (text, aria-label or title)
//      B7 at 390 px: no sideways scroll
//      B8 no page errors, no pop-up dialogs
// Prints PASS / FAIL per check and "POLISHBTN: N passed, M failed".
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_POLISHBTN.mjs <repo> [shot-dir]
import fs from 'fs'; import path from 'path'; import os from 'os'; import { pathToFileURL } from 'url'; import { execFileSync } from 'child_process';
const REPO = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || process.env.POLISHBTN_SHOTS || path.join(os.tmpdir(), 'polishbtn');
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0;
const J = v => { try { return JSON.stringify(v); } catch (e) { return String(v); } };
const ok = (id, c, what, why) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + id.padEnd(16) + ' ' + what + (!c && why !== undefined ? '  — ' + String(typeof why === 'string' ? why : J(why)).slice(0, 600) : '')); };

/* ═════ A. node ═════ */
const HTML = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
const BLK = fs.existsSync(path.join(REPO, 'tools/polishbtn_block.js')) ? fs.readFileSync(path.join(REPO, 'tools/polishbtn_block.js'), 'utf8').replace(/\n+$/, '') : '';
ok('A1', !!BLK && HTML.indexOf('<script id="gc-patch-polishbtn">\n' + BLK + '\n</script>') > -1, 'index.html carries tools/polishbtn_block.js word for word');
const code = BLK.replace(/\/\*[\s\S]*?\*\//g, '');
ok('A2', !!BLK && !/\b(alert|confirm|prompt)\s*\(|setInterval|setTimeout|fetch\(|XMLHttpRequest/.test(code), 'the block: no pop-ups, no timers, no cloud calls');
ok('A3', !!BLK && !/navy|#000080|#1e3a8a|#0b1f4b|#172554/i.test(BLK), 'the block: no navy');
ok('A4', !!BLK && !/linear-gradient|box-shadow|background(-color)?\s*:|[;{']color\s*:|border-color\s*:/.test(code.split('var CSS')[1] ? code.split('var CSS')[1].split('function addCss')[0] : ''), 'the family CSS sets no colors, gradients or shadows (the look stays)');
if (fs.existsSync(path.join(REPO, 'tools/patch_POLISHBTN.py'))) {
  /* already patched: a run on the page itself must change nothing; not yet: two runs on a temp copy */
  const done = HTML.indexOf('<script id="gc-patch-polishbtn">') > -1;
  const tmp = done ? null : fs.mkdtempSync(path.join(os.tmpdir(), 'pb-')); const t = done ? path.join(REPO, 'index.html') : path.join(tmp, 'index.html');
  if (!done) fs.copyFileSync(path.join(REPO, 'index.html'), t);
  const r1 = done ? '' : execFileSync('python3', [path.join(REPO, 'tools/patch_POLISHBTN.py'), t]).toString(); const r2 = execFileSync('python3', [path.join(REPO, 'tools/patch_POLISHBTN.py'), t]).toString();
  ok('A5', /already patched/.test(r2) && fs.readFileSync(t, 'utf8').split('id="gc-patch-polishbtn"').length === 2, 'the patch is idempotent (second run: "already patched")', { r1, r2 });
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
} else ok('A5', false, 'tools/patch_POLISHBTN.py exists');

/* ═════ B. browser ═════ */
const H = await import(pathToFileURL(path.join(REPO, 'tools/tests/lib/wN/harness_N.mjs')).href);
const { sleep, cset, waitFor } = H;
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const ymd = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
/* made-up harness accounts, picked by their id (never by a person's name); the CRM role comes from the people list below */
const mailOf = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const R = { admin: [mailOf('u-wesley'), 'Admin'], office: [mailOf('u-office'), 'Office Manager'], pm: [mailOf('u-pm'), 'Project Manager'],
  apm: [mailOf('u-mit'), 'Assistant Project Manager'], estimator: [mailOf('u-sbiffle'), 'Estimator'], field: [mailOf('u-crew'), 'Field Technician'], marketing: [mailOf('u-env'), 'Marketing Manager'] };
const USERS = Object.keys(R).map((k, i) => ({ id: 'u' + i, name: 'Demo ' + k, email: R[k][0], role: R[k][1], active: true, payType: k === 'admin' ? 'owner' : (k === 'field' ? 'hourly' : 'salary'), rate: 20 }));
function seed(){
  H.resetCloud(); cset('users', USERS); cset('customers', [{ id: 'C1', name: 'Kim Sample', phone: '(901) 555-0101' }]);
  cset('leads', [{ id: 'L1', name: 'Sample Porch Lead', client: 'Pat Sample', phone: '(901) 555-0112', address: '12 Sample Ave, Cordova, TN', source: 'Referral', stage: 'Contacted', pm: 'Demo pm', assignedTo: 'Demo pm', createdAt: ago(48), updatedAt: ago(24) }]);
  cset('projects', [{ id: 'PJ1', autoPO: 'R7101', name: 'Sample Kitchen', client: 'Kim Sample', address: '21 Sample Rd, Memphis, TN', pm: 'Demo pm', super: 'Demo apm', status: 'active', contract: 22222, contractSigned: true, type: 'Residential Reno', crew: ['Demo field'], createdAt: ago(240), updatedAt: ago(24) }]);
  cset('estimates', [{ id: 'E1', name: 'Sample Kitchen estimate', pid: 'PJ1', status: 'Draft', totalCharge: 22222, totalCost: 15000, lines: [{ id: 'l1', cat: 'Cabinets', desc: 'Cabinets', qty: 1, cost: 15000, charge: 22222 }], createdAt: ago(100) }]);
  cset('schedule', [{ id: 'S1', pid: 'PJ1', title: 'Cabinet delivery', start: ymd(0), end: ymd(0), date: ymd(0) }]);
  cset('invs', [{ id: 'I1', pid: 'PJ1', num: '1001', amount: 5000, status: 'Sent', date: ymd(-3) }]);
  ['vendors', 'timesheets', 'punch', 'projectDocs', 'expenses', 'dailyLogs', 'changeOrders', 'cos'].forEach(k => cset(k, []));
  cset('gc_automation_pause', { on: false });
}
const NOLINK = `document.addEventListener('click', e => { const a = e.target && e.target.closest && e.target.closest('a[href^="tel:"],a[href^="sms:"],a[href^="mailto:"]'); if (a) e.preventDefault(); }, true);`;
const SEEN = () => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} };
const SCREENS = [
  ['home', `window._setView('dashboard')`], ['myday', `window._gcMyDay && window._gcMyDay.open && window._gcMyDay.open()`], ['leads', `window._setView('leads')`],
  ['leaddetail', `window._setView('leads'); setTimeout(()=>window._gcOpenLead && window._gcOpenLead('L1'),1200)`], ['jobs', `window._setView('projects')`],
  ['jobdetail', `window._setView('projects'); setTimeout(()=>{const j=window._crm.projects.find(p=>p.id==='PJ1'); window._openJobDetail && window._openJobDetail(j);},1200)`],
  ['estimates', `window._setView('estimates')`], ['schedule', `window._setView('schedule')`], ['todo', `window._setView('todo')`], ['settings', `window._setView('admin')`],
  ['payroll', `window._setView('payroll')`], ['invoices', `window._setView('invoices')`]];
const CLOSE = `(()=>{['gc-md'].forEach(i=>{const o=document.getElementById(i); if(o) o.remove();}); document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})); window.scrollTo(0,0);})()`;
/* what the page shows — read in the page (works on a build without the family too: then every in-scope button is "untagged") */
const AUDIT = () => {
  const P = window._gcPolishBtn;
  const SCOPE = P ? P.scope : '#root main, #gc-md, #gcl-drawer, #_gcJobDash, #gc-leads-hub, #gc-est-wrap';
  const SKIP = P ? P.skip : 'nav, aside, #gc-topbar, [role=tablist], [data-gcb-skip], .gcfp-shell, .gcfp-grid, .gc-rowicons';
  document.querySelectorAll('[data-gcbtn-off]').forEach(b => { b.setAttribute('data-gcbtn', b.getAttribute('data-gcbtn-off')); b.removeAttribute('data-gcbtn-off'); });
  if (P) P.scan();
  const TIERS = ['act', 'sm', 'chip', 'icon'];
  const tok = b => (b.getAttribute('data-gcbtn') || '').split(/\s+/).filter(Boolean);
  const vis = e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const name = b => (b.getAttribute('aria-label') || b.title || (b.textContent || '').replace(/\s+/g, ' ').trim() || (b.querySelector('img[alt],svg title') ? 'img' : '')).slice(0, 40);
  const inScope = () => [...document.querySelectorAll(P && P.sel ? P.sel : 'button, [role=button], label.gc-bp-topbtn')].filter(b => b.tagName !== 'INPUT' && b.closest(SCOPE) && !b.closest(SKIP) && vis(b));
  const all = inScope();
  const out = { n: all.length, untagged: [], wrongNo: [], multi: [], shapes: {}, priRows: [], look: [], noname: [], hidden: [] };
  const tagged = all.filter(b => b.hasAttribute('data-gcbtn'));
  /* no CSS transitions while the family is switched off and on for the checks (a "transition: all" button would read half-way) */
  const still = document.createElement('style'); still.textContent = '[data-gcbtn],[data-gcbtn-off]{transition:none!important}'; document.head.appendChild(still);
  /* the family off for a moment (its attribute renamed): the look and the set of buttons must be the same as with it on */
  const LOOK = b => { const c = getComputedStyle(b); return [c.backgroundColor, c.backgroundImage, c.boxShadow, c.color, c.borderTopColor].join(' | '); };
  const on = tagged.map(LOOK);
  const rowsOn = [...document.querySelectorAll('[data-gcbtn-row]')];
  tagged.forEach(b => { b.setAttribute('data-gcbtn-off', b.getAttribute('data-gcbtn')); b.removeAttribute('data-gcbtn'); });
  rowsOn.forEach(r => r.removeAttribute('data-gcbtn-row'));
  tagged.forEach((b, i) => { const off = LOOK(b); if (off !== on[i]) out.look.push({ t: name(b), on: on[i].slice(0, 140), off: off.slice(0, 140) }); });
  const namesOff = inScope().map(name).sort().join('\n');
  tagged.forEach(b => { b.setAttribute('data-gcbtn', b.getAttribute('data-gcbtn-off')); b.removeAttribute('data-gcbtn-off'); });
  rowsOn.forEach(r => r.setAttribute('data-gcbtn-row', '1'));
  const namesOn = all.map(name).sort().join('\n');
  if (namesOff !== namesOn) { const a = namesOff.split('\n'), b = namesOn.split('\n'); out.hidden = a.filter(x => b.indexOf(x) < 0).concat(b.filter(x => a.indexOf(x) < 0).map(x => '+' + x)).slice(0, 8); }
  for (const b of all) {
    if (b.hasAttribute('data-gcbtn-no')) {   /* a square tab / a big tile: left alone on purpose — but only if it still is one now the page has settled */
      let now = null; try { now = P && P.tierOf(b); } catch (e) {}
      if (now && out.wrongNo.length < 8) out.wrongNo.push(name(b) + ' → ' + now.tier);
      continue;
    }
    const t = TIERS.filter(x => tok(b).indexOf(x) > -1);
    if (!b.hasAttribute('data-gcbtn') || !t.length) { if (out.untagged.length < 12) out.untagged.push((name(b) || b.className) + ' [' + [...b.attributes].map(x => x.name).filter(x => /gcb|class|role/.test(x)).join(' ') + ']'); continue; }
    if (t.length > 1) out.multi.push(name(b));
    const c = getComputedStyle(b);
    const sh = [c.minHeight, c.borderTopLeftRadius, c.fontSize, c.fontWeight].join('/');
    (out.shapes[t[0]] = out.shapes[t[0]] || {})[sh] = ((out.shapes[t[0]] || {})[sh] || 0) + 1;
    if (!name(b)) out.noname.push(b.outerHTML.slice(0, 100));
  }
  new Set(tagged.map(b => b.parentElement)).forEach(p => { const n = [...p.children].filter(c => tok(c).indexOf('pri') > -1).length; if (n > 1) out.priRows.push(n); });
  out.sw = document.documentElement.scrollWidth; out.cw = document.documentElement.clientWidth;
  still.remove();
  return out;
};
const RUNS = Object.keys(R).map(r => [r, 1280]).concat([['admin', 390], ['pm', 390], ['field', 390]]);
const OPEN = [];
for (const [role, vw] of RUNS) {
  seed(); const phone = vw < 600; const key = role + '_' + vw;
  console.log('\n· ' + R[role][1] + ' at ' + vw + ' px');
  let A;
  try {
    A = await H.computer(key, Object.assign({ build: REPO, init: [NOLINK, SEEN] }, phone ? { mobile: true, viewport: { width: 390, height: 844 } } : { viewport: { width: 1280, height: 900 } }));
    OPEN.push(A);
    const inOk = await H.signIn(A, R[role][0], 30000);
    const ready = await waitFor(A, () => !!(window._setView && window._crm && (window._crm.projects || []).length >= 1), null, 90000); await sleep(3000);
    ok(key + ' in', inOk && !!ready, 'signs in by role (' + R[role][1] + ')');
    let viewed = 0;
    for (const [s, js] of SCREENS) {
      await A.ev(CLOSE); await A.ev(js); await sleep(s === 'leaddetail' || s === 'jobdetail' ? 4500 : 2500);
      let a = await A.ev(AUDIT);
      /* a button tagged a moment ago may still be animating its own CSS transition ("transition: all"): read again once it settled */
      if (Object.keys(a.shapes).some(t => Object.keys(a.shapes[t]).length > 1)) { await sleep(1500); a = await A.ev(AUDIT); }
      if (!a.n) continue;   /* this role does not have the screen */
      viewed++;
      const id = key + ' ' + s;
      try { await A.page().screenshot({ path: path.join(SHOTS, key + '_' + s + '.png') }); } catch (e) {}
      ok(id + ' B1', !a.untagged.length && !a.multi.length && !a.wrongNo.length, a.n + ' buttons, every one in the family with one tier (only real tabs / tiles left alone)', { untagged: a.untagged, multi: a.multi, wrongNo: a.wrongNo });
      const bad = Object.keys(a.shapes).filter(t => Object.keys(a.shapes[t]).length > 1);
      ok(id + ' B2', !bad.length, 'one shape per tier ' + J(Object.fromEntries(Object.keys(a.shapes).map(t => [t, Object.keys(a.shapes[t])[0]]))), bad.map(t => t + ' ' + J(a.shapes[t])));
      ok(id + ' B3', !a.priRows.length, 'at most one primary per row', a.priRows);
      ok(id + ' B4', !a.look.length, 'colors, gradients, shine and shadows kept as they are', a.look.slice(0, 3));
      ok(id + ' B5', !a.hidden.length, 'the same buttons with the family on and off (nothing hidden, nothing added)', a.hidden);
      ok(id + ' B6', !a.noname.length, 'every button has a name', a.noname.slice(0, 3));
      if (phone) ok(id + ' B7', a.sw <= a.cw + 1, 'no sideways scroll at 390 px', { sw: a.sw, cw: a.cw });
    }
    ok(key + ' screens', viewed >= 3, viewed + ' main screens checked');
    const errs = A.errs.filter(e => !/ResizeObserver|AbortError/i.test(e));
    ok(key + ' B8', !errs.length && !A.dialogs.length, 'no page errors, no pop-up dialogs', { errs: errs.slice(0, 3), dialogs: A.dialogs.slice(0, 3) });
  } catch (e) { ok(key + ' run', false, 'the run finished', String(e && e.stack || e).slice(0, 400)); }
  try { await A.close(); } catch (e) {}
}
console.log('\nPOLISHBTN: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
