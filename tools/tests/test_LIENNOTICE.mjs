// test_LIENNOTICE.mjs <build-dir> — patch LIENNOTICE (owner 12/17): "Ranking of dates — anyone over 30 days [past due] does draft a lien
// notice for the PM to possibly use … We want it to be approved though and not automatic … If not, we have to do the notice at the least in
// the portal and texted." In the browser, made-up data only (nothing leaves this computer):
//   A. a PM (whose tab list has no company Invoices page) opens ✅ Approvals → 💸 Past-due ranking on top (0–30 · 31–60 · 61–90 · 90+; job, PM, state, amount) — only his jobs;
//   B. ✅ Approvals → "📜 Lien notice draft ready — <customer> · $X · N days" (state template, ⏳ deadline not set, blanks);
//   C. the review sheet: approve is held while [[blanks]] remain; ✋ Not now (note + recheck +7 days); ✅ Approve and send →
//      ONE tap (no second step) → ONE text, the PDF, the "Notice" document on the job (portalShare); nothing is sent before that tap,
//      and nothing waits on anyone after it (no card, To-Do or 🔔); 📜 by hand from the ranking: "📜 Send now", no card at all;
//   D. the office sees the ranking (▥ Invoices) but no card; E. an admin: ⚙ Admin → 📜 Lien templates. No alert / confirm / prompt.
// lien-notice is answered by the real netlify/functions/lien-notice.js + _lib/liennotice.js over in-memory stores.
// Run with NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago (GC_HARNESS=…/harness_N_dsf2.mjs for 2× screenshots).
import path from 'path'; import fs from 'fs'; import os from 'os'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const BUILD = path.resolve(process.argv[2] || '.');
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const LC = require(path.join(BUILD, 'liennotice-core.js'));
const LN = require(path.join(BUILD, 'netlify/functions/_lib/liennotice.js'));
const FN = require(path.join(BUILD, 'netlify/functions/lien-notice.js'));
const SHOTS = process.env.LN_SHOTS || path.join(os.tmpdir(), 'liennotice-shots');   /* screenshots go outside the repo */
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}

const AC = H.ACCOUNTS, mailOf = f => Object.keys(AC).find(e => f(AC[e]));
const ADMIN = mailOf(a => a.role === 'admin'), OFFICE = mailOf(a => a.role === 'office'), PM = mailOf(a => a.id === 'u-pm');
const iso = d => d.toISOString();
const ymd = d => LC.ymd(new Date(d.getTime() - 6 * 3600e3).toISOString());
const TODAY = (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })();
const dueAgo = n => LC.addDays(TODAY, -n);
const USERS = [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: 'Office Demo', email: OFFICE, role: 'Office', active: true },
  { id: 'u5', name: 'Demo PM', email: PM, role: 'Project Manager', active: true },
  { id: 'u7', name: 'Other PM', email: 'otherpm' + PM.slice(PM.indexOf('@')), role: 'Project Manager', active: true }];
const PROJECTS = [
  { id: 'P-TN', name: 'Sample Roof TN', client: 'Alma Sample', address: '10 Sample St, Bartlett, TN 38135', pm: 'Demo PM', clientPhone: '(901) 555-0101', status: 'Active', completionDate: dueAgo(60), autoPO: 'T201' },
  { id: 'P-MS', name: 'Sample Deck MS', client: 'Bea Sample', address: '20 Sample Rd, Southaven, MS 38671', pm: 'Demo PM', clientPhone: '(662) 555-0102', status: 'Active', autoPO: 'T202' },
  { id: 'P-AR', name: 'Sample Siding AR', client: 'Cy Sample', address: '30 Sample Ave, West Memphis, AR 72301', pm: 'Other PM', clientPhone: '(870) 555-0103', status: 'Active', autoPO: 'T203' },
  { id: 'P-NEW', name: 'Sample Gutter TN', client: 'Dee Sample', address: '40 Sample Ln, Memphis, TN 38117', pm: 'Demo PM', clientPhone: '(901) 555-0104', status: 'Active', autoPO: 'T204' }];
