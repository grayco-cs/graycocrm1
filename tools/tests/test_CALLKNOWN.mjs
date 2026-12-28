/* CALLKNOWN (12/27): the office logs a phone call from somebody who already has an open job: the form says so before it is saved. And
   the "Watched boards" card lists every site the scanner reads, with a warning only on the ones that gave no answer.
   run: GC_HARNESS=… node tools/tests/test_CALLKNOWN.mjs <build>. Made-up people only. */
import { pathToFileURL } from 'url'; import fs from 'fs';
const H = await import(pathToFileURL(process.env.GC_HARNESS || new URL('./lib/wN/harness_N.mjs', import.meta.url).pathname).href), build = process.argv[2] || '.', SH = process.env.GC_SHOTS; let good = 0, bad = 0; const ok = (c, n, x) => { c ? good++ : bad++; console.log((c ? '  ok   ' : '  FAIL ') + n, c || x === undefined ? '' : JSON.stringify(x).slice(0, 500)); };
const ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-wesley'), old = new Date(Date.now() - 40 * 864e5).toISOString(), now = new Date().toISOString();
H.resetCloud(); H.cset('users', [{ id: 'U1', name: 'Owner Demo', email: ADMIN, role: 'Admin', active: true, payType: 'owner' }, { id: 'U2', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }]);
H.cset('projects', [{ id: 'P1', name: 'Hollis Kitchen', client: 'Demo Hollis', clientPhone: '901-555-0142', address: '100 Demo Lane, Memphis, TN 38104', status: 'Active', type: 'Residential', pm: 'Demo PM', autoPO: 'D101', createdAt: old, updatedAt: old },
  { id: 'P4', name: 'Old Deck', client: 'Demo Old', clientPhone: '901-555-0144', address: '400 Finished Rd, Cordova, TN 38016', status: 'Completed', type: 'Residential', pm: 'Demo PM', autoPO: 'D104', createdAt: old, updatedAt: old }]);
H.cset('leads', [{ id: 'LEAD-1', name: 'Old Demo Lead', phone: '901-555-0201', stage: 'New Lead', createdAt: old, updatedAt: old }]);
H.onFn('bid-hub', () => ({ ok: true, jobs: [], subs: [], bids: [] })); H.onFn('mailguard', () => ({ ok: true }));
H.onFn('bid-inbox', () => ({ ok: true, lite: true, items: [], at: now, me: { admin: true }, watch: { sources: { 'mt-juliet': { at: now, ok: true, parsed: 4, matched: 1, added: 1 }, gallatin: { at: now, ok: true, parsed: 0, why: 'no open bids posted right now' }, arlington: { at: now, ok: false, need: 'signup', why: 'This site needs an e-mail sign-up: ask Town Hall' } } } }));
const a = await H.computer('ck-admin', { build }); await H.signIn(a, ADMIN, 9000);
await H.waitFor(a, () => window._gcCallLead && window._gcLeadSrc2 && (window._crm.projects || []).length ? 1 : 0, null, 60000);
const hint = async f => { await a.ev(f => { const o = document.getElementById('gc-cl-ov'); if (o) o.remove(); window._gcCallLead.open({}); const ov = document.getElementById('gc-cl-ov'); Object.keys(f).forEach(k => { const e = ov.querySelector('[data-cl="' + k + '"]'); e.value = f[k]; e.dispatchEvent(new Event('input', { bubbles: true })); }); }, f); await H.sleep(900);
  return a.ev(() => { const k = document.querySelector('#gc-cl-ov [data-cl-known]'); return k && !k.hidden ? k.innerText : ''; }); };
let t = await hint({ name: 'Mrs. Hollis', phone: '(901) 555-0142' }); ok(/open job D101 Hollis Kitchen/.test(t) && /PM Demo PM/.test(t), 'a caller with an open job: the form names the job and its PM', t); if (SH) { fs.mkdirSync(SH, { recursive: true }); await a.page().screenshot({ path: SH + '/callknown.png' }); }
t = await hint({ address: '100 Demo Ln, Memphis' }); ok(/open job D101/.test(t), 'the same house, typed another way', t);
t = await hint({ phone: '901-555-0144' }); ok(/finished job D104/.test(t), 'a finished job is called finished', t);
t = await hint({ phone: '901-555-0201' }); ok(/lead Old Demo Lead/.test(t), 'a lead we have', t);
t = await hint({ name: 'New Person', phone: '901-555-0299', address: '77 Nowhere St' }); ok(t === '', 'somebody new: no hint', t);
await hint({ name: 'Mrs. Hollis', phone: '901-555-0142', need: 'Wants a price for a deck' }); await a.ev(() => { const ov = document.getElementById('gc-cl-ov'), h = ov.querySelector('[data-cl="heard"]'); h.value = '__none__'; h.dispatchEvent(new Event('change', { bubbles: true })); ov.querySelector('[data-cl-save]').click(); });
ok(await H.waitFor(a, () => (window._crm.leads || []).some(l => /^LCALL_/.test(l.id) && /Hollis/.test(l.name)) ? 1 : 0, null, 15000), 'it is only a hint: the new lead is saved as always');
await a.ev(() => window._setView('leads')); await H.waitFor(a, () => document.querySelector('#gc-leads-tabs button') ? 1 : 0, null, 30000);
await a.ev(() => { const b = [...document.querySelectorAll('#gc-leads-tabs button')].find(x => /Bids|Inbox/i.test(x.textContent)); if (b) b.click(); });
await H.waitFor(a, () => /Watched boards/.test((document.getElementById('gc-bw-watch') || {}).innerText || '') && /needs an e-mail/.test(document.getElementById('gc-bw-watch').innerText) ? 1 : 0, null, 30000);
const w = await a.ev(() => [...document.querySelectorAll('#gc-bw-watch .wb-r')].map(e => e.innerText.replace(/\s+/g, ' ')));
ok(w.length >= 35, 'Watched boards: every site the scanner reads', w.length); ok(w.some(x => /Gallatin/.test(x) && /no open bids posted/.test(x) && !/⚠/.test(x)) && w.some(x => /Arlington/.test(x) && /⚠.*needs an e-mail sign-up/.test(x)), 'a warning only on a site that gave no answer', w.filter(x => /Gallatin|Arlington/.test(x)));
if (SH) await a.page().screenshot({ path: SH + '/watched.png' });
ok(!(a.errs || []).filter(e => !/ResizeObserver/.test(e)).length, 'no page errors', a.errs); await a.ctx.close().catch(() => {});
console.log('CALLKNOWN ' + good + ' pass, ' + bad + ' fail'); process.exit(bad ? 1 : 0);
