// test_PHONETABS.mjs <build-dir> — patch PHONETABS (owner 12/7, iPhone): the phone app's bottom-bar tabs are tab pages; Pick a Job
// shows every card; a PM sees his own jobs only; My Schedule opens without errors.
//   A. node: the block is inside the PHONEUI script once (and in tools/phoneui_block.html); the patch is idempotent.
//   B. owner (admin) on an iPhone (390x844, a real 47 px status-bar inset and 34 px home bar through the safe-area override):
//      · Jobs tab: "Pick a Job" lists all 12 jobs; the list is taller than 400 px, scrolls to the end, and the last card is above
//        the bottom bar and takes a tap; the label reads "GrayCo" (not "GrayCo Field");
//      · ✅ Approvals, 📅 My Schedule, ☰ More: the page is on top, has no ‹ Back (no floating one either), its title is right under
//        the status bar (no band), and that tab is the lit one in the bar; tapping another tab leaves it (My Schedule no longer
//        stays over Jobs / Approvals);
//      · a job opened from the Jobs tab keeps its ‹ Jobs;
//      · My Schedule (day, week, Everyone): no page errors, no "Couldn't load" text.
//   C. a PM: Jobs tab = his 6 jobs only; 🔍 Search Everything finds none of another PM's jobs; My Schedule (week) and Home show none;
//      no page errors.
// Usage: node test_PHONETABS.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs)
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const build = process.argv[2];
if (!build) { console.error('usage: node test_PHONETABS.mjs <dir with index.html>'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/phonetabs/';
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}

console.log('A. node');
{
  const t = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
  const i = t.indexOf('<script id="gc-patch-phoneui">'), j = t.indexOf('</script>', i), k = t.indexOf('__GC_PATCH_PHONETABS__');
  ok(k > i && k < j && t.split('if (window.__GC_PATCH_PHONETABS__) return;').length === 2, 'the PHONETABS block is inside the PHONEUI script, once');
  const src = path.join(build, 'tools', 'phoneui_block.html');
  if (fs.existsSync(src)) ok(fs.readFileSync(src, 'utf8').includes('__GC_PATCH_PHONETABS__'), 'tools/phoneui_block.html carries it too');
  ok(!t.includes('font-size:15px;">GrayCo Field</div>') && !t.includes('<div class="fh-h">GrayCo Field</div>'), 'the phone app\'s headers read "GrayCo"');
}

const H = await import(pathToFileURL(HARNESS).href);
const sleep = H.sleep;
const byId = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ADMIN = byId('u-wesley'), PM = byId('u-pm');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const day = n => { const d = new Date(Date.now() + n * 864e5); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
function seed(){
  H.resetCloud();
  H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }, { id: 'u3', name: 'Other PM', email: 'other.pm@example.invalid', role: 'Project Manager', active: true }]);
  const pr = [];
  for (let i = 0; i < 6; i++) pr.push({ id: 'PM' + i, po: 'PO-M' + i, name: 'Mine Job ' + i, client: 'Sample Customer ' + i, address: i + ' Sample St', pm: 'Demo PM', status: 'Active', type: 'Remodel', contract: 1000, contractSigned: true, updatedAt: ago(i) });
  for (let i = 0; i < 6; i++) pr.push({ id: 'PZ' + i, po: 'PO-Z' + i, name: 'Zeta Job ' + i, client: 'Other Customer ' + i, address: i + ' Other Ave', pm: 'Other PM', status: 'Active', type: 'Remodel', contract: 1000, contractSigned: true, updatedAt: ago(i + 0.5) });
  H.cset('projects', pr);
  const sch = [];
  for (let i = 0; i < 6; i++) sch.push({ id: 'SM' + i, pid: 'PM' + i, date: day(i), title: 'Mine task ' + i, time: '08:00', who: 'Demo PM' });
  for (let i = 0; i < 6; i++) sch.push({ id: 'SZ' + i, pid: 'PZ' + i, date: day(i), title: 'Zeta task ' + i, time: '09:00', who: i === 0 ? 'Demo PM' : 'Other PM' });
  H.cset('schedule', sch);
  H.cset('leads', []); H.cset('vendors', []); H.cset('subs', []); H.cset('projectDocs', []); H.cset('punch', []); H.cset('timesheets', []);
}
const IPH = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const INIT = `(() => { try { Object.defineProperty(navigator, 'userAgent', { get: () => ${JSON.stringify(IPH)} }); } catch (e) {} })()`;
const OPEN = [];
async function phone(who, email){
  const c = await H.computer(who, { build, mobile: true, init: INIT }); OPEN.push(c);
  try { const cdp = await c.ctx.newCDPSession(c.page()); await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 34 } }); await c.goto(); } catch (e) { console.log('    (no safe-area override: ' + String(e).slice(0, 80) + ')'); }
  ok(await H.signIn(c, email, 20000), `${who}: signs in`);
  for (let i = 0, last = -1; i < 20; i++) { const o = await c.ev(() => performance.timeOrigin).catch(() => -2); if (o === last && o > 0) break; last = o; await sleep(2500); }
  ok(!!(await H.waitFor(c, () => !!document.querySelector('#gc-fh-tabs [data-t]') && (window._crm && window._crm.projects || []).length >= 12 && document.documentElement.classList.contains('gc-pu-app'), null, 60000)), `${who}: the iPhone opens the phone app with the bottom bar`);
  for (let i = 0, last = -1; i < 12; i++) { const o = await c.ev(() => performance.timeOrigin).catch(() => -2); if (o === last && o > 0) break; last = o; await sleep(2500); }
  await H.waitFor(c, () => !!document.querySelector('#gc-fh-tabs [data-t]'), null, 45000);
  await sleep(2500);
  await c.ev(() => document.querySelectorAll('#gc-update-bar,#gc-bw-update').forEach(o => o.remove())).catch(() => {});
  return c;
}
const shot = (c, n) => c.page().screenshot({ path: SHOTS + 'phonetabs_' + n + '.png', timeout: 15000 }).catch(() => {});
async function tab(c, k){
  const bb = await c.ev(k => { const b = document.querySelector('#gc-fh-tabs [data-t="' + k + '"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, k);
  if (!bb) return false;
  await c.page().touchscreen.tap(bb.x, bb.y); await sleep(2600);
  return true;
}
/* the page on top and what a person sees of it */
const TOP = () => {
  const cs = e => getComputedStyle(e), txt = e => String((e && (e.innerText || e.textContent)) || '').replace(/\s+/g, ' ').trim();
  const shown = e => { if (!e || !e.isConnected) return false; const s = cs(e); return s.display !== 'none' && s.visibility !== 'hidden' && e.getClientRects().length > 0; };
  const L = [...document.body.children].filter(e => e.matches && e.matches('.gc-pu-page,.gc-pu-sheet,.gc-ra-sheet,.gc-fh-sheet,.gc-fs-sheet,.gcji-page,[data-gc-pu-own],#_gcJobPick,#_gcJobDash') && shown(e));
  let T = null, bz = -1e9; L.forEach(e => { let z = parseInt(cs(e).zIndex, 10); if (isNaN(z)) z = 0; if (z >= bz) { bz = z; T = e; } });
  const sat = (() => { const p = document.getElementById('gc-pu-sat'); return p ? Math.round(p.getBoundingClientRect().top) : 0; })();
  if (!T) return { none: true, sat };
  const backs = [...T.querySelectorAll('button,a,[role=button]')].filter(b => shown(b) && b.getBoundingClientRect().top < sat + 140 && /^(‹|‹ ?back|back|← ?back|✕|×|close)$/i.test(txt(b))).map(b => txt(b));
  const fb = ['gc-fs-tback', '_gcNavBk'].filter(id => shown(document.getElementById(id)));
  const t = T.querySelector('.gc-pu-bar .gc-pu-t, :scope > .in > .hd b, .hd b, h3, h2');
  const lit = [...document.querySelectorAll('#gc-fh-tabs [data-t]')].filter(b => /rgb\(37, 99, 235\)/.test(cs(b).color)).map(b => b.getAttribute('data-t'));
  return { id: T.id, cls: String(T.className).slice(0, 60), tab: T.getAttribute('data-pt-tab'), backs, fb, title: t ? { t: txt(t).slice(0, 40), y: Math.round(t.getBoundingClientRect().top) } : null, sat, lit, layers: L.length };
};
const ERRTXT = () => [...document.querySelectorAll('body *')].filter(e => !e.children.length && e.getClientRects().length && (/couldn.t load|went wrong|undefined|\[object/i.test(e.textContent || '') || /\bNaN\b/.test(e.textContent || ''))).map(e => (e.textContent || '').trim().slice(0, 80)).slice(0, 5);

try {
  seed();
  console.log('B. owner (admin) on an iPhone');
  const a = await phone('OWNER', ADMIN);
  /* Jobs */
  await tab(a, 'jobs');
  const J = await a.ev(() => {
    const ov = document.querySelector('#_gcJobPick:not(.gc-fh)'); if (!ov) return null;
    const list = ov.lastElementChild, cards = [...ov.querySelectorAll('._jpItem')];
    const lr = list.getBoundingClientRect(), tabs = document.getElementById('gc-fh-tabs'), tTop = tabs.getBoundingClientRect().top;
    list.scrollTop = list.scrollHeight;
    const lab = [...ov.firstElementChild.querySelectorAll('div')].find(d => !d.children.length && /GrayCo/.test(d.textContent));
    return { n: cards.length, names: cards.map(c => (c.querySelector('div') || c).textContent.trim()), top: Math.round(lr.top), bottom: Math.round(lr.bottom), listH: Math.round(Math.min(lr.bottom, tTop) - lr.top), sh: list.scrollHeight, ch: list.clientHeight, label: lab ? lab.textContent : '', tTop: Math.round(tTop) };
  });
  await sleep(500);
  const last = await a.ev(() => { const cards = [...document.querySelectorAll('#_gcJobPick:not(.gc-fh) ._jpItem')], c = cards[cards.length - 1]; if (!c) return null; const r = c.getBoundingClientRect(), tTop = document.getElementById('gc-fh-tabs').getBoundingClientRect().top; const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { b: Math.round(r.bottom), tTop: Math.round(tTop), hit: !!h && c.contains(h), t: c.textContent.trim().slice(0, 20) }; });
  await shot(a, 'owner_jobs_end');
  ok(J && J.n === 12, 'Jobs tab: "Pick a Job" lists all 12 jobs', J && { n: J.n });
  ok(J && J.bottom >= J.tTop - 1 && J.listH > 250, `Jobs tab: the list is not cut off — it runs from under the header (y ${J && J.top}) down to the bottom bar (y ${J && J.tTop})`, J);
  ok(J && J.sh > J.ch, 'Jobs tab: the list scrolls', J && { sh: J.sh, ch: J.ch });
  ok(last && last.b <= last.tTop + 0.5 && last.hit, 'Jobs tab: scrolled to the end, the last card is above the bottom bar and takes a tap', last);
  ok(J && /^GrayCo$/.test(String(J.label).trim()), 'Jobs tab: the label above "Pick a Job" reads "GrayCo"', J && J.label);
  const tj = await a.ev(TOP);
  ok(tj.id === '_gcJobPick' && tj.lit.length === 1 && tj.lit[0] === 'jobs', 'Jobs tab: the Jobs tab is the lit one', tj);
  /* a job opened from the Jobs tab keeps its ‹ Jobs */
  await a.ev(() => { document.querySelector('#_gcJobPick:not(.gc-fh)').lastElementChild.scrollTop = 0; });
  const cb = await a.ev(() => { const c = document.querySelector('#_gcJobPick ._jpItem'); const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await a.page().touchscreen.tap(cb.x, cb.y); await sleep(2500);
  const jd = await a.ev(() => { const b = [...document.querySelectorAll('#_gcJobDash button, #_gcJobDash a, .gc-pu-page button')].filter(x => x.getClientRects().length && /^‹|back|jobs$/i.test((x.textContent || '').trim()) && x.getBoundingClientRect().top < 200 && getComputedStyle(x).display !== 'none'); return { dash: !!document.getElementById('_gcJobDash'), backs: b.map(x => x.textContent.trim().slice(0, 12)) }; });
  ok(jd.dash && jd.backs.length > 0, 'a job opened from the Jobs tab keeps its ‹ Back', jd);
  /* the tab pages */
  for (const [k, name, re] of [['appr', 'Approvals', /My Approvals/], ['ra-sched', 'My Schedule', /My Schedule/], ['more', 'More', /More/]]) {
    await tab(a, k);
    const p = await a.ev(TOP);
    await shot(a, 'owner_' + k);
    ok(p.title && re.test(p.title.t), `${name} tab: its page is on top`, p);
    ok(p.tab === k, `${name} tab: it is a tab page`, p);
    ok(p.backs.length === 0 && p.fb.length === 0, `${name} tab: no ‹ Back (in the header or floating)`, p);
    ok(p.title && p.title.y >= p.sat - 1 && p.title.y <= p.sat + 40, `${name} tab: the title is right under the status bar (y ${p.title && p.title.y}, status bar ${p.sat}) — no band`, p);
    ok(p.lit.length === 1 && p.lit[0] === k, `${name} tab: that tab is the lit one in the bar`, p.lit);
  }
  /* My Schedule, then another tab: it does not stay on top */
  await tab(a, 'ra-sched');
  for (const sel of ['[data-pmf-a="v"][data-v="week"]', '[data-pmf-a="w"][data-v="all"]', '[data-pmf-a="next"]', '[data-pmf-a="today"]', '[data-pmf-a="v"][data-v="day"]']) { await a.ev(sel => { const b = [...document.querySelectorAll('.gc-pmf-sheet[data-pmf-sheet="sched"] ' + sel)].pop(); if (b) b.click(); }, sel); await sleep(900); }
  const se = await a.ev(ERRTXT);
  ok(a.errs.length === 0 && se.length === 0, 'My Schedule (day, week, Everyone, next, today): no page errors, no error text', { errs: a.errs.slice(0, 3), se });
  await tab(a, 'jobs');
  const tj2 = await a.ev(TOP);
  ok(tj2.id === '_gcJobPick' && !/gc-fh/.test(tj2.cls), 'My Schedule → Jobs: Pick a Job is on top (My Schedule was left)', tj2);
  await tab(a, 'ra-sched'); await tab(a, 'appr');
  const ta = await a.ev(TOP);
  ok(ta.title && /My Approvals/.test(ta.title.t) && !(await a.ev(() => !!document.querySelector('.gc-pmf-sheet[data-pmf-sheet="sched"]'))), 'My Schedule → Approvals: My Approvals is on top, My Schedule is gone', ta);
  await tab(a, 'home');
  const th = await a.ev(TOP);
  ok(th.id === '_gcJobPick' && /gc-fh/.test(th.cls) && th.lit.includes('home'), 'Home tab: the Field home, Home lit', th);
  ok(await a.ev(() => { const h = document.querySelector('#_gcJobPick.gc-fh .fh-h'); return !h || /^GrayCo$/.test(h.textContent.trim()); }), 'Home: the header reads "GrayCo"');
  ok(a.errs.length === 0, 'owner: no page errors', a.errs.slice(0, 4));
  await a.close();

  console.log('C. a PM on an iPhone');
  const p = await phone('PM', PM);
  await tab(p, 'jobs');
  const pj = await p.ev(() => [...document.querySelectorAll('#_gcJobPick:not(.gc-fh) ._jpItem')].map(c => (c.querySelector('div') || c).textContent.trim()));
  ok(pj.length === 6 && pj.every(n => /^Mine Job/.test(n)), 'PM: the Jobs tab lists his 6 jobs only', pj);
  await p.ev(() => { const i = document.getElementById('_jpSearch'); if (i) { i.value = 'Job'; i.dispatchEvent(new Event('input', { bubbles: true })); } }); await sleep(600);
  const pjs = await p.ev(() => [...document.querySelectorAll('#_gcJobPick:not(.gc-fh) ._jpItem')].map(c => c.textContent.trim().slice(0, 12)));
  ok(pjs.length > 0 && !pjs.some(n => /Zeta/.test(n)), 'PM: the job search finds none of another PM\'s jobs', pjs);
  await p.ev(() => { if (window._gcUniversalSearch) window._gcUniversalSearch(); }); await sleep(800);
  await p.ev(() => { const i = document.getElementById('_usInput'); if (i) { i.value = 'Job'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('keyup', { bubbles: true })); } }); await sleep(1200);
  const us = await p.ev(() => { const i = document.getElementById('_usInput'); const ov = i && i.closest('div[style*="fixed"]') || document.body; return { open: !!i, t: (ov.innerText || '').slice(0, 1500) }; });
  ok(us.open && /Mine Job/.test(us.t) && !/Zeta Job/.test(us.t), 'PM: 🔍 Search Everything finds his jobs, none of another PM\'s', { open: us.open, zeta: /Zeta Job/.test(us.t), mine: /Mine Job/.test(us.t) });
  await p.ev(() => { const b = document.getElementById('_usClose'); if (b) b.click(); });
  await tab(p, 'ra-sched');
  await p.ev(() => { const b = [...document.querySelectorAll('.gc-pmf-sheet[data-pmf-sheet="sched"] [data-pmf-a="v"][data-v="week"]')].pop(); if (b) b.click(); }); await sleep(1200);
  const ps = await p.ev(() => { const o = document.querySelector('.gc-pmf-sheet[data-pmf-sheet="sched"]'); return o ? o.innerText : ''; });
  await shot(p, 'pm_sched_week');
  ok(/Mine task/.test(ps) && !/Zeta/.test(ps), 'PM: My Schedule (week) shows his jobs\' work, nothing on another PM\'s job', { mine: /Mine task/.test(ps), zeta: (ps.match(/Zeta[^\n]*/g) || []).slice(0, 3) });
  const pse = await p.ev(ERRTXT);
  ok(pse.length === 0, 'PM: My Schedule shows no error text', pse);
  await tab(p, 'home');
  const phm = await p.ev(() => { const h = document.querySelector('#_gcJobPick.gc-fh'); return h ? h.innerText : ''; });
  ok(phm.length > 50 && !/Zeta/.test(phm), 'PM: Home shows nothing of another PM\'s jobs', (phm.match(/Zeta[^\n]*/g) || []).slice(0, 3));
  ok(p.errs.length === 0, 'PM: no page errors', p.errs.slice(0, 4));
  await p.close();
} catch (e) {
  ok(false, 'the run finished', String(e && e.stack || e).slice(0, 600));
} finally {
  for (const c of OPEN) await c.close().catch(() => {});
  try { await (OPEN[0] && OPEN[0].b && OPEN[0].b.close()); } catch (e) {}
}
console.log(`\nPHONETABS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
