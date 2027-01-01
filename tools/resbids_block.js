/* __GC_PATCH_RESBIDS__ — RESIDENTIAL LEADS ON THE BID PORTAL, the CRM page (tools/patch_RESBIDS.py; the rule: window._gcResBidsCore =
   netlify/functions/_lib/resbids.js word for word, just above).
   Owner 12/16: "jobs that aren't commercial leads that I put priority 10 go on private bids if it even goes on there. I kinda don't want
   those residential ones' whole jobs going to bid. Maybe trade by trade, but those are mostly done with guys we don't need bids from."
     • 📢 Put on bid portal on a residential lead (not on the portal yet): 🔒 Private picked; a line "Residential: most trades go to our
       regular guys — post only the trades you need prices on."; 🔧 Trade by trade (the default — pick the trades below) or 🏠 Whole job
       (a person's own choice). window._gcResBids.sheet(box, UI, c, on) — called by the sheet's draw (patch BIDPOST).
     • 🏗 Bid portal tab, admins / the office: a 🔔 notice listing the residential leads that are on the bid site 🌐 public right now, each
       with 🔒 Make private (bid-hub op visibility) and 🗄 Take down (op unpost: archived, never deleted — asked inline, no confirm()).
       It reads only the list the tab already loaded (no new timer, no new cloud read); nothing changes until a person taps.
       window._gcResBids.paint(fbar, jobs, { admin }) — called by the tab's drawRows (patch SYS / JOBFILT).
     • Owner 12/16 (every lead): "jobs that get posted automatic on portal go through approval stage with whoever made it priority 10
       before it's actually posted". A person sets a lead to 10 (the Leads drawer) → window._gcResBids.p10(leadId) asks the server
       (bid-inbox ?planpick=1 op ready.p10, _lib/p10card.js) for ONE pre-filled ✅ Approvals card for them; nothing is posted. The card
       (window._gcResBids.cardRow, used by PPLOGIN's Approvals rows): ✅ Post it · ✏️ Edit (the 📢 sheet) · ✖ Don't post (archived).
   No e-mail or text to anyone (an urgent card — bid due within 48 h — uses the normal staff ping, server side). */
(function(W){
'use strict';
if (!W || W.__GC_PATCH_RESBIDS__) return; W.__GC_PATCH_RESBIDS__ = true;
var D = W.document;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC RESBIDS]', e && e.message || e); } catch (x) {} }
function core(){ return W._gcResBidsCore || null; }
function crm(){ return W._crm || {}; }
function toast(m, bad){ try { if (W._gcSys && W._gcSys.toast) return W._gcSys.toast(m, bad); if (W._gcToast) W._gcToast(m); } catch (e) {} }
function fn(path, body){
  if (W._gcSys && W._gcSys.fn) return W._gcSys.fn(path, body);
  return W.fetch('/.netlify/functions/' + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok) throw new Error(j.error || ('The server answered ' + r.status)); return j; }); });
}
function leadOf(id){ id = s(id); if (!id) return null;
  var hit = arr(crm().leads).filter(function(l){ return l && s(l.id) === id; })[0];
  if (!hit) { try { hit = arr(W._gcLeadsHubKit && W._gcLeadsHubKit.all && W._gcLeadsHubKit.all()).filter(function(l){ return l && s(l.id) === id; })[0]; } catch (e) {} }
  if (!hit) { try { hit = arr(W._gcLeadsList).filter(function(l){ return l && s(l.id) === id; })[0]; } catch (e) {} }
  return hit || null; }
/* by ROLE: an admin / owner / executive, or the office */
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function role(){ try { var m = W._gcMeNow; if (typeof W._gcRoleOf === 'function') return s(W._gcRoleOf(m)); return s(m && m.role); } catch (e) { return ''; } }
function canSee(){ return isAdmin() || /admin|owner|exec|office/i.test(role()); }

