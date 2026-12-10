/* patch LEADNUDGE (owner 12/10, on this card: "be able to push the notification or switch PMs/estimators on the job etc"). Owners /
   admins only, like the card (roles, never names).
   🔔 Nudge — ONE reminder to the person the row names (its PM, else estimator, else APM) through the staff routing (bid-inbox ?lwnudge=1 →
     _lib/leadnudge.js: 🔔 For you every time; a push — held for the 7 AM bundle in quiet hours; a text only in work hours, per their own
     switch; ⚙ 🔔 Who gets alerts → "lead_nudge"). Never the customer. At most one per lead per hour (the server's ledger decides; the
     button is off until then). Who and when is kept on the lead: lwNudge { at, by, byEmail, to, field } + every nudge in lwNudgeLog
     (never trimmed). A nudge is not a contact: the clock goes on. No one on the lead → no Nudge (per LEADSADM the admins assign —
     they are the ones looking at this card); the row's 🔁 Assign does that.
   🔁 Switch — an inline PM / estimator picker on the row. Saving reuses the existing paths: the PM through the Leads page's assign (the
     Assign ▾ picker's own save: assignedAt, history, ASGTEXT text + 🔔 notice via bid-inbox ?notify=1), the estimator through PORTALSTAGE's
     👤 Give to… (admins directly; the office's pick waits for an admin's ✅ Approvals OK). When the lead's person changes, lwSwitch
     { at, by, field, from, to } restarts the clock for the new person (lead-watch.js asgAt); every switch is kept in lwSwitchLog. */
var LN = { n: {}, busy: {}, open: '', pm: '', est: '', last: null };
function lnTime(v){ var d = new Date(v); if (isNaN(d)) return ''; var t = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }), n = new Date();
  return d.toDateString() === n.toDateString() ? t : (d.getMonth() + 1) + '/' + d.getDate() + ' ' + t; }
function lnLast(l){ var a = obj(l && l.lwNudge), b = LN.n[s(l && l.id)]; if (b && (!s(a.at) || s(b.at) > s(a.at))) return b; return s(a.at) ? a : null; }
function lnFresh(l){ var x = lnLast(l), t = x ? Date.parse(x.at) : NaN; return isFinite(t) && Date.now() - t < 3600e3 ? x : null; }
function lnWho(l){ return s(l && (l.pm || l.estimator || l.apm)); }
function lnLine(l){ var x = lnLast(l); if (!x) return '';
  return '<span data-lw-nudged="' + esc(l.id) + '" style="display:block;font-size:12px;color:#6b7280">🔔 Nudged ' + esc(lnTime(x.at)) + (s(x.by) ? ' by ' + esc(x.by) : '') + (s(x.to) && s(x.to) !== lnWho(l) ? ' (to ' + esc(x.to) + ')' : '') + '</span>'; }
