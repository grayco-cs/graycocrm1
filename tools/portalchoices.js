<script src="portalchoices-core.js"></script>   <!-- patch PORTALCHOICES: the shared rules — the portal page and netlify/functions/_lib/portalchoices.js use the same file -->
<script id="gc-patch-portalchoices">
/* __GC_PATCH_PORTALCHOICES__ — 🎨 Customer choices by category (tools/patch_PORTALCHOICES.py, owner 12/15: "Make sure customer portals
   have choices on their portal for their jobs, whether it's roofing, painting, etc.").
   Builds on patch CH / SEL (the 📚 Product library, the job's choice records in gc_kv "selectionChoices" + project.portalChoices, the
   customers' records in gc_kv "selectionResponses" written only by the portal function).
   • The job's Customer portal card: "🎨 Choices by category" (admin, the office, an estimator, the job's PM / APM — by role, never a name).
   • Set up: tick the categories that apply (roofing shingle + color, paint colors per room / area, siding, tile, flooring, fixtures,
     cabinets, countertops, gutters, windows, doors, trim), narrow each to an allowed list and / or an allowance tier (an option above
     the tier is left out, or offered as an "upgrade" — the customer sees "your PM will confirm the cost", never a price), a due date.
     The options come from the catalog adapter (portalchoices-core.js adaptCatalog: the 📚 Product library + a store finish catalog when
     one is loaded on the page) or typed in.
   • Saved as a DRAFT. 📣 Publish makes it show in the customer's portal — nothing is sent to anyone. To tell the customer, use the
     job's usual portal / message tools (every customer message goes through ✅ Approvals as always).
   • Back here: what the customer submitted (and their notes), 🔒 Lock / Unlock, a change request after the lock (it is a "➕ Change
     requested" card with 🔁 Make a change order), and the selected items for the estimate / PO (no quantity is made up — blank until
     someone types it). The ✅ "🎨 Customer submitted choices" card: approving it locks them.
   • 🗄 Archive takes a choice off the job (kept, never deleted). No timers: the state is read when the sheet opens.
   Console: _gcPortalChoicesStaff.status()  _gcPortalChoicesStaff.open(pid) */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_PATCH_PORTALCHOICES__) return; W.__GC_PATCH_PORTALCHOICES__ = true;
var PC = W.GCPortalChoices, CHX = W._gcCH, I = CHX && CHX._i;
if (!PC || !I) { try { console.warn('[GC] PORTALCHOICES: patch CH or portalchoices-core.js is missing — off.'); } catch (e) {} return; }
var FN = '/.netlify/functions/selections', GOLD = '#D4A017', INK = '#14202E', MUTE = '#55626F', GRAY = '#374151';
var s = I.s, esc = I.esc, toast = I.toast;
var BTN = 'min-height:44px;border-radius:10px;border:1px solid ' + GRAY + ';background:#fff;color:' + GRAY + ';font-weight:700;font-size:14px;cursor:pointer;padding:0 12px;display:inline-flex;align-items:center;justify-content:center;gap:6px;font-family:inherit;box-sizing:border-box';
var BTNG = BTN + ';background:' + GOLD + ';border-color:' + GOLD + ';color:#1F1A0E';
var INP = I.SEL, LAB = I.LAB;
var S = { opened: 0, published: 0, saved: 0, locks: 0, err: '' };
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function crm(){ return W._crm || {}; }
function myEmail(){ try { var A = W.__GC_AUTH__; var e = A && A.email && A.email(); if (e) return low(e); } catch (e) {} return ''; }
function meUser(){ var em = myEmail(); return arr(crm().users).filter(function(u){ return low(u.email) === em; })[0] || {}; }
function isOffice(){ try { return !!(W._gcIsOfficeFull && W._gcIsOfficeFull()); } catch (e) { return false; } }
function canEdit(p){
  var u = meUser();
  try { if (W._gcBidPost && W._gcBidPost.canPost && W._gcBidPost.canPost({ pid: p.id })) return true; } catch (e) {}
  return PC.canEdit({ role: s(u.role), profile: s(u.profile), name: s(u.name), email: myEmail(), isAdmin: I.isAdmin(), isOffice: isOffice() }, p);
}