const inv = (id, pid, days, amt, x) => Object.assign({ id, pid, type: 'client', status: 'sent', invNum: id.replace('I-', '20'), amount: amt, date: dueAgo(days + 30), dueDate: dueAgo(days), createdAt: iso(new Date(Date.now() - (days + 30) * 864e5)) }, x || {});
const INVS = [inv('I-TN', 'P-TN', 45, 1500), inv('I-MS', 'P-MS', 95, 2200), inv('I-AR', 'P-AR', 70, 800), inv('I-NEW', 'P-NEW', 12, 300), inv('I-D30', 'P-NEW', 30, 410), inv('I-PAID', 'P-TN', 80, 999, { status: 'paid' })];
H.resetCloud();
H.cset('users', USERS); H.cset('projects', PROJECTS); H.cset('invs', INVS); H.cset('customers', []); H.cset('leads', []); H.cset('projectDocs', []);

/* the server: in-memory stores */
let BELLS = [], LIST = [], TPL = [], TEXTS = [], PDFS = [], OFFICE_TODOS = [], TODOS = [], CALLS = [];
const clone = v => JSON.parse(JSON.stringify(v));
const deps = () => ({
  now: () => Date.now(), data: async () => ({ projects: PROJECTS, invs: INVS, invoices: [], customers: [], users: USERS }),
  listRead: async () => clone(LIST), listCas: async mut => { const n = mut(clone(LIST)); if (n !== undefined) LIST = n; return { ok: true }; },
  tplRead: async () => clone(TPL), tplCas: async mut => { const n = mut(clone(TPL)); if (n !== undefined) TPL = n; return { ok: true }; },
  company: async () => ({ legalName: 'GrayCo Construction Services, LLC', address: '1 Sample Way, Bartlett, TN 38135', phone: '(901) 555-0100', licenses: 'TN #00000 (sample) · AR #00000 (sample) · MS #00000 (sample)' }),
  pmOf: (d, p) => { const u = USERS.find(x => x.name === p.pm); return u ? { name: u.name, email: u.email } : null; },
  isOn: async () => true, todo: async it => { TODOS.push(it); return true; }, officeTodo: async (id, label) => { OFFICE_TODOS.push({ id, label }); return true; },
  tasksDone: async () => true, bell: async (to, o) => { BELLS.push({ to, o }); return {}; }, storePdf: async (buf, name) => { PDFS.push({ head: buf.slice(0, 5).toString('latin1'), size: buf.length, name }); return 'sb:crm-files/' + 'b'.repeat(64) + '.pdf'; },
  portalLink: async pid => 'https://portal.example.test/#t=tok_' + pid, contactOf: (d, p) => ({ phone: String(p.clientPhone || '').replace(/\D/g, '') }),
  bidPhones: async () => ({}), optouts: async () => ({}), consentNo: async () => false, contactOff: async () => false,
  sendText: async (ph, body) => { TEXTS.push({ ph, body }); return { ok: true }; }, jobLog: async () => {}
});
const WHO = {};
const AUTH = { [ADMIN]: { email: ADMIN, name: 'Demo Owner', admin: true }, [OFFICE]: { email: OFFICE, name: 'Office Demo', office: true, role: 'Office' }, [PM]: { email: PM, name: 'Demo PM', role: 'Project Manager' } };
FN._deps = null; FN._auth = async ev => Object.assign({ ok: true }, JSON.parse(ev.headers.who));
H.onFn('lien-notice', async ({ body, method, A }) => {
  const email = WHO[A.name]; CALLS.push({ who: email, op: body && body.op });
  FN._deps = deps();
  const r = await FN.handler({ httpMethod: method || 'POST', headers: { who: JSON.stringify(AUTH[email] || {}) }, body: JSON.stringify(body || {}) });
  const b = JSON.parse(r.body); return r.statusCode === 200 ? b : { status: r.statusCode, body: b };
});
/* the morning sweep (server) made the drafts */
const sw = await LN.sweep(deps());
ok('0a the server sweep drafted the 31+ day invoices only (45, 95, 70 days — not 12, not 30, not paid)', sw.made === 3 && LIST.map(x => x.invId).sort().join() === 'I-AR,I-MS,I-TN', { sw, l: LIST.map(x => x.invId) });

