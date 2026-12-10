/* patch BIDPLANS — node tools/tests/test_BIDPLANS.mjs [repo dir]   (no browser; an in-memory Supabase; made-up subs and jobs)
   Owner 12/9 on a public bid with sub requests "📥 waiting · Needs: Plans": "Why are they asking for plans? Shouldn't they be on there?"
   · plan files a sub may open are shown whatever the trades (no trades picked → the sub still sees every plan file); a bid form stays hidden
   · bid-hub manageView → subPlans: 0 for a job with no plans a sub can see (a bid form alone / a plan-room link alone count 0), > 0 otherwise
   · the CRM 📂 Manage panel: "📐 No plans uploaded yet — add plans" with how many subs wait; nothing once there are plans; header not navy
   · our bid due before the sub due date → flagged (header + 🏗 Bid portal list); a lead's past bid date is not copied into a new posting
   · bsfill (the bid site's new-job form): a past bid date is never our bid due / the sub due date; a future one still is
   · the bid site: a sub on a job with no plans sees "📐 Plans coming soon" (asking is optional, nothing pre-ticked); staff see "No plans uploaded yet"
   · plans posted → each open "Needs: Plans" request closes and the sub gets "Plans are now posted" on the bid site (⏸ on: no e-mail to a sub)
   BIDCONTACT (owner 12/9: "While these jobs are in bidding I don't want them calling PMs"): a sub's view of a job being bid has no PM
     (id / name / e-mail / contacts); the estimator stays; no estimator → contactOffice; a won job shows the PM; a request's "sent to" names no PM
   SUBAPPR (owner 12/9: a sign-up "never approved" was offered under 💡 In these trades): a CRM Subs record from a bid-site sign-up that is
     pending / denied is never in bid-hub's sub list (suggestions, search, Invite all) nor the invite picker; the account-link picker still asks for it */
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import vm from 'vm'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const FN = path.join(ROOT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test' });
['PORTAL_MAIL_OFF', 'OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'PORTAL_AUTO_EMAIL'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
async function t(name, fn){ try { await fn(); pass++; console.log('  ✓', name); } catch (e) { fail++; console.log('  ✗', name, '\n     ', e && e.message ? e.message.slice(0, 600) : e); } }
const yes = (c, m) => { if (!c) throw new Error(m || 'expected true'); };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' got ' + JSON.stringify(a) + ' want ' + JSON.stringify(b)); };
const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

