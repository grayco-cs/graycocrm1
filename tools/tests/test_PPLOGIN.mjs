// test_PPLOGIN.mjs <build-dir> [shot-dir] — patch PPLOGIN, the CRM page (browser, offline harness): plan-room logins entered in the CRM.
//   1. ⚙ Admin settings → 📐 Plan rooms (an Owner): the plan rooms with their login state ("✅ Login saved · pp…@example.test · saved 12/8
//      by Office Manager"), the Netlify-variable table of PLANPICK is gone; Test sign-in; ＋ Add a plan room → Save sends the login once;
//      the boxes are emptied; Remove needs a second tap (no popup)
//   2. Leads → "📐 Plan rooms": the same list inline under the Leads bar (not a popup); ✕ Close
//   3. a lead whose link is a plan room the CRM does not know → "＋ Add this plan room", filled in from the link; Save sends the lead too
//   4. an estimator: "📐 Ask the office to add it" only (no Save / Change / Remove / Test)
//   5. the password is nowhere in the page afterwards (inputs, the list's state, local / session storage); no popups; no page errors;
//      phone width (390 px): no sideways scrolling
// The server is a fake bid-inbox ?planpick=1 here (its own tests: test_PPLOGIN_fn.mjs). Made-up logins only.
import path from 'path'; import fs from 'fs';
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const PASS = 'Ui-Pp-S3cret-q9', USER = 'ui-pp@example.test';
const { computer, signIn, sleep, cset, resetCloud, onFn } = await import(process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs');
const at = new Date(Date.now() - 864e5).toISOString();
resetCloud();
cset('leads', [{ id: 'LPP1', name: 'Acme Clinic Reroof', type: 'Commercial Reno', leadKind: 'Commercial', stage: 'New Lead', source: 'Plan room', plansLinks: [{ url: 'https://bid.acme-repro.test/p/77', label: 'Plans' }], createdAt: at, updatedAt: at }]);
const OWNER = 'wjohnson@grayco-cs.com';
const SITES = () => [
  { key: 'MR', name: 'MR Plan Room (Memphis Reprographics)', login: 'https://www.mrplanroom.com/auth/login', set: true, src: 'crm', saved: true, userMask: 'pp…@example.test', savedAt: '2026-12-08T15:00:00Z', savedBy: 'Office Manager', test: { state: 'ok', msg: '✓', at: '2026-12-08T15:01:00Z' }, userVar: 'PLANROOM_MR_USER', passVar: 'PLANROOM_MR_PASS' },
  { key: 'A2H', name: 'A2H Plan Room', login: 'https://www.a2hplanroom.com/auth/login', set: false, src: '', userVar: 'PLANROOM_A2H_USER', passVar: 'PLANROOM_A2H_PASS' },
  { key: 'RKA', name: 'RKA Plan Room', login: 'https://www.rkaplanroom.build/auth/login', set: true, src: 'env', userVar: 'PLANROOM_RKA_USER', passVar: 'PLANROOM_RKA_PASS' },
  { key: 'BARGE', name: 'Barge Design plan room', login: 'https://bidding.bargedesign.com/auth/login', set: false, src: '', userVar: 'PLANROOM_BARGE_USER', passVar: 'PLANROOM_BARGE_PASS' }];
const POSTS = []; let ROLE = 'owner';
const GONE = {}, READY = [{ id: 'LI-rdyui', state: 'open', mode: 'post', title: '📢 Ready to post: Lakeside Clinic Reroof — 3 plans, 1 spec', leadTitle: 'Lakeside Clinic Reroof', leadId: 'LPP1', jobId: '', bidDue: '2026-12-28T14:00',
  counts: { plans: 3, specs: 1, addenda: 0 }, files: [], body: {}, updatedAt: new Date().toISOString(), canPost: true },
  { id: 'LI-rdyui2', state: 'open', mode: 'post', title: '📢 Ready to post: Harbor Depot — 1 plan, 0 specs', leadTitle: 'Harbor Depot', leadId: 'LPP2', jobId: '', bidDue: '', counts: { plans: 1, specs: 0, addenda: 0 }, files: [], body: {}, updatedAt: new Date().toISOString(), canPost: true }];
const CAN = () => ROLE === 'owner' ? { add: true, change: true, test: true, request: false } : { add: false, change: false, test: false, request: true };
onFn('bid-inbox', async ({ query, body, method }) => {
  if (!query.planpick) return { ok: true, items: [], lite: true, leads: [] };
  if (method === 'GET') {
    if (query.ready) return { ok: true, drafts: READY.filter(d => !GONE[d.id]) };
    if (query.admin) return { ok: true, sites: SITES(), can: CAN(), log: ROLE === 'owner' ? [{ at: '2026-12-08T15:00:00Z', op: 'added', key: 'MR', by: 'Office Manager' }] : [], notes: [], questions: [], leads: [] };
    return { ok: true, id: query.id, files: [], hidden: 0, listed: [], status: null, site: null, canCheck: ROLE === 'owner', notes: [], can: CAN(), addRoom: { known: false, key: '', name: 'bid.acme-repro.test plan room', login: 'https://bid.acme-repro.test/', host: 'bid.acme-repro.test' } };
  }
  POSTS.push(JSON.parse(JSON.stringify(body)));
  if (body.op === 'login.test') return { ok: true, key: body.key, state: 'badlogin', msg: 'MR Plan Room did not accept the sign-in — check the login and password.' };
  if (body.op === 'login.save') return { ok: true, key: body.key || 'ACME', was: 'added', site: { key: 'ACME', set: true, src: 'crm' }, pickup: { leads: 2, started: 2 } };
  if (body.op === 'login.remove') return { ok: true, key: body.key };
  if (body.op === 'room.request') return { ok: true, asked: true };
  if (body.op === 'ready.post') { GONE[body.id] = 1; return { ok: true, mode: 'post', jobId: 'j_ui1', created: true, files: 4 }; }
  if (body.op === 'ready.dismiss') { GONE[body.id] = 1; return { ok: true }; }
  return { ok: true };
});
const wait = async (c, f, arg, ms = 20000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await c.ev(f, arg).catch(() => null); if (v) return v; await sleep(300); } return v; };
const typeIn = async (C, sel, v) => { await C.page().fill(sel, v); };
const noPass = C => C.ev(p => { const inp = [].slice.call(document.querySelectorAll('input')).some(i => String(i.value).indexOf(p) >= 0);
  let st = ''; try { st = JSON.stringify(window._gcPPLogin._ui) + JSON.stringify(window._gcPPLogin._list); } catch (e) {}
  let ls = ''; try { for (let i = 0; i < localStorage.length; i++) ls += localStorage.getItem(localStorage.key(i)); for (let i = 0; i < sessionStorage.length; i++) ls += sessionStorage.getItem(sessionStorage.key(i)); } catch (e) {}
  return !inp && st.indexOf(p) < 0 && ls.indexOf(p) < 0 && document.documentElement.outerHTML.indexOf(p) < 0; }, PASS);

