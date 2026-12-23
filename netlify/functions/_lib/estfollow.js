/* ============================================================================
   GrayCo — ESTIMATE FOLLOW-UP TEXTS (patch GOLIVE2).   netlify/functions/_lib/estfollow.js

   Owner 12/4: estimate follow-ups become TEXTS at 3 and 7 days after the estimate or contract was sent, while it is still
   unsigned. They replace the old e-mail nudges (portal-sign.js runFollowups now runs this).
   patch ESTREVIEW (owner decision 12/13): EVERY follow-up text is a ✅ Approvals card (golive.alwaysCardOf('estimate_followup')) — a
   person sends or dismisses it, and the Feb 1 24-hour auto-approve never takes it (autoappr.js 'estfollow').
     · Only estimates / contracts SENT on or after the go-live cutoff (_lib/golive.js isOld) — nothing from before it, ever.
     · From the GrayCo / PM local number through the one Twilio path: smsalert.sendC(phone, text, 'customer') — so ⏸ data-entry
       mode, the 🔕 contact switches and the go-live guard (pause.js) apply; STOP, "declined texts" and 🔕 are also checked here
       first (nothing is claimed for a blocked number).
     · Timing: due = sent + 3 days / + 7 days. Quiet hours (7 PM–7 AM Central) → 7:00 AM; Saturday / Sunday → Monday 8:00 AM
       (welcome.sendAt — the same rule as the customer welcome). The hourly portal-reminders run sends what is due.
     · One text per step per estimate, claimed in gc_kv list "gc_est_texts" before it is sent. If day 7 is already due when
       the first text could go (no cell number until then), only the day-7 text goes — never two at once.
     · Stops for good when the job is signed / lost / deleted, the request is signed / declined / void, or follow-ups are paused
       on the job (estFollowupsPaused / portalRemindersPaused).
     · January and after (patch ESTREVIEW): the text is always a ✅ Approvals card (a person sends or dismisses it) — never by itself.
     · Wording (short, portal link, the PM picked by ROLE — the job's PM, else the Senior PM, else the office — never by name):
       "Hi <first>, just checking in on your GrayCo estimate for <job>. You can review and sign it here: <portal link>.
        Questions? Reply here or call <PM> at <PM work phone>."
     · patch CUSTREACH (owner 12/9): the way it goes follows _lib/custreach.js — active on the portal (or Portal chosen) → a portal post
       + app push, no text; "E-mail" → the same words by e-mail; "Text + E-mail" → both; otherwise the text above.
   Tests swap _D.
   ========================================================================== */
'use strict';
const KEY = 'gc_est_texts';
const DAYS = [3, 7];
const DAY = 86400000;
const PIPE = /^(bidding|quoted|submitted|proposal|estimate sent|estimating|estimate|lead|pending|negotiat\w*|sent)$/i;
const SIGNED_ST = /^(active|approved|in.?progress|scheduled|contract|signed|sold|won|complete|completed|closed|done|on_hold)$/i;
const DEAD = /lost|dead|cancel|declin|no.?bid|not.?bidding/i;

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function phone10(v){ const d = s(v).replace(/\D/g, ''); const x = d.length === 11 && d[0] === '1' ? d.slice(1) : d; return /^[2-9]\d{9}$/.test(x) ? x : ''; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, n - 1) + '…' : v; }
function GL(){ return require('./golive.js'); }
function W(){ return require('./welcome.js'); }
function core(){ return require('../portal.js')._core; }

const _D = {
  now: function(){ return Date.now(); },
  data: async function(){ return core().crmData(true); },
  reqs: async function(){ const c = await core().kvListRead('gc_sign_requests'); return c ? c.list : []; },
  approvals: async function(){ const c = await core().kvListRead(core().AQ_KEY); return c ? c.list : []; },
  read: async function(){ const c = await core().kvListRead(KEY); if (!c) throw new Error('unreadable'); return c.list; },
  update: async function(fn){ return core().kvListUpdate(KEY, fn); },
  needsApproval: function(){ return process.env.PORTAL_AUTO_EMAIL !== '1'; },
  optouts: async function(){ try { return await require('./smsalert.js')._D.optouts(); } catch (e) { return {}; } },
  consentNo: async function(ph){ try { return await require('./smsalert.js')._D.consentNo(ph); } catch (e) { return false; } },
  textOff: async function(ph){ try { const CP = require('./contactpref.js'); const hits = await CP.check({ phones: [ph] }); return !!(hits && hits.length); } catch (e) { return false; } },
  link: async function(pid){ try { return W().linkOf(await core().createFor(pid, 'auto: estimate follow-up text')); } catch (e) { return ''; } },
  send: async function(ph, body, ctx){ return require('./smsalert.js').sendC(ph, body, 'customer', ctx); },
  off: function(){ return process.env.EST_FOLLOWUPS_OFF === '1'; },
  /* patch CUSTREACH: how this customer is reached (active on the portal → a portal post + push; else their setting) */
  route: async function(data, p){ return require('./custreach.js').routeFor(data, p, 'estimate_followup'); },
  deliver: async function(r, o){ return require('./custreach.js').deliver(r, o); },
  mail: async function(to, subject, html){ return core().sendMail(to, subject, html); }
};

