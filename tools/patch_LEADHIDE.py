#!/usr/bin/env python3
"""patch LEADHIDE — two steps, each idempotent (assert its anchors once, add its marker; run again → "already patched").

Step 1 (11/19, marker __GC_PATCH_LEADHIDE__): the Leads hub is never hidden with the classic list under it (a blank Leads page).
  The hub (#gc-leads-hub) hides the classic lead table by giving its bordered box the class gcl-classic-body (display:none).
  Before the classic table has drawn, the hub stands before the Leads tab's first block and marks THAT block as the classic
  body (owner 11/19 fallback). Two things went wrong with that mark (seen in the LEADCOLS test, about one run in three):
    · React reuses that block: once the table draws, the same <div> becomes the wrapper that holds the hub AND the table, so the
      whole hub (toolbar, list, ⋯ More) was display:none — a blank Leads page until a reload;
    · the first block could be one of ours (the 📥 lead digest, #gc-ldi), which then stayed hidden for good.
  Now the mark goes only on a block that does not hold the hub, the fallback never marks one of our own blocks (they carry an
  id), and once the real classic box is there (pipelineWrap) any older mark is taken off every other block.

Step 2 (owner 12/10, marker __GC_PATCH_LEADHIDE_SRC__): lead sources are for the Owners / Admins.
  "I don't really want employees knowing where we are getting these leads from … I want to make sure who we are sending to,
   whose e-mail it's to, is automatically the e-mail for the bid. How can we not show the plan rooms etc. to employees other
   than admin?"
  One rule, by role (never a name): Owner / Admin sees where a lead came from; everybody else sees "GrayCo lead".
  · Leads hub: the source / channel chip, the Source column, the "📡 Came in" line, the Sources KPI, the source and channel
    filters, the 📐 Plan rooms button, search by source — neutral or gone for non-admins.
  · 🏛 Planning pipeline and 📋 Permits views: admins only (the server refuses everyone else too).
  · 📐 Plans card: the team opens the CRM's own copy; a plan-room link becomes "Ask an admin for the plans" (never opens the room).
  · 🏢 Bidding to / 📤 Send bid: "Send bid to 🔒" — the server's address (bid-inbox ?bidto=1: the admin's choice → the invite's bid
    e-mail → the contact), not editable by non-admins, no "Open in Gmail instead"; none known → "Ask an admin" (✅ Approvals card
    "Bid recipient needed — <job>"); the server (send-email mode bid) refuses any other address.
  · Everywhere else on screen (history, 💬 timeline, To-Dos, notices, search results, print windows, CSV / text exports):
    plan-room / bid-site names and links are replaced on display ("GrayCo lead", "(link)"), plan-room links do not open.
    Display only: nothing a non-admin saves loses the real source (the database guard is docs/leadhide.sql).
  No alert / confirm, no timers (a MutationObserver), no navy.

Usage: python3 tools/patch_LEADHIDE.py [index.html]"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')

t = open(path, encoding='utf-8').read()
done = []

# ── step 1 ──────────────────────────────────────────────────────────────────────────────────────────
MARK = '/* __GC_PATCH_LEADHIDE__ */'
OLD = "  var pw = pipelineWrap() || (a.id !== 'gc-la-set' ? a : null); if (pw && !pw.classList.contains('gcl-classic-body')) pw.classList.add('gcl-classic-body');"
NEW = ("  var rpw = pipelineWrap(), pw = rpw || (!a.id ? a : null); if (pw && pw.contains(hub)) pw = null;   " + MARK + "\n"
       "  if (pw && !pw.classList.contains('gcl-classic-body')) pw.classList.add('gcl-classic-body');\n"
       "  [].forEach.call(D.querySelectorAll('.gcl-classic-body'), function(x){ if (x !== pw && (rpw || x.contains(hub) || x.id)) x.classList.remove('gcl-classic-body'); });   /* patch LEADHIDE: an older mark (React reused the block) comes off */")
if MARK in t:
    done.append('step 1 already patched')
else:
    c = t.count(OLD)
    if c != 1:
        print('LEADHIDE step 1: anchor found %d times' % c); sys.exit(1)
    t = t.replace(OLD, NEW)
    done.append('step 1 applied')

# ── step 2 ──────────────────────────────────────────────────────────────────────────────────────────
MARK2 = '__GC_PATCH_LEADHIDE_SRC__'
LH = "(window._gcLH && window._gcLH.hide())"
EDITS = [
  # Leads hub (LEADSUI): the source name, the channel chip, the drawer's "📡 Came in", the Sources KPI
  ("function srcOf(l){ return s(l.source || l.leadSource) || 'Other'; }",
   "function srcOf(l){ if " + LH + " return 'GrayCo lead';   /* patch LEADHIDE: the source is for the Owners / Admins */\n  return s(l.source || l.leadSource) || 'Other'; }"),
  ("function chanBadge(l, big){ var c = CHAN_BY[chanOf(l)] || CHAN_BY.unknown, raw = s(l.source || l.leadSource); return",
   "function chanBadge(l, big){ if " + LH + " return window._gcLH.badge(big);   /* patch LEADHIDE */\n  var c = CHAN_BY[chanOf(l)] || CHAN_BY.unknown, raw = s(l.source || l.leadSource); return"),
  ("var ed = false; try { ed = isAdmin() || officeAsg() || myScope().why === 'office'; } catch (e) {} var raw = s(l.source || l.leadSource);   /* patch LEADSRC",
   "var ed = false; try { ed = isAdmin() || officeAsg() || myScope().why === 'office'; } catch (e) {} var raw = s(l.source || l.leadSource); if " + LH + " { ed = false; raw = ''; }   /* patch LEADHIDE */   /* patch LEADSRC"),
  ("    { k: 'src', n: Object.keys(by).length, l: 'Sources · 30 d: ' + top, t: 'Where leads came from in the last 30 days' }\n  ];",
   "    { k: 'src', n: Object.keys(by).length, l: 'Sources · 30 d: ' + top, t: 'Where leads came from in the last 30 days' }\n  ].filter(function(k){ return k.k !== 'src' || !" + LH + "; });   /* patch LEADHIDE */"),
  # 📋 Permits and 🏛 Planning pipeline: admins only
  ("  return /\\boffice\\b|estimat|marketing/i.test(txt);\n}",
   "  if (W._gcLH) return W._gcLH.sees();   /* patch LEADHIDE: where leads come from — the Owners / Admins only */\n  return /\\boffice\\b|estimat|marketing/i.test(txt);\n}"),
  ("  return /\\boffice\\b|estimat/i.test(txt);\n}",
   "  if (W._gcLH) return W._gcLH.sees();   /* patch LEADHIDE: where leads come from — the Owners / Admins only */\n  return /\\boffice\\b|estimat/i.test(txt);\n}"),
  # 📐 Plans card (PLANPICK): the server's redacted card (srcHidden) — the CRM copy, else "Ask an admin for the plans"
  ("function statusOf(j){\n  var st = (j && j.status) || null, site = j && j.site;",
   "function statusOf(j){\n  if (j && j.srcHidden) { var s0 = s(j.status && j.status.state); if (s0 === 'running') return { c: 'warn', t: '⏳ Getting the plans…' };   /* patch LEADHIDE */\n"
   "    return s0 === 'ok' || s0 === 'partial' || arr(j.files).some(function(f){ return f && f.ref; }) ? { c: 'ok', t: 'Plans stored in the CRM' } : { c: 'warn', t: 'Ask an admin for the plans' }; }\n"
   "  var st = (j && j.status) || null, site = j && j.site;"),
  ("function fileLi(f, j){\n  var meta = [f.site,",
   "function fileLi(f, j){\n  if (f.askAdmin) return '<li>' + esc(f.label || f.name) + ' <span class=\"mut\">— ' + esc(f.why || 'Ask an admin for the plans') + '</span></li>';   /* patch LEADHIDE */\n  var meta = [f.site,"),
  ("' not downloaded — open in plan room</summary><ul>'",
   "(j && j.srcHidden ? ' not downloaded — ask an admin for the plans' : ' not downloaded — open in plan room') + '</summary><ul>'"),
  ("' Plans arrive by themselves once the plan room’s login is saved in 📐 Plan rooms, or when a plan-room e-mail is forwarded to bids@grayco-cs.com.'",
   "(j && j.srcHidden ? ' Ask an admin for the plans.' : ' Plans arrive by themselves once the plan room’s login is saved in 📐 Plan rooms, or when a plan-room e-mail is forwarded to bids@grayco-cs.com.')"),
  # 🏢 Bidding to / 📤 Send bid (BIDSEND): "Send bid to 🔒" for non-admins
  ("    + '<label>E-mail<input data-f=\"email\" type=\"email\" value=\"' + esc(b.email) + '\"></label>",
   "    + (W._gcLH && W._gcLH.hide() && leadId ? W._gcLH.toField(leadId, b) : '<label>E-mail<input data-f=\"email\" type=\"email\" value=\"' + esc(b.email) + '\"></label>')   /* patch LEADHIDE */ + '"),
  ("  refresh(false).then(function(){\n    var list = listFor(key), priceOk = canPrice(), leadId = c.lead ? s(c.lead.id) : '';",
   "  refresh(false).then(function(){ return W._gcLH && W._gcLH.hide() && c.lead ? W._gcLH.prefetch(s(c.lead.id), listFor(key)) : null; }).then(function(){   /* patch LEADHIDE */\n    var list = listFor(key), priceOk = canPrice(), leadId = c.lead ? s(c.lead.id) : '';"),
  ("function openSend(key, pre){\n",
   "function openSend(key, pre){   /* patch LEADHIDE: a non-admin's GC list carries the server's \"Send bid to\" first */\n"
   "  var c0 = ctxOf(key); if (c0 && W._gcLH && W._gcLH.hide() && !(pre && pre.__lh)) { W._gcLH.prefetch(c0.lead ? s(c0.lead.id) : '', listFor(c0.key)).then(function(){ openSend(key, Object.assign({}, pre || {}, { __lh: 1 })); }); return; }\n"),
  ("  var list = listFor(key);\n  if (!list.length) { toast('Add the GCs on \"Bidding to\" first.', true); openList(key); return; }",
   "  var list = W._gcLH ? W._gcLH.lock(c.lead ? s(c.lead.id) : '', listFor(key)) : listFor(key);   /* patch LEADHIDE */\n  if (!list.length) { toast('Add the GCs on \"Bidding to\" first.', true); openList(key); return; }"),
  ("esc(s(b.contact) ? b.contact + ' · ' : '') + esc(b.email)",
   "esc(s(b.contact) ? b.contact + ' · ' : '') + (b.lhLocked ? 'Send bid to: ' : '') + esc(b.email) + (b.lhLocked ? ' 🔒' : '')"),
  ("'<span class=\"err\">no e-mail — add it on Bidding to</span>'",
   "(b.lhLocked ? '<span class=\"err\">no bid e-mail on file</span> <button type=\"button\" class=\"b\" data-lhneed=\"' + esc(b.id) + '\" data-lhlead=\"' + esc(c.lead ? s(c.lead.id) : '') + '\" data-lhgc=\"' + esc(b.company) + '\">Ask an admin</button>' : '<span class=\"err\">no e-mail — add it on Bidding to</span>')"),
  ("'<button type=\"button\" class=\"b\" data-gm=\"' + esc(b.id) + '\">Open in Gmail instead</button>'",
   "(b.lhLocked ? '' : '<button type=\"button\" class=\"b\" data-gm=\"' + esc(b.id) + '\">Open in Gmail instead</button>')"),
  ("  var list = listFor(key), b = list.filter(function(x){ return x.id === gcId; })[0];\n  if (!b) return Promise.reject(new Error('That GC is not on the list.'));",
   "  var list = listFor(key), b = list.filter(function(x){ return x.id === gcId; })[0];\n  if (!b) return Promise.reject(new Error('That GC is not on the list.'));\n"
   "  if (W._gcLH && W._gcLH.hide()) { if (!o.__lh) return W._gcLH.prefetch(c.lead ? s(c.lead.id) : '', [b]).then(function(){ return sendOne(key, gcId, Object.assign({}, o, { __lh: 1 })); });   /* patch LEADHIDE: To = the server's \"Send bid to\" */\n"
   "    b = W._gcLH.lock(c.lead ? s(c.lead.id) : '', [b])[0]; if (!EMAIL_RE.test(s(b.email))) return W._gcLH.need(c.lead ? s(c.lead.id) : '', b, projectName(c)).then(function(m){ throw new Error(s(b.company) + ': ' + m); }); }"),
]

BLOCK = r'''<script id="gc-patch-leadhide-src">
/* __GC_PATCH_LEADHIDE_SRC__ */
/* ============================================================================
   GrayCo — LEAD SOURCES ARE FOR THE OWNERS (patch LEADHIDE; owner 12/10: "I don't really want employees knowing where we are getting
   these leads from … How can we not show the plan rooms etc. to employees other than admin?").
   window._gcLH: sees() — an Owner / Admin (the sign-in's gc_staff role, never a name); hide() — everybody else (and before the
   role is known). For them, on screen only (nothing saved changes):
     · plan-room / bid-site / scan names → "GrayCo lead", their links → "(link)", "via / found on / first seen … <board>" → gone,
       in every text the CRM draws (lead pages, history, 💬 timeline, To-Dos, notices, search results), in print windows and in
       CSV / text / HTML exports; a plan-room link never opens ("Ask an admin for the plans");
     · the Leads hub's source / channel filters, the Sources KPI and 📐 Plan rooms are gone;
     · 📤 Send bid: "Send bid to 🔒" = the server's address (bid-inbox ?bidto=1), none → "Ask an admin" (✅ Approvals).
   The servers strip the same things from what they send a non-admin (netlify/functions/_lib/leadhide.js).
   No timers: one MutationObserver.
   ========================================================================== */
(function(W){
'use strict';
if (W._gcLH) return;
var D = W.document, NEUTRAL = 'GrayCo lead', ASK = 'Ask an admin for the plans';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function toast(m, bad){ try { if (W._gcSys && W._gcSys.toast) return W._gcSys.toast(m, bad); if (W._gcToast) W._gcToast(m); } catch (e) {} }
var EMAIL_RE = /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i;

/* ── who ── */
function state(){
  try { var a = W.__GC_SEC2 && W.__GC_SEC2.access && W.__GC_SEC2.access(); if (a && a.known) return a.admin ? 'admin' : 'staff'; } catch (e) {}
  try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return 'admin'; } catch (e) {}
  return 'unknown';
}
function sees(){ return state() === 'admin'; }
function hide(){ return state() !== 'admin'; }

/* ── the names and links (the same list as the server's) ── */
var BOARDS = ['BuildingConnected', 'Building Connected', 'PlanHub', 'Plan Hub', 'iSqFt', 'ConstructConnect', 'Construct Connect', 'Dodge Data', 'Dodge', 'BidClerk',
  'Blue Book', 'BlueBook', 'SmartBid', 'Procore', 'Pipeline Suite', 'PlanetBids', 'Planet Bids', 'BidNet', 'DemandStar', 'Periscope', 'BidSync',
  'Bid Express', 'QuestCDN', 'Quest CDN', 'OpenGov', 'Ion Wave', 'IonWave', 'Central Bidding', 'Central Auction House', 'SAM.gov', 'iSupplier',
  'SAP Ariba', 'Ariba', 'ARBuy', 'MAGIC procurement', 'BuySpeed', 'Vendor Registry', 'Plan House', 'MR Plan Room', 'Memphis Reprographics',
  'A2H Plan Room', 'RKA Plan Room', 'A&B Planroom', 'RKA Planroom', 'Barge Design plan room', 'West Tennessee Plan Room', 'WT Plan Room', 'Shovels',
  'Legistar', 'CivicClerk', 'PrimeGov', 'Municode', 'Granicus', 'Develop 901'];
var HOSTS = /\b(?:[a-z0-9-]+\.)*(?:buildingconnected|planhub|planhubprojects|isqft|constructconnect|dodge(?:data)?|bidclerk|thebluebook|smartbidnet|procore|planetbids|bidnetdirect|demandstar|bonfirehub|periscopeholdings|bidsync|bidexpress|questcdn|opengov|ionwave|centralbidding|centralauctionhouse|sam|mrplanroom|memphisreprographics|a2hplanroom|rkaplanroom|bargedesign|wtplanroom|planhouse|shovels|legistar|civicclerk|primegov|municodemeetings|granicus)\.(?:com|net|org|gov|build|io|us)\b/i;
var BIDISH = /plan\s*room|planroom|bid\s*(?:board|site|portal)|connect|hub\b|portal|reprograph|procure|purchasing|\.com\b|\.gov\b|\.org\b/i;
var GENERIC = /^(other|unknown|grayco|grayco lead|website|web|e-?mail|phone|text|manual|referral|lead inbox|companycam|quickbooks|roofscout|crm|api|watch)$/i;
var RX = null, RXN = -1, VIA = null;
function escRx(t){ return String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function names(){
  var L = []; try { L = arr(W._crm && W._crm.leads); } catch (e) {}
  if (RX && RXN === L.length) return RX;
  var seen = {}, list = BOARDS.slice();
  L.forEach(function(l){ if (!l) return; [l.source, l.leadSource, l.subSource, l.portal, l.portalName].forEach(function(v){ v = s(v); if (v.length >= 4 && v.length <= 60 && !GENERIC.test(v) && BIDISH.test(v) && !seen[low(v)]) { seen[low(v)] = 1; list.push(v); } }); });
  list = list.filter(function(x){ return s(x).length >= 3; }).sort(function(a, b){ return b.length - a.length; });
  var alt = list.map(escRx).join('|');
  RX = new RegExp('(?:^|\\b)(?:' + alt + ')(?![a-z0-9])', 'gi');
  VIA = new RegExp('\\s*\\(?\\b(?:(?:first\\s+)?(?:seen|found|posted|listed|received|imported|came\\s+in)\\s+)?(?:via|on|from|through)\\s+(?:' + alt + ')(?![a-z0-9])\\)?', 'gi');
  RXN = L.length; return RX;
}
function scrub(t){
  if (t == null) return t; var x = String(t); if (x.length < 3) return x;
  if (/https?:\/\//i.test(x)) x = x.replace(/https?:\/\/[^\s<>"')\]]+/gi, function(u){ return HOSTS.test(u) ? '(link)' : u; });
  var rx = names(); rx.lastIndex = 0; if (!rx.test(x)) return x;
  VIA.lastIndex = 0; x = x.replace(VIA, ''); rx.lastIndex = 0; x = x.replace(rx, NEUTRAL);
  return x.replace(/GrayCo lead(?:\s*[·,/]?\s*GrayCo lead)+/g, NEUTRAL);
}
function scrubHtml(h){   /* an HTML string: names and links only (tags stay whole) */
  if (h == null) return h; var x = String(h);
  x = x.replace(/https?:\/\/[^\s<>"')\]]+/gi, function(u){ return HOSTS.test(u) ? '#' : u; });
  var rx = names(); rx.lastIndex = 0; return x.replace(rx, NEUTRAL);
}

/* ── the page: text, titles and links (one MutationObserver; nothing when an Owner / Admin is signed in) ── */
var SKIP = /^(SCRIPT|STYLE|TEXTAREA|INPUT|NOSCRIPT|CODE|PRE)$/;
function skipEl(el){ for (var e = el, n = 0; e && n < 40; e = e.parentElement, n++) { if (SKIP.test(e.nodeName) || e.isContentEditable || (e.hasAttribute && e.hasAttribute('data-gclh-skip'))) return true; } return false; }
function fixText(tn){ var v = tn.nodeValue; if (!v || v.length < 3) return; var p = tn.parentElement; if (!p || skipEl(p)) return; var w = scrub(v); if (w !== v) tn.nodeValue = w; }
function fixEl(el){
  if (!el || el.nodeType !== 1) return;
  var t = el.getAttribute('title'); if (t) { var w = scrub(t); if (w !== t) el.setAttribute('title', w); }
  if (el.nodeName === 'A') { var h = el.getAttribute('href'); if (h && HOSTS.test(h)) { el.removeAttribute('href'); el.setAttribute('data-gclh-link', '1'); el.setAttribute('title', ASK); } }
}
function walk(root){
  if (!root) return;
  if (root.nodeType === 3) return fixText(root);
  if (root.nodeType !== 1 || SKIP.test(root.nodeName)) return;
  fixEl(root);
  var tw = D.createTreeWalker(root, 5 /* element + text */, null), n;
  while ((n = tw.nextNode())) { if (n.nodeType === 3) fixText(n); else fixEl(n); }
}
var ON = false;
function mark(){ var st = state(), b = D.body; if (b) { b.classList.toggle('gc-lh-staff', st !== 'admin'); } return st; }
function onMut(list){
  if (mark() !== 'staff') return;
  if (!ON) { ON = true; walk(D.body); return; }
  for (var i = 0; i < list.length; i++) { var m = list[i];
    if (m.type === 'characterData') fixText(m.target);
    else if (m.type === 'attributes') fixEl(m.target);
    else for (var j = 0; j < m.addedNodes.length; j++) walk(m.addedNodes[j]); }
}
function start(){
  if (!D.body) return D.addEventListener('DOMContentLoaded', start);
  css();
  /* the browser's own MutationObserver (this page's is coalesced and paused while someone moves the mouse — a source would show for
     that long): from a blank frame of this page */
  var MO = null; try { var fr = D.createElement('iframe'); fr.id = 'gclh-mo'; fr.setAttribute('data-gc-keep', '1'); fr.setAttribute('aria-hidden', 'true'); fr.tabIndex = -1; fr.style.cssText = 'display:none';
    D.documentElement.appendChild(fr); MO = fr.contentWindow && fr.contentWindow.MutationObserver; } catch (e) {}
  try { new (MO || W.MutationObserver)(onMut).observe(D.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['title', 'href'] }); } catch (e) {}
  onMut([]);
}
function css(){
  if (D.getElementById('gclh-css')) return; var st = D.createElement('style'); st.id = 'gclh-css'; st.setAttribute('data-gc-keep', '1');
  st.textContent = 'body.gc-lh-staff [data-gcl-f="src"],body.gc-lh-staff [data-gcl-f="ch"],body.gc-lh-staff [data-gcl-kpi="src"],body.gc-lh-staff [data-gcppl-leads],body.gc-lh-staff #gcppl-leads,body.gc-lh-staff .gcpr .acts,body.gc-lh-staff .gcpr [data-prlinks]{display:none!important}'
    + '[data-gclh-link]{cursor:not-allowed;text-decoration:none}.gclh-to{display:flex;flex-direction:column;gap:2px}.gclh-to input{background:#f1f5f9;color:#334155}.gclh-to .lk{font-size:11px;color:#64748b}';
  D.head.appendChild(st);
}

/* ── clicks: a plan-room link never opens; "Ask an admin" (bid e-mail) ── */
D.addEventListener('click', function(ev){
  if (!hide()) return;
  var t = ev.target && ev.target.closest ? ev.target.closest('[data-ppopen-url],[data-gclh-link],a[href],[data-lhneed]') : null; if (!t) return;
  if (t.hasAttribute('data-lhneed')) { ev.preventDefault(); ev.stopPropagation(); t.disabled = true; need(t.getAttribute('data-lhlead'), { id: t.getAttribute('data-lhneed'), company: t.getAttribute('data-lhgc') }).then(function(m){ toast('📤 ' + m); }); return; }
  var u = t.getAttribute('data-ppopen-url') || t.getAttribute('href') || '';
  if (t.hasAttribute('data-ppopen-url') || t.hasAttribute('data-gclh-link') || HOSTS.test(u)) { ev.preventDefault(); ev.stopPropagation(); toast('📐 ' + ASK); return; }
  if (t.hasAttribute('download') && /^data:text\/(csv|plain|html)/i.test(u)) {   /* a CSV / text export by data: link */
    try { var i = u.indexOf(','), head = u.slice(0, i + 1), body = decodeURIComponent(u.slice(i + 1)); var w = /html/i.test(head) ? scrubHtml(body) : scrub(body); if (w !== body) t.setAttribute('href', head + encodeURIComponent(w)); } catch (e) {}
  }
}, true);

/* ── window.open: never a plan room; a print / preview window gets the same names out ── */
(function(){
  var OO = W.open; if (typeof OO !== 'function' || OO.__gclh) return;
  var NW = function(u){
    if (!hide()) return OO.apply(W, arguments);
    if (HOSTS.test(s(u))) { toast('📐 ' + ASK); return null; }
    var w = OO.apply(W, arguments);
    if (w && (!s(u) || /^about:blank/i.test(s(u)))) { try { var d = w.document, ow = d.write, owl = d.writeln; d.write = function(){ return ow.apply(d, [].map.call(arguments, scrubHtml)); }; d.writeln = function(){ return owl.apply(d, [].map.call(arguments, scrubHtml)); }; } catch (e) {} }
    return w;
  };
  NW.__gclh = true; W.open = NW;
})();

/* ── exports: a CSV / text / HTML file made in the browser ── */
(function(){
  var OB = W.Blob; if (typeof OB !== 'function' || OB.__gclh) return;
  var LB = function(parts, opts){
    try { if (hide() && opts && /^(text\/(csv|plain|html|tab-separated-values)|application\/(csv|vnd\.ms-excel))/i.test(s(opts.type)) && Array.isArray(parts)) {
      var html = /html|ms-excel/i.test(s(opts.type)); parts = parts.map(function(p){ return typeof p === 'string' ? (html ? scrubHtml(p) : scrub(p)) : p; }); } } catch (e) {}
    return parts === undefined ? new OB() : new OB(parts, opts);
  };
  LB.prototype = OB.prototype; LB.__gclh = true;
  try { W.Blob = LB; } catch (e) {}
})();

/* ── "Send bid to": the server's address, locked for non-admins ── */
var BT = {};
function btKey(lead, gc){ return s(lead) + '|' + s(gc); }
function api(q, body){
  return W.fetch('/.netlify/functions/bid-inbox?bidto=1' + (q || ''), { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j = j || {}; if (!r.ok && !j.error) j.error = 'The server answered ' + r.status; return j; }); }, function(){ return { error: 'Cannot reach the server.' }; });
}
function prefetch(lead, list){
  lead = s(lead); if (!lead) return Promise.resolve(null);
  return Promise.all(arr(list).map(function(b){ var k = btKey(lead, b && b.id);
    return api('&lead=' + encodeURIComponent(lead) + '&gc=' + encodeURIComponent(s(b && b.id))).then(function(j){ BT[k] = { to: EMAIL_RE.test(s(j.to)) ? low(j.to) : '', err: s(j.error) }; return BT[k]; }); }));
}
function lock(lead, list){
  if (!hide()) return list;
  return arr(list).map(function(b){ var r = BT[btKey(lead, b && b.id)] || { to: '' }; return Object.assign({}, b, { email: lead ? r.to : '', lhLocked: true }); });
}
function toField(lead, b){
  var r = BT[btKey(lead, b && b.id)] || { to: '' };
  return '<label class="gclh-to">Send bid to 🔒<input data-lhto type="email" readonly value="' + esc(r.to) + '" placeholder="no bid e-mail on file" title="From the GC’s bid invitation — only an Owner / Admin changes it">'
    + '<span class="lk">' + (r.to ? 'Set from the bid invitation — only an Owner / Admin changes it.' : 'No bid e-mail on file — <button type="button" class="b" data-lhneed="' + esc(b && b.id) + '" data-lhlead="' + esc(lead) + '" data-lhgc="' + esc(b && b.company) + '">Ask an admin</button>') + '</span></label>';
}
function need(lead, b, job){
  if (!s(lead)) return Promise.resolve('This bid is not on a lead yet — ask an admin to send it.');
  return api('', { op: 'need', leadId: s(lead), gcId: s(b && b.id), gc: s(b && b.company), job: s(job) }).then(function(j){
    if (EMAIL_RE.test(s(j.to))) { BT[btKey(lead, b && b.id)] = { to: low(j.to) }; return 'The bid e-mail is ' + low(j.to) + ' — open 📤 Send bid again.'; }
    return j.error ? j.error : 'No bid e-mail is known — an admin has been asked (✅ Approvals: "Bid recipient needed"). The bid waits; nothing was sent.'; });
}
function badge(big){ return '<span class="gcl-src" data-gcl-src="grayco" title="' + NEUTRAL + '" style="display:inline-flex;align-items:center;gap:3px;padding:0 6px;border-radius:999px;background:#f1f5f9;border:1px solid #e2e8f0;color:#334155;font:600 ' + (big ? '12px' : '11px') + '/1.7 Arial;white-space:nowrap">🏷 ' + NEUTRAL + '</span>'; }

W._gcLH = { sees: sees, hide: hide, state: state, scrub: scrub, scrubHtml: scrubHtml, badge: badge, prefetch: prefetch, lock: lock, toField: toField, need: need, NEUTRAL: NEUTRAL, ASK: ASK,
  st: function(){ return { state: state(), on: ON, cached: Object.keys(BT).length, cls: !!(D.body && D.body.classList.contains('gc-lh-staff')) }; } };
start();
try { console.log('[GC] 🏷 Lead sources for the Owners / Admins only (patch LEADHIDE) — _gcLH.st()'); } catch (e) {}
})(window);
</script>
'''

if MARK2 in t:
    done.append('step 2 already patched')
else:
    for old, new in EDITS:
        c = t.count(old)
        if c != 1:
            print('LEADHIDE step 2: anchor found %d times: %r' % (c, old[:90])); sys.exit(1)
    for old, new in EDITS:
        t = t.replace(old, new)
    if not t.rstrip().endswith('</script>'):
        print('LEADHIDE step 2: index.html does not end with a </script> block'); sys.exit(1)
    t = t.rstrip('\n') + '\n' + BLOCK
    done.append('step 2 applied')

if all(d.endswith('already patched') for d in done):
    print('LEADHIDE: already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(t)
print('LEADHIDE: ' + '; '.join(done))
