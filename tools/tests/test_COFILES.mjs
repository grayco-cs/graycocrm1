// test_COFILES.mjs <build-dir> — patch COFILES (owner 12/11, on 📄 Post job files: "be able to add company files here too, this is a resume,
// some are contracts some are other documents" — the reader had filed Gabriela_Tostado_Resume.pdf to a job as a Permit).
//   A (node): the shared reader (_lib/cofiles.js), doc-post's coRoute through the REAL read path (a résumé that names a job's address and
//     the word "permit" is never a job), the library's rules (_lib/gcp.js): 'hiring' = Admin / Owner + the Office Manager only, never a
//     portal, the ⚙ Settings pulldown cannot open a résumé up, a new category moves it.
//   B (browser, offline harness GC_HARNESS, made-up data): admin — the 🏢 Company files chip files a vendor agreement in 📁 Company
//     documents (Company contract, admins + office), the category changes after filing, ↩ Undo archives it (kept), POSTED TODAY says
//     "→ Company files · …"; 🔎 Auto — Jordan_Sample_Resume.pdf → Company files · Résumé / hiring, nothing on any job.
//   C: a PM — no chip, an Auto résumé is NOT put on a job (left for the office), the résumé is not in his 📁 Company documents; the office
//     (Office Manager sign-in) sees it on a phone (screenshot). No alert / confirm / prompt, no page errors.
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/cofiles';
const build = path.resolve(process.argv[2] || '.');
const FN = path.join(build, 'netlify/functions');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 800) : '')); } };
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}

/* the server, in memory (no network): the kv behind gc-portal's company library */
const kv = {};
const fakeLib = { kvGet: async k => kv[k], kvCas: async (k, fn) => { const nv = fn(kv[k] === undefined ? undefined : JSON.parse(JSON.stringify(kv[k]))); if (nv !== undefined) kv[k] = nv; return { value: kv[k] }; }, alertsApi: () => ({ recipients: async () => [] }), sb: async () => ({ ok: false }) };
require.cache[require.resolve(path.join(FN, 'bid-inbox.js'))] = { id: 'bi', filename: 'bi', loaded: true, exports: { _lib: fakeLib } };
const G = require(path.join(FN, '_lib/gcp.js'));
const CF = require(path.join(FN, '_lib/cofiles.js'));
const DOCPOST = require(path.join(FN, 'doc-post.js'));
const sel = require(path.join(FN, 'selections.js'))._sel;
const pdf = (head, title, lines) => sel.buildPdf([{ t: 'title', text: head }, { t: 'h', text: title }].concat(lines.map(x => ({ t: 'p', text: x }))));
const FILES = new Map();
const ref = (buf, ext) => { const r = 'sb:crm-files/' + crypto.createHash('sha256').update(buf).digest('hex') + '.' + (ext || 'pdf'); FILES.set(r, { buf, ext: ext || 'pdf' }); return r; };
/* the owner's case: a résumé that names a job's street and the word "permit" (what fooled the reader) */
const RESUME = pdf('Jordan Sample', 'Résumé', ['101 Demo St, Memphis, TN 38103 · 901-555-0199', 'Professional Summary: carpenter, 8 years', 'Work Experience: 2019 to present — framing, permit drawings',
  'Education: Demo Technical College', 'Skills: framing, drywall, OSHA 10', 'References available on request']);
const VENDOR = pdf('Sample Supply Co', 'Vendor Agreement', ['Between Sample Supply Co and GrayCo Construction Services', 'Term: 12 months']);
const MYSTERY = pdf('GrayCo Construction Services', 'Notes', ['Things to remember']);
const PERMIT = pdf('City of Memphis', 'Building Permit', ['Permit No: 2041', 'Property address: 101 Demo St, Memphis, TN 38103']);
const DATA = { projects: [{ id: 'P1', name: 'Sample Roof', client: 'Test Client One', address: '101 Demo St, Memphis, TN 38103', autoPO: 'O046', pm: 'Demo PM', status: 'Active' }], subs: [], vendors: [] };

