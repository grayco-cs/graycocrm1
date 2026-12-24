// netlify/functions/lien-notice.js — patch LIENNOTICE (owner 12/17): the 📜 lien notice drafts at 31+ days past due (the work is in
// _lib/liennotice.js and /liennotice-core.js). Signed in to the CRM (staff) only; gated by ROLE (admin, office, the job's PM), never a name.
//   POST { op:'list' }                              → the drafts this person may see (+ the state templates, the deadline watch)
//   POST { op:'make', invId }                       → (the job's PM or an admin) a notice BY HAND for any past-due invoice — no card;
//                                                     its approve is the send
//   POST { op:'save', id, text }                    → (the job's PM or an admin) edit the draft
//   POST { op:'notnow', id, note, recheck }         → (the job's PM or an admin) ✋ Not now — back on the recheck date (default +7 days)
//   POST { op:'approve', id, text }                 → (the job's PM or an admin) ✅ Approve and send: the PDF, the portal document, ONE text,
//                                                     the office's mail / record To-Do — nothing goes to the customer without this call
//   POST { op:'posted', id, docId }                 → the page filed the portal document on the job
//   POST { op:'templates' }                         → the TN / MS / AR templates (any staff reads them)
//   POST { op:'tplsave', template }                 → (admins) save one state's template, settings and deadline
'use strict';
require('./_lib/pause').install();   /* data-entry mode — every outbound send is checked here first */
const A = require('./_lib/auto-common.js');
const LN = require('./_lib/liennotice.js');
const JH = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
function J(code, body){ return { statusCode: code, headers: JH, body: JSON.stringify(body) }; }
function s(v){ return v == null ? '' : String(v).trim(); }
exports._deps = null;   /* tests swap the I/O */
exports.handler = async function(event){
  event = event || {};
  if (event.httpMethod !== 'POST') return J(405, { ok: false, error: 'POST only.' });
  let b = {}; try { b = JSON.parse(event.body || '{}'); } catch (e) { return J(400, { ok: false, error: 'Bad request.' }); }
  const auth = exports._auth ? await exports._auth(event) : await A.core().gcStaffAuth(event);
  if (!auth || !auth.ok) return J((auth && auth.statusCode) || 401, { ok: false, error: (auth && auth.error) || 'Sign in to the CRM.' });
  if (auth.marketing === true || /marketing/i.test(s(auth.role)) || /crew|field|labor|helper|driver/i.test(s(auth.role))) return J(403, { ok: false, error: 'Lien notices are for admins, the office and the job\'s PM.' });
  const admin = auth.admin === true || require('./_lib/staff-role.js').isAdmin(auth);
  let office = false; try { office = !admin && (auth.office === true || await require('./_lib/office-access.js').officeOrAdmin(auth)); } catch (e) { office = false; }
  const who = { email: s(auth.email).toLowerCase(), name: s(auth.name), admin, office };
  const D = exports._deps || LN.realDeps();
  const out = r => J(r && r.ok ? 200 : (r && r.code) || 400, r);
  try {
    switch (s(b.op)) {
      case 'list': return out(await LN.view(D, who));
      case 'make': return out(await LN.make(D, s(b.invId), who));
      case 'save': return out(await LN.saveText(D, s(b.id), who, b.text));
      case 'notnow': return out(await LN.notNow(D, s(b.id), who, { note: b.note, recheck: b.recheck }));
      case 'approve': return out(await LN.approve(D, s(b.id), who, { text: b.text }));
      case 'posted': return out(await LN.docPosted(D, s(b.id), b.docId));
      case 'templates': return out(await LN.templates(D));
      case 'tplsave': return out(await LN.saveTemplate(D, who, b.template || {}));
      default: return J(400, { ok: false, error: 'Unknown op.' });
    }
  } catch (e) { return J(502, { ok: false, error: 'Could not do that right now: ' + s(e && e.message) }); }
};
exports.handler = require('./_lib/mailguard.js').seen(exports.handler);   /* patch PERSONWALL: a signed-in staff member's own click is not an automatic message */
