// test_SUBCO.mjs <build-dir> — patch SUBCO (Owner 12/9, the staff "pick subs to send a bid to" search showed two rows for one company:
// "This is the same company — 2 people but same company. Send to both. When I say the company, send to both; when I say a first name, send to that one.").
// Made-up companies / people / e-mails only; e-mail captured where it would reach Resend — nothing leaves the machine.
//   F (node: the shared /sub-match.js + the REAL bid-hub.js / subportal.js on qaa_world's in-memory Supabase)
//     F1 the picker rules: a company match → ONE company row ("— 2 people", all its e-mails) + each person under it; a first name ("jake")
//        → only that person; an e-mail prefix → that person
//     F2 "Same company?" suggestions: a shared company e-mail domain / phone / very similar name → suggested; two subs on gmail (free mail)
//        with nothing else in common → NOT suggested; "Not the same" → never again
//     F3 Combine keeps both people, every paper with its own legal entity (W-9 / COI fields + files), the archived copy, aliases; Undo /
//        Split puts both records back exactly
//     F4 bid-hub (the invite list): each person at a combined company is a row with the company id; a company pick invites both (one
//        e-mail each, to that person only); a person pick invites only that person
//     F5 the bid site: each person signs in with their own login and sees the company's bids (gc_kv gc_sub_cos), a coworker's bid
//        read-only (a save of it changes nothing); a sub of another company sees none of it
//   B (the CRM page, offline harness)
//     B1 Subs: "Looks like the same company — Combine / Not the same" for the Borealis pair (shared domain), none for the gmail pair; no popup
//     B2 🏢 Combine → one record: both people as contacts, each entity's papers, the other record archived (gc_kv gc_sub_merges), off the
//        list; gc_kv gc_sub_cos written for the bid site
//     B3 📢 Put on bid portal → ✉️ Invite subs: "bor" → one company row "— 2 people" + both people indented; the company row ticks both;
//        "jake" → only Jake; Jake's row ticks only Jake
//     B4 the sub's page: 👥 People (2), 🏢 Legal entities & their papers, "🏢 Combined with …" + ↩ Undo / Split
//     B5 ↩ Undo / Split → both records back as they were (papers too), never suggested again, gc_sub_cos without them
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, TOK, ACC, putRow, rowsOf } = W;
const BUILD = path.resolve(process.argv[2] || '.'), FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
W.install();
const MAIL = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.indexOf('api.resend.com') > -1) { MAIL.push(JSON.parse(init.body)); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id: 'm' + MAIL.length }), text: async () => '{}' }; }
  return f0(url, init);
};
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1' }); delete process.env.PORTAL_MAIL_OFF;
const F = W.fns(BUILD);
const SM = require(path.join(BUILD, 'sub-match.js'));
const now = new Date().toISOString(), old = new Date(Date.now() - 400 * 864e5).toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const H64 = c => c.repeat(64);
const clone = x => JSON.parse(JSON.stringify(x));
const strip = x => { const o = Object.assign({}, x); ['updatedAt', 'savedAt', 'subNotSame'].forEach(k => delete o[k]); return JSON.stringify(o); };

/* the made-up Subs list: Borealis = two legal entities of one company (shared company e-mail domain), a gmail pair that is NOT one company */
const BOREALIS_CS = { id: 'V_ACS', isSub: true, name: 'Borealis Construction Services', contact: 'Mary Major', email: 'mary@borealisdemo.test', phone: '901-555-0111', trade: 'General', updatedAt: old,
  w9: true, coi: true, insExp: DAY(200), files: [{ id: 'a1', kind: 'w9', label: 'W-9', name: 'borealis-cs-w9.pdf', ref: 'sb:crm-files/' + H64('a') + '.pdf', hash: H64('a'), size: 100 }] };