/* 1. ⚙ Admin settings → 📐 Plan rooms */
const C = await computer(OWNER, { build: BUILD });
await signIn(C, OWNER, 15000); await sleep(5000);
await C.ev(() => { try { window._setView('admin'); } catch (e) {} }); await sleep(1500);
await wait(C, () => document.querySelector('[data-adm-sec="planpick"]'), null, 30000);
await C.ev(() => document.querySelector('[data-adm-sec="planpick"]').click());
const adm = await wait(C, () => { const x = document.getElementById('gcppl-adm'); return x && x.querySelector('[data-gcppl-site="MR"]') ? { txt: x.textContent, tbl: (function(){ const r = document.querySelector('tr[data-ppsite]'); return r ? r.closest('table').style.display : 'none'; })() } : null; }, null, 40000);
ok('1a ⚙ Admin settings → 📐 Plan rooms: MR, A2H, RKA, Barge with their login state; "✅ Login saved · pp…@example.test · saved 12/8 by Office Manager"', !!adm && /MR Plan Room/.test(adm.txt) && /A2H Plan Room/.test(adm.txt) && /RKA Plan Room/.test(adm.txt) && /Barge/.test(adm.txt) && /Login saved · pp…@example\.test · saved 12\/8 by Office Manager/.test(adm.txt), adm);
ok('1b the Netlify-variable table of PLANPICK is hidden; RKA shows "Login on Netlify" (the fallback)', !!adm && adm.tbl === 'none' && /Login on Netlify/.test(adm.txt), adm && adm.tbl);
await C.ev(() => document.querySelector('#gcppl-adm [data-gcppl="test"][data-key="MR"]').click());
await wait(C, () => true, null, 300); await sleep(800);
ok('1c Test sign-in sends op login.test for MR (no password from the page)', POSTS.some(p => p.op === 'login.test' && p.key === 'MR' && !('pass' in p)), POSTS);
await C.ev(() => document.querySelector('#gcppl-adm [data-gcppl="open"][data-id="adm:new"]').click());
await wait(C, () => document.querySelector('#gcppl-adm form [name="url"]'));
await typeIn(C, '#gcppl-adm form [name="name"]', 'Acme Repro plan room'); await typeIn(C, '#gcppl-adm form [name="url"]', 'https://plans.acme-repro.test/login');
await typeIn(C, '#gcppl-adm form [name="user"]', USER); await typeIn(C, '#gcppl-adm form [name="pass"]', PASS);
const pw = await C.ev(() => { const i = document.querySelector('#gcppl-adm form [name="pass"]'); return i.type + '|' + i.autocomplete; });
ok('1d ＋ Add a plan room: name, sign-in page, login, password (a password box, not remembered by the browser)', pw === 'password|new-password', pw);
await C.ev(() => document.querySelector('#gcppl-adm [data-gcppl="save"]').click());
const sv = await wait(C, (p) => true, null, 300); await sleep(1200);
const sp = POSTS.find(p => p.op === 'login.save');
ok('1e Save sends op login.save once with the name, the sign-in page, the login and the password', !!sp && sp.name === 'Acme Repro plan room' && sp.url === 'https://plans.acme-repro.test/login' && sp.user === USER && sp.pass === PASS && POSTS.filter(p => p.op === 'login.save').length === 1, sp && Object.keys(sp));
ok('1f afterwards the password is nowhere in the page (inputs emptied, not kept, not in local / session storage)', await noPass(C));
await C.ev(() => document.querySelector('#gcppl-adm [data-gcppl="remove"][data-key="MR"]').click()); await sleep(300);
const armed = await C.ev(() => (document.querySelector('#gcppl-adm [data-gcppl="remove"][data-key="MR"]') || {}).textContent);
ok('1g Remove asks for a second tap on the button itself (no popup) — nothing sent yet', /Tap again/.test(armed || '') && !POSTS.some(p => p.op === 'login.remove'), armed);
await C.ev(() => document.querySelector('#gcppl-adm [data-gcppl="remove"][data-key="MR"]').click()); await sleep(800);
ok('1h the second tap removes it (op login.remove MR)', POSTS.some(p => p.op === 'login.remove' && p.key === 'MR'));
if (SHOTS) { await C.ev(() => document.getElementById('gcppl-adm').scrollIntoView({ block: 'start' })); await sleep(300); await C.page().screenshot({ path: SHOTS + '/pplogin_admin.png' }); }

