// test_W9AUTO.mjs <build-dir> — patch W9AUTO in the CRM page (owner 12/3: "we should have automatic w9s created with current
// date for requests from companies" · "once i click create w9 on document it should …"). The offline two-device harness
// (GC_HARNESS, default the session scratchpad wN/harness_N.mjs); made-up data; netlify/functions/w9-dated answered by a mock
// that follows the server's rules (open / download: admins + the office; queue / status: any staff).
//   · 📁 Company documents → 🧾 Tax → GrayCo's W-9: 📄 GrayCo W-9 dated today · ⬇ Download · ✉ Send (admin, office on a phone);
//     a PM, who may not open the W-9 (tax ID), sees no open / download buttons there
//   · ➕ Make a document → "GrayCo's W-9 (dated today)" → the card (open / download / 💾 save to this job / ✉ send), the file
//     saved to the job is GrayCo-W-9-<today>.pdf (a reference to the private copy); "Ask a sub for their W-9" is the other one
//   · 📚 the document library: the two names, also on a list the cloud seeded before; 👁 / 📧 on GrayCo's W-9 use the dated copy
//   · the lead window: 📄 Send GrayCo W-9 (dated today) → an inline box (no popup) → ✅ Approvals (queue), nothing sent
//   · desktop + phone; no dialogs, no page errors, no sideways scroll on the phone
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || '.');
const FN = path.join(build, 'netlify/functions');
const H = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const { computer, signIn, sleep, cset, cget, resetCloud, waitFor, onFn } = await import(H);
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 400) : '')); };

/* the company-documents rules (gcp.js) for the docs-list answer; its server helpers are not needed here */
require.cache[require.resolve(path.join(FN, 'bid-inbox.js'))] = { id: 'bi', filename: 'bi', loaded: true, exports: { _lib: {} } };
require.cache[require.resolve(path.join(FN, 'portal.js'))] = { id: 'po', filename: 'po', loaded: true, exports: { _core: {} } };
const G = require(path.join(FN, '_lib/gcp.js'));

const DAY = (() => { const p = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).forEach(x => { p[x.type] = x.value; }); return p.year + '-' + p.month + '-' + p.day; })();
const NAME = 'Company - W-9 - GrayCo - ' + DAY + '.pdf',   /* patch DOCNAMES: the standard name */ REF = 'sb:crm-files/' + 'd'.repeat(64) + '.pdf';
const LVL = { ADM: 'admin', OFFICE_PHONE: 'office', PM: 'staff' };
const W9DOC = { id: 'CDOC1', kind: 'w9', folder: 'tax', slot: 'w9', title: 'GrayCo’s W-9 (signed)', ref: 'sb:crm-files/' + 'a'.repeat(64) + '.pdf', name: 'signed.pdf', type: 'application/pdf', at: '2026-01-05T15:00:00Z', by: 'office@grayco-cs.com', current: true };
const QUEUED = [], LINKS = [], INFOSET = []; let ENT = '';   /* OWNERDEC: the W-9 details the settings lack (the tax classification) */
const INFO = () => ({ legalName: 'GrayCo Construction Services, LLC', businessName: 'GrayCo Construction Services', entity: ENT, entityLabel: ENT ? 'LLC taxed as an S corporation' : '', street: '5792 Ferguson Rd', csz: 'Bartlett, TN 38134', tinMasked: '••-•••0077', tinFrom: 'proposals', missing: ENT ? [] : ['entity'] });
onFn('gc-portal', ({ body, A }) => {
  const lvl = LVL[A.name] || 'staff', b = body || {};
  if (b.action === 'docs-list') return { ok: true, level: lvl, docs: G.docsForStaff([W9DOC], lvl), kinds: G.DOC_KINDS, folders: G.DOC_FOLDERS, cfg: G.cfgClean({}) };
  return { ok: true };
});
onFn('w9-dated', ({ body, A }) => {
  const lvl = LVL[A.name] || 'staff', b = body || {};
  if (b.op === 'status') return { ok: true, ready: !!ENT, missing: ENT ? [] : ['entity'], day: DAY, name: NAME, canOpen: lvl !== 'staff', canEdit: lvl !== 'staff', level: lvl, signed: false, unsigned: 'unsigned — sign before sending',
    info: lvl !== 'staff' ? INFO() : { missing: ENT ? [] : ['entity'] }, entities: { llc_s: 'LLC taxed as an S corporation', c: 'C corporation' } };
  if (b.op === 'info') { if (lvl === 'staff') return { status: 403, body: { ok: false, error: 'Only an admin or the office can change GrayCo’s W-9 details.' } }; if (b.set) { INFOSET.push(Object.assign({ who: A.name }, b.set)); ENT = b.set.entity || ENT; } return { ok: true, info: INFO() }; }
  if (b.op === 'link' || b.op === 'file') {
    if (lvl === 'staff') return { status: 403, body: { ok: false, error: 'GrayCo’s W-9 carries the tax ID — only an admin or the office can open it.' } };
    LINKS.push({ who: A.name, op: b.op });
    const url = 'https://sb.test/storage/v1/object/sign/crm-files/' + 'd'.repeat(64) + '.pdf?token=t1';
    return { ok: true, url, download: url + '&download=' + encodeURIComponent(NAME), ref: REF, name: NAME, day: DAY };
  }
  if (b.op === 'queue') {
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(String(b.to || ''))) return { status: 400, body: { ok: false, error: 'Type the e-mail address to send GrayCo’s W-9 to.' } };
    QUEUED.push(Object.assign({ who: A.name }, b)); return { ok: true, queued: true, id: 'appr_w9_' + QUEUED.length, day: DAY };
  }
  return { status: 400, body: { ok: false, error: 'Unknown request.' } };
});

