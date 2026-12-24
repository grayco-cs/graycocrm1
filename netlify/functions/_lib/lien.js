/* netlify/functions/_lib/lien.js — patch AUTO-LIEN: sub lien waivers, OPTIONAL (owner 10/24: "most subs do not have to
   sign lien waivers"). Default OFF for every sub and every job.
     • Turned ON for a sub (always ask this sub) or for a job (every sub on this job): when that sub's invoice is
       approved, a CONDITIONAL waiver (on progress payment, for that invoice's amount) is requested; when the job
       reaches closeout, a FINAL waiver (for everything approved on the job). Only then do the Friday pay list and the
       closeout checklist show a missing waiver.
     • Anyone in the office can press "📝 Request lien waiver" on a sub's check (the Friday pay list) or at closeout,
       whatever the setting.
     • The sub gets a private link: they read it and sign online (typed name + "I agree"), or upload their own signed
       PDF. No sign-in. The link opens only that one waiver.
     • First contact rule: the FIRST request to a sub (by e-mail address) waits on the approvals list (office or an
       admin approves); later requests to the same sub go out by themselves. ⏸ Data-entry mode: nothing is sent.
     • The sub portal is never mentioned to a customer; nothing here goes to a customer at all.
   Data (gc_kv): "gc_lien_waivers" (list; the link's token is kept only as a SHA-256 hash), "gc_lien_settings"
   ({ subs: { <subKey>: true }, jobs: { <pid>: true } }), changed only through kvListUpdate / this file.
   The waiver wording is a plain conditional / final release — have GrayCo's lawyer check it (owner checklist).
   patch SUBPAPERS (owner 12/10): every waiver is in the sub's GrayCo Portal whatever the e-mail does (no e-mail on file → a full record,
   status no_email; ⏸ data-entry mode → the records are still made, only the sends wait). COMMERCIAL jobs (p.isCommercial / p.commercial)
   are ON by default — conditional per pay (as before), an UNCONDITIONAL one after the payment is recorded (portal only, never e-mailed:
   status 'posted'), the final at closeout — but only for approvals / payments / closeouts AFTER settings.comSince (stamped by the first
   run of this release; never a backfill). A job turned off is kept in settings.jobsOff (archived, never purged). The existing waiver
   e-mails are unchanged. */
