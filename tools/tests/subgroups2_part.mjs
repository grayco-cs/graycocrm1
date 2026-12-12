// subgroups2_part.mjs <build-dir> — run by test_SUBGROUPS.mjs (its first part, in its own process). patch SUBGROUPS2 (owner 12/11: "make sure
// we have the right subs and make the right groups for it"; then "build auto-invite now but DEFAULT OFF, with a switch staff (Admin only) can
// turn on"). The REAL subportal.js / bid-hub.js / portal.js on qaa_world's in-memory Supabase; the built bid site (subportal/) in Chromium.
// Made-up companies / e-mails / phones only; offline; no e-mail is sent (PORTAL_MAIL_OFF).
//   rules: trade normalization, group matching (kind incl. insurance → residential, state, radius, ⭐ / 🏠, papers, ⛔), duplicates
//   server: staff-only gate (by role), the view, default groups, fixes (a suggestion never applied by itself), archive / merge (never purge),
//           the CRM's own named groups kept; "Invite a group" = the members' e-mails, nothing sent
//   auto-invite: master OFF → nothing; master + group ON → ONE ✅ Approvals item with the right members; private job → only the preferred
//           group; ⛔ / unapproved / papers missing / already invited left out; approve → the existing invite path; switched off → nothing
//   UI (SHOTS=<dir>): groups list, a group with members + preview, the clean-up list, the auto-invite switches; 👥 Invite a group ticks
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow, rowData, H } = W;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.env.SHOTS || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = await f(); if (v) return v; await sleep(200); } return null; };
W.install();
const F = W.fns(BUILD);
const LIB = path.join(BUILD, 'netlify/functions/_lib/');
const C = require(LIB + 'subgroups-core.js'), SG = require(LIB + 'subgroups.js');
const now = new Date().toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

/* ═══ 1. the rules (pure) ═══ */
const nt = C.normTrades(['Masonry, Concrete', 'Sheetrock', 'Sub', 'Heating & Air']);
ok('G1 trades normalize to the master list ("Sheetrock" → Drywall, "Heating & Air" → HVAC); "Masonry, Concrete" is messy (two trades in one box); "Sub" is ignored, never a trade',
  ['masonry', 'concrete', 'drywall', 'hvac'].every(t => nt.ids.includes(t)) && nt.messy.includes('Masonry, Concrete') && !nt.unknown.includes('Sub') && !nt.messy.includes('Sub'), nt);
ok('G2 a job\'s kind: insurance → insurance + residential (bidkinds.js); multifamily; nothing set → commercial',
  JSON.stringify(C.jobKinds({ projectType: 'insurance' })) === '["insurance","residential"]' && C.jobKinds({ projectType: 'multifamily' })[0] === 'multifamily' && C.jobKinds({})[0] === 'commercial');
const mk = (o) => Object.assign({ key: 'c:' + (o.id || 'x'), status: 'approved', trades: ['drywall'], kinds: [], area: C.subArea({}, { state: 'TN', zip: '38117' }, null, {}), papers: { w9: true, coi: true, coiExp: DAY(200), licMissing: [] }, email: (o.id || 'x') + '@sub.test' }, o);
const resRule = C.cleanRule({ trade: 'shingle', kinds: ['residential', 'insurance'], states: ['tn'] }), comRule = C.cleanRule({ trade: 'shingle', kinds: ['commercial'], states: ['tn'] });
const insJob = { projectType: 'insurance', tradesSought: 'Shingle roofing', address: '5 Demo St, Memphis, TN 38117' };
ok('G3 "Roofing — Residential/Insurance" fits an insurance job; "Roofing — Commercial" does not', C.jobFits(resRule, insJob).ok && !C.jobFits(comRule, insJob).ok, [C.jobFits(resRule, insJob), C.jobFits(comRule, insJob)]);
ok('G4 a sub who does residential is in a group asking for insurance work; a commercial-only sub is not; a sub with no kind on file stays in (flagged)',
  C.matchSub(C.cleanRule({ trade: 'drywall', kinds: ['insurance'] }), mk({ kinds: ['residential'] })).ok && !C.matchSub(C.cleanRule({ trade: 'drywall', kinds: ['insurance'] }), mk({ kinds: ['commercial'] })).ok
  && C.matchSub(C.cleanRule({ trade: 'drywall', kinds: ['insurance'] }), mk({ kinds: [] })).why.includes('kind not on file'));
const msSub = mk({ id: 'ms', area: C.subArea({ businessState: 'MS', businessZip: '38671' }, {}, null, {}) });
ok('G5 state: an MS sub is in "— MS", not in "— TN"; Memphis metro covers a Shelby / DeSoto sub (area picker)', C.matchSub(C.cleanRule({ trade: 'drywall', states: ['ms'] }), msSub).ok && !C.matchSub(C.cleanRule({ trade: 'drywall', states: ['tn'] }), msSub).ok
  && C.matchSub(C.cleanRule({ trade: 'drywall', areas: ['memphis-metro'] }), mk({ area: C.subArea({ serviceAreas: ['desoto'] }, {}, null, {}) })).ok);
