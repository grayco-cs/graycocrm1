/* test_APMCO.mjs <build> [shots] (patch APMCO). The way it happens on a job; made-up people, offline.
   A  an Assistant PM on his phone opens the job, taps Change order: no amount is asked. He writes what changed, why, takes a photo, sends (two taps). It is on the job once, without a price,
      nothing goes to the customer, his PM has a To-Do.
   B  the PM on his phone: Next up says a change order needs a price; the form is filled in; he types the amount: now the customer's signature is asked, once, with that amount; the To-Do is done.
   C  the Assistant PM opens the job again, on the phone and on a computer: the price is nowhere; the computer's "Add Change Order" asks no amount either.
   D  the PM on a computer: the COs tab says Price needed and opens the same form. A superintendent has no Change order button. */
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.'), OUT = process.argv[3] || ''; if (OUT) fs.mkdirSync(OUT, { recursive: true });
const H = await import(pathToFileURL(path.resolve('tools/tests/lib/wN/harness_demo.mjs')).href);
let pass = 0, fail = 0; const ok = (c, n, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x === undefined ? null : x).slice(0, 900))); return !!c; };
const D = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }), ISO = d => new Date(Date.now() + d * 864e5).toISOString(), wait = H.sleep, ACC = H.ACCOUNTS, ADM = Object.keys(ACC).find(k => ACC[k].role === 'admin');
const PM = 'demo.pm@example.com', APM = 'demo.apm@example.com', SUP = 'demo.super@example.com';
ACC[PM] = { id: 'uid-pm', name: 'Demo Pm', role: 'staff' }; ACC[APM] = { id: 'uid-apm', name: 'Demo Apm', role: 'staff' }; ACC[SUP] = { id: 'uid-sup', name: 'Demo Super', role: 'staff' };
H.resetCloud(); const U = (id, name, email, role) => ({ id, name, email, role, payType: 'salary', active: true });
H.cset('users', [U('u1', ACC[ADM].name, ADM, 'Admin'), U('u-pm', 'Demo Pm', PM, 'Project Manager'), U('u-apm', 'Demo Apm', APM, 'Assistant PM'), U('u-sup', 'Demo Super', SUP, 'Superintendent')]);
H.cset('projects', [{ id: 'P1', name: 'Sample Porch', client: 'Nora Newcomb', clientEmail: 'nora@example.com', clientPhone: '9015550201', address: '10 Sample St, Memphis, TN', status: 'active', pct: 40, pm: 'Demo Pm', pmEmail: PM, apm: 'Demo Apm', superintendent: 'Demo Super', type: 'Residential', companyId: 'construction', contract: 9000, contractStatus: 'signed', contractSignedAt: D(-40), createdAt: D(-41), updatedAt: ISO(-1) }]);
for (const k of ['invs', 'invoices', 'expenses', 'schedule', 'leads', 'subs', 'gc_office_tasks', 'projectDocs', 'gc_approval_queue', 'changeOrders', 'cos', 'gc_sign_requests']) H.cset(k, []);
const asks = [], mails = [];
H.onFn('portal-sign', ({ body }) => { const b = body || {}; if (b.action === 'request') { asks.push(b); return { ok: true, id: 'sr_' + b.refId, queued: true }; } return { ok: true, items: [] }; });
H.onFn('send-email', ({ body }) => { mails.push(body); return { ok: true, id: 'x' }; });
H.onFn('portal', ({ body }) => (body || {}).action === 'approval' ? { ok: true, items: [], all: [], mine: [], queue: [] } : { ok: true });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAIAAAACUFjqAAAAEklEQVR4nGP8z4APMOGVHbHSAEEsAROxCnMTAAAAAElFTkSuQmCC', 'base64'), photo = n => ({ name: n + '.png', mimeType: 'image/png', buffer: Buffer.concat([PNG, Buffer.from(n)]) });
async function open(name, who, opt) { const x = await H.computer(name, Object.assign({ build }, opt || {})); await H.signIn(x, who, 9000); await H.waitFor(x, () => (window._crm && window._crm.projects || []).length > 0 && !!window._gcCoProof && !!window._gcTD2 && !!window._gcNoCustMoney, null, 90000); await wait(5000); x.page().setDefaultTimeout(8000); return x; }
const shot = async (c, f) => { if (OUT) try { await c.page().screenshot({ path: path.join(OUT, f + '.png') }); } catch (e) {} };
const got = k => { let v = H.cget(k); if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return Array.isArray(v) ? v : []; };
const cloud = async (k, f) => { for (let i = 0; i < 80; i++) { const l = got(k).filter(f); if (l.length) return l; await wait(250); } return []; };
const seen = c => c.ev(() => document.body.innerText + ' ' + [...document.querySelectorAll('input,textarea')].filter(e => e.getClientRects().length).map(e => e.value).join(' '));
const dash = async c => { await c.ev(() => { document.querySelectorAll('.gc-fs-sheet,.gc-pj-sh').forEach(o => o.remove()); window._gcJobDashboard('P1'); }); await H.waitFor(c, () => !!document.querySelector('#_gcJobDash [data-fs-j="photos"],#_gcJobDash .gcfp-body button'), null, 20000); await wait(2500); };
const vis = (c, q) => c.ev(q => [...document.querySelectorAll(q)].some(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'), q);
const F = '#gc-fs-sh ', st = c => c.ev(() => (document.querySelector('#gc-fs-sh [data-fs-st]') || { innerText: '' }).innerText.replace(/\s+/g, ' '));
const press = async c => { await c.ev(() => { const b = document.querySelector('#gc-fs-sh [data-fs-cosave]'); b.click(); b.click(); }); await H.waitFor(c, () => /✅|Say |Enter|type both|Not saved/.test((document.querySelector('#gc-fs-sh [data-fs-st]') || {}).innerText || ''), null, 20000).catch(() => {}); await wait(1200); };
const NOAMT = c => c.ev(() => { const o = document.getElementById('gc-fs-sh'); return { there: !!o, amt: !!(o && o.querySelector('[data-fs-co="amt"],[data-fs-coseg="status"],[data-fs-cosig]')), old: !!document.querySelector('#gc-addco-overlay.visible'), t: o ? o.innerText.slice(0, 500) : '' }; });

/* the words of the choice buttons stay inside their button, on a small and a usual phone (patch COSEG) */
const only = process.env.ONLY || 'ABCD', fits = async (c, n) => { const bad = []; for (const w of [360, 390]) { await c.page().setViewportSize({ width: w, height: 844 }); await wait(400); bad.push(...await c.ev(w => { const l = [...document.querySelectorAll('#gc-fs-sh .seg button')]; return (l.length < 4 ? [w + ': no buttons'] : []).concat(l.map(b => { const r = document.createRange(); r.selectNodeContents(b); const x = r.getBoundingClientRect(), y = b.getBoundingClientRect(); return x.left < y.left + 4 || x.right > y.right - 4 || x.bottom > y.bottom ? w + ': ' + b.innerText + ' ' + Math.round(x.width) + ' in ' + Math.round(y.width) : ''; }).filter(Boolean)); }, w)); await shot(c, n + '_' + w); } ok(!bad.length, 'every choice fits in its button, 360 and 390 wide', bad); };
console.log('A. the Assistant PM on his phone');
if (/A/.test(only)) { const c = await open('apm-ph', APM, { mobile: true }), p = c.page(); await dash(c);
  ok(await vis(c, '#_gcJobDash [data-fs-j="co"]'), 'the Change order button is on his job page'); await c.ev(() => document.querySelector('#_gcJobDash [data-fs-j="co"]').click()); await wait(900);
  const n = await NOAMT(c); ok(n.there && !n.amt && !/amount|\$/i.test(n.t), 'the form asks what changed, why and a photo: no amount, no status, no signature', n); await shot(c, 'a1_form'); await fits(c, 'a1_form');
  if (!n.amt) {
    await press(c); ok(/Say what changed/.test(await st(c)), 'empty: it says what is missing', await st(c));
    await p.fill(F + '[data-fs-co="desc"]', 'Replace rotten joist'); await p.fill(F + '[data-fs-co="reason"]', 'Hidden rot under the decking'); await (await p.$(F + '[data-fs-coph]')).setInputFiles(photo('one')); await H.waitFor(c, () => document.querySelectorAll('#gc-fs-sh [data-fs-cophl] img').length === 1, null, 15000).catch(() => {});
    await press(c); const t = await st(c); await shot(c, 'a2_sent'); ok(/Sent to Demo Pm/.test(t) && !/\$/.test(t), 'two taps on Send: it says it went to his PM', t);
    const l = await cloud('cos', x => x.pid === 'P1'); await c.ev(() => window._gcAuto5.pull(true)); await wait(1500);
    ok(l.length === 1 && l[0].amt === '' && l[0].needPrice === true && l[0].status === 'draft' && l[0].reason === 'Hidden rot under the decking' && (l[0].proofPhotos || []).length === 1, 'on the job once, without a price, with why and the photo', l);
    const td = await cloud('gc_office_tasks', x => x.kind === 'co_price'); ok(td.length === 1 && td[0].assignees[0] === 'Demo Pm' && /Price needed/.test(td[0].label) && !td[0].done, 'his PM has one To-Do', td);
    ok(!asks.length && !mails.length, 'nothing goes to the customer', [asks, mails]);
  }
  ok(!c.dialogs.length && !c.errs.filter(x => /coAsk|coSheet|coStore|coprice/i.test(String(x))).length, 'no pop-up, no page error', [c.dialogs, c.errs.slice(0, 3)]); await c.close(); }

console.log('B. the PM on his phone');
if (/B/.test(only)) { const c = await open('pm-ph', PM, { mobile: true }), p = c.page(); await dash(c);
  const nx = await c.ev(() => (document.querySelector('.gc-pj-next') || { innerText: '' }).innerText.replace(/\s+/g, ' ')); ok(/1 change order needs a price/.test(nx) && !/waiting on a signature/.test(nx), 'Next up: a change order needs a price', nx); await shot(c, 'b1_next');
  const todo = await c.ev(() => { const x = window._gcTD2.find(/Price needed/)[0]; return x ? { act: x.act && x.act.l } : { none: 1, ls: (localStorage.getItem('gc_office_tasks') || '').slice(0, 300), all: window._gcTD2.state().all.map(i => i.key + '|' + i.title).slice(0, 12) }; }); ok(todo && /Put in the price/.test(todo.act), 'the To-Do has the button Put in the price', todo);
  /* patch APMCO2: before it has a price nobody can sign it */
  const sg = await c.ev(async () => { const id = window._crm.changeOrders.find(x => x.needPrice).id, r = await window._gcPortalESign({ pid: 'P1', kind: 'change_order', refId: id, title: 'Change order', amount: null }).then(j => 'asked ' + JSON.stringify(j), e => String(e.message || e)); return { r, waits: window._gcCoWaits(window._crm.changeOrders.find(x => x.needPrice)) }; }); ok(/has no price yet/.test(sg.r) && !sg.waits && !asks.length, 'a signature request for it is refused', [sg, asks]);
  /* the way a PM gets there: This job → Estimate & plans → Sign on the phone → Change order */
  const so = await c.ev(async () => { const w = n => new Promise(r => setTimeout(r, n)), hit = async q => { const b = document.querySelector(q); if (!b) return false; b.click(); await w(900); return true; };
    if (!(await hit('.gc-pj-this [data-pj="sheet:est"]'))) return 'no Estimate & plans row'; if (!(await hit('#gc-pj-sh [data-pj="cosign"]'))) return 'no Sign on the phone button'; if (!(await hit('[data-pp="co"]'))) return 'no signing sheet';
    const t = document.getElementById('gc-sg-text').textContent, n = document.getElementById('gc-sg-cosel').options.length; return t + ' | ' + n; });
  await shot(c, 'b0_sign'); ok(/^No open change order/.test(so) && / 0$/.test(so), 'Sign on the phone does not offer it', so); await c.ev(() => { const x = document.getElementById('gc-sg-text'); const b = x && [...document.querySelectorAll('[data-x]')].find(e => e.parentElement.querySelector('[data-go]')); if (b) b.click(); document.querySelectorAll('.gc-pj-sh').forEach(o => o.remove()); });
  await dash(c); await c.ev(() => { const b = document.querySelector('.gc-pj-next [data-pj^="coprice:"]'); if (b) b.click(); }); await wait(900);
  const v = await c.ev(() => { const g = k => (document.querySelector('#gc-fs-sh [data-fs-co="' + k + '"]') || {}).value; return { amt: g('amt'), desc: g('desc'), why: g('reason'), ph: document.querySelectorAll('#gc-fs-sh [data-fs-cophl] img').length }; }); await shot(c, 'b2_price');
  ok(v.amt === '' && v.desc === 'Replace rotten joist' && v.why === 'Hidden rot under the decking' && v.ph === 1, 'the form is filled in, only the amount is empty', v);
  if (v.desc) {
    await press(c); ok(/Enter the amount/.test(await st(c)), 'no amount: it asks for it', await st(c));
    await p.fill(F + '[data-fs-co="amt"]', '457'); await c.ev(() => { document.querySelector('#gc-fs-sh [data-fs-st]').innerHTML = ''; }); await press(c); const t = await st(c); ok(/457\.00/.test(t) && /goes to ✅ Approvals/.test(t), 'saved: it goes to Approvals, then to the customer', t);
    await c.ev(() => window._gcAuto5.pull(true)); await wait(2500); ok(asks.length === 1 && asks[0].amount === 457, 'the signature is asked once, with his amount', asks);
    let l = []; for (let i = 0; i < 60; i++) { l = got('cos').filter(x => x.pid === 'P1'); if (l[0] && l[0].amt === 457) break; await wait(250); } ok(l.length === 1 && l[0].amt === 457 && l[0].status === 'pending' && !l[0].needPrice && l[0].pricedBy === 'Demo Pm' && l[0].askedBy === 'Demo Apm', 'one change order, with who asked and who priced it', l);
    const td = await cloud('gc_office_tasks', x => x.kind === 'co_price' && x.done); ok(td.length === 1, 'the To-Do is done', td);
  }
  await dash(c); await c.ev(() => document.querySelector('#_gcJobDash [data-fs-j="co"]').click()); await wait(700); await fits(c, 'b3_own_form');   /* his own form: the Status choices too */
  ok(!c.dialogs.length && !mails.length, 'no pop-up, no e-mail', c.dialogs); await c.close(); }

console.log('C. the Assistant PM afterwards');
if (/C/.test(only)) { const c = await open('apm-ph2', APM, { mobile: true }); await dash(c); let t = await seen(c); await c.ev(() => { try { window._gcPmJob.open('co', 'P1'); } catch (e) {} }); await wait(1500); t += await seen(c); ok(!/457/.test(t), 'on the phone the price is nowhere', (t.match(/.{40}457.{20}/) || [])[0]); await c.close();
  const d = await open('apm-pc', APM, {}); await d.ev(() => window._navToJob('P1')); await wait(3000); t = await seen(d); await d.ev(() => window.gcAddCO.open('P1', 'Sample Porch', 'PO-1', 'Nora Newcomb', 'Demo Pm')); await wait(1200); const n = await NOAMT(d); await shot(d, 'c1_computer'); t += await seen(d);
  const rq = await d.ev(async () => { window._gcCoAsk('P1', { requestId: 'R1', desc: 'Add a ceiling fan', reason: 'Customer request (portal)', notes: 'In the den', done: co => { window.__linked = co.id; } }); await new Promise(r => setTimeout(r, 500)); const g = k => document.querySelector('#gc-fs-sh [data-fs-co="' + k + '"]').value, v = [g('desc'), g('reason'), g('notes')]; document.querySelector('#gc-fs-sh [data-fs-cosave]').click(); await new Promise(r => setTimeout(r, 2000)); const co = window._crm.changeOrders.find(x => x.portalRequestId === 'R1'); return { v, ok: !!co && co.id === window.__linked && co.needPrice === true && co.amt === '' }; }); ok(rq.v[0] === 'Add a ceiling fan' && rq.v[2] === 'In the den' && rq.ok, 'from a customer\'s request: filled in, and linked to it', rq);
  ok(n.there && !n.amt && !n.old && !/457/.test(t), 'on the computer too, and Add Change Order asks no amount', [n, (t.match(/.{40}457.{20}/) || [])[0]]); await d.close(); }

console.log('D. the PM on a computer; a superintendent');
if (/D/.test(only)) { H.cset('cos', got('cos').concat([{ id: 'COX2', pid: 'P1', pm: 'Demo Pm', projName: 'Sample Porch', client: 'Nora Newcomb', date: D(0), createdAt: ISO(0), updatedAt: ISO(0), amt: '', desc: 'Extra trim in the hall', reason: 'Matching the hall', status: 'draft', needPrice: true, by: 'Demo Apm', askedBy: 'Demo Apm' }]));
  const c = await open('pm-pc', PM, {}); await c.ev(() => window._navToJob('P1')); await H.waitFor(c, () => [...document.querySelectorAll('main button')].some(b => /^COs? \(/.test(b.textContent.trim())), null, 30000).catch(() => {}); await wait(1500); await c.ev(() => { const b = [...document.querySelectorAll('main button')].find(b => /^COs? \(/.test(b.textContent.trim())); if (b) b.click(); }); await wait(1500);
  const b = await vis(c, '[data-co-price="COX2"]'); await shot(c, 'd1_cos'); ok(b, 'the COs tab says Price needed', await c.ev(() => (document.querySelector('main') || {}).innerText.slice(-600))); if (b) { await c.ev(() => document.querySelector('[data-co-price="COX2"]').click()); await wait(900); }
  ok(await c.ev(() => (document.querySelector('#gc-fs-sh [data-fs-co="desc"]') || {}).value === 'Extra trim in the hall' && document.querySelector('#gc-fs-sh [data-fs-co="amt"]').value === ''), 'and opens the form, filled in'); await shot(c, 'd2_price_pc');
  /* somebody else priced it and the customer signed while this form stood open */
  await c.ev(() => window._gcSetCOs(l => l.map(x => x.id === 'COX2' ? Object.assign({}, x, { amt: 333, needPrice: false, status: 'pending', customerSigned: true, signedAt: new Date().toISOString() }) : x))); await wait(700);
  await c.page().fill(F + '[data-fs-co="amt"]', '900'); await c.ev(() => document.querySelector('#gc-fs-sh [data-fs-cosave]').click()); await wait(1500); const two = await c.ev(() => window._crm.changeOrders.find(x => x.id === 'COX2')); ok(two.amt === 333 && two.customerSigned && /has its price already/.test(await st(c)), 'a second price is not written over the first', [two.amt, await st(c)]); await c.close();
  const x = await open('sup-ph', SUP, { mobile: true }); await dash(x); ok(!(await vis(x, '#_gcJobDash [data-fs-j="co"]')) && !/457/.test(await seen(x)), 'a superintendent: no Change order button, no price'); await x.close(); }
console.log('\nAPMCO ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
