// test_SUBTRADES_fn.mjs <build-dir> — patch SUBTRADES (owner 12/9: the trade buttons had become every word a sub ever typed; "required
// means required"; the office approves new typed trades; "Banner is fine" for subs already approved). Offline: the REAL subportal.js,
// sub-accounts.js, portal-access.js and /trades-core.js on qaa_world's in-memory Supabase. Made-up companies and people only; nothing
// leaves this computer, nobody is contacted.
//   A. the alias data: every old typed value → its master trade (Painting → Paint, Cmu → Masonry, "GAF and OC Roofing" → Shingle roofing …);
//      non-trades go to the right field (Insurance → services tag; "Maintenance Nashville" → General labor + Nashville); unclear → review
//   B. trade-list: ONE grouped master list (English + Spanish names); a typed trade is NOT a button; supplier section
//   C. existing subs still match jobs in their trades (old typed words, the job list, invites)
//   D. sign-up: description AND service area required on every path (old page without the form flag too) — a clear message, nothing made
//   E. new typed values → ONE review item per value with a count; office approves (map / add / ignore); Owners / executives may; a PM may
//      not; no active office (time off / none) → the Owners' list; every decision logged; Ignore keeps the text on the sub
//   F. "Finish your profile": only subs approved from this release on (mustFinish); the job list / bids refuse with code finish_profile
//      (the API cannot skip it); gone once completed; an already-approved sub only gets the banner (no refusal)
//   G. service area: job matching flags / ranks by area, never drops anyone; Spanish
import path from 'path'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, TOK, ACC, putRow, rowsOf, rowData } = W;
const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
W.install();
const F = W.fns(BUILD);
const SA = require(path.join(BUILD, 'netlify/functions/sub-accounts.js'));
const T = require(path.join(BUILD, 'trades-core.js'));
const TRV = require(path.join(BUILD, 'netlify/functions/_lib/tradereview.js'));
const ES = require(path.join(BUILD, 'bid-es.js'));
const IVF = require(path.join(BUILD, 'invite-fit.js'));
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };
let ipN = 0;
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: Object.assign({ origin: 'https://bids.test', 'x-nf-client-connection-ip': '10.8.' + (++ipN % 200) + '.' + (ipN % 250) }, tok ? { authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };
const crm = async (tok, body) => { const r = await SA.handler({ httpMethod: 'POST', headers: { origin: 'https://app.local', authorization: 'Bearer ' + tok }, body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };
const DESC = 'We hang and finish drywall on commercial and multifamily jobs around Memphis. Crew of 8 with our own lifts.';
const ids = v => T.canonOne(v).ids.join('+');

/* ── A. the alias data ── */
const MAP = [['Painting', 'paint'], ['Cmu', 'masonry'], ['Shingle roof', 'shingle'], ['Shingles', 'shingle'], ['GAF and OC Roofing', 'shingle'], ['Cementious wa', 'cementitious'],
  ['ALL Waterproofing (below grade', 'below-grade'], ['Site seleants', 'sealants'], ['WOOD', 'framing'], ['Atlas', 'shingle'], ['Concrete and masonry', 'concrete+masonry'], ['Windows', 'windows-doors'],
  ['Cocnrete and masonry', 'concrete+masonry'], ['Erosion Control', 'erosion'], ['Storm Drain', 'civil'], ['TPO Roofing', 'tpo'], ['Sheetrock', 'drywall'], ['Heating & Air', 'hvac']];
const bad = MAP.filter(m => ids(m[0]) !== m[1]).map(m => m[0] + '→' + ids(m[0]));
ok('A1 every old typed value maps to its master trade (Painting → Paint, Cmu → Masonry, GAF and OC Roofing → Shingle roofing, …)', !bad.length, bad);
ok('A2 unsure ones are flagged for the owner (Atlas, plain "Roofing"); "5 tool" is unclear → review, no trade', T.canonOne('Atlas').review && T.canonOne('Roofing').review && T.canonOne('5 tool').review && !T.canonOne('5 tool').ids.length);
const ins = T.canonOne('Insurance claims'), mn = T.canonOne('Maintenance Nashville');
ok('A3 not trades: "Insurance claims" → the services tag; "Maintenance Nashville" → General labor & maintenance + service area Nashville; "Building owner" → review',
  !ins.ids.length && ins.services[0] === 'Insurance claims' && mn.ids[0] === 'general-labor' && mn.areas[0] === 'Nashville' && T.canonOne('Building owner').review && !T.canonOne('Building owner').ids.length);
ok('A4 the aliases are DATA (one table), every target is a real master trade', Object.keys(T.ALIASES).length > 100 && T.reportRows().every(r => r.to.every(Boolean)));
ok('A5 Spanish: every master trade and group has a Spanish name; bid-es reads the master list ("Cmu" → Albañilería …)', T.TRADES.every(t => t.es && t.es.length > 2) && T.GROUPS.every(g => g.es)
  && /Albañilería/.test(ES.trade('Cmu')) && ES.trade('Shingle roofing') === 'Techos de teja asfáltica' && ES.trade('Paint') === 'Pintura');

/* ── the world (made up) ── */
const OWN = 'owner@grayco-cs.com', OFF = 'office@grayco-cs.com', EXE = 'exec@grayco-cs.com', PM = 'pm@grayco-cs.com';
W.H.resetCloud(); ['schedule', 'subs', 'vendors', 'leads', 'projects'].forEach(k => W.H.cset(k, []));
W.H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo Office', email: OFF, role: 'Office Manager', active: true },
  { id: 'u3', name: 'Demo Exec', email: EXE, role: 'Executive', title: 'Vice President', active: true }, { id: 'u4', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: OFF, name: 'Demo Office', role: 'office', active: true }, { email: EXE, name: 'Demo Exec', role: 'staff', active: true }, { email: PM, name: 'Demo PM', role: 'staff', profile: 'pm', active: true });
const TOWN = tokOf(OWN), TOFF = tokOf(OFF), TEXE = tokOf(EXE), TPM = tokOf(PM);
const sub = (id, email, extra) => putRow('users', id, Object.assign({ id, role: 'sub', approved: true, email, name: 'Demo ' + id, company: 'Demo ' + id + ' LLC', emailVerifiedAt: ago(500), createdAt: ago(900) }, extra), { user_id: id, email });
sub('u_paint', 'paint@demo.test', { trades: ['Painting'], description: DESC, serviceArea: 'Shelby county' });
sub('u_cmu', 'cmu@demo.test', { trades: ['Cmu'], description: DESC, serviceArea: 'DeSoto' });
sub('u_gaf', 'gaf@demo.test', { trades: ['GAF and OC Roofing'], description: DESC, serviceArea: 'Mid-South' });
sub('u_old', 'old@demo.test', { trades: ['Drywall'] });   /* approved before this release: no description / area → banner only */
const TP = tokOf('paint@demo.test'), TC = tokOf('cmu@demo.test'), TG = tokOf('gaf@demo.test'), TO = tokOf('old@demo.test');
const job = (id, d) => putRow('jobs', id, Object.assign({ id, title: 'Demo job ' + id, status: 'open', visibility: 'public', dueDate: new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10) }, d), { job_id: id });
job('J_PAINT', { tradesSought: 'Paint', address: '100 Demo St, Germantown, TN 38138' });
job('J_MAS', { tradesSought: 'Masonry (CMU / brick)', address: '5 Demo Rd, Southaven, MS 38671' });
job('J_SHN', { tradesSought: 'Shingle roofing', address: '9 Demo Ln, Nashville, TN 37201' });
job('J_HVAC', { tradesSought: 'HVAC', address: '1 Demo Ave, Memphis, TN' });
job('J_PRIV', { tradesSought: 'Paint', visibility: 'private', address: '2 Demo Ave, Memphis, TN' });

/* ── B. trade-list ── */
const tl = await call(null, { action: 'trade-list' });
const L = tl.j.trades || [];
ok('B1 trade-list: the grouped master list (Site & civil … Specialty & restoration + Suppliers), every group with English + Spanish', tl.code === 200 && tl.j.groups.length === 7 && tl.j.groups[0].id === 'site'   /* patch SITETRADES: six groups + Suppliers */ && tl.j.groups.every(g => g.en && g.es && g.trades.every(t => t.en && t.es)) && tl.j.groups.some(g => g.supply), tl.j.groups && tl.j.groups.map(g => g.id));
ok('B2 typed trades are NOT buttons ("Painting", "Cmu", "GAF and OC Roofing" are not on the list; Paint / Masonry / Shingle roofing are)', !L.includes('Painting') && !L.includes('Cmu') && !L.some(x => /gaf/i.test(x)) && L.includes('Paint') && L.includes('Masonry (CMU / brick)') && L.includes('Shingle roofing'), L);
const tls = await call(null, { action: 'trade-list', kind: 'supplier' });
const tlb = await call(null, { action: 'trade-list', kind: 'sub' });
ok('B3a a subcontractor\'s sign-up: the trades only (no supplier section); staff (no kind) get everything', !tlb.j.groups.some(g => g.supply) && tl.j.groups.some(g => g.supply));
ok('B3 a supplier gets the supplier section first; the service areas come with it (grouped by state)', tls.j.groups[0].supply === true && tls.j.areas.map(a => a.id).join() === 'tn,ms,ar' && tls.j.areas[0].areas.some(a => a.id === 'statewide-tn'));

/* ── C. existing subs still match ── */
const jobsOf = async tok => ((await call(tok, { action: 'load', keys: ['jobs'] })).j.data || {}).jobs || [];
const jp = (await jobsOf(TP)).map(j => j.id), jc = (await jobsOf(TC)).map(j => j.id), jg = (await jobsOf(TG)).map(j => j.id);
ok('C1 every sub sees every PUBLIC job, their trade or not (patch ALLPUBLIC, owner 12/22)', [jp, jc, jg].every(l => ['J_PAINT', 'J_MAS', 'J_SHN', 'J_HVAC'].every(x => l.includes(x))), { jp, jc, jg });
ok('C1b …but never a private job they were not invited to, even in their own trade', ![jp, jc, jg].some(l => l.includes('J_PRIV')), { jp, jc, jg });
ok('C2 invite matching on the master trade too (invite-fit): Atlas ↔ Shingle roofing, Painting ↔ Paint; Drywall ↮ HVAC', IVF.tradeHit(['Atlas'], ['Shingle roofing']) && IVF.tradeHit(['Painting'], ['Paint']) && !IVF.tradeHit(['Drywall'], ['HVAC']));
ok('C3 the old word rules still apply on top (nobody loses a job): "Roofing" still matches "TPO roofing" jobs', F.sp._hub.tradeFit({ tradesSought: 'TPO roofing' }, { trades: ['Roofing'] }));

/* ── D. sign-up: required on every path ── */
let phN = 100; const reg = (email, p, extra) => call(null, Object.assign({ action: 'register', email, password: 'Demo-Pass-123', profile: Object.assign({ name: 'Sam Demo', company: 'Demo ' + email.split('@')[0] + ' LLC', phone: '90155' + (++phN) + '00', businessCity: 'Memphis', businessState: 'TN', trades: ['Drywall'] }, p) }, extra || {}));
const n0 = rowsOf('users').length;
const d1 = await reg('old1@demo.test', {});   /* an old page: no description, no area, no form flag */
const d2 = await reg('old2@demo.test', { description: DESC });
const d3 = await reg('old3@demo.test', { serviceArea: 'Shelby' });
const d4 = await reg('old4@demo.test', { lang: 'es' });
ok('D1 an old page (no boxes): 400 with a clear message naming both fields, code profile_required; nothing made', d1.code === 400 && /What your company does/.test(d1.j.error) && /service area/.test(d1.j.error) && d1.j.code === 'profile_required' && d1.j.missing.join() === 'description,serviceArea' && rowsOf('users').length === n0 && !ACC['old1@demo.test'], d1);
ok('D2 the description alone is not enough (service area missing) and the area alone is not enough', d2.code === 400 && d2.j.missing.join() === 'serviceArea' && d3.code === 400 && d3.j.missing.join() === 'description', [d2.j, d3.j]);
ok('D3 the message is Spanish for a Spanish sign-up', d4.code === 400 && /Qué hace su compañía/.test(d4.j.error) && /área de servicio/.test(d4.j.error), d4.j);
const d5 = await reg('new1@demo.test', { description: DESC, serviceAreas: ['shelby', 'desoto', 'bogus'], travelMiles: 60, trades: ['Drywall', 'Murals', 'Insurance claims'] });
const p5 = rowData('users/' + (rowsOf('users').find(r => r.email === 'new1@demo.test') || {}).id);
ok('D4 with both: signed up (ok); the picker\'s areas kept (unknown ids dropped), travel miles, the area text written; Insurance → services tag; typed "Murals" kept on the sub',
  d5.code === 200 && d5.j.ok && !!p5 && p5.serviceAreas.join() === 'shelby,desoto' && p5.travelMiles === 60 && /Shelby County/.test(p5.serviceArea) && p5.services.includes('Insurance claims') && p5.trades.includes('Murals'), p5);
const d6 = await reg('new2@demo.test', { description: DESC, serviceArea: 'within 50 miles of Memphis', trades: ['murals'] });
const d7 = await reg('sup1@demo.test', { acctType: 'supplier', description: 'We sell drywall, metal studs and ceiling grid with jobsite delivery in Memphis.', serviceArea: 'Timbuktu county', trades: ['Lumber'] });
ok('D5 "Will travel" text counts as a service area; a supplier needs both too (and signs up with them)', d6.code === 200 && d6.j.ok && d7.code === 200 && d7.j.ok, [d6.j, d7.j]);

/* ── E. review: one item per typed value, the office decides ── */
const items = () => rowsOf('trade-review').map(r => r.data);
const st = items().find(x => x.kind === 'trade' && x.norm === 'murals');
ok('E1 "Murals" / "murals" typed by two subs → ONE review item with count 2 (not a button)', !!st && st.count === 2 && st.status === 'open' && !((await call(null, { action: 'trade-list' })).j.trades || []).includes('Murals'), items());
ok('E2 an unknown service area ("Timbuktu county") → its own review item (kind area)', items().some(x => x.kind === 'area' && /timbuktu/.test(x.norm)), items().map(x => x.kind + ':' + x.norm));
const lo = await crm(TOFF, { action: 'trades-review' });
ok('E3 the office lists them in its Approvals (mine, route office)', lo.code === 200 && lo.j.as === 'office' && lo.j.mine === true && lo.j.route === 'office' && lo.j.items.some(x => x.id === st.id), lo.j);
const lw = await crm(TOWN, { action: 'trades-review' }), le = await crm(TEXE, { action: 'trades-review' }), lp = await crm(TPM, { action: 'trades-review' });
ok('E4 Owners and executives may see / decide (not their list while the office is in); a PM may not (403)', lw.code === 200 && lw.j.as === 'owner' && lw.j.mine === false && le.code === 200 && le.j.as === 'exec' && lp.code === 403, [lw.code, lw.j.as, le.code, le.j.as, lp.code]);
const dp = await crm(TPM, { action: 'trades-decide', id: st.id, op: 'ignore' });
ok('E5 a PM cannot decide either (403), nothing changed', dp.code === 403 && rowData('trade-review/' + st.id).status === 'open');
const dm = await crm(TOFF, { action: 'trades-decide', id: st.id, op: 'map', to: ['drywall'] });
const st2 = rowData('trade-review/' + st.id), V1 = rowData('trade-vocab/vocab');
ok('E6 office → Map to existing (Drywall): the alias is added, the item closed and logged with who', dm.code === 200 && st2.status === 'mapped' && st2.decided.by === OFF && st2.decided.as === 'office' && st2.log.length === 1 && V1.aliases.murals.ids[0] === 'drywall' && V1.log.some(l => l.by === OFF && l.op === 'map'), [dm.j, st2]);
ok('E7 after Map the subs who typed it match that trade (Murals sub ↔ Drywall jobs); the text stays on the sub', T.same(['Murals'], ['Drywall'], V1) && p5.trades.includes('Murals'));
await reg('new3@demo.test', { description: DESC, serviceArea: 'Shelby', trades: ['Pressure grouting'] });
await reg('new4@demo.test', { description: DESC, serviceArea: 'Shelby', trades: ['Glass blocks art'] });
const ia = items().find(x => x.norm === 'pressure grouting'), ig = items().find(x => x.norm === 'glass blocks art');
const da = await crm(TEXE, { action: 'trades-decide', id: ia.id, op: 'add', label: 'Pressure grouting', labelEs: 'Inyección de lechada', group: 'concrete' });
const tl2 = await call(null, { action: 'trade-list' });
ok('E8 an executive → Add as new trade: it joins the master list (its group, English + Spanish) for everyone; logged as exec', da.code === 200 && tl2.j.trades.includes('Pressure grouting') && tl2.j.groups.find(g => g.id === 'structure').trades.some(t => t.en === 'Pressure grouting' && t.es === 'Inyección de lechada') && rowData('trade-review/' + ia.id).decided.as === 'exec', [da.j, tl2.j.groups && tl2.j.groups.find(g => g.id === 'concrete')]);
const di = await crm(TOWN, { action: 'trades-decide', id: ig.id, op: 'ignore' });
const u4 = rowsOf('users').find(r => r.email === 'new4@demo.test').data;
ok('E9 an Owner → Ignore: never a button, the text stays on the sub, never purged (the item kept, status ignored)', di.code === 200 && !(await call(null, { action: 'trade-list' })).j.trades.some(x => /glass blocks/i.test(x)) && u4.trades.includes('Glass blocks art') && rowData('trade-review/' + ig.id).status === 'ignored' && T.canonOne('Glass blocks art', rowData('trade-vocab/vocab')).status === 'ignored');
await reg('new5@demo.test', { description: DESC, serviceArea: 'Shelby', trades: ['Glass blocks art'] });
ok('E10 typed again after Ignore: no new item (one item per value, decided once)', items().filter(x => x.norm === 'glass blocks art').length === 1 && rowData('trade-review/' + ig.id).count === 1);
const ar = items().find(x => x.kind === 'area' && /timbuktu/.test(x.norm));
const dar = await crm(TOFF, { action: 'trades-decide', id: ar.id, op: 'map', to: 'east-ar' });
ok('E11 a service area: office → Map (to East Arkansas); the area text now counts as that area', dar.code === 200 && T.areaCanon('Timbuktu county', rowData('trade-vocab/vocab')).ids[0] === 'east-ar', dar.j);
/* fallback: the office person is off today → the Owners' list */
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
await reg('new6@demo.test', { description: DESC, serviceArea: 'Shelby', trades: ['Chimney sweeping'] });
W.H.cset('gc_timeoff', { v: 1, list: [{ id: 'TO1', kind: 'off', status: 'approved', email: OFF, from: today, to: today }] });
const fo = await crm(TOWN, { action: 'trades-review' }), fx = await crm(TOFF, { action: 'trades-review' });
ok('E12 the office is off today → route owners: the Owners see the items in their own Approvals (mine); the office can still open them', fo.j.route === 'owners' && fo.j.mine === true && fo.j.officeActive === 0 && fx.code === 200, [fo.j.route, fo.j.mine, fo.j.officeActive]);
W.H.cset('gc_timeoff', { v: 1, list: [] });
const offRow = DB.gc_staff.find(r => r.email === OFF); offRow.active = false;
const fo2 = await crm(TOWN, { action: 'trades-review' });
ok('E13 no active office seat at all → the Owners (the normal Approvals way)', fo2.j.route === 'owners' && fo2.j.mine === true);
offRow.active = true;
const ic = items().find(x => x.norm === 'chimney sweeping');
const dco = await crm(TOWN, { action: 'trades-decide', id: ic.id, op: 'map', to: ['general-labor'] });
const dco2 = await crm(TOFF, { action: 'trades-decide', id: ic.id, op: 'ignore' });
ok('E14 an Owner decides in the fallback; a second decision on the same item changes nothing (already)', dco.code === 200 && dco2.j.already === true && rowData('trade-review/' + ic.id).status === 'mapped' && rowData('trade-review/' + ic.id).decided.by === OWN);
ok('E15 nothing is deleted: every review item is still there (open / mapped / added / ignored)', items().length >= 5 && ['mapped', 'added', 'ignored'].every(s => items().some(x => x.status === s)), items().map(x => x.norm + ':' + x.status));

/* ── F. "Finish your profile" ── */
const TADM = TOWN;
sub('u_new', 'newsub@demo.test', { approved: false, trades: ['Drywall'] });
const TN = tokOf('newsub@demo.test');
const lu = await call(TADM, { action: 'load', keys: ['users'] }); if (!lu.j.data) console.log('load users', lu); const allUsers = lu.j.data.users;
const nu = allUsers.find(u => u.id === 'u_new');
const ap = await call(TADM, { action: 'save', key: 'users', upsert: [Object.assign({}, nu, { approved: true })] });
ok('F1 staff approve a sub (bid site) → marked mustFinish (approved from this release on); the CRM approval (portal-access s-bids-approve) sets it too', ap.code === 200 && rowData('users/u_new').mustFinish === true
  && /mustFinish: \(r\.data \|\| \{\}\)\.mustFinish === true \|\| !already/.test(require('fs').readFileSync(path.join(BUILD, 'netlify/functions/portal-access.js'), 'utf8')), [ap, rowData('users/u_new')]);
const me1 = await call(TN, { action: 'me' });
const lj = await call(TN, { action: 'load', keys: ['jobs'] }), lm = await call(TN, { action: 'load', keys: ['users', 'jobs', 'bids'] });
const sb = await call(TN, { action: 'save', key: 'bids', upsert: [{ id: 'b_x', jobId: 'J_PAINT', amount: 1000 }] });
ok('F2 their next sign-in: "me" says finish (description, service area)', me1.j.finish && me1.j.finish.missing.join() === 'description,serviceArea', me1.j);
ok('F3 (patch PLANDLHOT, owner 12/14 "Let everyone download the plans … they can still bid"): an unfinished profile never holds anything back — the job list loads (200), a mixed load has the jobs, a bid is not refused 428', lj.code === 200 && Array.isArray(lj.j.data.jobs) && !lj.j.code && lm.code === 200 && !lm.j.code && lm.j.data.users.some(u => u.id === 'u_new') && sb.code !== 428, [lj, lm.j.code, sb]);
const rp = await call(TN, { action: 'request-plans', jobId: 'J_PAINT', needs: ['plans'] });
ok('F4 a plan request is not refused for an unfinished profile (no 428)', rp.code !== 428 && rp.j.code !== 'finish_profile', rp);
const meU = (await call(TN, { action: 'load', keys: ['users'] })).j.data.users.find(u => u.id === 'u_new');
const fin = await call(TN, { action: 'save', key: 'users', upsert: [Object.assign({}, meU, { description: DESC, serviceAreas: ['shelby'], serviceArea: 'Shelby County', trades: ['Drywall'] })] });
const lj2 = await call(TN, { action: 'load', keys: ['jobs'] }), me2 = await call(TN, { action: 'me' });
ok('F5 once finished: saved, the jobs load (200), "me" has no finish step any more', fin.code === 200 && lj2.code === 200 && Array.isArray(lj2.j.data.jobs) && !me2.j.finish && !!rowData('users/u_new').finishedAt, [fin, lj2.code, me2.j.finish]);
const lo2 = await call(TO, { action: 'load', keys: ['jobs'] }), meo = await call(TO, { action: 'me' });
ok('F6 a sub approved BEFORE this release with no description / area: no refusal, no step (the banner asks instead)', lo2.code === 200 && !meo.j.finish && !lo2.j.code && require(path.join(BUILD, 'subprice-core.js')).needsNudge(rowData('users/u_old')));
const fed = require(path.join(BUILD, 'netlify/functions/_lib/portalsubs.js')).feedOf({ profiles: [rowData('users/u_old'), Object.assign({}, rowData('users/u_new'), { approved: false, description: '' })], auths: [], docs: {}, team: [], off: {}, staff: [] });
ok('F7 the approval card knows what will be asked ("Will be asked to finish": description) — a pending sign-up; not for an already-approved one', (fed.find(x => x.portalUserId === 'u_new').finishMissing || []).join() === 'description' && !fed.find(x => x.portalUserId === 'u_old').finishMissing, fed.map(x => x.finishMissing));

/* ── G. service area: rank / flag, never drop ── */
const jpa = await call(TP, { action: 'load', keys: ['jobs'] });
const pj = (jpa.j.data.jobs || []).find(j => j.id === 'J_PAINT');
ok('G1 the job list flags the area: Germantown job for a Shelby-county painter → in', pj && pj.areaFit === 'in', pj && pj.areaFit);
ok('G2 areaFit: DeSoto sub ↔ Southaven job in; Shelby sub ↔ Nashville job out; a job with no address → unknown; statewide TN ↔ any TN job; "within 200 miles" + same state → in',
  T.areaFit({ address: '5 Demo Rd, Southaven, MS 38671' }, { serviceArea: 'DeSoto' }) === 'in' && T.areaFit({ address: '9 Demo Ln, Nashville, TN 37201' }, { serviceArea: 'Shelby county' }) === 'out'
  && T.areaFit({}, { serviceArea: 'Shelby' }) === 'unknown' && T.areaFit({ address: '1 Main St, Knoxville, TN' }, { serviceAreas: ['statewide-tn'] }) === 'in'
  && T.areaFit({ address: '1 Main St, Knoxville, TN' }, { travelMiles: 200, businessState: 'TN' }) === 'in');
/* the invite picker (CRM subs) ranks by area — nobody dropped */
W.H.cset('subs', [{ id: 's1', name: 'Demo Far Paint', company: 'Demo Far Paint', email: 'far@demo.test', trade: 'Paint', serviceArea: 'Nashville' }, { id: 's2', name: 'Demo Near Paint', company: 'Demo Near Paint', email: 'near@demo.test', trade: 'Paint', serviceArea: 'Shelby' }, { id: 's3', name: 'Demo Any Paint', company: 'Demo Any Paint', email: 'any@demo.test', trade: 'Paint' }]);
W.H.cset('vendors', []);
try { F.sp._hub.poCacheClear(); } catch (e) {}
const pick = await call(TOWN, { action: 'crm-subs', contacts: true, jobId: 'J_PAINT' });
const order = (pick.j.subs || []).map(x => x.email + ':' + x.area);
ok('G3 invite list: in-area first, no area next, outside last — all three still offered', pick.code === 200 && order.length === 3 && /^near@/.test(order[0]) && /^far@.*:out$/.test(order[2]), [pick.code, order, pick.j.error]);
ok('G4 Spanish area names (picker)', T.areaGroups().every(g => g.es && g.areas.every(a => a.es)) && T.areaLabel('statewide-tn', 'es') === 'Todo Tennessee');

const fails = R.filter(x => !x).length;
console.log(fails ? 'FAILED ' + fails + ' of ' + R.length : 'ALL ' + R.length + ' PASS');
process.exit(fails ? 1 : 0);
