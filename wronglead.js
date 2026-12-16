/* wronglead.js — patch WRONGLEAD (owner 12/16: a RESIDENTIAL CompanyCam lead's drawer showed a commercial BuildingConnected bid —
   its whole Notes box was the bid invite (scope, trades, GC, the GC's "Message from GC … (Preconstruction PM …)"), P10, assigned to the
   owner, stage Estimating with "Lost because: Not bidding (bid job deleted)"; "this thing with Morgan shouldn't be on this job"; and the
   ✕ would not close the drawer).
   THE CAUSE: the Lead Inbox import already writes only its own lead (LEADFIX-1). The cross-write came from LEADKEEP (gc_kv
   'gc_lead_keep'), the safety net that puts back what a person set on a lead (priority, stage, PM / estimator, notes when empty …).
   It finds a lead's record by every id the lead ever had — including the ids a duplicates merge folded into a bid lead (mergedFrom) —
   and a record found by an id was applied with no further check. A bid lead that once had the CompanyCam lead merged into it carries
   that lead's id; when the CompanyCam lead is back on the list (the merge undone / the CompanyCam sync), LEADKEEP found the BID's record
   for it and copied the bid's values onto the homeowner lead: its empty notes became the bid invite, priority 10, the bid's estimator,
   the bid's stage (Estimating — set straight on the lead, so the old Lost reason stayed). Every 3 s, on every computer.
   THE FIX:
     · LEADKEEP stamps each value with the lead it came from and that lead's kind (bid / own). A lead that did not come from a bid invite
       (CompanyCam, QuickBooks, website, text, phone, RoofScout, a residential / homeowner lead) takes back ONLY values it set itself;
       a bid lead never takes an own lead's values. Own leads get no weak keys (inbox item, bid #, name) at all.
     · A bid's notes LEADKEEP will not put on a lead wait as "📨 GC message — pick the lead" (Leads ⋯ More) with a lead picker.
     · The drawer (admin / office): "↪ Not this lead → move to…" moves note lines to the right lead or to "pick the lead" — the moved
       text stays on this lead in notesArchive (archive, never delete) — and "⛓ Unlink bid" takes the bid links off (kept in unlinkedBids).
     · "Lost because" shows only on a Lost lead; a lead set to an open stage keeps its old reason in lostReasonHistory, not on the card.
     · ✕ / Esc always close the drawer: ✕ is handled before anything else is looked up; a press on ✕ that the 3-s redraw took away
       still closes; the close itself is in try/finally; the nudge / To-Do notice (#gcn-card, top right, above the drawer) no longer
       covers the ✕ — it goes under the drawer and to its left while a drawer is open.
     · LEADKEEP waits for this file (the page loads its scripts in stages; before it, the old rule would run).
   API: window._gcWrongLead = { fam(l), ownLead(l), okFact(l, fact), clearLost(l, by, at, to), bidLines(text), moveNote(src, dst, lines, by, at),
     unlink(l, by, at), canFix(), openMove(l, kit), openPick(kit), pickCount() } */