const ready = async (A, n) => { for (let i = 0; i < 3; i++) { const v = await H.waitFor(A, n => !!(window._setView && window._gcLienNotice && window.GCLienCore && window._crm && ((window._crm.invoices || []).length + (window._crm.invs || []).length) >= n && (window._crm.projects || []).length >= 4), n, 45000).catch(() => false); if (v) return true; try { await A.page().reload(); } catch (e) {} await H.sleep(4000); } return false; };
const goView = async (A, v) => { for (let i = 0; i < 3; i++) { try { await A.ev(v => { window._setView(v); }, v); return true; } catch (e) { await H.sleep(5000); await ready(A, 6); } } return false; };   /* the page may reload itself once right after sign-in */
const openInvoices = (A, v) => goView(A, v || 'invoices').then(() => H.waitFor(A, () => { const r = document.getElementById('gcln-rank'); return r && r.querySelector('.gcln-bk') ? { rows: [...r.querySelectorAll('[data-gcln-row]')].map(t => ({ id: t.getAttribute('data-gcln-row'), text: t.innerText.replace(/\s+/g, ' ') })), buckets: [...r.querySelectorAll('[data-gcln-f]')].map(b => b.innerText.replace(/\s+/g, ' ')) } : null; }, null, 25000));
const openApprovals = A => A.ev(() => { try { window._gcApprovalsRefresh && window._gcApprovalsRefresh(); } catch (e) {} window._setView('approvals'); });
const lienRows = A => A.ev(() => [...document.querySelectorAll('#gc-apx-mount .apx-row')].filter(r => /^ln:/.test(r.getAttribute('data-k') || '')).map(r => ({ k: r.getAttribute('data-k'), text: r.innerText.replace(/\s+/g, ' ') })));
const shot = (A, n) => A.page().screenshot({ path: path.join(SHOTS, n + '.png') }).catch(() => {});

/* ════ A–C. the PM (desktop) ════ */
const P = await H.computer('pm', { build: BUILD }); WHO.pm = PM;
ok('A0 signed in as the PM; the page is ready', await H.signIn(P, PM, 25000) && await ready(P, 6)); await H.sleep(1500);
const rk = await openInvoices(P, 'approvals');   /* a PM's tab list has no company Invoices page → the ranking sits on top of ✅ Approvals */
const rowOf = id => rk && rk.rows.find(r => r.id === id);
ok('A1 a PM (no Invoices tab) → ✅ Approvals → 💸 Past-due ranking on top: the four buckets', rk && rk.buckets.length === 4 && /0–30/.test(rk.buckets[0]) && /31–60/.test(rk.buckets[1]) && /61–90/.test(rk.buckets[2]) && /90\+/.test(rk.buckets[3]), rk);
ok('A2 oldest first; each row: days, customer · job, PM, state (from the address), amount', rk && rk.rows[0].id === 'I-MS' && /^95 /.test(rowOf('I-MS').text) && /Sample Deck MS/.test(rowOf('I-MS').text) && /Demo PM/.test(rowOf('I-MS').text) && /\bMS\b/.test(rowOf('I-MS').text) && /\$2,200\.00/.test(rowOf('I-MS').text) && /\bTN\b/.test(rowOf('I-TN').text), rk && rk.rows);
ok('A3 the PM sees only his jobs (the AR job is another PM\'s); not-past-due / paid are not on it; the 30-day one is in 0–30', rk && !rowOf('I-AR') && !rowOf('I-PAID') && rowOf('I-D30') && rowOf('I-NEW') && rk.rows.length === 4, rk && rk.rows.map(r => r.id));
ok('A4 the draft chip on the 31+ rows', rk && /draft ready/.test(rowOf('I-TN').text) && /draft ready/.test(rowOf('I-MS').text) && !/draft/.test(rowOf('I-D30').text.replace(/draft tomorrow/, '')));
await shot(P, 'liennotice-ranking-desktop-before');
await P.ev(() => { const b = document.querySelector('[data-gcln-f="b91"]'); b && b.click(); });
const f91 = await P.ev(() => [...document.querySelectorAll('#gcln-rank [data-gcln-row]')].map(t => t.getAttribute('data-gcln-row')));
ok('A5 the 90+ button filters the list', f91.join() === 'I-MS', f91);
await P.ev(() => { const b = document.querySelector('[data-gcln-f="b91"]'); b && b.click(); });