/* the records: CH's full list (the older "Your selections" list keeps its own — patch SEL reads I.jobChoices) */
var allChoices = I.jobChoices;
I.jobChoices = function(pid, all){ return (allChoices(pid, all) || []).filter(function(c){ return !PC.isPc(c); }); };
function recs(pid){ return (allChoices(pid) || []).filter(PC.isPc); }

/* THE CATALOG ADAPTER: the 📚 Product library + a store finish catalog when the page has one (customer read shape, no prices needed) */
function storeCatalog(){
  var c = W.GCFinishCatalog || W._gcFinishCatalog || W._gcStoreCatalog || W.GCCatalog || null;
  try { if (c && typeof c.customerItems === 'function') return c.customerItems(); if (c && typeof c.items === 'function') return c.items(); } catch (e) { return null; }
  return c;
}
function catalog(){ return PC.adaptCatalog([{ library: (I.LIB && I.LIB.list) || [] }, storeCatalog()]); }

/* the server's view (customer states, locks, change requests, selected items) — read once per open, never on a timer */
var ST = {};
function call(body){
  return W.fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j = j || {}; j.__s = r.status; return j; }); }, function(){ return { ok: false, error: 'No connection.' }; });
}
function pull(pid){ return call({ action: 'pc-state', projectId: String(pid) }).then(function(j){ if (j && j.ok) ST[pid] = j; else S.err = s(j && j.error); return j; }); }