/* 2. Leads → 📐 Plan rooms */
await C.ev(() => { try { window._setView('leads'); } catch (e) {} }); await sleep(1500);
const btn = await wait(C, () => { const b = document.querySelector('#gc-leads-hub .gclu-top [data-gcppl-leads]'); return b ? b.textContent : null; });
ok('2a the Leads bar has "📐 Plan rooms"', /📐 Plan rooms/.test(btn || ''), btn);
await C.ev(() => document.querySelector('[data-gcppl-leads]').click());
const lp = await wait(C, () => { const p = document.getElementById('gcppl-leads'); if (!p || !p.querySelector('[data-gcppl-site="A2H"]')) return null; const cs = getComputedStyle(p); const top = document.querySelector('#gc-leads-hub .gclu-top'); return { pos: cs.position, after: p.previousElementSibling === top, txt: p.textContent }; });
ok('2b it opens the same plan room list inline under the Leads bar (not a popup), with ＋ Add a plan room', !!lp && lp.pos !== 'fixed' && lp.pos !== 'absolute' && lp.after && /＋ Add a plan room/.test(lp.txt) && /A2H Plan Room/.test(lp.txt), lp);
if (SHOTS) await C.page().screenshot({ path: SHOTS + '/pplogin_leads.png' });
await C.ev(() => document.querySelector('#gcppl-leads [data-gcppl-close]').click()); await sleep(1500);
ok('2c ✕ Close closes it', await C.ev(() => !document.getElementById('gcppl-leads')));

