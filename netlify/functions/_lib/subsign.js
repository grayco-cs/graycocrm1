/* ============================================================================
   GrayCo — PAPERS A SUB SIGNS IN THEIR PORTAL.   netlify/functions/_lib/subsign.js   (patch PORTALDOCS2)

   Owner 12/2: "i need to be able to post documents lien waivers etc in the subs portals on jobs" · "i need to make lien waivers and documents
   and it notify sub to sign them from portal and email too" · "any documents needing signature go to email and portal and the email has a
   link to portal so they sign in portal and they can download their signed copy from portal".

   One shared list, gc_kv "gc_sub_sign" (changed only through portal.js kvListUpdate):
     { id, pid, jobName, jobAddress, po, subId, sub, subEmail, kind, label, title, docRef, docName, amount, invId, through, slot, version,
       prevId, status: 'pending' | 'signed' | 'replaced' | 'void', createdAt, by, mail: { state, at }, signed: { name, title, at, ip, ua,
       esign, ref, docName } , replacedBy, replacedAt }
   create()   a person posted a paper with ✍️ Needs signature (doc-post.js). The version rule (docver-core.js): an earlier UNSIGNED one in the
              same slot (same job + sub + kind + payment / title) is replaced (archived, its links say "replaced — sign the new one"); a
              SIGNED one stays and the new one is v2.
   notify()   the e-mail: its button opens the GrayCo Portal on that paper ("Sign in your GrayCo portal") — never a sign page of its own.
              The SAME gate as the automatic lien waivers (_lib/lien.js): the first paper to a sub waits on ✅ Approvals, later ones go out
              by themselves; data-entry mode holds it; a weekend holds it until Monday (lien.js run() — the existing hourly pass — sends
              it; ⚡ urgent goes at once); never to a customer (only the sub's own e-mail on file).
   forSub()   the portal's "✍️ Waiting for your signature" (+ the signed ones with ⬇ Download signed copy) — this sub's papers only; also
              the sub's lien waivers from _lib/lien.js (they sign in the portal too).
   sign()     in the portal only: typed name + agree + the E-SIGN consent (+ drawn signature) → the signed copy (PDF: the paper, the
              signature, the date, the IP, the E-SIGN record, the original file's SHA-256) stored in crm-files; a lien waiver for a check
              clears "⚠ no lien waiver yet" (the waiver list gets the signed file); the PM / office get a to-do; the sub a short
              "Signed — download your copy in the portal" e-mail. A replaced version can never be signed.
   patch SUBPAPERS (owner 12/10): forSub() also lists the waivers not e-mailed (new / waiting_approval / no_email / posted) as waiting for
   their signature; pendingPids() puts a job with a paper waiting for this sub in their portal (portal-access partnerCtx); a paper made
   with portalOnly is never e-mailed; safetyRun() — the yearly 🦺 safety acknowledgment (commercial jobs only, kind safety_ack, slot
   safety:<year>, the words of safety-core paper('sub_ack') EN / ES): in the portal only, signed there → a gc_sub_event 'safety_ack'
   the CRM files on the sub (sub.safetyAck), so 🦺 Safety docs shows it done.
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const A = require('./auto-common.js');
const { s, low, esc, usd, num, arr, clip, okEmail } = A;
const KEY = 'gc_sub_sign', KIND = 'sub_sign_request';
const OFFICE_FROM = 'GrayCo Construction Services <office@grayco-cs.com>';
/* patch DOCNAMES (owner 12/11): a sub's signed copy is named by the standard (docname-core.js) — "H206 Brinkley - Sub Lien Waiver - ABC Drywall LLC - SIGNED - 2027-03-05.pdf" */
function subSignedName(rec, at){
  try {
    const DN = require('../../../docname-core.js'), sd = DN.parse(rec.docName), job = { autoPO: rec.po, name: rec.jobName }, day = String(at || '').slice(0, 10);
    if (sd && !sd.company) return DN.name({ job: job, type: sd.key, n: sd.n, sub: rec.sub || sd.party, ref: sd.ref, form: sd.form, version: sd.version, signed: true, date: day });
    const type = { lien: 'Sub Lien Waiver', sub_agreement: 'Sub Contract', change_order: 'Sub Contract', work_order: 'Sub Contract', scope: 'Sub Scope' }[rec.kind] || 'Other';
    const n = /(?:#|\bno\.?\s*|\border\s+)(\d{1,4})\b/i.exec(String(rec.title || ''));
    const ref = rec.kind === 'change_order' ? 'CO ' + (n ? n[1] : '1') : rec.kind === 'work_order' ? 'WO ' + (n ? n[1] : '1') : '';
    return DN.name({ job: job, type: type, sub: type === 'Other' ? (rec.sub || '') + ' ' + String(rec.label || '') : rec.sub, ref: ref, signed: true, date: day });
  } catch (e) { return ''; }
}
const LABELS = { lien: 'Lien waiver', sub_agreement: 'Sub agreement', change_order: 'Change order', work_order: 'Work order', scope: 'Scope of work', doc: 'Document', safety_ack: 'Safety acknowledgment' };   /* + patch SUBPAPERS */
function DV(){ return require('../../../docver-core.js'); }
function L(){ return require('./lien.js'); }
function PA(){ return require('../portal-access.js')._core; }
function ID(){ return 'ss_' + crypto.randomBytes(9).toString('hex'); }
function kindOf(k){ k = low(k); if (/lien/.test(k)) return 'lien'; if (/sub.?agree/.test(k)) return 'sub_agreement'; if (/change.?order|^co$/.test(k)) return 'change_order'; if (/work.?order|^wo$/.test(k)) return 'work_order'; if (/scope/.test(k)) return 'scope'; return 'doc'; }
async function list(){ const r = await A.core().kvListRead(KEY); return r ? r.list : null; }
async function patch(id, fn){
  let out = null;
  const r = await A.core().kvListUpdate(KEY, function(l){ const x = l.find(function(y){ return y && s(y.id) === s(id); }); if (!x) return null;
    if (fn(x) === false) return null; x.updatedAt = new Date().toISOString(); out = x; const st = x.updatedAt;
    return { list: l, check: function(l2){ const z = l2.find(function(y){ return y && s(y.id) === s(id); }); return !!(z && z.updatedAt === st); } }; });
  return r && r.ok ? out : null;
}
function subOf(data, subId, name){
  const all = arr(data.subs).concat(arr(data.vendors)), nm = low(name);
  const r = all.find(function(x){ return subId && s(x.id) === s(subId); }) || all.find(function(x){ return nm && (low(x.name) === nm || low(x.company) === nm); });
  if (!r) return null;
  return { id: s(r.id), name: s(r.company || r.name), contact: s(r.contact || r.contactName), email: low(r.email || r.contactEmail || r.apEmail) };
}
/* the slot (the version rule's matching key): job + sub + kind + the payment (invId) or the title without version noise */
function slotOf(rec){ return 'ss:' + s(rec.pid) + ':' + s(rec.subId) + ':' + rec.kind + ':' + (s(rec.invId) ? 'inv:' + s(rec.invId) : s(rec.docSlot) || DV()._rest(rec.title)); }
/* the portal deep link: that paper on that job (the person signs in first if they are not; the page then lands on it) */
function deepLink(rec){ return PA().portalBase() + '/#job=' + encodeURIComponent(s(rec.pid)) + '&sign=' + encodeURIComponent(s(rec.id)); }
function mailHtml(rec, link){
  return A.shell('✍️ ' + rec.label + ' to sign', '<p>Hello' + (rec.contact ? ' ' + esc(rec.contact.split(' ')[0]) : '') + ',</p>' +
    '<p>GrayCo Construction Services posted <b>' + esc(rec.title) + '</b> for <b>' + esc(rec.jobName) + '</b>' + (rec.jobAddress ? ' (' + esc(rec.jobAddress) + ')' : '') + (rec.po ? ', PO ' + esc(rec.po) : '') +
    (rec.amount ? ', amount <b>' + usd(rec.amount) + '</b>' : '') + '. It waits for your signature in your GrayCo Portal.</p>' +
    (rec.version > 1 ? '<p>This is version ' + rec.version + (rec.prevSigned ? ' — the version you signed before stays on file.' : ' — it replaces the earlier unsigned one.') + '</p>' : '') +
    '<p style="text-align:center;margin:22px 0"><a href="' + esc(link) + '" style="background:#D4A017;color:#0F1D2F;font-weight:bold;text-decoration:none;padding:12px 20px;border-radius:10px;display:inline-block">Sign in your GrayCo portal</a></p>' +
    '<p>Sign in (or use the sign-in link GrayCo sent you) and the paper opens. After you sign, your signed copy is in the portal to download any time.</p>' +
    '<p style="font-size:13px;color:#55626F">Questions? Reply to this e-mail or call the office at 901-585-0944.</p>');
}
/* patch SUBQUIET: an automatic notice through the sub-notice gate — the paper is in their portal already; the e-mail only when urgent */
async function gateMail(to, subject, html, kind, rec){
  let g = null;
  try { g = await require('./subnotify.js').send({ kind: kind || 'sign_request', to: to, subject: subject, html: html, portalDone: true, ref: 'subsign|' + subject, jobId: s(rec && rec.pid), subId: s(rec && rec.subId),   /* patch SUBREPLY: the reply address of that job + sub */
    send: async function(t2, sj, h){ const r = await sendMail(t2, sj, h); return !!(r && r.ok); } }); } catch (e) { return { ok: false, error: s(e && e.message) }; }
  if (g.mail === 'sent') return { ok: true };
  if (g.mail === 'queued') return { ok: true, queued: true };
  if (g.mail === 'portal') return { ok: false, portal: true, error: 'In their portal — no e-mail (not on the urgent list).' };
  return { ok: false, error: 'The e-mail did not go out.' };
}
async function sendMail(to, subject, html, ro){
  if (await A.paused()) return { ok: false, held: 'paused', error: 'Data-entry mode is on — nothing is sent to subs.' };
  const key = s(process.env.RESEND_API_KEY); if (!key || s(process.env.PORTAL_MAIL_OFF) === '1') return { ok: false, error: 'E-mail is not set up (RESEND_API_KEY).' };
  try {
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      /* patch SUBREPLY: a sub's paper to sign comes From GrayCo Portal <portal@>; replies go to the CRM (that job's sub thread / subs@in), not office@ */
      body: JSON.stringify(await (async function(){ const SR = require('./subreply.js'), so = SR.opts(Object.assign({ kind: 'portal' }, SR.current(), ro || {}), subject); return { from: SR.fromFor(so.kind), reply_to: await SR.replyTo(so, [to]), to: [to], subject: clip(subject, 200), html: require('./brand.js').shell(html, { sender: false }), headers: { 'X-GrayCo-CRM': 'sub-sign' } }; })()) });
    return r.ok ? { ok: true } : { ok: false, error: (require('./personwall.js').capped(r) || {}).error || 'The e-mail did not go out (' + r.status + ').' };
  } catch (e) { return { ok: false, error: 'The e-mail did not go out (no answer).' }; }
}
/* has GrayCo already e-mailed this sub a paper to sign (a lien waiver or one of these)? — then later ones go on their own */
async function contacted(email){
  if (!okEmail(email)) return false;
  try { if (await L().contacted(email)) return true; } catch (e) {}
  const l = await list() || [];
  if (l.some(function(x){ return low(x.subEmail) === low(email) && x.mail && x.mail.state === 'sent'; })) return true;
  const q = await A.core().kvListRead(A.core().AQ_KEY);
  return !!(q && q.list.some(function(x){ return x && x.kind === KIND && x.status === 'sent' && low(x.to) === low(email); }));
}
function weekend(now){ const c = A.central(now); return c.wd === 'Sat' || c.wd === 'Sun'; }
async function notify(rec){
  if (!okEmail(rec.subEmail)) {
    await A.todo('subsign_noemail_' + rec.id, '✍️ ' + rec.label + ' for ' + (rec.sub || 'a sub') + ' to sign — no e-mail on file', { pid: rec.pid, by: 'CRM (papers to sign)', note: 'It waits in their GrayCo Portal. Add the sub’s e-mail (Subs tab) or call them.' });
    return { state: 'no_email' };
  }
  if (await A.paused()) return { state: 'held_paused' };
  /* patch SUBQUIET: not urgent → it waits in their portal only (no e-mail, no first-contact approval) */
  try { const SN = require('./subnotify.js'); if (!SN.urgent('sign_request', {}, await SN.settings())) return { state: 'portal', at: new Date().toISOString() }; } catch (e) {}
  if (rec.urgent !== true && weekend()) return { state: 'held_weekend' };
  const link = deepLink(rec), html = mailHtml(rec, link), subject = rec.label + ' to sign — ' + (rec.jobName || 'GrayCo job') + (rec.amount ? ' (' + usd(rec.amount) + ')' : '');
  if (!(await contacted(rec.subEmail))) {
    const C = A.core(), q = await C.kvListRead(C.AQ_KEY);
    if (q && q.list.some(function(x){ return x && x.kind === KIND && (x.status === 'waiting' || x.status === 'sending') && low(x.to) === low(rec.subEmail); })) return { state: 'held_first' };   /* the first one waits: this goes after it */
    const ok = await C.queueApproval({ id: 'appr_ss_' + rec.id, kind: KIND, pid: s(rec.pid), jobName: rec.jobName, pm: null, officeOk: true, to: rec.subEmail,
      title: '✍️ ' + rec.label + ' to sign (first one to ' + rec.sub + ') — ' + (rec.jobName || 'job') + (rec.amount ? ' ' + usd(rec.amount) : ''), subject: subject, html: html, attachments: [],
      meta: { subSignId: rec.id, sub: rec.sub, by: s(rec.by) || 'CRM' } });
    return { state: ok ? 'waiting_approval' : 'error' };
  }
  const sent = await gateMail(rec.subEmail, subject, html, 'sign_request', rec);   /* patch SUBQUIET */
  return sent.ok ? { state: 'sent', at: new Date().toISOString(), queued: sent.queued || undefined } : sent.portal ? { state: 'portal', at: new Date().toISOString() } : { state: sent.held ? 'held_paused' : 'error', error: sent.error };
}
/* ✅ Approvals approved the first paper to a sub: send it (portal.js approvalAction) */
async function onApproved(item){
  const id = s((item.meta || {}).subSignId), l = await list() || [], rec = l.find(function(x){ return s(x.id) === id; });
  if (!rec) return { ok: false, error: 'That paper is no longer in the list.' };
  if (rec.status !== 'pending') return { ok: true, skipped: rec.status };
  const sent = await sendMail(s(item.to) || rec.subEmail, s(item.subject), s(item.html), { pid: s(rec.pid), subId: s(rec.subId) });   /* patch SUBREPLY */
  if (!sent.ok) return sent;
  await patch(id, function(x){ x.mail = { state: 'sent', at: new Date().toISOString(), via: 'approval' }; });
  await flushHeld();   /* the ones held behind this first one */
  return { ok: true };
}
/* held notices (weekend / data-entry / behind the first one): sent by the existing hourly lien pass (lien.js run) — no new timer */
async function flushHeld(){
  if (await A.paused()) return { sent: 0 };
  let n = 0;
  for (const rec of (await list() || [])) {
    if (rec.status !== 'pending' || !rec.mail || !/^held_/.test(s(rec.mail.state))) continue;
    if (rec.mail.state === 'held_undo' && s(rec.mail.until) > new Date().toISOString()) continue;
    const m = await notify(rec); if (/^held_/.test(m.state) && m.state === rec.mail.state) continue;
    await patch(rec.id, function(x){ x.mail = m; }); if (m.state === 'sent') n++;
  }
  return { sent: n };
}
/* a person posted a paper with ✍️ Needs signature. o: { pid, subId, sub, kind, title, docRef, docName, amount, invId, through, docSlot, urgent, by } */
async function create(o, data){
  const C = A.core();
  data = data || await C.crmData(true);
  if (!arr(data.subs).length) { try { const ex = await C.kvRead(['subs', 'vendors']); data = Object.assign({}, data, { subs: ex.subs, vendors: ex.vendors }); } catch (e) {} }
  const p = C.findProject(data, s(o.pid)); if (!p) return { ok: false, status: 404, error: 'That job is not in the cloud yet.' };
  const sc = subOf(data, o.subId, o.sub); if (!sc) return { ok: false, status: 400, error: 'Pick the sub.' };
  if (!/^sb:crm-files\/[0-9a-f]{64}\.[a-z0-9]{1,8}$/.test(s(o.docRef))) return { ok: false, status: 400, error: 'Save the file first.' };
  const SW = require('../../../subsign-core.js'), sbx = { id: sc.id, name: sc.name };   /* patch PAYROLLWALL: our workers' payroll never goes to a sub, whoever asks */
  const wall = SW.subWall({ name: o.docName, title: o.title }, sbx, data) || arr(data.projectDocs).filter(function(d){ return d && s(d.ref) === s(o.docRef) && s(d.pid || d.projectId || d.jobId) === s(p.id); }).map(function(d){ return SW.subWall(d, sbx, data); }).filter(Boolean)[0];
  if (wall) return { ok: false, status: 400, wall: true, error: wall };
  const kind = kindOf(o.kind), now = new Date().toISOString();
  const rec = { id: ID(), pid: s(p.id), jobName: s(p.name), jobAddress: s(p.address || p.jobAddress), po: s(p.autoPO || p.po), subId: sc.id, sub: sc.name, contact: sc.contact, subEmail: sc.email,
    kind: kind, label: LABELS[kind], title: clip(o.title || o.docName || LABELS[kind], 140), docRef: s(o.docRef), docName: clip(o.docName, 140), amount: num(o.amount) ? Math.round(num(o.amount) * 100) / 100 : null,
    invId: clip(o.invId, 80), through: A.ymd(o.through), docSlot: typeof o.docSlot === 'string' ? clip(o.docSlot, 80) : undefined, urgent: o.urgent === true ? true : undefined,
    status: 'pending', version: 1, createdAt: now, by: clip(o.by, 80) };
  rec.slot = slotOf(rec);
  let note = '';
  const put = await C.kvListUpdate(KEY, function(l){
    const same = l.filter(function(x){ return x && x.slot === rec.slot && x.status !== 'void'; }).sort(function(a, b){ return s(a.createdAt) < s(b.createdAt) ? -1 : 1; });
    const prev = same[same.length - 1];
    if (prev) {
      rec.version = (+prev.version || same.length) + 1; rec.prevId = prev.id;
      if (prev.status === 'signed') { rec.prevSigned = true; note = rec.label + ' v' + (prev.version || 1) + ' is signed — this is added as v' + rec.version; }
      else if (prev.status === 'pending') { prev.status = 'replaced'; prev.replacedBy = rec.id; prev.replacedAt = now; prev.replacedByVersion = rec.version; note = 'Replaces the unsigned ' + rec.label + ' v' + (prev.version || 1); }
    }
    return { list: l.concat([rec]), check: function(l2){ return l2.some(function(x){ return x && x.id === rec.id; }); } };
  });
  if (!put.ok) return { ok: false, status: 503, error: 'Could not save it just now — try again.' };
  /* ↩ Undo (3 minutes after an automatic post): nothing goes out before then — release() sends it, or the hourly pass */
  const m = o.portalOnly === true ? { state: 'portal', at: now, quiet: true } : o.holdMs > 0 ? { state: 'held_undo', until: new Date(Date.now() + Math.min(+o.holdMs, 10 * 60e3)).toISOString() } : await notify(rec);   /* patch SUBPAPERS: portalOnly — in the portal, never e-mailed */
  await patch(rec.id, function(x){ x.mail = m; });
  return { ok: true, id: rec.id, version: rec.version, note: note, mail: m.state, link: deepLink(rec) };
}
/* what the sub's portal shows: their papers to sign (pending), the signed ones (⬇ Download), a replaced one points to the newest */
function out(x, lang){
  return { id: x.id, pid: s(x.pid), job: s(x.jobName), po: s(x.po), kind: x.kind, label: x.label, title: x.title, amount: x.amount, version: x.version || 1, status: x.status,
    at: s(x.createdAt).slice(0, 10), signedAt: x.signed ? s(x.signed.at).slice(0, 10) : '', signedName: x.signed ? s(x.signed.name) : '', replacedBy: s(x.replacedBy), hasDoc: !!s(x.docRef), src: x.src || 'ss',
    text: x.text && typeof x.text === 'object' ? s((lang === 'es' && x.text.es) || x.text.en) || undefined : undefined };   /* patch SUBPAPERS: a paper with its words on it (the safety acknowledgment) */
}
/* patch SUBPAPERS: the waiver's name (+ unconditional) and the statuses that wait for the sub's signature in the portal */
function lienTitle(x){ return (x.kind === 'final' ? 'Final' : x.kind === 'unconditional' ? 'Unconditional' : 'Conditional') + ' lien waiver'; }
const LW_PENDING = /^(new|waiting_approval|no_email|posted|sent)$/;
async function forSub(sub, pids){
  const mine = function(x){ return x && s(x.subId) === s(sub.id) && (!pids || pids.indexOf(s(x.pid)) > -1); };
  const a = (await list() || []).filter(mine).filter(function(x){ return x.status !== 'void'; }).map(function(x){ return out(x, s(sub.lang)); });
  let w = []; try { w = (await L().list() || []).filter(function(x){ return mine(x) && (LW_PENDING.test(s(x.status)) || /^(signed|uploaded|replaced)$/.test(s(x.status))) && x.kind !== 'override'; }).map(function(x){   /* patch SUBPAPERS: + new / waiting_approval / no_email / posted */
    return { id: 'lw:' + x.id, pid: s(x.pid), job: s(x.jobName), po: '', kind: 'lien', label: 'Lien waiver', title: lienTitle(x) + (x.invNum ? ' — invoice ' + x.invNum : ''),
      amount: x.amount, version: x.version || 1, status: LW_PENDING.test(s(x.status)) ? 'pending' : x.status === 'uploaded' ? 'signed' : x.status, at: s(x.createdAt).slice(0, 10),
      signedAt: s(x.signedAt || x.uploadedAt).slice(0, 10), signedName: s(x.signerName), replacedBy: x.replacedBy ? 'lw:' + x.replacedBy : '', hasDoc: false, src: 'lien' }; }); } catch (e) {}
  return a.concat(w).sort(function(x, y){ return (x.status === 'pending' ? 0 : 1) - (y.status === 'pending' ? 0 : 1) || (x.at < y.at ? 1 : -1); });
}
/* patch SUBPAPERS (owner 12/10: show papers for jobs the sub isn't tied to): the jobs where a paper waits for this sub's signature */
async function pendingPids(subId){
  const out = new Set(); if (!s(subId)) return out;
  (await list() || []).forEach(function(x){ if (x && s(x.subId) === s(subId) && x.status === 'pending' && s(x.pid)) out.add(s(x.pid)); });
  try { (await L().list() || []).forEach(function(x){ if (x && s(x.subId) === s(subId) && LW_PENDING.test(s(x.status)) && x.kind !== 'override' && s(x.pid)) out.add(s(x.pid)); }); } catch (e) {}
  return out;
}
function signedPdf(o){
  const b = [{ t: 'title', text: 'GrayCo Construction Services' }, { t: 'p', text: o.label + ' — signed', bold: true, size: 12 }, { t: 'gap', h: 4 },
    { t: 'p', text: 'Job: ' + o.job }, o.address ? { t: 'p', text: 'Address: ' + o.address } : null, o.po ? { t: 'p', text: 'PO: ' + o.po } : null, { t: 'p', text: 'Subcontractor: ' + o.sub }, { t: 'gap', h: 6 },
    { t: 'h', text: o.title }];
  (o.lines || []).forEach(function(x){ b.push({ t: 'p', text: x, size: 10 }); });
  if (o.amount != null) b.push({ t: 'row', left: 'Amount', right: usd(o.amount) });
  if (o.docName) b.push({ t: 'p', text: 'Document signed: ' + o.docName + (o.docHash ? ' (file SHA-256 ' + o.docHash + ')' : '') + ' — the file is in the GrayCo Portal with this record.', size: 9, muted: true });
  b.push({ t: 'gap', h: 8 }, { t: 'p', text: o.statement || 'I reviewed this document and I sign it for the subcontractor named above.' });
  b.push({ t: 'p', text: 'Electronic records: the signer agreed to do business electronically (E-SIGN / UETA disclosure, version ' + s(o.esign && o.esign.version) + ') before signing.', size: 9, muted: true });
  b.push({ t: 'gap', h: 6 }, { t: 'h', text: 'Signature' }, { t: 'sig', strokes: o.strokes || [], name: o.name });
  b.push({ t: 'p', text: 'Signed by: ' + o.name + (o.title2 ? ', ' + o.title2 : '') + (o.strokes && o.strokes.length ? ' (typed name and drawn signature)' : ' (typed name — accepted electronically)') });
  b.push({ t: 'p', text: 'Date and time: ' + o.when }, { t: 'p', text: 'Signed in the GrayCo Portal from address ' + o.ip + ' · reference ' + o.ref, size: 9, muted: true });
  return require('../selections.js')._sel.buildPdf(b.filter(Boolean));
}
async function upload(buf){
  const hash = crypto.createHash('sha256').update(buf).digest('hex'), path = hash + '.pdf', k = s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY);
  const url = s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, '');
  const h = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(k) ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k };
  try { const r = await fetch(url + '/storage/v1/object/crm-files/' + path, { method: 'POST', headers: Object.assign(h, { 'Content-Type': 'application/pdf', 'x-upsert': 'true' }), body: buf }); if (r.ok || r.status === 409) return 'sb:crm-files/' + path; } catch (e) {}
  return '';
}
function central(iso){ try { return new Date(iso).toLocaleString('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' (Central)'; } catch (e) { return iso; } }
/* the sub signs in the portal. b: { id, name, title, agree, esignConsent:{agree,version}, strokes } · ctx: { sub, ip, ua, cleanStrokes } */
async function sign(ctx, b){
  const sub = ctx.sub, id = s(b.id);
  const name = clip(String(b.name == null ? '' : b.name).replace(/\s+/g, ' '), 80);
  if (name.length < 3 || !/[A-Za-zÀ-ɏ]{2}/.test(name)) return { ok: false, status: 400, error: 'Type your full name to sign.' };
  if (b.agree !== true) return { ok: false, status: 400, error: 'Tick the box to agree, then sign.' };
  if (!b.esignConsent || b.esignConsent.agree !== true) return { ok: false, status: 400, error: 'Tick the box to agree to do business electronically, then sign.' };
  const strokes = typeof ctx.cleanStrokes === 'function' ? ctx.cleanStrokes(b.strokes) : [];
  const now = new Date().toISOString(), esign = { agree: true, at: now, version: clip(b.esignConsent.version, 20) }, ip = clip(ctx.ip || 'unknown', 60), ua = clip(ctx.ua, 200);
  if (/^lw:/.test(id)) {   /* a lien waiver from the waiver list (lien.js): signed here, never on a page of its own */
    const wid = id.slice(3), w = (await L().list() || []).find(function(x){ return s(x.id) === wid && s(x.subId) === s(sub.id); });
    if (!w) return { ok: false, status: 404, error: 'That paper is not yours.' };
    if (s(w.status) === 'replaced') return { ok: false, status: 409, replaced: true, to: 'lw:' + s(w.replacedBy), error: 'This document was replaced — sign the new one.' };
    if (/^(signed|uploaded)$/.test(s(w.status))) return { ok: true, already: true };
    const pdf = signedPdf({ label: 'Lien waiver', job: w.jobName, address: w.jobAddress, sub: w.sub, title: lienTitle(w), lines: [String(L().waiverText(w)).replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim()], amount: w.amount,
      statement: 'I have read this waiver and sign it for ' + w.sub + '. My typed name is my signature.', esign: esign, name: name, title2: clip(b.title, 80), strokes: strokes, when: central(now), ip: ip, ref: w.id });
    const ref = await upload(pdf);
    const x = await L().patch(w.id, function(y){ if (/^(signed|uploaded|replaced)$/.test(s(y.status))) return false; y.status = 'signed'; y.signedAt = now; y.signerName = name; y.signerTitle = clip(b.title, 80); y.ip = ip; y.agent = ua; y.esign = esign; y.via = 'portal'; if (ref) y.file = { ref: ref, name: 'Signed lien waiver — ' + clip(w.jobName, 60) + '.pdf' }; });
    if (!x) return { ok: false, status: 409, error: 'Could not save it — try again.' };
    await afterSign({ id: id, pid: w.pid, sub: w.sub, subEmail: w.subEmail, label: 'Lien waiver', title: 'Lien waiver', jobName: w.jobName, amount: w.amount, ref: ref }, name);
    return { ok: true, signed: true, signedAt: now, copy: !!ref };
  }
  const rec = (await list() || []).find(function(x){ return s(x.id) === id && s(x.subId) === s(sub.id); });
  if (!rec) return { ok: false, status: 404, error: 'That paper is not yours.' };
  if (rec.status === 'replaced') return { ok: false, status: 409, replaced: true, to: s(rec.replacedBy), error: 'This document was replaced — sign the new one.' };
  if (rec.status === 'signed') return { ok: true, already: true };
  if (rec.status !== 'pending') return { ok: false, status: 409, error: 'This paper does not need your signature any more.' };
  const sa = rec.kind === 'safety_ack' && rec.text ? s((s(sub.lang) === 'es' && rec.text.es) || rec.text.en) : '';   /* patch SUBPAPERS: the words they read, on the signed copy */
  const pdf = signedPdf({ label: rec.label, job: rec.jobName, address: rec.jobAddress, po: rec.po, sub: rec.sub, title: rec.title, amount: rec.amount, docName: rec.docName,
    docHash: (/([0-9a-f]{64})/.exec(s(rec.docRef)) || [])[1] || '', esign: esign, name: name, title2: clip(b.title, 80), strokes: strokes, when: central(now), ip: ip, ref: rec.id,
    lines: sa ? sa.split(/\n+/).filter(Boolean).slice(0, 80) : undefined, statement: sa ? 'I have read this safety acknowledgment and sign it for ' + rec.sub + '. My typed name is my signature.' : undefined });
  const ref = await upload(pdf);
  const x = await patch(rec.id, function(y){ if (y.status !== 'pending') return false; y.status = 'signed'; y.signed = { name: name, title: clip(b.title, 80), at: now, ip: ip, ua: ua, esign: esign, ref: ref, docName: subSignedName(rec, now) || ('Signed — ' + clip(rec.title, 100) + '.pdf') };   /* patch DOCNAMES */ });
  if (!x) return { ok: false, status: 409, error: 'Could not save it — try again.' };
  if (rec.kind === 'lien' && s(rec.invId)) { try { await L().fromPortal(rec, x.signed); } catch (e) {} }   /* the pay list: "⚠ no lien waiver yet" clears */
  if (rec.kind === 'safety_ack') { try { await safetySigned(rec, x.signed); } catch (e) {} }   /* patch SUBPAPERS: → sub.safetyAck (the CRM files it) */
  await afterSign(Object.assign({}, rec, { ref: ref }), name);
  return { ok: true, signed: true, signedAt: now, copy: !!ref };
}
async function afterSign(rec, name){
  try {
    const C = A.core(), data = await C.crmData(false), p = C.findProject(data, rec.pid) || {};
    const pm = arr(data.users).find(function(u){ return low(u.name) === low(p.pm || p.projectManager); }) || null;
    await A.todo('subsign_done_' + rec.id, '✅ ' + rec.sub + ' signed: ' + rec.title + ' — ' + (rec.jobName || 'job'), { pid: rec.pid, email: pm && pm.email, name: pm && pm.name, by: 'Sub portal', prio: 'normal',
      note: 'Signed in the GrayCo Portal by ' + name + '. The signed copy is on the job’s documents (the CRM files it) and in the sub’s portal.' });
  } catch (e) {}
  if (rec.kind === 'safety_ack') return;   /* patch SUBPAPERS: portal only — no "Signed" e-mail for the safety acknowledgment */
  try { if (okEmail(rec.subEmail) && !(await A.paused())) await gateMail(rec.subEmail, 'Signed — ' + rec.title, A.shell('✅ Signed', '<p>Thank you — <b>' + esc(rec.title) + '</b> for <b>' + esc(rec.jobName) + '</b> is signed.</p><p>Your signed copy is in your GrayCo Portal (✍️ Papers → ⬇ Download signed copy) any time.</p>'), 'sign_request', rec); } catch (e) {}
}
/* ⬇ the signed copy (or the paper itself) — this sub's own only */
async function fileRef(sub, id, which){
  if (/^lw:/.test(id)) { const w = (await L().list() || []).find(function(x){ return s(x.id) === id.slice(3) && s(x.subId) === s(sub.id); }); return w && w.file ? s(w.file.ref) : ''; }
  const rec = (await list() || []).find(function(x){ return s(x.id) === s(id) && s(x.subId) === s(sub.id); });
  if (!rec) return '';
  if (which === 'doc') return rec.status === 'replaced' ? '' : s(rec.docRef);
  return rec.signed ? s(rec.signed.ref) : '';
}
/* the CRM files the signed copies on the job's documents (index.html PORTALDOCS2 pulls these) */
async function signedForCrm(){
  const a = (await list() || []).filter(function(x){ return x.status === 'signed' && x.signed && s(x.signed.ref); }).map(function(x){
    return { id: x.id, pid: x.pid, subId: x.subId, sub: x.sub, kind: x.kind, title: x.title, ref: x.signed.ref, name: x.signed.docName, at: x.signed.at, by: x.signed.name, invId: x.invId, docRef: s(x.docRef) }; });   /* patch SIGNEDREP: the paper it was asked on (the CRM archives that unsigned copy) */
  let w = []; try { w = (await L().list() || []).filter(function(x){ return x.via === 'portal' && x.file && s(x.file.ref); }).map(function(x){
    return { id: 'lw_' + x.id, pid: x.pid, subId: x.subId, sub: x.sub, kind: 'lien', title: 'Signed lien waiver', ref: x.file.ref, name: x.file.name, at: x.signedAt, by: x.signerName, invId: x.invId }; }); } catch (e) {}
  return a.concat(w);
}
/* ↩ Undo: the paper is archived (void — never deleted) and leaves the portal; the version it replaced is back as it was */
async function undo(id, by){
  const now = new Date().toISOString(); let hit = null;
  const r = await A.core().kvListUpdate(KEY, function(l){
    const x = l.find(function(y){ return y && s(y.id) === s(id); }); if (!x || x.status !== 'pending') return null;
    if (x.mail && /^(sent|waiting_approval)$/.test(s(x.mail.state))) return null;   /* it went out already */
    x.status = 'void'; x.voidAt = now; x.voidBy = clip(by, 80); x.undone = true; hit = x;
    l.forEach(function(y){ if (y && s(y.replacedBy) === s(id) && y.status === 'replaced') { y.status = 'pending'; y.restoredAt = now; delete y.replacedBy; delete y.replacedAt; } });
    return { list: l, check: function(l2){ return l2.some(function(y){ return s(y.id) === s(id) && y.status === 'void'; }); } };
  });
  return { ok: !!(r && r.ok && hit), error: hit ? '' : 'It already went out — it can no longer be undone here.' };
}
/* the 3 minutes are up (the CRM asks): send its notice now */
async function release(id){
  const rec = (await list() || []).find(function(x){ return s(x.id) === s(id); });
  if (!rec || rec.status !== 'pending' || !rec.mail || rec.mail.state !== 'held_undo') return { ok: true, skipped: true };
  const m = await notify(rec); await patch(rec.id, function(x){ x.mail = m; });
  return { ok: true, mail: m.state };
}
/* ═══ patch SUBPAPERS: the yearly 🦺 safety acknowledgment as a portal e-sign (commercial jobs only) ═══
   A sub on an ACTIVE commercial job (p.isCommercial / p.commercial — safety-core's job scope; a live row, not bidding / removed) whose
   sub.safetyAck is missing or 12 months old (and no signed one in this list within 12 months) gets ONE paper: kind safety_ack, slot
   safety:<year>, the words of safety-core paper('sub_ack') in English and Spanish. Portal only — no e-mail, no text. Run by the existing
   hourly lien pass (lien.js run) — no new timer. */
function SC(){ return require('../../../safety-core.js'); }
function paperText(html){
  return s(html).replace(/<(style|script|head)[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|h1|h2|h3|li|tr|table|ul)>/gi, '\n').replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&[a-z#0-9]+;/gi, ' ')
    .split('\n').map(function(x){ return x.replace(/\s+/g, ' ').trim(); }).filter(Boolean).join('\n').slice(0, 8000);
}
function ackText(sub, p, lang){ try { return paperText(SC().paper('sub_ack', lang, { sub: s(sub.company || sub.name), job: { name: s(p.name), address: s(p.address) } })); } catch (e) { return ''; } }
function addMonths(d, n){ try { return SC().addMonths(d, n); } catch (e) { const x = new Date(d + 'T12:00:00Z'); x.setUTCMonth(x.getUTCMonth() + n); return x.toISOString().slice(0, 10); } }
function comJob(p){ return !!p && (p.isCommercial === true || p.commercial === true); }
function activeJob(p){ return !!p && p.deleted !== true && p.importedHistory !== true && p.historyOnly !== true && !/complete|closed|done|cancel|lost|dead|warrant|archiv|void|lead|bid|estimat|prospect/i.test(s(p.status)); }
function liveRow(r){ return !!r && r.deleted !== true && !s(r.removedAt) && !/reject|declin|^removed|bid|lost/i.test(s(r.status)); }
function fresh(at, today){ at = s(at).slice(0, 10); return !!at && addMonths(at, 12) > today; }
async function safetyRun(data, nowIso){
  const now = nowIso || new Date().toISOString(), today = A.ymd(now), year = today.slice(0, 4);
  const all = arr(data && data.subs).concat(arr(data && data.vendors));
  const want = {};
  arr(data && data.projects).forEach(function(p){
    if (!comJob(p) || !activeJob(p)) return;
    arr(p.subs).forEach(function(r){ if (!liveRow(r)) return;
      const nm = low(r.name || r.sub || r.vendor), sb = all.find(function(x){ return x && s(r.subId) && s(x.id) === s(r.subId); }) || all.find(function(x){ return x && nm && (low(x.name) === nm || low(x.company) === nm); });
      if (sb && s(sb.id) && !want[s(sb.id)]) want[s(sb.id)] = { sub: sb, p: p }; });
  });
  const cur = await list() || [];
  const add = [];
  Object.keys(want).forEach(function(id){
    const sb = want[id].sub, p = want[id].p;
    if (fresh(sb.safetyAck && sb.safetyAck.at, today)) return;
    if (cur.some(function(x){ return x && x.kind === 'safety_ack' && s(x.subId) === id && x.status === 'signed' && fresh(x.signed && x.signed.at, today); })) return;
    if (cur.some(function(x){ return x && x.kind === 'safety_ack' && s(x.subId) === id && x.slot === 'safety:' + year && x.status !== 'void'; })) return;
    const en = ackText(sb, p, 'en'), es = ackText(sb, p, 'es'); if (!en) return;
    let title = 'Subcontractor Safety Acknowledgment'; try { title = SC().paperTitle('sub_ack', 'en'); } catch (e) {}
    add.push({ id: ID(), pid: s(p.id), jobName: s(p.name), jobAddress: s(p.address || p.jobAddress), po: s(p.autoPO || p.po), subId: id, sub: s(sb.company || sb.name), contact: s(sb.contact || sb.contactName), subEmail: low(sb.email || sb.contactEmail),
      kind: 'safety_ack', label: LABELS.safety_ack, title: clip(title + ' — ' + year, 140), docRef: '', docName: '', amount: null, invId: '', status: 'pending', version: 1, createdAt: now, by: 'CRM (yearly safety acknowledgment)',
      slot: 'safety:' + year, year: +year, text: es ? { en: en, es: es } : { en: en }, mail: { state: 'portal', at: now, quiet: true } });
  });
  if (!add.length) return { made: 0 };
  const r = await A.core().kvListUpdate(KEY, function(l){
    const fresh2 = add.filter(function(n){ return !l.some(function(x){ return x && x.kind === 'safety_ack' && s(x.subId) === n.subId && x.slot === n.slot && x.status !== 'void'; }); });
    if (!fresh2.length) return null;
    /* last year's one, never signed: archived as replaced (its link opens the new one) — one paper waits, never two */
    fresh2.forEach(function(n){ l.forEach(function(x){ if (x && x.kind === 'safety_ack' && s(x.subId) === n.subId && x.status === 'pending' && x.slot !== n.slot) { x.status = 'replaced'; x.replacedBy = n.id; x.replacedAt = now; x.replacedByVersion = 1; } }); });
    return { list: l.concat(fresh2), check: function(l2){ return fresh2.every(function(n){ return l2.some(function(x){ return x && x.id === n.id; }); }); } };
  });
  return { made: r && r.ok ? add.length : 0 };
}
/* signed in the portal → a gc_sub_event the CRM files on the sub record (sub.safetyAck + the signed copy) — never written to the CRM's lists from here */
async function safetySigned(rec, signed){
  const PAx = require('../portal-access.js')._subpapers;
  await PAx.dbPost('gc_sub_event', { id: 'SAK_' + s(rec.id), kind: 'safety_ack', project_id: null, sub_id: s(rec.subId),
    data: { subName: s(rec.sub), at: s(signed && signed.at), signer: s(signed && signed.name) + (signed && signed.title ? ', ' + s(signed.title) : ''), year: +rec.year || +s(signed && signed.at).slice(0, 4), ref: s(signed && signed.ref), subSignId: s(rec.id), title: s(rec.title), via: 'portal' } });
}
module.exports = { undo, release, KEY, KIND, LABELS, kindOf, slotOf, deepLink, mailHtml, create, notify, onApproved, flushHeld, forSub, sign, fileRef, signedForCrm, list, contacted, weekend,
  pendingPids, safetyRun, safetySigned, paperText, lienTitle, LW_PENDING };   /* + patch SUBPAPERS */
