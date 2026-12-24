// test_CLAIMPHONE_ui.mjs <build-dir> — patch CLAIMPHONE: a claims@ lead without a sure customer phone asks "Which number is the customer's?" in its panel.
// Offline harness, demo data, made-up numbers. One tap fills the phone in; nothing is texted before or by it; a lead with a phone is not asked. SHOTS=<folder>.
import path from 'path'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.'), imp = f => import(pathToFileURL(process.cwd() + '/tools/tests/lib/' + f).href); let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 600))); };
const { computer, sleep, waitFor, cset, cget, signIn, resetCloud, ACCOUNTS, fillNone } = await imp('wN/harness_demo.mjs'), ME = 'demo.admin@example.com';
resetCloud(); ACCOUNTS[ME] = { id: 'u-admin', name: 'Demo Admin', role: 'admin' }; cset('users', [{ id: 'n-admin', name: 'Demo Admin', email: ME, role: 'Admin', payType: 'owner', active: true }]);
const C = '901-555-0251', Z = '901-555-0999', at = new Date(Date.now() - 6e5).toISOString(), LD = (id, o) => Object.assign({ id, name: id, stage: 'New Lead', status: 'new', createdAt: at, updatedAt: at, source: 'Claims e-mail (claims@)', type: 'Insurance', isInsurance: true, pm: 'Sample PM' }, o);
cset('leads', [LD('L_ask', { name: 'Demo Claim Cora', phone: '', phoneAsk: [{ v: C, hint: 'maybe the customer' }, { v: Z, hint: 'with TPA' }] }), LD('L_none', { name: 'Demo Claim None', phone: '', phoneAsk: [{ v: Z, hint: '' }] }), LD('L_has', { name: 'Demo Claim Sure', phone: C, phoneAsk: [{ v: Z, hint: '' }] })]);
const lead = id => { let v = cget('leads'); if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) {} return (Array.isArray(v) ? v : []).find(l => l && l.id === id) || {}; };
const SENT = [], INIT = [fillNone || (() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(x => localStorage.setItem(x, '1')); } catch (e) {} })];
const start = async (n, mobile) => { const c = await computer(n, { build, mobile, init: INIT }); c.page().on('request', r => { if (/send|sms|text|twilio|openphone|mail/i.test(new URL(r.url()).pathname) && r.method() === 'POST') SENT.push(r.url()); });
  await signIn(c, ME, 12000); await waitFor(c, () => !!(window._gcOpenLead && window._gcClaimPhone && window._gcLeadsHub && ((window._crm || {}).leads || []).some(l => l && l.id === 'L_ask')), null, 120000); return c; };
const box = p => p.evaluate(() => { const b = [...document.querySelectorAll('[data-gcph-box]')].filter(x => x.getClientRects().length); return { n: b.length, t: b[0] ? b[0].innerText.replace(/\s+/g, ' ') : '', h: b[0] ? Math.min(...[...b[0].querySelectorAll('button')].map(x => x.getBoundingClientRect().height)) : 0, wide: b[0] ? b[0].getBoundingClientRect().right <= innerWidth + 1 : true }; });
const open = async (c, id) => { await c.page().evaluate(i => window._gcOpenLead(i), id); await waitFor(c, i => { try { return window._gcLeadsHub.ui().open === i && !!document.getElementById('gcl-drawer'); } catch (e) { return false; } }, id, 60000); await sleep(1500); return box(c.page()); };
const tap = (p, v) => p.evaluate(x => [...document.querySelectorAll('[data-gcph="' + x + '"]')].filter(b => b.getClientRects().length)[0].click(), v);
const here = (p, id) => p.evaluate(async i => { const f = L => (L || []).find(x => x && x.id === i) || {}; return [f(window._crm.leads), f(await window.idbGet('leads'))].map(l => ({ phone: l.phone, asked: l.phoneAsked && l.phoneAsked.v, by: l.phoneAsked && l.phoneAsked.by, act: (l.activity || []).map(x => x.text).join('|') })); }, id);
try {   /* the phone: how it looks, one tap, and it stays answered after the CRM's own merge */
  const c = await start('CP', true), p = c.page();
  const a = await open(c, 'L_ask'); ok(a.n === 1 && /Which number is the customer’s\?/.test(a.t) && /\(901\) 555-0251 maybe the customer/.test(a.t) && /\(901\) 555-0999 with TPA/.test(a.t) && /None of these/.test(a.t), 'the lead page asks once, in sight, the numbers are buttons with where they stood', a); ok(a.h >= 44 && a.wide, 'big enough to tap, fits the phone', a);
  if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, 'claimphone.png') });
  const s0 = SENT.length; await tap(p, '9015550251');
  ok(!!(await waitFor(c, () => /\(?901\)?[ -]*555-0251/.test((document.getElementById('gcl-drawer') || {}).innerText || '') && ![...document.querySelectorAll('[data-gcph]')].some(x => x.getClientRects().length), null, 10000).catch(() => false)), 'one tap: the number stands under Contact at once, the question is gone');
  await sleep(8000); const l = await here(p, 'L_ask'); ok(l.every(x => x.phone === '(901) 555-0251' && x.asked === '(901) 555-0251' && x.by && /Picked the customer’s number: \(901\) 555-0251/.test(x.act)), 'it is the phone of the lead, kept, with who picked it', l);
  ok(SENT.length === s0, 'the tap itself texts and mails nobody', SENT.slice(s0));
  const h = await open(c, 'L_has'); ok(!h.n, 'a lead that has its phone is not asked', h);
  await open(c, 'L_none'); await tap(p, ''); await sleep(8000); const n = await here(p, 'L_none'), again = await open(c, 'L_none'); ok(n.every(x => !x.phone && x.asked === 'none') && !again.n, '"None of these": the phone stays empty and it is not asked again', [n, again]);
  await c.ctx.close().catch(() => 0);
} catch (e) { ok(false, 'phone: ran to the end', String(e).slice(0, 500)); }
try {   /* the desktop: the pick reaches the cloud */
  const c = await start('CD', false), a = await open(c, 'L_ask');
  if (!a.n) { ok(/0251/.test(lead('L_ask').phone), 'desktop: the pick of the phone is already in the cloud', lead('L_ask')); }
  else { ok(a.n === 1, 'desktop: asks too', a); if (process.env.SHOTS) await c.page().screenshot({ path: path.join(process.env.SHOTS, 'claimphone_desktop.png') }); await tap(c.page(), '9015550251'); let l = {}; for (let i = 0; i < 90 && !(l = lead('L_ask')).phoneAsked; i++) await sleep(500); ok(l.phone === '(901) 555-0251' && l.phoneAsked && l.phoneAsked.v === l.phone, 'desktop: the pick is saved in the cloud', [l.phone, l.phoneAsked]); }
} catch (e) { ok(false, 'desktop: ran to the end', String(e).slice(0, 500)); }
console.log('\nCLAIMPHONE ui: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