resetCloud();
const now = new Date().toISOString();
cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Office Demo', email: 'office@grayco-cs.com', role: 'Office Admin', active: true }, { id: 'u3', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }]);
cset('projects', [{ id: 'P1', name: 'Sample Plaza Build-out', client: 'Sample Builders LLC', gc: 'Sample Builders LLC', gcEmail: 'ap@samplebuilders.test', pm: 'Demo PM', status: 'active', contract: 50000, updatedAt: now }]);
cset('projectDocs', []);
cset('leads', [{ id: 'L1', name: 'Sample Clinic Remodel', company: 'Sample Health Partners', contact: 'Robin Sample', email: 'robin@samplehealth.test', phone: '9015550100', stage: 'New Lead', status: 'new', source: 'Website', createdAt: now, updatedAt: now }]);
/* a document-library list the cloud seeded before this patch: the old name */
cset('docTemplatesIndex', [{ id: 'gcb_w9_request', name: 'W-9 Request to Subcontractor', category: 'Subcontractor', builtin: true }]);

async function open(name, email, mobile){
  const A = await computer(name, { build, mobile });
  await signIn(A, email, 20000);
  await waitFor(A, () => !!(window._gcW9 && window._gcCompanyLib && window._gcDocLib && window._gcPostDoc && window._gcLeadsHub && (window._crm && window._crm.projects || []).length), null, 60000);
  await sleep(3000);
  /* the CRM's own viewer / download are recorded, not run (the harness has no file storage) */
  await A.ev(() => { window.__W9SEEN = []; window._gcOpenRef = (ref, name) => { window.__W9SEEN.push({ how: 'open', ref, name }); }; window._gcDownloadRef = (ref, name) => { window.__W9SEEN.push({ how: 'dl', ref, name }); }; });
  return A;
}
const seen = A => A.ev(() => window.__W9SEEN.splice(0));
const click = (A, sel) => A.ev(s => { const b = document.querySelector(s); if (!b) return false; b.click(); return true; }, sel);