/* 3. a lead with a plan room the CRM does not know */
await C.ev(() => window._gcLeadsHub.open('LPP1'));
const lc = await wait(C, () => { const x = document.getElementById('gcppl-lead'); return x && /＋ Add this plan room/.test(x.textContent) ? x.textContent : null; }, null, 30000);
ok('3a the lead\'s 📐 Plans: "＋ Add this plan room" (a plan room new to the CRM)', !!lc, lc);
await C.ev(() => document.querySelector('#gcppl-lead [data-gcppl="open"]').click());
const pre = await wait(C, () => { const f = document.querySelector('#gcppl-lead form'); return f ? { name: f.querySelector('[name="name"]').value, url: f.querySelector('[name="url"]').value } : null; });
ok('3b the form is filled in from the link: "bid.acme-repro.test plan room", https://bid.acme-repro.test/', !!pre && pre.name === 'bid.acme-repro.test plan room' && pre.url === 'https://bid.acme-repro.test/', pre);
await typeIn(C, '#gcppl-lead form [name="url"]', 'https://plans.acme-repro.test/login'); await typeIn(C, '#gcppl-lead form [name="user"]', USER); await typeIn(C, '#gcppl-lead form [name="pass"]', PASS);
const n3 = POSTS.length;
await C.ev(() => document.querySelector('#gcppl-lead [data-gcppl="save"]').click());
for (let i = 0; i < 40 && !POSTS.slice(n3).some(p => p.op === 'login.save'); i++) await sleep(250);   /* a busy machine: wait for the save, not a fixed time */
await sleep(800);
const sp3 = POSTS.slice(n3).find(p => p.op === 'login.save');
ok('3c Save sends the plan room with the lead (its id and link) so its plans are fetched right away', !!sp3 && sp3.leadId === 'LPP1' && sp3.leadUrl === 'https://bid.acme-repro.test/p/77' && sp3.url === 'https://plans.acme-repro.test/login' && !sp3.key, sp3 && Object.assign({}, sp3, { pass: '…' }));
ok('3d the password is nowhere in the page afterwards', await noPass(C));
const W1 = await C.page().evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
ok('3e no popups were used (no alert / confirm / prompt); no page errors', C.dialogs.length === 0 && C.errs.length === 0, { d: C.dialogs, e: C.errs.slice(0, 3) });
await C.close();