/* ── the in-memory database ── */
const SP = new Map(), KV = { gc_office_tasks: '[]', gc_job_messages: '[]', gc_automation_pause: { on: true }, users: [{ id: 'U_pm', name: 'Pat Planner', email: 'pplanner@grayco-cs.com', role: 'Project Manager', active: true }], projects: [], leads: [] };
let KVAT = 0; const KVT = {}, MAIL = [];
const STAFF = [{ email: 'owner@grayco-cs.com', name: 'Sample Owner', role: 'admin', active: true }, { email: 'pplanner@grayco-cs.com', name: 'Pat Planner', role: 'pm', active: true }];
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => typeof body === 'string' ? body : JSON.stringify(body), clone(){ return this; }, headers: { get: () => null } });
const dec = v => decodeURIComponent(String(v || ''));
global.fetch = async (url, init) => {
  init = init || {}; const u = new URL(String(url)), q = u.searchParams, m = (init.method || 'GET').toUpperCase();
  if (u.host === 'api.resend.com') { MAIL.push(JSON.parse(init.body)); return res(200, { id: 'm' + MAIL.length }); }
  if (u.host !== 'sb.test') return res(404, {});
  if (u.pathname === '/rest/v1/sp_rows') {
    if (m === 'POST') { JSON.parse(init.body).forEach(r => SP.set(r.key, Object.assign({}, SP.get(r.key) || {}, JSON.parse(JSON.stringify(r))))); return res(201, []); }
    let rows = [...SP.values()];
    for (const [k, v] of q.entries()) { if (['select', 'order', 'limit', 'on_conflict'].includes(k)) continue;
      if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k]) === dec(v.slice(3)));
      else if (v.startsWith('in.')) { const l = dec(v.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')); rows = rows.filter(r => l.includes(String(r[k]))); } }
    if (m === 'DELETE') { rows.forEach(r => SP.delete(r.key)); return res(204, ''); }
    return res(200, rows.sort((a, b) => a.key < b.key ? -1 : 1));
  }
  if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return res(200, []);
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m === 'POST') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(r => { KV[r.key] = r.value; KVT[r.key] = 'T' + (++KVAT); }); return res(201, []); }
    const k = q.get('key') || ''; const keys = k.startsWith('in.') ? dec(k.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')) : [dec(k.replace(/^eq\./, ''))];
    return res(200, keys.filter(x => KV[x] !== undefined).map(x => ({ key: x, value: KV[x], updated_at: KVT[x] || 'T0' })));
  }
  if (u.pathname === '/rest/v1/gc_staff') return res(200, STAFF);
  return res(200, []);
};
const SPM = require(path.join(FN, 'subportal.js')), HUB = SPM._hub;
const BH = require(path.join(FN, 'bid-hub.js'))._test;
const put = (c, d, extra) => SP.set(c + '/' + d.id, Object.assign({ key: c + '/' + d.id, collection: c, id: d.id, job_id: c === 'jobs' || c === 'plans' ? d.id : (d.jobId || null), user_id: d.userId || null, email: d.email || null, data: d }, extra || {}));
const row = k => SP.get(k) && SP.get(k).data;
const SUB = { id: 'u_cam', role: 'sub', approved: true, email: 'cam@sampleconcrete.test', name: 'Cam Sample', company: 'Sample Concrete LLC', phone: '901-555-0150', trades: ['Concrete'] };
put('users', SUB, { user_id: SUB.id, email: SUB.email });
const pdf = (n, extra) => Object.assign({ name: n, size: 2048, type: 'application/pdf', fileRef: 'sp/plans/' + n, at: day(0) }, extra || {});
/* public, no trades picked, no plans */
put('jobs', { id: 'j_none', title: 'Sample Fire Rebuild', status: 'open', visibility: 'public', bidDueDate: day(3), pmEmail: 'pplanner@grayco-cs.com', pmName: 'Pat Planner', ourDue: day(-200) });
put('plans', { id: 'j_none', items: [] });
/* public, no trades picked, a plan set */
put('jobs', { id: 'j_has', title: 'Sample Office', status: 'open', visibility: 'public', bidDueDate: day(3), plans: [{ name: 'A-101 Floor Plan.pdf' }] });
put('plans', { id: 'j_has', items: [pdf('A-101 Floor Plan.pdf')] });
/* only a bid form (staff only) and a plan-room page link */
put('jobs', { id: 'j_form', title: 'Sample Form Only', status: 'open', visibility: 'public', bidDueDate: day(3), plans: [{ name: 'Bid Form.pdf' }], plansLinks: [{ id: 'l1', url: 'https://plans.gc-sample.test/room', label: 'Plan room' }] });
put('plans', { id: 'j_form', items: [pdf('Bid Form.pdf')] });
const whoSub = u => ({ email: u.email, isAdmin: false, isSub: true, approved: u.approved === true, profile: u });

