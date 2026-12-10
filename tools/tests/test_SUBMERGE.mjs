// test_SUBMERGE.mjs <build-dir> — patch SUBMERGE (owner 12/4: "subs files on crm and on portal should be the same, and there's duplicates —
// same names already on crm that made a portal login and they should be merged, Americas Best, Central Roofing etc. Duplicates shouldn't
// happen, just merge those" · "the main problem is old data … it has to be safe to run again … recorded and undoable"). Made-up data only.
//   F (node, the REAL subportal.js / sub-accounts.js / portal-access.js + the shared sub-match.js on qaa_world's in-memory Supabase):
//     F1 a bid-site sign-up "America's Best Roofing LLC" with the e-mail of CRM sub "Americas Best Roofing" → linked to it, no new record;
//        "Central Roofing Co" (other e-mail) → linked by the company name; nothing added
//     F2 the same papers on both sides: the sub's My Documents shows the CRM record's papers (not a staff-only one); a paper the sub adds in
//        My Documents shows on the CRM record (papersOf) — the same set
//     F3 a merged record on the server: the duplicate's id (a session / link / crmSubId) and its e-mail open the main record; its name finds
//        the main record's job rows
//     F4 no cross-sub leak: another sub sees none of it, cannot read the first sub's documents
//     F5 the rules: certain → merged; not sure → review; "Not the same" never merged; GrayCo's own e-mail proves nothing; undo exact; twice = same
//   B (the CRM page, offline harness, "old-style" data — duplicates already there, files split over two records, a portal account not linked,
//     a job pointing at the duplicate's id):
//     B1 one admin load, nothing pressed: one record each, files from both, typed values kept (the other in the merge note), the duplicate
//        archived in gc_kv gc_sub_merges (mergedInto, who, when) and off the list (cloud too), aliases, the job's sub id → the main record,
//        the unlinked portal account linked, a not-sure pair → a "Possible duplicate" card (no popup)
//     B2 the sub's page: "🔗 Merged from … on …", what differed, ↩ Undo merge (admin); 📂 Papers = the list the sub sees (+ 🔒 staff only)
//     B3 twice = nothing changes (a run, and another computer's load)
//     B4 Not the same → card gone, remembered; Merge on a card → merged
//     B5 ↩ Undo merge → the duplicate back as it was, the main record without what it added, never merged again
//     B6 a PM's computer: merges nothing, no cards
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, TOK, ACC, putRow, rowData } = W;
const BUILD = path.resolve(process.argv[2] || '.'), FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
W.install();
const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), now = new Date().toISOString(), old = new Date(Date.now() - 400 * 864e5).toISOString();
const H64 = c => c.repeat(64);
const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = new URL(String(url));
  if (u.pathname === '/auth/v1/admin/users' && (!init || !init.method || init.method === 'GET')) return { ok: true, status: 200, json: async () => ({ users: Object.keys(ACC).map(e => ({ id: ACC[e].id, email: e, created_at: old, last_sign_in_at: null, user_metadata: { portal: 'sub' } })) }), text: async () => '' };
  if (/\/rest\/v1\/gc_sub_event/.test(u.pathname) && init && init.method === 'POST') return { ok: true, status: 201, json: async () => [], text: async () => '' };
  return f0(url, init);
};
W.H.resetCloud();
DB.gc_staff.push({ email: 'wjohnson@grayco-cs.com', name: 'Wesley Johnson', role: 'admin', active: true }, { email: 'pm@grayco-cs.com', name: 'Demo PM', role: 'staff', active: true });
TOK['tk-owner'] = 'wjohnson@grayco-cs.com'; ACC['wjohnson@grayco-cs.com'] = { pw: 'x', id: 'auth-owner' };
const SP = require(FN + '/subportal.js'), SA = require(FN + '/sub-accounts.js'), PA = require(FN + '/portal-access.js'), SM = require(path.join(BUILD, 'sub-match.js'));
const ev = (body, tok) => ({ httpMethod: 'POST', headers: Object.assign({ origin: 'https://app.local', 'x-nf-client-connection-ip': '10.3.4.' + Math.floor(Math.random() * 200) }, tok ? { authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body) });
const call = async (F, body, tok) => { const r = await F.handler(ev(body, tok)); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { status: r.statusCode, j }; };
const verify = e => { const r = DB.sp_rows.find(x => x.collection === 'users' && x.email === e); delete r.data.emailVerify; delete r.data.emailUnverified; r.data.emailVerifiedAt = now; return r.data; };

/* ═══ F ═══ */
const CRM0 = [
  { id: 'V_AB', isSub: true, name: 'Americas Best Roofing', contact: 'Ann Best', email: 'office@abroofing.test', phone: '901-555-0101', trade: 'Roofing', coi: true, insExp: day(200), updatedAt: old,
    files: [{ id: 'cf1', kind: 'other', label: 'Signed sub agreement', name: 'agreement.pdf', ref: 'sb:crm-files/' + H64('a') + '.pdf', date: day(-30) },
      { id: 'cf2', cat: 'Internal', name: 'staff-notes-about-pricing.pdf', ref: 'sb:crm-files/' + H64('b') + '.pdf', staffOnly: true, date: day(-20) },
      { id: 'cf3', kind: 'coi', name: 'ab-coi.pdf', ref: 'sb:crm-files/' + H64('c') + '.pdf', exp: day(200), date: day(-10) }] },
  { id: 'V_CR', isSub: true, name: 'Central Roofing', email: 'boss@centralroof.test', phone: '901-555-0202', trade: 'Roofing', updatedAt: old },
  { id: 'V_OT', isSub: true, name: 'Other Roofing Co', email: 'ot@otherroof.test', phone: '901-555-0909', trade: 'Roofing', updatedAt: old,
    files: [{ id: 'of1', kind: 'other', label: 'Other price sheet', name: 'other-prices.pdf', ref: 'sb:crm-files/' + H64('d') + '.pdf' }] }];
W.H.cset('vendors', CRM0); W.H.cset('subs', []);
{
  const reg = await call(SP, { action: 'register', email: 'office@abroofing.test', password: 'sample-pass-123', force: true, profile: { description: 'We do this trade on commercial and multifamily jobs around Memphis, crew of six.', serviceArea: 'Shelby County', name: 'Andy Best', company: "America's Best Roofing LLC", phone: '(901) 555-0101', trades: ['Roofing', 'Gutters'], businessCity: 'Memphis', businessState: 'TN' } });
  const reg2 = await call(SP, { action: 'register', email: 'cr.office@centralroofco.test', password: 'sample-pass-123', force: true, profile: { description: 'We do this trade on commercial and multifamily jobs around Memphis, crew of six.', serviceArea: 'Shelby County', name: 'Carl Central', company: 'Central Roofing Co', phone: '(901) 555-0299', trades: ['Roofing'] } });
  const reg3 = await call(SP, { action: 'register', email: 'ot@otherroof.test', password: 'sample-pass-123', force: true, profile: { description: 'We do this trade on commercial and multifamily jobs around Memphis, crew of six.', serviceArea: 'Shelby County', name: 'Otto Other', company: 'Other Roofing Co', phone: '901-555-0909', trades: ['Roofing'] } });
  const ab = verify('office@abroofing.test'), ot = verify('ot@otherroof.test'); verify('cr.office@centralroofco.test');
  TOK['tk-ab'] = 'office@abroofing.test'; TOK['tk-ot'] = 'ot@otherroof.test';
  const fd = await call(SA, { action: 'crm-feed' }, 'tk-owner');
  const A = fd.j.accounts || [];
  const r1 = SM.portalApply(A, JSON.parse(JSON.stringify(CRM0)), { at: now });
  ok('F1a a bid-site sign-up "America\'s Best Roofing LLC" with the e-mail of CRM sub "Americas Best Roofing" → linked to it (portal account, alias), NO second record',
    reg.status === 200 && r1.add.length === 0 && r1.upd.V_AB && r1.upd.V_AB.bidPortalUserId === ab.id && r1.upd.V_AB.portal && r1.upd.V_AB.portal.userId === ab.id, { reg: reg.status, add: r1.add.map(x => x.name), upd: Object.keys(r1.upd) });
  ok('F1b "Central Roofing Co" (another e-mail, another phone) → the CRM\'s "Central Roofing" by the company name; "Other Roofing Co" → its own record; nothing added',
    reg2.status === 200 && reg3.status === 200 && r1.upd.V_CR && !!r1.upd.V_CR.bidPortalUserId && r1.upd.V_OT && r1.upd.V_OT.bidPortalUserId === ot.id && SM.normCo("America's Best Roofing LLC") === SM.normCo('Americas Best Roofing'), r1.changes);
  ok('F1c sign-up typed values never overwrite the CRM\'s (contact Ann Best kept; Andy Best is "portal says")', r1.upd.V_AB.contact === 'Ann Best' && r1.upd.V_AB.portalSays && r1.upd.V_AB.portalSays.contact === 'Andy Best', r1.upd.V_AB);
  const CRM1 = CRM0.map(v => r1.upd[v.id] || v); W.H.cset('vendors', CRM1);
  try { PA._acct && PA._acct.crmData && (await PA._acct.crmData(true)); } catch (e) {}
  if (SP._hub && SP._hub.poCacheClear) SP._hub.poCacheClear();

  /* F2 — one list */
  const ld = await call(SP, { action: 'load', keys: ['subdocs:' + ab.id] }, 'tk-ab');
  const L = (ld.j.data || {})['subdocs:' + ab.id] || [];
  ok('F2a the sub\'s My Documents shows the CRM record\'s papers: the COI and the signed agreement GrayCo added in the CRM (read-only, "On file with GrayCo") — not the staff-only file',
    ld.status === 200 && L.some(d => d.fromCrm && d.type === 'insurance_general') && L.some(d => d.fromCrm && /agreement/i.test(d.fileName + d.label)) && !JSON.stringify(L).includes('staff-notes'), L);
  STORE_put(ab.id);
  const sv = await call(SP, { action: 'save', key: 'subdocs:' + ab.id, value: L.concat([{ id: 'myd1', type: 'other', label: 'Bond letter', fileName: 'bond.pdf', fileType: 'application/pdf', fileRef: 'u/' + ab.id + '/bond.pdf', uploadedAt: now }]) }, 'tk-ab');
  const saved = (rowData('subdocs/' + ab.id) || {}).items || [];
  const fd2 = await call(SA, { action: 'crm-feed' }, 'tk-owner');
  const r2 = SM.portalApply(fd2.j.accounts || [], JSON.parse(JSON.stringify(CRM1)), { at: new Date(Date.now() + 60000).toISOString() });
  const rec = (r2.upd.V_AB || CRM1[0]);
  const crmSide = SM.papersOf(rec).filter(p => !p.staffOnly).map(p => p.name).sort();
  const ld2 = await call(SP, { action: 'load', keys: ['subdocs:' + ab.id] }, 'tk-ab');
  const L2 = (ld2.j.data || {})['subdocs:' + ab.id] || [];
  const subSide = L2.map(d => d.fileName).filter((x, i, a) => a.indexOf(x) === i).sort();
  ok('F2b a paper the sub adds in My Documents (a bond letter) is on the CRM record (papersOf) — and both sides show the SAME set of papers (the CRM adds only its 🔒 staff-only one)',
    sv.status === 200 && saved.length === 1 && crmSide.includes('bond.pdf') && JSON.stringify(crmSide) === JSON.stringify(subSide) && SM.papersOf(rec).some(p => p.staffOnly && /staff-notes/.test(p.name)), { crmSide, subSide, saved });

  /* F3 — a merged record on the server */
  const dup = { id: 'SBPdupabtest', isSub: true, name: 'ABR Old Portal Copy', email: 'dup@abroofing.test', source: 'portal', createdAt: now, files: [{ id: 'df1', kind: 'w9', name: 'w9.pdf', ref: 'sb:crm-files/' + H64('e') + '.pdf' }], w9: true };
  const mg = SM.mergeSubs(rec, dup, { at: now, by: 'wjohnson@grayco-cs.com' });
  W.H.cset('vendors', [mg.rec].concat(CRM1.slice(1))); W.H.cset('gc_tombstones', { 'vendors:SBPdupabtest': now, 'subs:SBPdupabtest': now });
  const data = await PA._acct.crmData(true);
  const viaId = PA._acct.subById(data, 'SBPdupabtest'), viaProf = PA._acct.crmSubOf(data, { role: 'sub', id: 'u_dupold', email: 'dup@abroofing.test' }), viaCrmId = PA._acct.crmSubOf(data, { role: 'sub', id: 'u_x', email: 'x@nowhere.test', crmSubId: 'SBPdupabtest' });
  ok('F3a a merged duplicate\'s id (an old session / link / crmSubId) and its e-mail open the MAIN record; the duplicate itself is gone from the list',
    viaId && viaId.id === 'V_AB' && viaProf && viaProf.id === 'V_AB' && viaCrmId && viaCrmId.id === 'V_AB' && !PA._acct.crmSubs(data).some(r => r.id === 'SBPdupabtest'), { viaId: viaId && viaId.id, viaProf: viaProf && viaProf.id, viaCrmId: viaCrmId && viaCrmId.id });
  ok('F3b the main record keeps the duplicate\'s W-9 file, its id as an alias, its name (old job rows by name find it) — and the duplicate is archived whole (mergedInto)',
    mg.rec.files.some(f => f.id === 'df1') && mg.rec.portalAliases.includes('SBPdupabtest') && mg.rec.aliasNames.includes('ABR Old Portal Copy') && mg.archived.archived === true && mg.archived.mergedInto === 'V_AB' && mg.archived.files.length === 1 && SM.resolveName('ABR Old Portal Copy', [mg.rec]).id === 'V_AB', mg.rec);

  /* F4 — no leak */
  const lo = await call(SP, { action: 'load', keys: ['subdocs:' + ot.id] }, 'tk-ot');
  const LO = JSON.stringify((lo.j.data || {})['subdocs:' + ot.id] || []);
  const peek = await call(SP, { action: 'load', keys: ['subdocs:' + ab.id] }, 'tk-ot');
  const otSub = PA._acct.crmSubOf(data, Object.assign({ role: 'sub' }, ot));
  ok('F4 another sub (Other Roofing Co): its own papers only — none of America\'s Best\'s (agreement, COI, bond, W-9, staff notes); it cannot read their documents; its record is its own',
    lo.status === 200 && /other-prices/.test(LO) && !/agreement|ab-coi|bond|w9\.pdf|staff-notes/.test(LO) && (peek.status === 403 || !JSON.stringify(peek.j).includes('agreement')) && otSub && otSub.id === 'V_OT', { LO, peek: peek.status, otSub: otSub && otSub.id });
}
function STORE_put(id){ W.STORE.set('subportal-files/u/' + id + '/bond.pdf', Buffer.from('%PDF-1.4 bond\n%%EOF')); }

/* F5 — the rules */
{
  const L = [
    { id: 'A1', isSub: true, name: 'Delta Paint', email: 'dp@delta.test', phone: '901-555-0303' },
    { id: 'A2', isSub: true, name: 'Delta Paint Co', email: 'other@deltapaint2.test', phone: '901-555-0304' },   /* same name, nothing in common → not sure */
    { id: 'B1', isSub: true, name: 'Zeta Floors', email: 'z@zeta.test' },
    { id: 'B2', isSub: true, name: 'Zeta Floors, LLC', source: 'portal', createdAt: now, email: 'Z@ZETA.test' },                          /* certain */
    { id: 'C1', isSub: true, name: 'Kilo Drywall', email: 'pm@grayco-cs.com', phone: '901-555-0501' },
    { id: 'C2', isSub: true, name: 'Lima Electric', email: 'pm@grayco-cs.com', phone: '901-555-0502' },                                  /* only GrayCo's own e-mail in common */
    { id: 'D1', isSub: true, name: 'Mike Masonry', phone: '901-555-0601', email: 'mm@mike.test' },
    { id: 'D2', isSub: true, name: 'Mike Masonry & Stone', phone: '901-555-0601', email: 'office@mikestone.test' },                      /* similar name + phone, but two company e-mail domains → not sure (patch SUBMERGE2: a phone alone is certain otherwise) */
    { id: 'E1', isSub: true, name: 'Echo Glass', email: 'e@echo.test', subNotSame: ['E2'] },
    { id: 'E2', isSub: true, name: 'Echo Glass', email: 'e@echo.test' }];                                                                /* staff said: not the same */
  const P = SM.dupPlan(L, {});
  const g = P.groups.map(x => x.main.id + '<' + x.dups.map(d => d.id).join(',')), rv = P.review.map(x => [x.a.id, x.b.id].sort().join('~'));
  ok('F5a certain → merged (Zeta Floors / Zeta Floors, LLC: the CRM\'s own record is the main one); not sure → review (Delta Paint ×2 with nothing in common, Mike Masonry ~ & Stone by phone); GrayCo\'s own e-mail proves nothing; "Not the same" never',
    g.join() === 'B1<B2' && rv.includes('A1~A2') && rv.includes('D1~D2') && !rv.includes('C1~C2') && !rv.some(x => /E1|E2/.test(x)), { g, rv });
  const m = SM.mergeSubs(Object.assign({ _fe: { contact: { v: 'Typed Main', by: 'office' } }, contact: 'Typed Main', trade: 'Floors' }, L[2]), Object.assign({ _fe: { contact: { v: 'Typed Dup', by: 'office' }, license: { v: 'TN-1', by: 'office' } }, contact: 'Typed Dup', license: 'TN-1', trade: 'Tile' }, L[3]), { at: now, by: 't' });
  ok('F5b typed values: the main\'s stays, the other\'s is in the merge note; a typed value only the duplicate has comes over (and stays typed); trades combined',
    m.rec.contact === 'Typed Main' && m.entry.conflicts.some(c => c.field === 'contact' && c.other === 'Typed Dup') && m.rec.license === 'TN-1' && m.rec._fe.license && m.rec.trade === 'Floors, Tile', m.rec);
  const u = SM.undoMerge(m.rec, m.entry, m.archived, { at: now });
  const strip = x => { const o = Object.assign({}, x); ['updatedAt', 'savedAt', 'subNotSame'].forEach(k => delete o[k]); return JSON.stringify(o); };
  ok('F5c undo: the main record exactly as before, the duplicate back as it was (+ "not the same" both ways)', strip(u.rec) === strip(Object.assign({ _fe: { contact: { v: 'Typed Main', by: 'office' } }, contact: 'Typed Main', trade: 'Floors' }, L[2])) && u.dup.id === 'B2' && !u.dup.archived && u.rec.subNotSame.includes('B2') && u.dup.subNotSame.includes('B1'), { a: strip(u.rec) });
  const after = L.filter(x => x.id !== 'B2').map(x => x.id === 'B1' ? m.rec : x);
  ok('F5d twice = nothing: after the merge the plan finds nothing more to merge', SM.dupPlan(after, {}).groups.length === 0);
}

/* ═══ B — the CRM page ═══ */
const { computer, signIn, sleep, cset, cget, onFn } = W.H;
W.H.resetCloud();
cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }]);
const OLD = [
  { id: 'V_AB', isSub: true, name: 'Americas Best Roofing', contact: 'Ann Best', _fe: { contact: { v: 'Ann Best', at: old, by: 'office' } }, email: 'office@abroofing.test', phone: '901-555-0101', trade: 'Roofing', updatedAt: old,
    files: [{ id: 'cf1', kind: 'other', label: 'Signed sub agreement', name: 'agreement.pdf', ref: 'sb:crm-files/' + H64('a') + '.pdf', hash: H64('a'), size: 1000, date: day(-30) }] },
  { id: 'SBPofficeabroofingtest', isSub: true, name: "America's Best Roofing LLC", source: 'portal', createdAt: day(-3) + 'T10:00:00Z', contact: 'Andy Best', _fe: { contact: { v: 'Andy Best', at: now, by: 'office' } },
    email: 'office@abroofing.test', phone: '(901) 555-0101', trade: 'Roofing, Gutters', w9: true, bidPortalUserId: 'u_ab', updatedAt: day(-1) + 'T10:00:00Z',
    files: [{ id: 'sf1', kind: 'w9', label: 'W-9', name: 'w9.pdf', ref: 'sb:crm-files/' + H64('e') + '.pdf', hash: H64('e'), size: 2000, date: day(-3) },
      { id: 'sf2', kind: 'other', label: 'Signed sub agreement', name: 'agreement.pdf', ref: 'sb:crm-files/' + H64('a') + '.pdf', hash: H64('a'), size: 1000, date: day(-30) }],
    portal: { userId: 'u_ab', role: 'sub', status: 'approved', docs: [{ id: 'pd1', kind: 'coi', type: 'insurance_general', label: 'General liability COI', name: 'gl.pdf', exp: day(250), at: day(-3), file: true }], team: [] } },
  { id: 'V_CR', isSub: true, name: 'Central Roofing', email: 'boss@centralroof.test', phone: '901-555-0202', trade: 'Roofing', updatedAt: old, files: [{ id: 'cr1', kind: 'coi', name: 'cr-coi.pdf', ref: 'sb:crm-files/' + H64('f') + '.pdf', exp: day(100) }] },
  { id: 'SBPcrcentralroofservicestest', isSub: true, name: 'central roofing services', source: 'portal', createdAt: day(-2) + 'T10:00:00Z', email: 'cr@centralroofservices.test', phone: '9015550202', updatedAt: day(-2) + 'T10:00:00Z',
    files: [{ id: 'cr2', kind: 'license', name: 'cr-license.pdf', ref: 'sb:crm-files/' + H64('9') + '.pdf', exp: day(300) }] },
  { id: 'V_DP', isSub: true, name: 'Delta Paint', email: 'dp@delta.test', phone: '901-555-0303', updatedAt: old },
  { id: 'V_DP2', isSub: true, name: 'Delta Paint Co', email: 'other@deltapaint2.test', phone: '901-555-0304', updatedAt: old },
  { id: 'V_MM', isSub: true, name: 'Mike Masonry', email: 'mm@mike.test', phone: '901-555-0601', updatedAt: old },
  { id: 'V_MM2', isSub: true, name: 'Mike Masonry & Stone', phone: '901-555-0601', email: 'office@mikestone.test', updatedAt: old },
  /* patch SUBMERGE2: the owner's pair (made-up e-mails) — the same name, same first name, same trades, near-identical gmail-style e-mails → merged on load */
  { id: 'V_UD1', isSub: true, name: 'Uniteddrywall construction', contact: 'Luis', email: 'uniteddrywall@freemail-demo.test', trade: 'Drywall, Paint, Siding', createdAt: '2025-02-01T10:00:00Z', updatedAt: old },
  { id: 'V_UD2', isSub: true, name: 'Uniteddrywall construction', contact: 'Luis Cancino', email: 'uniteddrywalll.construction@freemail-demo.test', trade: 'Drywall, Paint, Siding', createdAt: '2025-08-01T10:00:00Z', updatedAt: old,
    files: [{ id: 'ud1', kind: 'coi', name: 'ud-coi.pdf', ref: 'sb:crm-files/' + H64('8') + '.pdf', exp: day(120) }] },
  /* … and how it is live: already merged by the old rules, the short name kept, the fuller one only on the merged-in contact */
  { id: 'V_LU', isSub: true, name: 'Lumen Drywall Demo', contact: 'Lou', email: 'lumendw@freemail-demo.test', altEmails: ['lumendw2@freemail-demo.test'], trade: 'Drywall', updatedAt: old,
    contacts: [{ name: 'Lou Cantor', email: 'lumendw2@freemail-demo.test', role: 'from merged record', source: 'merge', at: old }], subMerges: [{ id: 'V_LUold', name: 'Lumen Drywall Demo', at: old, by: 'auto', auto: true, why: 'same company name + same phone', was: {}, added: {} }] },
  { id: 'V_K', isSub: true, name: 'Kappa Tile', email: 'k@kappa.test', phone: '901-555-0707', updatedAt: old },
  { id: 'V_O', isSub: true, name: 'Other Sub Co', email: 'o@other.test', phone: '901-555-0808', updatedAt: old, files: [{ id: 'o1', kind: 'other', name: 'other.pdf', ref: 'sb:crm-files/' + H64('7') + '.pdf' }] }];
