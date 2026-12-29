/* __GC_PATCH_LEADVET__ */
/* ── patch LEADVET (owner 12/28) — the screens of netlify/functions/_lib/leadvet.js (tools/leadvet_ui.js, inserted by tools/patch_LEADVET.py) ──
   "customers replying back to our auto text is how we vet them quickly". The server writes lead.vet; here it is only shown:
   1. mark(lead)   the small mark on a list row (computer and phone): Waiting for their text · Replied · No reply · Text did not arrive
   2. up(lead)     a lead that replied and that nobody has taken yet goes to the top of the list
   3. the box on the lead page: "Replied: real person" with the time, or "No reply" with ↩ Bring back. Their words and pictures are right under it (💬 Texts).
   No timers of its own that call the cloud; nothing here writes to a customer. */
(function(){
var W = window; if (W._gcLeadVet) return;
var D = W.document;
function s(v){ return v == null ? '' : String(v).trim(); }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function when(t, day){ var d = Date.parse(s(t)); if (!isFinite(d)) return ''; try { return new Date(d).toLocaleString('en-US', Object.assign({ timeZone: 'America/Chicago', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }, day ? { weekday: 'short' } : {})); } catch (e) { return ''; } }
function of(l){ l = l || {}; var v = obj(l.vet); return s(v.st) ? v : obj(obj(l.leadExtra).vet); }
/* brought back = that time is in vetBadWas: true on every screen, also when an older copy still carries the mark */
function bad(l){ var at = s(obj(l && l.vetBad).at); return !!at && !(Array.isArray(l.vetBadWas) ? l.vetBadWas : []).some(function(w){ return s(obj(w).at) === at; }); }
function shut(l){ return !l || !!(l.deleted || l.archived || l.converted || s(l.pid)) || /won|lost|dead|declin/i.test(s(l.stage) + ' ' + s(l.status)); }
var C = { ok: '#166534;background:#dcfce7;border-color:#bbf7d0', wait: '#475569;background:#f1f5f9;border-color:#e2e8f0', no: '#7f1d1d;background:#fef2f2;border-color:#fecaca', warn: '#92400e;background:#fffbeb;border-color:#fde68a' };
/* what the lead shows, in plain words: { k, t: the mark, c: colors, h: the box's first line, x: the box's second line } */
function say(l){
  var v = of(l), st = s(v.st); if (!st) return null;
  if (bad(l)) return { k: 'silent', t: 'No reply', c: C.no, h: 'No reply to our text', x: 'Set to Bad by itself' + (when(l.vetBad.at) ? ' on ' + when(l.vetBad.at) : '') + '. It comes back when they write or call.', back: true };
  if (v.no === 'wrong') return { k: 'wrong', t: 'Replied: wrong number?', c: C.warn, h: 'They wrote that this is a wrong number', x: (when(v.repliedAt) ? when(v.repliedAt) + '. ' : '') + 'Probably not a lead. Have a look, then mark it.' };
  if (v.no === 'stop') return { k: 'stop', t: 'No texts: they said STOP', c: C.warn, h: 'They asked us not to text', x: (when(v.repliedAt) ? when(v.repliedAt) + '. ' : '') + 'We do not text them. Call them if it looks like real work.' };
  if (s(v.repliedAt)) { var call = v.how === 'call'; return { k: 'replied', t: (call ? 'Called again ' : 'Replied ') + when(v.repliedAt), c: C.ok, h: (call ? 'Called again' : 'Replied') + ': real person', x: when(v.repliedAt, true) }; }
  if (st === 'undelivered') return { k: 'undelivered', t: 'Text did not arrive', c: C.warn, h: 'Call them: text did not arrive', x: 'Our text did not reach this number. It may be a home phone.' };
  if (st === 'waiting') return { k: 'waiting', t: 'Waiting for their text', c: C.wait, h: 'Waiting for their text', x: 'We texted them' + (when(v.sentAt) ? ' ' + when(v.sentAt) : '') + '.' + (s(v.talkedAt) ? ' Somebody talked with them.' : v.em || !s(v.due) ? '' : ' No answer by ' + when(v.due, true) + ': it goes to Bad by itself.') };
  if (st === 'held') return { k: 'held', t: 'Our text goes at 9 AM', c: C.wait, h: 'Our first text goes at 9 AM', x: 'Automatic texts go from 9 AM to 5 PM.' };
  if (st === 'card') return { k: 'card', t: 'Our text waits for an OK', c: C.wait, h: 'Our first text waits for an OK', x: 'It is in Approvals.' };
  return null;
}
function mark(l){ var m = say(l); if (!m || (shut(l) && !/^(silent|replied)$/.test(m.k))) return ''; return '<div class="gclv-r"><span class="gclv-m" data-lv="' + m.k + '" style="display:inline-block;max-width:100%;box-sizing:border-box;margin-top:4px;padding:2px 8px;border:1px solid;border-radius:999px;font:700 12px/1.4 Inter,Arial,sans-serif;white-space:normal;color:' + m.c + '">' + esc(m.t) + '</span></div>'; }
/* real, open, and nobody has it or answered it yet: newest answer first */
function up(l){
  var v = of(l), t = Date.parse(s(v.repliedAt)); if (!isFinite(t) || v.no || shut(l) || Date.now() - t > 14 * 864e5) return 0;
  if (s(l.pm || l.pmEmail || l.estimator || l.estimatorEmail || l.apm) || /^(good|pm_good|bad|pm_bad)$/.test(s(l.lsaCheck)) || s(obj(l.lwAns).at) || s(obj(l.lwMade).at) || s(obj(l.lwGood).at)) return 0;
  return t;
}
/* the pictures they texted, in 💬 Texts */
function pics(e){ return (Array.isArray(e && e.media) ? e.media : []).filter(function(m){ return /^sb:/.test(s(m && m.ref)); }).map(function(m){ return /^image\//.test(s(m.type)) || !s(m.type) ? '<a data-lv-pic="' + esc(m.ref) + '" target="_blank" rel="noopener" style="display:inline-block;margin:6px 6px 0 0"><img alt="Picture they sent" style="display:block;max-width:180px;max-height:180px;border-radius:8px;border:1px solid #e2e8f0;min-width:44px;min-height:44px;background:#f1f5f9"></a>' : '<a data-lv-pic="' + esc(m.ref) + '" target="_blank" rel="noopener" style="display:inline-block;margin:6px 6px 0 0;color:#1d4ed8;font-weight:700">📎 ' + esc(m.name || 'File they sent') + '</a>'; }).join(''); }
function fill(box){ if (!box || typeof W._gcFileUrl !== 'function') return; Array.prototype.forEach.call(box.querySelectorAll('[data-lv-pic]:not([href])'), function(a){ var r = a.getAttribute('data-lv-pic'); Promise.resolve(W._gcFileUrl(r)).then(function(u){ if (!u) return; a.href = u; var i = a.querySelector('img'); if (i) i.src = u; }, function(){}); }); }
/* ── the lead page ── */
var BUSY = {}, MSG = {};
function open(){ var H = W._gcLeadsHub, id = H && H.ui && H.ui().open; return id ? (((W._crm && W._crm.leads) || []).filter(function(x){ return x && s(x.id) === s(id); })[0] || null) : null; }
function box(){
  try {
    var d = D.getElementById('gcl-drawer'); if (!d || !d.getClientRects().length) return;
    var l = open(), have = d.querySelector('#gc-lead-vet'), m = l && say(l); if (!m) { if (have) have.remove(); return; }
    var id = s(l.id), sig = [id, m.k, m.h, m.x, BUSY[id] ? 1 : 0, s(MSG[id])].join('|'); var cr = d.querySelector('#gc-call-rec'); if (have && cr && cr.parentElement === d && (cr.compareDocumentPosition(have) & 4)) d.insertBefore(have, cr);   /* right above their words */
    if (have && have.getAttribute('data-sig') === sig) return;
    var b = have || D.createElement('div'); b.id = 'gc-lead-vet'; b.setAttribute('data-sig', sig); b.setAttribute('data-lv', m.k);
    var cs = m.c.split(/;/); b.style.cssText = 'order:1;margin:10px 16px 0;padding:10px 12px;border-radius:10px;border:1px solid;font:14px/1.45 Inter,Arial,sans-serif;display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;color:' + cs[0] + ';' + cs.slice(1).join(';');
    b.innerHTML = '<div style="flex:1 1 200px;min-width:0"><b style="font-size:15px">' + (m.k === 'replied' ? '✓ ' : '') + esc(m.h) + '</b>' + (m.x ? '<div style="color:#334155">' + esc(m.x) + '</div>' : '') + (MSG[id] ? '<div role="status" style="color:#334155">' + esc(MSG[id]) + '</div>' : '') + '</div>'
      + (m.back ? '<button type="button" data-lv-back="' + esc(id) + '"' + (BUSY[id] ? ' disabled' : '') + ' style="min-height:44px;padding:0 16px;border-radius:10px;border:1px solid #166534;background:#fff;color:#166534;font:700 14px Inter,Arial,sans-serif;cursor:pointer">' + (BUSY[id] ? 'One moment…' : '↩ Bring back') + '</button>' : '');
    if (!have) d.insertBefore(b, cr && cr.parentElement === d ? cr : d.firstChild);
  } catch (e) {}
}
/* the same as the server did (leadvet.js backRec), so this screen is right at once */
function undo(x, at, who){
  var w = obj(obj(x.vetBad).was); ['lsaCheck', 'lsaReason', 'lsaReasonBy', 'lsaReasonAt', 'lsaDecidedBy', 'lsaDecidedAt', 'lsaVia', 'lostReason', 'lostAt', 'stage', 'stageChangedAt', 'status', 'lwAns'].forEach(function(k){ if (w[k] != null) x[k] = w[k]; else if (x[k] !== undefined) x[k] = null; });   /* null, not taken out: another open screen never puts the old value back */
  x.leadExtra = Object.assign({}, obj(x.leadExtra)); if (s(w.ex)) x.leadExtra.lsaCheck = w.ex; else if (x.leadExtra.lsaCheck !== undefined) x.leadExtra.lsaCheck = '';
  x.vetBadWas = (Array.isArray(x.vetBadWas) ? x.vetBadWas : []).concat([{ at: s(obj(x.vetBad).at), undoneAt: at }]).slice(-10); x.vetBad = null;
  x.vet = Object.assign({}, of(x), { st: 'back', backBy: who, backAt: at }); return x;
}
function bringBack(id){
  if (BUSY[id]) return; BUSY[id] = 1; MSG[id] = ''; box();
  Promise.resolve(W.fetch('/.netlify/functions/texts?leadback=1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ leadId: id }) })).then(function(r){ return r.json().catch(function(){ return {}; }); }, function(){ return {}; }).then(function(j){
    var H = W._gcLeadsHub, me = ''; try { me = s(W.__GC_AUTH__ && W.__GC_AUTH__.name && W.__GC_AUTH__.name()); } catch (e) {}
    if (!j || !j.ok) { BUSY[id] = 0; MSG[id] = s(j && j.error) || 'Not saved yet, tap again.'; box(); return; }
    Promise.resolve(H && H.patchLead ? H.patchLead(id, function(x){ if (bad(x)) undo(x, s(j.at) || new Date().toISOString(), me); }) : 0).then(function(){}, function(){}).then(function(){ BUSY[id] = 0; MSG[id] = ''; box(); });
  });
}
D.addEventListener('click', function(e){ var t = e.target && e.target.closest ? e.target.closest('[data-lv-back]') : null; if (!t) return; e.preventDefault(); e.stopPropagation(); bringBack(t.getAttribute('data-lv-back')); }, true);
W._gcLeadVet = { of: of, say: say, mark: mark, up: up, pics: pics, fill: fill, box: box, bad: bad };
})();