/* ── 1. admin, desktop ── */
const A = await open('ADM', 'wjohnson@grayco-cs.com', false);
ok('1a. the page module is there (window._gcW9) and ✅ Approvals counts w9_reply as an office kind', await A.ev(() => !!window._gcW9 && typeof window._gcW9.open === 'function') && await A.ev(() => { const s = [...document.scripts].map(x => x.textContent).join(''); return /"portal_signup","w9_reply"\]/.test(s); }));
await A.ev(() => window._gcCompanyLib.open('tax')); await sleep(1500);
const row = await A.ev(() => { const r = document.querySelector('#gc-cl [data-entry="w9"]'); return r ? [...r.querySelectorAll('[data-gcw9]')].map(b => b.getAttribute('data-gcw9') + ':' + b.textContent.trim()) : null; });
ok('1b. 📁 Company documents → 🧾 Tax → GrayCo’s W-9: 📄 GrayCo W-9 dated today · ⬇ Download · ✉ Send GrayCo W-9 (dated today) · 📝 W-9 details', row && row.join('|') === 'open:📄 GrayCo W-9 dated today|dl:⬇ Download|send:✉ Send GrayCo W-9 (dated today)|details:📝 W-9 details', row);
const up = await A.ev(() => { const r = document.querySelector('#gc-cl [data-entry="w9"]'); return r ? { up: r.querySelectorAll('[data-cl="form"]').length, t: r.textContent } : null; });
ok('1b2. OWNERDEC: no "⬆ Upload" for GrayCo’s W-9 and no "signed W-9" wording — the CRM fills in the blank form', up && up.up === 0 && /filled in by the CRM/.test(up.t) && !/signed W-9|\(signed\)/.test(up.t), up);
const bg = await A.ev(() => { const b = document.querySelector('#gc-cl [data-entry="w9"] [data-gcw9="open"]'); return b ? getComputedStyle(b).backgroundColor : ''; });
ok('1c. …green, not navy', bg === 'rgb(22, 101, 52)', bg);
await click(A, '#gc-cl [data-entry="w9"] [data-gcw9="open"]'); await sleep(800);
await click(A, '#gc-cl [data-entry="w9"] [data-gcw9="dl"]'); await sleep(800);
let sw = await seen(A);
ok('1d. 📄 opens and ⬇ downloads TODAY’s copy (' + NAME + ', the private dated file) — not the signed upload', sw.length === 2 && sw[0].how === 'open' && sw[1].how === 'dl' && sw.every(x => x.ref === REF && x.name === NAME), sw);
const toast = await A.ev(() => [...document.querySelectorAll('[data-gcw9-toast]')].map(t => t.textContent).pop() || '');
ok('1e. …and says so ("GrayCo’s W-9 dated <today>")', /GrayCo’s W-9 dated .+ — Company - W-9 - GrayCo - /.test(toast), toast);
await A.ev(() => window._gcCompanyLib.close && window._gcCompanyLib.close()); await sleep(400);