console.log('A. node — the reader, doc-post coRoute, the library rules');
{
  const g = n => CF.guess(n, '');
  ok(g('Gabriela_Tostado_Resume.pdf').cat === 'resume' && g('Gabriela_Tostado_Resume.pdf').sure && g('Jordan_Sample_Resume.pdf').cat === 'resume' && g('John Smith CV.pdf').cat === 'resume' && g('Employment Application - Demo.pdf').cat === 'resume', 'résumés / CVs / applications → Résumé / hiring, always sure');
  ok(g('Vendor Agreement - Sample Supply.pdf').cat === 'contract' && g('Office Lease Agreement 2027.pdf').cat === 'contract' && g('Employee Handbook.pdf').cat === 'policy' && g('GrayCo W-9.pdf').cat === 'tax' && g('GrayCo COI 2027.pdf').cat === 'insurance' && g('GrayCo TN Contractor License.pdf').cat === 'license', 'company contract / handbook / GrayCo W-9 / COI / license by name');
  ok(!g('Permit 2041.pdf') && !g('Smith Residence Contract.pdf') && !g('Subcontract Agreement - Drywall.pdf') && !g('W-9 Test Drywall.pdf') && !g('Change Order 3.pdf') && g('Service Agreement.pdf').sure === false, 'job papers / a sub\'s W-9 stay job papers; a plain "Service Agreement" is only a maybe');
  const crm = DATA;
  const rr = ref(RESUME), rp = ref(PERMIT), rv = ref(VENDOR);
  const r1 = await DOCPOST._t.readOne({ ref: rr, name: 'Jordan_Sample_Resume.pdf', mime: 'application/pdf' }, {}, crm, async r => FILES.get(r) || null);
  ok(r1.ok && r1.match.company && r1.match.company.cat === 'resume' && r1.match.certain && !r1.match.job.pid && r1.match.dest.customer === false && r1.match.dest.sub === false && !r1.read.fill, 'Auto read: the résumé (names 101 Demo St + "permit") → Company files · Résumé, no job, no portal', r1.match);
  const r1b = await DOCPOST._t.readOne({ ref: rr, name: 'scan 0042.pdf', mime: 'application/pdf' }, {}, crm, async r => FILES.get(r) || null);
  ok(r1b.match.company && r1b.match.company.cat === 'resume' && !r1b.match.job.pid, 'the same résumé named "scan 0042.pdf" is recognised by its words', r1b.match.company);
  const r2 = await DOCPOST._t.readOne({ ref: rp, name: 'Permit 2041.pdf', mime: 'application/pdf' }, {}, crm, async r => FILES.get(r) || null);
  ok(!r2.match.company && r2.match.job.pid === 'P1' && r2.match.kind === 'permit', 'a real permit still goes to its job (Permits)', r2.match.job);
  const r3 = await DOCPOST._t.readOne({ ref: rv, name: 'Service Agreement.pdf', mime: 'application/pdf' }, {}, crm, async r => FILES.get(r) || null);
  ok(r3.match.company && !r3.match.certain && r3.match.question && r3.match.question.kind === 'kind' && r3.match.question.choices[0].id === 'co_contract' && /No — it is for a job/.test(r3.match.question.choices[2].label), 'not sure → the one question (🏢 Company files · Company contract / Other / No — it is for a job)', r3.match.question);
  const r4 = await DOCPOST._t.readOne({ ref: rv, name: 'Service Agreement.pdf', mime: 'application/pdf' }, { kind: 'co_contract' }, crm, async r => FILES.get(r) || null);
  ok(r4.match.company && r4.match.company.cat === 'contract' && r4.match.certain, 'the answer "🏢 Company files · Company contract" (kind co_contract) comes back certain');
  const r5 = await DOCPOST._t.readOne({ ref: rr, name: 'Jordan_Sample_Resume.pdf', mime: 'application/pdf' }, { pid: 'P1' }, crm, async r => FILES.get(r) || null);
  ok(!r5.match.company && r5.match.job.pid === 'P1', 'a job the person picked is left to the person (no override)');

  const who = { email: 'office@grayco-cs.com' }, R = 'sb:crm-files/' + 'a'.repeat(64) + '.pdf';
  const h = (await G.docAdd({}, { kind: 'hr', folder: 'hr', title: 'Jordan Sample Resume', ref: R, name: 'Jordan_Sample_Resume.pdf', access: 'hiring', shareGc: true, cocat: 'resume' }, who)).out;
  const c = (await G.docAdd({}, { kind: 'legal', folder: 'legal', title: 'Vendor Agreement', ref: R, name: 'Vendor Agreement.pdf', access: 'office', shareGc: false, cocat: 'contract' }, who)).out;
  const all = await G.companyDocs(true), rh = all.find(d => d.id === h.doc.id);
  ok(rh.access === 'hiring' && rh.shareGc === false && rh.cocat === 'resume' && G.docFolder(rh) === 'hr', 'docs-add keeps access "hiring" (shareGc forced off) and the category', rh);
  const t = (lvl, hire) => G.docsForStaff(all, lvl, hire).map(d => d.title);
  ok(t('admin', true).includes('Jordan Sample Resume') && t('office', true).includes('Jordan Sample Resume') && !t('office', false).includes('Jordan Sample Resume') && !t('staff', false).includes('Jordan Sample Resume') && t('office', false).includes('Vendor Agreement') && !t('staff', false).includes('Vendor Agreement'),
    'résumé: admin + Office Manager only (not other office, not staff); company contract: admin + office', { a: t('admin', true), o: t('office', false), s: t('staff', false) });
  ok(!G.docsForGc(all).some(d => d.id === h.doc.id) && !G.docShared(Object.assign({}, rh, { shareGc: true })), 'a résumé never reaches a GC / portal view');
  await G.docFlags({ id: h.doc.id, access: 'all', shareGc: true }, who);
  let rh2 = (await G.companyDocs(true)).find(d => d.id === h.doc.id);
  ok(rh2.access === 'hiring' && rh2.shareGc === false, 'the old ⚙ Settings pulldown (access all / share with GCs) cannot open a résumé up', rh2);
  await G.docFlags({ id: c.doc.id, cat: 'insurance' }, who);
  const rc2 = (await G.companyDocs(true)).find(d => d.id === c.doc.id);
  ok(rc2.folder === 'insurance' && rc2.cocat === 'insurance' && rc2.access === 'office' && rc2.kind === 'other', 'a new category moves it (folder, kind, who sees it) — never kind "coi" (that one e-mails GCs)', rc2);
  ok(CF.hireOk({ admin: true }) && CF.hireOk({ email: 'office@grayco-cs.com' }) && CF.hireOk({ role: 'Office Manager' }) && CF.hireOk({ role: 'Owner' }) && !CF.hireOk({ role: 'Office Assistant' }) && !CF.hireOk({ role: 'Project Manager' }), 'who may see résumés: Admin / Owner, the Office Manager — not an office assistant or a PM');
  for (const k of Object.keys(kv)) delete kv[k];
}