/* ── 📢 the sheet ── */
function sheet(box, UI, c, on){
  var C = core(); if (!box || !UI || !C || !c) return;
  UI.res = false;
  if (on || s(c.pid) || !c.l || !C.isResidential(c.l)) return;
  UI.res = true; UI.whole = UI.whole === true;
  UI.vis = 'private';
  box.querySelectorAll('input[name="gcbp-vis"]').forEach(function(r){ r.checked = r.value === 'private'; var lb = r.closest('label'); if (lb) lb.classList.toggle('on', r.checked); });
  var head = [].slice.call(box.querySelectorAll('label.f')).filter(function(x){ return /^Trades we need priced/.test(s(x.textContent)); })[0];
  var pan = D.createElement('div'); pan.setAttribute('data-rb-panel', '1'); pan.setAttribute('role', 'group'); pan.setAttribute('aria-label', 'Residential: how to post');
  pan.style.cssText = 'margin:12px 0 0;padding:10px;border-radius:10px;background:#fffbeb;border:1px solid #fde68a';
  pan.innerHTML = '<div data-rb-note style="font-weight:700;font-size:13px;color:#78350f;margin-bottom:8px">🏠 ' + esc(C.NOTE) + '</div>'
    + '<div class="vis" data-rb-mode>'
    + '<label class="' + (UI.whole ? '' : 'on') + '"><input type="radio" name="gcbp-resmode" value="trades"' + (UI.whole ? '' : ' checked') + '> <b>🔧 Trade by trade</b><div class="mut">Pick below only the trades you need prices on.</div></label>'
    + '<label class="' + (UI.whole ? 'on' : '') + '"><input type="radio" name="gcbp-resmode" value="whole"' + (UI.whole ? ' checked' : '') + '> <b>🏠 Whole job</b><div class="mut">One posting for the whole job — only when you need a price on all of it.</div></label></div>';
  if (head && head.parentNode) head.parentNode.insertBefore(pan, head); else box.appendChild(pan);
  pan.querySelectorAll('input[name="gcbp-resmode"]').forEach(function(r){ r.addEventListener('change', function(){ UI.whole = r.value === 'whole' && r.checked;
    pan.querySelectorAll('[data-rb-mode] label').forEach(function(x){ var i = x.querySelector('input'); x.classList.toggle('on', !!(i && i.checked)); }); }); });
}

