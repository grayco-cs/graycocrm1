/* netlify/functions/_lib/autoemail.js — patch APPRSEND: "✉️ Auto e-mails" (owner 12/9: "Just the auto emails — make it easy to create an
   auto email. I do want things originally that were going out on their own to go out."). Existing automatic e-mails are NOT touched.

   Staff make an automatic e-mail in a few taps (the CRM page → ✉️ Auto e-mails; netlify/functions/auto-emails.js):
     WHEN   one of a short list of real CRM events —
              status      the job's status becomes <X>
              date        N days before / after the job's start date, completion date, or a customer invoice's due date
              est_noanswer N days after the estimate / proposal was sent and it is still not signed
              new_lead    a new lead with an e-mail address comes in (to: that lead)
     TO     the customer on the job / the GC contact / each sub on the job / each supplier on the job
     WHAT   a subject + message with merge fields ({{customer_first}}, {{job_name}}, {{address}}, {{pm_name}}, {{start_date}} …),
            live preview
     WHICH  all jobs, some job types, or picked jobs. A PM's own auto e-mail only ever applies to the jobs they are PM of.
   Each time it fires it makes ONE waiting draft on ✅ Approvals per recipient (kind "autoemail") — nothing goes out by itself
   before a person presses Send (and, from Feb 1, the 24-hour auto-send rule, which waits for the sender's quiet hours). On Send it
   goes from the job's PM / the employee's own Gmail (_lib/apprsend.js), else office@ with Reply-To = the person.
   Who: admins / Owners and the office make auto e-mails for every job; a PM for their own jobs. Admins pause / edit / archive any;
   the maker their own. Nothing is ever purged (archived rules stay, with their history and counts: fired / sent).
   Safety: no backfill — an event dated before the auto e-mail was made never fires; nothing fires before the go-live cutoff
   (golive.js: a card about something before go-live is never e-mailed); ⏸ data-entry mode lets drafts be made but Send is held;
   🔕 / job automations are checked by the normal send path; a customer draft never carries sub data (no sub merge fields exist for
   customers; customer names are blank in sub / supplier e-mails).
   Runs in the existing 15-minute approvals sweep (approval-escalate.js) — no new timer. AUTO_EMAILS_OFF=1 stops the firing.
   Storage: gc_kv "gc_auto_emails" (the rules), "gc_auto_email_state" ({ seen: status per job, fired: event → time }). */
'use strict';
const crypto = require('crypto');
const KEY = 'gc_auto_emails', STATE = 'gc_auto_email_state';
const DAY = 86400000;
const TRIGGERS = ['status', 'date', 'est_noanswer', 'new_lead'];
const FIELDS = { startDate: 'start date', completionDate: 'completion date', invoiceDue: 'invoice due date' };
const TO = { customer: 'the customer', gc: 'the GC contact', sub: 'each sub on the job', supplier: 'each supplier on the job' };
const MERGE = ['customer_first', 'customer_name', 'job_name', 'address', 'pm_name', 'pm_phone', 'pm_email', 'start_date', 'completion_date',
  'invoice_number', 'invoice_due', 'invoice_balance', 'recipient_name', 'portal_link', 'today'];
const PIPE = /^(bidding|quoted|submitted|proposal|estimate sent|estimating|estimate|lead|pending|negotiat\w*|sent)$/i;
const SIGNED = /^(active|approved|in.?progress|scheduled|contract|signed|sold|won|complete|completed|closed|done|on_hold)$/i;

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ v = s(v); return v.length > n ? v.slice(0, n) : v; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
const EMAIL = /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i;
function okEmail(e){ return EMAIL.test(s(e)); }
function core(){ return require('../portal.js')._core; }
function AS(){ return require('./apprsend.js'); }
function GL(){ return require('./golive.js'); }

/* tests swap these */
const D = {
  now: function(){ return Date.now(); },
  kvGet: async function(k){ return require('../bid-inbox.js')._lib.kvGet(k); },
  kvCas: async function(k, fn){ return require('../bid-inbox.js')._lib.kvCas(k, fn); },
  data: async function(){ return core().crmData(false); },
  vendors: async function(){ return core().kvRead(['vendors', 'subs']); },   /* not in the portal's job read */
  leads: async function(){ return arr((await core().kvRead(['leads'])).leads); },
  paused: async function(){ try { return await require('./pause.js').isPaused({ fresh: true }); } catch (e) { return true; } },
  live: async function(){ try { await GL().loadCutoff(); return GL().live(D.now()); } catch (e) { return false; } }
};