/* when step n (0 / 1) may go: sent + DAYS[n], then outside 9–5 → 9 AM, weekend → Monday 9 AM */
function dueAt(sentMs, n){ return W().sendAt(sentMs + DAYS[n] * DAY, false); }
function signedJob(p){ return SIGNED_ST.test(s(p.status)) || low(p.contractStatus) === 'signed' || !!s(p.contractSignedAt); }
function findProject(data, pid){ return arr(data && data.projects).find(function(p){ return s(p.id) === s(pid); }) || null; }

/* what was sent and not signed (the same rule the e-mail follow-ups used) */
function candidates(data, reqs, aq, needsApproval){
  const out = [];
  arr(reqs).forEach(function(r){
    if (!/^(estimate|contract)$/.test(s(r.kind))) return;
    const a = arr(aq).find(function(x){ return s(x.id) === 'appr_sign_' + s(r.id); });
    const sentAt = r.mailed === true ? s(r.sentAt || r.createdAt) : (a && a.status === 'sent' ? s(a.sentAt || a.updatedAt) : (!needsApproval ? s(r.createdAt) : ''));
    out.push({ key: 'r_' + s(r.id), pid: s(r.pid), r: r, sentAt: sentAt, what: s(r.kind) === 'contract' ? 'contract' : 'estimate' });
  });
  arr(data && data.projects).forEach(function(p){
    const sent = s(p.proposalSentAt); if (!sent || !PIPE.test(s(p.status))) return;
    if (out.some(function(c){ return c.pid === s(p.id); })) return;
    out.push({ key: 'p_' + s(p.id) + '_' + sent.slice(0, 10), pid: s(p.id), r: null, sentAt: sent, what: 'estimate' });
  });
  return out;
}
function stopWhy(p, c){
  if (!p || p.deleted === true) return 'deleted';
  if (DEAD.test(s(p.status))) return 'lost';
  if (signedJob(p)) return 'signed';
  if (c.r && s(c.r.status) && c.r.status !== 'pending') return s(c.r.status);
  return '';
}
function textFor(o){
  return 'Hi ' + (o.first || 'there') + ', just checking in on your GrayCo ' + o.what + ' for ' + clip(o.job || 'your project', 60) + '. You can review and sign it here: ' + o.link
    + '. Questions? Reply here or call ' + (o.pm && o.pm.name ? o.pm.name : 'GrayCo') + (o.pm && o.pm.phone ? ' at ' + o.pm.phone : '') + '.';
}