'use strict';
const crypto = require('crypto');
const A = require('./auto-common.js');
const { s, low, num, usd, arr, ymd, esc, clip, pidOf, okEmail } = A;
const KEY = 'gc_lien_waivers', SKEY = 'gc_lien_settings', KIND = 'sub_lien_request';
const SINCE = '2026-10-24';   /* only invoices approved / jobs closed from the day this went in — never the old ones */
const OFFICE_FROM = 'GrayCo Construction Services <office@grayco-cs.com>';
function hash(t){ return crypto.createHash('sha256').update(String(t)).digest('hex'); }
function newToken(){ return crypto.randomBytes(24).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function signLink(token){ return A.crmBase() + '/.netlify/functions/lien?t=' + encodeURIComponent(token); }   /* old links: lien.js redirects them into the portal */
/* patch PORTALDOCS2 (owner 12/2): the e-mail's button opens the waiver in the sub's GrayCo Portal — they sign there, never on a page of its own */
function portalLink(w){ return require('../portal-access.js')._core.portalBase() + '/#job=' + encodeURIComponent(s(w.pid)) + '&sign=' + encodeURIComponent('lw:' + s(w.id)); }
function subKey(subId, name){ return s(subId) ? 'id:' + s(subId) : 'n:' + low(name).replace(/\s+/g, ' '); }
function isSubInv(r){ return /sub/.test(low(r.type)) || (!s(r.type) && !!(r.sub || r.subId)); }
function approvedRaw(r, appr){   /* patch SUBPAPERS: the approval's own time (ISO when there is one) — approvedAt() is its day */
  if (!r || r.deleted === true || r._pmDenied === true || /denied|void|deleted|cancel|declin/.test(low(r.status))) return '';
  const a = appr && /approved|paid|scheduled|written/.test(low(appr.status)) ? appr : null;
  if (!(a || r._pmApproved === true || /approved|paid|scheduled|written/.test(low(r.status)))) return '';
  return s((a && (a.pmDecidedAt || a.decidedAt || a.approvedAt)) || r._pmDecidedAt || r.approvedAt || r.paidDate || r.date || r.created || r.createdAt);
}
function approvedAt(r, appr){ const v = approvedRaw(r, appr); return v ? ymd(v) : ''; }
function closedRaw(p){
  if (!p || p.importedHistory === true || p.noSend === true || p.historyOnly === true) return '';
  const done = num(p.pct) >= 100 || s(p.jobStage) === 'complete' || /^(complete|completed|closed|done)$/i.test(s(p.status));
  return done ? s(p.completedAt || p.completionDate || p.closeoutAt || p.substantialAt || p.updatedAt) : '';
}
function closedAt(p){ const v = closedRaw(p); return v ? ymd(v) : ''; }
/* patch SUBPAPERS: the payment recorded on a sub's invoice (paid status or a paid date) — when */
function paidRaw(r, appr){
  if (!r || r.deleted === true || r._pmDenied === true || /denied|void|deleted|cancel|declin/.test(low(r.status))) return '';
  const st = low(r.status) + ' ' + low(appr && appr.status), d = s(r.paidAt || r.paidDate || r.datePaid || r.checkDate || (appr && appr.paidAt));
  if (/unpaid|partial/.test(st) && !s(r.paidDate || r.paidAt)) return '';
  return (/paid/.test(st) || !!s(r.paidDate || r.paidAt)) ? d : '';
}
function isCommercial(p){ return !!p && (p.isCommercial === true || p.commercial === true); }   /* the same test as 🦺 safety-core.js (job scope) */
/* strictly after the start stamp: a full time is compared as a time; a date alone must be a LATER day (an event that day could be older) */
function after(v, since){
  v = s(v); since = s(since); if (!v || !since) return false;
  if (v.length > 10 && isFinite(Date.parse(v))) return Date.parse(v) > Date.parse(since);
  return v.slice(0, 10) > since.slice(0, 10);
}
function isOn(v){ return v === true || !!(v && typeof v === 'object' && v.on !== false); }
async function settings(){
  const C = A.core(); let v = null;
  try { v = (await C.kvRead([SKEY]))[SKEY]; } catch (e) {}
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
  const o = function(k){ return (v && v[k] && typeof v[k] === 'object') ? v[k] : {}; };
  return { subs: o('subs'), jobs: o('jobs'), jobsOff: o('jobsOff'), comSince: s(v && v.comSince) };   /* patch SUBPAPERS: jobsOff, comSince */
}
function sbUrl(){ return (process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function svc(){ return s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); }
function H(extra){ const k = svc(); return Object.assign(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(k) ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k }, { 'Content-Type': 'application/json' }, extra || {}); }
async function writeSettings(next){
  const r = await fetch(sbUrl() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: H({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify({ key: SKEY, value: JSON.stringify(next), updated_at: new Date().toISOString() }) });
  return r.ok;
}
async function toggle(kind, key, on, who){
  const cur = await settings();
  const next = { subs: Object.assign({}, cur.subs), jobs: Object.assign({}, cur.jobs), jobsOff: Object.assign({}, cur.jobsOff), comSince: cur.comSince || undefined, by: s(who && (who.name || who.email)), at: new Date().toISOString() };
  const m = kind === 'job' ? next.jobs : next.subs;
  if (on) m[key] = { on: true, by: next.by, at: next.at }; else delete m[key];
  if (kind === 'job') { if (on) delete next.jobsOff[key]; else next.jobsOff[key] = { off: true, by: next.by, at: next.at }; }   /* patch SUBPAPERS: a commercial job turned off stays off */
  return (await writeSettings(next)) ? next : null;
}
function onFor(st, subId, subName, pid){ return !!(isOn(st.jobs[s(pid)]) || isOn(st.subs[subKey(subId, subName)]) || (subName && isOn(st.subs[subKey('', subName)]))); }
/* patch SUBPAPERS: ON by default for a commercial job (not turned off) — only for events after comSince (the caller checks the time) */
/* patch SUBREVIEW (owner 12/14): lien waivers are OFF by default for EVERY job, commercial too — the PM or an admin turns them on per job
   (settings.jobs[pid]); a commercial job is no longer on by itself. isCommercial() stays for the CRM's hint ("commercial job — turn it on?"). */
function comOn(st, p){ return false; }
async function list(){ const C = A.core(); const cur = await C.kvListRead(KEY); return cur ? cur.list : null; }
/* the sub's contact, from the CRM's subs / vendors lists */
function subContact(data, subId, name){
  const all = arr(data.subs).concat(arr(data.vendors));
  const nm = low(name);
  const r = all.find(function(x){ return subId && s(x.id) === s(subId); }) || all.find(function(x){ return nm && (low(x.name) === nm || low(x.company) === nm); });
  const e = r && s(r.email || r.contactEmail || r.billingEmail);
  return { id: s(r && r.id) || s(subId), name: s((r && (r.company || r.name)) || name), email: okEmail(e) ? low(e) : '' };
}
function waiverText(w){
  if (s(w.wording)) { try { return require('./offfeat.js').fill(w.wording, { AMOUNT: usd(w.amount), JOB: s(w.jobName) + (w.jobAddress ? ', ' + s(w.jobAddress) : ''), THROUGH: s(w.through), INVOICE: w.invNum ? ' (invoice ' + s(w.invNum) + ')' : '', PAYER: 'GrayCo Construction Services', CLAIMANT: s(w.sub), DATE: s(w.createdAt).slice(0, 10) }); } catch (e) {} }   /* patch OFFFEAT: the office's edited wording, frozen on the waiver when it was asked for */
  const amt = usd(w.amount), job = esc(w.jobName) + (w.jobAddress ? ', ' + esc(w.jobAddress) : '');
  if (w.kind === 'unconditional') return '<p><b>Unconditional Waiver and Release on Progress Payment</b></p><p>The undersigned has been paid <b>' + amt + '</b> by GrayCo Construction Services for labor, services, equipment or materials furnished to the job of <b>' + job + '</b> through <b>' + esc(w.through || '') + '</b>' + (w.invNum ? ' (invoice ' + esc(w.invNum) + ')' : '') + ', and releases any mechanic’s lien, notice, stop notice or payment bond right the undersigned has on that job to the extent of that payment.</p><p>It does not cover retention, extras or work after that date, or amounts not yet paid. Sign this only once the payment has been received.</p>';   /* patch SUBPAPERS */
  if (w.kind === 'final') return '<p><b>Conditional Waiver and Release on Final Payment</b></p><p>Upon receipt by the undersigned of a payment from GrayCo Construction Services in the amount of <b>' + amt + '</b>, this document becomes effective to release any mechanic’s lien, notice, stop notice or payment bond right the undersigned has on the job of <b>' + job + '</b>, for all labor, services, equipment and materials furnished to that job.</p><p>This release is conditional: it has no effect unless and until that payment is actually received.</p>';
  return '<p><b>Conditional Waiver and Release on Progress Payment</b></p><p>Upon receipt by the undersigned of a payment from GrayCo Construction Services in the amount of <b>' + amt + '</b> for labor, services, equipment or materials furnished to the job of <b>' + job + '</b> through <b>' + esc(w.through || '') + '</b>' + (w.invNum ? ' (invoice ' + esc(w.invNum) + ')' : '') + ', this document becomes effective to release any mechanic’s lien, notice, stop notice or payment bond right the undersigned has on that job, to the extent of that payment only.</p><p>It does not cover retention, extras or work after that date, or amounts not yet paid. This release is conditional: it has no effect unless and until that payment is actually received.</p>';
}
function requestHtml(w, link){
  return '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#14202E;font-size:15px;line-height:1.5">' +
    '<p>Hello ' + esc(w.sub || '') + ',</p>' +
    '<p>GrayCo Construction Services asks for a <b>' + (w.kind === 'final' ? 'final' : 'conditional') + ' lien waiver</b> for <b>' + esc(w.jobName) + '</b>' + (w.jobAddress ? ' (' + esc(w.jobAddress) + ')' : '') + ', amount <b>' + usd(w.amount) + '</b>' + (w.invNum ? ', your invoice ' + esc(w.invNum) : '') + '. It only takes effect once you have been paid.</p>' +
    '<p style="text-align:center;margin:22px 0"><a href="' + esc(link) + '" style="background:#D4A017;color:#0F1D2F;font-weight:bold;text-decoration:none;padding:12px 20px;border-radius:10px;display:inline-block">Sign in your GrayCo portal</a></p>' +
    '<p>Sign in to your GrayCo Portal (or use the sign-in link GrayCo sent you) and the waiver opens; you sign it there and can download your signed copy there any time. Questions? Reply to this e-mail or call the office at 901-585-0944.</p>' +
    '<p style="font-size:13px;color:#55626F">Send all invoices and pay requests to <b>invoices@grayco-cs.com</b> (include the job name/PO).</p></div>';
}
async function contacted(email){
  const l = await list() || [];
  if (l.some(function(w){ return low(w.subEmail) === low(email) && w.portalOnly !== true && /^(sent|signed|uploaded)$/.test(s(w.status)); })) return true;   /* patch SUBPAPERS: a portal-only waiver was never e-mailed */
  const C = A.core(), q = await C.kvListRead(C.AQ_KEY);
  return !!(q && q.list.some(function(x){ return x && x.kind === KIND && x.status === 'sent' && low(x.to) === low(email); }));
}
/* patch SUBQUIET: the waiver request goes through the sub-notice gate (kind lien_waiver — on the urgent list by default: its private link is
   in the e-mail only, and the sub is not paid without it). Quiet hours / the one-a-day cap → it waits for the morning bundle (same link). */
async function sendNow(w, html){
  if (await A.paused()) return { ok: false, error: 'Data-entry mode is on — nothing is sent to subs.' };
  let g = null;
  try { g = await require('./subnotify.js').send({ kind: 'lien_waiver', to: w.subEmail, subject: clip('Lien waiver to sign — ' + (w.jobName || 'GrayCo job') + ' (' + usd(w.amount) + ')', 200), html: require('./brand.js').shell(html, { sender: false }),
    portalDone: true, ref: 'lien|' + s(w.id), send: async function(){ const r = await sendRaw(w, html); return !!(r && r.ok); } }); } catch (e) { return sendRaw(w, html); }
  if (g.mail === 'sent' || g.mail === 'queued') return { ok: true, queued: g.mail === 'queued' || undefined };
  if (g.mail === 'portal') return { ok: false, error: 'Not sent: lien waivers are off the 📬 Urgent for subs list (the link is only in this e-mail).' };
  return { ok: false, error: 'The e-mail did not go out.' };
}
async function sendRaw(w, html){
  if (await A.paused()) return { ok: false, error: 'Data-entry mode is on — nothing is sent to subs.' };
  const key = s(process.env.RESEND_API_KEY); if (!key || s(process.env.PORTAL_MAIL_OFF) === '1') return { ok: false, error: 'E-mail is not set up (RESEND_API_KEY).' };
  try {
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: OFFICE_FROM, reply_to: 'office@grayco-cs.com', to: [w.subEmail], subject: clip('Lien waiver to sign — ' + (w.jobName || 'GrayCo job') + ' (' + usd(w.amount) + ')', 200), html: require('./brand.js').shell(html, { sender: false }) }) });   /* patch LOGO: the logo header */
    return r.ok ? { ok: true } : { ok: false, error: (require('./personwall.js').capped(r) || {}).error || 'The e-mail did not go out (' + r.status + ').' };
  } catch (e) { return { ok: false, error: 'The e-mail did not go out (no answer).' }; }
}
async function patchWaiver(id, fn){
  const C = A.core();
  let out = null;
  const r = await C.kvListUpdate(KEY, function(l){
    const x = l.find(function(y){ return y && s(y.id) === id; }); if (!x) return null;
    if (fn(x) === false) return null; x.updatedAt = new Date().toISOString(); out = x; const stamp = x.updatedAt;
    return { list: l, check: function(l2){ const z = l2.find(function(y){ return y && s(y.id) === id; }); return !!(z && z.updatedAt === stamp); }, result: x };
  });
  return r && r.ok ? (out || r.result) : null;
}
/* create (once) and send / queue one waiver request. o: { kind, invId?, pid, sub, subId, amount, through, invNum, by } */
async function request(o, data){
  const C = A.core();
  data = data || await C.crmData(true);
  const p = o.pid ? C.findProject(data, o.pid) : null;
  const sc = subContact(Object.assign({ subs: [], vendors: [] }, data), o.subId, o.sub);
  const id = o.kind === 'final' ? 'LWf_' + s(o.pid) + '_' + subKey(sc.id, sc.name).replace(/[^A-Za-z0-9_.:-]/g, '_') : o.kind === 'unconditional' ? 'LWu_' + s(o.invId) : 'LWc_' + s(o.invId);
  const cur = await list(); if (!cur) return { ok: false, error: 'The waiver list could not be read.' };
  const had = cur.find(function(w){ return s(w.id) === id; });
  if (had && had.status !== 'no_email' && !o.again) return { ok: true, already: true, waiver: strip(had) };
  const token = newToken(), now = new Date().toISOString();
  const w = { id: id, kind: o.kind === 'final' ? 'final' : o.kind === 'unconditional' ? 'unconditional' : 'conditional', invId: s(o.invId), invNum: s(o.invNum), pid: s(o.pid), jobName: s(p && p.name), jobAddress: s(p && (p.address || p.jobAddress)),
    sub: sc.name, subId: sc.id, subEmail: sc.email, amount: Math.round(num(o.amount) * 100) / 100, through: ymd(o.through) || require('./memday.js').day(0, now), tokenHash: hash(token),
    status: 'new', requestedBy: s(o.by) || 'CRM (automatic)', createdAt: now, updatedAt: now };
  if (o.auto) w.auto = s(o.auto);   /* patch SUBPAPERS: 'commercial' = made by the commercial default */
  /* patch SUBPAPERS (owner 12/10: "lien waivers show in the portal whatever the e-mail does"): no e-mail on file → the FULL waiver is saved
     (status no_email — it is in their portal to sign); the office to-do is as before. An UNCONDITIONAL waiver is portal only: never e-mailed. */
  const portalOnly = w.kind === 'unconditional';
  if (!sc.email || portalOnly) {
    if (!sc.email && !portalOnly) await A.todo('lien_noemail_' + id, '📝 Lien waiver for ' + (sc.name || 'a sub') + ' — no e-mail on file', { pid: o.pid, by: 'CRM (lien waivers)', note: 'It waits in their GrayCo Portal. Add the sub’s e-mail (Subs tab), then press Request lien waiver again.' });
    delete w.tokenHash; w.status = portalOnly ? 'posted' : 'no_email'; if (portalOnly) w.portalOnly = true;
    if (!had || had.status === 'no_email') await C.kvListUpdate(KEY, function(l){ const h2 = l.find(function(x){ return s(x.id) === id; }); if (h2 && h2.status !== 'no_email') return null;
      return { list: l.filter(function(x){ return s(x.id) !== id; }).concat([w]), check: function(l2){ return l2.some(function(x){ return s(x.id) === id && x.createdAt === now; }); } }; });
    if (portalOnly) return { ok: true, posted: true, waiver: strip(w) };
    return { ok: false, noEmail: true, error: 'No e-mail on file for ' + (sc.name || 'this sub') + ' — it waits in their GrayCo Portal.', waiver: strip(w) };
  }
  try { const Wd = await require('./offfeat.js').wording(), wk = w.kind === 'final' ? 'sub_final' : 'sub_conditional'; if (Wd.custom[wk]) w.wording = Wd.texts[wk]; } catch (e) {}   /* patch OFFFEAT: edited wording (else the built-in text below) */
  const put = await C.kvListUpdate(KEY, function(l){ let rest = l.filter(function(x){ return s(x.id) !== id; });
    /* patch PORTALDOCS (owner 12/2): "Request again" never overwrites the earlier waiver any more. It is archived under <id>_v<n>: a SIGNED /
       uploaded one is kept as it is (the new one is v2 beside it); an unsigned one is marked replaced — its link then says "This document was
       replaced" and can no longer be signed (sign / upload below). */
    const cur = l.find(function(x){ return s(x.id) === id; });
    if (cur && o.again && s(cur.status) !== 'no_email') {
      const ag = require('../../../docver-core.js').lienAgain(cur, now), v = (+cur.version || 1), aid = id + '_v' + v;
      const arch = Object.assign({}, cur, { id: aid, archivedFrom: id, version: v, updatedAt: now }, ag.action === 'beside' ? { keptSigned: true } : { status: 'replaced', prevStatus: s(cur.status), replacedBy: id, replacedAt: now, replacedByVersion: v + 1 });
      rest = rest.filter(function(x){ return s(x.id) !== aid; }).concat([arch]);
      w.version = v + 1; w.prevId = aid; w.prevSigned = ag.action === 'beside' ? true : undefined;
    }
    return { list: rest.concat([w]), check: function(l2){ const z = l2.find(function(x){ return s(x.id) === id; }); return !!(z && z.tokenHash === w.tokenHash); } }; });
  if (!put.ok) return { ok: false, error: 'Could not save the waiver.' };
  const html = requestHtml(w, portalLink(w));
  if (!o.viaApproval && await contacted(sc.email)) {   /* patch OFFFEAT: a request from the job page's ⚖️ Liens & waivers always waits on ✅ Approvals */
    const sent = await sendNow(w, html);
    await patchWaiver(id, function(x){ if (sent.ok) { x.status = 'sent'; x.sentAt = new Date().toISOString(); } else x.lastError = sent.error; });
    return { ok: sent.ok, sent: sent.ok, error: sent.error, waiver: strip(Object.assign(w, { status: sent.ok ? 'sent' : 'new' })) };
  }
  if (await A.paused()) return { ok: false, error: 'Data-entry mode is on — nothing is sent to subs.', waiver: strip(w) };
  /* a first request to this sub is already waiting on approvals: hold this one; it goes out once that one is approved */
  const Cq = await C.kvListRead(C.AQ_KEY);
  if (Cq && Cq.list.some(function(x){ return x && x.kind === KIND && (x.status === 'waiting' || x.status === 'sending') && (o.viaApproval ? s((x.meta || {}).waiverId) === id : low(x.to) === sc.email); }))
  {
    /* patch PORTALDOCS: "Request again" while this waiver's own e-mail still waits on ✅ Approvals — that waiting e-mail now carries the NEW
       version's link (the old link only says "replaced"); still nothing is sent until a person approves it */
    if (o.again && o.viaApproval) { try { await C.kvListUpdate(C.AQ_KEY, function(l){ const it = l.find(function(x){ return x && x.kind === KIND && x.status === 'waiting' && s((x.meta || {}).waiverId) === id; }); if (!it) return null;
      const nl = encodeURIComponent(token); Object.keys(it).forEach(function(k){ if (typeof it[k] === 'string') it[k] = it[k].replace(/(lien\?t=)[A-Za-z0-9_%-]+/g, '$1' + nl); });   /* every copy of the old link (html, text, preview) */
      it.html = html; it.updatedAt = new Date().toISOString(); it.note = 'Updated to version ' + (w.version || 2) + ' of the waiver';
      return { list: l, check: function(l2){ return l2.some(function(y){ return y && y.id === it.id && y.html === html; }); } }; }); } catch (e) {} }
    return { ok: true, held: true, waiver: strip(w) };
  }
  const qok = await C.queueApproval({ id: 'appr_lien_' + id, kind: KIND, pid: s(o.pid), jobName: w.jobName, pm: null, officeOk: true, to: sc.email,
    title: '📝 Lien waiver request (' + (o.viaApproval ? '' : 'first one ') + 'to ' + sc.name + ') — ' + (w.jobName || 'job') + ' ' + usd(w.amount),
    subject: 'Lien waiver to sign — ' + (w.jobName || 'GrayCo job') + ' (' + usd(w.amount) + ')', html: html, attachments: [], meta: { waiverId: id, sub: sc.name, by: s(o.by) || 'auto-lien' } });
  if (qok) await patchWaiver(id, function(x){ x.status = 'waiting_approval'; });
  return { ok: !!qok, queued: !!qok, waiver: strip(Object.assign(w, { status: 'waiting_approval' })) };
}
/* the approvals list approved the first request: send it now */
async function onApproved(item){
  const id = s((item.meta || {}).waiverId);
  const l = await list() || []; const w = l.find(function(x){ return s(x.id) === id; });
  if (!w) return { ok: false, error: 'That waiver is no longer in the list.' };
  if (/^(signed|uploaded)$/.test(s(w.status))) return { ok: true, skipped: 'already signed' };
  const sent = await sendNow(Object.assign({}, w, { subEmail: s(item.to) || w.subEmail }), s(item.html));
  if (!sent.ok) return sent;
  await patchWaiver(id, function(x){ x.status = 'sent'; x.sentAt = new Date().toISOString(); x.subEmail = low(item.to) || x.subEmail; });
  return { ok: true };
}
function strip(w){ const o = Object.assign({}, w); delete o.tokenHash; delete o.file; return o; }
/* the hourly pass (only for subs / jobs with waivers ON) */
async function run(opts){
  opts = opts || {};
  const C = A.core(), rep = { ok: true, requested: 0, queued: 0, sent: 0, noEmail: 0 };
  /* patch SUBPAPERS (owner 12/10): ⏸ data-entry mode no longer stops the pass — the waivers are still made (they are in the portal);
     only the sends wait (the held notices / held requests below, and request() itself sends nothing while paused) */
  const paused = await A.paused();
  if (paused) rep.dataEntryMode = true;
  try { if (!paused && !A.central().wd.match(/Sat|Sun/)) rep.subSign = await require('./subsign.js').flushHeld(); } catch (e) {}   /* patch PORTALDOCS2: held "to sign" notices — no new timer */
  const tally = async function(res){ if (res.queued) rep.queued++; else if (res.held) rep.held = (rep.held || 0) + 1; else if (res.sent) rep.sent++; else if (res.noEmail) rep.noEmail++; else if (res.posted) rep.posted = (rep.posted || 0) + 1; if (!res.already) rep.requested++; };
  /* held requests: once that sub has been contacted, send them (each with a fresh link) */
  for (const w of (paused ? [] : (await list() || []))) {
    if (s(w.status) !== 'new' || !okEmail(w.subEmail)) continue;
    if (!(await contacted(w.subEmail))) {   /* made while paused, never queued: the first request goes to approvals now */
      const q0 = await C.kvListRead(C.AQ_KEY);
      if (q0 && q0.list.some(function(x){ return x && x.kind === KIND && (x.status === 'waiting' || x.status === 'sending') && low(x.to) === low(w.subEmail); })) continue;
      const tk = newToken(), y0 = await patchWaiver(w.id, function(y){ if (s(y.status) !== 'new') return false; y.tokenHash = hash(tk); });
      if (!y0) continue;
      const qok = await C.queueApproval({ id: 'appr_lien_' + w.id + '_' + Date.now().toString(36), kind: KIND, pid: s(w.pid), jobName: w.jobName, pm: null, officeOk: true, to: w.subEmail,
        title: '📝 Lien waiver request (first one to ' + w.sub + ') — ' + (w.jobName || 'job') + ' ' + usd(w.amount), subject: 'Lien waiver to sign — ' + (w.jobName || 'GrayCo job') + ' (' + usd(w.amount) + ')',
        html: requestHtml(y0, portalLink(y0)), attachments: [], meta: { waiverId: w.id, sub: w.sub, by: 'auto-lien' } });
      if (qok) { await patchWaiver(w.id, function(y){ y.status = 'waiting_approval'; }); rep.queued++; }
      continue;
    }
    const token = newToken();
    const x = await patchWaiver(w.id, function(y){ if (s(y.status) !== 'new') return false; y.tokenHash = hash(token); });
    if (!x) continue;
    const sent = await sendNow(x, requestHtml(x, portalLink(x)));
    await patchWaiver(w.id, function(y){ if (sent.ok) { y.status = 'sent'; y.sentAt = new Date().toISOString(); y.lastError = ''; } else y.lastError = sent.error; });
    if (sent.ok) rep.sent++;
  }
  const st = await settings();
  /* patch SUBPAPERS: the commercial default starts now — the first run of this release stamps comSince; nothing before it is ever asked */
  if (!st.comSince) { const stamp = new Date().toISOString(); if (await writeSettings(Object.assign({}, st, { comSince: stamp }))) st.comSince = stamp; }
  const data = await C.crmData(true);
  const extra = await C.kvRead(['subs', 'vendors', 'gc_sub_approvals']);
  Object.assign(data, { subs: extra.subs, vendors: extra.vendors });
  try { rep.safety = await require('./subsign.js').safetyRun(data); } catch (e) { rep.safety = { error: s(e && e.message) }; }   /* patch SUBPAPERS: the yearly safety acknowledgment (portal only) */
  const pById = {}; arr(data.projects).forEach(function(p){ if (p && s(p.id)) pById[s(p.id)] = p; });
  const anyCom = !!st.comSince && Object.keys(pById).some(function(k){ return comOn(st, pById[k]); });
  if (!Object.keys(st.subs).length && !Object.keys(st.jobs).length && !anyCom) return Object.assign(rep, { off: 'no sub or job has lien waivers turned on' });
  const appr = {}; arr(extra.gc_sub_approvals).forEach(function(a){ if (a && a.invId) appr[s(a.invId)] = a; });
  const have = {}; (await list() || []).forEach(function(w){ have[s(w.id)] = 1; });
  const invs = C.listOf(data, ['invs', 'invoices']).filter(isSubInv);
  for (const r of invs) {
    const at = approvedAt(r, appr[s(r.id)]); if (!at || at < SINCE || r.importedHistory === true) continue;
    const pj = pById[pidOf(r)], explicit = onFor(st, r.subId, r.sub, pidOf(r)), dflt = comOn(st, pj);
    const base = { invId: s(r.id), invNum: s(r.invNum || r.num || r.number), pid: pidOf(r), sub: s(r.sub || r.vendor), subId: s(r.subId), amount: num(r.amt != null ? r.amt : r.amount) };
    if ((explicit || (dflt && after(approvedRaw(r, appr[s(r.id)]), st.comSince))) && !have['LWc_' + s(r.id)]) {
      await tally(await request(Object.assign({ kind: 'conditional', through: r.date || r.invDate || at, auto: explicit ? undefined : 'commercial' }, base), data));
      have['LWc_' + s(r.id)] = 1;
    }
    /* patch SUBPAPERS: NEW — the unconditional waiver once the payment is recorded (after comSince only, for every job with waivers on) */
    const pd = paidRaw(r, appr[s(r.id)]);
    if (pd && (explicit || dflt) && after(pd, st.comSince) && !have['LWu_' + s(r.id)]) {
      await tally(await request(Object.assign({ kind: 'unconditional', through: r.date || r.invDate || at, auto: explicit ? undefined : 'commercial' }, base), data));
      have['LWu_' + s(r.id)] = 1;
    }
  }
  for (const p of arr(data.projects)) {
    const ca = closedAt(p); if (!ca || ca < SINCE) continue;
    const comNew = comOn(st, p) && after(s(p.completedAt || p.completionDate || p.closeoutAt || p.substantialAt), st.comSince);   /* patch SUBPAPERS: a commercial job CLOSED after comSince (its close date — never updatedAt, which any later edit moves) */
    const bySub = {};
    invs.forEach(function(r){ if (pidOf(r) !== s(p.id) || !approvedAt(r, appr[s(r.id)])) return; const k = subKey(r.subId, r.sub); (bySub[k] = bySub[k] || { sub: s(r.sub || r.vendor), subId: s(r.subId), amount: 0 }).amount += num(r.amt != null ? r.amt : r.amount); });
    for (const k of Object.keys(bySub)) {
      const b = bySub[k]; if (!onFor(st, b.subId, b.sub, p.id) && !comNew) continue;
      const fid = 'LWf_' + s(p.id) + '_' + k.replace(/[^A-Za-z0-9_.:-]/g, '_');
      if (have[fid]) continue;
      await tally(await request({ kind: 'final', pid: s(p.id), sub: b.sub, subId: b.subId, amount: b.amount, through: ca, auto: onFor(st, b.subId, b.sub, p.id) ? undefined : 'commercial' }, data));
      have[fid] = 1;
    }
  }
  return rep;
}
/* the sub's side (no sign-in: the token) */
async function byToken(t){ const h = hash(s(t)); const l = await list() || []; return l.find(function(w){ return w && w.tokenHash && w.tokenHash === h; }) || null; }
/* patch PORTALDOCS: a replaced waiver's link — never signed; it points to the new version (sent to the sub's e-mail on file) */
const REPLACED_MSG = 'This document was replaced — open the new one. GrayCo sent the new version to your e-mail on file.';
function replacedOut(w){ return { ok: false, status: 409, replaced: true, error: REPLACED_MSG, replacedAt: s(w.replacedAt).slice(0, 10), newVersion: w.replacedByVersion || 0 }; }
async function sign(t, name, title, ip, agent){
  const w = await byToken(t); if (!w) return { ok: false, status: 404, error: 'This link is not valid any more. Ask GrayCo for a new one.' };
  if (s(w.status) === 'replaced') return replacedOut(w);
  if (/^(signed|uploaded)$/.test(s(w.status))) return { ok: true, already: true, waiver: strip(w) };
  if (s(name).length < 3) return { ok: false, status: 400, error: 'Type your full name to sign.' };
  const x = await patchWaiver(w.id, function(y){ if (/^(signed|uploaded|replaced)$/.test(s(y.status))) return false; y.status = 'signed'; y.signedAt = new Date().toISOString(); y.signerName = clip(name, 80); y.signerTitle = clip(title, 80); y.ip = clip(ip, 60); y.agent = clip(agent, 160); y.textHash = hash(waiverText(y)); });
  return x ? { ok: true, waiver: strip(x) } : { ok: false, status: 409, error: 'Could not save it — try again.' };
}
async function upload(t, b64, fileName, ip){
  const w = await byToken(t); if (!w) return { ok: false, status: 404, error: 'This link is not valid any more. Ask GrayCo for a new one.' };
  if (s(w.status) === 'replaced') return replacedOut(w);   /* patch PORTALDOCS */
  let buf; try { buf = Buffer.from(s(b64).replace(/^data:[^,]*,/, ''), 'base64'); } catch (e) { buf = null; }
  if (!buf || buf.length < 100 || buf.length > 8 * 1024 * 1024) return { ok: false, status: 400, error: 'Upload a PDF or photo under 8 MB.' };
  const pdf = buf.slice(0, 4).toString() === '%PDF', img = buf[0] === 0xFF && buf[1] === 0xD8 || buf.slice(1, 4).toString() === 'PNG';
  if (!pdf && !img) return { ok: false, status: 400, error: 'Upload a PDF, JPG or PNG.' };
  const path = 'lien/' + w.id.replace(/[^A-Za-z0-9_.-]/g, '_') + '-' + Date.now().toString(36) + (pdf ? '.pdf' : img && buf[0] === 0xFF ? '.jpg' : '.png');
  const r = await fetch(sbUrl() + '/storage/v1/object/crm-files/' + path, { method: 'POST', headers: Object.assign(H(), { 'Content-Type': pdf ? 'application/pdf' : 'image/' + (buf[0] === 0xFF ? 'jpeg' : 'png'), 'x-upsert': 'true' }), body: buf });
  if (!r.ok) return { ok: false, status: 502, error: 'The upload did not go through — try again.' };
  const x = await patchWaiver(w.id, function(y){ if (s(y.status) === 'replaced') return false; y.status = 'uploaded'; y.uploadedAt = new Date().toISOString(); y.file = { ref: 'sb:crm-files/' + path, name: clip(fileName || 'waiver', 100) }; y.ip = clip(ip, 60); });
  return x ? { ok: true, waiver: strip(x) } : { ok: false, status: 409, error: 'Could not save it — try again.' };
}
/* what the CRM's office screens see */
async function forCrm(){
  const st = await settings();
  const l = (await list() || []).map(function(w){ const o = strip(w); if (w.file) o.hasFile = true; return o; });
  return { ok: true, waivers: l, settings: st, since: SINCE };
}
async function override(pid, who, reason){
  const id = 'LWo_' + s(pid), now = new Date().toISOString();
  const r = await A.core().kvListUpdate(KEY, function(l){ const rest = l.filter(function(x){ return s(x.id) !== id; }); return { list: rest.concat([{ id: id, kind: 'override', pid: s(pid), status: 'override', by: s(who && (who.name || who.email)), at: now, reason: clip(reason, 300) }]), check: function(l2){ return l2.some(function(x){ return s(x.id) === id && x.at === now; }); } }; });
  return r.ok;
}
/* patch PORTALDOCS2: a lien waiver posted / made in the CRM for a check (📄 Post a document, ✍️ Needs signature) and signed in the portal:
   the check's waiver (LWc_<invId>) gets the signed copy, so the pay list's "⚠ no lien waiver yet" clears (archive, never overwrite a signed one) */