const BOREALIS_EL = { id: 'V_AEL', isSub: true, name: 'Borealis Electric LLC.', contact: 'Jake Jolt', email: 'jake@borealisdemo.test', phone: '901-555-0222', trade: 'Electrical, Plumbing, Commercial', updatedAt: old,
  w9: true, coi: true, insExp: DAY(90), license: 'TN-EL-1', files: [{ id: 'e1', kind: 'w9', label: 'W-9', name: 'borealis-el-w9.pdf', ref: 'sb:crm-files/' + H64('b') + '.pdf', hash: H64('b'), size: 200 },
    { id: 'e2', kind: 'coi', label: 'COI', name: 'borealis-el-coi.pdf', ref: 'sb:crm-files/' + H64('c') + '.pdf', hash: H64('c'), size: 300, exp: DAY(90) }] };
const GM1 = { id: 'V_GM1', isSub: true, name: 'Bluebird Painting', contact: 'Pat Paint', email: 'bluebird.paint@gmail.com', phone: '901-555-0333', trade: 'Painting', updatedAt: old };
const GM2 = { id: 'V_GM2', isSub: true, name: 'Rocktop Masonry', contact: 'Ron Rock', email: 'rocktop.mason@gmail.com', phone: '901-555-0444', trade: 'Masonry', updatedAt: old };
const OTH = { id: 'V_OTH', isSub: true, name: 'Kestrel Tile', contact: 'Kim Kestrel', email: 'kim@kestreltile.test', phone: '901-555-0555', trade: 'Tile', updatedAt: old };
const LIST0 = [BOREALIS_CS, BOREALIS_EL, GM1, GM2, OTH];