console.log('BIDPLANS — plans on a bid job: what subs see, what staff are told');
await t('a sub sees every plan file on a public job with NO trades picked (plans are never gated on trades); a bid form stays hidden', async () => {
  const jh = row('jobs/j_has'), v = HUB.subJobView(jh, SUB.trades, row('plans/j_has').items);
  eq((v.plans || []).map(p => p.name), ['A-101 Floor Plan.pdf']);
  eq(HUB.subPlans(row('plans/j_has').items, jh).length, 1, 'subPlans');
  eq(HUB.subPlans(row('plans/j_form').items, row('jobs/j_form')).length, 0, 'a bid form is not a sub\'s plan');
  const sc = await HUB.subScope(whoSub(SUB)); yes(sc.jobs.j_none && sc.jobs.j_has, 'both public jobs open to the sub (no trades picked)');
});
await t('bid-hub manageView → subPlans: 0 (no plans) · 1 (a plan set) · 0 (a bid form + a plan-room page only)', async () => {
  eq((await BH.manageView('j_none')).subPlans, 0);
  eq((await BH.manageView('j_has')).subPlans, 1);
  eq((await BH.manageView('j_form')).subPlans, 0);
});
await t('a sub asks for plans on the job with none → "Needs: Plans" (open); posting a plan file closes it and the sub gets "Plans are now posted" on the bid site — no e-mail to the sub while ⏸', async () => {
  MAIL.length = 0;
  const r = await HUB.requestPlans(whoSub(SUB), { jobId: 'j_none', needs: ['plans'] }, {}); yes(r.ok && r.request.status === 'open', JSON.stringify(r));
  const mv = await BH.manageView('j_none'); eq(mv.planreqs.filter(q => q.open).length, 1);
  put('plans', { id: 'j_none', items: [pdf('S-101 Foundation.pdf')] });
  await HUB.notifyPlanRequests('j_none');
  const q = row('planreqs/j_none__u_cam'); eq([q.status, q.closedHow], ['closed', 'plans']);
  const notes = [...SP.values()].filter(x => x.collection === 'messages' && x.user_id === 'u_cam').map(x => x.data.body);
  yes(notes.some(b => /^Plans are now posted for Sample Fire Rebuild/.test(b)), JSON.stringify(notes));
  eq(MAIL.filter(m => !m.to.every(a => /@grayco-cs\.com$/.test(a))).length, 0, 'no e-mail to a sub');
  eq((await BH.manageView('j_none')).subPlans, 1);
});
await t('bsfill: a lead\'s bid date that has passed is not our bid due (nor the sub due date); a future one still is', async () => {
  const BS = require(path.join(FN, '_lib/bsfill.js'));
  const data = { users: [], projects: [], leads: [{ id: 'L_old', name: 'Sample Old', bidDue: day(-210) }, { id: 'L_new', name: 'Sample New', bidDue: day(9) + 'T14:00' }] };
  const fo = BS.fill({ kind: 'lead', rec: data.leads[0] }, data), fn = BS.fill({ kind: 'lead', rec: data.leads[1] }, data);
  yes(!fo.ourDue && !fo.bidDueDate, JSON.stringify(fo));
  eq([fn.ourDue, fn.ourDueTime, fn.bidDueDate], [day(9), '14:00', BS.subDue(day(9))]);
});

