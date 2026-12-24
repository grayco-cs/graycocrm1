// test_MYAUTO.mjs <repo> [shot-dir] — MYAUTO (owner 12/17: "when new hires set up their profiles they click their own automation
// settings for everything first day of hire"). On the offline harness (made-up people only; nothing leaves this computer):
//   1. a NEW PM's first sign-in (desktop): the welcome carries ONE first-day step "⚙ My automations"; it opens one panel with
//      customer messages (main five + optional), 🤝 Trust / office may act for me, auto-invoicing (🔒 until Feb 1) and notifications /
//      quiet hours — every choice pre-filled with the company default, so "Looks good ✅" is one tap and saves the person's row
//   2. 👤 My Profile → ⚙ My automations opens it again; a change is saved; job > PM default > company decides a customer message
//   3. a second new PM on the phone: Skip for now → nothing saved and no reminder
//   4. role gates (never names): a new office hire gets no customer-message / invoicing section; an admin gets no first-day step
//   No alert / confirm / prompt anywhere (the harness records every dialog).
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_MYAUTO.mjs <repo> [shot-dir]
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const REPO = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || process.env.MYA_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/pmjan';
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(REPO, 'tools/tests/lib/wN/harness_N.mjs')).href);
const { sleep, cset, cget, waitFor } = H;

let NP = 0, NF = 0;
const FROM = +process.env.MYA_FROM || 1;
const J = v => { try { return JSON.stringify(v); } catch (e) { return String(v); } };
function ok(id, cond, what, why){ if (cond) NP++; else NF++; console.log((cond ? 'PASS' : 'FAIL') + ' ' + id.padEnd(5) + ' ' + what + (!cond && why ? '  — ' + String(why).slice(0, 700) : '')); }

const byId = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ADM = byId('u-wesley');
const PM1 = 'robin.newpm@grayco-cs.com', PM1N = 'Robin Newpm';
const PM2 = 'sam.newapm@grayco-cs.com', PM2N = 'Sam Newapm';
const OF1 = 'dana.newoffice@grayco-cs.com', OF1N = 'Dana Newoffice';
H.ACCOUNTS[PM1] = { id: 'u-robin', name: PM1N, role: 'staff' };
H.ACCOUNTS[PM2] = { id: 'u-sam', name: PM2N, role: 'staff' };
H.ACCOUNTS[OF1] = { id: 'u-dana', name: OF1N, role: 'staff' };
const rowKey = e => 'gc_myauto_' + e.toLowerCase().replace(/[^a-z0-9]/g, '_');
/* r267 CUSTMSG: the customer-message defaults live in ONE store (gc_kv gc_custmsg, through netlify/functions/cust-msg.js — tested in
   test_CUSTMSG_fn). Here the endpoint is answered with the same rules (custmsg-core.js decide / setOne) over the harness's store. */
const CMF = path.join(REPO, 'custmsg-core.js'), CM = fs.existsSync(CMF), CORE = CM ? createRequire(import.meta.url)(CMF) : null;
const cmStore = () => { let v = cget('gc_custmsg'); if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) { v = null; } return v && typeof v === 'object' ? v : {}; };
const cmPm = e => { const k = (cmStore().pm || {})[e.toLowerCase()]; return (k && k.kinds) || {}; };
function cmRoute(me, comp){
  const kinds = email => { const pr = CORE.pmOf(cmStore(), email); return CORE.KINDS.map(x => { const c = CORE.companyOn(x.k, k => !!comp[k]);
    return Object.assign({ k: x.k, label: x.label, group: x.group, company: c }, CORE.decide(x.k, { pm: pr, pmName: 'Me', company: c }), { pmDefault: typeof (pr.kinds || {})[x.k] === 'boolean' ? pr.kinds[x.k] : null }); }); };
  return async r => {
    const meth = r.request().method(), q = Object.fromEntries(new URL(r.request().url()).searchParams);
    const Jf = (st, b) => r.fulfill({ status: st, contentType: 'application/json', body: JSON.stringify(b) });
    if (meth === 'GET') { const em = (q.pm || me).toLowerCase(); if (em !== me.toLowerCase()) return Jf(403, { ok: false, error: 'Only an admin sees another person’s defaults.' }); return Jf(200, { ok: true, email: em, kinds: kinds(em), canEdit: true }); }
    const b = JSON.parse(r.request().postData() || '{}'); CM_POSTS.push(b);
    if (b.scope !== 'pm' || !CORE.canPm({ email: me }, b.email)) return Jf(403, { ok: false, error: 'You can change only your own defaults.' });
    cset('gc_custmsg', CORE.setOne(cmStore(), 'pm', b.email, b.kind, b.value, me)); return Jf(200, { ok: true, email: b.email, kinds: kinds(b.email), canEdit: true });
  };
}
const CM_POSTS = [];
const ago = d => new Date(Date.now() - d * 864e5).toISOString();

