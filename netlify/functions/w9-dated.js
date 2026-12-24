// netlify/functions/w9-dated.js — patch W9AUTO (+ OWNERDEC): GrayCo's W-9, filled in by the CRM and dated TODAY (America/Chicago).
// Owner 12/3: "we should have automatic w9s created with current date for requests from companies".
// Owner 12/4: "w9 should be filled out when I request, I want it empty" — the stored template is the blank IRS form; the CRM fills
// it from the company settings (_lib/w9auto.js info()). Nobody uploads a signed W-9.
// Signed-in GrayCo staff only (CRM sign-in + the gc_staff list, checked here on every call); what each may do goes by ROLE:
//   POST { op:'status' }                       → any staff: { ready, missing[], day, name, canOpen, canEdit, signed:false, info (the TIN
//                                                masked to the last 4 — never the number) }
//   POST { op:'info', set? }                   → admins + the office: the W-9 details; set { tin, tinType, entity, legalName, businessName }
//                                                saves the missing ones once (service-only store; the answer is masked)
//   POST { op:'link' }                         → who may see GrayCo's W-9 (admins + the office, or everyone when the owner set
//                                                the document to "Everyone on the staff"): { url (short-lived signed link), ref, name, day }
//   POST { op:'file' }                         → the same people: { name, content (base64) } — for an e-mail the CRM builds itself
//   POST { op:'queue', to, company, contact, pid, jobName, leadId, customerId, subject }
//                                              → any staff: a reply with GrayCo's W-9 waits on ✅ Approvals (kind w9_reply;
//                                                an admin or the office approves; nothing is sent from here)
//   POST { op:'cfg', layout:'auto'|'2024'|'2018', box? } → admins: (old) where a date goes on an uploaded W-9
// The copy is made once a day and kept in the private file storage — never at a public address. The TIN is never logged.
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const W9 = require('./_lib/w9auto.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function core(){ return require('./portal.js')._core; }
function J(code, headers, body){ return { statusCode: code, headers: headers, body: JSON.stringify(body) }; }
const _A = {
  auth: function(event){ return core().gcStaffAuth(event); },
  level: async function(who){
    if (require('./_lib/staff-role.js').isAdmin(who)) return 'admin';
    let data = {}; try { data = await core().crmData(false); } catch (e) {}
    return (await require('./gc-portal.js')._isOffice(who, data)) ? 'office' : 'staff';
  }
};
exports._A = _A;
exports.handler = async function(event){
  event = event || {};
  const C = core();
  const headers = Object.assign(C.gcCors(event, 'POST, OPTIONS'), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: headers, body: '' };
  if (event.httpMethod !== 'POST') return J(405, headers, { ok: false, error: 'Method not allowed' });
  let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, headers, { ok: false, error: 'Bad request' }); }
  const who = await _A.auth(event);
  if (!who || !who.ok) return J((who && who.statusCode) || 401, headers, { ok: false, error: (who && who.error) || 'Sign in to the GrayCo CRM first.' });
  const op = s(b.op);
  try {
    const lvl = await _A.level(who);
    if (op === 'status') {
      const bs = await W9.base();
      return J(200, headers, { ok: true, ready: bs.ready, missing: bs.missing, day: W9.today(), name: W9.fileName(W9.today()), level: lvl, canOpen: bs.ready && W9.canSee(bs, lvl),
        canEdit: lvl === 'admin' || lvl === 'office', signed: false, unsigned: W9.UNSIGNED, info: (lvl === 'admin' || lvl === 'office') ? W9.pub(bs.info) : { missing: bs.missing }, entities: W9.ENTITIES,
        error: bs.ready ? '' : W9.missingText(bs.missing) });
    }
    if (op === 'info') {
      if (lvl !== 'admin' && lvl !== 'office') return J(403, headers, { ok: false, error: 'Only an admin or the office can change GrayCo’s W-9 details.' });
      if (b.set) { const r = await W9.infoSet(b.set, who); return J(r.ok ? 200 : 400, headers, r); }
      return J(200, headers, { ok: true, info: W9.pub(await W9.info()), entities: W9.ENTITIES });
    }
    if (op === 'link' || op === 'file') {
      const bs = await W9.base();
      if (!W9.canSee(bs, lvl)) return J(403, headers, { ok: false, error: 'GrayCo’s W-9 carries the tax ID — only an admin or the office can open it. Use "✉ Send GrayCo W-9" to put a reply on ✅ Approvals.' });
      if (!bs.ready) return J(200, headers, { ok: false, missing: bs.missing, error: W9.missingText(bs.missing) });
      const d = await W9.dated({ withBuf: op === 'file' });
      if (!d.ok) return J(d.missing ? 200 : 502, headers, { ok: false, missing: d.missing || false, error: d.error });
      if (op === 'file') return J(200, headers, { ok: true, day: d.day, name: d.name, ref: d.ref, signed: d.signed, type: 'application/pdf', content: d.buf.toString('base64') });
      const url = await W9._D.sign(d.ref);
      return J(200, headers, { ok: true, day: d.day, name: d.name, ref: d.ref, signed: d.signed, url: url, download: url ? url + (url.indexOf('?') >= 0 ? '&' : '?') + 'download=' + encodeURIComponent(d.name) : '' });
    }
    if (op === 'queue') {
      const q = await W9.queueReply({ to: b.to, company: b.company, contact: b.contact, subject: b.subject, source: 'manual', pid: b.pid, jobName: b.jobName, leadId: b.leadId, customerId: b.customerId, by: who.email });
      return J(q.ok ? 200 : (q.noEmail ? 400 : 502), headers, q);
    }
    if (op === 'cfg') {
      if (lvl !== 'admin') return J(403, headers, { ok: false, error: 'Only an admin can move the date on the W-9.' });
      if (b.set) return J(200, headers, { ok: true, cfg: await W9.cfgSet(b.set, who) });
      return J(200, headers, { ok: true, cfg: await W9.cfg() });
    }
    return J(400, headers, { ok: false, error: 'Unknown request' });
  } catch (e) {
    return J(500, headers, { ok: false, error: 'Something went wrong — try again.' });   /* OWNERDEC: never echo an error that could carry a detail */
  }
};
exports.handler = require('./_lib/mailguard.js').seen(exports.handler);   /* patch PERSONWALL: a signed-in staff member's own click is not an automatic message */
