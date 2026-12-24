/* patches MAINTTAB + MAINTPLUS — the server half of the 🛠 Maintenance tab, against an in-memory gc_kv (the real portal.js
   approvals, portal posts, To-Dos; Resend counted). node tools/tests/test_MAINTTAB_fn.mjs   (made-up people / jobs only)
     1. prospects + outreach → a maint_outreach item on ✅ Approvals (the office approves it); no text
     2. the plan builder (several services, frequency, add-on, tier, portfolio) → one quote → sign (Bronze by default,
        auto-renew only with a yes) → the year's visits on the MAINTENANCE SCHEDULE, not the job schedule
     3. a portfolio: 2 properties → 2 plans, 1 portfolio, one combined invoice
     4. a visit update → portal_post on ✅ Approvals → approved → in the portal; the next visit planned; a repair → a
        maint_repair quote with the tier discount
     5. 1 month ahead → the seller's To-Do + e-mail + the customer's reminder on ✅ Approvals; 14 days / due day To-Dos
     6. auto-renew: without a yes → no renewal invoice (a To-Do to ask); with a yes → the renewal invoice
     7. the ⭐ priority list (commercial plans automatically; winter snow) → ❄️ snow event To-Dos in order; an emergency lead
        from a priority customer's phone is marked ⭐ and goes first
     8. tiers (Bronze 0 / Silver 10 / Gold 20, Gold drawing note), pamphlets, letters, PM commission, the service area */
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FN = path.join(ROOT, 'netlify/functions');
/* ── a fake daytime clock (Date.now / new Date() / Date()): noon Central of today, running. The approvals / posts / e-mails here are
   customer-facing, so between 7 PM and 7 AM Central (_lib/custquiet.js) they are rightly held to 7 AM ("Already scheduled."); this
   test checks the daytime send, so it runs at noon whatever time the sweep starts (the quiet-hours hold is test_CUSTQUIET's). ── */
{
  const RD = globalThis.Date, real = RD.now();
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new RD(real));
  const hourC = ms => +new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour12: false, hour: '2-digit' }).format(new RD(ms)) % 24;
  const noon = [17, 18].map(h => RD.parse(day + 'T' + h + ':00:00Z')).find(ms => hourC(ms) === 12), OFF = Math.max(noon, RD.parse('2027-02-10T18:00:00Z')) - real;   /* NEWONLY: automatic messages start January 4, 2027: never earlier than this February day */
  function FD(...a){ if (!new.target) return new RD(FD.now()).toString(); return a.length ? new RD(...a) : new RD(FD.now()); }
  FD.prototype = RD.prototype; FD.now = () => RD.now() + OFF; FD.parse = RD.parse; FD.UTC = RD.UTC; globalThis.Date = FD;
}
let pass = 0, fail = 0;
function ok(name, cond, extra){ if (cond) { pass++; console.log('  ok  ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } }

const KV = {}, SENT = []; let tick = 0;
function res(status, body){ return { ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null }, arrayBuffer: async () => new ArrayBuffer(0) }; }
function row(key){ return KV[key] ? [{ key, value: KV[key].value, updated_at: KV[key].at }] : []; }
function put(key, v){ KV[key] = { value: typeof v === 'string' ? v : JSON.stringify(v), at: new Date(Date.now() + (++tick)).toISOString() }; }
function get(key){ const v = KV[key] && KV[key].value; try { return typeof v === 'string' ? JSON.parse(v) : v; } catch (e) { return v; } }
globalThis.fetch = async (url, o) => {
  url = String(url); o = o || {};
  if (/api\.resend\.com/.test(url)) { SENT.push(JSON.parse(o.body)); return res(200, { id: 'em_' + SENT.length }); }
  if (/\/storage\/v1\/object\//.test(url)) return res(200, { Key: 'crm-files/x.pdf' });
  if (/\/rest\/v1\/gc_kv/.test(url)) {
    if ((o.method || 'GET') === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => { KV[x.key] = { value: x.value, at: new Date(Date.now() + (++tick)).toISOString() }; }); return res(201, {}); }
    const eq = /key=eq\.([^&]+)/.exec(url), inn = /key=in\.\(([^)]*)\)/.exec(url);
    if (eq) return res(200, row(decodeURIComponent(eq[1])));
    if (inn) return res(200, decodeURIComponent(inn[1]).split(',').map(k => k.replace(/"/g, '')).flatMap(row));
    return res(200, []);
  }
  return res(200, []);
};
process.env.SUPABASE_URL = 'https://fake-mt.supabase.co'; process.env.SUPABASE_SERVICE_KEY = 'sb_secret_test_only'; process.env.RESEND_API_KEY = 're_test_only'; delete process.env.PORTAL_MAIL_OFF;
const USERS = [{ name: 'Pat Pm', email: 'pat.test@grayco-cs.com', role: 'Project Manager', active: true }, { name: 'Brittany Office', email: 'office@grayco-cs.com', role: 'Office Admin', active: true }, { name: 'Wes Admin', email: 'wes.test@grayco-cs.com', role: 'Admin', active: true }];
const PJ = [
  { id: 'H1', name: 'Henderson Roof', type: 'Residential', client: 'Ann Henderson', clientEmail: 'ann@example.test', clientPhone: '901-555-0101', address: '12 Oak St, Bartlett, TN 38134', pm: 'Pat Pm', insCarrier: 'State Farm' },
  { id: 'C1', name: 'Maintenance — Oak Plaza', type: 'Commercial', client: 'Oak Plaza LLC', clientEmail: 'fm@oakplaza.test', clientPhone: '(901) 555-0199', address: '400 Poplar Ave, Memphis, TN 38103', pm: 'Pat Pm' },
  { id: 'M1', name: 'Maintenance — Pine Apts A', type: 'Commercial', client: 'Pine PM Co', clientEmail: 'pm@pine.test', address: '10 Pine Rd, Southaven, MS 38671', pm: 'Pat Pm' },
  { id: 'M2', name: 'Maintenance — Pine Apts B', type: 'Commercial', client: 'Pine PM Co', clientEmail: 'pm@pine.test', address: '12 Pine Rd, Southaven, MS 38671', pm: 'Pat Pm' }];
put('users', USERS); put('projects', PJ); put('gc_automation_pause', { on: false }); put('gc_maint', []);
const portal = require(FN + '/portal.js'), C = portal._core;
const X = require(FN + '/portal-plus.js')._x9, M = require(FN + '/_lib/maint.js'), SCHED = require(FN + '/maint-scheduled.js');
const PM = { ok: true, email: 'pat.test@grayco-cs.com', name: 'Pat Pm' }, OFFICE = { ok: true, office: true, email: 'office@grayco-cs.com', name: 'Brittany Office' }, ADMIN = { ok: true, admin: true, email: 'wes.test@grayco-cs.com', name: 'Wes Admin', role: 'admin' };
const AQ = () => get(C.AQ_KEY) || [], TODO = () => get('gc_office_tasks') || [];
const act = (b, who) => X.staffAct(b, who || PM);
const ev = { headers: { 'x-nf-client-connection-ip': '1.2.3.4' } };
const P = id => PJ.find(p => p.id === id);
async function approve(id){ return C.approvalAction({ op: 'approve', id }, ADMIN); }

console.log('1. prospects + outreach');
let r = await act({ action: 'prospect-save', prospect: { company: 'Oak Plaza LLC', contact: 'Dana Facility', role: 'Facility manager', email: 'fm@oakplaza.test', phone: '901-555-0199', buildingType: 'Office', source: 'Commercial customer', nextAt: '2026-11-05', assigned: 'Pat Pm' }, log: 'Added' });
ok('a prospect is added (gc_maint_prospects)', r.status === 200 && (get('gc_maint_prospects') || []).length === 1 && r.out.prospect.stage === 'Prospect');
ok('its next follow-up is a To-Do', TODO().some(t => /^maint_fu_/.test(t.id) && /Follow up/.test(t.label)));
const prid = r.out.prospect.id;
r = await act({ action: 'outreach', prospectId: prid, template: 'free' });
const oq = AQ().find(a => a.kind === 'maint_outreach');
ok('✉ Offer free roof inspection → a maint_outreach e-mail draft on ✅ Approvals', r.status === 200 && oq && oq.to === 'fm@oakplaza.test' && /free/i.test(oq.subject) && oq.channel !== 'sms');
ok('the prospect moves to Contacted', get('gc_maint_prospects')[0].stage === 'Contacted');
ok('the office approves maint_outreach (office-kinds)', require(FN + '/_lib/office-kinds.js').isOfficeKind('maint_outreach') && require(FN + '/_lib/office-kinds.js').isOfficeKind('maint_repair') && require(FN + '/_lib/office-kinds.js').isOfficeKind('maint_reminder'));
r = await act({ action: 'outreach', prospectId: prid, template: 'plan' });
ok('the maintenance-plan template names HVAC and pressure washing as our services', /HVAC/.test(AQ().filter(a => a.kind === 'maint_outreach').pop().html) && /Pressure washing/i.test(AQ().filter(a => a.kind === 'maint_outreach').pop().html));

console.log('2. the plan builder → sign → the Maintenance Schedule');
r = await act({ action: 'tab' });
ok('the tab: plans list (residential + commercial), tiers Bronze 0 / Silver 10 / Gold 20, Gold drawing note', r.out.settings.plans.length >= 26 && r.out.settings.tiers.bronze.discount === 0 && r.out.settings.tiers.silver.discount === 10 && r.out.settings.tiers.gold.discount === 20 && /drawing/.test(r.out.settings.tiers.gold.note));
ok('HVAC → Rapid Air, pressure washing → Brenan Hart (subbed)', r.out.settings.plans.find(x => x.id === 'c_hvac').sub === 'Rapid Air' && r.out.settings.plans.find(x => x.id === 'c_wash').performer === 'sub' && r.out.settings.plans.find(x => x.id === 'c_wash').sub === 'Brenan Hart');
ok('a price is a placeholder until set ("set your price")', r.out.settings.plans.every(x => x.priceSet !== true));
r = await act({ action: 'plan-prices', prices: { c_roof: 1350 } }, OFFICE);
ok('the office sets a price → no longer a placeholder', r.status === 200 && r.out.settings.plans.find(x => x.id === 'c_roof').price === 1350 && r.out.settings.plans.find(x => x.id === 'c_roof').priceSet === true);
r = await act({ action: 'quote-many', pid: 'C1', tier: 'silver', items: [{ planId: 'c_roof', price: 1350, freq: 'twice', addOns: [{ id: 'infrared' }] }, { planId: 'c_wash', price: 1400, freq: 'quarterly', addOns: [{ id: 'graffiti' }] }], products: [{ id: 'kit_storm', qty: 2, price: 140 }, { id: 'kit_storm', qty: 7 }] });   /* patch PLANBUILDERFIX: staff prices only — a kit goes out at the price typed here or set by the office, never the sample price */
const bq = AQ().find(a => a.kind === 'maint_quote' && a.jobId === 'C1');
ok('send to sign: one maint_quote on ✅ Approvals with both services, the add-ons and the kit', r.status === 200 && bq && /Commercial Roof Maintenance/.test(bq.html) && /Infrared roof scan/.test(bq.html) && /Graffiti removal/.test(bq.html) && /Storm Prep Kit × 2 — \$280\.00/.test(bq.html), bq ? bq.html.slice(0, 600) : JSON.stringify(r.out));
ok('…a kit nobody priced is left out (the sample price never reaches a customer)', bq && (bq.html.match(/Storm Prep Kit/g) || []).length === 1 && !/× 7/.test(bq.html) && bq.meta.kits.length === 1);
ok('the Maintenance Agreement (DRAFT) goes with the sign request', bq && bq.attachments.some(a => a.kind === 'file' && /Agreement/.test(a.name)));
const roofC = get('gc_maint').find(c => c.pid === 'C1' && c.planId === 'c_roof'), washC = get('gc_maint').find(c => c.pid === 'C1' && c.planId === 'c_wash');
ok('the builder\'s frequency and tier are on the contracts; the sub is assigned', roofC.freq === 'twice' && washC.freq === 'quarterly' && washC.billsPerYear === 4 && roofC.tier === 'silver' && washC.performer === 'sub' && washC.sub === 'Brenan Hart');
const SCHED0 = JSON.stringify(get('schedule') || null);
let s1 = await X.sign(ev, {}, { contractId: roofC.id, name: 'Dana Facility', agree: true, strokes: [] }, await X.readAll(), P('C1'));
let s2 = await X.sign(ev, {}, { contractId: washC.id, name: 'Dana Facility', agree: true, autoRenew: true, strokes: [] }, await X.readAll(), P('C1'));
ok('both signed', s1.status === 200 && s2.status === 200, JSON.stringify([s1.out, s2.out]));
const roofS = get('gc_maint').find(c => c.id === roofC.id), washS = get('gc_maint').find(c => c.id === washC.id);
ok('auto-renew only with a yes (roof: no, wash: yes + date)', roofS.autoRenew === false && washS.autoRenew === true && !!washS.autoRenewAt);
ok('the tier stays as quoted (Silver); a plain plan starts at Bronze', roofS.tier === 'silver');
const V = get('gc_maint_visits') || [];
ok('the year\'s visits are on the MAINTENANCE SCHEDULE (2 roof + 4 washing)', V.filter(v => v.contractId === roofC.id).length === 2 && V.filter(v => v.contractId === washC.id).length === 4, V.length);
ok('…and NOT on the job schedule', JSON.stringify(get('schedule') || null) === SCHED0);
const wv = V.filter(v => v.contractId === washC.id).map(v => v.date).sort(), gaps = wv.slice(1).map((d, i) => Math.round((Date.parse(d) - Date.parse(wv[i])) / 864e5));
ok('next-visit math: quarterly visits ~3 months apart', gaps.every(g => g >= 89 && g <= 92), JSON.stringify(wv));

console.log('3. a portfolio: 2 properties → 2 plans, 1 contract view');
r = await act({ action: 'portfolio-save', portfolio: { name: 'Pine PM Co', contact: 'Lee Manager', email: 'pm@pine.test', combined: true, pids: ['M1', 'M2'] } });
const pfid = r.out.portfolio.id;
await act({ action: 'quote-many', pid: 'M1', portfolioId: pfid, items: [{ planId: 'c_gutter', price: 600 }] });
await act({ action: 'quote-many', pid: 'M2', portfolioId: pfid, items: [{ planId: 'c_gutter', price: 650 }] });
const pc = get('gc_maint').filter(c => c.portfolioId === pfid);
ok('2 plans, both in the one portfolio', pc.length === 2 && (get('gc_maint_portfolios') || []).length === 1 && get('gc_maint_portfolios')[0].pids.length === 2);
for (const c of pc) await X.sign(ev, {}, { contractId: c.id, name: 'Lee Manager', agree: true, strokes: [] }, await X.readAll(), P(c.pid));
const out3 = await SCHED._run(Date.now());
const comb = AQ().filter(a => a.kind === 'maint_invoice' && a.meta && a.meta.combined);
ok('one combined invoice for the portfolio (2 parts)', comb.length === 1 && comb[0].meta.parts.length === 2 && comb[0].to === 'pm@pine.test', JSON.stringify(out3));

console.log('4. a visit update → the portal; a repair → a quote with the tier discount');
const vbefore = (get('gc_maint_visits') || []).filter(v => v.contractId === roofC.id && v.status === 'planned').map(v => v.date).sort();
r = await act({ action: 'visit-post', contractId: roofC.id, text: 'Cleared 4 drains, resealed 2 curbs. Roof is in good shape.', repairs: [{ desc: 'Replace cracked pipe boot', price: 300 }] });
const post = AQ().find(a => a.id === r.out.postId), rep = AQ().find(a => a.id === r.out.repairId);
ok('the visit update is a portal_post on ✅ Approvals', post && post.kind === 'portal_post' && post.jobId === 'C1');
ok('the repair is a maint_repair quote on ✅ Approvals, Silver 10% off ($300 → $270)', rep && rep.kind === 'maint_repair' && /\$270\.00/.test(rep.html) && /10% off/.test(rep.html));
const vafter = (get('gc_maint_visits') || []).filter(v => v.contractId === roofC.id);
ok('the visit is done on the schedule; the plan\'s last visit is set', vafter.some(v => v.status === 'done' && /drains/.test(v.note)) && !!get('gc_maint').find(c => c.id === roofC.id).lastVisit);
/* patch CUSTHOME (owner: not finished yet): plans are Hidden company-wide until an admin turns the card On (custhome-core.js, def 'hidden') */
let vh0 = await X.view(await X.readAll(), P('C1'));
/* PLANADD (owner 12/22: "default off but we can add them in"): nothing is offered — only the plan we quoted / signed on this very job shows */
ok('GrayCo Care Hidden company-wide (the default) → nothing is offered on the portal; only the plans on this job show', vh0.ok && !(vh0.maint.plans || []).length && (vh0.maint.contracts || []).every(c => get('gc_maint').some(m => m.id === c.id && m.pid === 'C1')) && !(vh0.maint.alacarte || []).length, JSON.stringify(vh0.maint).slice(0, 300));
put('gc_portal_settings', { home: { plans: 'on' }, plans: true });   /* the admin turned it On */
let v0 = await X.view(await X.readAll(), P('C1')), rc0 = v0.maint.contracts.find(c => c.id === roofC.id);
/* owner 12/17 (patch APPRTRUST, autaiQueue clickBy): the PM's own visit post IS the approval — it is on the portal at once, marked with who
   posted it, and a second approve is refused; the priced repair quote still waits */
ok('the PM\'s own visit post goes to the portal at once (his click is the approval), once; the repair quote still waits', post.status === 'sent' && post.byClick && post.byClick.email === PM.email && rc0.visits.some(v => /drains/.test(v.note)) && rep.status === 'waiting' && rc0.repairs.length === 0
  && (get('gc_portal_auto_posts') || []).filter(p => p.pid === 'C1' && /drains/.test(p.text)).length === 1, JSON.stringify([post.status, post.byClick, rep.status]));
{ const q0 = get(C.AQ_KEY); put(C.AQ_KEY, q0.map(a => a.id === post.id ? Object.assign({}, a, { status: 'waiting' }) : a));   /* the same post, had it not been approved */
  const rw = (await X.view(await X.readAll(), P('C1'))).maint.contracts.find(c => c.id === roofC.id);
  ok('not approved yet → the portal shows no visit note and no repair', !rw.visits.some(v => v.note) && rw.repairs.length === 0); put(C.AQ_KEY, q0); }
const ap = await approve(post.id), ap2 = await approve(rep.id);
ok('approving the posted one again posts nothing twice; the repair is approved', ap.status !== 200 && /Already sent/.test(ap.out.error) && ap2.status === 200 && (get('gc_portal_auto_posts') || []).filter(p => p.pid === 'C1' && /drains/.test(p.text)).length === 1, JSON.stringify([ap.out, ap2.out]).slice(0, 300));
v0 = await X.view(await X.readAll(), P('C1')); rc0 = v0.maint.contracts.find(c => c.id === roofC.id);
ok('the portal plan section: next visit, the visit with its notes, the repair with the discount, the tier, the agreement', rc0.visits.some(v => v.status === 'done' && /drains/.test(v.note)) && rc0.visits.some(v => v.status === 'planned') && rc0.repairs[0].net === 270 && rc0.tier === 'silver' && v0.maint.member && v0.maint.member.name === 'Silver', JSON.stringify(rc0).slice(0, 300));
ok('commercial plans show ⭐ priority in the portal; no carrier name anywhere', rc0.priority === true && !/state\s*farm/i.test(JSON.stringify(v0)));

console.log('5. reminders a month ahead, to whoever sold the plan');
const vis5 = (get('gc_maint_visits') || []).filter(v => v.contractId === washC.id && v.status === 'planned').sort((a, b) => a.date < b.date ? -1 : 1)[0];
const at5 = Date.parse(vis5.date + 'T12:00:00Z') - 28 * 864e5, mails0 = SENT.length;
await SCHED._run(at5);
ok('1 month ahead: the seller\'s To-Do "Get … done this month"', TODO().some(t => t.id === 'maint_month_' + vis5.id && /done this month/.test(t.label) && /Pat Pm/.test(t.label)), TODO().map(t => t.id).filter(x => /month/.test(x)).join());
ok('…an e-mail to the seller', SENT.slice(mails0).some(m => m.to[0] === 'pat.test@grayco-cs.com' && /This month/.test(m.subject)));
ok('…and the customer\'s reminder on ✅ Approvals (maint_reminder)', AQ().some(a => a.kind === 'maint_reminder' && a.meta.visitId === vis5.id));
await SCHED._run(Date.parse(vis5.date + 'T12:00:00Z') - 10 * 864e5); await SCHED._run(Date.parse(vis5.date + 'T12:00:00Z'));
ok('14 days ahead and on the day: To-Dos for the PM', TODO().some(t => t.id === 'maint_visit14_' + vis5.id) && TODO().some(t => t.id === 'maint_due_' + vis5.id));
const nTodo = TODO().length; await SCHED._run(at5);
ok('never twice', TODO().length === nTodo);

console.log('6. auto-renew only with a yes');
const yr2 = Date.parse(roofS.signedAt) + 366 * 864e5;
await SCHED._run(yr2);
const roofInv = get('gc_maint').find(c => c.id === roofC.id).invoices.map(v => v.year), washInv = get('gc_maint').find(c => c.id === washC.id).invoices.map(v => v.year);
ok('no auto-renew: no year-2 invoice, a To-Do to ask', !roofInv.some(y => /^2/.test(y)) && TODO().some(t => /^maint_renew_/.test(t.id) && t.id.indexOf(roofC.id) > 0), roofInv.join());
ok('with a yes: the renewal invoice is queued (through ✅ Approvals)', washInv.some(y => /^2\./.test(y)), washInv.join());

console.log('7. the ⭐ priority list, the snow event, an emergency from a priority customer');
r = await act({ action: 'tab' });
ok('a commercial plan customer is on the priority list automatically (snow + emergency)', r.out.priority.some(e => e.pid === 'C1' && e.emergency && e.snow));
await act({ action: 'quote-many', pid: 'H1', items: [{ planId: 'snow', price: 300 }] });
const snowC = get('gc_maint').find(c => c.pid === 'H1' && c.planId === 'snow');
await X.sign(ev, {}, { contractId: snowC.id, name: 'Ann Henderson', agree: true, strokes: [] }, await X.readAll(), P('H1'));
r = await act({ action: 'tab' });
const order = r.out.priority.map(e => e.pid);
ok('a residential winter snow sign-up joins the list, in sign-up order', order.indexOf('H1') > order.indexOf('C1') && r.out.priority.find(e => e.pid === 'H1').snow && !r.out.priority.find(e => e.pid === 'H1').emergency, order.join());
r = await act({ action: 'snow-event' }, OFFICE);
const st = TODO().filter(t => /^maint_snow_/.test(t.id));
ok('❄️ Snow event → a To-Do per customer in order + "We\'re on our way" portal posts on ✅ Approvals', r.status === 200 && st.length === r.out.customers && st.length >= 3 && /#1 /.test(st[0].label) && r.out.posts === r.out.customers, JSON.stringify(r.out));
const BA = require(FN + '/_lib/bid-alerts.js');
const LI = { gc_lead_inbox: [{ id: 'L-A', title: 'Water coming through ceiling' }, { id: 'L-B', title: 'Water leak in office' }] }, KX = {};
const d = { env: k => ({ RESEND_API_KEY: 're_test_only', CRM_URL: 'https://crm.test' })[k] || '', s: v => v == null ? '' : String(v).trim(), low: v => (v == null ? '' : String(v)).trim().toLowerCase(), arr: v => Array.isArray(v) ? v : [], nowIso: () => new Date().toISOString(),
  sb: p => fetch('https://fake-mt.supabase.co/rest/v1/' + p), kvGet: async k => LI[k] !== undefined ? LI[k] : KX[k], kvCas: async (k, fn) => { const cur = LI[k] !== undefined ? LI[k] : KX[k]; const nv = fn(cur === undefined ? null : JSON.parse(JSON.stringify(cur))); if (nv !== undefined) { if (LI[k] !== undefined) LI[k] = nv; else KX[k] = nv; } return true; } };
put('gc_team_settings', { leadAlertsTo: ['office@grayco-cs.com'] });
const m0 = SENT.length, t0 = TODO().length;
const E = BA.make(d);
const em = await E._emergency([{ id: 'L-A', key: 'L-A', title: 'Water coming through ceiling', detail: 'water pouring in', contact: { name: 'Sam Other', phone: '901-555-0000' } },
  { id: 'L-B', key: 'L-B', title: 'Water leak in office', detail: 'water damage, leak at roof drain', contact: { name: 'Dana Facility', phone: '+1 (901) 555-0199' } }], {});
const etodo = TODO().slice(t0).filter(t => /^EMERG_/.test(t.id)), emails = SENT.slice(m0).filter(m => /EMERGENCY/.test(m.subject));
ok('the priority customer\'s emergency is marked ⭐ PRIORITY CUSTOMER and goes first', etodo.length === 2 && /⭐ PRIORITY CUSTOMER/.test(etodo[0].label) && !/PRIORITY/.test(etodo[1].label), etodo.map(t => t.label).join(' | '));
ok('the alert body says ⭐ PRIORITY CUSTOMER with the Emergency Ready link (when e-mail goes out)', !emails.length || (/PRIORITY CUSTOMER/.test(emails[0].html || '') && /#maint/.test(emails[0].html || '')), emails.length + ' mails');
ok('the lead card is marked; the other lead is unchanged', LI.gc_lead_inbox.find(x => x.id === 'L-B').priorityCustomer === true && /^⭐/.test(LI.gc_lead_inbox.find(x => x.id === 'L-B').title) && !LI.gc_lead_inbox.find(x => x.id === 'L-A').priorityCustomer);

console.log('8. tiers, pamphlets, letters, commission, the service area');
r = await act({ action: 'tier', pid: 'C1', tier: 'gold' }, OFFICE);
r = await act({ action: 'tab' });
ok('Gold: on the drawing entry list', r.out.goldEntries.some(g => g.pid === 'C1'));
/* patches ADDR2 + ADDRDATE: the ONE company address comes from _lib/brand.js and changes by itself on the move day */
const BR = require(FN + '/_lib/brand.js'), hqSt = BR.BRAND.street;
for (const a of ['multifamily', 'commercial', 'residential', 'insurance']) { const pr = await act({ action: 'pamphlet', audience: a }); const b = Buffer.from(pr.out.pdf || '', 'base64').toString('latin1');
  ok('pamphlet ' + a + ': a one-page PDF with the address, no carrier name', /^%PDF/.test(b) && (b.match(/\/Type \/Page /g) || []).length === 1 && hqSt && b.includes(hqSt) && !/state farm|allstate/i.test(b)); }
r = await act({ action: 'pamphlet-mail', audience: 'commercial', to: 'fm@oakplaza.test' });
ok('pamphlet → an e-mail draft on ✅ Approvals', r.status === 200 && AQ().some(a => a.kind === 'maint_outreach' && a.meta.pamphlet === 'commercial'));
r = await act({ action: 'letter', pid: 'C1', kind: 'cert_sale', fields: { years: '7' } });
ok('a roof certification letter from the last inspection → a portal post on ✅ Approvals', r.status === 200 && AQ().some(a => a.id === r.out.postId && /Roof certification/.test(a.meta.postText)));
r = await act({ action: 'contract-set', contractId: washC.id, subCost: 700 }, OFFICE);
ok('PM commission, subbed (15/50/50): 1400 − 210 − 700 = 490 → 245', r.out.commission.pm === 245 && /15\/50\/50/.test(r.out.commission.rule), JSON.stringify(r.out.commission));
r = await act({ action: 'contract-set', contractId: roofC.id, cost: 450 }, OFFICE);
ok('PM commission, self-performed (50/50): (1350 − 450) / 2 = 450', r.out.commission.pm === 450, JSON.stringify(r.out.commission));
ok('service area: Bartlett / Southaven in, Nashville out; snow only Bartlett + Shelby County', M.areaOf('12 Oak St, Bartlett, TN 38134').snowOk && M.areaOf('10 Pine Rd, Southaven, MS 38671').inArea && !M.areaOf('10 Pine Rd, Southaven, MS 38671').snowOk && !M.areaOf('1 Broadway, Nashville, TN 37201').inArea && M.areaOf('1 Main St, West Memphis, AR 72301').inArea);
ok('every customer-facing item went to ✅ Approvals (only the signed copy the customer just signed goes at once, as before)', SENT.every(m => /grayco-cs\.com$/.test(m.to[0]) || /^Your GrayCo maintenance plan —/.test(m.subject) || AQ().some(a => a.status === 'sent' && a.to === m.to[0])), SENT.filter(m => !/grayco-cs/.test(m.to[0])).map(m => m.subject).join(' | '));

console.log('9. monthly subscriptions, the commission ledger, the Handyman Day, routing, the documents');
put('projects', PJ.concat([{ id: 'R1', createdAt: '2027-01-20T18:00:00Z', name: 'Lopez Home', type: 'Residential', client: 'Rita Lopez', clientEmail: 'rita@example.test', address: '9 Elm St, Germantown, TN 38138', pm: 'Pat Pm' }, { id: 'R2', createdAt: '2027-01-20T18:00:00Z', name: 'Kim Home', type: 'Residential', client: 'Joe Kim', clientEmail: 'joe@example.test', address: '3 Ash St, Bartlett, TN 38134', pm: 'Pat Pm' }]));
const P2 = id => get('projects').find(p => p.id === id);
r = await act({ action: 'settings-set', set: { areaDays: { Germantown: 3 } } }, OFFICE);
r = await act({ action: 'quote-many', pid: 'R1', tier: 'silver', items: [{ planId: 'home', price: 600, addOns: [{ id: 'handyman', qty: 2, tasks: ['Caulk & sealant touch-ups', 'Filter changes'], other: ['Hang a mirror'] }] }] });
const hdC = get('gc_maint').find(c => c.pid === 'R1');
ok('🔧 Handyman Day: $349.99 a day × 2, Silver 10% off → 629.98 added to the plan', hdC.handyman && hdC.handyman.total === 629.98 && hdC.price === 1229.98 && hdC.handyman.tasks.length === 2 && hdC.handyman.other[0] === 'Hang a mirror', JSON.stringify(hdC.handyman));
const hq = AQ().filter(a => a.kind === 'maint_quote' && a.jobId === 'R1').pop();
ok('the quote lists the Handyman Day items, 8 AM – 5 PM, materials extra and the materials note', /Handyman Day × 2/.test(hq.html) && /8 AM – 5 PM/.test(hq.html) && /materials extra/.test(hq.html) && /materials on site/.test(hq.html));
await act({ action: 'quote-many', pid: 'R2', items: [{ planId: 'roof', price: 360 }] });
const r2C = get('gc_maint').find(c => c.pid === 'R2');
await X.sign(ev, {}, { contractId: hdC.id, name: 'Rita Lopez', agree: true, billing: 'monthly', strokes: [] }, await X.readAll(), P2('R1'));
await X.sign(ev, {}, { contractId: r2C.id, name: 'Joe Kim', agree: true, billing: 'monthly', strokes: [] }, await X.readAll(), P2('R2'));
const hdS = get('gc_maint').find(c => c.id === hdC.id);
ok('monthly billing chosen in the sign flow (12 a year, 102.50 a month)', hdS.billing === 'monthly' && hdS.billsPerYear === 12 && hdS.monthly === 102.5, hdS.monthly);
const hv = (get('gc_maint_visits') || []).filter(v => v.contractId === hdC.id);
ok('the Handyman Days are on the Maintenance Schedule with their tasks', hv.filter(v => v.kind === 'handyman').length === 2 && hv.find(v => v.kind === 'handyman').tasks.indexOf('Hang a mirror') >= 0, JSON.stringify(hv.map(v => [v.kind, v.date, (v.tasks || []).length])));
ok('routing: Germantown visits land on its maintenance day (Wednesday)', hv.every(v => new Date(v.date + 'T12:00:00Z').getUTCDay() === 3) && hv[0].area === 'Germantown', hv.map(v => v.date).join());
const nb = AQ().filter(a => a.meta && a.meta.batch).length;
await SCHED._run(Date.now());
const batch = AQ().filter(a => a.meta && a.meta.batch);
ok('monthly invoices: ONE approval "Send all N subscription invoices"', batch.length === nb + 1 && batch[batch.length - 1].meta.parts.length === 2 && /Send all 2 subscription invoices/.test(batch[batch.length - 1].subject), JSON.stringify(batch.map(b => b.subject)));
const s0 = SENT.length; const apb = await approve(batch[batch.length - 1].id);
ok('…approved once → each customer gets their own invoice', apb.status === 200 && SENT.slice(s0).filter(m => /maintenance plan invoice/.test(m.subject)).map(m => m.to[0]).sort().join() === 'joe@example.test,rita@example.test', JSON.stringify(apb.out).slice(0, 200));
{ const b0 = batch[batch.length - 1], s1 = SENT.length; put('gc_approval_queue', AQ().concat([Object.assign({}, b0, { id: b0.id + '_old', status: 'waiting', log: [], approvals: [], meta: Object.assign({}, b0.meta, { parts: b0.meta.parts.filter(x => x.to === 'joe@example.test') }) })])); put('projects', get('projects').map(p => { if (p.id !== 'R2') return p; const q = Object.assign({}, p); delete q.createdAt; return q; }));
  for (const m of ['personwall', 'newcust']) { require(FN + '/_lib/' + m + '.js')._reset(); }   /* the lists are kept a minute */
  const r2 = await approve(b0.id + '_old'); ok('…a customer without a "first added" date counts as from before January 4: held, nothing sent', SENT.length === s1 && r2.out.sent === false && /before January 4/.test(r2.out.say || ''), JSON.stringify(r2.out).slice(-300)); }
r = await act({ action: 'contract-set', contractId: hdC.id, cost: 360 }, OFFICE);
r = await act({ action: 'invoice-paid', contractId: hdC.id, year: '1.1' }, OFFICE);
ok('monthly, self-performed: (102.50 − 360/12) × 50% = 36.25 credited when paid', r.status === 200 && r.out.lines.length === 1 && r.out.lines[0].amount === 36.25, JSON.stringify(r.out) + JSON.stringify(get('gc_maint').find(c => c.id === hdC.id).invoices));
r = await act({ action: 'contract-set', contractId: r2C.id, performer: 'sub', sub: 'Roof Sub Co', subCost: 120 }, OFFICE);
r = await act({ action: 'invoice-paid', contractId: r2C.id, year: '1.1' }, OFFICE);
ok('monthly, subbed 15/50/50: (30 − 4.50 − 120/12) × 50% = 7.75', r.out.lines[0].amount === 7.75, JSON.stringify(r.out.lines));
await C.kvListUpdate('gc_maint', l => { const i = l.findIndex(c => c.id === r2C.id); l[i].invoices.push({ year: '1.2', amount: 30, status: 'sent' }); return { list: l }; });
await act({ action: 'invoice-paid', contractId: r2C.id, year: '1.2' }, OFFICE);
await C.kvListUpdate('gc_maint', l => { const i = l.findIndex(c => c.id === r2C.id); l[i].status = 'cancelled'; l[i].cancelledAt = new Date(Date.parse(l[i].signedAt) + 50 * 864e5).toISOString(); return { list: l }; });
r = await act({ action: 'tab' });
const lg = r.out.ledger.filter(x => x.contractId === r2C.id);
ok('cancelled in month 2 → the credited commission is reversed (a negative line)', lg.length === 3 && lg[2].period === 'clawback' && lg[2].amount === -15.5, JSON.stringify(lg));
const hv1 = hv.find(v => v.kind === 'handyman');
r = await act({ action: 'visit-post', contractId: hdC.id, visitId: hv1.id, text: 'Caulked windows, changed filters.', tasksDone: ['Caulk & sealant touch-ups', 'Filter changes'] });
await approve(r.out.postId);
let vh = await X.view(await X.readAll(), P2('R1')), hc = vh.maint.contracts.find(c => c.id === hdC.id);
ok('the portal: the Handyman Day items, the done ones checked, the hours and the materials note', hc.handyman.tasks.length === 3 && hc.handyman.done.join() === 'Caulk & sealant touch-ups,Filter changes' && hc.handyman.hours === '8 AM – 5 PM' && /materials on site/.test(hc.handyman.note));
ok('…the plan\'s next regular visit did not move', get('gc_maint').find(c => c.id === hdC.id).nextVisit === hdS.nextVisit);
const t9 = TODO().length;
let rb = await X.view(await X.readAll(), P2('R1'));
ok('the portal view carries the Handyman Day (for 📅 Book my Handyman Day)', !!rb.maint.contracts.find(c => c.id === hdC.id).handyman);
let bk = await X.hdBook(ev, {}, { contractId: hdC.id, items: 'Fix the gate latch', materials: '' }, await X.readAll(), P2('R1'));
ok('📅 Book my Handyman Day asks "Will materials be on site?"', bk.status === 400 && /materials/i.test(bk.out.error));
bk = await X.hdBook(ev, {}, { contractId: hdC.id, items: 'Fix the gate latch\nReplace 2 bulbs', materials: 'pickup', when: 'Tuesdays' }, await X.readAll(), P2('R1'));
ok('…the request is a To-Do for the PM / office (never sent anywhere by itself)', bk.status === 200 && TODO().some(t => /^maint_hd_/.test(t.id) && /pick up the materials \(billed at cost\)/.test(t.note)) && !AQ().some(a => /gate latch/.test(a.html || '')));
const repC = get('gc_maint').find(c => c.id === roofC.id), rp1 = repC.repairs[0];
const rk = await X.repairOk(ev, {}, { contractId: roofC.id, repairId: rp1.id }, await X.readAll(), P('C1'));
ok('"Approve quote" on a repair → recorded + a To-Do', rk.status === 200 && get('gc_maint').find(c => c.id === roofC.id).repairs[0].status === 'approved' && TODO().some(t => t.id === 'maint_rpok_' + rp1.id));
const docs = require('fs').readFileSync(path.join(ROOT, 'index.html'), 'utf8');
ok('the documents: the PM Playbook has the Maintenance plans section (50/50, 15/50/50, the 3-month clawback, 1-month reminders)', /<section id=\\"maint\\">/.test(docs) && /15\/50\/50/.test(docs) && /cancels within 3 months/.test(docs) && /One month before a visit, whoever sold the plan/.test(docs));
ok('…the Welcome & FAQ Packet, the certificates and the closeout letter mention GrayCo Care', /Do you offer maintenance plans\?/.test(docs) && (docs.match(/_gcMaintBlurb\?window\._gcMaintBlurb\('cert', j\)/g) || []).length === 2 && (docs.match(/Keep it protected with a GrayCo Care maintenance plan/g) || []).length === 2 && /ask about <b>GrayCo Care<\/b>/.test(docs));
const md = ['TEAM-ROLES.md', 'MONEY-SETUP.md', 'PORTAL.md'].map(f => require('fs').readFileSync(path.join(ROOT, 'docs', f), 'utf8'));
ok('…and docs/TEAM-ROLES.md, MONEY-SETUP.md, PORTAL.md', /15\/50\/50/.test(md[0]) && /3 months/.test(md[0]) && /one\*\* approval a month/.test(md[1]) && /GrayCo Care/.test(md[2]));
ok('no carrier names in any document section', !/state farm|allstate|usaa/i.test(md.join(' ')));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