/* ── the sheet ── */
function open(pid){
  var p = I.proj(pid); if (!p) { toast('Open a job first.', '#991b1b'); return null; }
  if (!canEdit(p)) { toast('Customer choices are set by an admin, the office, an estimator or the job’s PM / APM.', '#991b1b'); return null; }
  S.opened++;
  var sh = I.sheet('gcpch-staff', '🎨 Customer choices by category — ' + (s(p.name) || 'job'));
  sh.body.setAttribute('data-pid', String(pid));
  paint(sh, pid);
  Promise.all([I.LIB && I.LIB.local ? I.LIB.local() : null, I.CH && I.CH.local ? I.CH.local() : null]).then(function(){ if (D.body.contains(sh.ov) && !sh.dirty) paint(sh, pid); return Promise.all([pull(pid), I.CH && I.CH.pull ? I.CH.pull(true).catch(function(){}) : null, I.LIB && I.LIB.pull ? I.LIB.pull(true).catch(function(){}) : null]); }).then(function(){ if (D.body.contains(sh.ov) && !sh.dirty) paint(sh, pid); });
  return sh;
}
function stateFor(pid, id){ var j = ST[pid]; return j ? arr(j.items).filter(function(x){ return x.id === id; })[0] || null : null; }
function pill(t, bg, fg){ return '<span style="font-size:12px;font-weight:700;border-radius:999px;padding:3px 8px;background:' + bg + ';color:' + fg + ';white-space:nowrap">' + esc(t) + '</span>'; }
function rowHtml(pid, c){
  var st = stateFor(pid, c.id), pub = PC.published(c), n = arr(c.options).length;
  var status = !pub ? pill('Draft — not in the portal', '#F3F4F6', GRAY) : !st ? pill('In the portal', '#E3F1E6', '#1D5E2C')
    : st.status === 'locked' ? pill('🔒 Locked', '#E3F1E6', '#1D5E2C') : st.status === 'submitted' ? pill('✓ Customer submitted', '#FCF0CF', '#8A5A00') : pill('Waiting for the customer', '#FCF0CF', '#8A5A00');
  var pick = st && st.pick ? '<div style="font-size:14px;font-weight:700;color:#1D5E2C;overflow-wrap:anywhere">✓ ' + esc(st.pick.label) + (st.pick.note ? ' <span style="font-weight:400;color:' + MUTE + '">· “' + esc(st.pick.note) + '”</span>' : '') + '</div>' : '';
  var chg = st && st.change ? '<div style="font-size:13px;color:#8A5A00;overflow-wrap:anywhere">⏳ Change requested after the lock' + (st.change.label ? ': “' + esc(st.change.label) + '”' : '') + (st.change.note ? ' — ' + esc(st.change.note) : '') + ' (✅ Approvals → ➕ Change requested → 🔁 Make a change order)</div>' : '';
  var ups = arr(c.options).filter(function(o){ return o.upgrade; }).length;
  var btns = (!pub ? '<button type="button" data-pc="pub" style="' + BTNG + '">📣 Publish</button>' : '') +
    (st && st.status === 'submitted' ? '<button type="button" data-pc="lock" style="' + BTN + '">🔒 Lock</button>' : '') +
    (st && st.status === 'locked' ? '<button type="button" data-pc="unlock" style="' + BTN + '">🔓 Unlock</button>' : '') +
    '<button type="button" data-pc="arch" style="' + BTN + ';color:#991b1b;border-color:#991b1b">🗄 Archive</button>';
  return '<div class="gcpch-row" data-id="' + esc(c.id) + '" style="border-top:1px solid #EFEAE0;padding:10px 0;display:flex;flex-direction:column;gap:6px">' +
    '<div style="display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap"><b style="font-size:15px;overflow-wrap:anywhere">' + esc(PC.groupLabel(c.group, 'en') || c.title) + (c.area ? ' — ' + esc(c.area) : '') + '</b>' + status + '</div>' +
    '<div style="font-size:13px;color:' + MUTE + ';overflow-wrap:anywhere">' + n + ' option' + (n === 1 ? '' : 's') + (ups ? ' (' + ups + ' upgrade' + (ups === 1 ? '' : 's') + ')' : '') + (c.tier ? ' · allowance tier: ' + esc(c.tier) : '') + (c.dueBy ? ' · pick by ' + esc(c.dueBy) : '') + (pub ? ' · published ' + esc(new Date(c.pub.at).toLocaleDateString()) : '') + '</div>' +
    pick + chg + '<div style="display:flex;gap:8px;flex-wrap:wrap">' + btns + '</div></div>';
}
function selectedHtml(pid){
  var j = ST[pid], l = j ? arr(j.selected) : [];
  if (!l.length) return '';
  return '<div style="font-weight:800;font-size:15px;margin:16px 0 4px;border-top:2px solid #EFEAE0;padding-top:12px">📋 Selected items for the estimate / PO</div>' +
    '<div style="font-size:12px;color:' + MUTE + ';margin-bottom:6px">Quantities stay blank until someone types them on the estimate or PO — nothing is made up here.</div>' +
    '<table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr><th style="text-align:left;border-bottom:1px solid #E2DCCD;padding:4px">Item</th><th style="text-align:left;border-bottom:1px solid #E2DCCD;padding:4px;width:60px">Qty</th><th style="text-align:left;border-bottom:1px solid #E2DCCD;padding:4px;width:70px"></th></tr></thead><tbody>' +
    l.map(function(x){ return '<tr><td style="padding:4px;overflow-wrap:anywhere">' + esc(x.desc) + (x.upgrade ? ' <b style="color:#8A5A00">(upgrade — price it)</b>' : '') + (x.note ? '<div style="color:' + MUTE + '">“' + esc(x.note) + '”</div>' : '') + '</td><td style="padding:4px;color:' + MUTE + '">—</td><td style="padding:4px">' + (x.locked ? '🔒' : '') + '</td></tr>'; }).join('') + '</tbody></table>' +
    '<button type="button" id="gcpch-tojob" style="' + BTN + ';width:100%;margin-top:8px">➕ Put these on the job for the estimate / PO</button>';
}
function groupForm(cat){
  return PC.GROUPS.map(function(G){
    var n = cat.filter(function(it){ return it.group === G.key; }).length;
    return '<div class="gcpch-g" data-g="' + G.key + '" style="border:1px solid #E2DCCD;border-radius:12px;padding:8px 10px;margin-top:8px">' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:15px;font-weight:700;cursor:pointer"><input type="checkbox" data-on="1" style="width:22px;height:22px;accent-color:' + GOLD + '"> ' + esc(G.en) +
      ' <span style="font-weight:400;font-size:12px;color:' + MUTE + '">' + (n ? n + ' in the catalog' : 'none in the catalog — type options below') + '</span></label>' +
      '<div data-more="1" hidden style="display:flex;flex-direction:column;gap:6px;margin-top:6px">' +
      (G.perArea ? '<label style="' + LAB + ';margin-top:4px">ROOMS / AREAS (one choice each, comma-separated)</label><input type="text" data-areas="1" maxlength="400" value="' + esc((G.areas || []).join(', ')) + '" style="' + INP + '">' : '') +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><div><label style="' + LAB + ';margin-top:4px">ALLOWANCE TIER</label><select data-tier="1" style="' + INP + '"><option value="">Any</option><option value="good">Good / standard</option><option value="better">Better</option><option value="best">Best / premium</option></select></div>' +
      '<label style="display:flex;gap:6px;align-items:center;font-size:13px;margin-top:22px"><input type="checkbox" data-up="1" style="width:20px;height:20px;accent-color:' + GOLD + '"> Offer the higher tiers as upgrades</label></div>' +
      (n ? '<details><summary style="cursor:pointer;font-size:13px;font-weight:700;min-height:32px">Allowed options (all ' + n + ' ticked)</summary><div data-allow="1" style="display:flex;flex-direction:column;gap:4px;max-height:220px;overflow:auto;margin-top:4px">' +
        cat.filter(function(it){ return it.group === G.key; }).slice(0, 200).map(function(it){ return '<label style="display:flex;gap:8px;align-items:center;font-size:13px"><input type="checkbox" checked value="' + esc(it.id) + '" style="width:20px;height:20px;accent-color:' + GOLD + '">' +
          (it.hex ? '<span style="width:16px;height:16px;border-radius:4px;border:1px solid #0002;background:' + esc(it.hex) + '"></span>' : '') + '<span style="overflow-wrap:anywhere">' + esc([it.brand, it.line, it.name].filter(Boolean).join(' · ')) + (it.code ? ' #' + esc(it.code) : '') + (it.tier ? ' (' + esc(it.tier) + ')' : '') + '</span></label>'; }).join('') + '</div></details>' : '') +
      '<label style="' + LAB + ';margin-top:4px">MORE OPTIONS (optional, one per line: name | code | #hex)</label><textarea data-extra="1" rows="2" maxlength="2000" placeholder="e.g. Agreeable Gray | SW 7029 | #D1CBC1" style="' + INP + ';min-height:60px;padding:8px 10px"></textarea>' +
      '</div></div>';
  }).join('');
}
function paint(sh, pid){
  var p = I.proj(pid) || {}, list = recs(pid), cat = catalog();
  var drafts = list.filter(function(c){ return !PC.published(c); }).length;
  sh.dirty = false;
  sh.body.innerHTML =
    '<div style="font-size:13px;color:' + MUTE + ';margin:4px 0 8px">The customer sees a published choice in their portal (no prices — an upgrade says “your PM will confirm the cost”). Publishing sends nothing; to tell them, use the job’s portal / message tools (✅ Approvals as always).</div>' +
    '<div id="gcpch-list">' + (list.length ? list.map(function(c){ return rowHtml(pid, c); }).join('') : '<div style="color:' + MUTE + ';font-size:14px;padding:6px 0">No choices by category yet — set them up below.</div>') + '</div>' +
    (drafts ? '<button type="button" id="gcpch-puball" style="' + BTNG + ';width:100%;margin-top:8px">📣 Publish ' + drafts + ' draft' + (drafts === 1 ? '' : 's') + ' to the customer’s portal</button>' : '') +
    selectedHtml(pid) +
    '<div style="font-weight:800;font-size:15px;margin:16px 0 0;border-top:2px solid #EFEAE0;padding-top:12px">➕ Set up choices for this job</div>' +
    '<div style="font-size:12px;color:' + MUTE + '">Tick what applies. Options come from the 📚 Product library' + (storeCatalog() ? ' and the store catalog' : '') + '; type more if you need them.</div>' +
    groupForm(cat) +
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><div><label style="' + LAB + '">PICK BY (OPTIONAL)</label><input id="gcpch-due" type="date" style="' + INP + '"></div><div><label style="' + LAB + '">NOTE TO THE CUSTOMER (OPTIONAL)</label><input id="gcpch-note" maxlength="300" style="' + INP + '"></div></div>' +
    '<div id="gcpch-msg" role="status" style="font-size:13px;color:#b91c1c;min-height:18px;margin:8px 0"></div>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><button type="button" id="gcpch-save" style="' + BTN + '">💾 Save as draft</button><button type="button" id="gcpch-savepub" style="' + BTNG + '">📣 Save and publish</button></div>';
  var $ = function(q){ return sh.body.querySelector(q); };
  Array.prototype.forEach.call(sh.body.querySelectorAll('.gcpch-g [data-on]'), function(cb){ cb.onchange = function(){ var m = cb.closest('.gcpch-g').querySelector('[data-more]'); m.hidden = !cb.checked; sh.dirty = true; }; });
  sh.body.addEventListener('input', function(){ sh.dirty = true; }, { once: true });
  Array.prototype.forEach.call(sh.body.querySelectorAll('#gcpch-list [data-pc]'), function(b){ b.onclick = function(){ act(sh, pid, b.closest('.gcpch-row').getAttribute('data-id'), b.getAttribute('data-pc'), b); }; });
  if ($('#gcpch-puball')) $('#gcpch-puball').onclick = function(){ publish(sh, pid, recs(pid).filter(function(c){ return !PC.published(c); }), this); };
  if ($('#gcpch-tojob')) $('#gcpch-tojob').onclick = function(){ toJob(pid, this); };
  $('#gcpch-save').onclick = function(){ save(sh, pid, false, this); };
  $('#gcpch-savepub').onclick = function(){ save(sh, pid, true, this); };
}
function extraItems(G, text){
  return s(text).split(/\n+/).map(function(line, i){ var f = line.split('|').map(s); if (!f[0]) return null; return { id: 'x_' + G + '_' + Date.now().toString(36) + i, cat: PC.groupLabel(G, 'en'), group: G, name: f[0], code: f[1] || '', hex: f[2] || '' }; }).filter(Boolean).slice(0, 40);
}
async function save(sh, pid, pub, btn){
  var msg = sh.body.querySelector('#gcpch-msg'); msg.textContent = '';
  var cat = catalog(), groups = [];
  Array.prototype.forEach.call(sh.body.querySelectorAll('.gcpch-g'), function(g){
    if (!g.querySelector('[data-on]').checked) return;
    var key = g.getAttribute('data-g'), al = g.querySelector('[data-allow]'), boxes = al ? al.querySelectorAll('input[type=checkbox]') : [], allow = null;
    if (boxes.length) { allow = Array.prototype.filter.call(boxes, function(x){ return x.checked; }).map(function(x){ return x.value; }); }
    var extra = extraItems(key, (g.querySelector('[data-extra]') || {}).value);
    extra.forEach(function(x){ cat.push(PC.normItem(x, 0)); if (allow) allow.push(x.id); });
    groups.push({ key: key, areas: (g.querySelector('[data-areas]') || {}).value || '', allow: allow, tier: g.querySelector('[data-tier]').value, allowUpgrades: g.querySelector('[data-up]').checked });
  });
  if (!groups.length) { msg.textContent = 'Tick at least one category.'; return; }
  var now = new Date().toISOString(), made = PC.makeRecords({ groups: groups, dueBy: s(sh.body.querySelector('#gcpch-due').value), note: s(sh.body.querySelector('#gcpch-note').value) }, cat.filter(Boolean), I.me(), now);
  var empty = made.filter(function(c){ return !arr(c.options).length; });
  if (empty.length) { msg.textContent = 'No options for: ' + empty.map(function(c){ return PC.groupLabel(c.group, 'en') + (c.area ? ' — ' + c.area : ''); }).join(', ') + '. Tick some allowed options or type them under “More options”.'; return; }
  btn.disabled = true; btn.textContent = 'Saving…';
  var ok = true;
  for (var i = 0; i < made.length; i++) { var c = made[i]; if (pub) c.pub = { at: now, by: I.me() }; ok = (await I.putChoice(pid, c)) && ok; }
  S.saved += made.length; if (pub) S.published += made.length;
  toast(ok ? (pub ? '📣 Published — it shows in the customer’s portal. Nothing was sent.' : 'Saved as a draft ✓') : 'Saved on this device — it goes up as soon as you are online.', ok ? null : '#92400e');
  paint(sh, pid);
}
async function publish(sh, pid, list, btn){
  if (!list.length) return; if (btn) btn.disabled = true;
  var now = new Date().toISOString();
  for (var i = 0; i < list.length; i++) await I.putChoice(pid, Object.assign({}, list[i], { pub: { at: now, by: I.me() }, offerAt: list[i].offerAt || now }));
  S.published += list.length;
  toast('📣 Published — it shows in the customer’s portal. Nothing was sent.');
  paint(sh, pid);
}
async function act(sh, pid, id, what, btn){
  var c = recs(pid).filter(function(x){ return x.id === id; })[0]; if (!c) return;
  if (what === 'pub') return publish(sh, pid, [c], btn);
  if (what === 'arch') {
    if (btn.getAttribute('data-sure') !== '1') { btn.setAttribute('data-sure', '1'); btn.textContent = 'Tap again to archive'; return; }   /* no confirm(): a second tap */
    await I.putChoice(pid, Object.assign({}, c, { removed: true, removedBy: I.me(), archivedAt: new Date().toISOString() })); toast('🗄 Archived — kept, off the customer’s portal.'); paint(sh, pid); return;
  }
  btn.disabled = true;
  var j = await call({ action: what === 'lock' ? 'pc-lock' : 'pc-unlock', projectId: String(pid), choiceIds: [id] });
  if (j && j.ok) { ST[pid] = j; if (what === 'lock') S.locks++; toast(what === 'lock' ? '🔒 Locked — a later change becomes a change-order request.' : '🔓 Unlocked — the customer can change it again.'); }
  else toast(s(j && j.error) || 'Could not do it just now.', '#991b1b');
  paint(sh, pid);
}
/* the selected items on the job (project.selectedFinishes) for the estimate / PO — the same save path as patch CH's job copy */
async function toJob(pid, btn){
  var j = ST[pid], items = j ? arr(j.selected).map(function(x){ return { choiceId: x.choiceId, desc: x.desc, cat: x.cat, area: x.area, brand: x.brand, name: x.name, code: x.code, qty: '', unit: '', upgrade: !!x.upgrade, locked: !!x.locked, source: 'customer choices' }; }) : [];
  if (!items.length) return; btn.disabled = true;
  var now = new Date().toISOString();
  function put(p){ var q = Object.assign({}, p); q.selectedFinishes = items; q.updatedAt = now; q.savedAt = now; return q; }
  var all = null; try { all = W._gcProjectsRaw ? await W._gcProjectsRaw() : await W.idbGet('projects'); } catch (e) {}
  try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow('customer choices'); } catch (e) {}
  var hit = false, next = null;
  if (Array.isArray(all)) next = all.map(function(p){ if (p && String(p.id) === String(pid)) { hit = true; return put(p); } return p; });
  if (hit) { try { await W.idbSet('projects', next); } catch (e) {} }
  try { if (W._setProjects) W._setProjects(function(prev){ return Array.isArray(prev) ? prev.map(function(p){ return p && String(p.id) === String(pid) ? put(p) : p; }) : prev; }); } catch (e) {}
  if (hit) { try { if (W._supaUpsert) W._supaUpsert('projects', next); } catch (e) {} }
  (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout)(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500);
  toast('➕ On the job (Selected finishes) — ' + items.length + ' item' + (items.length === 1 ? '' : 's') + ', quantities blank.');
  btn.disabled = false;
}