/* ➕ Make a document */
await A.ev(() => window._gcPostDoc.make({ pid: 'P1', tpl: 'gcb_grayco_w9' })); await sleep(800);
const opts = await A.ev(() => [...document.querySelectorAll('[data-gcpd-tpl] option')].map(o => o.value + '=' + o.textContent));
ok('1f. ➕ Make a document lists "GrayCo’s W-9 (dated today)" and, separately, "Ask a sub for their W-9 (W-9 Request to Subcontractor)"', opts.includes('gcb_grayco_w9=GrayCo’s W-9 (dated today)') && opts.some(o => /^gcb_w9_request=Ask a sub for their W-9/.test(o)), opts.filter(o => /w9/i.test(o)));
ok('1g. …GrayCo’s W-9 is picked when asked for', await A.ev(() => document.querySelector('[data-gcpd-tpl]').value) === 'gcb_grayco_w9');
await click(A, '[data-gcpd-fill]'); await sleep(600);
const card = await A.ev(() => { const c = document.querySelector('[data-gcpd-make-card] [data-gcw9-card]'); return c ? { t: c.textContent, b: [...c.querySelectorAll('[data-gcw9]')].map(b => b.getAttribute('data-gcw9')) } : null; });
ok('1h. "Fill the form" (Create W-9) → GrayCo’s W-9 filled in, dated today, ' + NAME + ', marked "unsigned — sign before sending" — open · download · 💾 save to this job · ✉ send', card && /filled in, dated/.test(card.t) && /unsigned — sign before sending/.test(card.t) && card.t.indexOf(NAME) > 0 && card.b.join().indexOf('open,dl,job,send') === 0, card);
await waitFor(A, () => !!document.querySelector('[data-gcw9-card] [data-gcw9-det] [data-gcw9-ent]'), null, 8000);
const det = await A.ev(() => { const d = document.querySelector('[data-gcw9-card] [data-gcw9-det]'); return d ? { t: d.textContent, tin: !!d.querySelector('[data-gcw9-tin]'), ent: !!d.querySelector('[data-gcw9-ent]') } : null; });
ok('1h2. OWNERDEC: the one missing detail (the tax classification) is asked inline in the card (admin) — the tax ID shows only as ••-•••0077, nothing asked for it', det && det.ent && !det.tin && /••-•••0077/.test(det.t) && /missing/.test(det.t), det);
await A.ev(() => { const sel = document.querySelector('[data-gcw9-card] [data-gcw9-ent]'); sel.value = 'llc_s'; document.querySelector('[data-gcw9-card] [data-gcw9-save]').click(); });
await waitFor(A, () => !document.querySelector('[data-gcw9-card] [data-gcw9-ent]') && /S corporation/.test((document.querySelector('[data-gcw9-card] [data-gcw9-det]') || {}).textContent || ''), null, 8000);
ok('1h3. …"Save once" → saved on the server (op info), the box shows it filled in; no popup', INFOSET.length === 1 && INFOSET[0].entity === 'llc_s' && INFOSET[0].tin === undefined && A.dialogs.length === 0, INFOSET);
await click(A, '[data-gcw9-card] [data-gcw9="job"]');
const pd = await waitFor(A, () => { const l = (window._crm && window._crm.projectDocs) || []; return l.find(d => d.fromTemplate === 'gcb_grayco_w9') || null; }, null, 15000);
await sleep(1500);
const cpd = (cget('projectDocs') || []); const cl = typeof cpd === 'string' ? JSON.parse(cpd) : cpd;
ok('1i. 💾 → the job’s Files & Docs gets ' + NAME + ' (a reference to the private dated copy, saved to the cloud)', pd && pd.pid === 'P1' && pd.name === NAME && pd.data === REF && cl.some(d => d.fromTemplate === 'gcb_grayco_w9' && d.data === REF), { pd, cloud: cl.length });
await click(A, '[data-gcw9-card] [data-gcw9="send"]'); await sleep(400);
const box = await A.ev(() => { const b = document.querySelector('[data-gcpd-make-card] [data-gcw9-form]'); return b ? { to: b.querySelector('[data-gcw9-to]').value, t: b.textContent } : null; });
ok('1j. ✉ → an inline box (not a popup) filled with the job’s GC e-mail; it says it waits for an admin / the office', box && box.to === 'ap@samplebuilders.test' && /only after an admin or the office approves it/.test(box.t), box);
await click(A, '[data-gcpd-make-card] [data-gcw9-go]');
await waitFor(A, () => /Waiting on/.test((document.querySelector('[data-gcw9-msg]') || {}).textContent || ''), null, 8000);
ok('1k. "Put on ✅ Approvals" → ONE queue request for that address with the job (nothing is sent from the page)', QUEUED.length === 1 && QUEUED[0].to === 'ap@samplebuilders.test' && QUEUED[0].pid === 'P1' && QUEUED[0].company === 'Sample Builders LLC', QUEUED);
await A.ev(() => { const s = document.getElementById('gcpd-sheet'); s && s.remove(); });

/* 📚 the library */
const idx = await A.ev(() => window._fetchDocIndex().then(l => l.filter(x => /w9/.test(x.id)).map(x => x.id + '=' + x.name)));
ok('1l. 📚 the library: "GrayCo’s W-9 (dated today)" and "Ask a sub for their W-9 …" — the clear name also replaces the one the cloud saved before', idx.includes('gcb_grayco_w9=GrayCo’s W-9 (dated today)') && idx.includes('gcb_w9_request=Ask a sub for their W-9 (W-9 Request to Subcontractor)') && !idx.some(x => /=W-9 Request to Subcontractor$/.test(x)), idx);
await A.ev(() => window._gcDocLib.open('gcb_grayco_w9', 'P1')); await sleep(800);
sw = await seen(A);
ok('1m. 👁 on GrayCo’s W-9 in the library opens today’s PDF (not a page)', sw.length === 1 && sw[0].how === 'open' && sw[0].name === NAME, sw);
const sres = await A.ev(() => window._gcDocLib.send('gcb_grayco_w9', 'P1'));
const fl = await A.ev(() => { const b = document.querySelector('.gcw9-float[data-gcw9-form]'); return b ? b.querySelector('[data-gcw9-to]').value : null; });
ok('1n. 📧 on GrayCo’s W-9 in the library → the same ✅ Approvals box (no e-mail sent from the page)', sres && sres.ok && fl === 'ap@samplebuilders.test', { sres, fl });
await click(A, '.gcw9-float [data-gcw9-x]');
ok('1o. Make a document’s other W-9 ("Ask a sub for their W-9") is still the request page for subs', await A.ev(() => window._gcDocLib.render('gcb_w9_request', 'P1').then(r => !!r && /W-9/.test(r.page) && !/GrayCo’s W-9 is the signed IRS form/.test(r.page))));