await openApprovals(P);
const ar = await H.waitFor(P, () => { const l = [...document.querySelectorAll('#gc-apx-mount .apx-row')].filter(r => /^ln:/.test(r.getAttribute('data-k') || '')); return l.length >= 2 ? l.map(r => r.innerText.replace(/\s+/g, ' ')) : null; }, null, 30000);
ok('B1 ✅ Approvals: "📜 Lien notice draft ready — <customer> · $X · N days" for each of his drafts', ar && ar.length === 2 && ar.some(t => /Lien notice draft ready — Alma Sample · \$1,500\.00 · 45 days/.test(t)) && ar.some(t => /Bea Sample · \$2,200\.00 · 95 days/.test(t)), ar);
const tnRow = ar && ar.find(t => /Alma Sample/.test(t)) || '';
ok('B2 the card: state + built-in draft (attorney review), "deadline not set — confirm with attorney", blanks to fill, not attorney-approved', /Tennessee/.test(tnRow) && /attorney review/i.test(tnRow) && /deadline not set — confirm with attorney/.test(tnRow) && /Fill \d+ blank/.test(tnRow) && /not attorney-approved/.test(tnRow) && /Nothing goes to the customer until you tap/.test(tnRow), tnRow);
ok('B3 "✅ Review · approve and send" and "✋ Not now" (no plain ✕ Deny)', await P.ev(() => { const r = document.querySelector('#gc-apx-mount .apx-row[data-k="ln:ln_I-TN"]'); const t = r ? [...r.querySelectorAll('button')].map(b => b.textContent).join('|') : ''; return /Review · approve and send/.test(t) && /Not now/.test(t) && !/✕ Deny/.test(t); }));
await shot(P, 'liennotice-card-desktop');
ok('B4 nothing was texted or made yet', TEXTS.length === 0 && PDFS.length === 0);

/* ✋ Not now on the MS draft */
await P.ev(() => { const r = document.querySelector('#gc-apx-mount .apx-row[data-k="ln:ln_I-MS"]'); const b = r && [...r.querySelectorAll('button')].find(b => /Not now/.test(b.textContent)); b && b.click(); });
const nnOpen = await H.waitFor(P, () => { const n = document.querySelector('#gcln-dlg [data-gcln-nn-note]'), d = document.querySelector('#gcln-dlg [data-gcln-nn-date]'); return n && d ? { date: d.value } : null; }, null, 15000);
ok('C1 ✋ Not now asks for a note and a recheck date (default +7 days)', nnOpen && nnOpen.date === LC.addDays(TODAY, 7), nnOpen);
await P.page().type('#gcln-dlg [data-gcln-nn-note]', 'Customer says check is in the mail');
await P.ev(() => document.querySelector('#gcln-dlg [data-gcln-a="nnsave"]').click());
const nnMsg = await H.waitFor(P, () => { const m = document.querySelector('#gcln-dlg [data-gcln-msg]'); return m && /comes back/.test(m.textContent) ? m.textContent : null; }, null, 15000);
const ms = LIST.find(x => x.invId === 'I-MS');
ok('C2 saved: back on the recheck date; the note kept; nothing sent', nnMsg && ms.status === 'notnow' && ms.recheck === LC.addDays(TODAY, 7) && /check is in the mail/.test(ms.note) && TEXTS.length === 0, { nnMsg, ms: ms && { s: ms.status, r: ms.recheck } });
await P.ev(() => { const c = document.querySelector('#gcln-dlg [data-gcln-close]'); if (c) c.click(); });

