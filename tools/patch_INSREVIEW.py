#!/usr/bin/env python3
"""patch INSREVIEW — the owner's decisions on the insurance & claims review (12/13).

  python3 tools/patch_INSREVIEW.py [index.html]

What it changes in index.html (each step guarded by its own marker; a second run prints "already patched"):
  1. Claim papers (work authorization, direction to pay, equipment responsibility, mold disclosure, certificate of completion) go to the
     homeowner's portal for e-sign (the existing portal signing: typed name + drawn signature; the signed PDF is filed on the claim and
     e-mailed to the customer). Sending one is an ✅ Approvals card the claim's PM approves (portal-sign 'request'). "🖨 Print instead"
     stays as the fallback. AUTO13's filer of signed copies now files every claim paper (not only work authorization / direction to pay).
  2. The homeowner ALWAYS sees their own insurance company's name in the portal: the claim page tag and the job's portal switch say so
     (the old "never" / "hidden unless the PM turns it on" wording is gone; the server already shows it — portal.js PORTALPOL).
  3. Carrier updates auto-prepared as approval cards ONLY for status changes, supplements and invoices (+ the completion package, which
     carries the final invoice, and GrayCo estimate versions — see the report's open question). Notes, photos, drying reports and other
     documents are prepared only when the PM taps "✉ Send to carrier". No more hourly photo-batch cards (waiting ones are left alone).
  4. Supplement requests: the PM alone approves (the owner step is removed, any amount).
  5. Adjuster follow-ups (switch adjuster_followups, still OFF): the switch's words + AUTOAPPROVE's page copy of the one per-kind series
     exception (window._gcAutoAp.SERIES_AUTO / seriesMaySend — same as _lib/autoappr.js).
  6. Insurance target margin 40 %, alert under 30 % on the claim page (read from the shared estimate-type config when it is loaded:
     window._gcEstTypes.cfg('Insurance'), else window._gcEstShape.pctFor('Insurance'), else the constants INS_MARGIN / INS_MARGIN_ALERT).
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(path, encoding='utf-8').read()
orig = src

def rep(old, new, mark):
    global src
    if mark in src or (mark == 'INSREVIEW-M4' and "' % target margin</b> (alert under ' + Math.round(" in src):   # CLAIMSWITCH took the code word off the page
        return
    n = src.count(old)
    assert n == 1, (mark, n)
    src = src.replace(old, new)

# ── 6. margin ── (r232: when ESTREVIEW already moved the margin to the one config, merge into its lines)
_ER1 = ("var INS_MARGIN = 0.40;        /* patch ESTREVIEW: the fallback — insMargin() reads the Insurance default margin from the one config (owner 12/13: 40 %) */\n"
        "function insMargin(){ try { if (window._gcMarginCfg) return window._gcMarginCfg.pct('Insurance') / 100; } catch (e) {} return INS_MARGIN; }")
if 'INSREVIEW-M' not in src and _ER1 in src:
    rep(_ER1,
        "var INS_MARGIN = 0.40, INS_MARGIN_ALERT = 0.30;   /* INSREVIEW-M (owner 12/13): insurance target 40 %, alert under 30 % — insMargin() / insAlert() read the shared config (patch ESTREVIEW: the one margin config first) */\n"
        "function insMargin(){ try { if (window._gcMarginCfg) { var c = parseFloat(window._gcMarginCfg.pct('Insurance')); if (c > 0 && c < 95) return c / 100; } } catch (e) {} try { var T = window._gcEstTypes; if (T && typeof T.cfg === 'function') { var t = parseFloat(T.cfg('Insurance').target); if (t > 0 && t < 95) return t / 100; } } catch (e) {} try { var E = window._gcEstShape; if (E && typeof E.pctFor === 'function') { var v = parseFloat(E.pctFor('Insurance', 0)); if (v > 0 && v < 95) return v / 100; } } catch (e) {} return INS_MARGIN; }\n"
        "function insAlert(){ try { var T = window._gcEstTypes; if (T && typeof T.cfg === 'function') { var a = parseFloat(T.cfg('Insurance').alert); if (a > 0 && a < 95) return a / 100; } } catch (e) {} return INS_MARGIN_ALERT; }",
        'INSREVIEW-M')
    rep("margin: insMargin(), costBudget: r2((rcv + extras) * (1 - insMargin())), targetProfit: r2((rcv + extras) * insMargin())",
        "margin: insMargin(), marginAlert: insAlert() /* INSREVIEW-M2 */, costBudget: r2((rcv + extras) * (1 - insMargin())), targetProfit: r2((rcv + extras) * insMargin())",
        'INSREVIEW-M2')
    rep("(type === 'flat' ? 0 : insMargin() * 100)", "(type === 'flat' ? 0 : insMargin() * 100 /* INSREVIEW-M3 */)", 'INSREVIEW-M3')
# ────────────────────────────────────────────────────────────────────────────────────────────
rep("var INS_MARGIN = 0.30;        /* owner rule: insurance work uses the 30 % default margin */",
    "var INS_MARGIN = 0.40, INS_MARGIN_ALERT = 0.30;   /* INSREVIEW-M (owner 12/13): insurance target 40 %, alert under 30 % — insMargin() / insAlert() read the shared config */\n"
    "function insMargin(){ try { var T = window._gcEstTypes; if (T && typeof T.cfg === 'function') { var t = parseFloat(T.cfg('Insurance').target); if (t > 0 && t < 95) return t / 100; } } catch (e) {} try { var E = window._gcEstShape; if (E && typeof E.pctFor === 'function') { var v = parseFloat(E.pctFor('Insurance', 0)); if (v > 0 && v < 95) return v / 100; } } catch (e) {} return INS_MARGIN; }\n"
    "function insAlert(){ try { var T = window._gcEstTypes; if (T && typeof T.cfg === 'function') { var a = parseFloat(T.cfg('Insurance').alert); if (a > 0 && a < 95) return a / 100; } } catch (e) {} return INS_MARGIN_ALERT; }",
    'INSREVIEW-M')
rep("margin: INS_MARGIN, costBudget: r2((rcv + extras) * (1 - INS_MARGIN)), targetProfit: r2((rcv + extras) * INS_MARGIN)",
    "margin: insMargin(), marginAlert: insAlert() /* INSREVIEW-M2 */, costBudget: r2((rcv + extras) * (1 - insMargin())), targetProfit: r2((rcv + extras) * insMargin())",
    'INSREVIEW-M2')
rep("(num(g.margin) || (type === 'flat' ? 0 : INS_MARGIN * 100));",
    "(num(g.margin) || (type === 'flat' ? 0 : insMargin() * 100 /* INSREVIEW-M3 */));",
    'INSREVIEW-M3')
if 'INSREVIEW-M4' not in src and "Insurance job: <b>' + Math.round((m.margin || 0.4) * 1000) / 10 + ' % default margin</b> → cost budget '" in src:   # r232: after ESTREVIEW
    rep("'<div class=\"gcbb-info\" style=\"margin-top:10px\">Insurance job: <b>' + Math.round((m.margin || 0.4) * 1000) / 10 + ' % default margin</b> → cost budget '",
        "'<div class=\"gcbb-info\" style=\"margin-top:10px\">Insurance job: <b>' + Math.round((m.margin || 0.4) * 1000) / 10 + ' % target margin</b> (alert under ' + Math.round((m.marginAlert || 0.3) * 100) + ' % — INSREVIEW-M4) → cost budget '",
        'INSREVIEW-M4')
rep("'<div class=\"gcbb-info\" style=\"margin-top:10px\">Insurance job: <b>30 % default margin</b> → cost budget '",
    "'<div class=\"gcbb-info\" style=\"margin-top:10px\">Insurance job: <b>' + Math.round(m.margin * 100) + ' % target margin</b> (alert under ' + Math.round(m.marginAlert * 100) + ' % — INSREVIEW-M4) → cost budget '",
    'INSREVIEW-M4')
rep("carrier, TPA and adjuster company too); insurance = 30 % default margin, Xactimate prices are",
    "TPA and adjuster company; INSREVIEW-H: the homeowner's OWN carrier is always shown); insurance = 40 % target margin (alert under 30 %), Xactimate prices are",
    'INSREVIEW-H')

# ── 4. supplements: the PM alone ─────────────────────────────────────────────────────────────────────────────
rep("var APPROVE_OWNER_KINDS = { estimate: 1, supplement: 1, invoice: 1, package: 1, final: 1 };",
    "var APPROVE_OWNER_KINDS = { estimate: 1, invoice: 1, package: 1, final: 1 };   /* INSREVIEW-S (owner 12/13): a supplement request is approved by the PM alone, any amount */",
    'INSREVIEW-S')
rep("Nothing is e-mailed until the PM and then an owner approve it (📋 Approvals)",
    "Nothing is e-mailed until the claim’s PM approves it (📋 Approvals — INSREVIEW-S2)",
    'INSREVIEW-S2')
rep("'<div class=\"gcbb-info\">Notes, photos and status updates: the claim’s PM approves. Estimates, supplements, invoices and the completion package: the PM, then an owner (Owner 1 or Owner 2). One tap sends it at once and logs it in the claim’s journal.</div>'",
    "'<div class=\"gcbb-info\">Prepared by themselves: status changes, supplement requests and invoices (the completion package too). Notes, photos, drying reports and other papers: only when the PM taps ✉ Send to carrier. Supplements, notes, photos and status updates: the claim’s PM approves. Estimates, invoices and the completion package: the PM, then an owner (Owner 1 or Owner 2). One tap sends it at once and logs it in the claim’s journal.<!-- INSREVIEW-S3 --></div>'",
    'INSREVIEW-S3')
rep("os ? 'waiting for approval (PM, then owner) in 📋 Approvals'", "os ? 'waiting for the PM’s approval in 📋 Approvals' /* INSREVIEW-S4 */", 'INSREVIEW-S4')
rep("'📋 Supplement request ready for approval (PM, then owner).'", "'📋 Supplement request ready for the PM’s approval.' /* INSREVIEW-S5 */", 'INSREVIEW-S5')
rep("toast('📋 Ready for approval (PM, then owner).'); re(A); }", "toast('📋 Ready for the PM’s approval.' /* INSREVIEW-S6 */); re(A); }", 'INSREVIEW-S6')

# ── 3. what is prepared by itself ───────────────────────────────────────────────────────────────────────────
rep("  if (c.autoSend === false && !extra.manual) return [];       /* \"Prepare updates for the carrier\" is off on this claim */",
    "  if (c.autoSend === false && !extra.manual) return [];       /* \"Prepare updates for the carrier\" is off on this claim */\n"
    "  if (!extra.manual && !autoPrepOk(kind, extra)) return [];   /* INSREVIEW-A (owner 12/13): only status / supplement / invoice by themselves; the rest when the PM taps ✉ Send to carrier */",
    'INSREVIEW-A')
rep("function approvalNeeds(kind, x){",
    "/* INSREVIEW-A2: the only updates prepared for the carrier by themselves (owner 12/13): status changes, supplement requests, invoices (+ the\n"
    "   completion package that carries the final invoice, and GrayCo estimate versions). Notes, photos, drying reports and other papers:\n"
    "   only when the PM taps ✉ Send to carrier (extra.manual). */\n"
    "var AUTO_PREP_KINDS = { phase: 1, supplement: 1, invoice: 1, final: 1, estimate: 1 };\n"
    "function autoPrepOk(kind, x){ return !!AUTO_PREP_KINDS[kind] || s(x && x.docKind) === 'invoice'; }\n"
    "function approvalNeeds(kind, x){",
    'INSREVIEW-A2')
rep("function preparePhotos(c, names){\n  if (!c || c.autoSend === false) return;",
    "function preparePhotos(c, names, opt){\n  if (!(opt && opt.manual)) return;   /* INSREVIEW-P: no hourly photo batches any more — photos go when the PM taps ✉ Send photos to the carrier (cards already waiting are left as they are) */\n  if (!c) return;",
    'INSREVIEW-P')
rep("  return mutate(id, function(c){ c.notes = arr(c.notes).concat([n]); }).then(function(c){ if (!n.internal) enqueue(c, 'note', n.id, text, n.sendTo); return n; });",
    "  return mutate(id, function(c){ c.notes = arr(c.notes).concat([n]); }).then(function(c){ if (!n.internal && opt.send) enqueue(c, 'note', n.id, text, n.sendTo, { manual: true, selfApprove: true }); return n; });   /* INSREVIEW-N: a note is prepared for the carrier only when the PM taps ✉ Send to carrier */",
    'INSREVIEW-N')
rep("      var cc = claim(id); if (cc && cc.autoSend !== false && suppAddress(cc) && settings().programs.email.on) return sendDocs(id, [d.id, iv ? iv.id : ''], '', 'Drying report', false).then(function(){ return d; });",
    "      /* INSREVIEW-D (owner 12/13): the drying report is no longer prepared by itself — the Next step \"✉ Send to the carrier\" (drysend) does it when the PM taps */",
    'INSREVIEW-D')
rep("    if (D.complete && !dryOutState(c)) return S('drysend', 'Send drying report + final mitigation invoice to the carrier', 'The report is ready on the claim.', 'drysend', '✉ Send to the carrier');",
    "    if (D.complete && !dryOutState(c)) return S('drysend', 'Send drying report + final mitigation invoice to the carrier', 'The report is ready on the claim. It goes only when you tap (then the PM approves it).', 'drysend', '✉ Send to the carrier');   /* INSREVIEW-D2 */",
    'INSREVIEW-D2')
# the note composer: Save note / Save + send to carrier
rep("    return addNote(c.id, text, { internal: internal, sendTo: sendTo }).then(function(){ delete A.S.drafts['note-' + c.id]; A.render(true); toast(internal ? 'Internal note saved' : (c.autoSend === false ? 'Note saved' : '📋 Note saved — ready for approval (PM), nothing is sent until then'), 3500); }, fail);",
    "    return addNote(c.id, text, { internal: internal, sendTo: sendTo, send: !!send && !internal }).then(function(){ delete A.S.drafts['note-' + c.id]; A.render(true); toast(internal ? 'Internal note saved' : (send ? '📋 Note saved — on 📋 Approvals for the PM; nothing is sent until then' : 'Note saved (not sent — tap ✉ Send to carrier on it to send)'), 3500); }, fail);   /* INSREVIEW-N2 */",
    'INSREVIEW-N2')
rep("  function doNote(c){\n    var text = val('[data-draft=\"note-' + c.id + '\"]');",
    "  function doNote(c, send){   /* INSREVIEW-N3 */\n    var text = val('[data-draft=\"note-' + c.id + '\"]');",
    'INSREVIEW-N3')
rep("      case 'note': return c && doNote(c);",
    "      case 'note': return c && doNote(c);\n      case 'notesend': return c && doNote(c, true);   /* INSREVIEW-N4 */",
    'INSREVIEW-N4')
rep("what('What happened, who you talked to. It goes to the carrier programs unless you tick “Only for GrayCo”.')",
    "what('What happened, who you talked to. Saved on the claim; it goes to the carrier only when you tap ✉ Save + send to carrier (the PM approves it first).') /* INSREVIEW-N5 */",
    'INSREVIEW-N5')
rep("Only for GrayCo (internal)</label><button class=\"gcbb-big pri\" data-a=\"note\">Save note</button></div>';",
    "Only for GrayCo (internal)</label><div class=\"gcbb-bar\"><button class=\"gcbb-big pri\" data-a=\"note\">Save note</button><button class=\"gcbb-big\" data-a=\"notesend\">✉ Save + send to carrier</button></div></div>';   /* INSREVIEW-N6 */",
    'INSREVIEW-N6')
rep("""'<label class="gcbb-tog" style="margin-left:auto"><input type="checkbox" name="noteInternal"> Internal only</label><button class="gcbb-btn pri" data-a="note">Save note</button></div></div>';""",
    """'<label class="gcbb-tog" style="margin-left:auto"><input type="checkbox" name="noteInternal"> Internal only</label><button class="gcbb-btn" data-a="note">Save note</button><button class="gcbb-btn pri" data-a="notesend">✉ Save + send to carrier</button></div><div style="font-size:13px;color:var(--muted);margin-top:6px">“Save note” keeps it on the claim. It goes to the carrier only when you tap ✉ Send (the PM approves it first).</div></div>';   /* INSREVIEW-N9 */""",
    'INSREVIEW-N9')
# journal rows / document rows: ✉ Send to carrier
rep("'</span><span class=\"txt\">' + esc(n.text) + '</span><span class=\"r\">' + chipsFor(c, n.id) + '</span></div>'; }).join('')",
    "'</span><span class=\"txt\">' + esc(n.text) + '</span><span class=\"r\">' + chipsFor(c, n.id) + noteSendBtn(c, n) /* INSREVIEW-N7 */ + '</span></div>'; }).join('')",
    'INSREVIEW-N7')
rep("' · ' + esc(d.by) + '</td><td>' + chipsFor(c, d.id) + '</td></tr>'; }).join('')",
    "' · ' + esc(d.by) + '</td><td>' + chipsFor(c, d.id) + docSendBtn(c, d) /* INSREVIEW-N8 */ + '</td></tr>'; }).join('')",
    'INSREVIEW-N8')
rep("function prepareFinal(c){",
    "/* INSREVIEW-B: \"✉ Send to carrier\" buttons — the PM's tap prepares it (the PM pressing it counts as the PM's OK, like the supplement) */\n"
    "function noteSendBtn(c, n){ return (!n || n.internal || n.inbound || outboxFor(c.id, n.id).length) ? '' : ' <button class=\"gcbb-btn sm\" data-a=\"notesendid\" data-v=\"' + esc(n.id) + '\">✉ Send to carrier</button>'; }\n"
    "function docSendBtn(c, d){ return (!d || d.inbound || d.internal || d.kind === 'photos' || outboxFor(c.id, d.id).length) ? '' : ' <button class=\"gcbb-btn sm\" data-a=\"docsendid\" data-v=\"' + esc(d.id) + '\">✉ Send to carrier</button>'; }\n"
    "function sendNote(id, noteId){ var c = claim(id); if (!c) return Promise.reject(new Error('claim not found')); var n = arr(c.notes).find(function(x){ return x && x.id === noteId; }); if (!n) return Promise.reject(new Error('note not found')); var made = enqueue(c, 'note', n.id, n.text, n.sendTo, { manual: true, selfApprove: true }); if (!made.length) return Promise.reject(new Error('No carrier program is switched on for this claim (⚙ Integrations / Sync).')); return Promise.resolve(made); }\n"
    "function photoNames(c){ var since = s(c.photosSentAt); return arr(c.photosReq).filter(function(p){ return p && !p.deleted && s(p.at) > since; }).map(function(p){ return s(p.name) || s(p.k); }).concat(arr(c.docs).filter(function(d){ return d && !d.deleted && d.kind === 'photos' && !d.inbound && s(d.at) > since; }).map(function(d){ return s(d.name); })).filter(Boolean); }\n"
    "function sendPhotos(id){ var c = claim(id); if (!c) return Promise.reject(new Error('claim not found')); var l = photoNames(c); if (!l.length) return Promise.reject(new Error('No new photos since the last send.')); var refId = 'PHM-' + c.id + '-' + Date.now().toString(36); var made = enqueue(c, 'photos', refId, 'New photos: ' + l.join(', '), null, { manual: true, selfApprove: true, what: 'Photos', item: { count: l.length, what: 'Photos' } }); if (!made.length) return Promise.reject(new Error('No carrier program is switched on for this claim (⚙ Integrations / Sync).')); return mutate(id, function(x){ x.photosSentAt = nowIso(); }).then(function(){ return made; }); }\n"
    "function prepareFinal(c){",
    'INSREVIEW-B')
rep("P2PANELS.photos = function(A, c){\n  var ps = photoStatus(c, jobPhotosOf(c)), U = window._gcPhotos && typeof window._gcPhotos.open === 'function';",
    "P2PANELS.photos = function(A, c){\n  var ps = photoStatus(c, jobPhotosOf(c)), U = window._gcPhotos && typeof window._gcPhotos.open === 'function', nNew = photoNames(c).length;   /* INSREVIEW-P2 */",
    'INSREVIEW-P2')
rep("what('The photos the carrier expects for this kind of job. Missing ones are in red.') + (U ? '<button class=\"gcbb-big\" data-a=\"openphotos\">Open GrayCo Photos for this job</button>' : '') +",
    "what('The photos the carrier expects for this kind of job. Missing ones are in red. Photos go to the carrier only when you tap ✉ Send.') + (U ? '<button class=\"gcbb-big\" data-a=\"openphotos\">Open GrayCo Photos for this job</button>' : '') + (nNew ? '<button class=\"gcbb-big pri\" data-a=\"photosend\">✉ Send ' + nNew + ' new photo' + (nNew === 1 ? '' : 's') + ' to the carrier</button>' : '') /* INSREVIEW-P3 */ +",
    'INSREVIEW-P3')

# ── 1. claim papers → portal e-sign (an ✅ Approvals card for the PM), print as the fallback ─────────────────────────
rep("""function makePaper(id, k){
  var c = claim(id), p = PAPERS.find(function(x){ return x.k === k; }); if (!c || !p) return Promise.reject(new Error('unknown paper'));
  return makeClaimPdf(id, k, paperBlocks(c, k), p.l + ' — ' + claimTitle(c) + '.pdf', { paper: true }).then(function(d){
    var h = esignHook(); if (!h || !d.ref) return d;""",
"""/* INSREVIEW-E (owner 12/13): a claim paper goes to the homeowner's portal for e-sign — portal-sign 'request' puts the e-mail asking them on
   ✅ Approvals for the claim's PM; they sign with their typed name + drawn signature; the signed PDF comes back onto this claim (AUTO13's
   filer, refId <paper>_<claim id>) and is e-mailed to them. mode 'print' = the old way (print it, then "✓ It is signed"). */
function makePaper(id, k, mode){
  var c = claim(id), p = PAPERS.find(function(x){ return x.k === k; }); if (!c || !p) return Promise.reject(new Error('unknown paper'));
  var h0 = mode === 'print' ? null : esignHook();
  if (mode !== 'print' && !h0) return Promise.reject(new Error('Portal signing is not loaded on this screen yet — reload, or use 🖨 Print instead.'));
  if (mode !== 'print' && !s(c.projectId)) return Promise.reject(new Error('Link the claim to a job first (the homeowner signs in that job’s portal) — or use 🖨 Print instead.'));
  return makeClaimPdf(id, k, paperBlocks(c, k), p.l + ' — ' + claimTitle(c) + '.pdf', { paper: true, printed: mode === 'print' }).then(function(d){
    if (!h0) return d;
    if (!d.ref) throw new Error('The PDF did not save — try again.');
    return Promise.resolve(window._gcFilesUploadNow ? window._gcFilesUploadNow() : null).catch(function(){}).then(function(){ return h0({ pid: c.projectId, name: d.name, ref: d.ref, kind: 'doc', refId: k + '_' + c.id, title: p.l }); }).then(function(r){
      return mutate(id, function(x){ var y = arr(x.docs).find(function(z){ return z.id === d.id; }); if (y) { y.esign = true; y.esignId = s(r && (r.id || r.requestId)); y.esignAt = nowIso(); y.updatedAt = nowIso(); } })
        .then(function(){ return addNote(id, '✍️ ' + p.l + ' sent for e-sign — the e-mail to the homeowner waits for the PM on ✅ Approvals; they sign in their portal and the signed copy comes back here.', { internal: true }); })
        .then(function(){ d.esign = true; return d; });
    });
  });
}
function makePaperOld(id, k){   /* INSREVIEW-E: the earlier version, kept for reference (not used) */
  var c = claim(id), p = PAPERS.find(function(x){ return x.k === k; }); if (!c || !p) return Promise.reject(new Error('unknown paper'));
  return makeClaimPdf(id, k, paperBlocks(c, k), p.l + ' — ' + claimTitle(c) + '.pdf', { paper: true }).then(function(d){
    var h = esignHook(); if (!h || !d.ref) return d;""",
    'INSREVIEW-E')
rep("""  return '<div class="gcbb-panel"><h3>✍ Insurance papers</h3>' + what('Made as a PDF with the GrayCo logo. ' + (es ? 'Sent to the customer to sign in their portal.' : 'Print it to sign, then add the signed copy (Documents) — e-sign in the portal is not in this build yet.')) +""",
    """  return '<div class="gcbb-panel"><h3>✍ Insurance papers</h3>' + what('Made as a PDF with the GrayCo logo and signed in the homeowner’s portal (typed name + drawn signature). Sending one puts it on 📋 Approvals for the claim’s PM; the signed PDF comes back onto this claim and is e-mailed to the homeowner. ' + (es ? '' : 'Portal signing is not loaded on this screen — reload. ') + '🖨 Print instead is the fallback (print it, then “✓ It is signed”).') + /* INSREVIEW-E2 */""",
    'INSREVIEW-E2')
rep("""'<span class="gcbb-tag ' + (d.signedAt ? 'ok' : 'info') + '">' + (d.signedAt ? '✓ signed ' + esc(md(d.signedAt)) : d.esign ? 'sent to sign' : 'made ' + esc(md(d.at))) + '</span>'""",
    """'<span class="gcbb-tag ' + (d.signedAt ? 'ok' : 'info') + '">' + (d.signedAt ? '✓ signed ' + esc(md(d.signedAt)) : d.esign ? 'sent for e-sign (PM approves on 📋)' : d.printed ? 'printed ' + esc(md(d.at)) : 'made ' + esc(md(d.at))) + '</span>' /* INSREVIEW-E3 */""",
    'INSREVIEW-E3')
rep("""'<button class="gcbb-big sm pri" data-a="paper" data-v="' + p.k + '">' + (es ? 'Make + send to sign' : 'Make the PDF') + '</button></div></div>'; }).join('') +""",
    """'<button class="gcbb-big sm pri" data-a="paper" data-v="' + p.k + '"' + (es && c.projectId ? '' : ' disabled') + '>✍ Send to sign in the portal</button><button class="gcbb-btn" data-a="paperprint" data-v="' + p.k + '">🖨 Print instead</button></div></div>'; }).join('') + /* INSREVIEW-E4 */""",
    'INSREVIEW-E4')
rep("""EXT_ACT.paper = function(A, v, t, ev, c){ A.busy('Making the PDF…'); return makePaper(c.id, v).then(function(d){ A.busy(''); A.toast(d.esign ? 'Sent to the customer to sign' : 'PDF made — print it to sign'); A.render(true); }, A.fail); };""",
    """EXT_ACT.paper = function(A, v, t, ev, c){ A.busy('Making the PDF…'); return makePaper(c.id, v).then(function(d){ A.busy(''); A.toast('📋 On Approvals for the PM — once approved, the homeowner signs it in their portal'); A.render(true); }, function(e){ A.busy(''); A.fail(e); }); };
EXT_ACT.paperprint = function(A, v, t, ev, c){ A.busy('Making the PDF…'); return makePaper(c.id, v, 'print').then(function(d){ A.busy(''); A.toast('PDF made — tap Open to print it, then “✓ It is signed” when the signed copy is back'); A.render(true); }, function(e){ A.busy(''); A.fail(e); }); };   /* INSREVIEW-E5 */
EXT_ACT.notesendid = function(A, v, t, ev, c){ return sendNote(c.id, v).then(function(){ A.toast('📋 Note on Approvals for the PM'); A.render(true); }, A.fail); };
EXT_ACT.docsendid = function(A, v, t, ev, c){ var d = arr(c.docs).find(function(x){ return x && x.id === v; }); if (!d) return; return sendDocs(c.id, [d.id], '', kindLabel(d.kind), true).then(function(m){ A.toast(m && m.length ? '📋 On Approvals' : 'Nothing prepared — check the adjuster e-mail and ⚙ Integrations'); A.render(true); }, A.fail); };
EXT_ACT.photosend = function(A, v, t, ev, c){ return sendPhotos(c.id).then(function(){ A.toast('📋 Photos on Approvals for the PM'); A.render(true); }, A.fail); };""",
    'INSREVIEW-E5')
rep("""    var m = /^(workauth|dtp)_(.+)$/.exec(s(r && r.refId)); if (!m || r.status !== 'signed' || !r.signed || !s(r.signed.docRef)) return;""",
    """    var m = /^(workauth|dtp|equipresp|mold|coc)_(.+)$/.exec(s(r && r.refId)); if (!m || r.status !== 'signed' || !r.signed || !s(r.signed.docRef)) return;   /* INSREVIEW-F: every claim paper (BB's papers tab too) */""",
    'INSREVIEW-F')
rep("""    try { g.doc(c.id, { kind: wa ? 'workauth' : 'dtp', name: (wa ? 'Signed work authorization' : 'Signed direction to pay') + '.pdf',""",
    """    var FL = { workauth: 'Signed work authorization', dtp: 'Signed direction to pay', equipresp: 'Signed equipment responsibility', mold: 'Signed mold disclosure', coc: 'Signed certificate of completion' };   /* INSREVIEW-F2 */
    try { g.doc(c.id, { kind: m[1], name: (FL[m[1]] || 'Signed paper') + '.pdf',""",
    'INSREVIEW-F2')

# ── 2. the homeowner always sees their own insurance company's name ─────────────────────────────────────────────
rep("""<span class="gcbb-tag warn" title="Owner rule">Carrier never shown in the customer portal</span>""",
    """<span class="gcbb-tag info" title="Owner rule 12/13 (INSREVIEW-C)">The homeowner sees their insurance company’s name in the portal</span>""",
    'INSREVIEW-C')
rep("""['showCarrier', 'portal', '🏷 Show the insurance carrier name', 'The portal shows the customer’s own insurance company, claim number and adjuster (owner 11/19) — this switch has no effect.', false],""",
    """['showCarrier', 'portal', '🏷 Show the insurance carrier name', 'Always on (owner 12/13): the homeowner always sees their own insurance company’s name, claim number and adjuster. A TPA / adjusting company still reads “your insurance company”. INSREVIEW-C2', false],""",
    'INSREVIEW-C2')
rep("""var k = o[0], nev = k === 'showCarrier', on = nev ? false : (LOCKED[k] ? true : !!v[k]), lock = !!LOCKED[k] || nev;   /* CLAIMWORDS: carrier names never shown */""",
    """var k = o[0], nev = k === 'showCarrier', on = nev ? true : (LOCKED[k] ? true : !!v[k]), lock = !!LOCKED[k] || nev;   /* INSREVIEW-C3 (owner 12/13): the customer's own carrier is ALWAYS shown — locked on */""",
    'INSREVIEW-C3')
rep("""(lock && !o[6] ? '<span class="gcja-chip auto">' + (nev ? 'never' : 'always on') + '</span>' : '')""",
    """(lock && !o[6] ? '<span class="gcja-chip auto">' + (nev ? 'always shown' : 'always on') + '</span>' : '') /* INSREVIEW-C4 */""",
    'INSREVIEW-C4')
rep("""The customer-facing switches stay on the job: portalShowCarrier (default OFF), portalShowAdjuster, portalInsStage. */""",
    """The customer-facing switches stay on the job: portalShowAdjuster, portalInsStage (INSREVIEW-C5: the customer's own carrier is always shown; portalShowCarrier has no effect). */""",
    'INSREVIEW-C5')
rep("""'> Prepare updates for the carrier automatically (notes, status, photos, reports, estimates, supplements, completion) — <b>each one waits for approval</b></label>'""",
    """'> Prepare updates for the carrier automatically (status changes, supplements, invoices, estimates, completion) — <b>each one waits for approval</b>. Notes, photos and drying reports: only when you tap ✉ Send to carrier.<!-- INSREVIEW-C6 --></label>'""",
    'INSREVIEW-C6')

# ── 5. adjuster follow-ups: the switch's words (copy of _lib/automations.js) + AUTOAPPROVE's page copy of the series allowlist ──────
rep("""'Follow-up to the adjuster every 7 days after the first packet was approved.'""",
    """'Follow-up to the adjuster every 7 days after the packet / supplement went out: the FIRST one per claim is an Approvals card for the PM; after a person approves it, the next ones go by themselves while the adjuster has not answered (they stop when the adjuster replies or the claim moves). Keep OFF until data-entry mode ends (Jan 1).'""",
    'FIRST one per claim is an Approvals card for the PM')
rep("""W._gcAutoAp = { cfg: cfg, cfgOf: cfgOf, load: load, dueAt: dueAt, excluded: excluded,""",
    """/* INSREVIEW-X — page copy of _lib/autoappr.js SERIES_AUTO / seriesMaySend: the ONE per-kind series exception (an explicit allowlist, not a
   general rule). adjuster_followup: after a PERSON approved the first follow-up of a claim, the later 7-day follow-ups of that claim go by
   themselves while the adjuster has not answered. A 24 h auto-approval or an auto-approve rule never starts a series. */
var SERIES_AUTO = Object.freeze({ adjuster_followup: 'Adjuster follow-ups (every 7 days): only the first one per claim needs approval; the rest go by themselves while the adjuster has not answered' });
function personApproved(x){ if (!x || typeof x !== 'object' || s(x.status) !== 'sent' || x.autoApproved) return false; var ap = arr(x.approvals); if (!ap.length) return false; return !ap.some(function(a){ return !a || a.auto === true || low(a.role) === 'auto' || /auto-?approved/i.test(s(a.by)); }); }
function seriesMaySend(kind, firstCard){ var k = low(kind); if (!Object.prototype.hasOwnProperty.call(SERIES_AUTO, k)) return false; if (!firstCard || low(firstCard.kind) !== k) return false; return personApproved(firstCard); }
W._gcAutoAp = { SERIES_AUTO: SERIES_AUTO, seriesMaySend: seriesMaySend, personApproved: personApproved, cfg: cfg, cfgOf: cfgOf, load: load, dueAt: dueAt, excluded: excluded,""",
    'INSREVIEW-X')

if src == orig:
    print('already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('patched ' + path)