/* ═══ F1–F3: the rules ═══ */
{
  const m = SM.mergeSubs(clone(BOREALIS_CS), clone(BOREALIS_EL), { kind: 'company', at: now, by: 'owner@grayco-cs.com', why: 'Same company → Combine' });
  const items = SM.coItems([m.rec, GM1, OTH]);
  const alt = SM.coSearch(items, 'bor'), co = alt.find(r => r.kind === 'co'), under = alt.filter(r => r.kind === 'person' && r.under);
  ok('F1a "bor" → ONE company row "Borealis Construction Services — 2 people" whose pick = BOTH e-mails, and each person indented under it (a pick = that one)',
    alt.length === 3 && co && co.n === 2 && co.keys.slice().sort().join() === 'jake@borealisdemo.test,mary@borealisdemo.test' && under.length === 2 && under.map(r => r.key).sort().join() === 'jake@borealisdemo.test,mary@borealisdemo.test', alt.map(r => [r.kind, r.key || r.keys]));
  const jo = SM.coSearch(items, 'jake');
  ok('F1b "jake" (a first name) → only Jake (Borealis Electric\'s person), no company row', jo.length === 1 && jo[0].kind === 'person' && jo[0].key === 'jake@borealisdemo.test' && jo[0].company === 'Borealis Construction Services', jo);
  const em = SM.coSearch(items, 'mary@'), el = SM.coSearch(items, 'borealis electric');
  ok('F1c an e-mail prefix finds that person; the other legal name ("borealis electric") still finds the company (alias)', em.length === 1 && em[0].key === 'mary@borealisdemo.test' && el.some(r => r.kind === 'co' && r.n === 2), { em, el: el.map(r => r.kind) });

  const P = SM.coPlan(LIST0, {});
  ok('F2a "Same company?": Borealis Construction Services + Borealis Electric LLC. (same company e-mail domain, similar name) suggested — nothing merged by the rules on its own',
    P.length === 1 && P[0].key === 'V_ACS|V_AEL' && /same e-mail domain/.test(P[0].why) && SM.dupPlan(LIST0, {}).groups.length === 0, P.map(x => [x.key, x.why]));
  ok('F2b free mail is never a reason: two subs on gmail.com with nothing else in common → not suggested', !P.some(x => /V_GM/.test(x.key)) && SM.freeMail('x@gmail.com') && SM.freeMail('x@outlook.com') && SM.freeMail('x@icloud.com') && SM.freeMail('x@yahoo.com') && SM.freeMail('x@hotmail.com') && !SM.freeMail('x@borealisdemo.test'));
  ok('F2c "Not the same" → never suggested again', SM.coPlan(LIST0, { notSame: { 'V_ACS|V_AEL': 1 } }).length === 0);

  const r = m.rec, ent = (r.entities || [])[0] || {};
  ok('F3a Combine: ONE company, both people (Mary main, Jake a contact with his trades and his legal name), Jake\'s e-mail an alias e-mail; the other name an alias',
    r.contact === 'Mary Major' && (r.contacts || []).some(c => c.email === 'jake@borealisdemo.test' && c.name === 'Jake Jolt' && (c.trades || []).includes('Electrical') && c.entity === 'Borealis Electric LLC.')
    && (r.altEmails || []).includes('jake@borealisdemo.test') && (r.aliasNames || []).includes('Borealis Electric LLC.') && (r.portalAliases || []).includes('V_AEL'), r);
  ok('F3b papers never lost and never mixed: each legal entity keeps its own — Borealis Electric\'s W-9 / COI / license / COI expiry on its entity, its 2 files tagged with its name; Borealis CS\'s own expiry unchanged',
    ent.id === 'V_AEL' && ent.name === 'Borealis Electric LLC.' && ent.fields.w9 === true && ent.fields.coi === true && ent.fields.license === 'TN-EL-1' && ent.fields.insExp === DAY(90) && r.insExp === DAY(200) && !r.license
    && r.files.length === 3 && r.files.filter(f => f.entityId === 'V_AEL').length === 2 && r.files.find(f => f.id === 'a1' && !f.entityId), { ent, files: r.files });
  ok('F3c the other record is archived whole (its files, mergedInto, who) — never purged; the merge note says kind company', m.archived.archived === true && m.archived.mergedInto === 'V_ACS' && m.archived.files.length === 2 && m.entry.kind === 'company' && m.entry.by === 'owner@grayco-cs.com');
  const u = SM.undoMerge(m.rec, m.entry, m.archived, { at: now });
  ok('F3d ↩ Undo / Split: both records exactly as they were (papers, fields), never suggested again', strip(u.rec) === strip(BOREALIS_CS) && strip(u.dup) === strip(BOREALIS_EL) && SM.coPlan([u.rec, u.dup, GM1], {}).length === 0, { rec: u.rec, dup: u.dup });
  const stale = SM.resplit(m.rec, m.archived, m.entry), clean = SM.resplit(u.rec, m.archived, m.entry);
  ok('F3f an older copy (still combined) saved over the Split → resplit takes the other company\'s papers / people / note off again; nothing to do on a clean record',
    !!stale && !stale.subMerges && !stale.entities && stale.files.length === 1 && stale.trade === BOREALIS_CS.trade && !(stale.contacts || []).length && !JSON.stringify(stale).includes('jake@') && clean === null, { stale, clean });
  /* while combined, the bid-site sync tied Jake's sign-in to the company (portal alias, contact, extra e-mail): the Split sends those back with Jake */
  const linked = SM.portalApply([{ email: 'jake@borealisdemo.test', company: 'Borealis Electric LLC.', contact: 'Jake Jolt', phone: '901-555-0222', status: 'approved', portalUserId: 'u_jake' }], [m.rec], { at: now });
  const lr = linked.upd.V_ACS || m.rec, u2 = SM.undoMerge(lr, m.entry, m.archived, { at: now });
  ok('F3e ↩ Undo / Split after the bid-site sync linked Jake\'s sign-in to the company: his link / e-mail / phone / contact go back with him, Mary\'s record keeps hers',
    (lr.portalAliases || []).includes('SBPjakeborealisdemotest') && !(u2.rec.portalAliases || []).some(a => /jake|V_AEL/.test(a)) && !JSON.stringify(u2.rec).includes('jake@') && !JSON.stringify(u2.rec).includes('0222') && u2.rec.email === 'mary@borealisdemo.test' && u2.rec.phone === BOREALIS_CS.phone, { lr: lr.portalAliases, rec: u2.rec });
}