await t('BIDCONTACT: while bidding a sub never gets the PM (pmId / pmName / pmEmail / contacts.pm*) — the estimator stays; no estimator → the office', async () => {
  const j = { id: 'j_c', title: 'Sample Bid', status: 'open', visibility: 'public', pmId: 'st_pplanner', pmEmail: 'pplanner@grayco-cs.com', pmName: 'Pat Planner', estimatorId: 'st_eest',
    contacts: { pmName: 'Pat Planner', pmPhone: '901-555-0100', pmEmail: 'pplanner@grayco-cs.com', estName: 'Eve Est', estPhone: '901-555-0101', estEmail: 'eest@grayco-cs.com' } };
  const v = HUB.subJobView(j, []), txt = JSON.stringify(v);
  yes(!/Pat Planner|pplanner|555-0100|st_pplanner/.test(txt), txt);
  eq([v.estimatorId, v.contacts.estName, v.contactOffice], ['st_eest', 'Eve Est', undefined]);
  const v2 = HUB.subJobView(Object.assign({}, j, { estimatorId: '', contacts: { pmName: 'Pat Planner' } }), []); eq(v2.contactOffice, true); yes(!/Pat Planner/.test(JSON.stringify(v2)));
  const w = HUB.subJobView(Object.assign({}, j, { status: 'won' }), []); eq([w.pmId, w.contacts.pmName], ['st_pplanner', 'Pat Planner'], 'won → the PM shows');
});
await t('BIDCONTACT: the invite e-mail names the estimator (phone + e-mail) while bidding, the office when there is none, never the PM; a won job → no line', async () => {
  const j = { id: 'j_m', title: 'Sample Mail Job', status: 'open', pmName: 'Pat Planner', pmEmail: 'pplanner@grayco-cs.com', contacts: { pmName: 'Pat Planner', pmPhone: '901-555-0100', estName: 'Eve Est', estPhone: '901-555-0101', estEmail: 'eest@grayco-cs.com' } };
  const BM = require(path.join(FN, '_lib/bidmail.js')), BHM = require(path.join(FN, 'bid-hub.js'))._test;
  const line = HUB.bidContactLine(await HUB.bidContactFor(j), false);
  const m1 = BM.inviteMail(j, 'https://bids.test/x', false, false, false, line), m2 = BHM.inviteMail(j, 'https://bids.test/x', false, line);
  [m1.html, m2.html].forEach(h => yes(/estimator, <b>Eve Est<\/b>: 901-555-0101 · eest@grayco-cs\.com/.test(h) && !/Pat Planner|555-0100|pplanner/.test(h), h.slice(0, 400)));
  const off = HUB.bidContactLine(await HUB.bidContactFor({ id: 'j_o', status: 'open', pmName: 'Pat Planner' }), false); yes(/GrayCo office: 901-585-0944 · office@grayco-cs\.com/.test(off), off);
  eq(await HUB.bidContactFor(Object.assign({}, j, { status: 'won' })), null);
});
await t('BIDCONTACT ("changed it, still says the old one"): PM changed → no stale PM anywhere in what a sub gets; won → the current PM only; read-time only', async () => {
  const j = { id: 'j_s', status: 'won', pmId: 'st_newpm', pmName: 'Nia Newpm', pmEmail: 'newpm@grayco-cs.com', estimatorId: 'st_eve',
    contacts: { pmName: 'Otto Oldpm', pmPhone: '901-555-0199', pmEmail: 'oldpm@grayco-cs.com', estName: 'Eve Est', estEmail: 'eve@grayco-cs.com' } };
  const before = JSON.stringify(j), w = HUB.subJobView(j, []), wt = JSON.stringify(w);
  yes(!/Otto Oldpm|555-0199|oldpm/.test(wt) && w.contacts.pmName === 'Nia Newpm' && w.contacts.estName === 'Eve Est', wt);
  eq(JSON.stringify(j), before, 'the stored job is not changed');
  const b = JSON.stringify(HUB.subJobView(Object.assign({}, j, { status: 'open' }), [])); yes(!/Otto Oldpm|Nia Newpm|oldpm|newpm/.test(b), b);
  const e2 = HUB.subJobView(Object.assign({}, j, { estimatorId: 'st_other' }), []); yes(!e2.contacts.estName, 'a saved estimator who is not the job\'s any more → dropped');
  const src = fs.readFileSync(path.join(ROOT, 'subportal-app/src/App.jsx'), 'utf8');
  yes(/function liveContacts\(job, users\)/.test(src) && /c = liveContacts\(job, users\)/.test(src) && /<BidDetails t=\{t\} job=\{job\} users=\{users\} \/>/.test(src), 'Bid details → Contacts built from the current people');
});
await t('BIDCONTACT: a sub\'s plan request answer ("sent to") names no PM while bidding', async () => {
  put('jobs', { id: 'j_pm', title: 'Sample PM Job', status: 'open', visibility: 'public', bidDueDate: day(3), pmEmail: 'pplanner@grayco-cs.com', pmName: 'Pat Planner' });
  const r = await HUB.requestPlans(whoSub(SUB), { jobId: 'j_pm', needs: ['specs'] }, {});
  yes(r.ok && !JSON.stringify(r.to).includes('Pat Planner') && !JSON.stringify(r.to).includes('PM'), JSON.stringify(r.to));
  eq((row('planreqs/j_pm__u_cam').to || []).map(x => x.name), ['Office'], 'staff still get it — patch SUBPLANS: the estimator, none on this job → the office (never the PM)');
});
await t('SUBAPPR: a pending / denied sign-up in the CRM Subs is never offered to invite (bid-hub ?subs list, the invite picker); approved and office-added subs are', async () => {
  KV.subs = [
    { id: 'S_ok', isSub: true, name: 'Sample Approved Fence', company: 'Sample Approved Fence', email: 'ok@samplefence.test', trade: 'Fencing', portal: { status: 'approved' } },
    { id: 'S_pend', isSub: true, name: 'Sample Pending Lawn', company: 'Sample Pending Lawn', email: 'pend@samplelawn.test', trade: 'Landscaping, Fencing', source: 'portal', portalHold: true, portal: { status: 'pending', approvedAt: '' } },
    { id: 'S_den', isSub: true, name: 'Sample Denied Deck', company: 'Sample Denied Deck', email: 'den@sampledeck.test', trade: 'Fencing', portal: { status: 'denied' } },
    { id: 'S_own', isSub: true, name: 'Sample Office Added', company: 'Sample Office Added', email: 'own@sampleoffice.test', trade: 'Fencing' }];
  try { HUB.poCacheClear(); } catch (e) {} try { HUB.bsfCacheClear(); } catch (e) {}
  const all = await HUB.crmSubs(); eq(all.filter(c => c.pending).map(c => c.id).sort(), ['S_den', 'S_pend'], 'crmSubs marks them');
  const list = (await BH.subsList('j_has')).map(x => x.email);
  yes(list.includes('ok@samplefence.test') && list.includes('own@sampleoffice.test') && !list.includes('pend@samplelawn.test') && !list.includes('den@sampledeck.test'), JSON.stringify(list));
  const src = fs.readFileSync(path.join(FN, 'subportal.js'), 'utf8');
  yes(/c\.flag !== 'dnu' && !c\.pending && !IV\(\)/.test(src) && /!c\.pending \|\| body\.withPending === true/.test(src), 'the invite picker + crm-subs leave them out');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'); yes(html.includes("api('crm-subs', { withPending: true })") && html.includes('Subs see the estimator as the contact while bidding'), 'CRM: link picker + checkbox label');
});

