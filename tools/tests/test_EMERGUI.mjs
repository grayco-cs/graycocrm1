// test_EMERGUI.mjs — patch PMTEXTONLY, the emergency chain on the page (tools/emergency_ui.js), offline browser harness, made-up data.
// Coordinator 12/19 (screenshot review), each written as a failing check first:
//   3. the lead page at 1280 px: the 🚨 emergency section sits at the TOP of the drawer (only "What they said" may sit above it)
//      while a chain is running or the ⚠ Possible emergency badge is on;
//   4. while a chain is running, the "Nobody has this lead yet" box is hidden (Admin never sees two boxes that disagree);
//      it still shows on an ordinary unassigned lead;
//   5. the phone (390 px): Admin and Office reach the On call toggles from ☰ More → 📟 On call, and a tick saves.
// usage: node tools/tests/test_EMERGUI.mjs <repo>
import path from 'path'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const H = await import(pathToFileURL(path.join(WT, 'tools/tests/lib/wN/harness_N.mjs')).href);
const EL = require(path.join(WT, 'netlify/functions/_lib/emergladder.js'));
let pass = 0, fail = 0;
const ok = (c, msg, info) => { if (c) { pass++; console.log('  ok   ' + msg); } else { fail++; console.log('  FAIL ' + msg + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };

const byName = n => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === n);
const ADMIN = byName('Wesley Johnson'), ADMIN2 = byName('Nick Gray'), OFFICE = byName('Office Demo'), PM = byName('Demo PM'), CREW = byName('Demo Crew'), MIT = byName('Demo Mit Tech');
const USERS = [
  { id: 'u-wesley', name: 'Wesley Johnson', email: ADMIN, role: 'Admin', title: 'Owner 1', active: true },
  { id: 'u-nick', name: 'Nick Gray', email: ADMIN2, role: 'Admin', title: 'Owner 2', active: true },
  { id: 'u-office', name: 'Office Demo', email: OFFICE, role: 'Office', active: true },
  { id: 'u-pm', name: 'Demo PM', email: PM, role: 'Project Manager', title: 'Senior Insurance PM', active: true },
  { id: 'u-mit', name: 'Demo Mit Tech', email: MIT, role: 'Project Manager', title: 'Mitigation Manager', active: true },
  { id: 'u-crew', name: 'Demo Crew', email: CREW, role: 'Field', title: 'Foreman', active: true }];
const now = Date.now(), iso = ms => new Date(ms).toISOString(), M = 60e3;
const lead = (id, nm, extra) => Object.assign({ id, inboxId: 'LI-' + id, name: 'Water damage — ' + nm, contactName: nm, phone: '(901) 555-01' + id.slice(-2), source: 'Website', stage: 'New Lead', leadKind: 'Insurance', createdAt: iso(now - 40 * M), address: '12 Sample St, Bartlett' }, extra || {});
const LEADS = [lead('EM01', 'Yara Sample'), lead('EM03', 'Rhea Sample'), lead('EM05', 'Pat Sample', { name: 'Roof leak — Pat Sample' }), lead('EM06', 'Gus Sample')];
const full = e => { const u = USERS.find(x => x.email === e); return u ? u.name : ''; };
const rec = { water: true, kind: 'water', vetted: 'verified', texted: { [MIT]: { at: iso(now - 14 * M) }, [PM]: { at: iso(now - 4 * M) } }, seen: { [MIT]: iso(now - 12 * M) }, acked: {},
  steps: { mit: { at: iso(now - 14 * M), ppl: { [MIT]: { textAt: iso(now - 14 * M), c1: { state: 'done', at: iso(now - 12 * M), result: 'no-answer' }, c2: { state: 'done', at: iso(now - 10 * M), result: 'no-answer' } } } }, ins: { at: iso(now - 4 * M), ppl: { [PM]: { textAt: iso(now - 4 * M) } } } } };
const VER = { name: 'Office Demo', role: 'office', note: 'Spoke to homeowner — water running from the ceiling now' };
const POSTS = [];
H.onFn('bid-inbox', ({ query, method, A, body }) => {
  if (!query.emerg) return { ok: true, items: [] };
  const me = A.me;
  if (method !== 'GET') { POSTS.push(Object.assign({ me }, typeof body === 'string' ? JSON.parse(body || '{}') : body || {})); return { ok: true, on: true }; }
  if (query.oncall) return { ok: true, canEdit: me === ADMIN || me === OFFICE, admin: me === ADMIN, cfg: me === ADMIN ? { lsaScreen: false, tpas: [] } : undefined, stats: me === ADMIN ? { screened: 0, false: 0, rate: null } : undefined,
    people: USERS.map(u => ({ email: u.email, name: u.name, role: u.title || u.role, on: u.email === CREW })) };
  const id = String(query.id || '').replace(/^LEADIN-/, 'LI-'), role = me === ADMIN ? 'admin' : me === OFFICE ? 'office' : '';
  const base = { ok: true, possible: false, vetted: { ok: false }, verified: null, screen: null, canVerify: !!role, canStop: me === ADMIN, chain: null };
  if (id === 'LI-EM01') return Object.assign(base, { possible: true });
  if (id === 'LI-EM03') return Object.assign(base, { verified: VER, vetted: { ok: true, how: 'verified' }, chain: { running: true, endWhy: '', how: 'verified', onIt: false, timeline: EL.timeline(rec, full) } });
  if (id === 'LI-EM06') return Object.assign(base, { verified: VER, vetted: { ok: true, how: 'verified' }, chain: { running: false, endWhy: 'stopped', how: 'verified', onIt: false, timeline: EL.timeline(rec, full) } });
  return base;
});
function seed(){ H.resetCloud(); H.cset('users', USERS); H.cset('leads', LEADS); H.cset('projects', []); }
async function open(who, mobile){
  seed();
  const A = await H.computer('EMUI-' + H.ACCOUNTS[who].name.split(' ')[0] + (mobile ? '-390' : '-1280'), { build: WT, mobile, viewport: mobile ? undefined : { width: 1280, height: 900 } }); A.me = who;
  ok(await H.signIn(A, who, 30000), 'signed in: ' + H.ACCOUNTS[who].name + (mobile ? ' (phone)' : ''));
  await H.waitFor(A, () => window._gcLeadsHub && (window._crm.leads || []).length >= 4, null, 60000);
  return A;
}
async function openLead(A, id){
  await A.ev(() => window._setView('leads')); await H.sleep(1200);
  await A.ev(i => window._gcLeadsHub.open(i), id);
  await H.waitFor(A, () => !!document.querySelector('#gcl-drawer #gcem-sec') || !!document.querySelector('#gcl-drawer #gclq-sec'), null, 15000);
  await H.sleep(2500);   /* let every drawer part settle (they draw on their own observers) */
}
/* where the emergency section is: what sits above it in the drawer, and how far down the open drawer it starts */
const where = A => A.ev(() => {
  const d = document.getElementById('gcl-drawer'), x = d && d.querySelector('#gcem-sec'); if (!x) return null;
  /* never scroll here: a scroll marks the page "busy" and the page's own watchers wait */
  const kids = [...d.children], i = kids.indexOf(x), above = kids.slice(0, i).filter(k => k.getClientRects().length).map(k => k.id || ('.' + String(k.className).split(' ')[0]));
  return { above, top: Math.round(x.getBoundingClientRect().top - d.getBoundingClientRect().top + d.scrollTop), vh: innerHeight };
});
const SAID = /^(gc-lead-said|gc-call-rec|gc-lsa-dispute)$/;
/* the page's observer governors run page parts 0.25–3 s late: wait (up to 12 s) for the settled answer, then read it once more */
async function settle(A, read, good, ms){ const t0 = Date.now(); let v; while (Date.now() - t0 < (ms || 12000)) { v = await read(A); if (good(v)) { await H.sleep(1500); return read(A); } await H.sleep(400); } return v; }
const atTop = w => !!(w && w.above.every(k => SAID.test(k)) && w.top < 0.4 * w.vh);
/* leadqueue's own box is drawn by a page watcher the governors may hold for many seconds: draw it now (as that watcher would), then
   look — what is under test is what OUR part does with it (hidden while a chain runs, left alone otherwise) */
const lqNow = async A => { await A.ev(() => { try { window._gcLeadQueue && window._gcLeadQueue.drawer(); } catch (e) {} }); await H.sleep(400); return lqShown(A); };
const lqShown = A => A.ev(() => { const b = document.querySelector('#gcl-drawer #gclq-sec'); return !!(b && b.getClientRects().length && getComputedStyle(b).display !== 'none'); });

(async () => {
  console.log('3 + 4. the lead page at 1280 px (Admin)');
  let A = await open(ADMIN, false);
  await openLead(A, 'EM03');
  let w = await settle(A, where, atTop);
  ok(w && w.above.every(k => SAID.test(k)) && w.top < 0.4 * w.vh, '3. a running chain: 🚨 the emergency section is at the top of the drawer (only "What they said" above it)', w);
  ok(!(await settle(A, lqNow, v => !v)), '4. a running chain: the "Nobody has this lead yet" box is hidden (one box, not two that disagree)');
  ok(await A.ev(() => /chain|assign/i.test((document.querySelector('#gcem-sec') || {}).textContent || '')), '4. …the emergency box itself says it (chain running)');
  await A.ev(() => window._gcLeadsHub.close && window._gcLeadsHub.close()); await H.sleep(600);
  await openLead(A, 'EM01');
  w = await settle(A, where, atTop);
  ok(w && w.above.every(k => SAID.test(k)) && w.top < 0.4 * w.vh, '3. ⚠ Possible emergency: the section is at the top of the drawer too', w);
  ok(await settle(A, lqNow, v => v, 25000), '4. a possible emergency (no chain): the "Nobody has this lead yet" box still shows');
  await A.ev(() => window._gcLeadsHub.close && window._gcLeadsHub.close()); await H.sleep(600);
  await openLead(A, 'EM05');
  ok(await settle(A, lqNow, v => v, 25000) && !(await A.ev(() => !!document.querySelector('#gcl-drawer #gcem-sec'))), '4. an ordinary unassigned lead: "Nobody has this lead yet" shows, no emergency section', await A.ev(() => { const d = document.getElementById('gcl-drawer'); return d ? [...d.children].map(c => (c.id || ('.' + String(c.className).split(' ')[0])) + (c.getAttribute('data-lead') ? '[' + c.getAttribute('data-lead') + ']' : '') + ':' + c.getClientRects().length + (c.style.display === 'none' ? ':hid' : '')).slice(0, 10) : null; }));
  await A.ev(() => window._gcLeadsHub.close && window._gcLeadsHub.close()); await H.sleep(600);
  await openLead(A, 'EM06');
  { const t = (await H.waitFor(A, () => { const x = document.querySelector('#gcl-drawer #gcem-sec'); return x && /Emergency chain/.test(x.textContent) ? x.textContent : null; }, null, 15000)) || '';
    ok(/Emergency chain — ended/.test(t) && !/starts within 2 minutes|Possible emergency|Nobody is assigned yet/.test(t) && await settle(A, lqNow, v => v, 25000), '4. an ENDED chain: "ended", no "starts within 2 minutes", and the "Nobody has this lead yet" box is back', t.slice(0, 200)); }
  ok(!A.errs.length && !A.dialogs.length, 'no page errors, no dialogs (Admin 1280)', { e: A.errs.slice(0, 3), d: A.dialogs.length });
  await A.close();

  console.log('5. the phone (390 px): ☰ More → 📟 On call → the toggles');
  for (const who of [ADMIN, OFFICE]) {
    const nm = H.ACCOUNTS[who].name;
    A = await open(who, true);
    if (who === ADMIN) {   /* 3 on the phone: the section shows, under only the phone's ‹ Back bar and "What they said" — and stays there */
      await openLead(A, 'EM03');
      const rd = A2 => A2.ev(() => { const d = document.getElementById('gcl-drawer'), x = d && d.querySelector('#gcem-sec'); if (!x || !x.getClientRects().length) return null;
        const kids = [...d.children]; return kids.slice(0, kids.indexOf(x)).filter(k => k.getClientRects().length).map(k => k.id || ('.' + String(k.className).split(' ')[0])); });
      const topPh = a => !!(a && a.every(k => SAID.test(k) || k === '.gc-pu-bar'));
      const ph = [await settle(A, rd, topPh, 15000)]; for (let k = 0; k < 2; k++) { await H.sleep(1500); ph.push(await rd(A)); }
      ok(ph.every(a => a && a.every(k => SAID.test(k) || k === '.gc-pu-bar')) && ph.every(a => JSON.stringify(a) === JSON.stringify(ph[0])), '3. the phone (390): a running chain — the 🚨 section is at the top (under the ‹ Back bar), steady', ph);
      ok(!A.errs.length && !A.dialogs.length, 'no page errors, no dialogs (Admin phone lead page)', { e: A.errs.slice(0, 3), d: A.dialogs.length });
      await A.close(); A = await open(who, true);   /* ☰ More from a fresh phone home (the lead page sits over the tabs) */
    }
    await H.waitFor(A, () => [...document.querySelectorAll('button')].some(b => b.getClientRects().length && /☰\s*More/.test(b.textContent) && !b.closest('#gc-mobile-bottom-nav')), null, 30000);
    await H.sleep(3000);   /* the phone home finishes drawing */
    const row = await H.waitFor(A, () => { const sh = [...document.querySelectorAll('.gc-fh-sheet')].find(o => /☰ More/.test((o.querySelector('h3') || {}).textContent || ''));
      if (!sh) { if (Date.now() - (window.__emuiMoreAt || 0) < 3000) return null; window.__emuiMoreAt = Date.now();   /* one tap per 3 s: a second tap would close it */
        const b = [...document.querySelectorAll('button')].filter(b => b.getClientRects().length && /☰\s*More/.test(b.textContent) && !b.closest('#gc-mobile-bottom-nav')).pop(); if (b) b.click(); return null; }
      const r = [...sh.querySelectorAll('button')].find(b => /On call/.test(b.textContent)); return r ? r.textContent.trim().replace(/\s+/g, ' ') : null; }, null, 15000);
    ok(!!row, '5. ' + nm + ': ☰ More has a 📟 On call row', row);
    await A.ev(() => { const sh = [...document.querySelectorAll('.gc-fh-sheet')].find(o => /☰ More/.test((o.querySelector('h3') || {}).textContent || '')); const r = sh && [...sh.querySelectorAll('button')].find(b => /On call/.test(b.textContent)); if (r) r.click(); });
    const tg = await H.waitFor(A, () => { const b = [...document.querySelectorAll('[data-gcem-oncall]')].find(x => x.getClientRects().length); if (!b) return null; const c = b.querySelector('[data-gcem-oc]'); if (!c) return null;
      c.scrollIntoView({ block: 'center' }); const r = c.getBoundingClientRect(); return { n: b.querySelectorAll('[data-gcem-oc]').length, inView: r.top >= 0 && r.bottom <= innerHeight && r.width > 0, enabled: !c.disabled }; }, null, 20000);
    ok(tg && tg.n === USERS.length && tg.inView && tg.enabled, '5. ' + nm + ': …it opens the 🚨 Emergency chain On call toggles on the phone, on screen and editable', tg);
    const n0 = POSTS.length;
    await A.ev(e => { const c = [...document.querySelectorAll('[data-gcem-oncall] [data-gcem-oc]')].find(x => x.getClientRects().length && x.getAttribute('data-gcem-oc') === e); if (c) c.click(); }, MIT);
    const saved = await H.waitFor(A, n => POSTS.length > n, n0, 8000).catch(() => false);
    ok(!!saved || POSTS.length > n0, '5. ' + nm + ': ticking a person saves it (op oncall)', POSTS.slice(n0));
    ok(POSTS.slice(n0).some(p => p.op === 'oncall' && p.email === MIT && p.on === true && p.me === who), '5. ' + nm + ': …for that person, by the signed-in staff member', POSTS.slice(n0));
    if (process.env.GC_SHOTS) await A.page().screenshot({ path: path.join(process.env.GC_SHOTS, '4-oncall-phone-' + (who === ADMIN ? 'admin' : 'office') + '-390.png') }).catch(() => {});   /* optional: GC_SHOTS=<folder> */
    ok(!A.errs.length && !A.dialogs.length, 'no page errors, no dialogs (' + nm + ' phone)', { e: A.errs.slice(0, 3), d: A.dialogs.length });
    await A.close();
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack); process.exit(1); });