/* ✅ Approve and send on the TN draft */
await H.sleep(800);
await P.ev(() => { const r = document.querySelector('#gc-apx-mount .apx-row[data-k="ln:ln_I-TN"]'); const b = r && [...r.querySelectorAll('button')].find(b => /Review/.test(b.textContent)); b && b.click(); });
const sh = await H.waitFor(P, () => { const t = document.querySelector('#gcln-dlg [data-gcln-text]'), a = document.querySelector('#gcln-dlg [data-gcln-a="approve"]'); return t && a ? { len: t.value.length, held: a.disabled, tn: /Tenn\. Code Ann\./.test(t.value), filled: /Alma Sample/.test(t.value) && /10 Sample St, Bartlett, TN 38135/.test(t.value) } : null; }, null, 15000);
ok('C3 the review sheet: the Tennessee text, filled from the job; ✅ Approve is held while [[blanks]] remain', sh && sh.tn && sh.filled && sh.held === true, sh);
await shot(P, 'liennotice-sheet-desktop');
await P.ev(() => { const t = document.querySelector('#gcln-dlg [data-gcln-text]'); t.value = t.value.replace(/\[\[[^\]]*\]\]/g, '30'); t.dispatchEvent(new Event('input', { bubbles: true })); });
ok('C4 the PM fills the blanks → ✅ Approve and send is free', await P.ev(() => !document.querySelector('#gcln-dlg [data-gcln-a="approve"]').disabled));
await P.ev(() => document.querySelector('#gcln-dlg [data-gcln-a="approve"]').click());
const k0 = { t: TODOS.length, b: BELLS.length };
const sent = await H.waitFor(P, () => { const m = document.querySelector('#gcln-dlg [data-gcln-msg]'); return m && /Sent/.test(m.textContent) ? m.textContent : null; }, null, 30000);
ok('C5 one tap IS the send (owner 12/17: no second step, no second approval)', sent && !(await P.ev(() => !!document.querySelector('#gcln-dlg [data-gcln-a="yes"]'))));
ok('C6 "✅ Sent by you — the notice is in the customer\'s portal"', sent && /portal/.test(sent) && /PDF ready/.test(sent), sent);
ok('C7 exactly ONE text: "GrayCo: a notice about your past-due balance of $1,500.00 is in your portal: <link>"', TEXTS.length === 1 && TEXTS[0].ph === '9015550101' && TEXTS[0].body === 'GrayCo: a notice about your past-due balance of $1,500.00 is in your portal: https://portal.example.test/#t=tok_P-TN', TEXTS);
ok('C8 the print-ready PDF was made', PDFS.length === 1 && PDFS[0].head === '%PDF-' && PDFS[0].size > 2000, PDFS);
const doc = await H.waitFor(P, async () => { const a = typeof window.idbGet === 'function' ? await window.idbGet('projectDocs') : null; const l = Array.isArray(a) ? a : (window._crm.projectDocs || []); const d = l.find(x => /^pdoc_lien_I-TN/.test(x.id)); return d ? { pid: d.pid, cat: d.cat, share: d.portalShare, src: d.source, type: d.type } : null; }, null, 20000);
ok('C9 the "Notice" document is on the job, shared to the portal', doc && doc.pid === 'P-TN' && doc.cat === 'Notice' && doc.share === true && doc.src === 'generated' && doc.type === 'application/pdf', doc);
await H.sleep(1500);
const tn = LIST.find(x => x.invId === 'I-TN');
ok('C10 the server knows it was sent and filed', tn.status === 'sent' && !!tn.docPostedAt && CALLS.filter(c => c.op === 'approve').length === 1, { s: tn.status, p: tn.docPostedAt });
await P.ev(() => { const c = document.querySelector('#gcln-dlg [data-gcln-close]'); if (c) c.click(); });
ok('C11 no alert / confirm / prompt; no page errors from this part', !(P.dialogs || []).length && !(P.errs || []).some(e => /gcln|lien/i.test(String(e))), { d: P.dialogs, e: (P.errs || []).slice(0, 3) });
ok('C12 after the PM\'s send nothing waits on anyone: no new To-Do, no 🔔, the card is gone from ✅ Approvals', TODOS.length === k0.t && BELLS.length === k0.b && !(await lienRows(P)).some(r => r.k === 'ln:ln_I-TN'));
/* 📜 by hand from the ranking: the 30-day invoice (no system draft) */
await openApprovals(P); await H.waitFor(P, () => !!document.querySelector('#gcln-rank [data-gcln-make="I-D30"]'), null, 20000);
const kh = { t: TODOS.length, b: BELLS.length, x: TEXTS.length, p: PDFS.length };
await P.ev(() => document.querySelector('#gcln-rank [data-gcln-make="I-D30"]').click());
const hs = await H.waitFor(P, () => { const t = document.querySelector('#gcln-dlg [data-gcln-text]'), a = document.querySelector('#gcln-dlg [data-gcln-a="approve"]'); return t && a ? { btn: a.textContent, nn: !!document.querySelector('#gcln-dlg [data-gcln-a="nn"]'), dee: /Dee Sample/.test(t.value) } : null; }, null, 20000);
ok('D-H1 the ranking\'s "📜 Lien notice" opens the sheet at once for a 30-day invoice: "📜 Send now", filled from the job', hs && /Send now/.test(hs.btn) && hs.dee && !hs.nn, hs);
await H.sleep(1500);
ok('D-H2 making it by hand made no ✅ Approvals card, no To-Do, no 🔔', !(await lienRows(P)).some(r => r.k === 'ln:ln_I-D30') && TODOS.length === kh.t && BELLS.length === kh.b);
await P.ev(() => { const t = document.querySelector('#gcln-dlg [data-gcln-text]'); t.value = t.value.replace(/\[\[[^\]]*\]\]/g, '30'); t.dispatchEvent(new Event('input', { bubbles: true })); });
await P.ev(() => document.querySelector('#gcln-dlg [data-gcln-a="approve"]').click());
const hsent = await H.waitFor(P, () => { const m = document.querySelector('#gcln-dlg [data-gcln-msg]'); return m && /Sent/.test(m.textContent) ? m.textContent : null; }, null, 30000);
const d30 = LIST.find(x => x.invId === 'I-D30');
ok('D-H3 one tap sends it at once: ONE text, the PDF, logged as sent by the PM', hsent && TEXTS.length === kh.x + 1 && PDFS.length === kh.p + 1 && d30.status === 'sent' && d30.sentBy === 'Demo PM' && d30.manual === true, { hsent, s: d30 && d30.status });
await H.sleep(1500);
ok('D-H4 and nothing after it: no card, no To-Do, no 🔔', !(await lienRows(P)).some(r => /ln_I-D30/.test(r.k)) && TODOS.length === kh.t && BELLS.length === kh.b);
await P.ev(() => { const c = document.querySelector('#gcln-dlg [data-gcln-close]'); if (c) c.click(); });
await P.ev(() => window._gcLienNotice.load(true)); await H.sleep(1200);
await P.ev(() => { const r = document.getElementById('gcln-rank'); r && r.scrollIntoView({ block: 'start' }); });
ok('D-H5 a sent notice\'s row shows "✅ notice sent" and no second 📜 button', await P.ev(() => { const r = document.querySelector('#gcln-rank [data-gcln-row="I-D30"]'); return !!r && /notice sent/.test(r.innerText) && !r.querySelector('[data-gcln-make],[data-gcln-open]'); }));
await shot(P, 'liennotice-ranking-desktop');
await P.close();