ok('G6 radius: a Memphis ZIP is within 25 mi of the job, Tupelo is not, no ZIP is out', C.matchSub(C.cleanRule({ trade: 'drywall', radiusMi: 25 }), mk({}), { center: '38103' }).ok
  && !C.matchSub(C.cleanRule({ trade: 'drywall', radiusMi: 25 }), mk({ area: C.subArea({ businessZip: '38801', businessState: 'MS' }, {}, null, {}) }), { center: '38103' }).ok
  && !C.matchSub(C.cleanRule({ trade: 'drywall', radiusMi: 25 }), mk({ area: { states: ['tn'], areaIds: [], any: false, zip: '' } }), { center: '38103' }).ok);
ok('G7 ⭐ / 🏠 preferred only: only that group\'s stars', C.matchSub(C.cleanRule({ trade: 'drywall', preferredOnly: 'commercial' }), mk({ prefCom: true })).ok && !C.matchSub(C.cleanRule({ trade: 'drywall', preferredOnly: 'commercial' }), mk({ prefRes: true })).ok
  && C.matchSub(C.cleanRule({ trade: 'drywall', preferredOnly: 'residential' }), mk({ prefRes: true })).ok);
const pr = C.cleanRule({ trade: 'drywall', papersOk: true }), pe = C.cleanRule({ trade: 'electrical', papersOk: true });
ok('G8 papers OK: no W-9 out, an expired COI out, Electrical with no license out; all on file in', C.matchSub(pr, mk({})).ok && !C.matchSub(pr, mk({ papers: { w9: false, coi: true } })).ok
  && !C.matchSub(pr, mk({ papers: { w9: true, coi: true, coiExp: DAY(-3), licMissing: [] } })).ok && !C.matchSub(pe, mk({ trades: ['electrical'], papers: { w9: true, coi: true, coiExp: DAY(90), licMissing: ['electrical'] } })).ok);
ok('G9 ⛔ do not use is never in a group (even a rule that says otherwise); pending / archived are not either', !C.matchSub({ trade: 'drywall', kinds: [], states: [], areas: [], excludeDoNotUse: false }, mk({ status: 'dnu' })).ok
  && !C.matchSub(C.cleanRule({ trade: 'drywall' }), mk({ status: 'pending' })).ok && !C.matchSub(C.cleanRule({ trade: 'drywall' }), mk({ status: 'archived' })).ok);
const dd = C.dupes([{ key: 'c:a', company: 'Same Phone LLC', phones: ['9015550101'], emails: ['a@x.test'] }, { key: 'c:b', company: 'Other Name', phones: ['(901) 555-0101'], emails: ['b@x.test'] },
  { key: 'c:c', company: 'Acme Paint Co.', phones: [], emails: ['c@x.test'] }, { key: 'e:d', company: 'ACME Paint, LLC', phones: [], emails: ['d@x.test'] }, { key: 'c:e', company: 'Lone Wolf', phones: [], emails: ['e@x.test'] }]);
ok('G10 duplicates: the same phone (any format) and the same company name (LLC / Co. / case) → two pairs; nothing private in the answer', dd.length === 2 && dd.some(g => g.by.includes('phone') && g.keys.join() === 'c:a,c:b') && dd.some(g => g.by.includes('company'))
  && !/555|@/.test(JSON.stringify(dd)), dd);