/* ── where: a chip on the job's Customer portal card, next to patch CH / SEL's chips ── */
var HOOKS = I.hooks || {}, prevChips = HOOKS.chips;
HOOKS.chips = function(pid){
  var base = ''; try { base = prevChips ? prevChips(pid) : ''; } catch (e) {}
  var p = I.proj(pid); if (!p || !canEdit(p)) return base;
  var l = recs(pid), pub = l.filter(PC.published).length;
  return base + '<button type="button" class="gcch-chip" data-pch="1" data-pid="' + esc(pid) + '">🎨 Customer choices (by category)' + (l.length ? ' (' + pub + '/' + l.length + ' in portal)' : '') + '</button>';
};
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest && ev.target.closest('[data-pch]'); if (!b) return;
  ev.stopPropagation(); ev.preventDefault(); open(b.getAttribute('data-pid'));
}, true);

W._gcPortalChoicesStaff = { open: open, recs: recs, catalog: catalog, selected: function(pid){ return ST[pid] ? arr(ST[pid].selected) : []; }, pull: pull,
  status: function(){ return Object.assign({ catalog: catalog().length, store: !!storeCatalog() }, S); } };
try { console.log('[GC] Customer choices by category ready (patch PORTALCHOICES).'); } catch (e) {}
})();
</script>
