// test_PORTFORM.mjs <build-dir> [shot-dir] — patch PORTFORM (owner 12/8, from ✅ Approvals → a lead → 📢 Put on bid portal: "When I put
// it on the portal I need to assign the estimator and PM too. All info the portal needs, I need to enter it here just as much as on the
// bid portal button."). Made-up data only; nobody is contacted (every function call is answered by the test).
//   A. the server (no browser): postjob takes the form's details (site walk, questions due, requirements, contacts, internal notes …)
//      through the same save as 📂 Manage, only what changed; the posted view gives them back for the form; a sub's view of the job
//      never has prices, internal notes, our due date or the owner / GC (unless ticked) — and no customer details.
//   B. the CRM (offline harness, fake bid-hub): 📢 Put on bid portal for a lead (what ✅ Approvals → ✏️ Open lead → 📢 opens) and
//      🏗 Bid portal → ＋ New bid job show the SAME form part (tabs, fields); Estimator / PM prefilled from the lead's hold; a public job
//      without a due date is stopped inline (no popups); posting sends the details and saves the estimator + PM on the lead — the Leads
//      table's Assigned cell shows them; the Lead Inbox's "Publish to bid portal" opens the same form; phone width has no side scroll.
//   C. ✉️ Invite subs (owner 12/8 "invited isn't working"), from the lead (✅ Approvals → Open lead) and from 🏗 Bid portal, with
//      window.confirm stuck on "no": picked / pasted / all in these trades each ask inline (Send / Cancel), send, show the result
//      ("✉️ 1 sub e-mailed" / the server's reason) and mark the invited subs.
//   D. a PM picked by an estimator waits on an Owner (pmPending, "⏳ PM: … waiting for Owner approval", no PM text, not shown to subs);
//      the Owner's ✅ Approvals row: Approve → the real PM through the normal assign (its notice), Decline → cleared, the estimator told.
import { createRequire } from 'module';
import path from 'path'; import fs from 'fs';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const req = createRequire(import.meta.url), FN = path.join(BUILD, 'netlify/functions');

/* ════ A. the server ════ */
Object.assign(process.env, { RESEND_API_KEY: 're-test', SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test' }); delete process.env.BID_PORTAL_AUTO; process.env.PORTAL_MAIL_OFF = '1';
const BI = req(FN + '/bid-inbox.js'), H = req(FN + '/bid-hub.js')._test, SPM = req(FN + '/subportal.js'), SP = SPM._hub, L = BI._lib;
const ROWS = new Map(), SENT = [];
SP.listRows = async filters => { const f = {}; filters.forEach(x => { const m = /^(\w+)=eq\.(.*)$/.exec(x); if (m) f[m[1]] = decodeURIComponent(m[2]); });
  return [...ROWS.values()].filter(r => (!f.collection || r.collection === f.collection) && (!f.job_id || r.job_id === f.job_id)); };
SP.getRow = async (c, id) => ROWS.get(c + '/' + id) || null;
SP.plansOf = async id => { const r = ROWS.get('plans/' + id); return r ? (r.data.items || []) : []; };
SP.upsertRows = async rows => { rows.forEach(r => ROWS.set(r.collection + '/' + r.id, Object.assign({}, r, { data: JSON.parse(JSON.stringify(r.data)) }))); return rows; };
SP.poData = async () => ({ projects: [] });
SP.sendMail = async (...a) => { SENT.push(a); return { ok: true }; };
const CRM = { users: [{ name: 'PM Demo', email: 'pm@example.com', role: 'Project Manager' }], projects: [], leads: [{ id: 'L9', name: 'Sample Warehouse', pm: '' }] };
SP.kvRead = async keys => { const o = {}; keys.forEach(k => { o[k] = CRM[k] || []; }); return o; };
L.portalApi = () => ({ _copyFile: async f => ({ name: f.name, size: 10, type: 'application/pdf', fileRef: 'staff/crm/' + f.name }) });
globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => [], text: async () => '[]', arrayBuffer: async () => new ArrayBuffer(0) });
const ADMIN = { ok: true, email: 'owner@example.com', name: 'Owner Demo', admin: true, estimator: false, canPublic: true, canInvite: true };
const DET = { questionsDue: '2026-12-20', siteWalk: { date: '2026-12-15', time: '09:00', location: 'Front gate', mandatory: true }, requirements: { bond: true, coi: true, coiGl: '$1M/$2M' },
  internalNotes: 'Owner price target is tight — staff only', ownerGc: 'Sample Builders Inc.', showOwnerGc: false, bidInstructions: 'Send a scope sheet.', alternates: ['Alt 1 — metal roof'],
  contacts: { pmName: 'PM Demo', pmEmail: 'pm@example.com', estName: 'Est Demo', estEmail: 'est@example.com' }, bidForm: [{ item: 'Tear off', unit: 'SQ', trade: 'Roofing' }], title: 'NOT TAKEN' };