cset('vendors', OLD);
cset('projects', [{ id: 'P1', name: 'Demo Roof Job', status: 'Active', subs: [{ subId: 'SBPofficeabroofingtest', name: "America's Best Roofing LLC", amount: 1000 }] }, { id: 'P2', name: 'Demo Drywall Job', status: 'Active', subs: [{ subId: 'V_UD2', name: 'Uniteddrywall construction' }] }]);
const FEED = [{ portalUserId: 'u_ab', email: 'office@abroofing.test', role: 'sub', status: 'approved', company: "America's Best Roofing LLC", contact: 'Andy Best', phone: '(901) 555-0101', trades: ['Roofing', 'Gutters'], signupAt: old, approvedAt: old, lastSignInAt: now, bids: 2, quotes: 0, team: [],
    docs: [{ id: 'pd1', kind: 'coi', type: 'insurance_general', label: 'General liability COI', name: 'gl.pdf', exp: day(250), at: day(-3), file: true }] },
  { portalUserId: 'u_k', email: 'k@kappa.test', role: 'sub', status: 'approved', company: 'Kappa Tile', contact: 'Kim Kappa', phone: '901-555-0707', trades: ['Tile'], signupAt: old, approvedAt: old, lastSignInAt: now, bids: 0, quotes: 0, team: [], docs: [] }];
