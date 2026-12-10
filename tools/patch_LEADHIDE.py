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
  ("'</select>' : '') + '</div>'; })()\n    + '<div class=\"row\"><select data-d=\"stage\"",
   "'</select>' : '') + '</div>'; })()\n    + (window._gcLH ? window._gcLH.roomRow(l) : '')   /* patch LEADHIDE: 🏁 Submit on plan room only */\n    + '<div class=\"row\"><select data-d=\"stage\""),
  # ✅ Approvals: the plan-room bid card says "Submitted ✓" (no "Approve & send", no confirm-send sheet); it is not "Goes to the customer"
  ("approve: x.status === 'waiting' && (mine || realAdmin() || ap4Takes(x) || (x.step === 'pm' && isOfficePerson() && !ap4AdminOnly(x))) ? { l: x.kind === 'portal_publish' ? '✅ Approve — put in portal' : (realAdmin() || lastStep) ? '✅ Approve & send' : '✅ Approve → Owner 1 / Owner 2', mode: (x.kind === 'portal_publish' || realAdmin() || lastStep) ? 'confirm' : 'defer',",
   "approve: x.status === 'waiting' && (mine || realAdmin() || ap4Takes(x) || (x.step === 'pm' && isOfficePerson() && !ap4AdminOnly(x))) ? { l: (window._gcLH && window._gcLH.apprLabel(x)) || (x.kind === 'portal_publish' ? '✅ Approve — put in portal' : (realAdmin() || lastStep) ? '✅ Approve & send' : '✅ Approve → Owner 1 / Owner 2'), mode: (window._gcLH && window._gcLH.apprLabel(x)) ? '' : (x.kind === 'portal_publish' || realAdmin() || lastStep) ? 'confirm' : 'defer',   /* patch LEADHIDE */"),
  ("doc: invId ? { l: '🧾 Invoice PDF', f: function(){ call('_gcViewInvoicePDF', invId, s(x.jobId || x.pid)); } } : { l: x.channel === 'sms' ? '💬 The text' : '✉️ The e-mail',",
   "doc: invId ? { l: '🧾 Invoice PDF', f: function(){ call('_gcViewInvoicePDF', invId, s(x.jobId || x.pid)); } } : (window._gcLH && x.kind === 'bid_portal_submit') ? { l: '📄 Plan room + estimate PDF', f: function(){ window._gcLH.cardView(x); } } : { l: x.channel === 'sms' ? '💬 The text' : '✉️ The e-mail',   /* patch LEADHIDE */"),
  ("var STAFF_ONLY = /announcement|^mkt|social|news/;",
   "var STAFF_ONLY = /announcement|^mkt|social|news|^bid_portal_submit$|^bid_recipient$/;   /* patch LEADHIDE: the bid cards never go to a customer */"),
  # the lead page (the newer layout lifts these rows to the top): 🏁 Submit on plan room only goes with "Came in"
  ("ovRest = ovRest.replace(/<div class=\"kv\"><span(?: data-gc-lb-row=\"1\")?>(?:📡 Came in:|☢️ Environmental:)",
   "ovRest = ovRest.replace(/<div class=\"kv\"><span(?: data-gc-lb-row=\"1\"| data-gclh-room=\"1\")?>(?:📡 Came in:|☢️ Environmental:|🏁 Submit:)"),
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
  # ✅ Approvals: the office's kinds (mirror of _lib/office-kinds.js)
  ('var AP4K_OFFICE = ["portal_publish","portal_link","portal_docs","portal_post","weekly_update","sub_contact","gcp_link",',
   'var AP4K_OFFICE = ["portal_publish","portal_link","portal_docs","portal_post","weekly_update","sub_contact","gcp_link","bid_portal_submit","bid_recipient",'),
  # 🏢 Bidding to / 📤 Send bid (BIDSEND): "Send bid to 🔒" for non-admins
  ("    + '<label>E-mail<input data-f=\"email\" type=\"email\" value=\"' + esc(b.email) + '\"></label>",
   "    + (W._gcLH && W._gcLH.hide() && leadId ? W._gcLH.toField(leadId, b) : '<label>E-mail<input data-f=\"email\" type=\"email\" value=\"' + esc(b.email) + '\"></label>')   /* patch LEADHIDE */ + '"),
  ("  refresh(false).then(function(){\n    var list = listFor(key), priceOk = canPrice(), leadId = c.lead ? s(c.lead.id) : '';",
   "  refresh(false).then(function(){ return W._gcLH && W._gcLH.hide() && c.lead ? W._gcLH.prefetch(s(c.lead.id), listFor(key)) : null; }).then(function(){   /* patch LEADHIDE */\n    var list = listFor(key), priceOk = canPrice(), leadId = c.lead ? s(c.lead.id) : '';"),
  ("function openSend(key, pre){\n",
   "function openSend(key, pre){   /* patch LEADHIDE: a non-admin's GC list carries the server's \"Send bid to\" first */\n"
   "  var c0 = ctxOf(key); if (c0 && W._gcLH && !(pre && pre.__lh)) { W._gcLH.prefetch(c0.lead ? s(c0.lead.id) : '', listFor(c0.key)).then(function(){ openSend(key, Object.assign({}, pre || {}, { __lh: 1 })); }); return; }\n"),
  ("  var list = listFor(key);\n  if (!list.length) { toast('Add the GCs on \"Bidding to\" first.', true); openList(key); return; }\n  var ests = c.ests, needAppr = settings().approval && !isAdmin();",
   "  var list = W._gcLH ? W._gcLH.lock(c.lead ? s(c.lead.id) : '', listFor(key)) : listFor(key);   /* patch LEADHIDE */\n  if (!list.length) { toast('Add the GCs on \"Bidding to\" first.', true); openList(key); return; }\n  var ests = c.ests, needAppr = settings().approval && !isAdmin();\n"
   "  if (W._gcLH && c.lead && W._gcLH.roomOnly(s(c.lead.id), c.lead)) return W._gcLH.readySheet({ c: c, list: list, ests: ests, project: projectName(c), pop: pop, close: close, buildPdf: buildPdf, estById: estById,   /* patch LEADHIDE: a plan-room-only bid — the office submits it */\n"
   "    amount: function(e, b){ return num(b && b.price) || num(e && e.totalCharge) || arr(e && e.lines).reduce(function(m, l){ return m + num(l.charge != null ? l.charge : l.total); }, 0); }, money: money });"),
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
/* owner 12/10 (2): the office sees the plan rooms and sources too ("flag that to admin or office") */
function officeNow(a){ try { if (a && (a.office || a.officeDb)) return true; if (W._gcIsOfficeFull && W._gcIsOfficeFull()) return true; } catch (e) {} return false; }
function state(){
  try { var a = W.__GC_SEC2 && W.__GC_SEC2.access && W.__GC_SEC2.access(); if (a && a.known) return a.admin ? 'admin' : officeNow(a) ? 'office' : 'staff'; } catch (e) {}
  try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return 'admin'; } catch (e) {}
  return 'unknown';
}
function sees(){ var st = state(); return st === 'admin' || st === 'office'; }
function hide(){ return !sees(); }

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
function mark(){ var st = state(), b = D.body; if (b) { b.classList.toggle('gc-lh-staff', st !== 'admin' && st !== 'office'); } wrapAppr(); return st; }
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
  st.textContent += '[data-apx-act*="|ap2:appr_bidsub_"][data-apx-act$="|sendedit"],[data-apx-act*="|ap2:appr_bidsub_"][data-apx-act$="|edit"],[data-apx-act*="|ap2:appr_bidsub_"][data-apx-act$="|open"],[data-apx-act*="|ap2:appr_bidsub_"][data-apx-act$="|topm"]{display:none!important}';   /* the plan-room bid card: nothing to e-mail */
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
    return api('&lead=' + encodeURIComponent(lead) + '&gc=' + encodeURIComponent(s(b && b.id))).then(function(j){ BT[k] = { to: EMAIL_RE.test(s(j.to)) ? low(j.to) : '', err: s(j.error), roomOnly: !!j.roomOnly, due: s(j.due), room: s(j.room), roomLink: s(j.roomLink), roomWhy: s(j.roomWhy) }; RO[lead] = !!j.roomOnly; return BT[k]; }); }));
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
/* ── owner 12/10 (2): a bid submitted ONLY on the plan room / bid site — "flag that to admin or office" ──
   the same words as the server (_lib/leadhide.js roomOnly); the server's answer (bid-inbox ?bidto) and the lead's own switch win */