const POST = { op: 'postjob', jobId: '', pid: '', leadId: 'L9', title: 'Sample Warehouse — roof', address: '9 Sample Way, Memphis, TN', visibility: 'private', trades: ['Roofing'], due: '2026-12-22', dueTime: '14:00', scope: 'Re-roof 12,000 SF.', links: [], files: [], details: DET };
let r = await H.postjob(ADMIN, POST);
const j = r.jobId && ROWS.get('jobs/' + r.jobId).data;
ok('A1 postjob saves the form\'s details (questions due, site walk, requirements, contacts, notes, bid form) — the title stays the posted one', r.ok && r.created && !r.detailsError && j.questionsDue === '2026-12-20' && j.siteWalk.date === '2026-12-15' && j.siteWalk.mandatory === true
  && j.requirements.bond === true && j.requirements.coiGl === '$1M/$2M' && j.contacts.estName === 'Est Demo' && j.internalNotes.length > 5 && j.bidForm.length === 1 && j.title === 'Sample Warehouse — roof' && j.crmLeadId === 'L9', { r, j });
ok('A1 a new job has nobody to tell yet (no sub update notice)', !r.notice || r.notice.status === 'nobody' || r.notice.status === 'not posted', r.notice);
const pv = await H.postedView(ADMIN, r.jobId);
ok('A2 the posted view (staff) gives the details back to the form', pv.ok && pv.job.questionsDue === '2026-12-20' && pv.job.siteWalk.location === 'Front gate' && pv.job.requirements.bond === true && pv.job.contacts.pmName === 'PM Demo' && /staff only/.test(pv.job.internalNotes), pv.job);
const r2 = await H.postjob(ADMIN, Object.assign({}, POST, { jobId: r.jobId, details: { questionsDue: '2026-12-19' } }));
const j2 = ROWS.get('jobs/' + r.jobId).data;
ok('A2 a second post changes only what was sent (the rest stays)', r2.ok && !r2.created && j2.questionsDue === '2026-12-19' && j2.siteWalk.date === '2026-12-15' && j2.requirements.bond === true && arr(r2.details).length === 1, r2);
function arr(v){ return Array.isArray(v) ? v : []; }
const bad = await H.postjob(ADMIN, Object.assign({}, POST, { jobId: r.jobId, details: { siteWalk: { date: 'not a day' }, projectType: 'spaceship' } }));
ok('A2 junk in the details is cleaned, never saved as is', bad.ok && !ROWS.get('jobs/' + r.jobId).data.siteWalk.date && !ROWS.get('jobs/' + r.jobId).data.projectType, ROWS.get('jobs/' + r.jobId).data.siteWalk);
const sv = SP.subJobView(Object.assign({}, ROWS.get('jobs/' + r.jobId).data, { ourDue: '2026-12-23', siteWalk: { date: '2026-12-15', rsvp: ['Staff One'] } }), ['Roofing']);
const svs = JSON.stringify(sv);
ok('A3 a sub\'s view: no internal notes, no our-due date, no owner / GC (not ticked), no RSVP list, no price or customer fields', !('internalNotes' in sv) && !('ourDue' in sv) && !('ownerGc' in sv) && !/rsvp/i.test(svs) && !/price target|\$\s?\d{2,}[,\d]*\.\d{2}|clientPhone|customerName|clientEmail/i.test(svs), sv);