/* ═══ F4: bid-hub — the invite list and op invite ═══ */
W.H.resetCloud(); W.H.cset('leads', []); W.H.cset('schedule', []); W.H.cset('users', [{ id: 'c1', name: 'Demo Owner', email: 'owner@grayco-cs.com', role: 'Admin' }]);
const COMB = SM.mergeSubs(clone(BOREALIS_CS), clone(BOREALIS_EL), { kind: 'company', at: now, by: 'owner@grayco-cs.com' });
W.H.cset('vendors', [COMB.rec, GM1, GM2, OTH]); W.H.cset('subs', []);
DB.gc_staff.push({ email: 'owner@grayco-cs.com', name: 'Demo Owner', role: 'admin', active: true });
putRow('users', 'st_owner', { id: 'st_owner', email: 'owner@grayco-cs.com', name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: 'st_owner', email: 'owner@grayco-cs.com' });
TOK['tk-owner'] = 'owner@grayco-cs.com'; ACC['owner@grayco-cs.com'] = { pw: 'x', id: 'auth-owner' };
const acct = (id, email, company, name, trades) => { putRow('users', id, { id, role: 'sub', approved: true, email, name, company, trades, authUserId: 'auth-' + id, emailVerifiedAt: now }, { user_id: id, email }); TOK['tk-' + id] = email; ACC[email] = { pw: 'x', id: 'auth-' + id }; };
acct('u_mary', 'mary@borealisdemo.test', 'Borealis Construction Services', 'Mary Major', ['General', 'Electrical']);
acct('u_jake', 'jake@borealisdemo.test', 'Borealis Electric LLC.', 'Jake Jolt', ['Electrical']);
acct('u_kim', 'kim@kestreltile.test', 'Kestrel Tile', 'Kim Kestrel', ['Tile', 'Electrical']);
const sp = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: tok ? 'Bearer ' + tok : '', 'x-nf-client-connection-ip': '10.9.' + Math.floor(Math.random() * 200) + '.1' }, body: JSON.stringify(body) }); let b = {}; try { b = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, b }; };
const BI = require(path.join(FN, 'bid-inbox.js'));
const hubCall = async (who, method, body, qs) => { const ra = BI._test.staffAuth; BI._test.staffAuth = async () => Object.assign({ ok: true }, who);
  try { const o = await F.hub.handler({ httpMethod: method, headers: {}, queryStringParameters: qs || {}, body: body ? JSON.stringify(body) : '' }); return { code: o.statusCode, j: JSON.parse(o.body) }; } finally { BI._test.staffAuth = ra; } };
const OWNER = { email: 'owner@grayco-cs.com', name: 'Demo Owner', admin: true, role: 'admin' };
let J1, J2;
{
  let r = await hubCall(OWNER, 'POST', { op: 'postjob', title: 'Demo Clinic Electrical', address: '1 Demo Rd', visibility: 'private', trades: ['Electrical'], due: DAY(10), scope: 'Panel upgrade' });
  J1 = r.j.jobId;
  r = await hubCall(OWNER, 'POST', { op: 'postjob', title: 'Demo Office Electrical', address: '2 Demo Rd', visibility: 'private', trades: ['Electrical'], due: DAY(12), scope: 'Lighting' });
  J2 = r.j.jobId;
  const pool = (await hubCall(OWNER, 'GET', null, { subs: '1', job: J1 })).j.subs || [];
  const mary = pool.find(x => x.email === 'mary@borealisdemo.test') || {}, jake = pool.find(x => x.email === 'jake@borealisdemo.test') || {};
  ok('F4a the invite list: each person at the combined company is a row with the company id (Mary + Jake, both "Borealis Construction Services"), Jake with his own name / trades; not a duplicate',
    mary.coId === 'V_ACS' && jake.coId === 'V_ACS' && jake.company === 'Borealis Construction Services' && jake.person === 'Jake Jolt' && (jake.trades || []).includes('Electrical') && !jake.dupOf && !mary.dupOf
    && pool.filter(x => /borealisdemo/.test(x.email)).length === 2, pool.filter(x => /borealis/.test(x.email)));
  const m0 = MAIL.length;
  r = await hubCall(OWNER, 'POST', { op: 'invite', jobId: J1, emails: [mary.email, jake.email] });
  ok('F4b the company picked ("Borealis" = both) → 2 invites, 2 e-mails, each to that one person only', r.code === 200 && r.j.invited === 2 && MAIL.length - m0 === 2 && MAIL.slice(m0).map(x => (x.to || []).join()).sort().join('|') === 'jake@borealisdemo.test|mary@borealisdemo.test', r.j);
  const m1 = MAIL.length;
  r = await hubCall(OWNER, 'POST', { op: 'invite', jobId: J2, emails: [jake.email] });
  /* SUBQUIET (r157): at most one non-transactional e-mail per sub per day — Jake was e-mailed in F4b, so this one may wait in the morning digest */
  ok('F4c a person picked ("Jake") → only Jake is invited and e-mailed (or queued by the SUBQUIET one-a-day cap)', r.j.invited === 1 && ((MAIL.length - m1 === 1 && (MAIL[m1].to || []).join() === 'jake@borealisdemo.test') || (MAIL.length === m1 && r.j.mailed === 0)) && rowsOf('invites').filter(x => x.job_id === J2).map(x => x.email).join() === 'jake@borealisdemo.test', r.j);
}