/* ═══ 2. the world ═══ */
H.resetCloud(); H.cset('projects', []); H.cset('leads', []); H.cset('schedule', []);
const OWN = 'owner@grayco-cs.com', EST = 'est.demo@grayco-cs.com', SUP = 'super.demo@grayco-cs.com';
H.cset('users', [{ id: 'c1', name: 'Demo Owner', email: OWN, role: 'Admin', active: true }, { id: 'c2', name: 'Est Demo', email: EST, role: 'Estimator', active: true }, { id: 'c3', name: 'Super Demo', email: SUP, role: 'Superintendent', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: EST, name: 'Est Demo', role: 'estimator', active: true }, { email: SUP, name: 'Super Demo', role: 'superintendent', active: true });
[['st_owner', OWN, 'Demo Owner'], ['st_est', EST, 'Est Demo'], ['st_sup', SUP, 'Super Demo']].forEach(([id, e, n]) => putRow('users', id, { id, email: e, name: n, role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: id, email: e }));
const P = { w9: true, coi: true, insExp: DAY(200) };
const V = (id, company, trade, x) => Object.assign({ id, name: company, company, email: id + '@sub.test', phone: '901-555-0' + (100 + Math.floor(Math.random() * 800)), isSub: true, trade }, x || {});
H.cset('vendors', [
  V('v_dry1', 'Alpha Drywall', 'Drywall', Object.assign({ state: 'TN', zip: '38117', tags: ['Commercial'], subFlag: 'preferred', subFlagAt: now }, P)),
  V('v_dry2', 'Beta Walls', 'Sheetrock, Paint', Object.assign({ state: 'MS', zip: '38671', tags: ['Residential'] }, P)),
  V('v_dry3', 'Gamma Interiors', 'Drywall', { state: 'TN', zip: '38118', coi: true, insExp: DAY(100) }),          /* no W-9 */
  V('v_dry4', 'Delta Drywall', 'Drywall', Object.assign({ state: 'TN', zip: '38119', subFlag: 'dnu' }, P)),         /* ⛔ */
  V('v_dry5', 'Echo Drywall', 'Drywall', Object.assign({ state: 'TN', zip: '38120', portal: { status: 'pending' } }, P)),   /* not approved */
  V('v_dry6', 'Golf Drywall', 'Drywall', Object.assign({ state: 'TN', zip: '38104' }, P)),                         /* already invited to J1 */
  V('v_ele1', 'Volt Electric', 'Electrical', Object.assign({ state: 'TN', zip: '38116' }, P)),                     /* no license */
  V('v_roof1', 'Storm Roofing', 'Shingle roofing', Object.assign({ state: 'TN', zip: '38115', tags: ['Insurance claims'] }, P)),
  V('v_roof2', 'Top Shingles', 'Shingle roofing', Object.assign({ state: 'TN', zip: '38134' }, P)),
  V('v_none', 'Mystery Gutter Co', '', { state: 'TN', zip: '38111' }),
  V('v_dupA', 'Same Phone LLC', 'Paint', { phone: '901-555-0999', state: 'TN' }),
  V('v_dupB', 'Different Name Painting', 'Paint', { phone: '(901) 555-0999', state: 'TN' })]);
H.cset('subs', []);
H.cset('gc_sub_favs', { v: 1, favs: {}, favsRes: { 'c:v_roof1': { key: 'c:v_roof1', crmId: 'v_roof1', email: 'v_roof1@sub.test', company: 'Storm Roofing', on: true, by: OWN, at: now, group: 'residential' } }, log: [] });
/* the CRM page's own named group (patch SUBGROUPS) — must survive every server write */
H.cset('gc_sub_groups', { v: 1, groups: { g_crm: { id: 'g_crm', name: 'Tupelo area', emoji: '📍', color: '', subs: ['v_dry2'], labels: {}, createdBy: 'Demo Owner', createdAt: now, updatedAt: now, updatedBy: 'Demo Owner', rev: 'r1', archived: false, archivedAt: '' } } });
const bsub = (id, email, company, x) => { putRow('users', id, Object.assign({ id, role: 'sub', approved: true, email, name: company + ' Person', company, trades: ['Drywall'], authUserId: 'auth-' + id, finishedAt: now }, x || {}), { user_id: id, email }); putRow('subdocs', id, { items: [] }, { user_id: id }); };
bsub('u_dry1', 'v_dry1@sub.test', 'Alpha Drywall', { crmSubId: 'v_dry1', workTypes: ['commercial'] });   /* linked → ONE sub */
bsub('u_fox', 'fox@sub.test', 'Foxtrot Drywall', { workTypes: ['commercial', 'residential'], businessState: 'TN', businessZip: '38118', papersCrm: [{ kind: 'w9' }, { kind: 'coi', exp: DAY(150) }] });
const job = (id, x) => putRow('jobs', id, Object.assign({ id, status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(20), pmId: 'st_owner', estimatorId: 'st_owner', grayCoRole: 'gc', tradesSought: 'Drywall', createdAt: now, postedAt: now, postedBy: OWN }, x), { job_id: id });
job('J1', { title: 'Demo Office Drywall', address: '1 Demo Way, Memphis, TN 38103' });
putRow('invites', 'i_g', { id: 'i_g', jobId: 'J1', email: 'v_dry6@sub.test', token: 'tg', createdAt: now }, { job_id: 'J1', email: 'v_dry6@sub.test' });
ACC[OWN] = { pw: 'Admin-Pass-1', id: 'auth-owner' }; ACC['fox@sub.test'] = { pw: 'Sub-Pass-1', id: 'auth-u_fox' };
TOK['tk-own'] = OWN; TOK['tk-est'] = EST; TOK['tk-sup'] = SUP; TOK['tk-fox'] = 'fox@sub.test';
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer ' + tok }, body: JSON.stringify(body) }); let b = {}; try { b = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, b }; };
/* the gc_kv rows with real compare-and-swap (the read's updated_at must still be the row's) */
let tick = 0; const stamp = () => { tick = Math.max(Date.now(), tick + 1); return new Date(tick).toISOString(); };
const casFor = key => ({ read: async () => { const r = H.cloud.get(key); return { v: r ? JSON.parse(JSON.stringify(r.value)) : null, at: r ? r.updated_at : '', exists: !!r }; },
  cas: async (v, at) => { const r = H.cloud.get(key); if ((r ? r.updated_at : '') !== (at || '')) return false; H.cloud.set(key, { key, value: JSON.parse(JSON.stringify(v)), updated_at: stamp() }); return true; } });
H.cloud.set('gc_sub_groups', Object.assign({}, H.cloud.get('gc_sub_groups'), { updated_at: stamp() }));
const G = casFor(SG.KEY), LG = casFor(SG.LOG_KEY);
SG._D.read = G.read; SG._D.cas = G.cas; SG._D.logRead = LG.read; SG._D.logCas = LG.cas;
let PAUSED = false; SG._D.paused = async () => PAUSED;
const doc = () => (H.cloud.get(SG.KEY) || {}).value || {};
const queue = () => { let v = (H.cloud.get('gc_approval_queue') || {}).value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } } return (Array.isArray(v) ? v : (v && v.list) || []).filter(x => x && x.kind === 'sub_autoinvite'); };
const invitesOf = j => W.rowsOf('invites').filter(r => r.data && r.data.jobId === j && !r.data.archivedAt);