/* ════ B. the CRM ════ */
const { computer, signIn, sleep, cset, cget, resetCloud } = await import('/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs');
const shot = async (A, name) => { if (SHOTS) await A.page().screenshot({ path: SHOTS + '/' + name + '.png', fullPage: false }); };
const ADM = 'ngray@grayco-cs.com';
const at = new Date(Date.now() - 2 * 864e5).toISOString(), due = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10), walk = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
resetCloud();
cset('users', [{ id: 'u1', name: 'Owner Demo', email: ADM, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Est Demo', email: 'sbiffle@grayco-cs.com', role: 'Estimator', phone: '(901) 555-0101', active: true },
  { id: 'u3', name: 'PM Demo', email: 'pm@example.com', role: 'Project Manager', phone: '(901) 555-0102', active: true },
  { id: 'u4', name: 'Office Demo', email: 'office@grayco-cs.com', role: 'Office', active: true }]);
cset('leads', [{ id: 'L1', name: 'Sample Clinic Bid', title: 'Sample Clinic Bid', type: 'Commercial', stage: 'New Lead', address: '100 Sample St', city: 'Memphis', state: 'TN', desc: 'Interior remodel of a 3,000 SF clinic.', bidDue: due + 'T14:00',
  hold: { field: 'estimator', name: 'Est Demo', email: 'sbiffle@grayco-cs.com', label: 'Suggested', state: '', until: new Date(Date.now() + 3600e3).toISOString() }, walkthroughDate: walk, bondRequired: true, createdAt: at, updatedAt: at, clientPhone: '(901) 555-0199' },
  { id: 'L2', name: 'Sample Depot Bid', title: 'Sample Depot Bid', type: 'Commercial', stage: 'New Lead', address: '7 Sample Rd', city: 'Memphis', state: 'TN', desc: 'Re-roof a depot.', estimator: 'Est Demo', createdAt: at, updatedAt: at },
  { id: 'L3', name: 'Sample Annex Bid', title: 'Sample Annex Bid', type: 'Commercial', stage: 'New Lead', address: '9 Sample Rd', city: 'Memphis', state: 'TN', estimator: 'Est Demo', createdAt: at, updatedAt: at,
    pmPending: { name: 'PM Demo', email: 'pm@example.com', by: 'Est Demo', byEmail: 'sbiffle@grayco-cs.com', byRole: 'Estimator', at } }]);
cset('projects', []);
const JOBS = [], HUB = { posts: [], invites: [] }, INBOX = [];
const SUBS = [['Sample Drywall Co', 'Drywall'], ['Sample Wall Pros', 'Drywall'], ['Sample Paint Co', 'Paint'], ['Sample Coatings', 'Paint'], ['Sample Roofing', 'Roofing'], ['Sample Tile', 'Tile'], ['Sample Floors', 'Flooring'], ['Sample Electric', 'Electrical']]
  .map((x, i) => ({ email: 'sub' + (i + 1) + '@example.com', company: x[0], name: x[0], trades: [x[1]], invited: false }));
const route = async (c, who) => c.ctx.route('**/.netlify/functions/bid-hub*', async rt => {
  const u = new URL(rt.request().url()), q = u.searchParams, J = (b, code) => rt.fulfill({ status: code || 200, contentType: 'application/json', body: JSON.stringify(b) });
  if (rt.request().method() === 'POST') { const b = JSON.parse(rt.request().postData() || '{}');
    if (b.op === 'postjob') { HUB.posts.push(Object.assign({ who }, b)); const id = b.jobId || 'J_new' + HUB.posts.length; if (!JOBS.some(x => x.id === id)) JOBS.push({ id, title: b.title, status: 'open', visibility: b.visibility, due: b.due, invited: 0, bids: 0, plans: 0, crmLeadId: b.leadId, crmProjectId: b.pid, postedBy: who, trades: b.trades.join(', ') });
      return J({ ok: true, jobId: id, created: !b.jobId, visibility: b.visibility, files: 0, notCopied: [], details: Object.keys(b.details || {}) }); }
    if (b.op === 'invite') { HUB.invites.push(Object.assign({ who }, b)); if (!b.jobId) return J({ error: 'No such bid job.' }, 404);
      let t = b.all ? SUBS.filter(x => !x.invited && (!b.trades || b.trades.some(tr => x.trades.some(y => y.toLowerCase() === String(tr).toLowerCase())))).map(x => x.email) : (b.emails || []).filter(e => !SUBS.some(x => x.email === e && x.invited));
      t.forEach(e => { const x = SUBS.find(y => y.email === e); if (x) x.invited = true; else SUBS.push({ email: e, company: e, name: e, trades: [], invited: true }); });
      return J(t.length ? { ok: true, invited: t.length, mailed: t.length, to: t.length } : { ok: true, invited: 0, mailed: 0, skipped: 'everyone picked is already invited (or there was no one in those trades)' }); }
    return J({ ok: true }); }
  if (q.get('subs')) return J({ ok: true, subs: SUBS });
  if (q.get('lead')) { const lid = String(q.get('lead')).replace(/^crm:/, ''); const jj = JOBS.find(x => x.crmLeadId === lid); return J({ ok: true, bids: [], jobId: jj ? jj.id : '' }); }
  if (q.get('manage')) { const jj = JOBS.find(x => x.id === q.get('manage')) || {}; return J({ ok: true, job: Object.assign({ trades: [], links: [], tradeScopes: [] }, jj), invites: [], subs: [], bids: [], updates: [], addenda: [], plans: [], questions: [] }); }
  if (q.get('jobs')) return J({ ok: true, jobs: JOBS, me: { email: who, admin: true, canInvite: true, canPublic: true } });
  if (q.get('posted')) { const jj = JOBS.find(x => x.id === q.get('posted')); return jj ? J({ ok: true, job: Object.assign({ trades: [], links: [], crmFileRefs: [] }, jj, { trades: String(jj.trades || '').split(', ').filter(Boolean) }) }) : J({ ok: false, error: 'no' }, 404); }
  return J({ ok: true, subs: [], bids: [] });
});
const wait = async (c, f, arg, ms = 20000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await c.ev(f, arg).catch(() => null); if (v) return v; await sleep(300); } return v; };
const A = await computer(ADM, { build: BUILD, viewport: { width: 1280, height: 900 } });
await route(A, ADM);
const inbox = (c, who) => c.ctx.route('**/.netlify/functions/bid-inbox*', rt => { const u = new URL(rt.request().url()); let b = null; try { b = JSON.parse(rt.request().postData() || 'null'); } catch (e) {}
  if (u.searchParams.get('notify')) INBOX.push({ who, lead: b && (b.lead || (b.body && b.body.lead)) });   /* the lead-assigned notice (its text) — answered here, nobody is texted */
  return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, items: [], sent: false }) }); });
await inbox(A, ADM);
await signIn(A, ADM, 15000); await wait(A, () => !!window._gcBidPost && !!window._gcNewBidJob && !!window._gcLeadsHub, null, 90000); await sleep(2000);
ok('B0 the form part is loaded (window._gcPortForm) and 📢 Put on bid portal can use it', await A.ev(() => !!window._gcPortForm && !!window._gcBidPost && !!window._gcBidPost.ctx));

/* the form part's fields, as one list per host */
const pfFields = sel => A.ev(s => { const r = document.querySelector(s + ' [data-pf-root]'); return r ? { f: [...r.querySelectorAll('[data-pf]')].map(x => x.getAttribute('data-pf')).filter((x, i, a) => a.indexOf(x) === i).sort(), tabs: [...r.querySelectorAll('[data-pf-tab]')].map(b => b.textContent) } : null; }, sel);