async function fromPortal(rec, signed){
  const id = 'LWc_' + s(rec.invId), now = new Date().toISOString();
  const r = await A.core().kvListUpdate(KEY, function(l){
    const cur = l.find(function(x){ return s(x.id) === id; });
    if (cur && /^(signed|uploaded)$/.test(s(cur.status))) return null;
    const rest = l.filter(function(x){ return s(x.id) !== id; }).concat(cur ? [Object.assign({}, cur, { id: id + '_v' + (+cur.version || 1), archivedFrom: id, status: 'replaced', prevStatus: s(cur.status), replacedBy: id, replacedAt: now })] : []);
    const w = { id: id, kind: 'conditional', invId: s(rec.invId), pid: s(rec.pid), jobName: s(rec.jobName), jobAddress: s(rec.jobAddress), sub: s(rec.sub), subId: s(rec.subId), subEmail: s(rec.subEmail), amount: rec.amount || 0,
      status: 'signed', signedAt: s(signed.at), signerName: s(signed.name), esign: signed.esign, via: 'portal', fromSubSign: s(rec.id), file: { ref: s(signed.ref), name: s(signed.docName) }, version: cur ? (+cur.version || 1) + 1 : 1, createdAt: now, updatedAt: now };
    return { list: rest.concat([w]), check: function(l2){ return l2.some(function(x){ return s(x.id) === id && x.status === 'signed'; }); } };
  });
  return !!(r && r.ok);
}
module.exports = { portalLink, fromPortal, contacted, list, patch: patchWaiver, requestHtml, run, request, onApproved, sign, upload, byToken, forCrm, override, toggle, settings, waiverText, subKey, onFor, approvedAt, closedAt, KEY, SKEY, KIND, SINCE, hash, strip,
  comOn, isCommercial, after, paidRaw, approvedRaw, closedRaw, isOn };   /* patch SUBPAPERS */