/* ═══ 3. the gate ═══ */
let r = await call('tk-fox', { action: 'sub-groups', op: 'get' });
ok('S1 a sub: 403 (never sees groups, other subs or numbers)', r.code === 403, r);
r = await call('tk-sup', { action: 'sub-groups', op: 'get' });
ok('S2 GrayCo staff whose role is not Admin / estimator / office (a superintendent): 403', r.code === 403, r);
r = await call('tk-est', { action: 'sub-groups', op: 'get' });
const VW = r.b, byCo = n => (VW.subs || []).find(x => x.company === n);
ok('S3 an estimator: the view (canEdit, not canAdmin); the auto-invite switch starts OFF and approval ON', r.code === 200 && VW.canEdit && !VW.canAdmin && VW.settings.autoInvite === false && VW.settings.approval === true, { code: r.code, s: VW.settings });
ok('S4 every sub once: the CRM record and its linked bid-site account are ONE row; a bid-site-only account is its own row', (VW.subs || []).filter(x => x.company === 'Alpha Drywall').length === 1 && byCo('Alpha Drywall').onBidSite && byCo('Alpha Drywall').inCrm && !!byCo('Foxtrot Drywall') && !byCo('Foxtrot Drywall').inCrm, (VW.subs || []).map(x => x.company));
ok('S5 each row: trades on the master list, kinds, states, status, papers, ⭐ / 🏠', JSON.stringify(byCo('Beta Walls').trades) === '["drywall","paint"]' && byCo('Alpha Drywall').kinds.includes('commercial') && byCo('Beta Walls').area.states.includes('ms')
  && byCo('Delta Drywall').status === 'dnu' && byCo('Echo Drywall').status === 'pending' && !byCo('Gamma Interiors').papers.w9 && byCo('Alpha Drywall').prefCom && byCo('Storm Roofing').prefRes && byCo('Storm Roofing').kinds.includes('insurance'), [byCo('Beta Walls'), byCo('Storm Roofing')]);
ok('S6 clean-up lists: no trade (with a suggestion from the name), messy trade text, no kind, duplicates, papers', VW.cleanup.noTrade.some(x => x.key === 'c:v_none' && x.suggest.includes('gutters')) && byCo('Mystery Gutter Co').trades.length === 0
  && VW.cleanup.messyTrade.some(x => x.key === 'c:v_dry2') && VW.cleanup.noKind.length > 0 && VW.cleanup.dupes.some(g => g.keys.includes('c:v_dupA') && g.keys.includes('c:v_dupB')) && VW.cleanup.papers.some(x => x.key === 'c:v_dry3'), VW.cleanup);
ok('S7 default groups offered (trade × kind × state, 2+ subs), nothing made until a person taps', VW.suggested.some(g => g.name === 'Drywall — Commercial — TN') && Object.keys(doc().groups).length === 1, VW.suggested.map(g => g.name));

/* ═══ 4. groups ═══ */
r = await call('tk-est', { action: 'sub-groups', op: 'defaults' });
const gD = doc().groups['auto-drywall-com-tn'];
ok('S8 ✨ Make the default groups: saved filters with the rule shape, auto-invite OFF on each, the CRM picker\'s subs list filled; the CRM\'s own group kept', r.code === 200 && r.b.made >= 3 && gD && gD.autoInvite === false && gD.rule.trade === 'drywall' && gD.rule.excludeDoNotUse === true
  && JSON.stringify(gD.rule.states) === '["tn"]' && gD.subs.includes('v_dry1') && !gD.subs.includes('v_dry4') && doc().groups.g_crm && doc().groups.g_crm.subs.join() === 'v_dry2', { r: r.b, gD });