/* B1 📢 Put on bid portal for the lead (what ✅ Approvals → ✏️ Open lead → 📢 opens) */
await A.ev(() => window._gcBidPost.open({ leadId: 'L1' }));
await wait(A, () => document.querySelector('#gcbp-modal [data-pf-root]'));
const f1 = await pfFields('#gcbp-modal');
const pre = await A.ev(() => ({ est: document.getElementById('gcpf-est').value, pm: document.getElementById('gcpf-pm').value, walk: document.getElementById('gcpf-walkd').value, ourDue: document.getElementById('gcpf-ourdue').value,
  bond: document.querySelector('#gcbp-modal [data-pf="rq_bond"]').checked, estOpts: [...document.querySelectorAll('#gcpf-est option')].map(o => o.value).filter(Boolean), pmOpts: [...document.querySelectorAll('#gcpf-pm option')].map(o => o.value).filter(Boolean),
  req: [...document.querySelectorAll('#gcbp-modal .gcpf-req')].length, head: document.querySelector('#gcbp-modal .box').textContent }));
ok('B1 the lead\'s sheet has the form part: 👷 People · ⏰ Dates · 📋 Job · ✅ Requirements · 🔒 Staff notes', f1 && f1.tabs.length === 5 && ['est', 'pm', 'questionsDue', 'walkDate', 'walkLocation', 'startDate', 'projectType', 'ownerGc', 'bidInstructions', 'rq_bond', 'coiGl', 'alternates', 'unitPrices', 'bidForm', 'internalNotes', 'ourDue'].every(k => f1.f.includes(k)), f1);
ok('B1 Estimator prefilled from the lead\'s hold (Est Demo); the site walk, our due date and bond from the lead', pre.est === 'Est Demo' && pre.walk === walk && pre.ourDue === due && pre.bond === true, pre);
ok('B1 an Owner can pick anyone (both lists hold every staff member)', ['Est Demo', 'PM Demo', 'Office Demo', 'Owner Demo'].every(n => pre.estOpts.includes(n) && pre.pmOpts.includes(n)), pre);
ok('B1 required fields are marked (*) and the sheet still says subs never see prices or the customer\'s details', pre.req >= 3 && /never prices, never the customer/.test(pre.head), pre.req);
await shot(A, '01_put_on_portal_people');

/* B2 public without a due date → stopped inline; a site walk time with no date → stopped inline on its tab */
await A.ev(() => { document.querySelector('#gcbp-modal input[name="gcbp-vis"][value="public"]').click(); [...document.querySelectorAll('#gcbp-modal [data-bp="trade"]')].filter(b => /^(Drywall|Paint)$/.test(b.textContent)).forEach(b => b.click()); document.getElementById('gcbp-due').value = ''; });
await A.ev(() => document.querySelector('#gcbp-modal [data-bp="post"]').click()); await sleep(300);
const e1 = await A.ev(() => document.querySelector('#gcbp-modal [data-bp-err]').textContent);
ok('B2 a 🌐 public job without a due date is stopped inline (nothing posted, no popup)', /public job needs a bid due date/.test(e1) && HUB.posts.length === 0 && !A.dialogs.length, { e1, d: A.dialogs });
await A.ev(d => { document.getElementById('gcbp-due').value = d; document.querySelector('#gcbp-modal [data-pf-tab="dates"]').click(); const w = document.getElementById('gcpf-walkd'); w.value = ''; w.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('gcpf-walkt').value = '09:00'; }, due);
await A.ev(() => document.querySelector('#gcbp-modal [data-bp="post"]').click()); await sleep(300);
const e2 = await A.ev(() => ({ t: document.querySelector('#gcbp-modal [data-bp-err]').textContent, tab: document.querySelector('#gcbp-modal [data-pf-pane="dates"]').classList.contains('on'), inv: document.getElementById('gcpf-walkd').getAttribute('aria-invalid') }));
ok('B2 a site walk time with no date → an inline message, the ⏰ Dates tab open, the box marked', /site walk date/.test(e2.t) && e2.tab && e2.inv === 'true' && HUB.posts.length === 0 && !A.dialogs.length, e2);

/* B3 pick the PM, fill the rest, post */
await A.ev(w => { const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); };
  set('gcpf-walkd', w); set('gcpf-walkl', 'Front entrance'); document.querySelector('#gcbp-modal [data-pf-tab="people"]').click(); set('gcpf-pm', 'PM Demo');
  document.querySelector('#gcbp-modal [data-pf-tab="req"]').click(); const c = document.querySelector('#gcbp-modal [data-pf="rq_coi"]'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); set('gcpf-coiGl', '$1M/$2M');
  document.querySelector('#gcbp-modal [data-pf-tab="staff"]').click(); set('gcpf-notes', 'Staff only: check the owner\'s schedule.'); }, walk);
await shot(A, '02_put_on_portal_staffnotes');
await A.ev(() => document.querySelector('#gcbp-modal [data-bp="post"]').click());
await wait(A, () => !document.getElementById('gcbp-modal'));
const p1 = HUB.posts[0] || {}, d1 = p1.details || {};
ok('B3 📢 posts with the details: site walk, COI, internal notes, contacts (Est Demo + PM Demo, staff phones)', p1.op === 'postjob' && p1.leadId === 'L1' && p1.visibility === 'public' && d1.siteWalk && d1.siteWalk.date === walk && d1.siteWalk.location === 'Front entrance'
  && d1.requirements && d1.requirements.coi === true && d1.requirements.bond === true && d1.requirements.coiGl === '$1M/$2M' && /owner's schedule/.test(d1.internalNotes) && d1.contacts && d1.contacts.estName === 'Est Demo' && d1.contacts.pmName === 'PM Demo' && d1.contacts.pmPhone === '(901) 555-0102'
  && p1.ourDue === due && p1.pmName === 'PM Demo' && p1.pmEmail === 'pm@example.com', p1);