var RO = {};
var ROOM_RX = [
  /\b(?:bids?|proposals?|quotes?)\s+(?:must|shall|will|are\s+to|need\s+to|should)\s+be\s+(?:submitted|uploaded|entered|received|placed)\s+(?:only\s+)?(?:through|via|on|in|using|thru)\s+(?:the\s+)?(?:\S+\s+){0,3}?(?:portal|plan\s*room|planroom|bid\s*(?:site|portal|board)|website|online|electronic(?:ally)?|BuildingConnected|Building\s+Connected|PlanHub|Procore|PlanetBids|Bonfire|BidNet|QuestCDN|Ion\s*Wave|OpenGov|DemandStar|BidSync|Bid\s*Express)\b/i,
  /\bsubmit(?:\s+(?:your|all|the))?\s+(?:bids?|proposals?|quotes?|pricing)\s+(?:only\s+)?(?:through|via|on|in|using|thru)\s+(?:the\s+)?(?:BuildingConnected|Building\s+Connected|PlanHub|Procore|PlanetBids|Bonfire|BidNet|QuestCDN|Ion\s*Wave|OpenGov|DemandStar|BidSync|Bid\s*Express|(?:online|bid|vendor|e-?bid(?:ding)?)\s+portal|plan\s*room)\b/i,
  /\b(?:no|not\s+accepting)\s+(?:e-?mail(?:ed)?|fax(?:ed)?|hard[\s-]?copy)\s+(?:bids?|proposals?|quotes?)\b/i,
  /\b(?:e-?mail(?:ed)?|fax(?:ed)?)\s+(?:bids?|proposals?|quotes?)\s+(?:will\s+not|won'?t|are\s+not|shall\s+not)\s+be\s+(?:accepted|considered)\b/i,
  /\b(?:bids?|proposals?)\s+(?:will\s+not|won'?t|are\s+not|shall\s+not)\s+be\s+accepted\s+(?:by|via|through)\s+e-?mail\b/i,
  /\b(?:electronic|online)\s+(?:bid\s+)?submi(?:t|ssion|ttal)s?\s+only\b/i,
  /\bsubmi(?:t|ssion)\s+(?:is\s+)?(?:only\s+)?(?:accepted\s+)?(?:through|via|on)\s+(?:the\s+)?(?:portal|plan\s*room|bid\s*site)\s+only\b/i];
function leadById(id){ try { return arr(W._crm && W._crm.leads).filter(function(l){ return l && s(l.id) === s(id); })[0] || null; } catch (e) { return null; } }
function roomOnlyOf(l){
  if (!l) return false;
  if (l.roomOnly === true || l.roomOnly === false) return l.roomOnly;
  if (RO[s(l.id)] != null) return RO[s(l.id)];
  if (/^(?:portal|online|electronic|plan\s*room|bid\s*(?:site|portal))$/i.test(s(l.submitMethod))) return true;
  var ex = l.leadExtra || {}, t = [l.submitWhere, l.bidInstructions, l.howToBid, l.scope, l.notes, ex.submitWhere, ex.bidInstructions].map(s).join('\n');
  return ROOM_RX.some(function(rx){ return rx.test(t); });
}
function roomOnly(leadId, l){ return roomOnlyOf(l || leadById(leadId) || { id: leadId }); }
var ROW8 = {};
function roomRow(l){
  if (!l) return '';
  var lid = s(l.id);
  /* a bid lead the server has not been asked about yet: ask once (the invite's words live on the server), then fill the row in place */
  if (l.roomOnly !== true && l.roomOnly !== false && RO[lid] == null && !roomOnlyOf(l) && (l.inboxId || l.bidDue || arr(l.plansLinks).length)) {
    if (!ROW8[lid]) { ROW8[lid] = 1; api('&lead=' + encodeURIComponent(lid) + '&gc=').then(function(j){ if (!j.error) RO[lid] = !!j.roomOnly; else RO[lid] = false;
      try { [].forEach.call(D.querySelectorAll('[data-gclh-wait]'), function(e){ if (e.getAttribute('data-gclh-wait') !== lid) return; var k = e.closest('.kv'), l2 = leadById(lid); if (k) k.outerHTML = l2 ? roomRow(l2) : ''; }); } catch (e) {} }); }
    return '<div class="kv"><span data-gclh-room="1">🏁 Submit:</span> <i class="note" data-gclh-wait="' + esc(lid) + '">checking…</i></div>';
  }
  var on = roomOnlyOf(l), id = esc(l.id);
  if (sees()) return '<div class="kv"><span data-gclh-room="1">🏁 Submit:</span> <label style="cursor:pointer"><input type="checkbox" data-lhroom="' + id + '"' + (on ? ' checked' : '') + '> Submit on plan room only</label>'
    + ' <span class="note">' + (l.roomOnly === true || l.roomOnly === false ? 'set by ' + esc(l.roomOnlyBy || 'the office') : on ? 'found in the bid invite' : 'e-mailed bid') + '</span></div>';
  return on ? '<div class="kv"><span data-gclh-room="1">🏁 Submit:</span> GrayCo office submits this bid on the plan room — tap “Ready to submit” under 📤 Send bid when the estimate is done.</div>' : '';
}
function setLead(id, fn){ try { if (typeof W._setLeads === 'function') { W._setLeads(function(p){ return arr(p).map(function(l){ if (!l || s(l.id) !== s(id)) return l; var c = Object.assign({}, l); fn(c); c.updatedAt = new Date().toISOString(); return c; }); }); return true; } } catch (e) {} return false; }
D.addEventListener('change', function(ev){
  var t = ev.target; if (!t || !t.hasAttribute || !t.hasAttribute('data-lhroom')) return;
  if (!sees()) { t.checked = !t.checked; return; }
  var id = t.getAttribute('data-lhroom'), on = !!t.checked, me = '';
  try { me = s((W._crm && W._crm.user && (W._crm.user.name || W._crm.user.email)) || ''); } catch (e) {}
  delete RO[id];
  setLead(id, function(l){ l.roomOnly = on; l.roomOnlyBy = me || 'the office'; l.roomOnlyAt = new Date().toISOString(); l.activity = arr(l.activity).concat([{ type: 'note', at: l.roomOnlyAt, by: me, text: on ? '🏁 Submit on plan room only — the office submits this bid' : '🏁 Not plan-room-only — the bid is e-mailed (📤 Send bid)' }]); });
  toast(on ? '🏁 Plan-room-only: 📤 Send bid now says “Ready to submit” — the office submits it' : '🏁 This bid is e-mailed again (📤 Send bid)');
}, true);
/* 📤 Send bid on a plan-room-only bid: "GrayCo office submits this bid on the plan room" + "Ready to submit" */
function readySheet(o){
  var c = o.c, lead = c.lead, leadId = s(lead.id), b = arr(o.list)[0] || { id: 'b1', company: s(lead.dueToCompany || lead.gc) }, ests = arr(o.ests), estId = ests[0] ? s(ests[0].id) : '';
  var r = BT[btKey(leadId, b.id)] || {};
  function draw(){
    var est = o.estById(estId) || ests[0], amt = est ? o.amount(est, b) : 0;
    var box = o.pop('📤 Submit bid — ' + o.project, '<div class="note" style="font-size:14px;color:#14532d;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:10px 12px">🏁 <b>GrayCo office submits this bid on the plan room.</b> This bid is not e-mailed. When the estimate is done, tap <b>Ready to submit</b> — the office gets it on ✅ Approvals with the estimate PDF and the amount.</div>'
      + (sees() && r.room ? '<div class="note" style="margin-top:6px">Plan room: <b>' + esc(r.room) + '</b>' + (r.roomWhy ? ' · ' + esc(r.roomWhy) : '') + '</div>' : '')
      + (ests.length ? '<div class="row"><label style="flex-direction:row;align-items:center;gap:6px">Estimate<select data-lhest>' + ests.map(function(e){ return '<option value="' + esc(e.id) + '"' + (s(e.id) === estId ? ' selected' : '') + '>' + esc(s(e.name || e.title) || e.id) + '</option>'; }).join('') + '</select></label>'
        + '<span class="note">Amount: <b data-lhamt>' + (amt ? o.money(amt) : '—') + '</b>' + (s(lead.bidDue) ? ' · due ' + esc(s(lead.bidDue)) : '') + '</span></div>'
        : '<div class="err">No estimate is linked to this lead yet — make or link one first.</div>')
      + '<div class="row"><span style="flex:1"></span><button type="button" class="b gold" data-lhready' + (ests.length ? '' : ' disabled') + '>✅ Ready to submit</button></div><div class="note" data-lhres></div>');
    var bd = box.querySelector('.bd');
    bd.addEventListener('change', function(ev){ if (ev.target.hasAttribute('data-lhest')) { estId = ev.target.value; draw(); } });
    bd.addEventListener('click', function(ev){
      var t = ev.target.closest && ev.target.closest('[data-lhready]'); if (!t) return;
      var est = o.estById(estId) || ests[0]; if (!est) return;
      t.disabled = true; var res = bd.querySelector('[data-lhres]'); if (res) res.textContent = 'Making the PDF…';
      o.buildPdf(c, est, b).then(function(pdf){
        return api('', { op: 'ready', leadId: leadId, gcId: s(b.id), estId: s(est.id), estName: s(est.name || est.title), amount: o.amount(est, b), pdf: pdf && pdf.base64 && pdf.base64.length < 6e6 ? { filename: pdf.filename, content: pdf.base64 } : null });
      }).then(function(j){
        if (j.error) { t.disabled = false; if (res) { res.textContent = j.error; res.className = 'err'; } return; }
        setLead(leadId, function(l){ l.bidReadyAt = new Date().toISOString(); l.activity = arr(l.activity).concat([{ type: 'note', at: l.bidReadyAt, text: '🏁 Ready to submit — sent to the office (they submit it on the plan room)' }]); });
        if (res) { res.textContent = '✓ ' + s(j.msg); res.className = 'note'; } toast('🏁 ' + s(j.msg));
      });
    });
  }
  draw();
}
/* ✅ Approvals: "Submit bid on <plan room>" → Submitted ✓ (+ the confirmation #) — then the lead moves on (bid submitted) */
function apprItem(id){ try { var q = W._gcCustApprovals ? W._gcCustApprovals() : null; return q ? arr(q.all).filter(function(x){ return x && s(x.id) === s(id); })[0] || null : null; } catch (e) { return null; } }
function confSheet(it){
  return new Promise(function(done){
    var o = D.createElement('div'); o.id = 'gclh-conf'; o.setAttribute('data-gc-keep', '1');
    o.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:16px';
    o.innerHTML = '<div role="dialog" aria-modal="true" style="background:#fff;border-radius:14px;max-width:440px;width:100%;padding:16px 18px;font:14px/1.45 system-ui,Arial;color:#1e293b;box-shadow:0 10px 30px rgba(0,0,0,.2)">'
      + '<b style="font-size:15px">Submitted ✓</b><div style="margin:6px 0 10px;color:#475569">' + esc(it && it.title) + '</div>'
      + '<label style="display:block;font-size:13px">Confirmation # (optional)<input data-lhconf style="display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:8px;border:1px solid #cbd5e1;border-radius:8px" placeholder="from the plan room, if it gives one"></label>'
      + '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button type="button" data-lhno style="padding:8px 14px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;cursor:pointer">Not yet</button><button type="button" data-lhok style="padding:8px 14px;border-radius:8px;border:1px solid #15803d;background:#16a34a;color:#fff;font-weight:700;cursor:pointer">Submitted ✓</button></div></div>';
    o.addEventListener('click', function(ev){ var t = ev.target; if (t === o || (t.closest && t.closest('[data-lhno]'))) { o.remove(); done(null); } else if (t.closest && t.closest('[data-lhok]')) { var v = s((o.querySelector('[data-lhconf]') || {}).value); o.remove(); done({ confirmation: v }); } });
    D.body.appendChild(o); try { o.querySelector('[data-lhconf]').focus(); } catch (e) {}
  });
}
function onSubmitted(j, it){
  var m = (it && it.meta) || {}, leadId = s(j.leadId || m.leadId), gcId = s(j.gcId || m.gcId) || 'b1', conf = s(j.confirmation), at = new Date().toISOString(), me = '';
  try { me = s((W._crm && W._crm.user && (W._crm.user.name || W._crm.user.email)) || ''); } catch (e) {}
  var before = ['New Lead', 'Contacted', 'Site Visit', 'On Portal', 'Estimating'];
  setLead(leadId, function(l){ if (before.indexOf(s(l.stage) || 'New Lead') > -1) l.stage = 'Estimate Sent'; l.bidSubmittedAt = at; l.bidSubmittedBy = me; if (conf) l.bidConfirmation = conf;
    l.activity = arr(l.activity).concat([{ type: 'bid', at: at, by: me, text: '📤 Bid submitted on the plan room' + (conf ? ' — confirmation # ' + conf : '') + (me ? ' (' + me + ')' : '') }]); });
  try { if (W._gcBidSend && W._gcBidSend.record) W._gcBidSend.record('lead:' + leadId, gcId, { how: 'planroom', subject: 'Submitted on the plan room' + (conf ? ' — # ' + conf : '') }); } catch (e) {}
}
/* ✅ Approvals: what the two bid cards' buttons and lines say (nothing is e-mailed from either) */
function apprLabel(x){ var k = s(x && x.kind); return k === 'bid_portal_submit' ? '✅ Submitted ✓' : k === 'bid_recipient' ? '✅ Approve — set “Send bid to”' : ''; }
/* the card's own page: the plan-room link, the amount, the estimate PDF (no e-mail preview — nothing is e-mailed) */
function cardView(x){
  var o = D.createElement('div'); o.id = 'gclh-card'; o.setAttribute('data-gc-keep', '1');
  o.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:16px';
  var att = arr(x && x.attachments).filter(function(a){ return a && s(a.content); })[0], m = (x && x.meta) || {};
  var tmp = D.createElement('div'); tmp.innerHTML = s(x && x.html); [].forEach.call(tmp.querySelectorAll('script,style,iframe,object,embed'), function(e){ e.remove(); }); [].forEach.call(tmp.querySelectorAll('a[href]'), function(a){ a.target = '_blank'; a.rel = 'noopener'; });
  o.innerHTML = '<div role="dialog" aria-modal="true" style="background:#fff;border-radius:14px;max-width:560px;width:100%;max-height:85vh;overflow:auto;padding:16px 18px;font:14px/1.5 system-ui,Arial;color:#1e293b;box-shadow:0 10px 30px rgba(0,0,0,.2)">'
    + '<b style="font-size:15px">' + esc(x && x.title) + '</b><div style="margin:8px 0">' + tmp.innerHTML + '</div>'
    + (s(m.roomLink) ? '<p><a href="' + esc(m.roomLink) + '" target="_blank" rel="noopener" style="font-weight:700;color:#15803d">🏁 Open ' + esc(m.room || 'the plan room') + '</a></p>' : '')
    + (att ? '<p><a download="' + esc(s(att.filename) || 'GrayCo Bid.pdf') + '" href="data:application/pdf;base64,' + esc(s(att.content)) + '" style="font-weight:700;color:#1d4ed8">📄 ' + esc(s(att.filename) || 'Estimate PDF') + '</a></p>' : '<p style="color:#64748b">No estimate PDF on this card — open the estimate in the CRM.</p>')
    + '<div style="display:flex;justify-content:flex-end;margin-top:10px"><button type="button" data-lhx style="padding:8px 14px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;cursor:pointer">Close</button></div></div>';
  o.addEventListener('click', function(ev){ if (ev.target === o || (ev.target.closest && ev.target.closest('[data-lhx]'))) o.remove(); });
  D.body.appendChild(o);
}
function wrapSay(){
  var f = W._gcApprSay; if (typeof f !== 'function' || f.__lh) return;
  var w = function(x){ var k = s(x && x.kind);
    if (k === 'bid_portal_submit') return 'Nothing is e-mailed from this card. Submit the bid on ' + (s(x.meta && x.meta.room) || 'the plan room') + ' (📄 Plan room + estimate PDF has the link and the PDF), then tap Submitted ✓ — add the confirmation # if the plan room gives one. The lead moves to Estimate Sent.';
    if (k === 'bid_recipient') return 'Put the GC’s bid e-mail in To, then approve: it becomes this bid’s “Send bid to” address. Nothing is e-mailed from this card.';
    return f.apply(this, arguments); };
  w.__lh = true; W._gcApprSay = w;
}
function wrapAppr(){
  wrapSay();
  var f = W._gcApprovalAct; if (typeof f !== 'function' || f.__lh) return;
  var w = function(id, op, extra){
    var it = op === 'approve' ? apprItem(id) : null;
    if (it && it.kind === 'bid_portal_submit') {
      var go = extra && extra.confirmation != null ? Promise.resolve({ confirmation: s(extra.confirmation) }) : confSheet(it);
      return go.then(function(x){ if (!x) return { ok: false, error: 'Not marked yet.' }; return Promise.resolve(f.call(W, id, op, Object.assign({}, extra || {}, x))).then(function(j){ if (j && j.submitted) onSubmitted(j, it); return j; }); });
    }
    return f.apply(W, arguments);
  };
  Object.keys(f).forEach(function(k){ try { w[k] = f[k]; } catch (e) {} });
  w.__lh = true; W._gcApprovalAct = w;
}

function badge(big){ return '<span class="gcl-src" data-gcl-src="grayco" title="' + NEUTRAL + '" style="display:inline-flex;align-items:center;gap:3px;padding:0 6px;border-radius:999px;background:#f1f5f9;border:1px solid #e2e8f0;color:#334155;font:600 ' + (big ? '12px' : '11px') + '/1.7 Arial;white-space:nowrap">🏷 ' + NEUTRAL + '</span>'; }

W._gcLH = { apprLabel: apprLabel, cardView: cardView, roomOnly: roomOnly, roomOnlyOf: roomOnlyOf, roomRow: roomRow, readySheet: readySheet, wrapAppr: wrapAppr, onSubmitted: onSubmitted, sees: sees, hide: hide, state: state, scrub: scrub, scrubHtml: scrubHtml, badge: badge, prefetch: prefetch, lock: lock, toField: toField, need: need, NEUTRAL: NEUTRAL, ASK: ASK,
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