const FEEDS = [];
onFn('sub-accounts', ({ body, A }) => {
  const staffA = A && /wjohnson|office/.test(A.name);
  if (!staffA) return { status: 403, body: { ok: false, error: 'staff only' } };
  if (body && body.action === 'crm-feed') { FEEDS.push(A.name); return { ok: true, accounts: JSON.parse(JSON.stringify(FEED)), at: new Date().toISOString() }; }
  return { ok: true, accounts: [] };
});
onFn('bid-hub', ({ query }) => query && query.subs ? { ok: true, subs: [] } : { ok: true, jobs: [], me: {} });
const waitOn = async (c, f, arg, ms = 25000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await c.ev(f, arg).catch(() => null); if (v) return v; await sleep(300); } return v; };
const list = c => c.ev(() => JSON.parse(JSON.stringify((window._crm.vendors || []))));
const byId = (L, id) => L.find(v => v.id === id);

const A = await computer('wjohnson@grayco-cs.com', { build: BUILD });
await signIn(A, 'wjohnson@grayco-cs.com', 15000);
const t0 = Date.now();
const clean = () => A.ev(() => { const L = window._crm.vendors || [], P = (window._crm.projects || []).find(p => p.id === 'P1'); const k = L.find(v => v.id === 'V_K'), ab = L.find(v => v.id === 'V_AB'), cr = L.find(v => v.id === 'V_CR');
  return !L.some(v => v.id === 'SBPofficeabroofingtest' || v.id === 'SBPcrcentralroofservicestest') && k && k.bidPortalUserId && ab && ab.subMerges && cr && cr.subMerges && P && P.subs[0].subId === 'V_AB' ? true : null; });