ok('B3 the post carries no customer details (the lead\'s phone is not in it)', !/555-0199/.test(JSON.stringify(p1)), p1);
const saved = await wait(A, () => { const l = (window._gcLeadsHubKit && window._gcLeadsHubKit.all ? window._gcLeadsHubKit.all() : (window._crm || {}).leads || []).find(x => x && x.id === 'L1'); return l && l.estimator === 'Est Demo' && l.pm === 'PM Demo' ? { est: l.estimator, pm: l.pm, by: l.assignedBy, act: (l.activity || []).map(a => a.text) } : null; }, null, 15000);
ok('B4 the estimator AND the PM are saved on the lead (the normal assign: its activity line)', !!saved && saved.act.some(t => /Assigned to (Est|PM) Demo/.test(t)), saved);
await A.ev(() => window._setView('leads'));
await wait(A, () => document.querySelector('#gc-leads-hub [data-gcl-v="list"]'), null, 60000);
await A.ev(() => document.querySelector('#gc-leads-hub [data-gcl-v="list"]').click()); await sleep(900);
const row = await wait(A, () => { const r = document.querySelector('#gc-leads-hub tr[data-gcl-id="L1"]'); return r ? r.textContent.replace(/\s+/g, ' ') : null; });
ok('B4 the Leads table\'s Assigned cell shows them: PM Demo and 📐 Estimator: Est Demo', !!row && /PM Demo/.test(row) && /Est Demo/.test(row), row);
ok('B4 an Owner\'s own PM pick is assigned at once (no approval waiting) and the assignment notice went out', await A.ev(() => { const l = window._gcLeadsHubKit.all().find(x => x.id === 'L1'); return !!l && !l.pmPending && l.pm === 'PM Demo'; }) && INBOX.some(x => x.lead && x.lead.id === 'L1'), INBOX.map(x => x.lead && x.lead.id));
await shot(A, '03_leads_table_assigned');

/* B5 🏗 Bid portal → ＋ New bid job: the same form part */
await A.ev(e => { try { localStorage.setItem('gc_bp_mode:' + e, 'crm'); } catch (x) {} window._setView('bidportal'); }, ADM);
await wait(A, () => document.querySelector('#gc-sys-bp [data-nb-open]'), null, 30000);
await A.ev(() => window._gcNewBidJob.open());
await wait(A, () => document.querySelector('#gcnb [data-pf-root]'));
const f2 = await pfFields('#gcnb');
const same = f1 && f2 && JSON.stringify(f1.tabs) === JSON.stringify(f2.tabs) && JSON.stringify(f1.f) === JSON.stringify(f2.f.filter(k => k !== 'specs'));
const specsBoth = await A.ev(() => !!document.querySelector('#gcnb [data-pf="specs"]'));
ok('B5 ＋ New bid job shows the same tabs and the same fields (its specs box is in the form part; 📢 has its own)', same && specsBoth, { a: f1, b: f2 });
await A.ev(() => { document.querySelector('#gcnb [data-nb="title"]').value = 'Sample Storage — paint'; [...document.querySelectorAll('#gcnb [data-nb-a="trade"]')].find(b => b.textContent === 'Paint').click(); document.querySelector('#gcnb input[name="gcnb-vis"][value="public"]').click(); });
await A.ev(() => document.querySelector('#gcnb [data-nb-a="save"]').click()); await sleep(300);
ok('B5 the same check there: 🌐 public with no due date is stopped inline', /public job needs a bid due date/.test(await A.ev(() => document.querySelector('#gcnb [data-nb-err]').textContent)) && HUB.posts.length === 1 && !A.dialogs.length);
await A.ev(d => { document.querySelector('#gcnb [data-nb="due"]').value = d; const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }; set('gcpf-est', 'Est Demo'); set('gcpf-qdue', d); set('gcpf-specs', 'Two coats, low-VOC.'); }, due);
await shot(A, '04_new_bid_job_same_form');
await A.ev(() => document.querySelector('#gcnb [data-nb-a="save"]').click());
await wait(A, () => HUB.posts.length === 2 ? true : null, null, 8000).catch(() => null);
await sleep(800);
const p2 = HUB.posts[1] || {};
ok('B5 ＋ New bid job posts the same details (questions due, contacts) and its specs', p2.op === 'postjob' && p2.details && p2.details.questionsDue === due && p2.details.contacts && p2.details.contacts.estName === 'Est Demo' && p2.specs === 'Two coats, low-VOC.', p2);