r = await call('tk-est', { action: 'sub-groups', op: 'get' });
const gv = (r.b.groups || []).find(g => g.id === 'auto-drywall-com-tn'), mem = k => gv.members.includes(k);
ok('S9 "Drywall — Commercial — TN": Alpha, Golf, Foxtrot, Gamma in; ⛔ Delta, pending Echo, MS-only Beta out', mem('c:v_dry1') && mem('c:v_dry6') && mem('e:fox@sub.test') && mem('c:v_dry3') && !mem('c:v_dry4') && !mem('c:v_dry5') && !mem('c:v_dry2'), gv);
r = await call('tk-est', { action: 'sub-groups', op: 'preview', id: 'auto-drywall-com-tn', jobId: 'J1' });
ok('S10 preview on a real job: who WOULD be invited (papers OK, not invited yet) — Golf (already invited) and Gamma (no W-9) left out; nothing sent', r.code === 200 && r.b.would.includes('c:v_dry1') && r.b.would.includes('e:fox@sub.test') && !r.b.would.includes('c:v_dry6') && !r.b.would.includes('c:v_dry3') && r.b.skipped.invited === 1 && r.b.skipped.papers === 1 && invitesOf('J1').length === 1, r.b);
r = await call('tk-est', { action: 'sub-groups', op: 'preview', id: 'auto-shingle-res-tn' });
ok('S11 preview with no job picked: a sample job in the group\'s area', r.code === 200 && r.b.sample === true && /Memphis, TN/.test(r.b.job.address) && r.b.fits.ok, r.b);
r = await call('tk-est', { action: 'sub-groups', op: 'save', group: { name: 'Electric — Memphis metro', rule: { trade: 'Electrical', kinds: ['commercial'], areas: ['memphis-metro'], papersOk: true, excludeDoNotUse: false } } });
const ge = doc().groups[r.b.id];
ok('S12 a group a person makes: the trade read to the master list, ⛔ always excluded, auto-invite OFF', r.code === 200 && ge.rule.trade === 'electrical' && ge.rule.excludeDoNotUse === true && ge.autoInvite === false && ge.rule.papersOk === true, ge);

/* ═══ 5. clean-up fixes (a person's tap), archive / merge (never purge) ═══ */
r = await call('tk-est', { action: 'sub-groups', op: 'fix', key: 'c:v_none', fix: { trades: ['gutters'] } });
r = await call('tk-est', { action: 'sub-groups', op: 'get' });
const mys = r.b.subs.find(x => x.key === 'c:v_none');
ok('S13 a fix is applied only on the tap, kept with who / when + history; the CRM record\'s typed trade is untouched', JSON.stringify(mys.trades) === '["gutters"]' && mys.fixed && doc().fixes['c:v_none'].history.length === 1 && H.cget('vendors').find(x => x.id === 'v_none').trade === '', mys);
await call('tk-est', { action: 'sub-groups', op: 'subarchive', key: 'c:v_dupB', why: 'test' });
await call('tk-est', { action: 'sub-groups', op: 'merge', key: 'e:fox@sub.test', into: 'c:v_dry1' });
r = await call('tk-est', { action: 'sub-groups', op: 'get' });
ok('S14 archive: the sub reads archived (out of every group), its record is still there; merge: counted once, both records kept', r.b.subs.find(x => x.key === 'c:v_dupB').status === 'archived' && !!H.cget('vendors').find(x => x.id === 'v_dupB')
  && !r.b.subs.find(x => x.key === 'e:fox@sub.test') && r.b.subs.find(x => x.key === 'c:v_dry1').mergedFrom.includes('e:fox@sub.test') && !!rowData('users/u_fox'), r.b.subs.map(x => x.key + ':' + x.status));
await call('tk-est', { action: 'sub-groups', op: 'unmerge', key: 'e:fox@sub.test' }); await call('tk-est', { action: 'sub-groups', op: 'subrestore', key: 'c:v_dupB' });
r = await call('tk-est', { action: 'sub-groups', op: 'get' });
ok('S15 undo: unmerge and restore bring both back (history kept)', !!r.b.subs.find(x => x.key === 'e:fox@sub.test') && r.b.subs.find(x => x.key === 'c:v_dupB').status === 'approved' && !!doc().merges['e:fox@sub.test'].undoneAt);

/* ═══ 6. 👥 Invite a group: the members, nothing sent ═══ */
const inv0 = W.rowsOf('invites').length;
r = await call('tk-est', { action: 'sub-groups', op: 'forjob', jobId: 'J1' });
const fj = (r.b.groups || []).find(g => g.id === 'auto-drywall-com-tn');
ok('S16 Invite a group on a job: the groups that fit it first, with their members\' e-mails (⛔ / pending never) — no invite made, no e-mail', r.code === 200 && fj && fj.fits && fj.members.some(m => m.email === 'v_dry1@sub.test') && !fj.members.some(m => /v_dry4|v_dry5/.test(m.email))
  && W.rowsOf('invites').length === inv0 && r.b.master === false, r.b);