await waitOn(A, () => true, null, 1); { const t1 = Date.now(); while (Date.now() - t1 < 90000 && !(await clean().catch(() => null))) await sleep(500); }
const tClean = Math.round((Date.now() - t0) / 1000);
await sleep(45000);   /* past the follow-up checks (4/8/15/40 s) */
{ const t1 = Date.now(); while (Date.now() - t1 < 20000 && !(await clean().catch(() => null))) await sleep(500); }
ok('B1 one admin load, nothing pressed: clean in ' + tClean + ' s and still clean after the follow-up checks (an older copy of the list written over it in between is put back on its own)', !!(await clean()));
{
  const L = await list(A), ab = byId(L, 'V_AB') || {}, cr = byId(L, 'V_CR') || {}, k = byId(L, 'V_K') || {};
  ok('B1a ONE America\'s Best record (the CRM\'s older one) — both records\' files once each (agreement, W-9), W-9 flag, trades combined, portal sign-in + papers, the other record\'s id as an alias',
    !byId(L, 'SBPofficeabroofingtest') && L.filter(v => /americ/i.test(v.name)).length === 1 && (ab.files || []).length === 2 && ab.files.some(f => f.name === 'w9.pdf') && ab.w9 === true && /Gutters/.test(ab.trade)
    && ab.bidPortalUserId === 'u_ab' && ab.portal && ab.portal.docs.length === 1 && (ab.portalAliases || []).includes('SBPofficeabroofingtest'), ab);
  const m = (ab.subMerges || [])[0] || {};
  ok('B1b a typed value is never lost: contact "Ann Best" (main, typed) kept, "Andy Best" (typed on the other) in the merge note; the merge is recorded (who, when, why)',
    ab.contact === 'Ann Best' && (m.conflicts || []).some(c => c.field === 'contact' && c.other === 'Andy Best') && m.by === 'wjohnson@grayco-cs.com' && m.at && m.id === 'SBPofficeabroofingtest' && /same company name/.test(m.why), m);
  ok('B1c Central Roofing + "central roofing services" (same phone) → one record with both papers', !byId(L, 'SBPcrcentralroofservicestest') && (cr.files || []).length === 2 && (cr.subMerges || []).length === 1, cr);
  const st = cget('gc_sub_merges') || {}, e = (st.merges || {}).SBPofficeabroofingtest || {}, cv = cget('vendors') || [], tb = cget('grayco_tombstones') || cget('gc_tombstones') || {};
  ok('B1d the duplicate is ARCHIVED, never purged: gc_kv gc_sub_merges keeps it whole (its files, mergedInto, who, when) — and it is off the cloud\'s list (a tombstone, so no older copy brings it back)',
    e.dup && e.dup.archived === true && e.dup.mergedInto === 'V_AB' && e.dup.mergedBy === 'wjohnson@grayco-cs.com' && (e.dup.files || []).length === 2 && e.mainId === 'V_AB' && !cv.some(v => v && v.id === 'SBPofficeabroofingtest') && cv.some(v => v && v.id === 'V_AB' && (v.subMerges || []).length),
    { e: Object.keys(e), cv: cv.map(v => v && v.id), tb: Object.keys(tb).slice(0, 5) });
  const P1 = await A.ev(() => JSON.parse(JSON.stringify((window._crm.projects || []).find(p => p.id === 'P1') || null))) || { subs: [{}], none: await A.ev(() => (window._crm.projects || []).map(p => p.id).slice(0, 9)) };
  ok('B1e an old job that pointed at the duplicate\'s id now points at the main record; the resolver finds it by the old id and the old name',
    P1 && P1.subs[0].subId === 'V_AB' && (await A.ev(() => [window._gcSubResolve('SBPofficeabroofingtest').id, window._gcSubResolve("America's Best Roofing LLC").id].join())) === 'V_AB,V_AB', P1);
  ok('B1f a portal account that was not linked (Kappa Tile, same e-mail) is linked to its CRM record — no new record', k.bidPortalUserId === 'u_k' && L.filter(v => /kappa/i.test(v.name)).length === 1, k);
  ok('B1g not sure → nothing merged: Delta Paint ×2 (nothing in common) and Mike Masonry ~ Mike Masonry & Stone (same phone, two company e-mail domains) stay separate', !!byId(L, 'V_DP') && !!byId(L, 'V_DP2') && !!byId(L, 'V_MM') && !!byId(L, 'V_MM2'));
  const ud = byId(L, 'V_UD1') || {}, udm = (ud.subMerges || [])[0] || {}, udst = ((cget('gc_sub_merges') || {}).merges || {}).V_UD2 || {};
  const P2 = await A.ev(() => JSON.parse(JSON.stringify((window._crm.projects || []).find(p => p.id === 'P2') || null)));
  ok('B1h patch SUBMERGE2 — the owner\'s pair ("Uniteddrywall construction" Luis / Luis Cancino, two gmail-style e-mails) merged on load: ONE record (the older), the fuller contact name, BOTH e-mails, the COI file, the job → the main record; the other archived (mergedInto)',
    !byId(L, 'V_UD2') && L.filter(v => /uniteddrywall/i.test(v.name)).length === 1 && ud.contact === 'Luis Cancino' && ud.email === 'uniteddrywall@freemail-demo.test' && (ud.altEmails || []).includes('uniteddrywalll.construction@freemail-demo.test')
    && (ud.files || []).some(f => f.name === 'ud-coi.pdf') && /same contact first name/.test(udm.why) && udst.dup && udst.dup.mergedInto === 'V_UD1' && P2 && P2.subs[0].subId === 'V_UD1', { ud, udm, P2 });
  const lu = byId(L, 'V_LU') || {};
  ok('B1i patch SUBMERGE2 — a record the old rules already merged gets the fuller name of its person ("Lou" → "Lou Cantor", the short one kept on contactShortWas), once', lu.contact === 'Lou Cantor' && lu.contactShortWas === 'Lou' && (cget('vendors') || []).some(v => v && v.id === 'V_LU' && v.contact === 'Lou Cantor'), lu);
}
/* B2 — the Subs tab + the sub's page */
await A.ev(() => window._setView('subs'));
const cards = await waitOn(A, () => { const c = document.querySelectorAll('[data-gcsm-card]'); return c.length ? [...c].map(x => x.textContent) : null; }, null, 20000);
ok('B2a Subs tab: "Possible duplicate — Merge / Not the same" cards for the two not-sure pairs (no popup)', cards && cards.length === 2 && cards.some(t => /Delta Paint/.test(t) && /Merge/.test(t) && /Not the same/.test(t)) && cards.some(t => /Mike Masonry/.test(t)) && A.dialogs.length === 0, { cards, d: A.dialogs });
const openSub = async id => { await A.ev(() => window._setView('subs')); await sleep(800); await waitOn(A, i => { const t = document.querySelector('table.gc-subcomp'); return t && [...t.querySelectorAll('tbody tr')].some(r => r.querySelector('b') && (window._crm.vendors || []).some(v => v.id === i && v.name === r.querySelector('b').textContent.replace(/[^\w)\]\s.,&'-]+$/u, '').trim())); }, id, 15000);
  const how = await A.ev(i => { const v = (window._crm.vendors || []).find(x => x.id === i); const rows = [...document.querySelector('table.gc-subcomp').querySelectorAll('tbody tr')]; const tr = rows.find(r => r.querySelector('b') && r.querySelector('b').textContent.replace(/[^\w)\]\s.,&'-]+$/u, '').trim() === v.name); if (!tr) return rows.map(r => (r.querySelector('b') || {}).textContent); tr.querySelector('b').click(); return 'ok'; }, id); if (how !== 'ok') console.log('openSub', id, JSON.stringify(how)); };
await openSub('V_AB');
const det = await waitOn(A, () => { const d = document.querySelector('[data-gcsm-detail="V_AB"]'); return d && d.querySelector('[data-gcsm-papers]') ? { t: d.textContent, undo: !!d.querySelector('[data-gcsm-undo="SBPofficeabroofingtest"]'), rows: [...d.querySelectorAll('[data-gcsm-paper]')].map(r => r.textContent) } : null; }, null, 15000);
ok('B2b the sub\'s page: "🔗 Merged from America\'s Best Roofing LLC on <date>", what differed (contact), ↩ Undo merge (admin)',
  det && /Merged from America's Best Roofing LLC on [A-Z][a-z]{2} \d+, \d{4}/.test(det.t) && /contact: kept Ann Best — the other had Andy Best/.test(det.t) && det.undo, det);
const subView = await A.ev(() => window._gcSubMatch.papersOf((window._crm.vendors || []).find(v => v.id === 'V_AB'), null, { forSub: true }).map(p => p.name).sort());
ok('B2c 📂 Papers on the CRM record = the list the sub sees in My Documents (one rule, sub-match.js papersOf): the agreement, the W-9 and the COI they uploaded in the portal — each once, with who sees it',
  det && det.rows.length === 3 && det.rows.some(r => /gl\.pdf/.test(r) && /uploaded in their portal/.test(r)) && det.rows.some(r => /w9\.pdf/.test(r)) && det.rows.filter(r => /agreement\.pdf/.test(r)).length === 1 && det.rows.every(r => /sub sees it/.test(r)) && subView.join() === 'agreement.pdf,gl.pdf,w9.pdf', { det, subView });
await A.ev(() => document.querySelector('[data-gcsm-detail="V_AB"] [data-gcsm-vis]').click());
const so = await waitOn(A, () => { const v = (window._crm.vendors || []).find(x => x.id === 'V_AB'); const n = window._gcSubMatch.papersOf(v, null, { forSub: true }).length; return (v.files || []).some(f => f.staffOnly) ? { n, cell: (document.querySelector('[data-gcsm-detail="V_AB"]') || {}).textContent || '' } : null; }, null, 10000);
ok('B2d 🔒 Staff only on a CRM file → the sub no longer gets it (their list loses it); the CRM shows it as staff only', so && so.n === 2 && /staff only/.test(so.cell), so);
await A.ev(() => document.querySelector('[data-gcsm-detail="V_AB"] [data-gcsm-vis]') && [...document.querySelectorAll('[data-gcsm-detail="V_AB"] [data-gcsm-vis]')].find(b => /Show to sub/.test(b.textContent)).click());
await sleep(800);

/* B3 — twice = nothing */
{
  await waitOn(A, () => { const p = window._gcSubMerge.plan(); return p && !p.length ? true : null; }, null, 30000);
  const before = await A.ev(() => window._gcSubMerge.last().at);
  const r = await A.ev(() => { const x = window._gcSubMerge.run('test again'); return Array.isArray(x) ? x.length : -1; });
  const after = await A.ev(() => window._gcSubMerge.last().at);
  ok('B3a run again → nothing to do, nothing done (no merge, no save, no archive write)', r > 0 && before === after && (await A.ev(() => window._gcSubMerge.plan().length)) === 0, { r, before, after });
  const B = await computer('wjohnson@grayco-cs.com', { build: BUILD });
  await signIn(B, 'wjohnson@grayco-cs.com', 15000);
  await waitOn(B, () => (window._crm.vendors || []).some(v => v.id === 'V_AB' && (v.subMerges || []).length) ? true : null, null, 40000); await sleep(9000);
  const LB = await list(B);
  ok('B3b another computer\'s load: the same one record each, the duplicates stay off, nothing merged again', LB.filter(v => /americ/i.test(v.name)).length === 1 && !byId(LB, 'SBPofficeabroofingtest') && (byId(LB, 'V_AB').subMerges || []).length === 1 && (await B.ev(() => window._gcSubMerge.last().merged.length)) === 0, LB.map(v => v.id));
  await B.close().catch(() => {});
}
/* B4 — the cards */
await A.ev(() => window._setView('dashboard')); await sleep(300); await A.ev(() => window._setView('subs'));
await waitOn(A, () => document.querySelector('[data-gcsm-notsame="V_DP"],[data-gcsm-notsame="V_DP2"]'), null, 15000);
await A.ev(() => document.querySelector('[data-gcsm-notsame="V_DP"],[data-gcsm-notsame="V_DP2"]').click());
const ns = await waitOn(A, () => !document.querySelector('[data-gcsm-notsame="V_DP"],[data-gcsm-notsame="V_DP2"]') && (window._crm.vendors || []).find(v => v.id === 'V_DP').subNotSame ? true : null, null, 10000);
await sleep(2500);
ok('B4a "Not the same" → the card is gone and remembered (gc_sub_merges + on both records); both stay', ns && (cget('gc_sub_merges').notSame || {})['V_DP|V_DP2'] && (await list(A)).filter(v => /Delta Paint/.test(v.name)).length === 2, cget('gc_sub_merges'));
await A.ev(() => document.querySelector('[data-gcsm-merge="V_MM"],[data-gcsm-merge="V_MM2"]').click());
const mm = await waitOn(A, () => { const L = window._crm.vendors || []; return !L.some(v => v.id === 'V_MM2') && (L.find(v => v.id === 'V_MM') || {}).subMerges ? L.find(v => v.id === 'V_MM') : null; }, null, 10000);
ok('B4b 🔗 Merge on a card → one record (staff, recorded as staff)', mm && mm.subMerges[0].auto === false && mm.subMerges[0].id === 'V_MM2' && (await A.ev(() => document.querySelectorAll('[data-gcsm-card]').length)) === 0, mm);

/* B5 — undo */
await openSub('V_AB');
await waitOn(A, () => document.querySelector('[data-gcsm-undo="SBPofficeabroofingtest"]'), null, 10000);
await A.ev(() => document.querySelector('[data-gcsm-undo="SBPofficeabroofingtest"]').click());
const un = await waitOn(A, () => { const L = window._crm.vendors || []; const d = L.find(v => v.id === 'SBPofficeabroofingtest'), a = L.find(v => v.id === 'V_AB'); return d && a && !(a.subMerges || []).length ? { d, a } : null; }, null, 15000);
await sleep(2500);
{
  const a = un && un.a, d = un && un.d, st = cget('gc_sub_merges') || {};
  ok('B5a ↩ Undo merge (admin) → the duplicate is back as it was (its files, typed contact, portal); the main record without what the merge added (W-9 file, Gutters), its own agreement kept',
    a && d && d.contact === 'Andy Best' && d.files.length === 2 && d.portal && !d.archived && !d.mergedInto && a.files.length === 1 && a.files[0].name === 'agreement.pdf' && !/Gutters/.test(a.trade) && !(a.portalAliases || []).includes('SBPofficeabroofingtest') && a.contact === 'Ann Best', un);
  ok('B5b recorded: the archive says undone (who, when) and "not the same"; the cloud\'s list has both again', st.merges.SBPofficeabroofingtest.undone && st.merges.SBPofficeabroofingtest.undone.by === 'wjohnson@grayco-cs.com' && (cget('vendors') || []).some(v => v && v.id === 'SBPofficeabroofingtest'), st.merges.SBPofficeabroofingtest);
  await A.ev(() => window._gcSubMerge.run('after undo')); await sleep(1500);
  ok('B5c the next run does not merge them again', (await list(A)).some(v => v.id === 'SBPofficeabroofingtest'));
}
ok('B5d no blocking popups the whole time; no page errors from this patch', A.dialogs.length === 0 && !A.errs.some(e => /submerge|gcsm|_gcSubMerge/i.test(e)), { d: A.dialogs, e: A.errs.slice(0, 5) });
await A.b.close().catch(() => {});

/* B6 — a PM */
{
  const cv = (cget('vendors') || []).concat([{ id: 'V_Z1', isSub: true, name: 'Zeta Floors', email: 'z@zeta.test', updatedAt: old }, { id: 'V_Z2', isSub: true, name: 'Zeta Floors LLC', email: 'z@zeta.test', updatedAt: old }]);
  cset('vendors', cv);
  const M = await computer('pm@grayco-cs.com', { build: BUILD });
  await signIn(M, 'pm@grayco-cs.com', 15000);
  await waitOn(M, () => (window._crm.vendors || []).some(v => v.id === 'V_Z2') ? true : null, null, 40000); await sleep(10000);
  ok('B6 a PM\'s computer merges nothing and shows no cards', (await M.ev(() => (window._crm.vendors || []).filter(v => /Zeta/.test(v.name)).length)) === 2 && (await M.ev(() => window._gcSubMerge.cardsHtml())) === '' && (cget('vendors') || []).filter(v => v && /Zeta/.test(v.name)).length === 2);
  await M.b.close().catch(() => {});
}
const n = R.filter(Boolean).length; console.log('SUBMERGE ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
