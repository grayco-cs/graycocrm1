// test_WASSENT.mjs <build-dir> [shots-dir] — Data check: "Draft, but it looks like it was sent before" (12/24). Offline, made-up people, jobs and
// money; the server is a stand-in.  What a person does: the office opens Data check, sees the draft with its traces and old dates, presses
// "It was sent" → it is money owed again with its old dates and nothing goes to the customer; "It is a draft" → the line is gone and stays gone.
//   1 office on a computer  2 the same on a phone  3 a Project Manager and a superintendent do not get the line
import path from 'path'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || process.env.GC_SHOTS || '';
const H = await import(pathToFileURL(path.resolve(build, 'tools/tests/lib/wN/harness_demo.mjs')).href);
let pass = 0, fail = 0; const ok = (c, n, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x === undefined ? null : x).slice(0, 900))); };
const D = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }), ISO = d => new Date(Date.now() + d * 864e5).toISOString(), wait = H.sleep, ACC = H.ACCOUNTS, ADM = Object.keys(ACC).find(k => ACC[k].role === 'admin');
ACC['demo.pm@example.com'] = { id: 'uid-pm', name: 'Demo Pm', role: 'staff' }; ACC['demo.super@example.com'] = { id: 'uid-sup', name: 'Demo Super', role: 'staff' };
H.resetCloud();
H.cset('users', [{ id: 'u1', name: ACC[ADM].name, email: ADM, role: 'Admin', payType: 'owner', active: true }, { id: 'u-pm', name: 'Demo Pm', email: 'demo.pm@example.com', role: 'Project Manager', payType: 'salary', active: true }, { id: 'u-sup', name: 'Demo Super', email: 'demo.super@example.com', role: 'Superintendent', payType: 'salary', active: true }]);
H.cset('projects', [{ id: 'JA', name: 'Sample Porch', autoPO: 'S101', client: 'Sample Customer', address: '10 Sample St, Memphis, TN', status: 'active', pct: 40, pm: 'Demo Pm', pmEmail: 'demo.pm@example.com', super: 'Demo Super', type: 'Residential', companyId: 'construction', contract: 24000, contractStatus: 'signed', contractSignedAt: D(-70), createdAt: D(-71) }]);
const inv = (id, o) => Object.assign({ id, pid: 'JA', invNum: id, type: 'client', client: 'Sample Customer', desc: 'Progress ' + id, amt: 4800, status: 'draft', date: D(-60), createdAt: ISO(-60), companyId: 'construction', updatedAt: ISO(-1) }, o);
H.cset('invs', [inv('1041', { sentBy: 'Demo Office', sendLog: [{ by: 'Demo Office', at: ISO(-60) }] }), inv('1042', { amt: 1250 }), inv('1043', { amt: 900 })]);
for (const k of ['invoices', 'expenses', 'schedule', 'leads', 'subs', 'gc_office_tasks', 'projectDocs', 'gc_approval_queue', 'changeOrders', 'cos']) H.cset(k, []);
let left = 2, lists = 0; const sent = []; const nice = v => new Date(v + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
H.onFn('portal', ({ body }) => { const b = body || {};
  if (b.action === 'wassent') { if (b.op === 'look') { left--; return { ok: true, left }; } lists++; const rows = [{ id: '1041', seenAt: ISO(0), traces: [{ say: 'Marked sent by Demo Office on ' + nice(D(-60)) }, { say: 'A payment reminder for it went out on ' + nice(D(-20)) }], sentDate: D(-60), due: D(-30) }];
    if (left <= 0) rows.push({ id: '1042', seenAt: ISO(0), traces: [{ say: 'In the backup of ' + nice(D(-2)) + ' it was marked overdue, sent ' + nice(D(-50)) + ', due ' + nice(D(-20)) }], sentDate: D(-50), due: D(-20) }); return { ok: true, rows, left }; }
  if (b.op === 'invsend' || b.op === 'approve') sent.push(b); if (b.action === 'approval') return { ok: true, items: [], all: [], mine: [], queue: [], queued: false }; return { ok: true }; });
async function open(email, name, opt) { const x = await H.computer(name, Object.assign({ build }, opt || {})); await H.signIn(x, email, 9000); await H.waitFor(x, () => (window._crm && window._crm.projects || []).length > 0 && (window._crm.invoices || []).length > 0 && !!window._gcOneSrc, null, 90000); await wait(2500); x.page().setDefaultTimeout(6000); return x; }
const get = (c, id) => c.ev(id => JSON.parse(JSON.stringify(window._crm.invoices.find(x => x.id === id) || null)), id), txt = c => c.ev(() => [...document.querySelectorAll('[data-os-flag="was_sent"]')].map(x => x.innerText.replace(/\s+/g, ' '))), shot = async (c, f) => { if (SHOTS) try { await c.page().screenshot({ path: path.join(SHOTS, 'wassent_' + f + '.png') }); } catch (e) {} };
const press = (c, id, what) => c.ev(a => { const f = document.querySelector('[data-os-key="was_sent:' + a.id + '"]'); const b = f && [...f.querySelectorAll('button')].find(x => x.textContent.indexOf(a.what) >= 0); if (b) b.click(); return !!b; }, { id, what });

const A = await open(ADM, 'ws-admin');
console.log('1 the office on a computer');
await A.ev(() => window._gcOpenOneSrc()); await H.waitFor(A, () => document.querySelectorAll('[data-os-flag="was_sent"]').length === 2, null, 30000); let t = await txt(A);
ok(t.length === 2 && t.some(x => /invoice 1041 \(\$4,800\.00\), Sample Customer/.test(x) && /Marked sent by Demo Office/.test(x) && /payment reminder/.test(x) && /Old dates: sent/.test(x)) && t.some(x => /1042/.test(x) && /In the backup of/.test(x)) && left === 0, '1a both drafts with their traces and old dates; the backups were read once', [t, left]);
ok(t.every(x => /It was sent/.test(x) && /Send it now/.test(x) && /It is a draft/.test(x)), '1b three buttons', t); await shot(A, 'list_desktop');
ok(await press(A, '1041', 'It was sent'), '1c press'); await wait(300); let w = await A.ev(() => { const o = document.querySelector('[data-os-confirm]'); return o && { t: o.innerText.replace(/\s+/g, ' '), s: o.querySelector('[data-ws-sent]').value, d: o.querySelector('[data-ws-due]').value }; });
ok(w && w.s === D(-60) && w.d === D(-30) && /No text or e-mail goes out now/.test(w.t), '1d the old dates are filled in', w); await shot(A, 'sent_desktop');
await A.ev(() => { document.querySelector('[data-ws-due]').value = ''; document.querySelector('[data-ws-ok]').click(); }); ok(await A.ev(() => /Pick the day it is due/.test((document.querySelector('[data-ws-say]') || {}).textContent)), '1e an empty date is asked for');
await A.ev(d => { document.querySelector('[data-ws-due]').value = d; document.querySelector('[data-ws-ok]').click(); }, D(-30)); await wait(2500); let x = await get(A, '1041');
ok(/^(sent|overdue)$/.test(x.status) && x.sentDate === D(-60) && x.due === D(-30) && x.wasSent && x.amt === 4800, '1f sent again with its old dates', x); ok((await txt(A)).length === 1 && !sent.length, '1g off the list, nothing went out', [await txt(A), sent]);
await wait(9000); x = await get(A, '1041'); ok(/^(sent|overdue)$/.test(x.status) && x.sentDate === D(-60) && x.due === D(-30), '1h the page’s own checks leave it so', x);
ok(await A.ev(() => { const o = window._gcOneSrc.core.inv, r = window._crm.invoices.find(y => y.id === '1041'); return o.balance(r) === 4800 && o.isCustomer(r); }), '1i its money counts as owed');

{ const z = await A.ev(() => { const r = JSON.parse(JSON.stringify(window._crm.invoices.find(y => y.id === '1041'))); r.status = 'draft'; const old = window.__GC_MANUAL_AT__; window.__GC_MANUAL_AT__ = Date.now(); window._gcNormalizeInvoice(r); window.__GC_MANUAL_AT__ = old; return r; }); ok(z.status === 'draft' && !z.wasSent && !z.shownAt && !z.sentHow && z.draftAt, '1j a person puts it back to draft: the mark is gone, the next Send is a real one', z); }

const P = await open(ADM, 'ws-phone', { mobile: true });
console.log('2 on a phone'); await P.ev(() => window._gcOpenOneSrc()); await H.waitFor(P, () => document.querySelectorAll('[data-os-flag="was_sent"]').length > 0, null, 30000); await P.ev(() => document.querySelector('[data-os-flag="was_sent"]').scrollIntoView({ block: 'center' })); await wait(300); await shot(P, 'list_phone');
ok(await P.ev(() => document.documentElement.scrollWidth <= innerWidth + 1), '2a nothing sticks out'); await press(P, '1042', 'It is a draft'); await wait(300); await P.ev(() => document.querySelector('[data-os-confirm] [data-os-yes]').click()); await wait(1500);
x = await get(P, '1042'); ok(x.status === 'draft' && x.draftOk && !(await txt(P)).some(y => /1042/.test(y)), '2b “It is a draft”: stays a draft, off the list', [x, await txt(P)]);

console.log('3 not for others'); for (const [e, nm] of [['demo.pm@example.com', 'ws-pm'], ['demo.super@example.com', 'ws-sup']]) { const c = await open(e, nm, { mobile: true }), n = lists; const ev0 = c.ev; c.ev = async (f, g) => { try { return await ev0(f, g); } catch (er) { if (!/context was destroyed/.test(String(er))) throw er; await wait(9000); return ev0(f, g); } };   /* the page loads itself once more after a first sign-in */
  await c.ev(() => { if (window._gcOpenOneSrc) window._gcOpenOneSrc(); }); const did = await c.ev(() => window._gcOneSrc.wasSent.pull(true)); await wait(1500); ok(!(await txt(c)).length && !(await c.ev(() => window._gcOneSrc.flags('JA').some(f => f.code === 'was_sent'))) && did === false, '3 ' + nm + ': no such line, their page does not ask for it', [await txt(c), did, lists - n]); }
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