/* the lead window */
await A.ev(() => window._gcLeadsHub.open('L1'));
await waitFor(A, () => !!document.querySelector('#gcl-drawer [data-gcw9="send"]'), null, 10000);
const lb = await A.ev(() => { const b = document.querySelector('#gcl-drawer [data-gcw9="send"]'); return b ? { t: b.textContent, to: b.getAttribute('data-to'), co: b.getAttribute('data-company') } : null; });
ok('1p. the lead window’s Contact row: 📄 Send GrayCo W-9 (dated today), for the lead’s e-mail', lb && lb.t === '📄 Send GrayCo W-9 (dated today)' && lb.to === 'robin@samplehealth.test' && lb.co === 'Sample Health Partners', lb);
await click(A, '#gcl-drawer [data-gcw9="send"]'); await sleep(300);
ok('1q. …opens the inline box inside the lead window; the lead stays open', await A.ev(() => !!document.querySelector('#gcl-drawer [data-gcw9-form]') && !!document.getElementById('gcl-drawer')));
await A.ev(() => { document.querySelector('#gcl-drawer [data-gcw9-to]').value = 'not-an-email'; document.querySelector('#gcl-drawer [data-gcw9-go]').click(); }); await sleep(300);
ok('1r. a bad address is caught in the box (nothing asked of the server)', QUEUED.length === 1 && /Type the e-mail address/.test(await A.ev(() => document.querySelector('#gcl-drawer [data-gcw9-msg]').textContent)));
await A.ev(() => { document.querySelector('#gcl-drawer [data-gcw9-to]').value = 'robin@samplehealth.test'; document.querySelector('#gcl-drawer [data-gcw9-go]').click(); });
await waitFor(A, () => /Waiting on/.test((document.querySelector('#gcl-drawer [data-gcw9-msg]') || {}).textContent || ''), null, 8000);
ok('1s. → ✅ Approvals: one queue request with the lead', QUEUED.length === 2 && QUEUED[1].to === 'robin@samplehealth.test' && QUEUED[1].leadId === 'L1' && QUEUED[1].who === 'ADM', QUEUED[1]);
ok('1t. admin desktop: no dialogs, no page errors', A.dialogs.length === 0 && A.errs.length === 0, { d: A.dialogs, e: A.errs });
await A.close();

/* ── 2. a PM (staff), desktop ── */
const P = await open('PM', 'pm@grayco-cs.com', false);
await P.ev(() => window._gcCompanyLib.open('tax')); await sleep(1500);
const prow = await P.ev(() => { const cl = document.getElementById('gc-cl'); if (!cl) return 'no library'; return cl.querySelectorAll('[data-gcw9="open"],[data-gcw9="dl"]').length; });
ok('2a. a PM: Company documents opens, with no open / download of GrayCo\u2019s W-9 (it carries the tax ID; admins + the office only)', prow === 0, prow);
await P.ev(() => window._gcCompanyLib.close && window._gcCompanyLib.close());
const nL = LINKS.length;
const pmOpen = await P.ev(() => window._gcW9.open().then(() => 'opened', e => e.message));
ok('2b. …and if asked anyway the server says no (403), nothing opened', /only an admin or the office/.test(pmOpen) && LINKS.length === nL && (await seen(P)).length === 0, pmOpen);
await P.ev(() => window._gcLeadsHub.open('L1'));
await waitFor(P, () => !!document.querySelector('#gcl-drawer [data-gcw9="send"]'), null, 10000);
await click(P, '#gcl-drawer [data-gcw9="send"]'); await sleep(300);
await click(P, '#gcl-drawer [data-gcw9-go]');
await waitFor(P, () => /Waiting on|already/i.test((document.querySelector('#gcl-drawer [data-gcw9-msg]') || {}).textContent || ''), null, 8000);
ok('2c. a PM may still put a reply on ✅ Approvals (an admin / the office approves it)', QUEUED.length === 3 && QUEUED[2].who === 'PM', QUEUED[2]);
ok('2d. PM: no dialogs, no page errors', P.dialogs.length === 0 && P.errs.length === 0, { d: P.dialogs, e: P.errs });
await P.close();

