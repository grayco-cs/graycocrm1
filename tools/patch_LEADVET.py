#!/usr/bin/env python3
"""Idempotent patch LEADVET (owner 12/28: "customers replying back to our auto text is how we vet them quickly … replies go into the
projects notes so when we call we know more info"). Server: netlify/functions/_lib/leadvet.js. Here, index.html:
  1. a new block at the end = tools/leadvet_ui.js (marks, the box on the lead page, ↩ Bring back);
  2. the list rows show the mark, and a lead that replied goes to the top; 💬 Texts also shows their pictures;
  3. the Google box says it plainly when nobody answered.
tools/leadsui_hub.js and tools/leadpage_block.js get the same lines. Usage: python3 tools/patch_LEADVET.py [index.html]"""
import os, sys
H = os.path.dirname(os.path.abspath(__file__)); path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(H, '..', 'index.html')
rd = lambda p: open(p, encoding='utf-8').read()
def edit(p, pairs, must):
    src = orig = rd(p)
    for old, new, what in pairs:
        if new in src: continue
        if src.count(old) != 1:
            assert not must, ('LEADVET anchor', what, src.count(old)); continue
        src = src.replace(old, new)
    return orig, src
VM = "(W._gcLeadVet ? W._gcLeadVet.mark(l) : '') /* patch LEADVET */ + '</td>'\n"
R1 = ("(W._gcClaimWay ? W._gcClaimWay.leadRow(l) : '') /* patch CLAIMWAY */ + '</td>'\n", "(W._gcClaimWay ? W._gcClaimWay.leadRow(l) : '') /* patch CLAIMWAY */ + " + VM, 'row')
R2 = ("📝 ' + r.note.t + '</div>' : '') + '</td>'\n", "📝 ' + r.note.t + '</div>' : '') + " + VM, 'row, the copy')
CARD = ("    + '<div class=\"t\">' + srcIc(l) + ' ' + esc(s(l.name || l.title) || 'Lead') + '</div>'\n", "    + '<div class=\"t\">' + srcIc(l) + ' ' + esc(s(l.name || l.title) || 'Lead') + '</div>' + (W._gcLeadVet ? W._gcLeadVet.mark(l) : '')   /* patch LEADVET */\n", 'board')
ROW = [("  rows.sort(function(a, b){ if (k === 'due'", "  if (W._gcLeadVet && k === 'due') rows.forEach(function(x){ x.vu = W._gcLeadVet.up(x.l); });   /* patch LEADVET: they replied, nobody has it yet: first */\n  rows.sort(function(a, b){ if (k === 'due' && (a.vu || b.vu) && a.vu !== b.vu) return (b.vu || 0) - (a.vu || 0); if (k === 'due'", 'sort')]
GRP = [("if (i === 'gc-lead-said') return 'said'; if (i === 'gcpp-lead'", "if (i === 'gc-lead-vet') return ''; /* patch LEADVET */ if (i === 'gc-lead-said') return 'said'; if (i === 'gcpp-lead'", 'page')]
OLD_NW = "nw = !!have && have.getAttribute('data-id') === srv && have.getAttribute('data-vk') !== vk;   /* patch LEADVET: they answered while the page is open */"
NEW_NW = "VK = W._gcLeadVetSeen = W._gcLeadVetSeen || {}, nw = VK[srv] !== undefined && VK[srv] !== vk;   /* patch LEADVET: they answered since we last looked: get their words now */ VK[srv] = vk;"
if '__GC_PATCH_LEADVET__' in rd(path) and '--again' not in sys.argv:
    b0 = '<script id="gc-patch-leadvet">\n'; s = rd(path); i = s.index(b0) + len(b0); j = s.index('</script>', i)
    up = OLD_NW in s
    if not up and s[i:j].rstrip('\n') == rd(os.path.join(H, 'leadvet_ui.js')).rstrip('\n'): print('LEADVET: already patched'); sys.exit(0)
    s = s[:i] + rd(os.path.join(H, 'leadvet_ui.js')).rstrip('\n') + '\n' + s[j:]; s = s.replace(OLD_NW, NEW_NW); open(path, 'w', encoding='utf-8').write(s); print('LEADVET: block updated'); sys.exit(0)