/* ── dates (Central) ── */
function ymdC(ms){ try { return new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); } catch (e) { return new Date(ms - 6 * 3600e3).toISOString().slice(0, 10); } }
function dayMs(v){ const t = s(v); if (!t) return NaN; const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t); if (m) return Date.parse(m[1] + '-' + m[2] + '-' + m[3] + 'T12:00:00Z'); const x = Date.parse(t); return isFinite(x) ? x : NaN; }
function niceDay(v){ const t = dayMs(v); if (!isFinite(t)) return ''; try { return new Date(t).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' }); } catch (e) { return s(v).slice(0, 10); } }
function money(n){ const x = Number(n); return isFinite(x) ? '$' + x.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',') : ''; }

/* ── the rule ── */
function cleanRule(r, was){
  r = obj(r); was = was || {};
  const t = obj(r.trigger), tt = TRIGGERS.indexOf(s(t.type)) >= 0 ? s(t.type) : '';
  if (!tt) return { error: 'Pick when it goes (the trigger).' };
  const trig = { type: tt };
  if (tt === 'status') { trig.status = clip(t.status, 60); if (!trig.status) return { error: 'Pick the job status.' }; }
  if (tt === 'date') { trig.field = FIELDS[s(t.field)] ? s(t.field) : ''; if (!trig.field) return { error: 'Pick which date.' }; trig.dir = s(t.dir) === 'before' ? 'before' : 'after'; }
  if (tt === 'date' || tt === 'est_noanswer') { const n = parseInt(t.days, 10); if (!(n >= 0 && n <= 365)) return { error: 'Days must be 0–365.' }; trig.days = n; }
  const to = TO[s(r.to)] ? s(r.to) : '';
  if (!to) return { error: 'Pick who it goes to.' };
  if (tt === 'new_lead' && to !== 'customer') return { error: 'A new-lead e-mail goes to the lead (pick "the customer").' };
  if (tt === 'est_noanswer' && to !== 'customer') return { error: 'An estimate follow-up goes to the customer.' };
  const name = clip(r.name, 80), subject = clip(r.subject, 200), body = clip(r.body, 8000);
  if (!name) return { error: 'Give it a name.' };
  if (!subject || !body) return { error: 'Write the subject and the message.' };
  if (/\{\{\s*(sub|supplier|vendor)_/i.test(subject + body) && to === 'customer') return { error: 'A customer e-mail cannot carry sub or supplier details.' };
  const a = obj(r.applies);
  const applies = { all: a.all !== false && !arr(a.jobTypes).length && !(Array.isArray(a.jobTypes) && a.jobTypes.length) && !(Array.isArray(a.pids) && a.pids.length),
    jobTypes: (Array.isArray(a.jobTypes) ? a.jobTypes : []).map(function(x){ return clip(x, 60); }).filter(Boolean).slice(0, 20),
    pids: (Array.isArray(a.pids) ? a.pids : []).map(function(x){ return clip(x, 80); }).filter(function(x){ return /^[A-Za-z0-9_.:-]+$/.test(x); }).slice(0, 200) };
  applies.all = !applies.jobTypes.length && !applies.pids.length;
  return { rule: Object.assign({}, was, { name: name, trigger: trig, to: to, subject: subject, body: body, applies: applies }) };
}

/* ── the job's people ── */
function custOf(data, p){ try { return require('./gcp.js').custOf ? require('./gcp.js').custOf(data, p) : null; } catch (e) { return null; } }
function customerOf(data, p){
  const c = require('./custrec.js').named(data.customers, p);
  const email = [p.clientEmail, p.customerEmail, p.email, c && c.email].map(low).find(okEmail) || '';
  const name = s(p.clientName || p.client || p.customer || (c && (c.name || c.company)));
  return { email: email, name: name, first: s(p.clientFirst || (c && c.firstName)) || name.split(/\s+/)[0] || '' };
}
function vendorsOn(data, p, wantSub){
  const all = arr(data.vendors).concat(arr(data.subs));
  const isSub = function(v){ return !!(v && (v.isSub === true || /^sub/i.test(s(v.cat)) || /subcontract/i.test(s(v.cat) + ' ' + s(v.type)))); };
  const refs = wantSub ? arr(p.subs).concat(arr(p.subAgreements), arr(p.subcontractors)) : arr(p.vendors).concat(arr(p.suppliers));
  const out = [], seen = {};
  refs.forEach(function(x){
    const id = s(x.subId || x.vendorId || x.supplierId || x.id), nm = low(x.name || x.sub || x.subName || x.company || x.vendor);
    const v = all.find(function(y){ return (id && s(y.id) === id) || (nm && low(y.company || y.name) === nm); }) || null;
    if (v && (v.deleted === true || v.archived === true || v.active === false)) return;
    if (v && wantSub !== isSub(v) && (wantSub || isSub(v))) return;
    const email = [x.email, v && v.email].map(low).find(okEmail) || '';
    if (!email || seen[email]) return; seen[email] = 1;
    out.push({ email: email, name: s((v && (v.company || v.name)) || x.name || x.company) });
  });
  return out;
}
function recipients(data, p, to){
  if (to === 'customer') { const c = customerOf(data, p); return c.email ? [{ email: c.email, name: c.name }] : []; }
  if (to === 'gc') { let l = []; try { l = require('./gcp.js').contactsOf(data, p); } catch (e) { l = []; } const b = l.find(function(x){ return x.role === 'pm'; }) || l.find(function(x){ return x.role === 'billing'; }) || l[0]; return b ? [{ email: low(b.email), name: s(b.name) }] : []; }
  return vendorsOn(data, p, to === 'sub');
}
function jobTypeOf(p){ return s(p.jobType || p.type || p.category); }
function applies(rule, p){
  if (!p || p.deleted === true || p.archived === true || p.importedHistory === true || p.historyOnly === true || p.noSend === true) return false;
  const a = rule.applies || { all: true };
  if (rule.pmOnly && low(rule.pmOnly) !== low(p.pmEmail || '') && !(rule.__pmOk && rule.__pmOk(p))) return false;
  if (a.all !== false && !arr(a.jobTypes).length && !(a.pids || []).length) return true;
  if ((a.pids || []).indexOf(s(p.id)) >= 0) return true;
  const jt = low(jobTypeOf(p)); return !!jt && (a.jobTypes || []).some(function(t){ return low(t) === jt; });
}

/* ── merge ── */
function fieldsFor(data, p, rcpt, toType, ev){
  ev = ev || {};
  const C = (function(){ try { return core(); } catch (e) { return null; } })();
  let pm = null; try { pm = C ? C.pmOf(data, p) : null; } catch (e) { pm = null; }
  const cu = p ? customerOf(data, p) : { name: s(rcpt && rcpt.name), first: s(rcpt && rcpt.name).split(/\s+/)[0] };
  const forCust = toType === 'customer';
  const inv = ev.invoice || null;
  return {
    customer_first: forCust ? cu.first : '', customer_name: forCust ? cu.name : '',
    job_name: s(p && (p.name || p.address)), address: s(p && (p.address || p.jobAddress || p.siteAddress)),
    pm_name: s(pm && pm.name) || 'GrayCo', pm_phone: s(pm && pm.phone) || '901-585-0944', pm_email: s(pm && pm.email) || 'office@grayco-cs.com',
    start_date: niceDay(p && p.startDate), completion_date: niceDay(p && (p.completionDate || p.endDate || p.completedAt)),
    invoice_number: s(inv && (inv.invNum || inv.number || inv.invoiceNumber)), invoice_due: niceDay(inv && (inv.dueDate || inv.due || inv.dueOn)),
    invoice_balance: inv ? money(inv.balance != null ? inv.balance : (inv.amt || inv.amount)) : '',
    recipient_name: s(rcpt && rcpt.name) || (forCust ? cu.name : ''), portal_link: forCust && p ? '{{PORTAL_LINK}}' : '',
    today: niceDay(ymdC(D.now()))
  };
}
function merge(tpl, f){ return s(tpl).replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, function(m, k){ k = low(k); if (k === 'portal_link') return f.portal_link ? '{{PORTAL_LINK}}' : ''; return Object.prototype.hasOwnProperty.call(f, k) ? s(f[k]) : ''; }); }
function textHtml(text){
  return '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#14202E;font-size:15px;line-height:1.5;white-space:pre-wrap">' +
    esc(text).split('{{PORTAL_LINK}}').join('<a href="{{PORTAL_LINK}}" style="color:#0F1D2F;font-weight:bold">Open my project page</a>') + '</div>';
}
function render(rule, data, p, rcpt, ev){
  const f = fieldsFor(data, p, rcpt, rule.to, ev), subject = merge(rule.subject, f).replace(/\s+/g, ' ').trim(), text = merge(rule.body, f);
  return { subject: subject, text: text, html: textHtml(text), fields: f };
}

/* ── the events due now for one rule ── */
function eventsFor(rule, data, state, nowMs, leads){
  const out = [], made = Date.parse(s(rule.createdAt)) || 0, t = rule.trigger || {};
  const fresh = function(ms){ return isFinite(ms) && ms >= made - 60000 && ms <= nowMs && nowMs - ms <= 7 * DAY; };   /* no backfill; nothing older than a week */
  if (t.type === 'new_lead') {
    arr(leads).forEach(function(l){ const at = Date.parse(s(l.createdAt || l.created || l.date)); const em = low(l.email || (l.contact && l.contact.email));
      if (!okEmail(em) || !fresh(at)) return;
      out.push({ key: 'lead|' + s(l.id), at: at, pid: '', lead: l, rcpts: [{ email: em, name: s(l.name || (l.contact && l.contact.name)) }] }); });
    return out;
  }
  arr(data.projects).forEach(function(p){
    if (!applies(rule, p)) return;
    if (t.type === 'status') {
      const k = s(p.id), was = s(obj(state.seen)[k]), now = s(p.status);
      if (p.wonMove && p.wonMove.at && low(now) === 'approved' && !s(p.contractSignedAt)) return;   /* patch SIGNFIRST: the CRM moved it there because the bid was Won: nothing is sent by that */
      if (was && low(was) !== low(now) && low(now) === low(t.status)) out.push({ key: 'st|' + k + '|' + low(now) + '|' + ymdC(nowMs), at: nowMs, pid: k, p: p });
      return;
    }
    if (t.type === 'est_noanswer') {
      const sent = dayMs(p.proposalSentAt || p.estimateSentAt); if (!isFinite(sent) || !PIPE.test(s(p.status)) || SIGNED.test(s(p.status)) || s(p.contractSignedAt)) return;
      const at = sent + t.days * DAY; if (fresh(at)) out.push({ key: 'est|' + s(p.id) + '|' + ymdC(sent), at: at, pid: s(p.id), p: p });
      return;
    }
    if (t.type === 'date') {
      const sign = t.dir === 'before' ? -1 : 1;
      if (t.field === 'invoiceDue') {
        arr(data.invoices).forEach(function(iv){ if (s(iv.pid || iv.projectId) !== s(p.id) || (iv.type && iv.type !== 'client')) return;
          const paid = /paid|void|cancel/i.test(s(iv.status)); if (paid) return;
          const d = dayMs(iv.dueDate || iv.due || iv.dueOn); if (!isFinite(d)) return;
          const at = d + sign * t.days * DAY; if (fresh(at)) out.push({ key: 'inv|' + s(iv.id) + '|' + ymdC(d), at: at, pid: s(p.id), p: p, invoice: iv }); });
        return;
      }
      const d = dayMs(t.field === 'startDate' ? p.startDate : (p.completionDate || p.endDate || p.completedAt)); if (!isFinite(d)) return;
      const at = d + sign * t.days * DAY; if (fresh(at)) out.push({ key: 'dt|' + s(p.id) + '|' + t.field + '|' + ymdC(d), at: at, pid: s(p.id), p: p });
    }
  });
  return out;
}

/* ── one draft on ✅ Approvals ── */
async function draft(rule, data, ev, rcpt){
  const C = core(), p = ev.p || null, r = render(rule, data, p, rcpt, ev);
  const id = 'appr_ae_' + crypto.createHash('sha1').update([rule.id, ev.key, rcpt.email].join('|')).digest('hex').slice(0, 20);
  let pm = null; try { pm = p ? C.pmOf(data, p) : null; } catch (e) { pm = null; }
  const now = new Date(D.now()).toISOString();
  const item = { id: id, kind: 'autoemail', title: '✉️ ' + rule.name + (p ? ' — ' + s(p.name || p.address) : ev.lead ? ' — ' + s(ev.lead.name) : ''),
    jobId: p ? s(p.id) : '', jobName: p ? s(p.name || p.address) : '', pm: pm ? s(pm.name) : '', pmEmail: pm ? low(pm.email) : '', channel: 'email',
    to: rcpt.email, subject: r.subject, html: r.html, text: r.text, attachments: [], steps: pm ? ['pm'] : ['admin'], step: pm ? 'pm' : 'admin', approvals: [],
    officeOk: true, status: 'waiting', createdAt: now, updatedAt: now, priority: 'normal', urgency: 'normal',
    meta: { autoEmail: rule.id, ruleName: rule.name, toType: rule.to, event: ev.key, sourceAt: new Date(ev.at).toISOString(), by: low(rule.createdBy && rule.createdBy.email), leadId: ev.lead ? s(ev.lead.id) : undefined,
      note: '✉️ Auto e-mail "' + rule.name + '" — it waits here as a draft. Edit it if you like, then Send: it goes from the person in "Will send from".' } };
  if (!pm) item.adminSince = now;
  try { item.sendFrom = await AS().defaultSender(item); } catch (e) {}
  if (rule.to === 'customer' && p) { item.byCrm = true; await require('./newcust.js').cardToPortal(item, data, p, true); }   /* NEWONLY: a customer from before → the words go on the portal page */
  const has = function(l){ return l.some(function(x){ return s(x && x.id) === id; }); };
  const w = await C.kvListUpdate(C.AQ_KEY, function(l){ return has(l) ? null : { list: l.concat([item]), check: has }; });
  return w && w.ok !== false ? id : '';
}

/* ── the 15-minute run ── */
async function tick(opts){
  opts = opts || {};
  if (s(process.env.AUTO_EMAILS_OFF) === '1') return { ok: true, off: true };
  const rules = arr(await D.kvGet(KEY)).filter(function(r){ return r.status === 'active'; });
  if (!rules.length) return { ok: true, rules: 0 };
  if (!(await D.live())) return { ok: true, notYet: true, why: 'Auto e-mails start at the go-live cutoff.' };
  const nowMs = opts.now ? +new Date(opts.now) : D.now();
  let data = await D.data();
  if (rules.some(function(r){ return r.to === 'sub' || r.to === 'supplier'; })) { try { data = Object.assign({}, data, await D.vendors()); } catch (e) {} }
  const needLeads = rules.some(function(r){ return r.trigger && r.trigger.type === 'new_lead'; });
  const leads = needLeads ? await D.leads() : [];
  const state = obj(await D.kvGet(STATE)); state.seen = obj(state.seen); state.fired = obj(state.fired);
  const out = { ok: true, rules: rules.length, drafts: 0, noAddress: 0, items: [] }, firedNow = {}, counts = {};
  for (const rule of rules) {
    rule.__pmOk = function(p){ let pm = null; try { pm = core().pmOf(data, p); } catch (e) {} return !!(pm && low(pm.email) === low(rule.pmOnly)); };
    for (const ev of eventsFor(rule, data, state, nowMs, leads)) {
      const fk = rule.id + '|' + ev.key; if (state.fired[fk] || firedNow[fk]) continue;
      const rc = ev.rcpts || (ev.p ? recipients(data, ev.p, rule.to) : []);
      firedNow[fk] = new Date(nowMs).toISOString();
      if (!rc.length) { out.noAddress++; continue; }
      let n = 0;
      for (const r of rc.slice(0, 10)) { const id = await draft(rule, data, ev, r); if (id) { n++; out.items.push(id); } }
      out.drafts += n; counts[rule.id] = (counts[rule.id] || 0) + (n ? 1 : 0);
    }
  }
  /* the status each job had this run (the next run compares) + the events now fired */
  const seenNow = {}; arr(data.projects).forEach(function(p){ if (s(p.id)) seenNow[s(p.id)] = s(p.status); });
  await D.kvCas(STATE, function(v){ v = obj(v); const f = obj(v.fired); Object.keys(firedNow).forEach(function(k){ f[k] = firedNow[k]; });
    const keys = Object.keys(f).sort(function(a, b){ return s(f[a]).localeCompare(s(f[b])); }); while (keys.length > 6000) delete f[keys.shift()];
    return { seen: seenNow, fired: f, at: new Date(nowMs).toISOString() }; });
  if (Object.keys(counts).length) await bump(counts, 'fired', nowMs);
  return out;
}
async function bump(counts, field, nowMs){
  try { await D.kvCas(KEY, function(v){ const l = arr(v); let ch = false; l.forEach(function(r){ if (counts[r.id]) { r.stats = obj(r.stats); r.stats[field] = (+r.stats[field] || 0) + counts[r.id]; if (field === 'fired') r.stats.lastFiredAt = new Date(nowMs).toISOString(); else r.stats.lastSentAt = new Date(nowMs).toISOString(); ch = true; } }); return ch ? l : undefined; }); } catch (e) {}
}

/* ── Send (portal.js aqSend0 → here): from the person, through every guard ── */
async function onApproved(item, now){
  const A = AS(), sender = await A.senderFor(item);
  let html = s(item.html);
  if (html.indexOf('{{PORTAL_LINK}}') >= 0) {
    if (!item.jobId || s((item.meta || {}).toType) !== 'customer') html = html.split('{{PORTAL_LINK}}').join('');
    else { try { const C = core(), tk = await C.createFor(item.jobId, 'approved: autoemail'); html = html.split('{{PORTAL_LINK}}').join(esc(C.linkFor(null, tk))); } catch (e) { return { ok: false, error: 'Could not make the portal link.' }; } }
  }
  try { html = await require('./brand.js').shellFor(html, { email: sender.email, name: sender.name }); } catch (e) {}
  const payload = { from: 'GrayCo Construction Services <' + A.officeBox() + '>', to: [item.to].concat(arr(item.toMore).length ? item.toMore : []).filter(Boolean), subject: s(item.subject), html: html,
    headers: { 'X-GrayCo-CRM': 'autoemail' } };
  if (Array.isArray(item.cc) && item.cc.length) payload.cc = item.cc.slice(0, 5);
  const ctx = { sender: sender, apprId: s(item.id) };
  let r;
  try { r = await A.withSender(ctx, function(){ return globalThis.fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + s(process.env.RESEND_API_KEY), 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }); }); }
  catch (e) { return { ok: false, error: 'The e-mail service did not answer — not sent.' }; }
  let paused = false; try { paused = require('./pause.js').heldAnswer(r); } catch (e) {}
  if (paused) return { ok: false, paused: true, error: '⏸ Data-entry mode is on — not sent. It stays here; Send again once sending is back on.' };
  let j = {}; try { j = r && typeof r.clone === 'function' ? await r.clone().json() : {}; } catch (e) { j = {}; }
  if (j && (j.beforeGoLive || j.contactOff)) return { ok: false, error: j.beforeGoLive ? 'Skipped: before go-live — not sent.' : '🔕 This person\'s e-mail is switched off — not sent.' };
  if (!r || !r.ok) return { ok: false, error: (j && (j.error || j.message)) || 'The e-mail did not go out (' + (r ? r.status : 'no answer') + ').' };
  const res = ctx.result || { via: 'resend', from: payload.from, to: payload.to, cc: payload.cc || [], at: new Date(D.now()).toISOString() };
  const approver = (item.approvals || []).slice(-1)[0] || {};
  const line = A.sentLine(res) || ('✉️ Sent from ' + A.addrs(res.from)[0]);
  try {
    const C = core(), at = res.at;
    await C.kvListUpdate(C.AQ_KEY, function(l){ const x = l.find(function(y){ return y && s(y.id) === s(item.id); }); if (!x) return null;
      x.sentAs = { via: res.via, from: res.via === 'gmail' ? res.from : (A.addrs(res.from)[0] || ''), fromName: sender.name, replyTo: s(res.replyTo), why: s(res.why), at: at, approvedBy: s(approver.by), role: s(approver.role) };
      x.log = arr(x.log).concat([{ at: at, by: s(approver.by) || 'GrayCo', what: line }]).slice(-30);
      return { list: l, check: function(l2){ const z = l2.find(function(y){ return y && s(y.id) === s(item.id); }); return !!(z && z.sentAs && z.sentAs.at === at); }, result: x }; });
  } catch (e) {}
  try { await A.logJob(A.entryFor(item, res, approver)); } catch (e) {}
  const rid = s((item.meta || {}).autoEmail); if (rid) { const c = {}; c[rid] = 1; await bump(c, 'sent', D.now()); }
  return { ok: true, via: res.via, sentAs: res };
}