/* ── B / C. browser ─────────────────────────────────────────────────────────── */
const H = await import(pathToFileURL(HARNESS).href);
const { sleep, waitFor } = H;
const acct = n => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === n);
const NICK = acct('Nick Gray'), OFFICE = acct('Office Demo'), PM = acct('Demo PM');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Office Demo', email: OFFICE, role: 'Office', active: true }, { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
H.cset('projects', DATA.projects.map(p => Object.assign({ type: 'Roofing', updatedAt: ago(1) }, p)));
H.cset('projectDocs', []); H.cset('schedule', []); H.cset('leads', []); H.cset('subs', []);

const SRV = { calls: [] };
let PAGE = null;
H.onFn('doc-post', async ({ body, A }) => {
  if (body && body.action === 'read') {
    const pg = (A && A.page && A.page()) || PAGE;
    const crm = await pg.evaluate(() => ({ projects: (window._crm && window._crm.projects) || [], subs: [], vendors: [] }));
    const items = []; for (const it of (body.items || [])) items.push(await DOCPOST._t.readOne(it, body, crm, async r => FILES.get(r) || null));
    return { ok: true, items };
  }
  if (body && body.action === 'text') return { ok: true, items: (body.items || []).map(it => ({ ref: it.ref, ok: true, text: '', via: '' })) };
  if (body && body.action === 'signed') return { ok: true, items: [] };
  return { ok: true };
});
/* gc-portal's docs-* — the REAL library rules (gcp.js) over the in-memory kv; level / Office Manager from the harness account */
async function mockPortal(c){
  await c.ctx.route('**/.netlify/functions/gc-portal', async r => {
    const req = r.request(); const tok = (req.headers()['authorization'] || '').replace(/^Bearer /, '');
    const m = /^utok-(u-[a-z0-9]+)-\d+$/.exec(tok); const em = m && Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === m[1]);
    const role = em ? H.ACCOUNTS[em].role : ''; const lvl = role === 'admin' ? 'admin' : role === 'office' ? 'office' : role ? 'staff' : '';
    const hire = lvl === 'admin' || (lvl === 'office' && CF.hireOk({ email: em }));
    const J = (st, b) => r.fulfill({ status: st, contentType: 'application/json', body: JSON.stringify(b) });
    if (!lvl) return J(401, { ok: false, error: 'Sign in' });
    let b = {}; try { b = JSON.parse(req.postData() || '{}'); } catch (e) {}
    SRV.calls.push(Object.assign({ who: em }, b));
    if (b.action === 'docs-list') return J(200, { ok: true, level: lvl, hire, docs: G.docsForStaff(await G.companyDocs(lvl !== 'staff'), lvl, hire), kinds: G.DOC_KINDS, folders: G.DOC_FOLDERS, cfg: G.cfgClean({}) });
    if (/^docs-(add|flags|remove|cfg)$/.test(b.action) && lvl === 'staff') return J(403, { ok: false, error: 'Only an admin or the office can change the company documents.' });
    const x = b.action === 'docs-add' ? await G.docAdd({}, b, { email: em }) : b.action === 'docs-flags' ? await G.docFlags(b, { email: em }) : b.action === 'docs-remove' ? await G.docRemove(b, { email: em }) : { code: 200, out: { ok: true } };
    return J(x.code, x.out);
  });
}
const OPEN = [];
async function computer(email, who, mobile){
  const c = await H.computer(who, { build, mobile: !!mobile }); OPEN.push(c);
  await mockPortal(c);
  await H.signIn(c, email, 15000);
  await waitFor(c, () => (window._crm && window._crm.projects || []).length >= 1 && !!window._gcPostDoc && !!window._gcDocUnify && !!window._gcCompanyLib && !!window._gcCoFiles, null, 60000);
  await c.page().exposeFunction('nodeStore', async (b64, name) => { const buf = Buffer.from(b64, 'base64'); const ext = (/\.([a-z0-9]+)$/i.exec(name) || [, 'pdf'])[1].toLowerCase(); return { ref: ref(buf, ext), type: 'application/pdf', size: buf.length }; });
  await c.ev(() => { window._gcStoreFile = async (f, o) => { const b = new Uint8Array(await f.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return window.nodeStore(btoa(s), (o && o.name) || f.name); }; window._gcFilesUploadNow = async () => {}; });
  await c.ev(() => window._gcCompanyLib.refresh());
  await sleep(800);
  return c;
}
async function shot(c, name, w, h){
  try { const cdp = await c.ctx.newCDPSession(c.page()); await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: w < 600 }); await sleep(300);
    await c.page().screenshot({ path: path.join(SHOTS, name) }); await cdp.send('Emulation.clearDeviceMetricsOverride'); } catch (e) { console.log('    (screenshot ' + name + ': ' + e.message + ')'); }
}
const card = (c, name) => c.ev(n => { const x = [...document.querySelectorAll('#gcpd-sheet [data-gcpd-card]')].find(e => (e.textContent || '').includes(n)); return x ? x.innerText : ''; }, name);
const kvDocs = () => (kv['gc_company_docs'] || []);
const pdocs = c => c.ev(async () => ((await window.idbGet('projectDocs')) || []).concat((window._crm && window._crm.projectDocs) || []).map(d => d.name));