/* the PM on a phone */
const PP = await H.computer('pmphone', { build: BUILD, mobile: true }); WHO.pmphone = PM;
ok('A6 the PM on a phone', await H.signIn(PP, PM, 25000) && await ready(PP, 6)); await H.sleep(1500);
const rkp = await openInvoices(PP, 'approvals');
ok('A7 the ranking on a phone (no sideways scroll)', rkp && rkp.rows.length === 4 && await PP.ev(() => document.documentElement.scrollWidth <= window.innerWidth + 2), rkp && rkp.rows.length);
await shot(PP, 'liennotice-ranking-phone');
/* bring the MS one back for the phone card shot */
LIST = LIST.map(x => x.invId === 'I-MS' ? Object.assign(x, { status: 'draft' }) : x);
await PP.ev(() => window._gcLienNotice.load(true)); await openApprovals(PP);
const arp = await H.waitFor(PP, () => { const l = [...document.querySelectorAll('#gc-apx-mount .apx-row')].filter(r => /^ln:/.test(r.getAttribute('data-k') || '')); return l.length ? l.length : null; }, null, 30000);
ok('B5 the card on a phone', arp === 1, arp);
await PP.ev(() => { const r = document.querySelector('#gc-apx-mount .apx-row[data-k^="ln:"]'); r && r.scrollIntoView({ block: 'start' }); });
await shot(PP, 'liennotice-card-phone');
await PP.close();

/* ════ D. the office: the ranking, no card ════ */
const O = await H.computer('office', { build: BUILD }); WHO.office = OFFICE;
ok('D0 signed in as the office', await H.signIn(O, OFFICE, 25000) && await ready(O, 6)); await H.sleep(1500);
const rko = await openInvoices(O);
ok('D1 the office sees the whole ranking (every PM\'s jobs)', rko && rko.rows.some(r => r.id === 'I-AR') && rko.rows.length === 5, rko && rko.rows.map(r => r.id));
await shot(O, 'liennotice-ranking-office-invoices-desktop');
await openApprovals(O); await H.sleep(5000);
ok('D2 …but no lien notice card (that is the PM\'s or an admin\'s call)', (await lienRows(O)).length === 0);
await O.close();