/* ═══ 7. auto-invite ═══ */
r = await call('tk-est', { action: 'sub-groups', op: 'settings', autoInvite: true });
ok('A1 only an Admin turns auto-invite on (an estimator: 403)', r.code === 403 && doc().settings.autoInvite !== true, r);
r = await call('tk-own', { action: 'sub-groups', op: 'groupauto', id: 'auto-drywall-com-tn', on: true });
ok('A2 an Admin turns a group\'s auto-invite on', r.code === 200 && doc().groups['auto-drywall-com-tn'].autoInvite === true);
/* master OFF (default) → a job going on the bid site invites nobody, queues nothing */
r = await call('tk-own', { action: 'save', key: 'jobs', upsert: [{ id: 'J2', title: 'Demo Clinic Drywall', address: '2 Demo Way, Memphis, TN 38103', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(20), tradesSought: 'Drywall', grayCoRole: 'gc', createdAt: now }] });
await sleep(300);
ok('A3 master OFF: a new job on the bid site → no ✅ Approvals item, no invite', r.code === 200 && !!rowData('jobs/J2') && queue().length === 0 && invitesOf('J2').length === 0, { code: r.code, q: queue().length });
const direct = await SG.onPosted(rowData('jobs/J2'), { email: OWN });
ok('A4 … and the hook itself answers "off" without reading anyone (nothing sent)', direct.off === true && queue().length === 0);
r = await call('tk-own', { action: 'sub-groups', op: 'settings', autoInvite: true });
ok('A5 an Admin switches it ON (logged)', r.code === 200 && doc().settings.autoInvite === true && (H.cloud.get(SG.LOG_KEY).value.log || []).some(l => l.what === 'settings' && l.autoInvite === true));
r = await call('tk-own', { action: 'save', key: 'jobs', upsert: [{ id: 'J3', title: 'Demo School Drywall', address: '3 Demo Way, Memphis, TN 38103', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(20), tradesSought: 'Drywall', grayCoRole: 'gc', createdAt: now }] });
const q3 = await until(async () => queue().find(x => x.meta && x.meta.jobId === 'J3'), 8000);
const em3 = q3 ? q3.meta.emails.slice().sort() : [];
ok('A6 master + group ON: ONE "Auto-invite N subs to <job>" item on ✅ Approvals with the eligible members — no invite yet', !!q3 && /^Auto-invite \d+ subs? to Demo School Drywall$/.test(q3.title) && em3.join() === ['fox@sub.test', 'v_dry1@sub.test', 'v_dry6@sub.test'].sort().join() && invitesOf('J3').length === 0, q3 && { t: q3.title, em3 });
ok('A7 ⛔ do not use, not approved and papers missing are never on it', !em3.some(e => /v_dry4|v_dry5|v_dry3/.test(e)));
ok('A8 the item never goes by itself (the 24 h auto-approve skips it: needs a person)', require(LIB + 'autoappr.js').excluded(Object.assign({}, q3, { status: 'waiting' }), {}) === 'choice');
/* already invited → skipped */
putRow('invites', 'i_j4', { id: 'i_j4', jobId: 'J4', email: 'v_dry1@sub.test', token: 'tj4', createdAt: now }, { job_id: 'J4', email: 'v_dry1@sub.test' });
job('J4', { title: 'Demo Lab Drywall', address: '4 Demo Way, Memphis, TN 38103', draft: true, status: 'draft' });
const p4 = await SG.plan(Object.assign({}, rowData('jobs/J4'), { draft: false, status: 'open' }));
ok('A9 already invited to the job → skipped', p4.p.on && !p4.p.members.some(x => x.email === 'v_dry1@sub.test') && p4.p.skipped.invited === 1, p4.p.skipped);
/* private job → only the preferred group */
job('J5', { title: 'Demo Bank Private Drywall', address: '5 Demo Way, Memphis, TN 38103', visibility: 'private' });
const p5 = await SG.plan(rowData('jobs/J5'));
ok('A10 a private job → only the ⭐ Commercial preferred subs of those groups', p5.p.on && p5.p.private && p5.p.members.map(x => x.email).join() === 'v_dry1@sub.test' && p5.p.skipped.notPreferred >= 1, p5.p);
/* residential / insurance job → 🏠 group only */
await call('tk-own', { action: 'sub-groups', op: 'groupauto', id: 'auto-shingle-res-tn', on: true });
job('J6', { title: 'Demo Storm Claim Roof', address: '6 Demo Way, Memphis, TN 38117', projectType: 'insurance', tradesSought: 'Shingle roofing' });
const p6 = await SG.plan(rowData('jobs/J6'));
ok('A11 an insurance job is residential: the 🏠 Residential preferred roofer only (the other roofer left out)', p6.p.on && p6.p.members.map(x => x.email).join() === 'v_roof1@sub.test' && p6.p.preferredGroup === 'residential', p6.p);
/* job override */
await call('tk-est', { action: 'sub-groups', op: 'jobauto', jobId: 'J5', value: 'off' });
const p5b = await SG.plan(rowData('jobs/J5'));
ok('A12 "Auto-invite on this job: Off" → nothing for that job', !p5b.p.on && rowData('jobs/J5').autoInvite === 'off', p5b.p);
await call('tk-own', { action: 'sub-groups', op: 'groupauto', id: 'auto-drywall-com-tn', on: false });
const p1off = await SG.plan(rowData('jobs/J1'));
await call('tk-est', { action: 'sub-groups', op: 'jobauto', jobId: 'J1', value: 'on' });
const p1on = await SG.plan(rowData('jobs/J1'));
ok('A13 group switch OFF → nothing; "Auto-invite on this job: On" uses the groups that fit even with their switch off', !p1off.p.on && p1on.p.on && p1on.p.members.length > 0, [p1off.p.why, p1on.p.on]);
await call('tk-own', { action: 'sub-groups', op: 'groupauto', id: 'auto-drywall-com-tn', on: true });
/* approve → the existing invite path */
const ap = require(path.join(BUILD, 'netlify/functions/portal.js'))._core;
const sent = await ap.aqSend(Object.assign({}, q3, { approvals: [{ by: OWN, name: 'Demo Owner', at: now }] }), now);
const i3 = invitesOf('J3').map(r => r.data.email).sort();
ok('A14 ✅ Approve → the existing invite path invites exactly those subs (one invite each, the same invite as a manual one)', sent && sent.ok && i3.join() === em3.join() && invitesOf('J3').every(r => r.data.via === 'crm'), { sent, i3 });
ok('A15 every auto-invite step is logged (no e-mails or phones in the log)', (H.cloud.get(SG.LOG_KEY).value.log || []).some(l => l.what === 'queued' && l.jobId === 'J3') && (H.cloud.get(SG.LOG_KEY).value.log || []).some(l => l.what === 'invited' && l.jobId === 'J3')
  && !/@sub\.test|555/.test(JSON.stringify(H.cloud.get(SG.LOG_KEY).value.log.filter(l => l.what !== 'settings'))), H.cloud.get(SG.LOG_KEY).value.log.slice(-4));
