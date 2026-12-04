#!/usr/bin/env python3
"""patch PROPFIX (owner 12/4, from a proposal the CRM made out of a homeowner's estimate document) — idempotent.

  1. Contractor tax: a document the CRM READ (an upload / an e-mailed estimate, a GrayCo proposal file) adds the 3.5% MS contractor's
     tax only when the paper says it is added ("+ 3.5% MS contractor's tax", "plus tax", "tax not included", "Ms contractors tax = $…");
     otherwise the paper's amount is the total (no tax line). Estimates built in the CRM keep their own tax setting.
  2. Scope: the paper's scope-of-work wording becomes the proposal's scope (its lines kept); the client's name is never the scope; no
     wording → the scope stays empty on the customer's copy and the upload card asks staff to type it.
  3. Totals: one clean right-aligned totals block (no stacked rules); the PFOOT print rule stays.
  4. Party name by job type at render time: homeowner / direct jobs say "the Owner"; GC wording stays where GrayCo works for a GC.
  5. The portal box carries the QR codes (the customer's own portal link, else the portal home; "Review us on Google" only when the
     company has a review link) on every GrayCo proposal (patch ESTFLOW's strip, made by the base proposal too).
  6. Field view: no "📅 New appointment" tile on Home (owner: "New lead is the same thing"); ➕ New lead opens one phone sheet: name,
     phone, e-mail, address + the visit (Estimate / Site visit / Inspection / Walkthrough, day, time). A phone / e-mail already on a
     lead or job → nothing new, the visit goes on that one (said inline).
  7. 📄 Paperwork packet: the signature page is the last page of the Proposal & Contract (no separate item); the Change Order form
     and the lien notice are made again (they came out empty); every item has 👁 Open (the CRM's own viewer — no pop-up), and the
     environmental Word forms download as the real file.
Source files kept in step: tools/estflow.js, tools/portaltpl.js, tools/propterms.js, tools/docopen_tail.js.
"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(here)
P = os.path.join(root, 'index.html')
SRC = {k: os.path.join(here, k) for k in ('estflow.js', 'portaltpl.js', 'propterms.js', 'docopen_tail.js')}

E = []   # (source file or None, old, new)
def ed(src, old, new): E.append((src, old, new))

# ── 1. tax: the ESTMATH4 block ──────────────────────────────────────────────────────────────────────────────────────
ed(None, "  window._gcProposalMsInLines = msInLines;\n",
"""  window._gcProposalMsInLines = msInLines;
  /* patch PROPFIX (owner 12/4: "it should've read the 15800 as total, not added contractor tax. If it's not stated as added then we
     just include it; if it's stated it's added 3.5% then it'll show"): does a paper the CRM read say the tax is ADDED? */
  window._gcDocTaxAdded = function(text){
    var t = String(text || '').replace(/[\\u2018\\u2019`\\u00B4]/g, "'").replace(/\\s+/g, ' ');
    if (!t) return false;
    var TAX = "(?:(?:ms|mississippi)\\\\s+)?(?:contractor'?s?'?\\\\s+)?(?:sales\\\\s+)?tax(?:es)?";
    if (new RegExp('\\\\b' + TAX + '\\\\s*(?:\\\\(?\\\\d+(?:\\\\.\\\\d+)?\\\\s*%\\\\)?\\\\s*)?(?:is\\\\s+|are\\\\s+)?(?:not included|excluded|not in(?:cluded in)? (?:the |this )?(?:price|total|amount))', 'i').test(t)) return true;
    if (new RegExp('(?:does not|doesn\\'t|do not) include (?:the |any )?(?:\\\\d+(?:\\\\.\\\\d+)?\\\\s*%\\\\s*)?' + TAX, 'i').test(t)) return true;
    if (new RegExp('(?:\\\\+|\\\\bplus\\\\b|\\\\badd(?:ed|s)?\\\\b|\\\\bextra\\\\b|\\\\badditional\\\\b)\\\\s*(?:an?\\\\s+|the\\\\s+)?(?:\\\\(?\\\\d+(?:\\\\.\\\\d+)?\\\\s*%\\\\)?\\\\s*)?' + TAX + '\\\\b', 'i').test(t)) return true;
    if (new RegExp(TAX + '\\\\s*(?:\\\\(?\\\\d+(?:\\\\.\\\\d+)?\\\\s*%\\\\)?\\\\s*)?(?:is\\\\s+|will be\\\\s+|to be\\\\s+)?(?:added|extra|additional)\\\\b', 'i').test(t)) return true;
    if (/contractors?'?s?'?\\s+tax\\s*(?:\\(\\s*\\d+(?:\\.\\d+)?\\s*%\\s*\\))?\\s*[=:]\\s*\\$?\\s*[\\d,]+/i.test(t) || /total with (?:the )?(?:ms |mississippi )?contractors?'?s?'? tax/i.test(t)) return true;
    return false;
  };
  /* patch PROPFIX (owner 12/4: "it says GC or owner needs"): the party name by job type, at render time. GC wording stays where GrayCo
     works for a general contractor (a commercial job, a bid, a GC customer / a GC named on the job); everyone else is "the Owner"
     (the job-type templates' own homeowner wording — patch PORTALTPL). The stored notes / exclusions are not changed. */
  window._gcIsGcJob = function(est){
    est = est || {};
    if (est.partyGc === true) return true; if (est.partyGc === false) return false;
    var T = window._gcEstTpl, p = null;
    try { p = T && T.jobOfEst ? T.jobOfEst(est) : null; } catch (e) {}
    if (est.isCommercial === true || (p && (p.isCommercial === true || p.commercial === true))) return true;
    if (String(est.bidId || '') || /\\bbid\\b/i.test(String(est.source || ''))) return true;
    try { if (T && T.kindOf && T.kindOf(p, est) === 'commercial') return true; } catch (e) {}
    try { if (T && T.comRole) { var r = T.comRole(p, est); if (r && r.sure && r.role === 'sub' && r.why !== 'bid role') return true; } } catch (e) {}
    return /commercial|tenant|build-?out|government|\\bbid\\b/i.test(String(est.jobType || '') + ' ' + String((p && (p.type || p.jobType)) || ''));
  };
  window._gcPartyWords = function(html, est){
    html = String(html || ''); if (!html || window._gcIsGcJob(est)) return html;
    return html.replace(/\\(GrayCo Construction Services, LLC &(amp;)? GC\\/Ownership\\)/g, '(GrayCo Construction Services, LLC &amp; the Owner)')
      .replace(/a representative of GC\\/Ownership/g, 'the Owner').replace(/GC\\/Ownership/g, 'the Owner').replace(/the GC\\/owner/gi, 'the Owner').replace(/GC\\/owner\\b/gi, 'the Owner');
  };
""")
ed(None, "    var inl = msInLines(est), ms = inl || isMS(est);\n",
"""    /* patch PROPFIX: a paper the CRM read — its amount is the total, the 3.5% its own line only when the paper says it is added */
    if(est.msTaxIncluded === true) return { ms: false, inLines: false, tax: 0, included: 0, grand: subtotal, rate: rate, docIncluded: true };
    if(est.msTaxAdded === true) return { ms: true, inLines: false, tax: subtotal * rate, included: 0, grand: subtotal * (1 + rate), rate: rate };
    var inl = msInLines(est), ms = inl || isMS(est);
""")
# ── 3. the totals block ──
ed(None, "      +'.total{font-weight:700;font-size:12pt;margin:14px 0 10px;padding:8px 0;border-top:1.5px solid #111;overflow:hidden}'\n",
"      +'.total{margin:16px 0 12px;text-align:right;break-inside:avoid;page-break-inside:avoid}.total .trow{font-weight:700;font-size:12pt;margin:3px 0}.total .trow.tax{font-weight:400;font-size:11pt}.total .trow.inc{font-weight:400;font-size:10.5pt}'   /* patch PROPFIX: one clean right-aligned totals block, no rules */\n")
ed(None, """      + '<div class="total">The total amount of this Proposal is: $'+money(subtotal)+'</div>'
      + (ms && msTax ? ('<div class="total" style="font-size:11.5pt">Ms contractors tax (3.5%) = $'+money(msTax)+'</div>'
             +'<div class="total">Total with contractors tax = $'+money(grand)+'</div>')
        : ms && _msx.inLines ? ('<div style="font-size:10.5pt;margin:-6px 0 12px">Includes the Mississippi contractor\\u2019s tax (3.5%): $'+money(_msx.included)+'</div>') : '')
""", """      + '<div class="total" data-gc-totals="1"><div class="trow">The total amount of this Proposal is: $'+money(subtotal)+'</div>'   /* patch PROPFIX */
      + (ms && msTax ? ('<div class="trow tax">Ms contractors tax (3.5%) = $'+money(msTax)+'</div>'
             +'<div class="trow">Total with contractors tax = $'+money(grand)+'</div>')
        : ms && _msx.inLines ? ('<div class="trow inc">Includes the Mississippi contractor\\u2019s tax (3.5%): $'+money(_msx.included)+'</div>') : '')
      + '</div>'
""")
# ── 4 + 5. party words and the portal QR strip on the base proposal ──
ed(None, """      + '<div class="pfoot">GrayCo Construction Services, LLC | '+esc(proj)+'</div>'
      + '</body></html>';
    return html;
  };
""", """      + '<div class="pfoot">GrayCo Construction Services, LLC | '+esc(proj)+'</div>'
      + '</body></html>';
    try { if (window._gcPartyWords) html = window._gcPartyWords(html, est); } catch (e) {}   /* patch PROPFIX: "the Owner" on a homeowner job */
    try { if (window._gcEstTpl && window._gcEstTpl.portalOnto) html = window._gcEstTpl.portalOnto(html, est); } catch (e) {}   /* patch PROPFIX: the portal + Google review QR codes on every proposal */
    return html;
  };
""")
# ── the MS check never adds the tax to a paper the CRM read ──
ed(None, "    if(e._msTaxApplied===true) return true;\n",
"    if(e._msTaxApplied===true) return true;\n    if(e.msTaxIncluded===true || e.msTaxAdded===true) return true;   /* patch PROPFIX: a paper the CRM read decides it */\n")
# ── the GrayCo proposal-file reader ──
ed(None, "    if(/\\bMS\\b|mississippi/i.test(text)) out.isMS=true;\n",
"    if(/\\bMS\\b|mississippi/i.test(text)) out.isMS=true;\n    out.taxAdded = !!(out.msTax > 0 || (window._gcDocTaxAdded && window._gcDocTaxAdded(text)));   /* patch PROPFIX */\n")
ed(None, "        source:'uploaded-doc', _msTaxApplied: parsed.isMS\n",
"        source:'uploaded-doc', _msTaxApplied: !!(parsed.isMS && parsed.taxAdded), msTaxAdded: !!parsed.taxAdded, msTaxIncluded: !parsed.taxAdded   /* patch PROPFIX */\n")

# ── 1 + 2. the estimate reader (ESTIN) ──
ed(None, "function readEstimate(text, rows){\n",
"""/* patch PROPFIX (owner 12/4: "it should also read the scope of work wording and transfer it too"): the paper's own scope wording, its
   lines kept — from a "Scope of work" / "Description" heading to the price / terms; never the customer's name, address, phone or e-mail */
var SCOPE_HEAD = /^(?:scope(?: of (?:the )?work)?(?: and pricing)?|description(?: of (?:the )?work)?|work (?:to be )?(?:performed|description)|project (?:description|scope)|proposed (?:work|scope)|we (?:hereby )?propose(?: to furnish[^:]*)?|specifications?)\\s*[:\\-\\u2013]?\\s*(.*)$/i;
var SCOPE_STOP = /^(?:(?:grand |estimate |proposal |contract |project |job |sub ?-?)?total\\b|the total amount|price\\b|amount\\b|payment|terms\\b|exclusions?\\b|inclusions?\\b|notes?\\s*:|warranty|acceptance|accepted\\b|signature|customer signature|authorized|this proposal|respectfully|thank you|sincerely|deposit|balance|sales tax|tax\\b|ms contractors|subtotal)/i;
function scopeTextOf(text, f){
  var L = String(text || '').replace(/\\r/g, '').split('\\n').map(function(x){ return s(x).replace(/\\s+/g, ' '); });
  var who = [f && f.customer, f && f.address, f && f.email, f && f.phone, f && f.project].map(low).filter(function(x){ return x && x.length > 3; });
  var bad = function(ln){
    var l = low(ln); if (!l || l.length < 3) return true;
    if (who.some(function(w){ return l === w || l.replace(/[^a-z0-9]+/g, '') === w.replace(/[^a-z0-9]+/g, ''); })) return true;
    if (/^(customer|client|name|owner|homeowner|address|location|phone|email|e-mail|date|project|job|estimate|invoice|po|prepared|bill|sold|insured|attn|re)\\b[^:]{0,20}:/i.test(ln)) return true;
    if (/@|www\\.|https?:|\\(\\d{3}\\)\\s*\\d{3}|\\b\\d{3}[.\\-]\\d{3}[.\\-]\\d{4}\\b|license|tin\\s*#|^page \\d/i.test(ln)) return true;
    return /^\\$?\\s*[\\d,]+(\\.\\d{2})?$/.test(ln);
  };
  var clean = function(ln){ return ln.replace(/^\\s*(?:[-\\u2022*\\u25AA\\u25CF]|\\d{1,2}[.)])\\s*/, '').replace(/\\s*[\\-\\u2013=:.]{0,3}\\s*\\$\\s*[\\d,]+(?:\\.\\d{2})?\\s*$/, '').trim(); };
  var out = [], on = false;
  for (var i = 0; i < L.length && out.length < 40; i++) {
    var ln = L[i]; if (!ln) continue;
    var h = SCOPE_HEAD.exec(ln);
    if (!on) { if (h) { on = true; var rest = clean(h[1] || ''); if (rest && !bad(rest)) out.push(rest); } continue; }
    if (SCOPE_STOP.test(ln)) break;
    var c = clean(ln); if (c && !bad(c)) out.push(c);
  }
  return out.join('\\n').slice(0, 4000);
}
function readEstimate(text, rows){
""")
ed(None, "  return { lines: lines, sum: sum, total: stated || sum, conf: conf, why: why, f: f, isMS: !!(g && g.isMS && pick === gp) };\n",
"  return { lines: lines, sum: sum, total: stated || sum, conf: conf, why: why, f: f, isMS: !!(g && g.isMS && pick === gp),\n    scopeText: scopeTextOf(text, f), taxAdded: !!(W._gcDocTaxAdded && W._gcDocTaxAdded(text)) };   /* patch PROPFIX */\n")
ed(None, "  if (!est.pid && !est.leadId) est.estinReview = true, est.estinWhy = (est.estinWhy ? est.estinWhy + ' · ' : '') + 'No job or lead matched';\n",
"""  if (!est.pid && !est.leadId) est.estinReview = true, est.estinWhy = (est.estinWhy ? est.estinWhy + ' · ' : '') + 'No job or lead matched';
  /* patch PROPFIX: the paper's scope wording; the 3.5% only when the paper says it is added (else its amount is the total) */
  est.scopeText = s(rd.scopeText);
  if (rd.taxAdded) est.msTaxAdded = true; else est.msTaxIncluded = true;
  if (!lines.length && !est.scopeText) est.scopeMissing = true, est.estinWhy = (est.estinWhy ? est.estinWhy + ' · ' : '') + 'No scope wording could be read — type the scope before it goes out';
""")
ed(None, "  if (!l.length && tot > 0) l = [{ desc: s(e.scopeNotes || e.description || e.name) || 'Scope of work', cat: 'Scope of work', qty: 1, charge: tot }];\n",
"  if (!l.length && tot > 0) l = scopeRows(e, tot);   /* patch PROPFIX: the paper's scope wording — never the customer's name */\n")
ed(None, "function sellLines(e){\n",
"""/* patch PROPFIX: an estimate with a total but no priced lines — the scope wording it carries, one bullet a line (the total on the first);
   none → "Scope of work" with no bullet (staff type it); the customer's / job's name is never the scope */
function scopeRows(e, tot){
  var who = [e && e.client, e && e.name, e && e.customer, e && e.gc, e && e.address].map(low).filter(Boolean);
  var rows = s((e && (e.scopeText || e.scopeNotes || e.description)) || '').split(/\\n+/).map(s).filter(function(x){ return x && who.indexOf(low(x)) < 0; });
  if (!rows.length) return [{ desc: '', cat: 'Scope of work', qty: 1, charge: tot, scopeMissing: true }];
  return rows.slice(0, 40).map(function(x, i){ return { desc: x, cat: 'Scope of work', qty: 1, charge: i ? 0 : tot }; });
}
function sellLines(e){
""")
ed(None, "function scopeWords(e){\n  var sc = e.scope && typeof e.scope === 'object' ? e.scope : {}, out = [];\n  var t = s(e.scopeNotes || e.description || sc.text); if (t) out.push({ l: 'Scope: ' + t.slice(0, 135) });\n",
"function scopeWords(e){\n  var sc = e.scope && typeof e.scope === 'object' ? e.scope : {}, out = [];\n  var t = s(e.scopeNotes || e.description || sc.text || s(e.scopeText).replace(/\\n+/g, '; ')); if (t) out.push({ l: 'Scope: ' + t.slice(0, 135) });   /* patch PROPFIX: the read scope */\n")
# the upload card: the scope, editable (a clear note when none could be read — staff only)
ed(None, "    '<div class=\"gces-note\">Total ' + esc(money(rd.total)) + (rd.conf === 'low' ? ' — check the lines before accepting.' : '') + '</div>' +\n",
"""    '<div class="gces-note">Total ' + esc(money(rd.total)) + (rd.conf === 'low' ? ' — check the lines before accepting.' : '') + (rd.taxAdded ? ' · the paper adds the 3.5% contractor\\'s tax — it shows as its own line' : ' · tax included in this total (the paper does not add it)') + '</div>' +
    '<label class="gces-lbl">Scope of work (goes on the proposal)</label>' + (s(rd.scopeText) || rd.lines.length ? '' : '<div class="gces-err" data-es-noscope>⚠️ No scope wording could be read from the paper — type the scope here before it goes out.</div>') +
    '<textarea class="gces-in" data-es="scope" rows="4" style="font-size:16px" placeholder="One item per line">' + esc(rd.scopeText) + '</textarea>' +   /* patch PROPFIX */
""")
ed(None, "  rd.sum = r2(rd.lines.reduce(function(a, x){ return a + num(x.charge); }, 0)); rd.total = rd.sum || rd.total;\n",
"  rd.sum = r2(rd.lines.reduce(function(a, x){ return a + num(x.charge); }, 0)); rd.total = rd.sum || rd.total;\n  var sc0 = OV && OV.querySelector('[data-es=\"scope\"]'); if (sc0) rd.scopeText = s(sc0.value);   /* patch PROPFIX */\n")

# ── propterms: a paper the CRM read (status "sent" from the reader) is not a proposal the CRM already sent ──
ed('propterms.js', "  if (!e || e.propTerms || (e.payTerms && e.payTerms._fe)) return false;\n  return !!(s(e.sentAt)",
"  if (!e || e.propTerms || (e.payTerms && e.payTerms._fe)) return false;\n  if (/upload|email/i.test(s(e.source)) && /^sent/i.test(s(e.status)) && !(s(e.sentAt) || s(e._sentAt) || s(e.pdfAt) || s(e.pdfDocId))) return false;   /* patch PROPFIX: the reader's \"sent\" is the paper's, not a CRM proposal */\n  return !!(s(e.sentAt)")

# ── portaltpl: the standard strip marked (a template's own portal section replaces it — one strip); party words on every path ──
ed('portaltpl.js', "  var at = html.indexOf('<div class=\"sig\">'); if (at < 0) at = html.search(/<\\/body>/i);\n  return at < 0 ? html + sec : html.slice(0, at) + sec + html.slice(at);\n}\nfunction wrap(html, e, id){\n",
"  sec = '<!--gc-std-portal-->' + sec + '<!--/gc-std-portal-->';   /* patch PROPFIX */\n  var at = html.indexOf('<div class=\"sig\">'); if (at < 0) at = html.search(/<\\/body>/i);\n  return at < 0 ? html + sec : html.slice(0, at) + sec + html.slice(at);\n}\n/* patch PROPFIX: the party name by job type on every path (a template's notes come back with the GC wording) */\nfunction wrap(html, e, id){ var h = wrap0(html, e, id); try { if (W._gcPartyWords) h = W._gcPartyWords(h, e || {}); } catch (x) { warn(x); } return h; }\nfunction wrap0(html, e, id){\n")
ed('portaltpl.js', "  var add = (t.portal && t.portal.on !== false ? clauseHtml(t) : '') + (t.team !== false ? teamHtml(e, p) : '') + (t.portal && t.portal.on !== false ? portalHtml(t, e, p, url) : '');\n",
"  var add = (t.portal && t.portal.on !== false ? clauseHtml(t) : '') + (t.team !== false ? teamHtml(e, p) : '') + (t.portal && t.portal.on !== false ? portalHtml(t, e, p, url) : '');\n  if (t.portal && t.portal.on !== false) html = html.replace(/<!--gc-std-portal-->[\\s\\S]*?<!--\\/gc-std-portal-->/, '');   /* patch PROPFIX: the base proposal's standard strip → this template's own */\n")

# ── the bid proposal (to a GC) keeps the GC wording ──
ed(None, "function proposalHtml(est, b){\n  var e = priced(est, b), h = '';\n",
"function proposalHtml(est, b){\n  var e = priced(est, b), h = ''; e.partyGc = true;   /* patch PROPFIX: a bid goes to a general contractor */\n")

# ── 7. the 📄 Paperwork packet (estflow.js) ──
ed('estflow.js', "    { id: 'sigpage', name: 'Signature page', make: function(){ return sigPage(e, p); }, sign: true },\n    { id: 'co', name: 'Change Order form', make: function(){ return libDoc('gcb_change_order')(e, p); } },   /* patch FIELDPASTE: with its job (it was made without one → always empty) */\n",
"    { id: 'co', name: 'Change Order form', make: function(){ return libDoc('gcb_change_order')(e, p); } },   /* patch FIELDPASTE: with its job (it was made without one → always empty) */   /* patch PROPFIX: no separate signature page — it is the contract's last page */\n")   # patch PROPFIX: the signature page is the contract's last page (below), not its own paper
ed('estflow.js', "    { id: 'proposal', name: (W._gcEstTpl && W._gcEstTpl.forEst(e) ? 'Proposal & Contract' : 'Proposal') + ' — ' + tplName(e), make: function(){ return proposal(e, p); }, sign: true },\n",
"    { id: 'proposal', name: (W._gcEstTpl && W._gcEstTpl.forEst(e) ? 'Proposal & Contract' : 'Proposal') + ' — ' + tplName(e), make: function(){ return withSigPage(e, p); }, sign: true },   /* patch PROPFIX: the signature page is its last page */\n")
ed('estflow.js', "function libDoc(id){",
"""/* patch PROPFIX (owner 12/4: "why are these separate — signature page needs to be on the contract"): the Proposal & Contract with its
   signature page as its own LAST page — the same acceptance + signature block (moved, not copied; no new words) under "SIGNATURE PAGE" */
function withSigPage(e, p){
  var h = proposal(e, p); if (!h) return '';
  var at = h.indexOf('<div class="sig">'); if (at < 0) return h;
  var acc = h.lastIndexOf('<div data-gc-cancel-accept', at); if (acc >= 0 && at - acc < 4000) at = acc;
  var end = h.search(/<div[^>]+data-gc-cancel-notice|<div class="pfoot"|<\\/body>/i); if (end <= at) end = h.search(/<\\/body>/i); if (end <= at) end = h.length;
  var ref = '<div style="font-size:10pt;margin:0 0 10px;line-height:1.5"><b>' + esc(e.name || 'Estimate') + '</b> · ' + esc(p.autoPO || p.po || '') + '<br>' + esc(p.client || e.client || '') + ' · ' + esc(p.address || e.address || '') + '<br>' + esc(money(totalOf(e))) + '</div>';
  return h.slice(0, at) + '<div data-gcef-sigpage="1" style="page-break-before:always;break-before:page"><div class="ptitle">SIGNATURE PAGE</div>' + ref + h.slice(at, end) + '</div>' + h.slice(end);
}
function libDoc(id){""")
# (the lien notice capture of _gcOpenDocHTML is on main already — patch FIELDPASTE)
ed('estflow.js', "      k.docs.map(function(d){ return '<div class=\"gcef-row\" data-gcef-doc=\"' + esc(d.id) + '\"><b>' + esc(d.name) + '</b><button",
"      k.docs.map(function(d){ return '<div class=\"gcef-row\" data-gcef-doc=\"' + esc(d.id) + '\"><b>' + esc(d.name) + '</b><button type=\"button\" class=\"gcef-b pri\" data-gcef-a=\"open\" data-gcef-id=\"' + esc(d.id) + '\" aria-label=\"Open ' + esc(d.name) + '\">👁 Open</button><button")
ed('estflow.js', "  if (a === 'dl' || a === 'pr') { b.disabled = true; make(pid, id)",
"""  /* patch PROPFIX (owner 12/4: "I also need to just open these forms here, not only download" · "Change order form didn't download"):
     👁 Open — the paper in the CRM's own viewer (a full-screen page with ‹ Back, ⬇ Download, 📤 Share, 🖨 Print — no pop-up; on an iPhone
     the way to see it); a form that is a file (the environmental Word forms) opens and downloads as that file */
  if (a === 'open') { b.disabled = true; openDoc(pid, k, d).then(function(ok){ b.disabled = false; if (!ok) flash(h, 'That paper could not be opened on this computer.'); }); return; }
  if (a === 'dl' && d && d.href) { b.disabled = true; fileDl(d).then(function(ok){ b.disabled = false; if (!ok) flash(h, 'That form could not be downloaded — use 👁 Open.'); }); return; }
  if (a === 'dl' || a === 'pr') { b.disabled = true; make(pid, id)""")
ed('estflow.js', "function flash(h, t){",
"""function hrefAbs(u){ try { return new URL(u, location.href).href; } catch (x) { return s(u); } }
function baseName(u){ return decodeURIComponent(s(u).split('?')[0].split('/').pop() || 'Form'); }
function openDoc(pid, k, d){
  if (!d) return Promise.resolve(false);
  var V = W._gcViewer;
  if (d.href) { if (!V) return Promise.resolve(false); V.open({ data: hrefAbs(d.href), name: baseName(d.href) }); S.last = 'open ' + d.id; return Promise.resolve(true); }
  return make(pid, d.id).then(function(html){
    if (!html) return false;
    if (V) V.open({ html: html, name: fileName(k, d.name) }); else print(html, d.name);
    S.last = 'open ' + d.id; return true;
  });
}
function fileDl(d){
  return W.fetch(hrefAbs(d.href), { cache: 'no-store' }).then(function(r){ if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); }).then(function(bl){
    var u = URL.createObjectURL(bl), a = D.createElement('a'); a.href = u; a.download = baseName(d.href); a.setAttribute('data-gcef-dl', a.download); D.body.appendChild(a); a.click();
    later(function(){ try { URL.revokeObjectURL(u); a.remove(); } catch (x) {} }, 4000); S.last = 'download ' + a.download; return true;
  }).then(null, function(x){ warn(x); return false; });
}
function flash(h, t){""")
ed('estflow.js', "W._gcEstFlow = { packet: packet, make: make, makeAll: makeAll,", "W._gcEstFlow = { packet: packet, make: make, makeAll: makeAll, open: function(pid, id){ var k = packet(pid); return k ? openDoc(pid, k, k.docs.filter(function(x){ return x.id === id; })[0]) : Promise.resolve(false); },   /* patch PROPFIX */")

# ── D. the viewer: a Word file reads as text when the Word previewer cannot load ──
ed('docopen_tail.js', "      if (!m) { msg('A Word file — the preview could not load here.<br><br>Use ⬇️ Download or 📤 Share to open it.'); return; }\n",
"""      if (!m) {   /* patch PROPFIX: the CRM's own Word reader — the words, a paragraph a line */
        if (typeof W._gcDocxText !== 'function') { msg('A Word file — the preview could not load here.<br><br>Use ⬇️ Download or 📤 Share to open it.'); return; }
        return blob.arrayBuffer().then(function(ab){ return W._gcDocxText(new Uint8Array(ab)); }).then(function(t){
          t = s(t); if (!t) { msg('A Word file — the preview could not load here.<br><br>Use ⬇️ Download or 📤 Share to open it.'); return; }
          var fr = D.createElement('iframe'); fr.className = 'gv-page'; fr.title = name; fr.setAttribute('sandbox', 'allow-same-origin'); fr.setAttribute('data-gv-docx-text', '1');
          body.innerHTML = ''; body.appendChild(fr);
          fr.srcdoc = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:15px/1.55 Georgia,serif;color:#14202e;background:#fff;padding:18px;margin:0;overflow-wrap:anywhere}p{margin:0 0 8px}</style>' + t.split(/\\n/).map(function(x){ return x.trim() ? '<p>' + esc(x) + '</p>' : ''; }).join('');
        }, function(){ msg('A Word file — this one cannot be previewed.<br><br>Use ⬇️ Download or 📤 Share to open it.'); });
      }
""")

# ── 6. field view (owner 12/4, final): "new lead button off grayco field view buttons, pms dont need it, appointments are new leads" —
#    📅 New appointment stays; ➕ New lead leaves the PM's Home; the appointment sheet's "＋ A new customer…" takes name / phone / e-mail /
#    address and saving makes the lead, the customer and the appointment in one step (an existing one is offered — never a second) ──
ed(None, "  h += '<div class=\"gc-pmf-q\">' + QUICK.map(function(q){\n",
"  h += '<div class=\"gc-pmf-q\">' + QUICK.filter(function(q){ return q[0] !== 'lead'; }).map(function(q){   /* patch PROPFIX (owner 12/4): no ➕ New lead on the field Home — 📅 New appointment makes the lead */\n")
ed(None, r"""<input data-f="caddr" placeholder="Address" value="' + esc(it.address) + '"><div class="gc-pmf-hint">A new customer becomes your lead (the same as the Schedule screen).</div></div>';""",
r"""<input data-f="cemail" type="email" inputmode="email" autocomplete="email" placeholder="E-mail" value="' + esc(it.email) + '"><input data-f="caddr" placeholder="Address" value="' + esc(it.address) + '"><div class="gc-pmf-hint" data-f="cmatch" role="status" hidden></div><div class="gc-pmf-hint">A new customer becomes your lead and a customer in the CRM, with this appointment on your schedule.</div></div>';   /* patch PROPFIX */""")
ed(None, "  o.__pmf = { kind: kind, x: x, grp: grp };\n",
"  o.__pmf = { kind: kind, x: x, grp: grp };\n  if (kind === 'appt') pflWire(o);   /* patch PROPFIX: a new customer already in the CRM is offered */\n")
ed(None, "    var rec = apptRec(af, x, base, me, at, all); if (w === 'new') cust = rec;",
r"""    var rec = apptRec(af, x, base, me, at, all);
    if (w === 'new' && !x) {   /* patch PROPFIX: the new customer → a lead + a customer, the appointment on the lead (not a job) */
      var mm = pflMatch(af.cphone, val(o, 'cemail'), af.caddr);
      if (mm) { pflShow(o, mm); return err(o, pflSay(mm) + ' Tap “Use this one” — no second lead is made.'); }
      var nl = pflNewLead({ name: af.cname, phone: af.cphone, email: val(o, 'cemail'), addr: af.caddr, ak: rec.apptKind, date: date, time: time, notes: notes, sched: rec.id }, me, at);
      rec.leadId = nl.id; rec.pid = ''; if (val(o, 'cemail')) rec.email = val(o, 'cemail'); o.setAttribute('data-pfl-lead', nl.id);
    } else if (w === 'new') cust = rec;""")
ed(None, "function quick(a, b){\n",
r"""/* patch PROPFIX: 📅 New appointment → "＋ A new customer…": is this phone / e-mail / address already a lead or a job? (offered, never doubled) */
function pflDigits(v){ var d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function pflStreet(a){ var m = /^\s*(\d{1,6})\s+([A-Za-z]+)/.exec(s(a)); return m ? (m[1] + ' ' + m[2]).toLowerCase() : ''; }
function pflLeads(){ var l = []; try { l = typeof W._gcLaLeads === 'function' ? arr(W._gcLaLeads()) : []; } catch (e) {} var c = arr(C().leads); return c.length > l.length ? c : l; }
function pflMatch(phone, email, addr){
  var ph = pflDigits(phone), em = low(email), st = pflStreet(addr); if (ph.length !== 10) ph = ''; if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) em = '';
  if (!ph && !em && !st) return null;
  var LP = ['phone', 'clientPhone', 'contactPhone', 'cell'], LE = ['email', 'clientEmail', 'contactEmail'], LA = ['address', 'jobAddress', 'siteAddress'];
  var why = function(r){ if (ph && LP.some(function(k){ return pflDigits(r[k]) === ph; })) return 'phone'; if (em && LE.some(function(k){ return low(r[k]) === em; })) return 'e-mail'; if (st && LA.some(function(k){ return pflStreet(r[k]) === st; })) return 'address'; return ''; };
  var l = pflLeads().filter(function(x){ return x && x.deleted !== true && !x.converted && !/^(lost|dead|junk|declined|archived)$/i.test(s(x.stage || x.status)) && why(x); })[0];
  if (l) return { kind: 'lead', rec: l, name: s(l.client || l.contactName || l.contact || l.name) || 'a lead', why: why(l) };
  var p = arr(C().projects).filter(function(x){ return x && x.deleted !== true && !/^(lost|cancell?ed|dead|declined)$/i.test(s(x.status)) && why(x); })[0];
  if (p) return { kind: 'job', rec: p, name: s(p.name || p.client) || 'a job', why: why(p) };
  return null;
}
function pflSay(m){ return 'Already in the CRM: the ' + (m.kind === 'job' ? 'job' : 'lead') + ' “' + m.name + '” has this ' + m.why + '.'; }
function pflShow(o, m){
  var el = o.querySelector('[data-f="cmatch"]'); if (!el) return;
  el.hidden = !m; el.innerHTML = m ? esc(pflSay(m)) + ' <button type="button" class="gc-pmf-back" data-pfl-use="' + (m.kind === 'job' ? 'j:' : 'l:') + esc(s(m.rec.id)) + '" style="margin-top:6px">Use this one</button>' : '';
}
function pflWire(o){
  var hint = function(){ if (val(o, 'with') !== 'new') return; pflShow(o, pflMatch(val(o, 'cphone'), val(o, 'cemail'), val(o, 'caddr'))); };
  o.addEventListener('input', function(e){ var f = e.target && e.target.getAttribute && e.target.getAttribute('data-f'); if (f === 'cphone' || f === 'cemail' || f === 'caddr') hint(); });
  o.addEventListener('click', function(e){
    var b = e.target.closest && e.target.closest('[data-pfl-use]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    var v = b.getAttribute('data-pfl-use'), sel = o.querySelector('[data-f="with"]'); if (!sel) return;
    if (!Array.prototype.some.call(sel.options, function(x){ return x.value === v; })) { var m = pflMatch(val(o, 'cphone'), val(o, 'cemail'), val(o, 'caddr')); var op = D.createElement('option'); op.value = v; op.textContent = m ? m.name : v; sel.insertBefore(op, sel.lastElementChild); }
    sel.value = v; var nc = o.querySelector('[data-f="newc"]'); if (nc) nc.hidden = true; var er = o.querySelector('[data-f="err"]'); if (er) er.textContent = '';
  });
}
/* the lead (assigned to the person) and the customer — saved the way the CRM saves its own lists; a list this phone never loaded is not written over */
function pflNewLead(f, me, at){
  var lead = { id: uid('LFLD_'), name: f.name || f.addr || f.phone, client: f.name, contact: f.name, contactName: f.name, phone: f.phone, email: f.email, address: f.addr, source: 'GrayCo Field', leadSource: 'Staff',
    stage: 'Site Visit', status: 'new', priority: 'Medium', pm: me, assignedTo: me, assignedBy: me, addedBy: me, createdBy: me, created: today(), createdAt: at, updatedAt: at, notes: f.notes || '',
    apptDate: f.date, apptTime: f.time, apptKind: low(f.ak), apptSetAt: at, apptBy: me, apptSchedId: f.sched || '' };
  var ph = pflDigits(f.phone), em = low(f.email), cust = null;
  try { var CL = arr(C().customers); cust = CL.filter(function(c){ return c && ((ph.length === 10 && pflDigits(c.phone || c.cell) === ph) || (em && low(c.email) === em)); })[0] || null; } catch (e) {}
  if (!cust && s(f.name)) { cust = { id: uid('CFLD_'), name: f.name, phone: f.phone, email: f.email, address: f.addr, source: 'GrayCo Field', createdBy: me, createdAt: at, updatedAt: at, leadId: lead.id }; cust._new = true; }
  if (cust) lead.customerId = s(cust.id);
  try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow('lead'); } catch (e) {}
  var put = function(key, setter, rec){
    var had = 0;
    try { if (typeof W[setter] === 'function') W[setter](function(prev){ prev = arr(prev); had = prev.length; return prev.some(function(x){ return x && x.id === rec.id; }) ? prev : prev.concat([rec]); }); } catch (e) { warn(e); }
    try { if (W._crm && Array.isArray(W._crm[key]) && !W._crm[key].some(function(x){ return x && x.id === rec.id; })) W._crm[key] = W._crm[key].concat([rec]); } catch (e) {}
    later(function(){ try { if (typeof W[setter] === 'function') W[setter](function(prev){ var n = arr(prev); if (had > 0 && n.length > had && n.some(function(x){ return x && x.id === rec.id; })) { if (W.idbSet) W.idbSet(key, n); if (W._supaUpsert) W._supaUpsert(key, n); } return prev; }); if (typeof W._gcSyncDirty === 'function') W._gcSyncDirty([key]); } catch (e) { warn(e); } }, 400);
  };
  put('leads', '_setLeads', lead);
  if (cust && cust._new) { delete cust._new; put('customers', '_setCustomers', cust); }
  return lead;
}
function quick(a, b){
""")
ed(None, "  saveSched: saveSched, canEditRec: canEdit, addAppt: addAppt,",
"  saveSched: saveSched, canEditRec: canEdit, addAppt: addAppt, leadMatch: pflMatch,   /* patch PROPFIX */")

# ── fixes after the first test run ──
# a paper's "Total: $15,800.00 + 3.5% MS contractor's tax" is its total (the tax is added on top)
ed(None, "    if (tm) { out.stated = num(tm[1]); return; }\n",
"""    if (tm) { out.stated = num(tm[1]); return; }
    var tq = /^(?:grand |estimate |proposal |contract |project |job )?total(?: amount| price| cost)?\\s*[:=\\-]?\\s*\\$?\\s*([\\d,]+\\.\\d{2})\\s*(?:\\+|plus)\\s*(?:\\d+(?:\\.\\d+)?\\s*%\\s*)?(?:(?:ms|mississippi)\\s+)?(?:contractor'?s?'?\\s+)?(?:sales\\s+)?tax\\b.*$/i.exec(ln.replace(/[\\u2018\\u2019]/g, "'"));   /* patch PROPFIX */
    if (tq) { if (!out.stated) out.stated = num(tq[1]); return; }
""")
# a scope line with no wording yet is a heading only — never "[object Object]"
ed(None, "var d = String((r && r.desc) || r || '')",
"var d = String((r && typeof r === 'object' ? r.desc : r) || '')")

# ── payment terms: the GrayCo default (admin, starts Net 30) · each person's own default · per document (owner 12/4) ──
PT = 'propterms.js'
ed(PT, "payDefault: payKey(sv.payDefault) ? s(sv.payDefault) : 'net15', payTpl: payTpl,",
       "payDefault: payKey(sv.payDefault) ? s(sv.payDefault) : 'net30', payTpl: payTpl,   /* patch PROPFIX (owner 12/4): the GrayCo default starts at Net 30 — an admin sets it (⚙ Rules) */")
ed(PT, r"""  if (pt && (pt._fe || pt.by === 'person')) { var d = pt.key === 'custom' ? Math.max(0, Math.round(num(pt.days))) : (payKey(pt.key) || [0, 0, 15])[2]; return { key: pt.key, days: d, label: payLabel(pt.key, d), person: true }; }
  var k = R.payTpl[key] || R.payDefault, P = payKey(k) || payKey('net15');
  return { key: P[0], days: P[2], label: P[1], person: false };""",
r"""  if (pt && (pt._fe || pt.by === 'person')) { var d = pt.key === 'custom' ? Math.max(0, Math.round(num(pt.days))) : (payKey(pt.key) || [0, 0, 15])[2]; return { key: pt.key, days: d, label: payLabel(pt.key, d), person: true, final: pt.final === 'completion' ? 'completion' : '', by: s(pt.by) }; }
  var k = R.payTpl[key] || R.payDefault, P = payKey(k) || payKey('net30');
  return { key: P[0], days: P[2], label: P[1], person: false, final: '' };""")
ed(PT, r"""  var sentence = d ? 'If Project is accepted our payment terms are a ' + P.label + ' Payment schedule.' : 'If Project is accepted our payment terms are: due on receipt.';""",
r"""  var sentence = d ? 'If Project is accepted our payment terms are a ' + P.label + ' Payment schedule.' : 'If Project is accepted our payment terms are: due on receipt.';
  if (P.final === 'completion') sentence += ' Final payment is due on completion.';   /* patch PROPFIX: a person's terms — the words only */""")
# the job carries "final payment on completion" → that draw's invoice is due the day it is made
ed(PT, r"""p.payTermsFrom = s(est.id); p.payTermsAt = p.payTermsAt && p.payTermsFrom === s(est.id) ? p.payTermsAt : now; }""",
r"""p.payTermsFrom = s(est.id); p.payTermsAt = p.payTermsAt && p.payTermsFrom === s(est.id) ? p.payTermsAt : now; p.payTermsFinal = P.final || ''; }   /* patch PROPFIX */""")
ed(PT, r"""    due: ret ? plus(s(p._punchClearedAt || today).slice(0, 10), 30) : plus(today, n), payTerms: ret ? 'net30' : s(p.payTerms), termsStamp: 'draw-plan',""",
r"""    due: (function(){ var ds = drawsOf(p.drawPlan.key, baseOf(p), p), last = ds[ds.length - 1], fin = p.payTermsFinal === 'completion' && last && due.some(function(d){ return d.id === last.id; });   /* patch PROPFIX: final payment due on completion */
      if (fin) return ret ? s(p._punchClearedAt || today).slice(0, 10) : today;
      return ret ? plus(s(p._punchClearedAt || today).slice(0, 10), 30) : plus(today, n); })(), payTerms: ret ? 'net30' : s(p.payTerms), termsStamp: 'draw-plan',""")
# a person's own default (gc_kv "gc_pay_pref:<their e-mail>") — fills in on their NEW proposals; GrayCo's when they never saved one
ed(PT, r"""function payKey(k){ return PAY.filter(function(p){ return p[0] === s(k) && p[0] !== 'custom'; })[0] || null; }
""",
r"""function payKey(k){ return PAY.filter(function(p){ return p[0] === s(k) && p[0] !== 'custom'; })[0] || null; }
/* patch PROPFIX (owner 12/4): each person who writes proposals keeps their OWN payment terms default (e.g. draws Net 15, the final payment
   due on completion) — one record per person, by their sign-in e-mail; by role, never by name. Their new proposals start with it. */
var PREF = 'gc_pay_pref:', SP = { who: '', v: null, loaded: false };
function meEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meUser(){ var m = meEmail(); return m ? arr(C().users).filter(function(x){ return x && low(x.email) === m; })[0] || null : null; }
function canPref(){ if (!meEmail()) return false; if (isAdmin()) return true; var r = ''; try { r = T() && T().roleOf ? T().roleOf(meUser() || {}) : ''; } catch (x) {} return ['owner', 'admin', 'estimator', 'office', 'pm'].indexOf(r) >= 0; }
function prefOk(v){ if (!v || typeof v !== 'object') return null; var k = s(v.pay); if (!(payKey(k) || (k === 'custom' && num(v.days) >= 0))) return null; return { pay: k, days: k === 'custom' ? Math.max(0, Math.round(num(v.days))) : payKey(k)[2], final: v.final === 'completion' ? 'completion' : '', at: s(v.at) }; }
function myPref(){ var m = meEmail(); if (!m) return null; if (SP.who !== m) { SP.who = m; SP.loaded = false; var c = lsGet('gc_pay_pref_me'); SP.v = c && c.who === m ? prefOk(c.v) : null; loadPref(); } return SP.v; }
function loadPref(){ var m = meEmail(); if (!m) return Promise.resolve(null); return kvRead(PREF + m).then(function(v){ if (v !== undefined && meEmail() === m) { SP.v = prefOk(v); SP.loaded = true; lsSet('gc_pay_pref_me', { who: m, v: SP.v }); try { paint(); } catch (x) {} } return SP.v; }, function(){ return SP.v; }); }
function savePref(v){
  var m = meEmail(), p = prefOk(v); if (!m || !p || !canPref()) return Promise.resolve(false);
  p.at = nowIso(); p.by = m; SP.who = m; SP.v = p; lsSet('gc_pay_pref_me', { who: m, v: p });
  return kvWrite(PREF + m, p);
}
function prefLabel(p){ return p ? payLabel(p.pay, p.days) + (p.final === 'completion' ? ' · final payment on completion' : '') : ''; }
function prefPay(p){ return p ? { key: p.pay, days: p.days, final: p.final, _fe: true, by: 'mine', at: nowIso() } : null; }
""")
# the builder: a NEW proposal starts with the person's own default
ed(PT, r"""      pay: se && se.payTerms && se.payTerms._fe ? Object.assign({}, se.payTerms) : null, draw:""",
r"""      fresh: !(se && se.payTerms), pay: se && se.payTerms && se.payTerms._fe ? Object.assign({}, se.payTerms) : null, draw:""")
ed(PT, r"""  var e = builderEst(), S2 = state(e), P = S2.pay, k = st.pay ? st.pay.key : P.key;""",
r"""  var mp = myPref(); if (st.fresh && !st.pay && !st.payPicked && mp) st.pay = prefPay(mp);   /* patch PROPFIX: their own default on a new proposal */
  var e = builderEst(), S2 = state(e), P = S2.pay, k = st.pay ? st.pay.key : P.key;
  var coP = payOf(Object.assign({}, e, { payTerms: null }), S2.key), src = !st.pay ? 'co' : (st.pay.by === 'mine' ? 'mine' : 'custom'), fin = !!(st.pay && st.pay.final === 'completion');""")
ed(PT, r"""    '<label class="l" for="ej-pt-pay">Payment terms</label><select id="ej-pt-pay">' + PAY.map(function(p){ return '<option value="' + p[0] + '"' + (p[0] === k ? ' selected' : '') + '>' + esc(p[1]) + (p[0] === P.key && !st.pay ? ' (default)' : '') + '</option>'; }).join('') + '</select>' +""",
r"""    '<label class="l" for="ej-pt-psrc">Payment terms</label><select id="ej-pt-psrc"><option value="co"' + (src === 'co' ? ' selected' : '') + '>GrayCo default (' + esc(coP.label) + ')</option>' +
      '<option value="mine"' + (src === 'mine' ? ' selected' : '') + (mp ? '' : ' disabled') + '>My default' + (mp ? ' (' + esc(prefLabel(mp)) + ')' : ' (not saved yet)') + '</option><option value="custom"' + (src === 'custom' ? ' selected' : '') + '>Custom (this document only)</option></select>' +
    '<label class="l" for="ej-pt-pay">Terms on this document</label><select id="ej-pt-pay">' + PAY.map(function(p){ return '<option value="' + p[0] + '"' + (p[0] === k ? ' selected' : '') + '>' + esc(p[1]) + (p[0] === P.key && !st.pay ? ' (default)' : '') + '</option>'; }).join('') + '</select>' +
    '<label class="it" style="border:0"><input type="checkbox" id="ej-pt-final"' + (fin ? ' checked' : '') + '><span>Final payment due on completion</span></label>' +
    (canPref() ? '<div class="add"><button type="button" class="b" data-pt-mydef>⭐ Save as my default</button><span data-pt-mydef-msg style="font-size:12px;color:#166534;align-self:center">' + esc(st.prefMsg || '') + '</span></div>' : '') +""")
ed(PT, r"""  if (st && t.id === 'ej-pt-pay') { st.pay = { key: s(t.value), days: s(t.value) === 'custom' ? num((st.pay || {}).days) : (payKey(t.value) || [0, 0, 0])[2], _fe: true, by: 'person', at: nowIso() }; paint(); return; }""",
r"""  if (st && t.id === 'ej-pt-pay') { st.pay = { key: s(t.value), days: s(t.value) === 'custom' ? num((st.pay || {}).days) : (payKey(t.value) || [0, 0, 0])[2], final: (st.pay || {}).final || '', _fe: true, by: 'person', at: nowIso() }; st.payPicked = true; st.prefMsg = ''; paint(); return; }
  if (st && t.id === 'ej-pt-psrc') { var sv0 = s(t.value), cur = state(builderEst()).pay; st.payPicked = true; st.prefMsg = '';   /* patch PROPFIX */
    st.pay = sv0 === 'co' ? null : sv0 === 'mine' ? prefPay(myPref()) : { key: cur.key, days: cur.days, final: cur.final || '', _fe: true, by: 'person', at: nowIso() }; paint(); return; }
  if (st && t.id === 'ej-pt-final') { var cu = state(builderEst()).pay; st.pay = { key: cu.key, days: cu.days, final: t.checked ? 'completion' : '', _fe: true, by: 'person', at: nowIso() }; st.payPicked = true; st.prefMsg = ''; paint(); return; }""")
ed(PT, r"""  var b = ev.target && ev.target.closest ? ev.target.closest('[data-pt-add],[data-pt-rules]') : null; if (!b) return;
  if (b.hasAttribute('data-pt-rules')) { ev.preventDefault(); editor(); return; }""",
r"""  var b = ev.target && ev.target.closest ? ev.target.closest('[data-pt-add],[data-pt-rules],[data-pt-mydef]') : null; if (!b) return;
  if (b.hasAttribute('data-pt-rules')) { ev.preventDefault(); editor(); return; }
  if (b.hasAttribute('data-pt-mydef')) { ev.preventDefault(); var sm = slotState(); if (!sm) return; var cp = state(builderEst()).pay;   /* patch PROPFIX: ⭐ Save as my default */
    b.disabled = true; savePref({ pay: cp.key, days: cp.days, final: cp.final }).then(function(ok){ b.disabled = false; sm.prefMsg = ok ? '✓ Saved — your new proposals start with ' + prefLabel(myPref()) + '.' : 'Not saved — check the connection and tap again.'; if (ok && sm.pay) sm.pay.by = 'mine'; box0(); }); return; }""")
ed(PT, r"""function myName(){ var m = ''; try { m = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) {}""",
r"""function box0(){ var x = D.getElementById('ej-pt'); if (x) x.__h = ''; paint(); }
function myName(){ var m = ''; try { m = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) {}""")
ed(PT, r"""W._gcPropTerms = { rules: rules, load: load, saveRules: saveRules, state: state,""",
r"""W._gcPropTerms = { myPref: myPref, loadPref: loadPref, savePref: savePref, canPref: canPref, payOf: payOf, rules: rules, load: load, saveRules: saveRules, state: state,   /* patch PROPFIX: payment terms defaults */""")

# a lead's visit (New lead in GrayCo Field) is not a "No job linked" schedule item — the old Create-project prompt covered the phone
ed(None, "      var noJob = !s.pid && !s.project && !s.projectName;",
"      var noJob = !s.pid && !s.project && !s.projectName && !s.leadId;   /* patch PROPFIX: a lead's visit belongs to its lead */")

# ── Arkansas / Mississippi jobs get their own state's papers (owner 12/4) — only the CRM's existing, approved forms ──
EF = 'estflow.js'
ed(EF, r"""  if (W.gcDocLib && typeof W.gcDocLib.generate === 'function' && (resi || stateOf(p) !== 'AR')) L.push({ id: 'lien', name: stateOf(p) === 'AR' ? 'Pre-construction Notice to Owner (AR)' : 'Notice to Owner / Pre-lien notice', make: function(){ return lienDoc(e, p); } });""",
r"""  /* patch PROPFIX (owner 12/4: "Mississippi and Arkansas paperwork needs to be created if jobs are in those states"): the job's state (from its
     address) picks the papers — AR: the Arkansas pre-construction notice (residential) + the Arkansas rider (its tax words); MS: the Mississippi
     notice to owner (not the Tennessee one) + the Mississippi rider (its sales-use / contractor tax words); TN as before. Only forms the CRM
     already has; a paper with no wording in the CRM shows "… form — wording needed" (never made-up text, never in Download all). */
  var st = stateOf(p), SN = { AR: 'Arkansas', MS: 'Mississippi', TN: 'Tennessee' }[st] || st;
  if (st === 'MS') L.push(stDoc('lien', 'gcb_lien_notice_ms', 'Notice to Owner / Pre-Lien Notice (Mississippi)', SN, e, p));
  else if (W.gcDocLib && typeof W.gcDocLib.generate === 'function' && (resi || st !== 'AR')) L.push({ id: 'lien', name: st === 'AR' ? 'Pre-construction Notice to Owner (AR)' : 'Notice to Owner / Pre-lien notice', make: function(){ return lienDoc(e, p); } });
  else if (st === 'AR' && resi) L.push(stDoc('lien', 'gen:ar_prenotice', 'Pre-construction Notice to Owner (AR)', SN, e, p));
  if (resi && (st === 'AR' || st === 'MS')) L.push(stDoc('rider', 'gcb_rider_' + st.toLowerCase(), SN + ' Home Improvement Disclosure Rider', SN, e, p));""")
ed(EF, r"""function docsFor(p, e){""",
r"""/* patch PROPFIX: a state's paper from the document library — or, when the CRM has no wording for it, a "wording needed" row (staff see it; nothing is made up) */
function hasTpl(id){ try { if (/^gen:/.test(id)) return !!(W.gcDocLib && typeof W.gcDocLib.generate === 'function'); var b = W._gcDocLib && W._gcDocLib.builtins ? W._gcDocLib.builtins() : null; return arr(b).some(function(x){ return x && x.id === id; }) || !!(b && !Array.isArray(b) && b[id]); } catch (x) { return false; } }
function stDoc(id, tpl, name, stateName, e, p){
  if (hasTpl(tpl)) return { id: id, name: name, state: true, make: function(){ return /^gen:/.test(tpl) ? lienDoc(e, p) : libDoc(tpl)(e, p); } };
  return { id: id, name: stateName + ' form — wording needed (' + name + ')', need: true, make: function(){ return page(stateName + ' form — wording needed', '<div data-gcef-need="1" style="font:16px Arial,sans-serif;padding:24px;color:#111"><h2 style="margin:0 0 8px">' + esc(stateName) + ' form — wording needed</h2><p>' + esc(name) + ': the CRM has no approved wording for this ' + esc(stateName) + ' paper yet. The office will add it — nothing is printed in its place.</p></div>', ''); } };
}
function docsFor(p, e){""")
ed(EF, r"""    var parts = all.filter(function(x){ return x.h; }), heads""",
r"""    var parts = all.filter(function(x){ return x.h && !x.d.need; }), heads""")
# the proposal's MS tax follows the JOB's address too (an estimate with no address of its own)
ed(None, r"""  function isMS(est){
    var s=String((est&&(est.state||est.address))||'').toUpperCase();
    return /\bMS\b|MISSISSIPPI/.test(s);
  }""",
r"""  function isMS(est){
    var s=String((est&&(est.state||est.address))||'').toUpperCase();
    if(/\bMS\b|MISSISSIPPI/.test(s)) return true;
    if(s) return false;
    /* patch PROPFIX: no address on the estimate → the job's state, from the job's address */
    try{ var j = window._gcEstTpl && window._gcEstTpl.jobOfEst ? window._gcEstTpl.jobOfEst(est) : null; return !!(j && window.GCLegal && window.GCLegal.stateOf(j) === 'MS'); }catch(e){ return false; }
  }""")
ed(None, r"""    return isMSAddress(e.address) || isMSAddress(e.projAddress) || isMSAddress(e.name);
  }""",
r"""    if(isMSAddress(e.address) || isMSAddress(e.projAddress) || isMSAddress(e.name)) return true;
    /* patch PROPFIX: the job's address decides when the estimate has none */
    if(!String(e.address||'').trim()){ try{ var j = window._gcEstTpl && window._gcEstTpl.jobOfEst ? window._gcEstTpl.jobOfEst(e) : null; if(j && window.GCLegal && window.GCLegal.stateOf(j) === 'MS') return true; }catch(x){} }
    return false;
  }""")
# 📁 Files & Docs (the job's paperwork list): the state's notice to owner (ep: 1 → merged into an admin's saved table too)
ed(None, r"""    it('gcb_rider_ms', 'Mississippi home improvement disclosure rider', 'before', { only: ['MS', 'residential'], who: 'customer' }),""",
r"""    it('gcb_rider_ms', 'Mississippi home improvement disclosure rider', 'before', { only: ['MS', 'residential'], who: 'customer' }),
    it('gen:ar_prenotice', 'Arkansas pre-construction notice to owner (before work starts)', 'before', { only: ['AR', 'residential'], who: 'customer', ep: 1 }),   /* patch PROPFIX */
    it('gcb_lien_notice_ms', 'Mississippi notice to owner / pre-lien notice', 'before', { only: ['MS'], who: 'customer', ep: 1 }),   /* patch PROPFIX */""")


def apply(t, edits, label):
    done = 0
    for src, old, new in edits:
        if new in t:
            continue
        mark = [ln for ln in new.split('\n') if 'patch PROPFIX' in ln and ln not in old and len(ln) > 60]
        if mark and mark[0] in t:   # its own marker line is there: done, even if a later patch edited lines inside the block (e.g. LEADSRC2)
            continue
        n = t.count(old)
        assert n == 1, 'PROPFIX anchor found %d times in %s: %r' % (n, label, old[:90])
        t = t.replace(old, new); done += 1
    return t, done

t = open(P, encoding='utf-8').read()
t2, n = apply(t, E, 'index.html')
if n == 0: print('PROPFIX: index.html already patched')
else:
    open(P, 'w', encoding='utf-8').write(t2); print('PROPFIX: index.html — %d edits applied, %d already there' % (n, len(E) - n))
for fn, path in SRC.items():
    mine = [x for x in E if x[0] == fn]
    s0 = open(path, encoding='utf-8').read()
    s1, k = apply(s0, mine, fn)
    if k: open(path, 'w', encoding='utf-8').write(s1); print('PROPFIX: %s — %d edits applied' % (fn, k))
    else: print('PROPFIX: %s already patched' % fn)
