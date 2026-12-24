// netlify/functions/gc-docs.js — patch GCDOCS: the job page's 🛡 GC paperwork strip (_lib/gcdocs.js).
// Signed-in GrayCo staff only (CRM sign-in + the gc_staff list, checked on every call). What each may do goes by ROLE, never a name:
//   POST { op:'state', pid }                      → admin / office / estimator / PM: { rec (no tax ID, no file refs), qualifies, gc, level }
//   POST { op:'start', pid }                      → admin / office / PM: start the paperwork on this job now (once — the ledger)
//   POST { op:'retry', pid, step: coi|w9|sov }    → admin / office / PM: run one step again (COI: one more request to OUR agent only)
//   POST { op:'sov_edit', pid, lines:[{desc,value}] } → admin / office / PM: the draft's lines as a person typed them
//   POST { op:'require', pid, ai, waiver, pnc }   → admin / office / PM: "the contract asks for" (used by the next COI request)
//   POST { op:'open', pid, id }                   → a short-lived link to a posted paper (the W-9 — it carries the tax ID — admin / office only)
//   POST { op:'w9sign', strokes }                 → admins: GrayCo's signature for the W-9 (kept in the service-only store)
// Nothing here e-mails or texts a customer.
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const GD = require('./_lib/gcdocs.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function core(){ return require('./portal.js')._core; }
function J(code, headers, body){ return { statusCode: code, headers: headers, body: JSON.stringify(body) }; }
const PID_RE = /^[A-Za-z0-9_.:-]{1,80}$/;
const _A = {
  auth: function(event){ return core().gcStaffAuth(event); },
  level: function(who){ return require('./coi-request.js')._A.level(who); },   /* the COI requests' own role rule: admin | office | pm | staff */
  sign: function(ref){ return require('./_lib/gcp.js').docSigned(ref); }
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
  const op = s(b.op), pid = s(b.pid), by = s(who.name || who.email);
  try {
    const lvl = await _A.level(who);
    try { if (require('./_lib/nomoney.js').noMoney(who, await core().crmData(false))) return J(403, headers, { ok: false, error: require('./_lib/nomoney.js').REFUSE }); } catch (e) {}   /* patch PMPOSTALL: the SOV has GrayCo's prices */
    if (lvl === 'staff') return J(403, headers, { ok: false, error: 'The GC paperwork is for admins, the office, estimators and project managers.' });
    if (op === 'w9sign') {
      if (lvl !== 'admin') return J(403, headers, { ok: false, error: 'Only an admin signs GrayCo’s W-9.' });
      const r = await require('./_lib/w9auto.js').sigSet(b.strokes, who); return J(r.ok ? 200 : 400, headers, r);
    }
    if (!PID_RE.test(pid)) return J(400, headers, { ok: false, error: 'Open a job first.' });
    if (op === 'state') return J(200, headers, Object.assign({ ok: true, level: lvl, canSign: lvl === 'admin', canW9: lvl === 'admin' || lvl === 'office' }, await GD.state(pid)));
    if (op === 'open') {
      const id = s(b.id);
      if (id === 'gcd_w9' && lvl !== 'admin' && lvl !== 'office') return J(403, headers, { ok: false, error: 'GrayCo’s W-9 carries the tax ID — admins and the office open it.' });
      const f = await GD.gcDocFile(pid, id); if (!f) return J(404, headers, { ok: false, error: 'Not posted yet.' });
      return J(200, headers, { ok: true, url: await _A.sign(f.ref), name: f.name });
    }
    if (op === 'start') { const r = await GD.trigger({ pid: pid, force: true, by: by }); return J(r.ok ? 200 : (r.code || 400), headers, r.ok ? { ok: true, started: !!r.started, already: !!r.already, skipped: s(r.skipped) } : r); }
    if (op === 'retry') { const r = await GD.retry(pid, s(b.step), by); return J(r.ok ? 200 : (r.code || 400), headers, r); }
    if (op === 'sov_edit') { const r = await GD.sovEdit(pid, b.lines, by); return J(r.ok ? 200 : 400, headers, r.ok ? { ok: true } : r); }
    if (op === 'require') { await GD.setRequire(pid, b, by); return J(200, headers, { ok: true }); }
    return J(400, headers, { ok: false, error: 'Unknown request.' });
  } catch (e) {
    try { console.log('[gc-docs] ' + op + ' failed: ' + s(e && e.message).slice(0, 160)); } catch (x) {}
    return J(503, headers, { ok: false, error: 'The GC paperwork could not be reached just now — try again.' });
  }
};
exports.handler = require('./_lib/mailguard.js').seen(exports.handler);   /* patch PERSONWALL: a signed-in staff member's own click is not an automatic message */