function lnActs(l){
  var id = esc(l.id), who = lnWho(l), f = lnFresh(l), b = '';
  if (who) {
    if (LN.busy[s(l.id)]) b += '<button type="button" disabled style="' + LRB + 'border:1px solid #cbd5e1;background:#f8fafc;color:#64748b;cursor:default">Sending…</button>';
    else if (f) b += '<button type="button" disabled data-lw-nudge="' + id + '" title="Nudged ' + esc(lnTime(f.at)) + (s(f.by) ? ' by ' + esc(f.by) : '') + ' — one nudge an hour" style="' + LRB + 'border:1px solid #e2e8f0;background:#f8fafc;color:#64748b;cursor:default">🔔 Nudged ' + esc(lnTime(f.at)) + '</button>';
    else b += '<button type="button" data-lw-nudge="' + id + '" title="Remind ' + esc(who) + ' about this lead: 🔔 in the CRM, plus a push and a text in work hours (their own settings). Never the customer. Once an hour." style="' + LRB + 'border:1px solid #f59e0b;background:#fffbeb;color:#92400e">🔔 Nudge</button>';
  }
  b += '<button type="button" data-lw-switch="' + id + '" aria-expanded="' + (LN.open === s(l.id)) + '" title="' + (who ? 'Switch the PM and / or estimator on this lead' : 'Give this lead to a PM or estimator') + '" style="' + LRB + 'border:1px solid #93c5fd;background:' + (LN.open === s(l.id) ? '#dbeafe' : '#eff6ff') + ';color:#1e40af">' + (who ? '🔁 Switch' : '🔁 Assign') + '</button>';
  return b;
}
function lnPmList(){ var H = W._gcLeadsHub, a = []; try { a = H && typeof H.people === 'function' ? arr(H.people()) : []; } catch (e) { a = []; } return a.map(s).filter(Boolean); }
function lnEstList(){ var P = W._gcPortalStage, a = []; try { a = P && typeof P.people === 'function' ? arr(P.people()) : []; } catch (e) { a = []; } return a.map(function(u){ return s(u && u.name); }).filter(Boolean); }
function lnOpts(names, cur, none){
  var seen = {}, out = '<option value=""' + (cur ? '' : ' selected') + '>' + esc(none) + '</option>';
  if (cur && !names.some(function(n){ return low(n) === low(cur); })) names = [cur].concat(names);
  names.forEach(function(n){ if (seen[low(n)]) return; seen[low(n)] = 1; out += '<option value="' + esc(n) + '"' + (low(n) === low(cur) ? ' selected' : '') + '>' + esc(n) + '</option>'; });
  return out;
}
function lnPanel(l){
  if (LN.open !== s(l.id)) return '';
  var PS = W._gcPortalStage, ask = false; try { ask = !!(PS && PS.can && PS.can().needsOk); } catch (e) {}
  var SEL = 'min-height:36px;max-width:100%;padding:0 8px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#0f172a;font:600 13px Inter,Arial,sans-serif';
  return '<div data-lw-swpanel="' + esc(l.id) + '" style="flex:1 1 100%;display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;padding:8px 10px;margin-top:2px;border:1px solid #bfdbfe;border-radius:10px;background:#fff">'
    + '<label style="display:inline-flex;align-items:center;gap:6px;font:700 12.5px Inter,Arial,sans-serif;color:#334155">PM <select data-lw-swpm aria-label="Project manager" style="' + SEL + '">' + lnOpts(lnPmList(), LN.pm, '— no PM —') + '</select></label>'
    + '<label style="display:inline-flex;align-items:center;gap:6px;font:700 12.5px Inter,Arial,sans-serif;color:#334155">Estimator <select data-lw-swest aria-label="Estimator" style="' + SEL + '">' + lnOpts(lnEstList(), LN.est, '— no estimator —') + '</select></label>'
    + '<button type="button" data-lw-swsave="' + esc(l.id) + '" style="' + LRB + 'border:1px solid #1d4ed8;background:#2563eb;color:#fff">' + (ask ? '⏳ Ask an admin' : 'Save') + '</button>'
    + '<button type="button" data-lw-swx="1" style="' + LRB + 'border:1px solid #cbd5e1;background:#fff;color:#475569">Cancel</button>'
    + '<span style="flex:1 1 100%;font-size:12px;color:#64748b">The new person gets the usual assignment notice' + (ask ? '; an estimator pick waits for an admin’s OK' : '') + '. Their 24 h clock starts now.</span></div>';
}
function lnLead(id){ return leads().filter(function(x){ return s(x.id) === s(id); })[0] || null; }
function lnSave(id, f){
  try { if (W._gcLeadsHub && typeof W._gcLeadsHub.patchLead === 'function') return Promise.resolve(W._gcLeadsHub.patchLead(id, f)); } catch (e) {}
  return new Promise(function(res){ try { if (typeof W._setLeads !== 'function') return res(false);
    W._setLeads(function(list){ return arr(list).map(function(l){ if (!l || s(l.id) !== s(id)) return l; var y = Object.assign({}, l); f(y); y.updatedAt = new Date().toISOString(); return y; }); }); res(true); } catch (e) { res(false); } });
}
function lnToast(t){ try { if (typeof W._gcToast === 'function') return W._gcToast(t); } catch (e) {} }
function lnFn(body){
  return W.fetch('/.netlify/functions/bid-inbox?lwnudge=1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j = obj(j); j.__code = r.status; return j; }); });
}
function lnNudge(id){
  id = s(id); var l = lnLead(id);
  if (!admin() || !l || LN.busy[id] || lnFresh(l) || !lnWho(l)) return Promise.resolve(false);
  LN.busy[id] = 1; lrRepaint();
  return lnFn({ lead: l }).then(function(j){
    delete LN.busy[id];
    if (j.ok && j.rec) {
      var rec = { at: s(j.rec.at) || new Date().toISOString(), by: s(j.rec.by) || myName(), byEmail: myEmail(), to: s(j.rec.to), field: s(j.rec.field), k: (riskOf(l) || {}).k || '' };
      LN.n[id] = rec; LN.last = { id: id, rec: rec, how: j.rec.how };
      var h = obj(j.rec.how); lnToast('🔔 Nudged ' + (rec.to || 'them') + ' — 🔔 in the CRM' + (/^sent$/.test(s(h.push)) ? ', push sent' : /held/.test(s(h.push)) ? ', push at 7 AM' : '') + (/^sent$/.test(s(h.text)) ? ', texted' : ''));
      lrRepaint();
      return lnSave(id, function(x){ x.lwNudge = rec; x.lwNudgeLog = arr(x.lwNudgeLog).concat([rec]); }).then(function(){ lrRepaint(); return true; }, function(){ return true; });
    }
    if (j.__code === 429 && s(j.last)) { LN.n[id] = { at: s(j.last), by: s(obj(l.lwNudge).by), to: lnWho(l) }; }
    lnToast(s(j.error || j.why) || 'Could not nudge just now — try again.'); lrRepaint(); return false;
  }, function(){ delete LN.busy[id]; lnToast('Could not nudge just now — try again.'); lrRepaint(); return false; });
}
function lnSwitch(id, pm, est){
  id = s(id); pm = s(pm); est = s(est); var l0 = lnLead(id), H = W._gcLeadsHub, PS = W._gcPortalStage;
  if (!admin() || !l0) return Promise.resolve(false);
  var from = { pm: s(l0.pm), est: s(l0.estimator), who: lnWho(l0) }, did = [], at = new Date().toISOString(), p = Promise.resolve();
  if (pm && low(pm) !== low(from.pm) && H && typeof H.assign === 'function' && (typeof H.canAssign !== 'function' || H.canAssign()))
    p = p.then(function(){ return H.assign(id, pm); }).then(function(ok){ if (ok) did.push('pm'); });
  if (est && low(est) !== low(from.est) && PS && typeof PS.give === 'function')
    p = p.then(function(){ return PS.give(id, est); }).then(function(r){ if (r === 'given') did.push('estimator'); else if (r === 'asked') did.push('asked'); });
  return p.then(function(){
    LN.open = ''; LN.pm = ''; LN.est = '';
    var real = did.filter(function(x){ return x !== 'asked'; });
    if (!real.length) { lrRepaint(); return did.length ? 'asked' : false; }
    /* what was just saved (the synced list may not have it yet) */
    var nPm = did.indexOf('pm') >= 0 ? pm : from.pm, nEst = did.indexOf('estimator') >= 0 ? est : from.est, to = s(nPm || nEst || l0.apm), moved = !!to && low(to) !== low(from.who);
    var rec = { at: at, by: myName() || myEmail() || 'owner', byEmail: myEmail(), field: real.join('+'), from: from.who, to: to, pm: nPm, estimator: nEst };
    return lnSave(id, function(x){ if (moved) x.lwSwitch = rec; x.lwSwitchLog = arr(x.lwSwitchLog).concat([rec]); }).then(function(){ LAST.at = 0; lrRepaint(); return 'switched'; });
  }, function(){ lrRepaint(); return false; });
}
D.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target.closest('[data-lw-nudge],[data-lw-switch],[data-lw-swsave],[data-lw-swx]') : null; if (!t) return;
  e.preventDefault(); e.stopPropagation();
  if (!admin()) return;
  if (t.hasAttribute('data-lw-nudge')) { if (!t.disabled) lnNudge(t.getAttribute('data-lw-nudge')); return; }
  if (t.hasAttribute('data-lw-switch')) { var id = s(t.getAttribute('data-lw-switch')), l = lnLead(id);
    if (LN.open === id) LN.open = ''; else { LN.open = id; LN.pm = s(l && l.pm); LN.est = s(l && l.estimator); } lrRepaint(); return; }
  if (t.hasAttribute('data-lw-swx')) { LN.open = ''; lrRepaint(); return; }
  var pn = t.closest('[data-lw-swpanel]'), sp = pn && pn.querySelector('[data-lw-swpm]'), se = pn && pn.querySelector('[data-lw-swest]');
  t.disabled = true; t.textContent = 'Saving…';
  lnSwitch(t.getAttribute('data-lw-swsave'), sp ? sp.value : LN.pm, se ? se.value : LN.est);
}, true);
D.addEventListener('change', function(e){
  var t = e.target; if (!t || !t.closest || !t.closest('[data-lw-swpanel]')) return;
  if (t.hasAttribute('data-lw-swpm')) LN.pm = s(t.value); if (t.hasAttribute('data-lw-swest')) LN.est = s(t.value);
}, true);