/* 5. ✅ Approvals: "📢 Ready to post" rows (🏗 Bid portal) — 📢 Post / ✕ Not for portal, no popup */
{
  const A = await computer(OWNER, { build: BUILD });
  await signIn(A, OWNER, 15000); await sleep(5000);
  await A.ev(() => { try { window._gcPPLogin.readyLoad(); } catch (e) {} }); await sleep(1500);
  const rows = await wait(A, () => { const r = window._gcPPLogin && window._gcPPLogin.readyRows(); return r && r.length ? r.map(x => ({ key: x.key, src: x.src, title: x.title, a: x.approve && x.approve.l, e: x.edit && x.edit.l, d: x.doc && x.doc.l })) : null; });
  ok('5a the drafts are ✅ Approvals rows under 🏗 Bid portal: "📢 Ready to post: Lakeside Clinic Reroof — 3 plans, 1 spec" with 📢 Post / ✏️ Review / ✕ Not for portal', !!rows && rows.length === 2 && rows[0].src === 'bp' && rows[0].title === '📢 Ready to post: Lakeside Clinic Reroof — 3 plans, 1 spec' && rows[0].a === '📢 Post' && rows[0].e === '✏️ Review' && rows[0].d === '✕ Not for portal', rows);
  await A.ev(() => { try { window._setView('approvals'); } catch (e) {} }); await sleep(2500);
  const seen = await wait(A, () => /Ready to post: Lakeside Clinic Reroof/.test(document.body.innerText || '') ? true : null, null, 12000);
  ok('5b … shown on the ✅ Approvals page', !!seen);
  const n5 = POSTS.length;
  await A.ev(() => { const r = window._gcPPLogin.readyRows().find(x => /Lakeside/.test(x.title)); return r.approve.f(); }); await sleep(1500);
  await A.ev(() => { const r = window._gcPPLogin.readyRows().find(x => /Harbor/.test(x.title)); return r.doc.f(); }); await sleep(1500);
  const ops = POSTS.slice(n5).map(p => p.op + ':' + p.id);
  ok('5c 📢 Post sends ready.post; ✕ Not for portal sends ready.dismiss; both rows leave the list', ops.includes('ready.post:LI-rdyui') && ops.includes('ready.dismiss:LI-rdyui2') && (await A.ev(() => window._gcPPLogin.readyRows().length)) === 0, ops);
  ok('5d no popups, no page errors (Approvals)', A.dialogs.length === 0 && A.errs.length === 0, { d: A.dialogs, e: A.errs.slice(0, 3) });
  await A.close();
}

/* 4. an estimator (phone width) — the server's answer ("can") decides the buttons; the harness's estimator account has no Leads view,
      so the phone run signs in as the Owner while the fake server answers as it does for an estimator */
ROLE = 'est';
const M = await computer(OWNER, { build: BUILD, mobile: true });
await signIn(M, OWNER, 15000); await sleep(5000);
await M.ev(() => { try { window._setView('leads'); } catch (e) {} }); await sleep(1500);
await wait(M, () => document.querySelector('[data-gcppl-leads]'));
await M.ev(() => document.querySelector('[data-gcppl-leads]').click());
const el = await wait(M, () => { const p = document.getElementById('gcppl-leads'); return p && p.querySelector('[data-gcppl-site="A2H"]') ? { txt: p.textContent, save: !!p.querySelector('[data-gcppl="open"]'), rm: !!p.querySelector('[data-gcppl="remove"]'), test: !!p.querySelector('[data-gcppl="test"]'), ask: !!p.querySelector('[data-gcppl="openask"]') } : null; });
ok('4a an estimator sees the list with "📐 Ask the office to add it" only — no add / change / remove / Test', !!el && el.ask && !el.save && !el.rm && !el.test, el);
await M.ev(() => document.querySelector('#gcppl-leads [data-gcppl="openask"]').click());
await wait(M, () => document.querySelector('#gcppl-leads [data-gcppl="ask"]'));
await M.ev(() => document.querySelector('#gcppl-leads [data-gcppl="ask"]').click()); await sleep(1200);
ok('4b asking sends op room.request (a To-Do for the office / Owners)', POSTS.some(p => p.op === 'room.request' && /A2H/.test(p.siteName)), POSTS.filter(p => p.op === 'room.request'));
const wide = await M.ev(() => ({ sw: document.documentElement.scrollWidth, w: window.innerWidth, p: (function(){ const p = document.getElementById('gcppl-leads'); const r = p && p.getBoundingClientRect(); return r ? [r.left, r.right] : null; })() }));
ok('4c phone width (390 px): the panel fits, no sideways scrolling', wide.sw <= wide.w + 1 && wide.p && wide.p[0] >= -1 && wide.p[1] <= wide.w + 1, wide);
if (SHOTS) await M.page().screenshot({ path: SHOTS + '/pplogin_phone_estimator.png' });
ok('4d no popups, no page errors (estimator, phone)', M.dialogs.length === 0 && M.errs.length === 0, { d: M.dialogs, e: M.errs.slice(0, 3) });
await M.close();
const pass = R.filter(Boolean).length; console.log('\n' + pass + ' / ' + R.length + ' passed');
process.exit(pass === R.length ? 0 : 1);