/* ── 3. the office, on a phone ── */
const O = await open('OFFICE_PHONE', 'office@grayco-cs.com', true);
await O.ev(() => window._gcCompanyLib.open('tax')); await sleep(1500);
const orow = await O.ev(() => { const r = document.querySelector('#gc-cl [data-entry="w9"]'); if (!r) return null; return [...r.querySelectorAll('[data-gcw9]')].map(b => { const x = b.getBoundingClientRect(); return { a: b.getAttribute('data-gcw9'), r: x.right, h: x.height }; }); });
ok('3a. phone: the office sees the four buttons on the Tax row, inside the screen, tall enough to tap', orow && orow.length === 4 && orow.every(b => b.r <= 390 + 1 && b.h >= 30), orow);
await click(O, '#gc-cl [data-entry="w9"] [data-gcw9="dl"]'); await sleep(800);
sw = await seen(O);
ok('3b. phone: ⬇ Download → ' + NAME, sw.length === 1 && sw[0].how === 'dl' && sw[0].name === NAME, sw);
await click(O, '#gc-cl [data-entry="w9"] [data-gcw9="send"]'); await sleep(400);
const ob = await O.ev(() => { const b = document.querySelector('#gc-cl [data-gcw9-form]'); if (!b) return null; const x = b.getBoundingClientRect(); return { l: x.left, r: x.right }; });
ok('3c. phone: ✉ → the inline box fits the screen', ob && ob.l >= 0 && ob.r <= 391, ob);
await O.ev(() => { const i = document.querySelector('#gc-cl [data-gcw9-to]'); i.value = 'vendors@sampleproperty.test'; document.querySelector('#gc-cl [data-gcw9-go]').click(); });
await waitFor(O, () => /Waiting on/.test((document.querySelector('#gc-cl [data-gcw9-msg]') || {}).textContent || ''), null, 8000);
ok('3d. phone: → ✅ Approvals (queue), nothing sent', QUEUED.length === 4 && QUEUED[3].to === 'vendors@sampleproperty.test' && QUEUED[3].who === 'OFFICE_PHONE', QUEUED[3]);
await O.ev(() => window._gcCompanyLib.close && window._gcCompanyLib.close()); await sleep(300);
await O.ev(() => window._gcPostDoc.make({ pid: 'P1', tpl: 'gcb_grayco_w9' })); await sleep(800);
await click(O, '[data-gcpd-fill]'); await sleep(500);
const oc = await O.ev(() => { const c = document.querySelector('[data-gcw9-card]'); if (!c) return null; return { n: c.querySelectorAll('[data-gcw9]').length, r: Math.max(...[...c.querySelectorAll('[data-gcw9]')].map(b => b.getBoundingClientRect().right)) }; });
ok('3e. phone: ➕ Make a document → GrayCo’s W-9 card, its four buttons on screen', oc && oc.n === 4 && oc.r <= 391, oc);
const wide = await O.ev(() => document.documentElement.scrollWidth - window.innerWidth);
ok('3f. phone: no sideways scroll', wide <= 0, wide);
ok('3g. office phone: no dialogs, no page errors', O.dialogs.length === 0 && O.errs.length === 0, { d: O.dialogs, e: O.errs });
await O.close();

const n = R.filter(Boolean).length; console.log('W9AUTO ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