/* switched off after it was queued → approving sends nothing */
r = await call('tk-own', { action: 'save', key: 'jobs', upsert: [{ id: 'J7', title: 'Demo Gym Drywall', address: '7 Demo Way, Memphis, TN 38103', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(20), tradesSought: 'Drywall', grayCoRole: 'gc', createdAt: now }] });
const q7 = await until(async () => queue().find(x => x.meta && x.meta.jobId === 'J7'), 8000);
await call('tk-own', { action: 'sub-groups', op: 'settings', autoInvite: false });
const s7 = await ap.aqSend(Object.assign({}, q7 || {}, { approvals: [{ by: OWN }] }), now);
ok('A16 master switched OFF before approval → approving sends nothing ("Auto-invite was switched off")', !!q7 && s7 && !s7.ok && /switched off/.test(s7.error) && invitesOf('J7').length === 0, s7);
/* approval switched off → straight through the invite path */
await call('tk-own', { action: 'sub-groups', op: 'settings', autoInvite: true, approval: false });
const n0 = queue().length;
r = await call('tk-own', { action: 'save', key: 'jobs', upsert: [{ id: 'J8', title: 'Demo Store Drywall', address: '8 Demo Way, Memphis, TN 38103', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(20), tradesSought: 'Drywall', grayCoRole: 'gc', createdAt: now }] });
await until(async () => invitesOf('J8').length > 0, 8000);
ok('A17 approval OFF (the owner\'s later choice) → invited at once through the same path, no ✅ item', queue().length === n0 && invitesOf('J8').length === 3, { q: queue().length, n0, i: invitesOf('J8').map(r => r.data.email) });
PAUSED = true; await call('tk-own', { action: 'sub-groups', op: 'settings', approval: true });
const h9 = await SG.onPosted({ id: 'J9', title: 'Demo Held', address: '9 Demo Way, Memphis, TN 38103', tradesSought: 'Drywall', status: 'open' }, { email: OWN });
ok('A18 ⏸ data-entry mode → held (logged), nothing queued or sent', h9.held === true && !queue().some(x => x.meta.jobId === 'J9'));
PAUSED = false;
await call('tk-own', { action: 'sub-groups', op: 'settings', autoInvite: false });
ok('S17 after all of it the CRM\'s own named group is untouched', doc().groups.g_crm && doc().groups.g_crm.name === 'Tupelo area' && doc().groups.g_crm.subs.join() === 'v_dry2');