orig, src = edit(path, [R1, CARD] + ROW + GRP + [
  ("|| liHasCall(l) || recTexted(l)); }", "|| liHasCall(l) || recTexted(l) || !!(W._gcLeadVet && W._gcLeadVet.of(l).st) /* patch LEADVET */); }", 'texts on every lead we texted'),
  ("  L = (Array.isArray(L) ? L : []).filter(function(e){ return e && s(e.text); }); if (!L.length) return '';", "  var PX = W._gcLeadVet ? W._gcLeadVet.pics : function(){ return ''; };   /* patch LEADVET: their pictures too */\n  L = (Array.isArray(L) ? L : []).filter(function(e){ return e && (s(e.text) || PX(e)); }); if (!L.length) return '';", 'pictures'),
  ("<div style=\"white-space:pre-wrap;overflow-wrap:anywhere\">' + esc(liMask(e.text)) + '</div></div>'; };", "<div style=\"white-space:pre-wrap;overflow-wrap:anywhere\">' + esc(liMask(e.text)) + '</div>' + PX(e) + '</div>'; };", 'bubble'),
  ("    b.innerHTML = h; b.style.display = '';\n", "    b.innerHTML = h; b.style.display = ''; if (W._gcLeadVet) W._gcLeadVet.fill(b);\n", 'fill'),
  ("    var srv = recSrv(l);\n    if (have && have.getAttribute('data-id') === srv) return; if (have) have.remove();\n", "    var srv = recSrv(l), vk = W._gcLeadVet ? s(W._gcLeadVet.of(l).st) + s(W._gcLeadVet.of(l).repliedAt) : '', VK = W._gcLeadVetSeen = W._gcLeadVetSeen || {}, nw = VK[srv] !== undefined && VK[srv] !== vk;   /* patch LEADVET: they answered since we last looked: get their words now */ VK[srv] = vk;\n    if (have && have.getAttribute('data-id') === srv && !nw) return; if (have) have.remove();\n", 'open page'),
  ("b.setAttribute('data-id', srv); b.setAttribute('data-lead', s(l.id));\n", "b.setAttribute('data-id', srv); b.setAttribute('data-vk', vk); b.setAttribute('data-lead', s(l.id));\n", 'open page 2'),
  ("    recFill(b, srv, false);\n  } catch (e) {}\n}\nSI.call(W, function(){ callBox(); saidBox(); }, 700);", "    recFill(b, srv, nw);\n  } catch (e) {}\n}\nSI.call(W, function(){ callBox(); saidBox(); if (W._gcLeadVet) W._gcLeadVet.box(); }, 700);", 'the same local check'),
  ("(bad ? 'Marked bad. Dispute it in Google within about 30 days to get the charge back.'", "(bad ? (W._gcLeadVet && W._gcLeadVet.bad(l) /* patch LEADVET */ ? 'No reply to our text. Google wants the real reason, and no reply is not one: hear the call first.' : 'Marked bad. Dispute it in Google within about 30 days to get the charge back.')", 'google words'),
  ("lsaLinkOf(l), s(l.lostReason), LS ? LS.sig(l) : ''].join('|');", "lsaLinkOf(l), s(l.lostReason), LS ? LS.sig(l) : '', s((l.vetBad || {}).at)].join('|');", 'google sig')], True)
i = src.rindex('</script>') + 9
src = src[:i] + '\n<script id="gc-patch-leadvet">\n' + rd(os.path.join(H, 'leadvet_ui.js')).rstrip('\n') + '\n</script>' + src[i:]
open(path, 'w', encoding='utf-8').write(src)
if len(sys.argv) < 2:
    for f, e in (('leadsui_hub.js', [R2] + ROW), ('leadpage_block.js', GRP)):
        p = os.path.join(H, f); o, n = edit(p, e, False)
        if n != o: open(p, 'w', encoding='utf-8').write(n); print('  tools/' + f)
print('LEADVET: patched')