/* ═══ F5: the bid site — own login, the company's bids ═══ */
{
  W.H.cset('gc_sub_cos', { v: 1, cos: { V_ACS: { name: 'Borealis Construction Services', emails: ['jake@borealisdemo.test', 'mary@borealisdemo.test'], userIds: [] } } });
  try { require(path.join(FN, '_lib/subco.js'))._reset(); } catch (e) {}
  const s1 = await sp('tk-u_jake', { action: 'save', key: 'bids', upsert: [{ id: 'b_jake1', jobId: J2, amount: 12345, scope: 'Lighting retrofit', exclusions: 'Fixtures by owner' /* patch BIDPDF3: no PDF → required */, notes: '' }], delete: [] });
  const ld = async tok => { const r = await sp(tok, { action: 'load', keys: ['bids', 'jobs'] }); return { code: r.code, bids: (r.b.data || {}).bids || [], jobs: (r.b.data || {}).jobs || [] }; };
  const mary = await ld('tk-u_mary'), jake = await ld('tk-u_jake'), kim = await ld('tk-u_kim');
  const mb = mary.bids.find(b => b.id === 'b_jake1') || {};
  ok('F5a Jake bids with his own login; Mary (same company, her own login) sees the company\'s bid — marked as Jake\'s, read-only — and the job it is on',
    s1.code === 200 && jake.bids.some(b => b.id === 'b_jake1' && !b.coworker) && mb.coworker === 'Jake Jolt' && mb.readOnly === true && mary.jobs.some(j => j.id === J2), { s1, mary: mary.bids, jake: jake.bids });
  ok('F5b another company\'s sub sees none of it', kim.code === 200 && !kim.bids.some(b => b.id === 'b_jake1') && !kim.jobs.some(j => j.id === J2));
  await sp('tk-u_mary', { action: 'save', key: 'bids', upsert: [{ id: 'b_jake1', jobId: J2, amount: 1, scope: 'changed by a coworker', notes: '' }], delete: [] });
  const row = rowsOf('bids').find(x => x.id === 'b_jake1');
  ok('F5c a coworker\'s bid cannot be changed by the other person (the sender\'s bid stays as sent)', row && row.data.amount === 12345 && row.data.userId === 'u_jake', row && row.data);
}