H.resetCloud();
cset('users', [{ id: 'u1', name: 'Alex Owner', email: ADM, role: 'Admin', payType: 'owner', active: true },
  { id: 'u5', name: PM1N, email: PM1, role: 'Project Manager', active: true, createdAt: ago(0) },
  { id: 'u6', name: PM2N, email: PM2, role: 'Assistant Project Manager', active: true, createdAt: ago(0) },
  { id: 'u7', name: OF1N, email: OF1, role: 'Office Manager', active: true, createdAt: ago(0) }]);
cset('leads', [{ id: 'LM1', name: 'Sample Roof Lead', client: 'Pat Sample', phone: '901-555-0111', address: '11 Sample St, Memphis, TN 38103', stage: 'New Lead', pm: PM1N, assignedTo: PM1N, createdAt: ago(1), updatedAt: ago(1) }]);
cset('projects', [{ id: 'PM1J', name: 'Sample Deck', client: 'Pat Sample', pm: PM1N, status: 'active', createdAt: ago(5), updatedAt: ago(5) }]);
['vendors', 'invs', 'timesheets', 'punch', 'projectDocs', 'expenses', 'schedule', 'customers', 'dailyLogs', 'subs', 'estimates'].forEach(k => cset(k, []));
cset('gc_automation_pause', { on: false });

const NOLINK = `document.addEventListener('click', e => { const a = e.target && e.target.closest && e.target.closest('a[href^="tel:"],a[href^="sms:"],a[href^="mailto:"]'); if (a) e.preventDefault(); }, true);`;
const NOWRONG = `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});});`;
const SEEN = () => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const PHONEUA = `(() => { try { Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => ${JSON.stringify(UA)}, configurable: true }); Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 5, configurable: true }); } catch (e) {} })()`;
const OPEN = [];
async function boot(who, email, o){
  o = o || {};
  const A = await H.computer(who, Object.assign({ build: REPO, init: [NOLINK, NOWRONG].concat(o.fresh ? [] : [SEEN]).concat(o.phone ? [PHONEUA] : []) }, o.phone ? { mobile: true, viewport: { width: 390, height: 844 } } : { viewport: { width: 1440, height: 900 } }));
  OPEN.push(A);
  const comp = {}; if (CM) await A.page().route('**/.netlify/functions/cust-msg**', cmRoute(email, comp));
  const okIn = await H.signIn(A, email, 30000);
  const ready = await waitFor(A, () => !!(window._setView && window._crm && (window._crm.users || []).length >= 4), null, 150000);
  if (CM) Object.assign(comp, await A.ev(keys => { const o = {}; keys.forEach(k => { o[k] = typeof window._gcAutoOn === 'function' ? !!window._gcAutoOn(k) : false; }); return o; }, CORE.KINDS.map(x => x.auto).filter(Boolean)));
  return { A, okIn, ready: !!ready };
}
const shot = async (A, n) => { try { await A.page().screenshot({ path: path.join(SHOTS, n) }); } catch (e) {} return n; };
const vis = `window.__vis = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';`;
const cloudRow = k => { let v = cget(k); if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) {} return v; };
async function cloudWait(k, f, ms){ const t0 = Date.now(); while (Date.now() - t0 < (ms || 30000)) { const v = cloudRow(k); if (v && f(v)) return v; await sleep(500); } return cloudRow(k) || null; }
/* the panel as the page shows it */
const panelState = A => A.ev(() => { if (!window.__vis) window.__vis = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'; const p = document.getElementById('gc-myauto'); if (!p || !__vis(p)) return null;
  const secs = [...p.querySelectorAll('[data-ma-sec]')].map(x => x.getAttribute('data-ma-sec'));
  const cust = {}; p.querySelectorAll('input[data-ma-cust]').forEach(i => { cust[i.getAttribute('data-ma-cust')] = i.checked; });
  const comp = {}; Object.keys(cust).forEach(k => { comp[k] = typeof window._gcAutoOn === 'function' ? !!window._gcAutoOn(k) : null; });
  const cm = {}; p.querySelectorAll('input[data-ma-cm]').forEach(i => { cm[i.getAttribute('data-ma-cm')] = { on: i.checked, comp: i.getAttribute('data-ma-comp') === '1' }; });
  const cmErr = p.querySelector('[data-ma-cmerr]') ? p.querySelector('[data-ma-cmerr]').innerText : '';
  const inv = p.querySelector('[data-ma-key="autoInvoice"]');
  return { secs, cust, comp, cm, cmErr, inv: inv ? { disabled: inv.disabled, checked: inv.checked } : null, text: p.innerText.replace(/\s+/g, ' ').slice(0, 4000),
    okBtn: !![...p.querySelectorAll('button')].find(b => /Looks good/.test(b.innerText)), skip: !!p.querySelector('[data-ma="skip"]'),
    trustBtn: !!p.querySelector('[data-ma="trust"]'), wide: Math.round(p.querySelector('[data-ma-box]') ? p.querySelector('[data-ma-box]').getBoundingClientRect().width : 0),
    sideways: document.documentElement.scrollWidth > window.innerWidth + 2, boxes: [...p.querySelectorAll('input[type=checkbox]')].filter(i => { const r = i.getBoundingClientRect(); const cs = getComputedStyle(i); return r.width >= 14 && cs.opacity !== '0' && cs.appearance !== 'none' && cs.webkitAppearance !== 'none'; }).length,
    restyled: !!document.querySelector('#gc-myauto .gc-pu-bar') || /Back/.test((p.firstElementChild && p.firstElementChild.innerText || '').slice(0, 20)),
    onTop: (() => { const e = document.elementFromPoint(window.innerWidth / 2, window.innerHeight - 40); return !!(e && e.closest && e.closest('#gc-myauto')); })(),
    nBoxes: p.querySelectorAll('input[type=checkbox]').length, fixed: getComputedStyle(p).position }; });