try {
  console.log('B. admin — 🏢 Company files chip, 🔎 Auto résumé');
  const a = await computer(NICK, 'nick'); PAGE = a.page();
  await a.ev(() => { try { localStorage.setItem('gc_du_recent', JSON.stringify(['P1'])); } catch (e) {} window._gcPostDoc.open({}); });
  const chip0 = await waitFor(a, () => { const w = document.querySelector('#gcpd-sheet [data-gcdu-chooser]'); return w && w.querySelector('[data-cofiles-chip]') ? w.innerText : null; }, null, 8000);
  ok(!!chip0 && /🔎 Auto — read each file/.test(chip0) && /🏢 Company files \(not a job\)/.test(chip0), 'the sheet shows 🏢 Company files (not a job) next to 🔎 Auto', chip0);
  await a.ev(() => document.querySelector('#gcpd-sheet [data-gcdu-change]').click());
  const chips = await a.ev(() => [...document.querySelectorAll('#gcpd-sheet .gcdu-chips button')].map(b => b.textContent));
  ok(chips[0] === '🔎 Auto — read each file' && chips[1] === '🏢 Company files (not a job)' && chips.some(t => /Sample Roof/.test(t)), 'in the chips row too: Auto · Company files · the job chips', chips);
  await a.ev(() => document.querySelector('#gcpd-sheet .gcdu-chips [data-cofiles-chip]').click());
  const st1 = await a.ev(() => ({ on: window._gcCoFiles.on(), cur: document.querySelector('#gcpd-sheet [data-gcdu-cur]').textContent, bar: !!document.querySelector('#gcpd-sheet [data-cofiles-bar] select'), opts: [...document.querySelectorAll('#gcpd-sheet [data-cofiles-pre] option')].map(o => o.textContent), pid: window._gcPostDoc._ctx().pid }));
  ok(st1.on && st1.cur === '🏢 Company files (not a job)' && st1.bar && !st1.pid, 'tapped: the header says 🏢 Company files (not a job); the category pulldown shows; no job', st1);
  ok(st1.opts.join('|') === '🔎 Guess from each file|Résumé / hiring|Company contract|Insurance / COI|Tax / W-9|License / certification|Policy / handbook|Other', 'the categories', st1.opts);
  await shot(a, 'cofiles_chip_desktop.png', 760, 900);
  await a.page().setInputFiles('#gcpd-sheet [data-gcpd-file]', { name: 'Vendor Agreement - Sample Supply.pdf', mimeType: 'application/pdf', buffer: VENDOR });
  await waitFor(a, () => !!document.querySelector('#gcpd-sheet [data-cofiles-done]'), null, 15000);
  const v1 = await card(a, 'Vendor Agreement'), d1 = kvDocs().find(d => d.name === 'Vendor Agreement - Sample Supply.pdf');
  ok(/✅ Company files · Company contract → 📁 Company documents › ⚖️ Legal & contracts/.test(v1) && /Admins \+ the office only/.test(v1) && /↩ Undo \(3 min\)/.test(v1), 'filed: ✅ Company files · Company contract → 📁 Company documents › Legal & contracts (admins + office), ↩ Undo', v1);
  ok(d1 && d1.folder === 'legal' && d1.access === 'office' && d1.shareGc === false && d1.cocat === 'contract' && d1.from === 'post-files' && /^sb:crm-files\/[0-9a-f]{64}\.pdf$/.test(d1.ref), 'in the company library (gc-portal docs-add): folder legal, admins + office, not shared', d1);
  ok(!SRV.calls.some(x => x.action === 'docs-add' && x.sendToGcs !== false) && !(await pdocs(a)).includes('Vendor Agreement - Sample Supply.pdf'), 'no e-mail to GCs, nothing on a job', await pdocs(a));
  await a.page().selectOption('#gcpd-sheet [data-cofiles-done] [data-cofiles-cat]', 'insurance');
  await waitFor(a, () => /Insurance \/ COI/.test((document.querySelector('#gcpd-sheet [data-cofiles-line]') || {}).textContent || ''), null, 8000);
  const d1b = kvDocs().find(d => d.id === d1.id);
  ok(d1b.folder === 'insurance' && d1b.cocat === 'insurance', 'the category changed after filing (docs-flags) — it moved to Insurance', d1b);
  const todayTxt = await a.ev(() => document.querySelector('#gcpd-sheet [data-gcpd-today]').innerText);
  ok(/POSTED TODAY/.test(todayTxt) && /Vendor Agreement - Sample Supply\.pdf → Company files · Company contract/.test(todayTxt) && /→ Company files · Insurance \/ COI/.test(todayTxt), 'POSTED TODAY: "→ Company files · Company contract", then the change', todayTxt);
  await a.ev(() => document.querySelector('#gcpd-sheet [data-cofiles-undo]').click());
  await waitFor(a, () => !!document.querySelector('#gcpd-sheet [data-cofiles-undone]'), null, 8000);
  const d1c = kvDocs().find(d => d.id === d1.id);
  ok(d1c && d1c.removed === true && d1c.ref === d1.ref && /archived in Company documents \(kept, never deleted\)/.test(await card(a, 'Vendor Agreement')), '↩ Undo: archived (the record is kept, never deleted)', d1c);
  /* no category from the name → ask before filing */
  await a.page().setInputFiles('#gcpd-sheet [data-gcpd-file]', { name: 'notes 7.pdf', mimeType: 'application/pdf', buffer: MYSTERY });
  await waitFor(a, () => !!document.querySelector('#gcpd-sheet [data-cofiles-ask]'), null, 15000);
  await a.ev(() => document.querySelector('#gcpd-sheet [data-cofiles-a="policy"]').click());
  await waitFor(a, () => /Policy \/ handbook/.test(document.querySelector('#gcpd-sheet [data-gcpd-cards]').innerText) && document.querySelectorAll('#gcpd-sheet [data-cofiles-done]').length >= 2, null, 10000);
  ok(kvDocs().some(d => d.name === 'notes 7.pdf' && d.cocat === 'policy' && d.folder === 'safety'), 'nothing to guess from → "Which kind of company file is this?" → filed as picked');

  console.log('   🔎 Auto: Jordan_Sample_Resume.pdf');
  await a.ev(() => document.querySelector('#gcpd-sheet .gcdu-hd [data-cofiles-chip]').click());   /* back to Auto */
  const st2 = await a.ev(() => ({ on: window._gcCoFiles.on(), cur: document.querySelector('#gcpd-sheet [data-gcdu-cur]').textContent, bar: !!document.querySelector('#gcpd-sheet [data-cofiles-bar]') }));
  ok(!st2.on && /🔎 Auto/.test(st2.cur) && !st2.bar, 'tapped again: back to 🔎 Auto', st2);
  await a.page().setInputFiles('#gcpd-sheet [data-gcpd-file]', { name: 'Jordan_Sample_Resume.pdf', mimeType: 'application/pdf', buffer: RESUME });
  await waitFor(a, () => [...document.querySelectorAll('#gcpd-sheet [data-cofiles-done]')].some(x => /Jordan_Sample_Resume/.test(x.textContent)), null, 20000);
  const rc = await card(a, 'Jordan_Sample_Resume'), dr = kvDocs().find(d => d.name === 'Jordan_Sample_Resume.pdf');
  ok(/✅ Company files · Résumé \/ hiring → 📁 Company documents › 👥 HR/.test(rc) && /only Admin \/ Owner and the Office Manager/.test(rc) && !/Permit/.test(rc), 'Auto: ✅ Company files · Résumé / hiring (private) — not a Permit', rc);
  ok(dr && dr.access === 'hiring' && dr.folder === 'hr' && dr.shareGc === false && dr.cocat === 'resume', 'in the library as a hiring paper (Admin / Owner + Office Manager only)', dr);
  ok(!(await pdocs(a)).includes('Jordan_Sample_Resume.pdf') && !G.docsForGc(kvDocs()).some(d => d.id === dr.id), 'not on any job (job documents / portals), not in the GC view', await pdocs(a));
  ok(/Jordan_Sample_Resume\.pdf → Company files · Résumé \/ hiring/.test(await a.ev(() => document.querySelector('#gcpd-sheet [data-gcpd-today]').innerText)), 'POSTED TODAY: "Jordan_Sample_Resume.pdf → Company files · Résumé / hiring"');
  await shot(a, 'cofiles_auto_resume_desktop.png', 760, 1000);
  await a.ev(() => document.getElementById('gcpd-sheet').remove());
  await a.ev(() => window._gcOpenCompanyDocuments('hr'));
  const libA = await waitFor(a, () => { const o = document.getElementById('gc-cl-ov'); return o && /Jordan Sample Resume/.test(o.innerText) ? o.innerText : null; }, null, 10000);
  ok(!!libA, 'admin: 📁 Company documents › 👥 HR lists the résumé');
  await a.ev(() => document.getElementById('gc-cl-x').click());
  ok(a.errs.length === 0, 'admin: no page errors', a.errs.slice(0, 3));

  console.log('C. a PM; the Office Manager on a phone');
  const p = await computer(PM, 'pm');
  await p.ev(() => window._gcPostDoc.open({}));
  await waitFor(p, () => !!document.querySelector('#gcpd-sheet [data-gcdu-chooser]'), null, 8000);
  ok(!(await p.ev(() => !!document.querySelector('#gcpd-sheet [data-cofiles-chip]'))), 'PM: no 🏢 Company files chip (admins + the office file company papers)');
  await p.page().setInputFiles('#gcpd-sheet [data-gcpd-file]', { name: 'Casey_Demo_Resume.pdf', mimeType: 'application/pdf', buffer: RESUME });
  await waitFor(p, () => !!document.querySelector('#gcpd-sheet [data-cofiles-refused]'), null, 20000);
  ok(!(await pdocs(p)).includes('Casey_Demo_Resume.pdf') && !kvDocs().some(d => d.name === 'Casey_Demo_Resume.pdf'), 'PM, Auto: the résumé is NOT put on a job (left for the office)', await card(p, 'Casey'));
  await p.ev(() => document.getElementById('gcpd-sheet').remove());
  await p.ev(() => window._gcOpenCompanyDocuments('hr'));
  const libP = await waitFor(p, () => { const o = document.getElementById('gc-cl-ov'); return o && !/Loading the uploaded/.test(o.innerText) && window._gcCompanyLib.state().docs ? o.innerText : null; }, null, 10000);
  const pmDocs = await p.ev(() => (window._gcCompanyLib.state().docs || []).map(d => d.title));
  ok(!!libP && !/Jordan Sample Resume/.test(libP) && !pmDocs.some(t => /Resume/.test(t)), 'PM: the résumé is not in his 📁 Company documents (the server does not list it)', pmDocs);
  ok(p.errs.length === 0, 'PM: no page errors', p.errs.slice(0, 3));
  const o = await computer(OFFICE, 'office', true);
  await o.ev(() => window._gcOpenCompanyDocuments('hr'));
  const libO = await waitFor(o, () => { const x = document.getElementById('gc-cl-ov'); return x && /Jordan Sample Resume/.test(x.innerText) ? x.innerText : null; }, null, 10000);
  ok(!!libO, 'the Office Manager sign-in sees the résumé in 👥 HR');
  await o.ev(() => document.getElementById('gc-cl-x').click());
  await o.ev(() => window._gcPostDoc.open({ field: true }));
  await waitFor(o, () => !!document.querySelector('#gcpd-sheet [data-cofiles-chip]'), null, 8000);
  await o.ev(() => document.querySelector('#gcpd-sheet [data-cofiles-chip]').click());
  const ph = await o.ev(() => ({ on: window._gcCoFiles.on(), sw: document.scrollingElement.scrollWidth, iw: innerWidth, pk: !!document.querySelector('#gcpd-sheet [data-gcdu-pick=""]') }));
  ok(ph.on && ph.sw <= ph.iw + 1 && ph.pk, 'phone: the chip works, the Auto chip stays reachable, no sideways scroll', ph);
  await o.page().setInputFiles('#gcpd-sheet [data-gcpd-file]', { name: 'Office Lease Agreement 2027.pdf', mimeType: 'application/pdf', buffer: VENDOR });
  await waitFor(o, () => !!document.querySelector('#gcpd-sheet [data-cofiles-done]'), null, 15000);
  const dupe = await o.ev(() => document.querySelectorAll('#gcpd-sheet [data-cofiles-chip]').length);
  ok(dupe === 1, 'phone: one chip (in the chips row)', dupe);
  await o.ev(() => document.querySelector('#gcpd-sheet [data-cofiles-done]').scrollIntoView({ block: 'center' }));
  await shot(o, 'cofiles_phone_office.png', 390, 844);
  ok(o.errs.length === 0, 'office: no page errors', o.errs.slice(0, 3));
  ok(a.dialogs.length === 0 && p.dialogs.length === 0 && o.dialogs.length === 0, 'no alert / confirm / prompt anywhere', a.dialogs.concat(p.dialogs, o.dialogs));
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
for (const x of OPEN) await x.close().catch(() => {});
console.log(`COFILES ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