(function(W){
'use strict';
if (W._gcWrongLead) return;
var D = W.document;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function low(v){ return s(v).toLowerCase(); }
function nowIso(){ return new Date().toISOString(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

/* ── which leads came from a bid invite ── */
var OWN_ID = /^(LQB_|LCC_|LCCR_|LGN_|LEADmsg|PRJcc_|LEAD_RS_|LSA_|LWEB_|WEB_)/;
var OWN_SRC = /companycam|grayco photos|quickbooks|roofscout|website|web form|text message|phone|call ?rail|google|lsa|referral|walk.?in|yelp|angi|facebook|thumbtack|nextdoor|homeadvisor/i;
function ownLead(l){
  if (!l || typeof l !== 'object') return true;
  var id = s(l.id);
  if (/^LEADIN-/.test(id)) return false;   /* made from a bid invite (the Lead Inbox) */
  if (OWN_ID.test(id)) return true;
  if (l.ccamId || l.ccProjectId || l.ccId || l._ccAuto || l._ccServer || l._ccImported || l.qbId || l.qbCustomerId || l.rsLeadId || l.websiteLead || l.textMessage) return true;
  if (OWN_SRC.test(s(l.source || l.leadSource))) return true;
  return /resid|homeowner/i.test(s(l.leadKind) + ' ' + s(l.type) + ' ' + s(l.projectType));
}
function fam(l){ return ownLead(l) ? 'own' : 'bid'; }
/* may this LEADKEEP value (stamped { from, fam }) go back on lead l? */
function okFact(l, x){
  if (!l || !x) return false;
  var me = s(l.id), from = s(x.from);
  if (from && from === me) return true;
  if (fam(l) === 'own') return false;   /* an own lead: only what it set itself (an unstamped value is not proof) */
  if (s(x.fam) === 'own') return false;   /* a bid lead never takes a homeowner's values */
  return true;   /* a bid lead: a bid's value (a re-import with a new id, a BIDMERGE copy) or an older unstamped one */
}

/* ── the Lost reason belongs to a Lost lead ── */
function clearLost(l, by, at, to){
  if (!l || typeof l !== 'object') return false;
  var st = s(to || l.stage); if (/lost|dead|declin|no ?bid/i.test(st)) return false;
  var r = s(l.lostReason); if (!r) return false;
  l.lostReasonHistory = arr(l.lostReasonHistory).concat([{ reason: r, lostAt: s(l.lostAt), clearedAt: s(at) || nowIso(), by: s(by) || 'GrayCo', stage: st }]).slice(-20);
  l.lostReason = ''; if ('lostAt' in l) l.lostAt = '';
  return true;
}

/* ── note lines that read like a bid invite / GC message (pre-ticked in the move window) ── */
var BIDLINE = /^(trades|gc|owner|bid #|pre-bid|due|scope):|message from gc|preconstruction|buildingconnected|building ?connected|planhub|bid package|bid due|invitation to bid|\bitb\b|\brfp\b|turnkey|\bunits?\b.*\b(apartment|multifamily)|multifamily/i;
function splitLines(text){ return s(text).split(/\n+/).map(function(x){ return x.trim(); }).filter(Boolean); }
function bidLines(text){ return splitLines(text).filter(function(x){ return BIDLINE.test(x); }); }

/* ── move note lines from one lead to another (pure on copies; the caller saves both) ── */
function moveNote(src, dst, lines, by, at, dstName){
  at = s(at) || nowIso(); by = s(by) || 'GrayCo';
  var all = splitLines(src.notes || src.note), take = arr(lines).map(s).filter(Boolean), keep = [], moved = [];
  all.forEach(function(x){ var i = take.indexOf(x); if (i > -1) { moved.push(x); take.splice(i, 1); } else keep.push(x); });
  /* a line the latest-note box showed (lastNote / an activity note) can be moved too */
  take.forEach(function(x){ moved.push(x); });
  if (!moved.length) return null;
  var text = moved.join('\n'), to = dst ? s(dst.id) : 'pick';
  src.notesArchive = arr(src.notesArchive).concat([{ text: text, at: at, by: by, movedTo: to, movedToName: s(dstName), why: 'Not this lead' }]).slice(-40);
  if ('notes' in src || !('note' in src)) src.notes = keep.join('\n'); else src.note = keep.join('\n');
  if (src.lastNote && moved.some(function(m){ return s(src.lastNote.text) === m || text.indexOf(s(src.lastNote.text)) > -1; })) { src.lastNoteWas = src.lastNote; delete src.lastNote; }
  src.activity = arr(src.activity).map(function(a){ if (a && a.type === 'note' && moved.indexOf(s(a.text)) > -1) { var b = Object.assign({}, a); b.type = 'note-moved'; b.movedTo = to; return b; } return a; })
    .concat([{ type: 'wronglead', text: '↪ Not this lead: ' + moved.length + ' note line' + (moved.length === 1 ? '' : 's') + ' moved to ' + (dst ? (s(dstName) || to) : '📨 pick the lead') + ' (a copy is kept in the archive)', at: at, by: by }]).slice(-200);
  src.updatedAt = at;
  if (dst) {
    var head = '— moved from "' + s(src.name || src.title || src.id) + '" by ' + by + ' ' + at.slice(0, 10) + ':';
    var cur = s(dst.notes || dst.note);
    if (cur.indexOf(text) < 0) { var nv = (cur ? cur + '\n' : '') + head + '\n' + text; if ('notes' in dst || !('note' in dst)) dst.notes = nv; else dst.note = nv; }
    dst.activity = arr(dst.activity).concat([{ type: 'note', text: '↩ Note moved here from "' + s(src.name || src.id) + '" (Not this lead)', at: at, by: by }]).slice(-200);
    dst.updatedAt = at;
  }
  return { text: text, lines: moved };
}

/* ── take a bid's links off a lead (kept in unlinkedBids) ── */
var LINKS = ['inboxId', 'inboxLinked', 'inboxRev', 'inboxState', 'inboxFlag', 'bidPortalJob', 'subPortal', 'lostPortalJob', 'bidStatus', 'bidDue', 'gc', 'trades', 'scope', 'plansLinks', 'bidNumber', 'dueToCompany', 'rawEmailRef', 'emails', 'matchNotes'];
function hasBidLink(l){ return !!(l && (s(l.inboxId) || s(l.inboxLinked) || s(l.bidPortalJob) || (l.subPortal && s(l.subPortal.jobId)) || s(l.lostPortalJob))); }
function unlink(l, by, at){
  if (!l || !hasBidLink(l)) return null;
  at = s(at) || nowIso(); by = s(by) || 'GrayCo';
  var was = {}; LINKS.forEach(function(k){ if (l[k] != null && l[k] !== '' && !(Array.isArray(l[k]) && !l[k].length)) { was[k] = JSON.parse(JSON.stringify(l[k])); } });
  l.unlinkedBids = arr(l.unlinkedBids).concat([{ at: at, by: by, was: was }]).slice(-10);
  LINKS.forEach(function(k){ if (k in l) { if (Array.isArray(l[k])) l[k] = []; else if (typeof l[k] === 'object') delete l[k]; else if (typeof l[k] === 'number') delete l[k]; else l[k] = ''; } });
  l.activity = arr(l.activity).concat([{ type: 'wronglead', text: '⛓ Bid unlinked from this lead (' + (s(was.inboxId) || s(was.bidPortalJob) || (was.subPortal && was.subPortal.jobId) || 'bid') + ') — kept in the archive', at: at, by: by }]).slice(-200);
  l.updatedAt = at;
  return was;
}

/* ── roles: admins and the office ── */
function canFix(){
  try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {}
  try { if (typeof W._gcIsOfficeFull === 'function' && W._gcIsOfficeFull()) return true; } catch (e) {}
  try { var m = W._gcMeNow, r = typeof W._gcRoleOf === 'function' ? W._gcRoleOf(m) : (m && m.role); return /admin|office/i.test(s(r)); } catch (e) { return false; }
}

/* ── the CRM's own modal (no alert / confirm / prompt) ── */
function closeModal(){ var o = D.getElementById('gc-wl-modal'); try { if (o) o.remove(); } catch (e) {} }
function modal(html){
  closeModal();
  var o = D.createElement('div'); o.id = 'gc-wl-modal'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
  o.style.cssText = 'position:fixed;inset:0;background:rgba(20,16,50,.45);z-index:2147483300;display:flex;align-items:flex-start;justify-content:center;padding:16px;box-sizing:border-box;overflow:auto';
  o.innerHTML = '<div class="gc-wl-box" style="background:#fff;color:#1b1640;border-radius:12px;max-width:620px;width:100%;box-sizing:border-box;padding:14px 16px;font:14px/1.45 Arial,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.3)">' + html + '</div>';
  o.addEventListener('click', function(e){ if (e.target === o || (e.target.closest && e.target.closest('[data-wl="close"]'))) closeModal(); });
  o.addEventListener('keydown', function(e){ if (e.key === 'Escape') closeModal(); });
  D.body.appendChild(o);
  return o;
}
var BTN = 'min-height:40px;border-radius:8px;border:1px solid #cfc8ea;background:#fff;color:#1b1640;font:700 14px Arial,sans-serif;padding:6px 12px;cursor:pointer';
var PRI = 'min-height:40px;border-radius:8px;border:1px solid #166534;background:#166534;color:#fff;font:700 14px Arial,sans-serif;padding:6px 12px;cursor:pointer';
function leadLabel(l){ return s(l.name || l.title || l.company || l.id) + (s(l.gc) ? ' — ' + s(l.gc) : '') + ' · ' + s(l.source || l.leadSource || 'lead') + (s(l.stage) ? ' · ' + s(l.stage) : ''); }
/* the leads to offer: bid leads first, those whose name / GC share words with the text on top */
function candidates(all, text, notId){
  var w = {}; low(text).split(/[^a-z0-9]+/).forEach(function(x){ if (x.length >= 4) w[x] = 1; });
  return arr(all).filter(function(l){ return l && l.id && s(l.id) !== s(notId) && !l.deleted && !l._deleted && !l.archived && !s(l.mergedInto); })
    .map(function(l){ var sc = 0; low(s(l.name || l.title) + ' ' + s(l.gc) + ' ' + s(l.dueToCompany)).split(/[^a-z0-9]+/).forEach(function(x){ if (w[x]) sc++; }); return { l: l, sc: sc + (fam(l) === 'bid' ? 0.5 : 0) }; })
    .sort(function(a, b){ return b.sc - a.sc || leadLabel(a.l).localeCompare(leadLabel(b.l)); }).map(function(x){ return x.l; });
}
function pickerHtml(cands){
  return '<label style="display:block;margin:8px 0 4px;font-weight:700">Move it to</label><select data-wl="to" style="width:100%;min-height:40px;border:1px solid #cfc8ea;border-radius:8px;padding:6px;font:14px Arial,sans-serif;box-sizing:border-box">'
    + '<option value="__pick">📨 Bid inbox — pick the lead later</option>'
    + cands.slice(0, 300).map(function(l){ return '<option value="' + esc(l.id) + '">' + esc(leadLabel(l).slice(0, 140)) + '</option>'; }).join('') + '</select>';
}
function keep(){ return W._gcLeadKeep || null; }
function pickCount(){ try { var K = keep(); return K && K.held ? K.held().length : 0; } catch (e) { return 0; } }

/* "↪ Not this lead → move to…" (the drawer; kit = { leads(), patchLead(id, fn), by, done() }) */
function openMove(l, kit){
  if (!l || !kit || !canFix()) return null;
  var lines = splitLines(l.notes || l.note); if (l.lastNote && s(l.lastNote.text) && lines.indexOf(s(l.lastNote.text)) < 0) lines.push(s(l.lastNote.text));
  if (!lines.length) return null;
  var pre = bidLines(lines.join('\n')), any = pre.length > 0;
  var cands = candidates(kit.leads(), pre.join(' ') || lines.join(' '), l.id);
  var o = modal('<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h3 style="margin:0;font-size:17px">↪ Not this lead — move the note</h3><button type="button" data-wl="close" aria-label="Close" style="' + BTN + '">✕</button></div>'
    + '<p style="margin:6px 0;color:#57527a">Tick the lines that belong to another lead. They leave <b>' + esc(l.name || l.id) + '</b>; a copy stays in this lead\'s archive.</p>'
    + '<div style="max-height:260px;overflow:auto;border:1px solid #e7e3f5;border-radius:8px;padding:6px">' + lines.map(function(x, i){ return '<label style="display:flex;gap:8px;align-items:flex-start;padding:4px 0"><input type="checkbox" data-wl-line="' + i + '"' + (!any || pre.indexOf(x) > -1 ? ' checked' : '') + '> <span style="overflow-wrap:anywhere">' + esc(x.slice(0, 400)) + '</span></label>'; }).join('') + '</div>'
    + pickerHtml(cands)
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button type="button" data-wl="go" style="' + PRI + '">↪ Move</button><button type="button" data-wl="close" style="' + BTN + '">Cancel</button></div><div data-wl="msg" style="margin-top:6px;color:#b42318"></div>');
  o.querySelector('[data-wl="go"]').addEventListener('click', function(){
    var take = [].slice.call(o.querySelectorAll('[data-wl-line]')).filter(function(c){ return c.checked; }).map(function(c){ return lines[+c.getAttribute('data-wl-line')]; });
    if (!take.length) { o.querySelector('[data-wl="msg"]').textContent = 'Tick at least one line.'; return; }
    var to = o.querySelector('[data-wl="to"]').value, dst = to === '__pick' ? null : arr(kit.leads()).filter(function(x){ return x && s(x.id) === to; })[0] || null;
    var at = nowIso(), by = s(kit.by) || 'GrayCo', res = null, dstName = dst ? s(dst.name || dst.title || dst.id) : '';
    var p = kit.patchLead(l.id, function(x){ var d0 = dst ? JSON.parse(JSON.stringify(dst)) : null; res = moveNote(x, d0, take, by, at, dstName); if (!res) return false; });
    Promise.resolve(p).then(function(ok){
      if (!res) return ok;
      if (dst) return kit.patchLead(dst.id, function(y){ moveNote({ notes: take.join('\n'), name: l.name || l.id, id: l.id }, y, take, by, at, dstName); });
      var K = keep(); if (K && K.hold) K.hold({ text: res.text, fromLead: s(l.id), fromName: s(l.name || l.id), why: 'Moved off "' + s(l.name || l.id) + '" (Not this lead)', by: by, at: at });
      return ok;
    }).then(function(){ closeModal(); try { kit.done && kit.done(dst ? '↪ Moved to ' + dstName + ' — a copy is in the archive' : '📨 Moved to "GC message — pick the lead" — a copy is in the archive'); } catch (e) {} });
  });
  return o;
}

/* "📨 GC message — pick the lead" (Leads ⋯ More): a bid's note LEADKEEP would not put on a lead, or one moved there by a person */
function openPick(kit){
  if (!kit || !canFix()) return null;
  var K = keep(), items = K && K.held ? K.held() : [];
  var o = modal('<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h3 style="margin:0;font-size:17px">📨 GC message — pick the lead</h3><button type="button" data-wl="close" aria-label="Close" style="' + BTN + '">✕</button></div>'
    + (items.length ? '<p style="margin:6px 0;color:#57527a">These notes were not put on a lead because it was not certain which lead they belong to. Pick the lead, or archive the note.</p>' : '<p>Nothing waiting.</p>')
    + items.map(function(h){ var c = candidates(kit.leads(), h.text, ''), fl = c.filter(function(x){ return s(x.id) === s(h.fromLead); }); if (fl.length) c = fl.concat(c.filter(function(x){ return x !== fl[0]; }));   /* the bid lead it came from first */ return '<div data-wl-item="' + esc(h.id) + '" style="border:1px solid #e7e3f5;border-radius:10px;padding:8px;margin:8px 0">'
      + '<div style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:160px;overflow:auto">' + esc(s(h.text).slice(0, 1500)) + '</div>'
      + '<div style="font-size:12px;color:#57527a;margin-top:4px">' + esc(s(h.why)) + (h.at ? ' · ' + esc(new Date(h.at).toLocaleString()) : '') + '</div>'
      + pickerHtml(c).replace('<option value="__pick">📨 Bid inbox — pick the lead later</option>', '<option value="">— pick the lead —</option>')
      + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button type="button" data-wl="attach" style="' + PRI + '">📎 Put it on this lead</button><button type="button" data-wl="arch" style="' + BTN + '">🗄 Archive (no lead)</button></div></div>'; }).join(''));
  o.addEventListener('click', function(e){
    var b = e.target.closest && e.target.closest('[data-wl="attach"],[data-wl="arch"]'); if (!b) return;
    var box = b.closest('[data-wl-item]'), id = box.getAttribute('data-wl-item'), h = items.filter(function(x){ return x.id === id; })[0]; if (!h) return;
    var at = nowIso(), by = s(kit.by) || 'GrayCo';
    if (b.getAttribute('data-wl') === 'arch') { K.holdDone(id, { how: 'archived', by: by, at: at }); box.remove(); try { kit.done && kit.done('🗄 Archived'); } catch (x) {} return; }
    var to = box.querySelector('[data-wl="to"]').value; if (!to) { box.querySelector('[data-wl="to"]').focus(); return; }
    var dst = arr(kit.leads()).filter(function(x){ return x && s(x.id) === to; })[0]; if (!dst) return;
    var lines = splitLines(h.text);
    Promise.resolve(kit.patchLead(dst.id, function(y){ moveNote({ notes: h.text, name: h.fromName || 'GC message', id: h.fromLead || 'pick' }, y, lines, by, at, s(dst.name || dst.id)); }))
      .then(function(){ K.holdDone(id, { how: 'attached', to: s(dst.id), by: by, at: at }); box.remove(); try { kit.done && kit.done('📎 Put on ' + s(dst.name || dst.id)); } catch (x) {} });
  });
  return o;
}

/* the drawer's Notes & activity buttons (admin / office) and what they do (kit from the Leads hub) */
function drawerBtns(l){
  if (!l || !canFix()) return '';
  var has = !!(s(l.notes || l.note) || (l.lastNote && s(l.lastNote.text)));
  return (has ? ' <button type="button" class="b" data-d="wlmove" title="These notes belong to another lead: move them (a copy stays in the archive)">↪ Not this lead → move to…</button>' : '')
    + (hasBidLink(l) && fam(l) === 'own' ? ' <button type="button" class="b" data-d="wlunlink" title="Take the bid / bid portal links off this lead (kept in the archive)">⛓ Unlink bid</button>' : '');
}
function drawerAct(k, l, kit){
  if (!canFix() || !l || !kit) return;
  if (k === 'wlmove') return openMove(l, kit);
  if (k === 'wlunlink') { var at = nowIso(), was = null; return Promise.resolve(kit.patchLead(l.id, function(x){ was = unlink(x, kit.by, at); if (!was) return false; })).then(function(){ try { kit.done && kit.done(was ? '⛓ Bid unlinked — kept in the archive' : 'No bid linked'); } catch (e) {} }); }
}
function myName(){ try { var m = W._gcMeNow; if (m && m.name) return s(m.name); } catch (e) {} try { return s(W.localStorage.getItem('grayco_user')); } catch (e) { return ''; } }
function hubKit(){
  var H = W._gcLeadsHub;
  return { leads: function(){ return arr(W._crm && W._crm.leads); }, by: myName() || 'GrayCo',
    patchLead: function(id, fn){ if (H && typeof H.patchLead === 'function') return H.patchLead(id, fn); return Promise.resolve(false); },
    done: function(m){ try { if (typeof W._gcToast === 'function') W._gcToast(m); } catch (e) {} try { if (H && H.redraw) H.redraw(); } catch (e) {} } };
}
/* the nudge / To-Do notice (#gcn-card, top right, z-index 100240) sat over the lead drawer's ✕ (z-index 100100): "won't let me x out".
   While a lead drawer is open the notice goes under the drawer, and to the drawer's left when the screen has room. */
(function(){ try { if (!D || D.getElementById('gc-wl-css')) return; var st = D.createElement('style'); st.id = 'gc-wl-css';
  st.textContent = 'body:has(#gcl-drawer) #gcn-card{z-index:100090}@media (min-width:960px){body:has(#gcl-drawer) #gcn-card{right:calc(min(560px,100vw) + 16px)}}';
  (D.head || D.documentElement).appendChild(st); } catch (e) {} })();
if (D && D.addEventListener) D.addEventListener('click', function(e){
  var b = e.target && e.target.closest ? e.target.closest('[data-gcl-gcmsgpick]') : null; if (!b || !canFix()) return;
  e.preventDefault(); e.stopPropagation(); openPick(hubKit());
}, true);

W._gcWrongLead = { drawerBtns: drawerBtns, drawerAct: drawerAct, hubKit: hubKit, fam: fam, ownLead: ownLead, okFact: okFact, clearLost: clearLost, bidLines: bidLines, moveNote: moveNote, unlink: unlink, hasBidLink: hasBidLink, canFix: canFix,
  openMove: openMove, openPick: openPick, pickCount: pickCount, close: closeModal };
})(typeof window !== 'undefined' ? window : globalThis);