/* B6 the Lead Inbox's "Publish to bid portal" opens the same form */
const li = await A.ev(() => typeof window._gcLeadInbox === 'object');
await A.ev(() => window._gcBidPost.close());
const src = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
ok('B6 the Lead Inbox\'s "Publish to bid portal" opens the same 📢 form (with its draft bid job)', li && /if \(a === 'publish'\) \{ var lP = findLead\(id\);[^\n]*window\._gcBidPost\.open\(\{ leadId: lP\.id, jobId:/.test(src));
const bpSrc = src.slice(src.indexOf('<script id="gc-patch-bidpost">'), src.indexOf('</script>', src.indexOf('<script id="gc-patch-bidpost">')));
ok('B6 "Take off bid portal" asks inline — no confirm() left in the 📢 sheet', bpSrc.length > 1000 && !/W\.confirm\('Take/.test(bpSrc) && /Tap again to take it off/.test(bpSrc));

/* C. ✉️ Invite subs (owner 12/8 "invited isn't working") — every button, with window.confirm stuck on "no" (what the owner's computer had) */
const invOpen = async (from) => {
  if (from === 'bidportal') { await A.ev(e => { try { localStorage.setItem('gc_bp_mode:' + e, 'crm'); } catch (x) {} window._setView('bidportal'); }, ADM); await wait(A, () => { const m = document.getElementById('gc-sys-bp-mount'); return !!(m && m.__sys); }, null, 30000);
    await A.ev(() => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('data-sys', 'invite'); b.setAttribute('data-job', 'J_new1'); b.setAttribute('data-title', 'Sample Clinic Bid'); document.getElementById('gc-sys-bp-mount').appendChild(b); b.click(); b.remove(); }); }
  else { /* ✅ Approvals → ✏️ Open lead opens the lead drawer; its 🏗 Sub bid portal block has ✉️ Invite subs */
    await A.ev(() => { window._setView('leads'); }); await sleep(800); await A.ev(() => window._gcLeadsHub.open('L1'));
    const b = await wait(A, () => !!document.querySelector('#gc-sys-lsb [data-sys="invite"]'), null, 30000);
    if (!b) return false; await A.ev(() => document.querySelector('#gc-sys-lsb [data-sys="invite"]').click()); }
  return !!(await wait(A, () => document.querySelectorAll('#gcsys-modal [data-sys="pick"]').length >= 4, null, 20000));
};
const msg = () => A.ev(() => (document.querySelector('#gcsys-modal [data-sys-invmsg]') || {}).textContent || '');
await A.ev(() => { window.__realConfirm = window.confirm; window.confirm = function(){ return false; }; });
let opened = await invOpen('approvals');
ok('C1 from the lead (✅ Approvals → Open lead → ✉️ Invite subs) the picker opens, on top of everything', opened && await A.ev(() => +getComputedStyle(document.getElementById('gcsys-modal')).zIndex >= 100400), opened);
await A.ev(() => document.querySelector('#gcsys-modal [data-sys="pick"][data-e="sub1@example.com"]').click());
await A.ev(() => document.querySelector('#gcsys-modal [data-sys="send"]').click()); await sleep(300);
const ask1 = await A.ev(() => (document.querySelector('#gcsys-modal [data-sys-invask]') || {}).textContent || '');
ok('C1 "✉️ Invite 1 picked" asks inline (Send / Cancel) — nothing sent yet, no popup', /Send 1 invite e-mail/.test(ask1) && HUB.invites.length === 0 && !A.dialogs.length, ask1);
await A.ev(() => document.querySelector('#gcsys-modal [data-sys="invgo"]').click());
await wait(A, () => /e-mailed/.test((document.querySelector('#gcsys-modal [data-sys-invmsg]') || {}).textContent || ''), null, 10000);
const m1 = await msg(), mk1 = await wait(A, () => { const x = document.querySelector('#gcsys-modal [data-sys="pick"][data-e="sub1@example.com"]'); return x && x.disabled && /Invited/.test(x.closest('label').textContent); }, null, 8000);
ok('C1 Send → bid-hub invite (job, that sub) → "✉️ 1 sub e-mailed" on the picker; the sub is marked Invited', HUB.invites.length === 1 && HUB.invites[0].jobId === 'J_new1' && HUB.invites[0].emails.join() === 'sub1@example.com' && /✉️ 1 sub e-mailed/.test(m1) && !!mk1, { inv: HUB.invites, m1 });
await A.ev(() => { document.querySelector('#gcsys-modal [data-sys-paste]').value = 'new.sub@example.com'; document.querySelector('#gcsys-modal [data-sys="send"]').click(); }); await sleep(250);
ok('C2 pasted e-mails ask inline too ("(1 pasted)")', /\(1 pasted\)/.test(await A.ev(() => document.querySelector('#gcsys-modal [data-sys-invask]').textContent)) && HUB.invites.length === 1);
await A.ev(() => document.querySelector('#gcsys-modal [data-sys="invgo"]').click());
await wait(A, () => HUB.invites.length === 2 ? true : null, null, 8000); await sleep(600);
ok('C2 the pasted sub is invited and the result shows', HUB.invites[1] && HUB.invites[1].emails.includes('new.sub@example.com') && /✉️ 1 sub e-mailed/.test(await msg()), HUB.invites[1]);
await A.ev(() => document.querySelector('#gcsys-modal [data-sys="close"]').click());
opened = await invOpen('bidportal');
ok('C3 from 🏗 Bid portal the same picker opens', opened);
for (let i = 0; i < 6; i++) { const ch = await A.ev(() => { const bs = [...document.querySelectorAll('#gcsys-modal [data-sys="trade"]')]; const bad = bs.find(b => b.classList.contains('on') !== /drywall/i.test(b.textContent)); if (bad) { bad.click(); return true; } return false; }); if (!ch) break; await sleep(200); }
await A.ev(() => document.querySelector('#gcsys-modal [data-sys="sendtrades"]').click()); await sleep(200);
const ask3 = await A.ev(() => document.querySelector('#gcsys-modal [data-sys-invask]').textContent);
await A.ev(() => document.querySelector('#gcsys-modal [data-sys="invno"]').click()); await sleep(200);
ok('C3 "Invite all subs in these trades" asks inline with the count; Cancel sends nothing', /Send 1 invite e-mail /.test(ask3) && /drywall/i.test(ask3) && HUB.invites.length === 2 && !(await A.ev(() => document.querySelector('#gcsys-modal [data-sys="invgo"]'))), ask3);
await A.ev(() => document.querySelector('#gcsys-modal [data-sys="sendtrades"]').click()); await sleep(200);
await A.ev(() => document.querySelector('#gcsys-modal [data-sys="invgo"]').click());
await wait(A, () => HUB.invites.length === 3 ? true : null, null, 8000); await sleep(600);
ok('C3 Send → all the Drywall subs not invited yet (sub 1 already was) → "✉️ 1 sub e-mailed"', HUB.invites[2] && HUB.invites[2].all === true && HUB.invites[2].trades.join() === 'drywall' && /✉️ 1 sub e-mailed/.test(await msg()), { b: HUB.invites[2], m: await msg() });
await A.ev(() => document.querySelector('#gcsys-modal [data-sys="sendtrades"]').click()); await sleep(200); await A.ev(() => document.querySelector('#gcsys-modal [data-sys="invgo"]').click()); await sleep(900);
ok('C3 again → the server\'s reason shows inline ("Nobody new to invite — everyone picked is already invited …")', /Nobody new to invite — everyone picked/.test(await msg()), await msg());
await A.ev(() => document.querySelector('#gcsys-modal [data-sys="close"]').click());
await A.ev(() => { window.confirm = window.__realConfirm; });
ok('C no popups while inviting', !A.dialogs.length, A.dialogs);

/* D. owner 12/8: "Estimator can select which PM, but then that goes to approval for admin [Owners], then it will get sent to PM" */
const E = await computer('sbiffle@grayco-cs.com', { build: BUILD, viewport: { width: 1280, height: 900 } });
await route(E, 'sbiffle@grayco-cs.com'); await inbox(E, 'sbiffle@grayco-cs.com');
await signIn(E, 'sbiffle@grayco-cs.com', 15000); await wait(E, () => !!window._gcBidPost && !!window._gcLeadsHub && !!window._gcPortForm, null, 90000); await sleep(2000);
await wait(E, () => { if (!document.querySelector('#gcbp-modal [data-pf-root]') && !document.getElementById('gcbp-modal')) window._gcBidPost.open({ leadId: 'L2' }); return document.querySelector('#gcbp-modal [data-pf-root]'); }, null, 60000);
const en = await E.ev(() => ({ note: !!document.querySelector('#gcbp-modal [data-pf-pmnote]'), dis: document.getElementById('gcpf-pm').disabled, opts: [...document.querySelectorAll('#gcpf-pm option')].map(o => o.value).filter(Boolean) }));
ok('D1 the estimator can pick the PM (the PM list), told it goes to an Owner first', en.note && !en.dis && en.opts.includes('PM Demo'), en);
const inb0 = INBOX.length;
await E.ev(() => { const p = document.getElementById('gcpf-pm'); p.value = 'PM Demo'; p.dispatchEvent(new Event('change', { bubbles: true })); [...document.querySelectorAll('#gcbp-modal [data-bp="trade"]')].find(b => b.textContent === 'Shingle roofing').click();   /* patch SITETRADES */ document.querySelector('#gcbp-modal [data-bp="post"]').click(); });
await wait(E, () => !document.getElementById('gcbp-modal'), null, 10000);
const pend = await wait(E, () => { const l = ((window._gcLeadsHubKit && window._gcLeadsHubKit.all().find(x => x.id === 'L2')) || ((window._crm || {}).leads || []).find(x => x.id === 'L2')); return l && l.pmPending ? { pm: l.pm || '', pend: l.pmPending.name, by: l.pmPending.by, act: (l.activity || []).map(a => a.text) } : null; }, null, 10000);
const pE = HUB.posts[HUB.posts.length - 1] || {};
ok('D1 estimator\'s pick → PM: PM Demo waiting for Owner approval (pending, the real PM field stays empty)', !!pend && pend.pend === 'PM Demo' && !pend.pm && pend.by === 'Est Demo' && pend.act.some(t => /waiting for Owner approval/.test(t)), pend);
ok('D1 no PM text / notice yet, and subs are not shown that PM', !INBOX.slice(inb0).some(x => x.lead && x.lead.pm === 'PM Demo') && pE.leadId === 'L2' && pE.pmName !== 'PM Demo' && !(pE.details && pE.details.contacts && pE.details.contacts.pmName === 'PM Demo'), { inbox: INBOX.slice(inb0), pm: pE.pmName, c: pE.details && pE.details.contacts });
await E.ev(() => { window._setView('leads'); }); await sleep(1500);
await wait(E, () => document.querySelector('#gc-leads-hub [data-gcl-v="list"]'), null, 30000); await E.ev(() => document.querySelector('#gc-leads-hub [data-gcl-v="list"]').click()); await sleep(900);
const er = await wait(E, () => { const r = document.querySelector('#gc-leads-hub tr[data-gcl-id="L2"]'); return r ? r.textContent.replace(/\s+/g, ' ') : null; });
ok('D1 the Leads table says "⏳ PM: PM Demo — waiting for Owner approval"', /PM: PM Demo — waiting for Owner approval/.test(er || ''), er);
await shot(E, '06_estimator_pm_pending');
await wait(E, () => true, null, 100); await sleep(2500);   /* the lead list reaches the shared store */
const cl = (cget('leads') || []).find(x => x.id === 'L2');
const O = await computer(ADM, { build: BUILD, viewport: { width: 1280, height: 900 } });
await route(O, ADM); await inbox(O, ADM);
await signIn(O, ADM, 15000); await wait(O, () => !!window._gcPortForm && !!(window._crm && (window._crm.leads || []).some(x => x.id === 'L2' && x.pmPending)), null, 90000); await sleep(1500);
const rows = await O.ev(() => window._gcPortForm.rows({ kind: 'admin' }, Date.now()).map(r => ({ key: r.key, t: r.title, a: r.approve && r.approve.l, e: r.edit && r.edit.l, d: r.doc && r.doc.l })));
ok('D2 the Owner\'s ✅ Approvals: "Estimator Est Demo picked PM Demo as PM for Sample Depot Bid" — Approve / Pick another / Decline', !!cl && rows.some(r => r.key === 'pmpick:L:L2' && /Estimator Est Demo picked PM Demo as PM for Sample Depot Bid/.test(r.t) && r.a === '✅ Approve' && r.e === '👤 Pick another' && r.d === '✕ Decline'), { rows, cl: !!cl });
ok('D2 the row is in the Approvals list itself (window._gcApxExtra)', await O.ev(() => (window._gcApxExtra || []).some(f => { try { return f({ kind: 'admin' }, Date.now()).some(r => r.key === 'pmpick:L:L2'); } catch (e) { return false; } })));
const inb1 = INBOX.length;
await O.ev(() => window._gcPortForm.rows({ kind: 'admin' }, Date.now()).find(r => r.key === 'pmpick:L:L2').approve.f());
const ap = await wait(O, () => { const l = ((window._gcLeadsHubKit && window._gcLeadsHubKit.all().find(x => x.id === 'L2')) || ((window._crm || {}).leads || []).find(x => x.id === 'L2')); return l && l.pm === 'PM Demo' && !l.pmPending ? { pm: l.pm, est: l.estimator, act: (l.activity || []).map(a => a.text) } : null; }, null, 10000);
await sleep(1500);
ok('D3 Owner approves → the real PM is set through the normal assign (its notice / text to the PM), logged, the approval closes', !!ap && ap.est === 'Est Demo' && ap.act.some(t => /PM approved: PM Demo/.test(t)) && INBOX.slice(inb1).some(x => x.lead && x.lead.id === 'L2' && x.lead.pm === 'PM Demo')
  && !(await O.ev(() => window._gcPortForm.rows({ kind: 'admin' }, Date.now()).some(r => r.key === 'pmpick:L:L2'))), { ap, inbox: INBOX.slice(inb1).map(x => x.lead && [x.lead.id, x.lead.pm]) });
await O.ev(() => window._gcPortForm.rows({ kind: 'admin' }, Date.now()).find(r => r.key === 'pmpick:L:L3').doc.f());
const dc = await wait(O, () => { const l = ((window._gcLeadsHubKit && window._gcLeadsHubKit.all().find(x => x.id === 'L3')) || ((window._crm || {}).leads || []).find(x => x.id === 'L3')); return l && !l.pmPending && l.pmDeclined ? { pm: l.pm || '', d: l.pmDeclined } : null; }, null, 10000);
ok('D4 Decline → the pick is cleared (no PM), kept as declined, the estimator told in the app', !!dc && !dc.pm && dc.d.name === 'PM Demo' && dc.d.pickedBy === 'Est Demo' && await O.ev(() => window._gcPortForm.log().some(x => x.declined === 'L:L3')), dc);
ok('D no page errors / popups (estimator, Owner)', !E.errs.length && !O.errs.length && !E.dialogs.length && !O.dialogs.length, { e: E.errs.slice(0, 3), o: O.errs.slice(0, 3) });
await E.close(); await O.close();

/* B7 phone width: the form part fits, no side scroll */
const M = await computer(ADM, { build: BUILD, mobile: true });
await route(M, ADM);
await M.ctx.route('**/.netlify/functions/bid-inbox*', rt => rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, items: [] }) }));
await signIn(M, ADM, 15000); await wait(M, () => !!window._gcBidPost, null, 90000); await sleep(1500);
await M.ev(() => window._gcBidPost.open({ leadId: 'L1' }));
await wait(M, () => document.querySelector('#gcbp-modal [data-pf-root]'));
await M.ev(() => document.querySelector('#gcbp-modal [data-pf-tab="req"]').click());
const ph = await M.ev(() => { const r = document.querySelector('#gcbp-modal [data-pf-root]'), b = document.querySelector('#gcbp-modal .box'); return { rw: r.getBoundingClientRect().right, bw: b.getBoundingClientRect().right, sw: document.documentElement.scrollWidth, vw: window.innerWidth, over: [...r.querySelectorAll('input,select,textarea')].filter(x => x.offsetParent && x.getBoundingClientRect().right > b.getBoundingClientRect().right + 1).length }; });
ok('B7 phone width: the form part fits the sheet, nothing sticks out, no side scroll', ph.rw <= ph.bw + 1 && ph.over === 0 && ph.sw <= ph.vw + 1, ph);
await shot(M, '05_phone_requirements');
ok('no page errors / popups', !A.errs.length && !M.errs.length && !A.dialogs.length && !M.dialogs.length, { a: A.errs.slice(0, 4), m: M.errs.slice(0, 4), d: A.dialogs });
await M.close(); await A.close();
const n = R.filter(Boolean).length; console.log('PORTFORM ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
