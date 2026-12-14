#!/usr/bin/env python3
"""Idempotent patch MANDFIX: a pre-bid is "MANDATORY" only when the bid's own words say the meeting itself is mandatory.
   Priority no longer makes a meeting mandatory; the pill shows MANDATORY / optional / not stated with the sentence it came from;
   staff can tap to correct (kept on the lead, logged). Usage: python3 tools/patch_MANDFIX.py [index.html]"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* MANDFIX v1 */'
if MARK in src:
    print('already patched'); sys.exit(0)

R = []
def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, ('anchor count != 1', n, old[:90])
    src = src.replace(old, new)

# A. load mandfix.js right after the pre-bid reader
rep('<script src="prebid-core.js"></script>   <!-- patch PREBID: the pre-bid meeting reader (the server\'s alerts use the same file) -->',
    '<script src="prebid-core.js"></script>   <!-- patch PREBID: the pre-bid meeting reader (the server\'s alerts use the same file) -->\n'
    '<script src="mandfix.js"></script>   <!-- patch MANDFIX: mandatory only when the words say so; the sentence on hover; staff correction -->')

# B. the schedule row from a lead: the words decide (never the Priority)
rep("      var mand = m.mandatory === true || p >= 9;\n",
    "      var mand = m.mandatory === true;   " + MARK + " // the bid's words (or a staff correction) decide — a Priority 9–10 lead is not \"mandatory\"\n")
rep("        title: 'Pre-bid: ' + name, address: clip(s(m.where) || addrOf(l), 240), mandatory: mand, _gcMand: mand, _gcRecMand: m.mandatory === true, _gcPrio: p,\n",
    "        title: 'Pre-bid: ' + name, address: clip(s(m.where) || addrOf(l), 240), mandatory: mand, _gcMand: mand, _gcRecMand: m.mandatory === true, _gcPrio: p,\n"
    "        _gcMandState: s(m.mandState) || (mand ? 'mandatory' : 'unknown'), _gcSays: s(m.says), _gcSaysFrom: s(m.saysFrom),\n")
# C. a server-only row: mandatory only when the server says why (rows written before this fix carry no reason → not stated)
rep("    var mand = r.mandatory === true || /\\(MANDATORY\\)\\s*$/.test(s(r.title));\n",
    "    var mst = s(r.mandState), mand = mst === 'mandatory';   /* MANDFIX: an older row's bare \"(MANDATORY)\" is not trusted */\n")
rep("      date: d.date, time: d.time, title: 'Pre-bid: ' + name, address: clip(r.address, 240), mandatory: mand, _gcMand: mand, _gcRecMand: mand,\n",
    "      date: d.date, time: d.time, title: 'Pre-bid: ' + name, address: clip(r.address, 240), mandatory: mand, _gcMand: mand, _gcRecMand: mand,\n"
    "      _gcMandState: mst === 'mandatory' || mst === 'optional' ? mst : 'unknown', _gcSays: s(r.mandSays), _gcSaysFrom: s(r.mandFrom),\n")
# D. the pill: MANDATORY / optional / not stated, the sentence on hover, tap to correct
rep("  if (r._gcMand) kids.push(pill(e, 'mand', '⚠ MANDATORY', sty(PILL + ';background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5'), r._gcRecMand ? 'The bid says attendance is mandatory' : 'Priority ' + r._gcPrio + ' lead'));\n",
    "  if (r._gcKind === 'prebid') { var MF = W._gcMandFix; if (MF && MF.pill) { try { kids.push(MF.pill(e, r, PILL, sty)); } catch (x) { warn(x); } }\n"
    "    else kids.push(pill(e, r._gcMand ? 'mand' : 'unk', r._gcMand ? '⚠ MANDATORY' : r._gcMandState === 'optional' ? 'Pre-bid (optional)' : 'Pre-bid (not stated)', sty(PILL + (r._gcMand ? ';background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5' : ';background:#f8fafc;color:#64748b;border:1px dashed #cbd5e1')), r._gcSays ? 'Says: “' + r._gcSays + '”' + (r._gcSaysFrom ? ' — ' + r._gcSaysFrom : '') : 'Not stated in the bid documents')); }\n")
rep("  var sig = out.map(function(r){ return [r.id, r.date, r.time, r.title, r.address, r._gcMand ? 1 : 0].join('|'); }).join('\\n');",
    "  var sig = out.map(function(r){ return [r.id, r.date, r.time, r.title, r.address, r._gcMand ? 1 : 0, r._gcMandState, r._gcSaysFrom].join('|'); }).join('\\n');")

# E. the To-Do line and the plan-room dates: the same verdict
rep("var m = (l.preBidMandatory === true || (F.preBid && F.preBid.mandatory === true)); out.push({ key: 'planroom:pb:' + l.id,",
    "var m = (function(){ try { var V = W._gcPreBidCore && W._gcPreBidCore.mandOf(l); if (V) return V.state === 'mandatory'; } catch (e) {} return false; })(); /* MANDFIX */ out.push({ key: 'planroom:pb:' + l.id,")
rep("  var mand = l.preBidMandatory === true || pbv.mandatory === true, place = s(l.preBidLocation || pbv.place);\n",
    "  var mand = (function(){ try { var V = W._gcPreBidCore && W._gcPreBidCore.mandOf(l); if (V) return V.state === 'mandatory'; } catch (e) {} return false; })(), place = s(l.preBidLocation || pbv.place);   /* MANDFIX */\n")

# F. the inbox item → the CRM lead: the sentence + any correction come along
rep("/* patch PREBID: a person's pre-bid stays */ l.bidNumber = s(it.bidNumber);",
    "/* patch PREBID: a person's pre-bid stays */ if (Array.isArray(it.preBidSays) && it.preBidSays.length) l.preBidSays = it.preBidSays.slice(-6); if (it.preBidMandFix && !(prev && prev.preBidMandFix && String(prev.preBidMandFix.at || '') > String(it.preBidMandFix.at || ''))) l.preBidMandFix = it.preBidMandFix;   /* MANDFIX */ l.bidNumber = s(it.bidNumber);")

# G. the lead's banner: what the words say + "Mandatory?" correction
rep("    + (s(m.source) && !old ? '<div class=\"src\">From: “' + esc(s(m.source).slice(0, 260)) + '”</div>' : '')\n",
    "    + (s(m.source) && !old ? '<div class=\"src\">From: “' + esc(s(m.source).slice(0, 260)) + '”</div>' : '')\n"
    "    + (!old ? '<div class=\"src\" data-gcpb-says=\"' + esc(m.mandState || '') + '\">' + (s(m.says) ? 'Says: “' + esc(s(m.says).slice(0, 260)) + '”' + (s(m.saysFrom) ? ' — ' + esc(m.saysFrom) : '') : s(m.saysFrom) ? esc(m.saysFrom) : 'Mandatory? The bid documents we have do not say.') + '</div>' : '')   /* MANDFIX */\n")
rep("    + (ctx.lead ? '<div class=\"bt\"><button type=\"button\" data-gcpb=\"edit\">✏️ Edit</button><button type=\"button\" data-gcpb=\"clear\">✕ Clear</button></div>' : '')\n",
    "    + (ctx.lead ? '<div class=\"bt\"><button type=\"button\" data-gcpb=\"edit\">✏️ Edit</button><button type=\"button\" data-gcpb=\"clear\">✕ Clear</button>' + (!old ? '<button type=\"button\" data-gcpb=\"mand\" data-gc-mand=\"' + esc(m.mandState || '') + '\">Mandatory?</button>' : '') + '</div>' : '')\n")
rep("  if (k === 'edit' || k === 'add') { UI.edit = key; UI.err = ''; return paint(true); }\n",
    "  if (k === 'edit' || k === 'add') { UI.edit = key; UI.err = ''; return paint(true); }\n"
    "  if (k === 'mand') { try { if (W._gcMandFix) W._gcMandFix.open({ leadId: id, _gcKind: 'prebid' }, box && box.querySelector('[data-gcpb=\"mand\"]')); } catch (e) { warn(e); } return; }   /* MANDFIX */\n")

open(path, 'w', encoding='utf-8').write(src)
print('patched')