/* ═══ B: the CRM page ═══ */
const { computer, signIn, sleep, cset, cget, onFn } = W.H;
W.H.resetCloud();
cset('users', [{ id: 'u1', name: 'Demo Owner', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }]);
cset('vendors', clone(LIST0)); cset('subs', []);
cset('projects', [{ id: 'P1', name: 'Demo Job', status: 'Active', subs: [{ subId: 'V_AEL', name: 'Borealis Electric LLC.', amount: 1000 }] }]);
onFn('sub-accounts', () => ({ ok: true, accounts: [], at: new Date().toISOString() }));
onFn('bid-hub', async ({ query }) => {
  if (query && query.subs) { try { F.sp._hub.poCacheClear(); } catch (e) {} const r = await hubCall(OWNER, 'GET', null, { subs: '1' }); return r.j; }   /* the cloud's list as it is now (no 30 s cache) */
  return { ok: true, jobs: [], me: {} };
});
const A = await computer('wjohnson@grayco-cs.com', { build: BUILD });
await signIn(A, 'wjohnson@grayco-cs.com', 15000);
const waitOn = async (f, arg, ms = 30000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await A.ev(f, arg).catch(() => null); if (v) return v; await sleep(300); } return v; };
await waitOn(() => !!(window._gcSubCo && window._gcSubMerge && window._crm && (window._crm.vendors || []).length >= 5 && window._gcSubMerge.__sco));
{
  const html = await waitOn(() => { const h = window._gcSubMerge.cardsHtml(); return /Looks like the same company/.test(h) ? h : null; });
  ok('B1 the Subs tab: "Looks like the same company — 🏢 Combine / Not the same" for Borealis Construction Services + Borealis Electric LLC.; none for the two gmail subs; no popup',
    /Borealis Construction Services.*Borealis Electric LLC\./s.test(html || '') && /🏢 Combine/.test(html || '') && /Not the same/.test(html || '') && !/Bluebird|Rocktop/.test(html || '') && !A.dialogs.length, html);
  await A.ev(h => { const d = document.createElement('div'); d.id = 'tsco'; d.setAttribute('data-gcsm-host', 'cards'); d.innerHTML = h; document.body.appendChild(d); }, html);
  await A.ev(q => document.querySelector(q).click(), '#tsco [data-sco-combine="V_ACS"]');
  const one = await waitOn(() => { const L = window._crm.vendors || []; const r = L.find(v => v.id === 'V_ACS'); return r && !L.some(v => v.id === 'V_AEL') && (r.subMerges || []).length ? JSON.parse(JSON.stringify(r)) : null; });
  { const t1 = Date.now(); while (Date.now() - t1 < 30000) { const st0 = cget('gc_sub_merges') || {}, cv0 = cget('vendors') || [], c0 = cget('gc_sub_cos') || {}; if ((st0.merges || {}).V_AEL && !cv0.some(v => v && v.id === 'V_AEL') && (c0.cos || {}).V_ACS) break; await sleep(500); } }
  const st = cget('gc_sub_merges') || {}, e = (st.merges || {}).V_AEL || {}, cos = cget('gc_sub_cos') || {}, cv = cget('vendors') || [];
  const pj = await waitOn(() => { const p = (window._crm.projects || []).find(p => p.id === 'P1'); if (p && p.subs[0].subId === 'V_ACS') return 'V_ACS'; try { window._gcSubMerge.run('check'); } catch (e) {} return null; }, null, 45000);   /* a job loaded after the combine: the next check points it at the company */
  ok('B2a 🏢 Combine → ONE record: both people (Jake a contact), Borealis Electric\'s papers on its own entity (W-9 / COI / license) and its files tagged, the merge note "company"',
    one && (one.contacts || []).some(c => c.email === 'jake@borealisdemo.test') && (one.entities || []).some(x => x.id === 'V_AEL' && x.fields.license === 'TN-EL-1') && one.files.length === 3 && one.files.filter(f => f.entityId === 'V_AEL').length === 2 && one.subMerges[0].kind === 'company', one);
  ok('B2b the other record ARCHIVED whole in gc_kv gc_sub_merges (never purged) and off the cloud\'s list; the job pointing at it now points at the company; gc_sub_cos has both e-mails for the bid site',
    e.dup && e.dup.archived === true && e.dup.mergedInto === 'V_ACS' && (e.dup.files || []).length === 2 && e.kind === 'company' && !cv.some(v => v && v.id === 'V_AEL')
    && ((cos.cos || {}).V_ACS || {}).emails && cos.cos.V_ACS.emails.join() === 'jake@borealisdemo.test,mary@borealisdemo.test'
    && pj === 'V_ACS', { e: Object.keys(e), merges: Object.keys(st.merges || {}), cv: cv.map(v => v && v.id), cos, pj });
}
{
  /* B3 — 📢 Put on bid portal → ✉️ Invite subs (the server reads the cloud's list: wait until the combined record is there) */
  { const t1 = Date.now(); while (Date.now() - t1 < 45000) { const cv0 = cget('vendors') || [], r0 = cv0.find(v => v && v.id === 'V_ACS'); if (r0 && (r0.contacts || []).length && !cv0.some(v => v && v.id === 'V_AEL')) break; await sleep(500); } }
  await waitOn(() => !!window._gcBidInvite, null, 90000);
  await A.ev(() => { const d = document.createElement('div'); d.id = 'tiv'; document.body.appendChild(d); window.__tiv = window._gcBidInvite.create({ fresh: true, trades: () => ['Tile'], vis: () => 'private' }).mount(d); });
  await waitOn(() => window.__tiv.state().loaded);
  const typeQ = v => A.ev(v => { const i = document.querySelector('#tiv [data-iv-q]'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, v);
  await typeQ('bor');
  const rows = await A.ev(() => [].map.call(document.querySelectorAll('#tiv [data-iv-hits] .gcsco-r'), b => ({ k: b.getAttribute('data-sco-kind'), u: b.classList.contains('u'), t: b.textContent })));
  ok('B3a "bor" → ONE company row "Borealis Construction Services — 2 people" and both people indented under it', rows.length === 3 && rows[0].k === 'co' && /Borealis Construction Services — 2 people/.test(rows[0].t) && rows[1].u && rows[2].u && /Mary Major/.test(rows[1].t + rows[2].t) && /Jake Jolt/.test(rows[1].t + rows[2].t), rows);
  await A.ev(q => document.querySelector(q).click(), '#tiv [data-iv-hits] [data-sco-kind="co"]');
  const p1 = await A.ev(() => window.__tiv.picked().slice().sort());
  ok('B3b tap the company row → BOTH people on the list ("when I say Borealis, send to both")', p1.join() === 'jake@borealisdemo.test,mary@borealisdemo.test', p1);
  await A.ev(() => { document.getElementById('tiv').remove(); const d = document.createElement('div'); d.id = 'tiv'; document.body.appendChild(d); window.__tiv = window._gcBidInvite.create({ fresh: true, trades: () => ['Tile'], vis: () => 'private' }).mount(d); });
  await waitOn(() => window.__tiv.state().loaded);
  await typeQ('jake');
  const rows2 = await A.ev(() => [].map.call(document.querySelectorAll('#tiv [data-iv-hits] .gcsco-r'), b => ({ k: b.getAttribute('data-sco-kind'), t: b.textContent })));
  ok('B3c "jake" → only Jake\'s row (no company row)', rows2.length === 1 && rows2[0].k === 'person' && /Jake Jolt/.test(rows2[0].t) && /Borealis Construction Services/.test(rows2[0].t), rows2);
  await A.ev(q => document.querySelector(q).click(), '#tiv [data-iv-hits] [data-sco-kind="person"]');
  const p2 = await A.ev(() => window.__tiv.picked());
  ok('B3d tap Jake → only Jake on the list ("when I say Jake, send to Jake")', p2.join() === 'jake@borealisdemo.test', p2);
}
{
  /* B3e — 📤 Send scope to a sub / ➕ Add a sub to this job: the same company / person rows */
  const sr = await A.ev(() => window._gcSubCo.scopeResults('bor').map(c => ({ head: !!c.head, name: c.name, email: c.email || '', keys: c.keys || [], pemail: c.pemail || '' })));
  ok('B3e 📤 Send scope: "bor" → a "tick all" company row + one row per person, each with that person\'s own e-mail',
    sr.length === 3 && sr[0].head && sr[0].keys.length === 2 && sr.slice(1).map(x => x.email).sort().join() === 'jake@borealisdemo.test,mary@borealisdemo.test' && sr.slice(1).every(x => x.pemail), sr);
  const sel = await A.ev(async () => {
    const box = document.createElement('div'); box.id = 'tsel'; box.innerHTML = '<input data-sco-sel="tsel-s"><select id="tsel-s"><option value="">—</option>' + (window._crm.vendors || []).map(v => '<option value="' + v.id + '">' + v.name + '</option>').join('') + '</select>'; document.body.appendChild(box);
    const i = box.querySelector('input'); i.value = 'jake'; i.dispatchEvent(new Event('input', { bubbles: true }));
    const b = box.querySelector('[data-sco-kind="person"]'); if (!b) return null; b.click();
    const s = box.querySelector('select'); return { v: s.value, p: JSON.parse(s.getAttribute('data-sco-person') || 'null'), t: box.textContent };
  });
  ok('B3f ➕ Add a sub to this job: "jake" → Jake\'s row; picking him selects the company (the job\'s sub) with Jake as the contact', sel && sel.v === 'V_ACS' && sel.p && sel.p.email === 'jake@borealisdemo.test' && /contact Jake Jolt/.test(sel.t), sel);
  /* B4 — the sub's page */
  const html = await A.ev(() => window._gcSubMerge.detailHtml((window._crm.vendors || []).find(v => v.id === 'V_ACS')));
  ok('B4 the sub\'s page: "🏢 Combined with Borealis Electric LLC." + ↩ Undo / Split, 👥 People (2), 🏢 Legal entities & their papers (each one\'s W-9 / files)',
    /🏢 Combined with Borealis Electric LLC\./.test(html) && /↩ Undo \/ Split/.test(html) && /People at this company \(2\)/.test(html) && /Legal entities/.test(html) && /borealis-el-coi\.pdf/.test(html) && /borealis-cs-w9\.pdf/.test(html), html.slice(0, 600));
  const r = await A.ev(() => window._gcSubMerge.undo('V_ACS', 'V_AEL'));
  /* every field each record had is back as it was, and nothing of the combine is left (the bid-site sync may link a sign-in later — that is its own) */
  /* the bid-site sync links each person's sign-in to their OWN record again (an alias made from their own e-mail) — anything else is left over */
  const ownAl = (x, o0) => (x.portalAliases || []).every(al => al === 'SBP' + o0.email.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 24));
  const diffK = (x, o0) => Object.keys(o0).filter(k => k !== 'updatedAt' && JSON.stringify(x[k]) !== JSON.stringify(o0[k])).map(k => [k, Array.isArray(x[k]) ? x[k].length : x[k]]).concat(['contacts', 'entities', 'aliasNames', 'altEmails', 'altPhones', 'subMerges'].filter(k => k in x).concat(ownAl(x, o0) ? [] : ['portalAliases']).map(k => [k, 'left'])).slice(0, 6);
  const same = (x, o0) => Object.keys(o0).filter(k => k !== 'updatedAt').every(k => JSON.stringify(x[k]) === JSON.stringify(o0[k])) && !['contacts', 'entities', 'aliasNames', 'altEmails', 'altPhones', 'subMerges'].some(k => k in x) && ownAl(x, o0);
  let a = {}, b = {}, cos = {};
  for (let t = 0; t < 40; t++) {
    await sleep(500);
    const L = await A.ev(() => JSON.parse(JSON.stringify(window._crm.vendors || [])));
    a = L.find(v => v.id === 'V_ACS') || {}; b = L.find(v => v.id === 'V_AEL') || {}; cos = cget('gc_sub_cos') || {};
    if (t >= 4 && same(a, BOREALIS_CS) && same(b, BOREALIS_EL) && !((cos.cos || {}).V_ACS)) break;
  }
  ok('B5 ↩ Undo / Split → both records back exactly as they were (papers, W-9 / COI, contacts), never suggested again; gc_sub_cos no longer has them',
    r && r.ok && same(a, BOREALIS_CS) && same(b, BOREALIS_EL) && !(await A.ev(() => /Borealis/.test(window._gcSubCo.cardsHtml()))) && !((cos.cos || {}).V_ACS), { al: [a.portalAliases, b.portalAliases], da: diffK(a, BOREALIS_CS), db: diffK(b, BOREALIS_EL), cards: await A.ev(() => window._gcSubCo.cardsHtml()).catch(() => ''), cos: cos.cos, r });
}
ok('B6 no page errors', !A.errs.length, A.errs);
await A.close();
console.log('\n' + R.filter(Boolean).length + '/' + R.length + ' passed');
process.exit(R.every(Boolean) ? 0 : 1);
