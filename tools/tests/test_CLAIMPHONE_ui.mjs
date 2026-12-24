// test_CLAIMPHONE_ui.mjs <build-dir> — patch CLAIMPHONE: a claims@ lead without a sure customer phone asks "Which number is the customer's?" in its panel.
// Offline harness, demo data, made-up numbers. One tap fills the phone in; nothing is texted before or by it; a lead with a phone is not asked. SHOTS=<folder>.
import path from 'path'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.'), imp = f => import(pathToFileURL(process.cwd() + '/tools/tests/lib/' + f).href); let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 600))); };
const { computer, sleep, waitFor, cset, cget, signIn } = await imp('wN/harness_N.mjs'); (await imp('slice0/seed_demo.mjs')).seedDemo();
const C = '901-555-0251', Z = '901-555-0999', at = new Date(Date.now() - 6e5).toISOString(), LD = (id, o) => Object.assign({ id, name: id, stage: 'New Lead', status: 'new', createdAt: at, updatedAt: at, source: 'Claims e-mail (claims@)', type: 'Insurance', isInsurance: true, pm: 'Sample PM' }, o);
cset('leads', [LD('L_ask', { name: 'Demo Claim Cora', phone: '', phoneAsk: [{ v: C, hint: 'maybe the customer' }, { v: Z, hint: 'with TPA' }] }), LD('L_none', { name: 'Demo Claim None', phone: '', phoneAsk: [{ v: Z, hint: '' }] }), LD('L_has', { name: 'Demo Claim Sure', phone: C, phoneAsk: [{ v: Z, hint: '' }] })]);
const lead = id => { let v = cget('leads'); if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) {} return (Array.isArray(v) ? v : []).find(l => l && l.id === id) || {}; };
const c = await computer('CP', { build, mobile: true }), SENT = [];
c.page().on('request', r => { if (/send|sms|text|twilio|openphone|mail/i.test(new URL(r.url()).pathname) && r.method() === 'POST') SENT.push(r.url()); });
try {
  await signIn(c, 'wjohnson@grayco-cs.com', 12000); const p = c.page();
  await waitFor(c, () => !!(window._gcOpenLead && window._gcClaimPhone && window._gcLeadHold && ((window._crm || {}).leads || []).some(l => l && l.id === 'L_ask')), null, 120000);
  const open = async id => { await p.evaluate(i => window._gcOpenLead(i), id); await sleep(2500); return p.evaluate(() => { const b = [...document.querySelectorAll('[data-gcph-box]')].filter(x => x.getClientRects().length); return { n: b.length, t: b[0] ? b[0].innerText.replace(/\s+/g, ' ') : '', h: b[0] ? Math.min(...[...b[0].querySelectorAll('button')].map(x => x.getBoundingClientRect().height)) : 0, wide: b[0] ? b[0].getBoundingClientRect().right <= innerWidth + 1 : true }; }); };
  const a = await open('L_ask'); ok(a.n === 1 && /Which number is the customer’s\?/.test(a.t) && /\(901\) 555-0251 maybe the customer/.test(a.t) && /\(901\) 555-0999 with TPA/.test(a.t) && /None of these/.test(a.t), 'the panel asks once, the numbers are buttons with where they stood', a); ok(a.h >= 44 && a.wide, 'big enough to tap, fits the phone', a);
  if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, 'claimphone.png') });
  const s0 = SENT.length; await p.evaluate(() => [...document.querySelectorAll('[data-gcph="9015550251"]')].filter(x => x.getClientRects().length)[0].click()); await sleep(4000);
  const l = lead('L_ask'); ok(l.phone === '(901) 555-0251' && !(l.phoneAsk || []).length && (l.activity || []).some(x => /Picked the customer’s number: \(901\) 555-0251/.test(x.text)), 'one tap: it is the phone of the lead, saved, with who picked it', [l.phone, l.phoneAsk, l.activity]);
  ok(await p.evaluate(() => ![...document.querySelectorAll('[data-gcph-box]')].some(x => x.getClientRects().length)), 'the question is gone'); ok(SENT.length === s0, 'the tap itself texts and mails nobody', SENT.slice(s0));
  const h = await open('L_has'); ok(!h.n, 'a lead that has its phone is not asked', h);
  await open('L_none'); await p.evaluate(() => [...document.querySelectorAll('[data-gcph=""]')].filter(x => x.getClientRects().length)[0].click()); await sleep(4000); const n = lead('L_none'); ok(!n.phone && !(n.phoneAsk || []).length, '"None of these": the phone stays empty and it is not asked again', [n.phone, n.phoneAsk]);
} catch (e) { ok(false, 'ran to the end', String(e).slice(0, 500)); }
console.log('\nCLAIMPHONE ui: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