/* ── 🏗 Bid portal tab: the 🔔 notice ── */
var RB = { ask: {}, busy: {} };
function list(jobs){ var C = core(); if (!C) return []; return arr(jobs).filter(function(j){ try { return j && C.publicRes(j, leadOf(j.crmLeadId)); } catch (e) { return false; } }); }
function paint(fbar, jobs, o){
  if (!fbar || !fbar.parentNode) return; o = o || {};
  var old = fbar.parentNode.querySelector('[data-rb-notice]'); if (old) old.remove();
  if (!(o.admin || canSee())) return;
  var L = list(jobs); if (!L.length) return;
  var n = D.createElement('div'); n.setAttribute('data-rb-notice', '1'); n.setAttribute('role', 'status'); n.setAttribute('data-gc-keep', '1');
  n.style.cssText = 'margin:8px 0;padding:10px 12px;border-radius:10px;background:#fffbeb;border:1px solid #d4a017;color:#1b1640;font:13px system-ui';
  n.innerHTML = '<div style="font-weight:800">🔔 ' + L.length + ' residential lead' + (L.length === 1 ? ' is' : 's are') + ' on the public bid site</div>'
    + '<div style="color:#6b6787;margin:2px 0 6px">Residential jobs go 🔒 private, trade by trade (owner 12/16). Nothing changes until you tap — no sub is e-mailed or texted.</div>'
    + L.map(function(j){ var l = leadOf(j.crmLeadId), id = esc(j.id), ask = !!RB.ask[j.id], busy = !!RB.busy[j.id];
        return '<div data-rb-job="' + id + '" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:6px 0;border-top:1px solid #fde68a">'
          + '<span style="flex:1;min-width:180px"><b>' + esc(j.title || 'Bid job') + '</b>' + (l && s(l.name) && s(l.name) !== s(j.title) ? ' · ' + esc(l.name) : '') + ' <span style="color:#6b6787">· ' + (s(j.trades) ? esc(j.trades) : 'whole job') + '</span></span>'
          + '<button type="button" data-rb-a="private" data-rb-id="' + id + '"' + (busy ? ' disabled' : '') + ' style="border:1px solid #d6d1e6;background:#fff;border-radius:8px;padding:6px 10px;font:700 12.5px system-ui;cursor:pointer;min-height:34px">🔒 Make private</button>'
          + '<button type="button" data-rb-a="down" data-rb-id="' + id + '"' + (busy ? ' disabled' : '') + ' style="border:1px solid ' + (ask ? '#b91c1c' : '#d6d1e6') + ';background:' + (ask ? '#fef2f2' : '#fff') + ';color:' + (ask ? '#991b1b' : '#1b1640') + ';border-radius:8px;padding:6px 10px;font:700 12.5px system-ui;cursor:pointer;min-height:34px">' + (ask ? '🗄 Tap again: take it down (archived, not deleted)' : '🗄 Take down') + '</button></div>'; }).join('')
    + '<div data-rb-msg style="min-height:1em;margin-top:4px;font-weight:600"></div>';
  fbar.parentNode.insertBefore(n, fbar);
}
function reload(){ try { if (W._gcSys && W._gcSys.bp && W._gcSys.bp.load) W._gcSys.bp.load(true); } catch (e) { warn(e); } try { if (W._gcBidPost && W._gcBidPost.jobs) W._gcBidPost.jobs(true); } catch (e) {} }
function say(t, bad){ var x = D.querySelector('[data-rb-notice] [data-rb-msg]'); if (x) { x.textContent = t; x.style.color = bad ? '#b91c1c' : '#166534'; } }
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest && ev.target.closest('[data-rb-a]'); if (!b || b.disabled) return;
  ev.preventDefault(); ev.stopPropagation();
  var a = b.getAttribute('data-rb-a'), id = s(b.getAttribute('data-rb-id')); if (!id) return;
  if (a === 'down' && !RB.ask[id]) { RB.ask[id] = 1; b.textContent = '🗄 Tap again: take it down (archived, not deleted)'; b.style.borderColor = '#b91c1c'; b.style.background = '#fef2f2'; b.style.color = '#991b1b'; return; }
  RB.busy[id] = 1; b.disabled = true;
  var body = a === 'private' ? { op: 'visibility', jobId: id, mode: 'private' } : { op: 'unpost', jobId: id };
  fn('bid-hub', body).then(function(){ delete RB.busy[id]; delete RB.ask[id]; var t = a === 'private' ? '🔒 Made private — only invited subs see it' : '🗄 Taken down — archived (restore from 🗄 Archived)'; say(t); toast(t); reload(); },
    function(e){ delete RB.busy[id]; b.disabled = false; say(s(e && e.message) || 'That did not work — try again.', true); });
}, false);
/* ── ⭐ priority 10 → the card (one server call when a person sets 10; no timer) ── */
function p10(leadId, was){
  leadId = s(leadId); if (!leadId) return Promise.resolve(null);
  return W.fetch('/.netlify/functions/bid-inbox?planpick=1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'ready.p10', leadId: leadId, claim: true }), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }); }).then(function(j){
      if (j && j.state === 'waiting') { toast('🏗 Goes on the bid portal in a few minutes. Undo is on the lead.'); if (W._gcBidReady) W._gcBidReady.setWaiting(leadId, was); }   /* patch BPREADY: an admin set it = the approval */
      if (j && j.state === 'open') { toast('⭐ Priority 10 — filled in for the bid portal: review it on ✅ Approvals (nothing is posted yet)'); try { if (W._gcPPLogin && W._gcPPLogin.readyLoad) W._gcPPLogin.readyLoad(); } catch (e) {} }
      return j; }, function(e){ warn(e); return null; });
}
/* the Approvals row of a ⭐ P10 card: d = the server's view; base = PPLOGIN's row (its Post / Edit / Not-for-portal actions) */
function cardRow(d, base){
  if (!d || d.kind !== 'p10' || !base) return base;
  var b = d.body || {}, tr = arr(b.trades), inv = arr(d.invite);
  var bits = ['📝 ' + s(b.title), b.scope ? '📄 ' + s(b.scope).slice(0, 140) + (s(b.scope).length > 140 ? '…' : '') : '📄 no scope yet',
    (b.residential ? '🔧 trade by trade: ' : '🧰 trades: ') + (tr.length ? tr.join(', ') : 'pick them in ✏️ Edit'), '📎 ' + ((d.files || []).length) + ' plan file' + ((d.files || []).length === 1 ? '' : 's'),
    b.due ? '⏰ subs due ' + s(b.due) + (b.ourDue ? ' (ours ' + s(b.ourDue) + ')' : '') : '⏰ no bid due date', '📍 ' + (b.visibility === 'public' ? (s(b.city) || 'city not set') : (s(b.address) || 'no address')),
    b.visibility === 'public' ? '🌐 public' : '🔒 private', '✉️ ' + (inv.length ? 'invited when you press ✅ Post it: ' + inv.filter(function(x){ return x.selected !== false; }).map(function(x){ return s(x.name); }).join(', ') : 'no matching subs yet')];
  var row = Object.assign({}, base, { kind: 'bid_p10', kindL: '⭐ Priority 10 — post it?', icon: '⭐', escalated: !!d.urgent, urgent: !!d.urgent,
    title: (d.urgent ? '⚡ ' : '') + '⭐ Post “' + s(d.leadTitle) + '” on the bid portal?', chain: (d.urgent ? '⚡ Bid due within 48 h · ' : '') + bits.join(' · ') + ' · nothing is on the bid site until ✅ Post it',
    waits: s(d.forWhy) || 'whoever set it to 10' });
  if (row.approve) row.approve = Object.assign({}, row.approve, { l: '✅ Post it' });
  if (row.edit) row.edit = Object.assign({}, row.edit, { l: '✏️ Edit' });
  if (row.doc) row.doc = Object.assign({}, row.doc, { l: '✖ Don\'t post' });
  return row;
}
W._gcResBids = { V: 1, sheet: sheet, paint: paint, list: list, canSee: canSee, p10: p10, cardRow: cardRow };
try { console.log('[GC] patch RESBIDS: residential leads go on the bid portal 🔒 private, trade by trade; 🔔 public ones on 🏗 Bid portal — _gcResBids'); } catch (e) {}
})(window);