async function run(opts){
  opts = opts || {};
  if (_D.off()) return { ok: true, off: true };
  const G = GL(); try { await G.loadCutoff(); } catch (e) {}
  const t = opts.now != null ? +opts.now : _D.now();
  const rep = { ok: true, sent: 0, waiting: 0, stopped: 0, blocked: 0, beforeGoLive: 0, details: [] };
  const data = await _D.data(), reqs = await _D.reqs(), aq = await _D.approvals();
  let list; try { list = await _D.read(); } catch (e) { return { ok: false, error: 'gc_est_texts unreadable' }; }
  const recOf = function(k){ return list.find(function(x){ return s(x.id) === k; }) || null; };
  for (const c of candidates(data, reqs, aq, _D.needsApproval())) {
    const prev = recOf(c.key);
    if (prev && prev.stopped) continue;
    const p = findProject(data, c.pid);
    const why = stopWhy(p, c);
    if (why) {
      if (prev) { await _D.update(function(l){ const x = l.find(function(y){ return s(y.id) === c.key; }); if (!x || x.stopped) return null; x.stopped = why; x.stoppedAt = new Date(t).toISOString(); return { list: l, check: function(l2){ return l2.some(function(y){ return s(y.id) === c.key && y.stopped; }); } }; }); rep.stopped++; }
      continue;
    }
    const sentMs = G.whenMs(c.sentAt); if (!isFinite(sentMs)) continue;
    if (sentMs < G.cutoffMs()) { rep.beforeGoLive++; continue; }   /* sent before the go-live cutoff: never */
    if (p.portalRemindersPaused === true || p.estFollowupsPaused === true || p.importedHistory === true || p.historyOnly === true || p.noSend === true) continue;
    const done = prev ? arr(prev.sent).length + arr(prev.skippedSteps).length : 0;
    if (done >= DAYS.length) continue;
    /* the latest step that is due now; earlier unsent steps are skipped (never two texts at once) */
    let n = -1; for (let i = DAYS.length - 1; i >= done; i--) { if (dueAt(sentMs, i) <= t) { n = i; break; } }
    if (n < 0) { rep.waiting++; continue; }
    const cu = W()._t.customerOf(data, 'job', p) || {};
    /* patch CUSTREACH: active on the portal → a portal post + app push (no text); a customer who wants e-mail → an e-mail */
    let rt = null; try { rt = await _D.route(data, p); } catch (e) { rt = null; }
    const how = rt && /^(portal|email)$/.test(rt.route) ? rt.route : 'text';
    const ph = phone10(cu.phone || p.clientPhone || p.customerPhone || p.phone);
    if (how === 'text') {
      if (!ph) { rep.blocked++; rep.details.push({ key: c.key, n: n + 1, why: 'no mobile' }); continue; }
      const opt = await _D.optouts();
      const block = opt[ph] ? 'STOP' : (await _D.consentNo(ph)) ? 'declined texts' : (await _D.textOff(ph)) ? '🔕 texts off' : '';
      if (block) { rep.blocked++; rep.details.push({ key: c.key, n: n + 1, why: block }); continue; }
    }
    /* claim step n (and mark the skipped earlier ones) */
    let claimed = false;
    const at = new Date(t).toISOString();
    await _D.update(function(l){
      let x = l.find(function(y){ return s(y.id) === c.key; });
      const have = x ? arr(x.sent).length + arr(x.skippedSteps).length : 0;
      if (x && (x.stopped || have !== done)) return null;
      if (!x) { x = { id: c.key, pid: c.pid, sentAt: c.sentAt, sent: [], skippedSteps: [] }; l.push(x); }
      x.skippedSteps = arr(x.skippedSteps); x.sent = arr(x.sent);
      for (let i = have; i < n; i++) x.skippedSteps.push({ n: i + 1, at: at, why: 'a later step was already due' });
      x.sent.push({ n: n + 1, at: at, how: 'sending' }); claimed = true;
      return { list: l, check: function(l2){ return l2.some(function(y){ return s(y.id) === c.key && arr(y.sent).some(function(z){ return z.n === n + 1; }); }); } };
    });
    if (!claimed) continue;
    const link = await _D.link(c.pid);
    const pm = W().pmCard(data, { job: p });
    const body = textFor({ first: s(cu.first) || s(p.client || p.customer).split(/\s+/)[0], what: c.what, job: s(p.name || p.address), link: link || W().PORTAL, pm: pm });
    /* patch GOLIVE2 JANUARY: in January the text becomes a ✅ Approvals card (a person sends or dismisses it) */
    const sendOne = function(){
      if (how === 'portal') return _D.deliver(rt, { pid: c.pid, kind: 'estimate_followup', id: 'estf_' + c.key + '_' + (n + 1), post: require('./custreach.js').words('estimate_followup', { job: s(p.name || p.address), what: c.what }).post });
      if (how === 'email') return _D.mail(rt.email, 'Your GrayCo ' + c.what + ' for ' + clip(s(p.name || p.address) || 'your project', 60), '<p style="font-size:15px;line-height:1.5">' + body.replace(/[&<>"]/g, function(x){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[x]; }) + '</p>');
      const tx = _D.send(ph, body, { kind: 'customer', pid: c.pid });
      if (rt && rt.route === 'both') return Promise.resolve(tx).then(function(tr){ return Promise.resolve(_D.mail(rt.email, 'Your GrayCo ' + c.what + ' for ' + clip(s(p.name || p.address) || 'your project', 60), '<p style="font-size:15px;line-height:1.5">' + body.replace(/[&<>"]/g, function(x){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[x]; }) + '</p>')).then(function(){ return tr; }, function(){ return tr; }); });
      return tx;
    };
    let r; try { r = await G.auto('estimate_followup', function(){ return G.withSource(sentMs, sendOne, c.what + ' sent'); }, { pid: c.pid, jobName: s(p.name || p.address), sourceAt: c.sentAt, key: c.key + '_' + (n + 1) }); } catch (e) { r = { ok: false, why: s(e && e.message) }; }
    await _D.update(function(l){ const x = l.find(function(y){ return s(y.id) === c.key; }); if (!x) return null;
      x.sent = arr(x.sent).map(function(z){ return z.n === n + 1 && z.how === 'sending' ? { n: n + 1, at: at, how: r && r.ok ? (r.january ? 'approval card (January)' : r.held ? 'held (9 AM–5 PM)' : how === 'portal' ? 'portal post' : how === 'email' ? 'e-mail' : 'text') : 'failed', why: r && r.ok ? '' : s(r && (r.why || r.status)) } : z; });
      return { list: l, check: function(){ return true; } }; });
    if (r && r.ok && r.january) { rep.carded = (rep.carded || 0) + 1; rep.details.push({ key: c.key, n: n + 1, how: 'approval card (January)' }); }
    else if (r && r.ok) { rep.sent++; rep.details.push({ key: c.key, n: n + 1, how: how === 'portal' ? 'portal post' : how === 'email' ? 'e-mail' : 'text' }); } else rep.details.push({ key: c.key, n: n + 1, why: 'failed' });
  }
  return rep;
}
module.exports = { KEY, DAYS, _D, run, dueAt, candidates, textFor, stopWhy };
