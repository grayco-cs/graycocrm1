// test_LEADSRC2.mjs <build-dir> — patch LEADSRC2 (owner 12/4): "make sure leads that are in our CRM that we hand out to <the PM> are
// documented as GrayCo leads; anything he enters into the CRM that's never been in the CRM ever — any info on that person — are his leads;
// anything in the CRM is ours." + the same job typed twice ("4821 Tailsman Pass" office lead / "4821 Talisman Pass, Demo City, MS 38600"
// the PM's GrayCo Photos job made first, both Johnson) → merged; 🏷 Lead source to confirm for the office role; handed out → GrayCo.
// Made-up people / numbers / addresses only; nothing leaves this computer. Accounts are picked by ROLE, never by a person's name.
//   A. node: the page carries leadsource.js / pmtrack.js / leadsrc2_tail.js / fieldpaste_tail.js word for word; phone-only → GrayCo;
//      e-mail-only → GrayCo; an archived / deleted old lead with the same phone → GrayCo; the reason never prints the number; the PM's own
//      earlier record does not count; a brand-new person → own; a converted job keeps its pending own lead; Tailsman / Talisman + Johnson =
//      the same job, another last name = address only; the server's lead-source reads the deleted-leads archive.
//   B. the PM (GrayCo Field 📋 Paste a text → new lead): brand-new person → his own lead, pending an Admin / Owner's confirm; same phone as
//      an archived lead → GrayCo; same e-mail → GrayCo; the job made from his pending own lead keeps it.
//   C. the office: a lead "Johnson, 4821 Tailsman Pass" → merged into the PM's earlier job (archived "merged into", never deleted), the
//      job notes the office intake and goes on 🏷 Lead source to confirm; her 🏢 GrayCo choice is final, her 👤 own choice waits for an
//      admin; address only (another name) → "Already in the CRM — Link to it" on the lead page; a lead she hands to the PM → GrayCo;
//      🔗 Possible duplicates → Merge keeps the earliest; the count line (no pop-up).
//   D. the admin: Undo a merge.
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const BUILD = path.resolve(process.argv[2] || '.');
const FN = path.join(BUILD, 'netlify/functions');
const T = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();