try {
  let A, okIn, ready;
  if (FROM <= 2) {   /* MYA_FROM=3 starts at step 3 (a rerun) */
  /* ── 1. the new PM's first sign-in (desktop) ── */
  console.log('\n1 · a new PM signs in for the first time (desktop)');
  ({ A, okIn, ready } = await boot('newpm', PM1, { fresh: true }));
  await A.ev(vis);
  ok('1.0', okIn && ready, 'the new PM signs in', J({ okIn, ready }));
  const wel = await waitFor(A, () => { const w = document.getElementById('_gcHelpWelcome'); if (w && w.hasAttribute('data-gc-welcome-folded')) w.click(); const b = w && w.querySelector('[data-ma="open"]'); return b ? { t: w.innerText.replace(/\s+/g, ' '), b: b.innerText.trim() } : null; }, null, 150000);
  await shot(A, 'myauto_desk_welcome.png');
  ok('1.1', !!wel && /My automations/.test(wel.b), 'the welcome carries the first-day step "⚙ My automations"', J(wel));
  await A.ev(() => { const b = document.querySelector('#_gcHelpWelcome [data-ma="open"]'); if (b) b.click(); });
  const p1 = await waitFor(A, () => !!document.getElementById('gc-myauto'), null, 15000).then(() => sleep(800)).then(() => panelState(A));
  await shot(A, 'myauto_desk_panel.png');
  ok('1.2', p1 && ['cust', 'trust', 'inv', 'notif'].every(s => p1.secs.includes(s)), 'one panel: customer messages, 🤝 Trust, auto-invoicing, notifications / quiet hours', J(p1 && p1.secs));
  const custKeys = p1 ? Object.keys(p1.cust) : [];
  ok('1.3', custKeys.length >= 7 && custKeys.every(k => p1.cust[k] === p1.comp[k]), 'every customer message is pre-filled with the company default (main five + optional)', J(p1 && { cust: p1.cust, comp: p1.comp }));
  if (CM) { const ck = p1 ? Object.keys(p1.cm) : [];
    ok('1.3c', ck.length >= 8 && ck.every(k => p1.cm[k].on === p1.cm[k].comp) && !['customer_welcome', 'appt_confirmations', 'thank_you_queue'].some(k => k in (p1 ? p1.cust : {})) && !p1.cmErr,
      'the customer messages custmsg knows come from ITS store (the same list as My Profile → 💬 My jobs’ customer messages), pre-filled with the company default; gc_myauto only for the rest', J(p1 && { cm: p1.cm, cust: Object.keys(p1.cust), err: p1.cmErr })); }
  ok('1.4', p1 && p1.inv && p1.inv.disabled === true && p1.inv.checked === false && /Feb(ruary)? 1/.test(p1.text), 'auto-invoicing is shown 🔒 off until Feb 1', J(p1 && { inv: p1.inv }));
  ok('1.5', p1 && /quiet/i.test(p1.text) && /office|admin/i.test(p1.text), 'quiet hours and "office / admins may act for me" are there', p1 && p1.text);
  ok('1.6', p1 && p1.okBtn && p1.skip, '"Looks good ✅" and "Skip for now"', J(p1));
  await A.ev(() => { const b = [...document.querySelectorAll('#gc-myauto button')].find(b => /Looks good/.test(b.innerText)); if (b) b.click(); });
  const row1 = await cloudWait(rowKey(PM1), v => v && v.done === true, 25000);
  ok('1.7', row1 && row1.done === true && row1.cust && Object.keys(row1.cust).length === 0 && row1.actForMe === true && row1.notif && row1.notif.quietFrom,
    'one tap "Looks good ✅" saves his own row (done, nothing different from the company)', J(row1));
  if (CM) ok('1.7c', row1 && row1.cmMoved && Object.keys(cmPm(PM1)).length === 0 && !CM_POSTS.length, 'nothing different → no PM default written to the custmsg store (the company decides)', J({ cm: cmPm(PM1), posts: CM_POSTS, moved: row1 && row1.cmMoved }));
  const gone = await A.ev(() => !document.getElementById('gc-myauto'));
  ok('1.8', gone && !A.dialogs.length, 'the panel closes; no alert / confirm / prompt', J(A.dialogs));

  /* ── 2. 👤 My Profile → ⚙ My automations; a change; job > PM default > company ── */
  console.log('\n2 · 👤 My Profile → ⚙ My automations');
  await A.ev(() => { const w = document.getElementById('_gcHelpWelcome'); if (w) { if (w.__close) w.__close(); else w.remove(); } window._setView('myprofile'); });
  const pb = await waitFor(A, () => { const b = document.querySelector('[data-ma-profile]'); return b && __vis(b) ? b.innerText.trim() : null; }, null, 20000);
  await shot(A, 'myauto_desk_profile.png');
  ok('2.1', !!pb && /My automations/.test(pb), '👤 My Profile shows "⚙ My automations"', J(pb));
  await A.ev(() => { const b = document.querySelector('[data-ma-profile]'); if (b) b.click(); });
  await waitFor(A, () => !!document.getElementById('gc-myauto'), null, 10000); await sleep(600);
  const chg = await A.ev(cmOn => { const i = document.querySelector(cmOn ? '#gc-myauto input[data-ma-cm="welcome"]' : '#gc-myauto input[data-ma-cust="customer_welcome"]'); if (!i) return null; const was = i.checked; i.click(); const b = document.querySelector('#gc-myauto [data-ma="ok"]'); const lbl = b && b.innerText.trim(); if (b) b.click(); return { was, lbl }; }, CM);
  if (CM) {
    const t2 = Date.now(); while (Date.now() - t2 < 20000 && typeof cmPm(PM1).welcome !== 'boolean') await sleep(400);
    const row2 = await cloudWait(rowKey(PM1), v => v && v.at && row1 && v.at !== row1.at, 15000);
    ok('2.2', chg && cmPm(PM1).welcome === !chg.was && /Save/.test(chg.lbl) && row2 && !('customer_welcome' in (row2.cust || {})),
      'a change ("Welcome" flipped) is saved as his PM default in the custmsg store (not in gc_myauto) — the button reads Save once something changed', J({ chg, cm: cmPm(PM1), row2 }));
  } else {
  const row2 = await cloudWait(rowKey(PM1), v => v && v.cust && v.cust.customer_welcome !== undefined, 20000);
  ok('2.2', chg && row2 && row2.cust.customer_welcome === !chg.was && /Save/.test(chg.lbl), 'a change ("Welcome text" flipped) is saved as his own default — the button reads Save once something changed', J({ chg, row2 }));
  }
  const res = await A.ev(([nm, was]) => { const M = window._gcMyAuto; if (!M) return null;
    return { r1: M.resolve(true, false, false), r2: M.resolve(undefined, false, true), r3: M.resolve(undefined, undefined, true), r4: M.resolve(null, true, false),
      mine: M.custOn({ id: 'X', pm: nm }, 'customer_welcome'), job: M.custOn({ id: 'Y', pm: nm, custMsgs: { customer_welcome: !!was } }, 'customer_welcome'),
      other: M.custOn({ id: 'Z', pm: 'Somebody Else' }, 'customer_welcome'), comp: !!window._gcAutoOn('customer_welcome') }; }, [PM1N, chg && chg.was]);
  ok('2.3', res && res.r1 === true && res.r2 === false && res.r3 === true && res.r4 === true && res.mine === !(chg && chg.was) && res.job === !!(chg && chg.was) && res.other === res.comp,
    'job > PM default > company decides a customer message', J(res));
  if (CM) {   /* a value saved in gc_myauto before r267 moves to the custmsg store once */
    const r0 = cloudRow(rowKey(PM1)), comp = await A.ev(() => !!window._gcAutoOn('appt_confirmations'));
    const old = Object.assign({}, r0, { cust: Object.assign({}, r0.cust, { appt_confirmations: !comp, weekly_update: true }) }); delete old.cmMoved;
    cset(rowKey(PM1), old);
    await A.page().reload(); await waitFor(A, () => !!(window._gcMyAuto && window._crm && (window._crm.users || []).length >= 4), null, 150000);
    await A.ev(() => window._gcMyAuto.open());
    const r5 = await cloudWait(rowKey(PM1), v => v && v.cmMoved, 25000);
    const pm5 = cmPm(PM1), sh = await waitFor(A, () => { const i = document.querySelector('#gc-myauto input[data-ma-cm="appt_confirm"]'); return i ? { on: i.checked } : null; }, null, 10000);
    ok('2.5', r5 && r5.cmMoved && pm5.appt_confirm === !comp && !('appt_confirmations' in (r5.cust || {})) && r5.cust.weekly_update === true && pm5.welcome === !(chg && chg.was) && sh && sh.on === !comp,
      'once: an old gc_myauto value (appointment confirmations) moves to the custmsg store and off the row; what custmsg does not cover (Friday update) stays; the panel shows the moved value', J({ pm5, cust: r5 && r5.cust, moved: r5 && r5.cmMoved, sh }));
    await A.ev(() => { const o = document.getElementById('gc-myauto'); if (o) o.remove(); });
  }
  ok('2.4', !A.dialogs.length, 'no alert / confirm / prompt', J(A.dialogs));
  try { await A.close(); } catch (e) {}

  }
  /* ── 3. a second new PM on the phone: Skip → one reminder on 📋 My day ── */
  console.log('\n3 · a new APM on the phone skips it');
  ({ A, okIn, ready } = await boot('newapm-phone', PM2, { fresh: true, phone: true }));
  await A.ev(vis);
  const welP = await waitFor(A, () => { const w = document.getElementById('_gcHelpWelcome'); if (w && w.hasAttribute('data-gc-welcome-folded')) w.click(); return !!document.querySelector('#_gcHelpWelcome [data-ma="open"]'); }, null, 150000) || await waitFor(A, () => !!document.querySelector('#_gcHelpWelcome [data-ma="open"]'), null, 150000);
  await shot(A, 'myauto_phone_welcome.png');
  const why3 = welP ? null : await A.ev(() => { const w = document.querySelectorAll('#_gcHelpWelcome'); const ls = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/welcom|myauto|tour|help/i.test(k)) ls[k] = String(localStorage.getItem(k)).slice(0, 30); } } catch (e) {}
    return { n: w.length, t: w[0] ? w[0].innerText.slice(0, 120) : '', st: window._gcMyAuto ? window._gcMyAuto.state() : null, kind: window.GCLeadOriginUI && window.GCLeadOriginUI.actor ? window.GCLeadOriginUI.actor().kind : '', main: !!document.querySelector('#root main'), ls }; });
  ok('3.1', okIn && ready && !!welP, 'phone: the welcome carries the step', J({ okIn, ready, welP, why3 }));
  await A.ev(() => { const b = document.querySelector('#_gcHelpWelcome [data-ma="open"]'); if (b) b.click(); });
  await waitFor(A, () => !!document.getElementById('gc-myauto'), null, 10000); await sleep(800);
  const p3 = await panelState(A);
  await shot(A, 'myauto_phone_panel.png');
  try { await A.ev(() => { const b = document.querySelector('#gc-myauto [data-ma-box]'); if (b) b.scrollTop = b.scrollHeight; }); await sleep(300); await shot(A, 'myauto_phone_panel2.png'); } catch (e) {}
  ok('3.2', p3 && p3.secs.includes('cust') && !p3.sideways && p3.wide <= 390 && p3.fixed === 'fixed' && p3.boxes === p3.nBoxes && p3.nBoxes > 0 && !p3.restyled && p3.onTop, 'phone: the panel is its own sheet on top (not restyled, nothing over it), fits (no sideways scroll), every tick box shows', J(p3 && { secs: p3.secs, wide: p3.wide, sideways: p3.sideways, fixed: p3.fixed, boxes: p3.boxes, nBoxes: p3.nBoxes, restyled: p3.restyled, onTop: p3.onTop }));
  await A.ev(() => { const b = document.querySelector('#gc-myauto [data-ma="skip"]'); if (b) b.click(); });
  await sleep(2500);
  const row3 = cloudRow(rowKey(PM2));
  ok('3.3', !(row3 && row3.done), 'Skip for now: nothing is saved as done', J(row3));
  const md = await A.ev(async () => { const w = document.getElementById('_gcHelpWelcome'); if (w) { if (w.__close) w.__close(); else w.remove(); } if (!(window._gcAutoIdeasUI && window._gcAutoIdeasUI.open)) return { err: 'no My day' }; await window._gcAutoIdeasUI.open(); await new Promise(z => setTimeout(z, 1200));
    const d = document.getElementById('gc-ai-day'); const r = d && d.querySelectorAll('[data-ma-remind]'); return { day: !!d, n: r ? r.length : 0, t: r && r[0] ? r[0].innerText.trim() : '' }; });
  await shot(A, 'myauto_phone_myday.png');
  ok('3.4', md && md.day && md.n === 0, 'skipped = answered: no reminder line on 📋 My day (owner 12/22)', J(md));
  await A.ev(() => { window._gcMyAuto.open(); });
  await waitFor(A, () => !!document.getElementById('gc-myauto'), null, 10000); await sleep(500);
  await A.ev(() => { const b = document.querySelector('#gc-myauto [data-ma="ok"]'); if (b) b.click(); });
  const row3b = await cloudWait(rowKey(PM2), v => v && v.done === true, 20000);
  const md2 = await A.ev(async () => { await window._gcAutoIdeasUI.open(); await new Promise(z => setTimeout(z, 1000)); const d = document.getElementById('gc-ai-day'); return d ? d.querySelectorAll('[data-ma-remind]').length : -1; });
  ok('3.5', row3b && row3b.done && md2 === 0, 'opened again from the profile: Looks good ✅ → done', J({ row3b, md2 }));
  ok('3.6', !A.dialogs.length, 'phone: no alert / confirm / prompt', J(A.dialogs));
  try { await A.close(); } catch (e) {}

  /* ── 4. role gates ── */
  console.log('\n4 · role gates');
  ({ A, okIn, ready } = await boot('newoffice', OF1, { fresh: true }));
  await A.ev(vis);
  const welO = await waitFor(A, () => !!document.querySelector('#_gcHelpWelcome [data-ma="open"]'), null, 150000);
  await A.ev(() => { const b = document.querySelector('#_gcHelpWelcome [data-ma="open"]'); if (b) b.click(); });
  await waitFor(A, () => !!document.getElementById('gc-myauto'), null, 10000); await sleep(600);
  const p4 = await panelState(A);
  await shot(A, 'myauto_desk_office_panel.png');
  ok('4.1', !!welO && p4 && !p4.secs.includes('cust') && !p4.secs.includes('inv') && p4.secs.includes('notif'), 'a new office hire: notifications (+ Trust), no customer messages / invoicing of his own', J(p4 && p4.secs));
  try { await A.close(); } catch (e) {}
  ({ A, okIn, ready } = await boot('admin', ADM, { fresh: true }));
  await A.ev(vis); await waitFor(A, () => !!(window._gcMyAuto && window.GCLeadOriginUI), null, 150000); await sleep(9000);
  const adm = await A.ev(() => ({ step: !!document.querySelector('#_gcHelpWelcome [data-ma="open"]'), panel: !!document.getElementById('gc-myauto'), first: window._gcMyAuto ? window._gcMyAuto.firstDay() : null }));
  ok('4.2', adm.first === false && !adm.step && !adm.panel, 'an admin gets no first-day step (by role)', J(adm));
  ok('4.3', !A.dialogs.length, 'no alert / confirm / prompt', J(A.dialogs));
} catch (e) { NF++; console.log('FAIL crash ' + (e && e.stack || e)); }
for (const A of OPEN) { try { await A.close(); } catch (e) {} }
console.log('\nMYAUTO ' + NP + ' pass, ' + NF + ' fail · shots: ' + SHOTS);
process.exit(NF ? 1 : 0);