/* ── the CRM page (index.html) ── */
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
await t('index.html: patched once (marker), the patch tool says "already patched"', async () => {
  eq(HTML.split('/* patch BIDPLANS v1 */').length - 1, 1);
  const { execFileSync } = await import('child_process');
  const tmp = path.join(process.env.TMPDIR || '/tmp', 'bidplans_' + process.pid + '.html'); fs.writeFileSync(tmp, HTML);
  try { yes(/already patched/.test(execFileSync('python3', [path.join(ROOT, 'tools/patch_BIDPLANS.py'), tmp]).toString())); } finally { fs.unlinkSync(tmp); }
});
const seg = (() => { const a = HTML.indexOf('/* patch BIDPLANS v1 */'), b = HTML.indexOf('function plansHtml(){', a); return HTML.slice(a, b); })();
function panel(data, jobRec, tab){
  const ctx = { M: { data, tab: tab || 'details' }, arr: v => Array.isArray(v) ? v : [], s: v => v == null ? '' : String(v).trim(), job: () => jobRec };
  vm.createContext(ctx); vm.runInContext(seg + ';this.noPlansBar = noPlansBar; this.ourDueOld = ourDueOld;', ctx); return ctx;
}
await t('📂 Manage: no plans → "📐 No plans uploaded yet — add plans" + ＋ Add plans + how many subs wait; plans → nothing; a deleted job → nothing', async () => {
  const req = { open: true, needs: ['plans'] };
  const c = panel({ subPlans: 0, planreqs: [req, req, { open: false, needs: ['plans'] }, { open: true, needs: ['sitewalk'] }] }, { id: 'j', plansLinks: [] });
  const h = c.noPlansBar(c.M.data);
  yes(/No plans uploaded yet — add plans/.test(h) && /data-a="pick"/.test(h) && /2 subs are waiting/.test(h) && /data-t="plans"/.test(h), h);
  yes(!/#241968|#2a1f6b|navy/i.test(h), 'no navy');
  eq(c.noPlansBar({ subPlans: 2, planreqs: [req] }), '');
  const c2 = panel({ subPlans: 0, planreqs: [] }, { id: 'j', deleted: true }); eq(c2.noPlansBar(c2.M.data), '');
  const c3 = panel({ plans: [{ name: 'x.pdf' }] }, { id: 'j', plansLinks: [] }); eq(c3.noPlansBar(c3.M.data), '', 'old server (no subPlans): a file counts');
  const c4 = panel({ subPlans: 0, planreqs: [req] }, { id: 'j' }, 'plans'); yes(/1 sub is waiting/.test(c4.noPlansBar(c4.M.data)) && !/data-t="plans"/.test(c4.noPlansBar(c4.M.data)));
});
await t('our bid due before the sub due date is flagged ("Subs due 2026-12-09 · Our bid due 2026-05-13"); in step → not', async () => {
  const c = panel({}, {});
  eq([c.ourDueOld({ due: '2026-12-09', ourDue: '2026-05-13' }), c.ourDueOld({ due: '2026-12-09', ourDue: '2026-12-10' }), c.ourDueOld({ due: '', ourDue: '2026-05-13' })], [true, false, false]);
  yes(/data-hdr-ourdue-old/.test(HTML) && /data-ourdue-old/.test(HTML), 'header + list flag');
  yes(/if \(!J && our\.date\) \{[^\n]*if \(our\.date < today0\) \{ UI\.ourOld = our\.date; our = \{ date: '', time: '' \}; \}/.test(HTML) && /data-bp-ourold/.test(HTML), 'post form: a past lead date left out, and said so');
});
await t('the 📂 Manage panel header is not navy', async () => {
  yes(/#gcsys2 \.hd\{background:#0b4a57;/.test(HTML) && !/#gcsys2 \.hd\{background:#241968/.test(HTML));
});

/* ── the bid site (built) ── */
await t('bid site: the built bundle is the current one and says "📐 Plans coming soon"; the previous bundle name is the reload stub', async () => {
  const idx = fs.readFileSync(path.join(ROOT, 'subportal/index.html'), 'utf8'), m = /assets\/(index-[\w-]+\.js)/.exec(idx); yes(m, 'bundle');
  const js = fs.readFileSync(path.join(ROOT, 'subportal/assets', m[1]), 'utf8');
  yes(js.includes('contactOffice') && js.includes('Plans coming soon') && js.includes('Planos próximamente') && js.includes('No plans uploaded yet — add plans'), 'copy in the bundle');
  const stub = fs.readFileSync(path.join(ROOT, 'subportal/assets/index-DM_5UcaO.js'), 'utf8'); yes(/OLD bundle name/.test(stub) && stub.length < 4000, 'old bundle → stub');
  const src = fs.readFileSync(path.join(ROOT, 'subportal-app/src/App.jsx'), 'utf8');
  yes(/useState\(\(\) => \(\{ plans: false, specs: false, sitewalk: false, other: false \}\)\)/.test(src), 'nothing pre-ticked: asking is optional');
  yes(/data-plans-soon="1"/.test(src) && /variant="ghost" size="sm" data-spreq="btn"/.test(src), 'coming soon first, the request button secondary');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