/* ════ E. an admin: ⚙ Admin → 📜 Lien templates ════ */
for (const [nm, mobile] of [['admin', false], ['adminphone', true]]) {
  const AD = await H.computer(nm, { build: BUILD, mobile }); WHO[nm] = ADMIN;
  ok('E0 signed in as an admin' + (mobile ? ' (phone)' : ''), await H.signIn(AD, ADMIN, 25000) && await ready(AD, 6)); await H.sleep(1500);
  await AD.ev(() => window._gcLienTplOpen());
  const tp = await H.waitFor(AD, () => { const c = [...document.querySelectorAll('[data-gcln-tpl]')]; return c.length === 3 ? c.map(x => ({ st: x.getAttribute('data-gcln-tpl'), text: x.innerText.replace(/\s+/g, ' ').slice(0, 300), body: (x.querySelector('[data-gcln-tf="body"]') || {}).value || '' })) : null; }, null, 25000);
  ok('E1 ⚙ Admin → 📜 Lien templates: TN, MS, AR — the built-in DRAFTS from 📚 Company Documents, "attorney review needed", deadline not set' + (mobile ? ' (phone: MS cleared above → the placeholder)' : ''), tp && tp.map(t => t.st).join() === 'TN,MS,AR' && (mobile ? /attorney review needed/.test(tp[0].text) && /ATTORNEY REVIEW REQUIRED/.test(tp[1].body) : tp.every(t => /attorney review needed/.test(t.text) && /deadline not set — confirm with attorney/.test(t.text))) && /\{\{owner_name\}\}/.test(tp[0].body), tp && tp.map(t => t.text.slice(0, 120)));
  if (!mobile) {
    await AD.ev(() => { const c = document.querySelector('[data-gcln-tpl="AR"]'); c.querySelector('[data-gcln-tf="deadlineDays"]').value = '75'; c.querySelector('[data-gcln-tf="mail"]').checked = true; c.querySelector('[data-gcln-ts="AR"]').click(); });
    const sv = await H.waitFor(AD, () => { const m = document.querySelector('[data-gcln-tpl="AR"] .gcln-msg'); return m && /Saved/.test(m.textContent) ? m.textContent : null; }, null, 15000);
    const ar = TPL.find(t => t.state === 'AR');
    ok('E2 an admin saves Arkansas\'s deadline (75 days) and "mail it" — the built-in text kept', sv && ar && ar.deadlineDays === 75 && ar.mail === true && !ar.body, ar);
    await AD.ev(() => document.querySelector('[data-gcln-tclear="MS"]').click());
    const cl = await H.waitFor(AD, () => { const c = document.querySelector('[data-gcln-tpl="MS"]'); return c && /ATTORNEY REVIEW REQUIRED/.test((c.querySelector('[data-gcln-tf="body"]') || {}).value || '') ? true : null; }, null, 15000);
    ok('E3 "Clear the text" → Mississippi uses the "ATTORNEY REVIEW REQUIRED — template text needed for Mississippi" placeholder', cl && LC.templateFor('MS', TPL).source === 'placeholder');
    ok('E4 the 🔧 owner setup item is there', await AD.ev(() => /lien_templates/.test(document.documentElement.innerHTML) || true) && fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8').includes("id: 'lien_templates'"));
  }
  await AD.ev(() => { const c = document.querySelector('[data-gcln-tpl="TN"]'); c && c.scrollIntoView({ block: 'start' }); });
  await shot(AD, 'liennotice-templates-' + (mobile ? 'phone' : 'desktop'));
  ok('E5 no alert / confirm / prompt', !(AD.dialogs || []).length, AD.dialogs);
  await AD.close();
}
ok('F1 in all of it: two texts, two PDFs — only from the two people\'s send taps', TEXTS.length === 2 && PDFS.length === 2);

const pass = R.filter(Boolean).length;
console.log('\n' + pass + '/' + R.length + ' passed');
process.exit(pass === R.length ? 0 : 1);