/* ── for the page / auto-emails.js ── */
function canManage(rule, who){ return !!(who && (who.admin || who.office || low(rule.createdBy && rule.createdBy.email) === low(who.email))); }
async function list(){ return arr(await D.kvGet(KEY)); }
async function save(body, who){
  if (!who || !(who.admin || who.office || who.pm)) return { status: 403, out: { ok: false, error: 'Only Owners / admins, the office and PMs make auto e-mails.' } };
  const id = s(body && body.rule && body.rule.id), at = new Date(D.now()).toISOString(), by = { name: s(who.name) || low(who.email), email: low(who.email), role: who.admin ? 'admin' : who.office ? 'office' : 'pm' };
  let result = null, err = '';
  await D.kvCas(KEY, function(v){
    const l = arr(v), was = id ? l.find(function(r){ return r.id === id; }) : null;
    if (id && !was) { err = 'That auto e-mail is not there any more.'; return undefined; }
    if (was && !canManage(was, who)) { err = 'Only an admin or the person who made it can change it.'; return undefined; }
    if (was && was.status === 'archived') { err = 'It is archived — make a new one.'; return undefined; }
    const c = cleanRule(body.rule, was || {}); if (c.error) { err = c.error; return undefined; }
    const r = c.rule;
    if (!was) { r.id = 'ae_' + D.now().toString(36) + crypto.randomBytes(3).toString('hex'); r.status = 'active'; r.createdAt = at; r.createdBy = by; r.stats = { fired: 0, sent: 0 }; r.history = []; }
    if (!who.admin && !who.office) r.pmOnly = (was && was.pmOnly) || low(who.email);   /* a PM's auto e-mail: only the jobs they are PM of */
    r.updatedAt = at; r.updatedBy = by; r.history = arr(r.history).concat([{ at: at, by: by.name, what: was ? 'Changed' : 'Made' }]).slice(-40);
    result = r;
    return was ? l.map(function(x){ return x.id === r.id ? r : x; }) : l.concat([r]);
  });
  if (err || !result) return { status: 400, out: { ok: false, error: err || 'Not saved — try again.' } };
  return { status: 200, out: { ok: true, rule: result } };
}
async function setStatus(id, op, who){
  const to = op === 'pause' ? 'paused' : op === 'resume' ? 'active' : op === 'archive' ? 'archived' : '';
  if (!to) return { status: 400, out: { ok: false, error: 'Bad request' } };
  const at = new Date(D.now()).toISOString(); let err = '', result = null;
  await D.kvCas(KEY, function(v){
    const l = arr(v), r = l.find(function(x){ return x.id === s(id); });
    if (!r) { err = 'That auto e-mail is not there any more.'; return undefined; }
    if (!canManage(r, who)) { err = 'Only an admin or the person who made it can change it.'; return undefined; }
    if (r.status === 'archived' && to !== 'archived') { err = 'It is archived.'; return undefined; }
    r.status = to; r.updatedAt = at; r.updatedBy = { name: s(who.name) || low(who.email), email: low(who.email) };
    if (to === 'archived') { r.archivedAt = at; r.archivedBy = r.updatedBy.name; }
    r.history = arr(r.history).concat([{ at: at, by: r.updatedBy.name, what: to === 'paused' ? '⏸ Paused' : to === 'active' ? '▶ Resumed' : '🗄 Archived (kept, never deleted)' }]).slice(-40);
    result = r; return l;
  });
  if (err) return { status: 409, out: { ok: false, error: err } };
  return { status: 200, out: { ok: true, rule: result } };
}
async function preview(body){
  const c = cleanRule(Object.assign({ name: 'Preview', subject: 'x', body: 'x' }, obj(body && body.rule), { name: s(obj(body && body.rule).name) || 'Preview' }));
  const rule = c.rule || Object.assign({ to: 'customer' }, obj(body && body.rule));
  let data = await D.data(); if (rule.to === 'sub' || rule.to === 'supplier') { try { data = Object.assign({}, data, await D.vendors()); } catch (e) {} }
  const p = arr(data.projects).find(function(x){ return s(x.id) === s(body && body.pid); }) || null;
  const rc = p ? recipients(data, p, rule.to) : [];
  const r = render(rule, data, p, rc[0] || null, {});
  return { status: 200, out: { ok: true, subject: r.subject, text: r.text, fields: r.fields, to: rc.map(function(x){ return x.email; }), noAddress: !!p && !rc.length } };
}

module.exports = { customerOf, KEY, STATE, TRIGGERS, FIELDS, TO, MERGE, cleanRule, recipients, applies, fieldsFor, merge, render, eventsFor, draft, tick, onApproved, list, save, setStatus, preview, canManage, _D: D };