/* ═══ 8. the bid site (built subportal/) ═══ */
const OUT = path.join(BUILD, 'subportal/index.html');
if (!fs.existsSync(OUT)) ok('U0 the built bid site exists', false);
else {
  const { chromium } = require(path.join('/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/node_modules', 'playwright'));
  const browser = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
  const errs = [], dialogs = [];
  const shot = async (p, n, sel) => { if (!SHOTS) return; if (sel) { const el = await p.$(sel); if (el) { await el.screenshot({ path: path.join(SHOTS, n + '.png') }).catch(() => {}); return; } } await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: false }).catch(() => {}); };
  try {
    const ctx = await W.bidsCtx(browser, BUILD, F, 'desktop', { deviceScaleFactor: 2 }); const A = await ctx.newPage();
    A.on('pageerror', e => errs.push(String(e.message).slice(0, 200))); A.on('dialog', d => { dialogs.push(d.message()); d.dismiss().catch(() => {}); });
    await A.goto('https://bids.test/?view=subgroups');
    await W.bidsLogin(A, OWN, 'Admin-Pass-1');
    await A.waitForSelector('[data-sg-panel], [data-nav="jobs"]', { timeout: 30000 }); await sleep(1500);
    const viaLink = !!(await A.$('[data-sg-panel]'));
    if (!viaLink) { await A.screenshot({ path: path.join(BUILD, '..', 'sg_dbg.png') }).catch(() => {}); await A.click('[data-nav="subgroups"]').catch(() => {}); }
    await A.waitForSelector('[data-sg-panel]', { timeout: 30000 });
    await A.waitForSelector('[data-sg-group]', { timeout: 20000 });
    const nav = await A.$('[data-nav="subgroups"]');
    ok('U1 staff: 👥 Sub groups opens from the CRM link (?view=subgroups) and is in the staff menu', viaLink && !!nav && (await A.$$('[data-sg-group]')).length >= 4);
    await shot(A, 'sg_groups_list');
    await A.click('[data-sg-open="auto-drywall-com-tn"]');
    await A.waitForSelector('[data-sg-preview] b', { timeout: 15000 });
    await until(async () => /would be invited/.test(await A.textContent('[data-sg-preview]')), 15000);
    const pvt = await A.textContent('[data-sg-preview]');
    ok('U2 a group: its members and "who would be invited" on a sample job (a preview — nothing sent)', /would be invited/.test(pvt) && /nothing is sent/.test(pvt) && /Alpha Drywall/.test(await A.textContent('[data-sg-group="auto-drywall-com-tn"]')), pvt.slice(0, 300));
    await shot(A, 'sg_group_members_preview', '[data-sg-group="auto-drywall-com-tn"]');
    await A.click('[data-sg-tab="cleanup"]'); await A.waitForSelector('[data-sg-cleanup]', { timeout: 10000 });
    await A.click('[data-sg-sec="messyTrade"]'); await sleep(300);
    const sugBefore = H.cget('vendors').find(x => x.id === 'v_dry2').trade;
    ok('U3 clean-up: messy trade text with suggestions shown (dashed) — not applied until a person taps ✓', /Beta Walls/.test(await A.textContent('[data-sg-cleanup]')) && !!(await A.$('[data-sg-sug]')) && !doc().fixes['c:v_dry2'] && sugBefore === 'Sheetrock, Paint');
    await A.click('[data-sg-sec="noTrade"]'); await sleep(300);
    await shot(A, 'sg_cleanup_list');
    await A.click('[data-sg-tab="auto"]'); await A.waitForSelector('[data-sg-auto]', { timeout: 10000 });
    const sw = await A.evaluate(() => [...document.querySelectorAll('[data-sg-switch] [role=switch]')].map(b => b.getAttribute('aria-checked')));
    ok('U4 ⚙️ Auto-invite: the company switch shows OFF, "Ask on ✅ Approvals first" ON', sw[0] === 'false' && sw[1] === 'true', sw);
    await shot(A, 'sg_autoinvite_switches', '[data-sg-auto]');
    /* 👥 Invite a group on a job page */
    await A.click('[data-nav="jobs"]').catch(() => {});
    await A.click('h3:has-text("Demo Office Drywall")'); await A.waitForSelector('[data-sg-invite-open]', { timeout: 20000 });
    const calls0 = W.CALLS.filter(c => /invite-send/.test(c)).length, inv1 = W.rowsOf('invites').length;
    await A.click('[data-sg-invite-open]'); await A.waitForSelector('[data-sg-pick]', { timeout: 15000 });
    await A.click('[data-sg-pick="Drywall — Commercial — TN"]');
    const ticked = await until(async () => { const n = await A.evaluate(() => { const b = document.querySelector('[data-ig="1"]'); return b ? b.querySelectorAll('input[type=checkbox]:checked').length : 0; }); return n || null; }, 8000);
    ok('U5 👥 Invite a group ticks the group\'s members in the existing picker — nothing sent until the person taps Invite', ticked >= 2 && W.CALLS.filter(c => /invite-send/.test(c)).length === calls0 && W.rowsOf('invites').length === inv1, { ticked, calls: W.CALLS.slice(-5) });
    await shot(A, 'sg_invite_a_group', '[data-sg-invite]');
    /* a sub: no menu item, no panel */
    const ctx2 = await W.bidsCtx(browser, BUILD, F, 'desktop'); const B = await ctx2.newPage(); B.on('dialog', d => { dialogs.push(d.message()); d.dismiss().catch(() => {}); });
    await B.goto('https://bids.test/?view=subgroups'); await W.bidsLogin(B, 'fox@sub.test', 'Sub-Pass-1'); await sleep(3000);
    ok('U6 a sub: no 👥 Sub groups in the menu and no panel, even with the link', !(await B.$('[data-nav="subgroups"]')) && !(await B.$('[data-sg-panel]')));
    ok('U7 no popups (alert / confirm / prompt) and no page errors', !dialogs.length && !errs.filter(e => /sg|SubGroups|group/i.test(e)).length, { dialogs, errs });
  } finally { await browser.close().catch(() => {}); }
}
const n = R.filter(Boolean).length; console.log('SUBGROUPS2 ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