/* ════ A. node ════ */
{
  const between = (a, b) => { const i = T.indexOf(a); if (i < 0) return null; const j = T.indexOf(b, i + a.length); return T.slice(i + a.length, j); };
  ok('A1 the page carries _lib/leadsource.js word for word', between('var LS = (function(){ var module = { exports: {} };\n', '\nreturn module.exports; })();') === fs.readFileSync(path.join(FN, '_lib/leadsource.js'), 'utf8'));
  ok('A2 …_lib/pmtrack.js word for word', between('<script id="gc-patch-pmtrack">\n', '/* ═══ patch PMTRACK (__GC_PATCH_PMTRACK__)') === fs.readFileSync(path.join(FN, '_lib/pmtrack.js'), 'utf8'));
  ok('A3 …tools/leadsrc2_tail.js and tools/fieldpaste_tail.js word for word', between('<script id="gc-patch-leadsrc2">\n', '</script>') === fs.readFileSync(path.join(BUILD, 'tools/leadsrc2_tail.js'), 'utf8')
    && between('<script id="gc-patch-fieldpaste">\n', '</script>') === fs.readFileSync(path.join(BUILD, 'tools/fieldpaste_tail.js'), 'utf8'));
  const LS = require(path.join(FN, '_lib/leadsource.js')), PT = require(path.join(FN, '_lib/pmtrack.js'));
  const lists = { projects: [{ id: 'P_OLD', name: 'Old Job', address: '10 Done St', clientPhone: '901-555-0101', createdAt: ago(90), createdBy: 'Office Demo', status: 'Completed' }],
    leads: [{ id: 'L_MAIL', name: 'Mail Lead', email: 'Known@Demo.test', address: '5 Known St', createdAt: ago(10), createdBy: 'Office Demo' },
      { id: 'L_ARCH', name: 'Old Archived', phone: '(901) 555-0190', archived: true, createdAt: ago(60), createdBy: 'Office Demo' },
      { id: 'L_MINE', name: 'His Earlier', phone: '901-555-0150', address: '50 His St', createdAt: ago(20), createdBy: 'Demo PM', pm: 'Demo PM', ownLeadClaim: { pm: 'Demo PM', state: 'pending' }, commissionSource: 'company', graycoOrigin: true }],
    archivedLeads: { v: 1, leads: { L_DEL: { rec: { id: 'L_DEL', name: 'Gone Lead', email: 'gone@demo.test', createdAt: ago(50) }, deletedAt: ago(5), by: 'Office Demo' } } } };
  const recs = LS.recordsFrom(lists);
  const J = o => Object.assign({ id: 'PNEW', pm: 'Demo PM', createdBy: 'Demo PM', createdAt: new Date().toISOString(), address: '999 Brand New Rd' }, o);
  const c1 = LS.classify(J({ clientPhone: '+1 901 555 0101' }), { records: recs });
  ok('A4 phone only (last 10 digits) → GrayCo lead, the reason names the match', c1.source === 'company' && /same phone as job "Old Job"/.test(c1.reason), c1);
  ok('A5 …the reason never prints the phone number', !/555|0101/.test(c1.reason), c1.reason);
  const c2 = LS.classify(J({ clientEmail: 'known@demo.test' }), { records: recs });
  ok('A6 e-mail only (any case) → GrayCo lead', c2.source === 'company' && /same e-mail as lead "Mail Lead"/.test(c2.reason) && !/known@/.test(c2.reason), c2.reason);
  const c3 = LS.classify(J({ clientPhone: '9015550190' }), { records: recs }), c3b = LS.classify(J({ clientEmail: 'gone@demo.test' }), { records: recs });
  ok('A7 an archived old lead with the same phone → GrayCo; a deleted lead (the deleted-leads archive) too', c3.source === 'company' && /archived/.test(c3.reason) && c3b.source === 'company' && /deleted/.test(c3b.reason), [c3.reason, c3b.reason]);
  const c4 = LS.classify(J({ clientPhone: '901-555-0150' }), { records: recs });
  ok('A8 the PM\'s own earlier record of the same person does not make it GrayCo', c4.source === 'self', c4.reason);
  const c5 = LS.classify(J({ clientPhone: '901-555-0177', clientEmail: 'new@demo.test' }), { records: recs });
  ok('A9 a person never in the CRM → the PM\'s own lead (and fieldsFor keeps it "own lead — confirm")', c5.source === 'self' && LS.fieldsFor(c5).ownLeadClaim.state === 'pending' && LS.fieldsFor(c5).commissionSource === 'company', c5);
  const conv = LS.classify({ id: 'PCONV', fromLeadId: 'L_MINE', pm: 'Demo PM', createdBy: 'Demo PM', createdAt: new Date().toISOString(), address: '50 His St', ownLeadClaim: { pm: 'Demo PM', state: 'pending' } }, { records: recs });
  ok('A10 a job made from his pending own lead stays his (originOf honours the claim)', conv.source === 'self' && conv.origin === 'pm', conv);
  const users = [{ name: 'Demo PM', role: 'Project Manager' }, { name: 'Office Demo', role: 'Office Admin' }];
  const pr = PT.recordsFrom({ leads: lists.leads, archivedLeads: lists.archivedLeads, projects: lists.projects });
  const r1 = PT.creditRule(J({ clientEmail: 'gone@demo.test' }), { users, records: pr }), r2 = PT.creditRule(J({ clientPhone: '901-555-0150' }), { users, records: pr });
  ok('A11 pmtrack: a deleted lead\'s e-mail → GrayCo ("same e-mail as the lead … (deleted)"); his own earlier lead → still his (to confirm)', r1.source === 'company' && /same e-mail as the lead "Gone Lead" \(deleted\)/.test(r1.why) && r2.source === 'self' && r2.needsConfirm, [r1.why, r2.why]);
  const jA = { client: 'Johnson', name: 'Johnson', address: '4821 Tailsman Pass, Demo City, MS' }, jB = { client: 'Demo Johnson', name: 'Demo Johnson', address: '4821 Talisman Pass, Demo City, MS 38600' };
  ok('A12 "4821 Tailsman Pass" + Johnson vs "4821 Talisman Pass, Demo City, MS 38600" + Demo Johnson → the same job', PT.dupKind(jA, jB) === 'same');
  ok('A13 another last name at that address → address only (no merge); another house number → nothing', PT.dupKind({ client: 'Maria Gomez', address: '4821 Talisman Pass' }, jB) === 'address' && PT.dupKind({ client: 'Johnson', address: '9654 Talisman Pass' }, jB) === '');
  /* the server: lead-source.js reads gc_leads_deleted */
  process.env.SUPABASE_SERVICE_KEY = 'test-key';
  const KV = { leads: [], users, gc_leads_deleted: lists.archivedLeads, projects: [] };
  global.fetch = async (u) => { const url = String(u); if (/gc_kv\?select=key,value&key=in\./.test(url)) { const ks = decodeURIComponent(url).match(/in\.\((.*)\)/)[1].split(',').map(x => x.replace(/"/g, '')); return { ok: true, json: async () => ks.filter(k => KV[k] !== undefined).map(k => ({ key: k, value: KV[k] })) }; } return { ok: false, json: async () => [] }; };
  const SV = require(path.join(FN, 'lead-source.js'));
  const L = await SV._t.lists();
  ok('A14 the server\'s lists read the deleted-leads archive (for both rules)', L.archivedLeads.some(x => x.id === 'L_DEL') && L.pt.some(x => x.id === 'L_DEL'), { a: L.archivedLeads.length });
}

/* ════ B–D. the page ════ */
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin'), OFFICE = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'office'), PMAIL = Object.keys(H.ACCOUNTS).find(e => /^pm@/.test(e));
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: 'Office Demo', email: OFFICE, role: 'Office Admin', active: true },
  { id: 'u5', name: 'Demo PM', email: PMAIL, role: 'Project Manager', active: true }]);
const base = { status: 'bidding', contract: 0, type: 'Residential Reno', updatedAt: ago(1) };
H.cset('projects', [
  Object.assign({}, base, { id: 'PRJcc_901', name: 'Demo Johnson', client: 'Demo Johnson', autoPO: 'J901', address: '4821 Talisman Pass, Demo City, MS 38600', source: 'companycam', _ccAuto: true, pm: 'Demo PM', createdBy: 'Demo PM', createdAt: ago(3),
    commissionSource: 'company', graycoOrigin: true, ownLead: false, leadIsMine: false, leadSourceV: 2, leadSourceTag: 'Own lead — confirm', ownLeadClaim: { pm: 'Demo PM', state: 'pending', why: 'made in GrayCo Photos, never in the CRM before', rule: 'new from a PM', at: ago(3) } }),
  Object.assign({}, base, { id: 'PRJ_R1', name: 'Pat Rivera', client: 'Pat Rivera', autoPO: 'H100', address: '77 Cedar Ridge Dr', pm: 'Demo PM', createdBy: 'Office Demo', createdByKind: 'admin', createdAt: ago(40), commissionSource: 'company' }),
  Object.assign({}, base, { id: 'PRJ_R2', name: 'Rivera – Roofing', client: 'Pat Rivera', autoPO: 'H101', address: '77 Cedar Rdg', pm: 'Demo PM', createdBy: 'Office Demo', createdByKind: 'admin', createdAt: ago(30), commissionSource: 'company' }),
  Object.assign({}, base, { id: 'PRJ_NOSRC', name: 'No Source Job', client: 'Quinn Nosource', autoPO: 'H200', address: '12 Plain St', pm: 'Demo PM', createdBy: 'Demo PM', createdAt: ago(1) })]);
H.cset('leads', [
  { id: 'LARCH', name: 'Old Archived', client: 'Old Archived', phone: '(901) 555-0190', address: '400 Old Rd', archived: true, stage: 'Lost', createdAt: ago(60), createdBy: 'Office Demo' },
  { id: 'LMAIL', name: 'Mail Lead', client: 'Mail Lead', email: 'known@demo.test', address: '5 Known St', stage: 'New Lead', createdAt: ago(10), createdBy: 'Office Demo', createdByKind: 'admin', pm: 'Office Demo' },
  { id: 'LADM', name: 'Handout Lead', client: 'Harper Handout', phone: '901-555-0300', address: '300 Handout Ave', stage: 'New Lead', createdAt: ago(1), createdBy: 'Office Demo', createdByKind: 'admin' }]);

/* ── B. the PM ── */
const B = await H.computer('pm', { build: BUILD });
ok('B0 signed in as the PM', await H.signIn(B, PMAIL, 25000));
for (let i = 0; i < 2; i++) { await H.waitFor(B, () => !!(window._gcLeadSrc2 && window._gcFieldPaste && window._crm && (window._crm.projects || []).length >= 4 && window._gcPmTrack && window._gcPmTrack.me().name === 'Demo PM'), null, 40000); await H.sleep(4000); }
const lead = (A, id) => A.ev(id => { let L = null; window._setLeads(p => { L = p; return p; }); const l = (L || window.__gcLeadsLive || []).find(x => x.id === id); return l ? JSON.parse(JSON.stringify(l)) : null; }, id);
const job = (A, id) => A.ev(id => JSON.parse(JSON.stringify((window._crm.projects || []).find(p => p.id === id) || null)), id);
const paste = (f) => B.ev(f => window._gcFieldPaste.create(f, 'pasted text', 'lead').then(r => r && r.id), f);
const idNew = await paste({ name: 'Brand Newperson', phone: '901-555-0177', address: '321 Fresh Path', type: 'Residential Reno', scope: 'roof leak' });
await H.sleep(800);
const ln = await lead(B, idNew);
/* patch LEADORIGIN (owner 12/16: "qualify the default as GrayCo"): a lead a PM makes is a GrayCo lead unless he ticks "This is my own lead" and an
   admin approves — the old "own lead — confirm by itself" (12/4) is what made the three 12/16 leads "his" */
ok('B1 📋 Paste a text → a brand-new person: a 🏢 GrayCo lead by default (never PM-own by itself); he still runs it', ln && !ln.ownLeadClaim && !(ln.pmOwn && ln.pmOwn.state) && ln.pm === 'Demo PM' && ln.commissionSource === 'company' && ln.leadOrigin === 'grayco', ln && { c: ln.ownLeadClaim, pm: ln.pm, cs: ln.commissionSource, why: ln.leadSourceWhy });
const tag = await B.ev(id => { let L = null; window._setLeads(p => { L = p; return p; }); return window._gcLeadSrc2.tagOf((L || window.__gcLeadsLive).find(x => x.id === id)); }, idNew);
ok('B2 …shown as "🏢 GrayCo lead" (LEADORIGIN), the why on hover', /GrayCo lead/.test(tag.text) && !tag.self && /GrayCo/.test(tag.why), tag);
const idPh = await paste({ name: 'Someone Else', phone: '901.555.0190', address: '1 Elsewhere Ln' }); await H.sleep(600);
const lp = await lead(B, idPh);
ok('B3 same phone as an ARCHIVED old lead → 🏢 GrayCo lead, the reason says what matched (no number)', lp && !lp.ownLeadClaim && lp.commissionSource === 'company' && /same phone/.test(lp.leadSourceWhy) && !/0190/.test(lp.leadSourceWhy), lp && { why: lp.leadSourceWhy, c: lp.ownLeadClaim });
const idEm = await paste({ name: 'Mail Person', email: 'KNOWN@demo.test', address: '2 Elsewhere Ln' }); await H.sleep(600);
const le = await lead(B, idEm);
ok('B4 same e-mail → 🏢 GrayCo lead', le && !le.ownLeadClaim && le.commissionSource === 'company' && /same e-mail/.test(le.leadSourceWhy), le && le.leadSourceWhy);
/* the job made from his pending own lead */
await B.ev(id => { const at = new Date().toISOString(); window._setProjects(p => p.concat([{ id: 'PRJconv1', name: 'Brand Newperson – Roofing', client: 'Brand Newperson', address: '321 Fresh Path', fromLeadId: id, leadId: id, pm: 'Demo PM', createdBy: 'Demo PM', status: 'bidding', createdAt: at, updatedAt: at }])); }, idNew);
await H.sleep(5000); const jc = await B.ev(() => { const j = (window._crm.projects || []).find(p => p.id === 'PRJconv1'); return j ? JSON.parse(JSON.stringify(j)) : null; });
const jcRule = jc && await B.ev(() => { const j = window._crm.projects.find(p => p.id === 'PRJconv1'); const c = window._gcLeadSource(j); return { s: c.source, o: c.origin }; });
ok('B5 the job made from it keeps the verdict: a GrayCo lead (no own-lead claim; the rule does not say his)', jc && !(jc.ownLeadClaim && jc.ownLeadClaim.state === 'pending') && jcRule && jcRule.s !== 'self', { c: jc && jc.ownLeadClaim, jcRule });
ok('B6 the PM sees no office count line (role, not name)', await B.ev(() => !document.getElementById('gc-ls2-bar') && !window._gcLeadSrc2.me().priv));
ok('B7 no page errors, no pop-ups (PM)', !B.errs.length && !B.dialogs.length, { e: B.errs.slice(0, 3), d: B.dialogs });
await B.close();

/* ── C. the office ── */
const C = await H.computer('office', { build: BUILD });
ok('C0 signed in as the office', await H.signIn(C, OFFICE, 25000));
for (let i = 0; i < 2; i++) { await H.waitFor(C, () => !!(window._gcLeadSrc2 && window._gcLeadsHub && window._crm && (window._crm.projects || []).length >= 4 && window._gcLeadSrc2.me().name === 'Office Demo'), null, 40000); await H.sleep(4000); }
ok('C1 the office role (not an admin) runs the list', await C.ev(() => { const m = window._gcLeadSrc2.me(); return m.office && !m.admin; }));
/* the Johnson lead typed again from a phone call */
await C.ev(() => { const at = new Date().toISOString(); window._setLeads(p => [{ id: 'LJOHN', name: 'Johnson', client: 'Johnson', phone: '901-555-0222', address: '4821 Tailsman Pass, Demo City, MS', source: 'Google search', howHeard: 'Google search', origin: 'phone', stage: 'New Lead', notes: 'called about a leak', createdAt: at, updatedAt: at, createdBy: 'Office Demo', createdByKind: 'admin', pm: 'Demo PM' }].concat(p)); });
const lj = await H.waitFor(C, () => { let L = null; window._setLeads(p => { L = p; return p; }); const l = (L || window.__gcLeadsLive || []).find(x => x.id === 'LJOHN'); return l && l.mergedInto ? JSON.parse(JSON.stringify(l)) : null; }, null, 30000); await H.sleep(800);
ok('C2 the office\'s "Johnson, 4821 Tailsman Pass" lead → merged into the PM\'s earlier job J901 (archived "merged into", never deleted)', lj && lj.mergedInto === 'PRJcc_901' && lj.mergedIntoPO === 'J901' && lj.archived === true, lj && { m: lj.mergedInto, a: lj.archived });
const j901 = await job(C, 'PRJcc_901');
ok('C3 the job keeps it all: the phone, the notes, "how did you hear", the intake noted; the earliest decides (his own lead — to confirm)', j901 && j901.clientPhone === '901-555-0222' && /called about a leak/.test(j901.notes) && j901.howHeard === 'Google search' && j901.alsoCameIn.some(x => x.id === 'LJOHN')
  && j901.ownLeadClaim.state === 'pending' && j901.leadSourceDisputed && /Google search/.test(j901.leadSourceDisputed.why), j901 && { p: j901.clientPhone, a: j901.alsoCameIn, d: j901.leadSourceDisputed, c: j901.ownLeadClaim });
let items = await C.ev(() => window._gcLeadSrc2.confirmItems().map(x => x.id + ':' + x.what));
ok('C4 🏷 Lead source to confirm: J901 (disputed) and the job with no source', items.includes('PRJcc_901:disputed') && items.includes('PRJ_NOSRC:no lead source on it'), items);
await H.sleep(16000);
await C.ev(() => { window._setView('leads'); }); await new Promise(r => setTimeout(r, 1500)); await C.ev(() => window._gcLeadSrc2.bar());   /* patch QUIETPAGES: on the Leads page only */
const barT = await C.ev(() => ({ t: (document.querySelector('#gc-ls2-bar [data-gcls2-count]') || {}).textContent || '', ov: !!document.querySelector('.gcsrc-ov') }));
ok('C5 the count line for the office ("🏷 N lead sources to confirm"), not a pop-up', /🏷 \d+ lead sources? to confirm/.test(barT.t) && !barT.ov, barT);
await C.ev(() => window._gcLeadSrc2.open()); await H.sleep(400);
const pan = await C.ev(() => { const p = document.getElementById('gc-ls2-panel'); return p ? [...p.querySelectorAll('h3')].map(h => h.textContent).concat(window._gcLeadSrc2.dupPairs().map(x => x.keep.rec.id + '+' + x.other.rec.id + ':' + JSON.stringify([x.other.rec.mergedInto, x.other.rec.archived, x.other.rec.stage, x.other.rec.status]))) : null; });
ok('C6 the side panel: 🏷 Lead source to confirm + 🔗 Possible duplicates', pan && /🏷 Lead source to confirm/.test(pan[0]) && /🔗 Possible duplicates \(1\)/.test(pan[1]), pan);
/* her choices */
await C.ev(() => { const row = [...document.querySelectorAll('#gc-ls2-panel [data-c]')].find(r => /Demo Johnson/.test(r.textContent)); row.querySelector('[data-a="company"]').click(); }); await H.sleep(700);
const jg = await job(C, 'PRJcc_901');
ok('C7 🏢 GrayCo lead (office): final — override with who / when / note, the claim closed, the pay reads GrayCo', jg.leadSourceOverride && jg.leadSourceOverride.source === 'company' && jg.leadSourceOverride.role === 'office' && jg.leadSourceOverride.by === 'Office Demo' && jg.ownLeadClaim.state === 'rejected' && jg.commissionSource === 'company'
  && (jg.assignLog || []).some(e => e.by === 'Office Demo'), { o: jg.leadSourceOverride, c: jg.ownLeadClaim });
await C.ev(() => window._gcLeadSrc2.choose('job', 'PRJ_NOSRC', 'self')); await H.sleep(500);
const jn = await job(C, 'PRJ_NOSRC');
items = await C.ev(() => window._gcLeadSrc2.confirmItems().map(x => x.id));
ok('C8 👤 own lead (office): still waits for an Admin / Owner (own lead — confirm), off her list', jn.ownLeadClaim && jn.ownLeadClaim.state === 'pending' && jn.commissionSource === 'company' && jn.leadSourceOffice.choice === 'self' && !items.includes('PRJ_NOSRC') && !items.includes('PRJcc_901'), { c: jn.ownLeadClaim, items });
/* address only, another name → offered, not merged */
await C.ev(() => { const at = new Date().toISOString(); window._setLeads(p => [{ id: 'LGOMEZ', name: 'Maria Gomez', client: 'Maria Gomez', phone: '901-555-0333', address: '4821 Talisman Pass', stage: 'New Lead', source: 'Website', createdAt: at, updatedAt: at, createdBy: 'Office Demo', createdByKind: 'admin' }].concat(p)); });
await H.sleep(6000);
const lg = await lead(C, 'LGOMEZ');
ok('C9 the same address but another last name → NOT merged by itself', lg && !lg.mergedInto && !lg.archived, lg && lg.mergedInto);
await C.ev(() => { window._setView('leads'); }); await H.sleep(2500);
await C.ev(() => window._gcLeadsHub.open('LGOMEZ')); await H.sleep(1500);
const dr = await C.ev(() => { const b = document.querySelector('#gcl-drawer [data-gcls2]'); return b ? { t: b.innerText, link: !!b.querySelector('[data-gcls2-a="link"]'), tag: (b.querySelector('[data-gcls2-tag]') || {}).textContent } : null; });
ok('C10 the lead page: the tag and "⚠ Already in the CRM: job J901 … (made by …) — same address · Link to it" (inline)', dr && /Already in the CRM: job J901 “Demo Johnson”/.test(dr.t) && /made by Demo PM/.test(dr.t) && /same address/.test(dr.t) && dr.link && /GrayCo lead/.test(dr.tag), dr);
await C.ev(() => document.querySelector('#gcl-drawer [data-gcls2-a="link"]').click()); await H.sleep(1500);
const lg2 = await lead(C, 'LGOMEZ');
ok('C11 Link to it → one record (the lead archived, merged into J901; its phone kept on the job as another contact)', lg2 && lg2.mergedInto === 'PRJcc_901' && (await job(C, 'PRJcc_901')).altContacts.some(x => x.from === 'LGOMEZ'), lg2 && lg2.mergedInto);
/* handed out → GrayCo */
await C.ev(() => window._gcLeadsHub.assign('LADM', 'Demo PM')); await H.sleep(1200);
const la = await lead(C, 'LADM');
ok('C12 a lead the office hands to the PM → 🏢 GrayCo lead at assignment (assignedByAdmin, why)', la && la.pm === 'Demo PM' && la.assignedByAdmin === true && la.graycoOrigin === true && la.commissionSource === 'company' && /handed to Demo PM by Office Demo/.test(la.leadSourceWhy), la && { pm: la.pm, ab: la.assignedByAdmin, why: la.leadSourceWhy });
/* 🔗 old duplicates: never by themselves; Merge keeps the earliest */
ok('C13 the old pair (H100 / H101, "77 Cedar Ridge Dr" / "77 Cedar Rdg", Rivera) was not merged by itself', !(await job(C, 'PRJ_R2')).mergedInto);
await C.ev(() => { window._gcLeadSrc2.open(); }); await H.sleep(300);
await C.ev(() => [...document.querySelectorAll('#gc-ls2-panel [data-d]')].find(r => /H101/.test(r.textContent)).querySelector('[data-a="merge"]').click()); await H.sleep(800);
const r2 = await job(C, 'PRJ_R2'), r1 = await job(C, 'PRJ_R1');
ok('C14 Merge → the later H101 archived "merged into" H100 (the earliest kept)', r2.mergedInto === 'PRJ_R1' && r2.status === 'Archived' && r1.mergedFrom.includes('PRJ_R2'), { r2: r2.mergedInto, s: r2.status });
ok('C15 no page errors, no pop-ups (office)', !C.errs.length && !C.dialogs.length, { e: C.errs.slice(0, 3), d: C.dialogs });
await C.close();

/* ── D. the admin: Undo ── */
const A = await H.computer('owner', { build: BUILD });
ok('D0 signed in as the Owner (Admin)', await H.signIn(A, ADMIN, 25000));
for (let i = 0; i < 2; i++) { await H.waitFor(A, () => !!(window._gcLeadSrc2 && window._crm && (window._crm.projects || []).length >= 4), null, 40000); await H.sleep(4000); }
const ML = await A.ev(() => window._gcLeadSrc2.mergedLately().map(x => x.rec.id));
ok('D1 the admin sees the merges of the last 30 days', ML.includes('LJOHN') && ML.includes('PRJ_R2'), ML);
const pre = await job(A, 'PRJ_R2'); const u = await A.ev(() => window._gcLeadSrc2.unmerge('job', 'PRJ_R2')); await H.sleep(800);
const r2b = await job(A, 'PRJ_R2'), r1b = await job(A, 'PRJ_R1');
ok('D2 Undo → H101 back as it was (bidding), H100 no longer lists it', u.ok && !r2b.mergedInto && r2b.status === 'bidding' && !r2b.archived && !(r1b.mergedFrom || []).includes('PRJ_R2'), { u, r2b, pre });
const W1 = await A.ev(() => [].concat(...(window._gcAdmExtraWarnings || []).map(f => { try { return f() || []; } catch (e) { return []; } })).filter(w => /leadsrc2/.test(w.id)).map(w => w.title));
ok('D3 admin warnings carry the 🔗 possible duplicates line', W1.some(t => /🔗 Possible duplicates \(1\)/.test(t)), W1);
ok('D4 no page errors, no pop-ups (admin)', !A.errs.length && !A.dialogs.length, { e: A.errs.slice(0, 3), d: A.dialogs });
await A.close();

const pass = R.filter(Boolean).length;
console.log((pass === R.length ? 'LEADSRC2 OK ' : 'LEADSRC2 FAILED ') + pass + '/' + R.length);
process.exit(pass === R.length ? 0 : 1);
