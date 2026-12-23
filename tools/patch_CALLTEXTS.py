#!/usr/bin/env python3
"""patch CALLTEXTS (owner 12/23: "all voicemails and texts from calls let us hear from crm so we can qualify that lead"):
   the lead's Call box also shows the texts with that caller and, for a call or text lead that is not from Google, Good lead / Not a lead;
   a voicemail on a job plays right inside Messages. Idempotent."""
import sys
def sub(t, a, b, what):
    if b in t: return t, 0
    if t.count(a) != 1: sys.exit('patch_CALLTEXTS: anchor for ' + what + ' found ' + str(t.count(a)) + ' times')
    return t.replace(a, b), 1
REPL = [
 ("|| liHasCall(l)); }   /* patch LEADINFO: + any lead with a recording / transcript */",
  "|| liHasCall(l) || recTexted(l)); }   /* patch LEADINFO: + any lead with a recording / transcript */\n"
  "/* patch CALLTEXTS: a lead that texted us, and the two answers for a call / text lead that is not Google's */\n"
  "function recTexted(l){ var m = liMerge(l), ex = m.ex; return (Array.isArray(ex.textLog) && ex.textLog.length > 0) || !!s(ex.smsFrom); }\n"
  "function recWhen(t){ var d = Date.parse(t); if (!isFinite(d)) return ''; try { return new Date(d).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } }\n"
  "function recTextsHtml(L){\n"
  "  L = (Array.isArray(L) ? L : []).filter(function(e){ return e && s(e.text); }); if (!L.length) return '';\n"
  "  var row = function(e){ var out = e.dir === 'out'; return '<div style=\"margin-top:6px;padding:7px 10px;border-radius:10px;max-width:88%;' + (out ? 'margin-left:auto;background:#e0f2fe' : 'background:#fff;border:1px solid #e2e8f0') + '\"><div style=\"font-size:12px;color:#64748b\">' + esc(out ? (s(e.who) || 'GrayCo') : e.dir === 'call' ? 'Said on the call' : 'Customer') + (recWhen(e.at) ? ' · ' + esc(recWhen(e.at)) : '') + '</div><div style=\"white-space:pre-wrap;overflow-wrap:anywhere\">' + esc(liMask(e.text)) + '</div></div>'; };\n"
  "  var old = L.slice(0, -4), last = L.slice(-4);\n"
  "  return '<div data-rec-texts style=\"margin-top:10px\"><b>💬 Texts</b>' + (old.length ? '<details style=\"margin-top:4px\"><summary style=\"cursor:pointer;color:#1d4ed8;font-size:13px\">Earlier texts (' + old.length + ')</summary>' + old.map(row).join('') + '</details>' : '') + last.map(row).join('') + '</div>';\n"
  "}\n"
  "function recCanMark(l){ var Q = W._gcLeadMake; try { return !!(Q && Q.canAct && Q.canAct(l) && !(Q.waiting && Q.waiting(l))); } catch (e) { return false; } }\n"
  "function recMarkHtml(l){\n"
  "  if (!l || lsaAny(l) || l.archived || !W._gcLeadWatch || !W._gcLeadWatch.core || !recCanMark(l)) return '';\n"
  "  if (l.lwMade && l.lwMade.at) return '<div data-rec-marked style=\"margin-top:10px;font-weight:700;color:#166534\">✓ Good lead' + (s(l.lwMade.by) ? ' (' + esc(l.lwMade.by) + ')' : '') + '</div>';\n"
  "  var B = REC_BTN + 'min-height:44px;';\n"
  "  return '<div data-rec-mark style=\"margin-top:10px\"><div style=\"display:flex;flex-wrap:wrap;gap:8px\"><button type=\"button\" data-rec-good style=\"' + B + 'border:1px solid #166534;background:#166534;color:#fff\">👍 Good lead</button><button type=\"button\" data-rec-not style=\"' + B + 'border:1px solid #cbd5e1;background:#fff;color:#111827\">Not a lead</button></div>'\n"
  "    + '<div data-rec-why hidden style=\"margin-top:8px\"><div style=\"font-weight:700;font-size:13px;margin-bottom:4px\">Why not?</div><div style=\"display:flex;flex-wrap:wrap;gap:6px\">' + ['Spam or wrong number', 'Only had a question', 'Outside our area', 'Work we do not do', 'Already a lead'].map(function(w){ return '<button type=\"button\" data-rec-reason=\"' + w + '\" style=\"' + B + 'border:1px solid #cbd5e1;background:#fff;color:#111827\">' + w + '</button>'; }).join('') + '</div></div></div>';\n"
  "}", 'who sees the box'),
 ("function recHtml(o){\n  if (!o || !o.ok || !o.info) return '';", "function recHtml(o, l){\n  if (!o || !o.ok || !o.info) return '';\n  var texts = recTextsHtml(o.info.log), mark = recMarkHtml(l);", 'the box start'),
 ("  if (!bits.length && !acts && !tx && !hint) return '';\n  return '<b>🎧 Call</b>'", "  if (!bits.length && !acts && !tx && !hint && !texts) return '';\n  return '<b>🎧 Call' + (texts ? ' and texts' : '') + '</b>'", 'the box title'),
 ("<div data-rec-msg style=\"font-size:12.5px;color:#b91c1c\"></div>' + hint;\n}", "' + texts + mark + '<div data-rec-msg style=\"font-size:12.5px;color:#b91c1c\"></div>' + hint;\n}", 'the texts'),
 ("    var h = recHtml(o); if (!h) {", "    var h = recHtml(o, b.id === 'gc-call-rec' ? lead(s(b.getAttribute('data-lead'))) : null); if (!h) {", 'the lead for the buttons'),
 ("b.id = 'gc-call-rec'; b.setAttribute('data-id', srv);", "b.id = 'gc-call-rec'; b.setAttribute('data-id', srv); b.setAttribute('data-lead', s(l.id));", 'the lead id'),
 ("  var t = e.target && e.target.closest ? e.target.closest('[data-rec-play],[data-rec-tx]') : null; if (!t) return;\n  var box = t.closest('[data-rec-id]'); if (!box) return;\n  e.preventDefault(); e.stopPropagation();\n",
  "  var t = e.target && e.target.closest ? e.target.closest('[data-rec-play],[data-rec-tx],[data-rec-good],[data-rec-not],[data-rec-reason]') : null; if (!t) return;\n  var box = t.closest('[data-rec-id]'); if (!box) return;\n  e.preventDefault(); e.stopPropagation();\n"
  "  if (t.hasAttribute('data-rec-not')) { var wy = box.querySelector('[data-rec-why]'); if (wy) wy.hidden = !wy.hidden; return; }\n"
  "  if (t.hasAttribute('data-rec-good') || t.hasAttribute('data-rec-reason')) {   /* patch CALLTEXTS: the same fields as Make it a lead / Not a lead (archived with the reason, never deleted) */\n"
  "    var lid = s(box.getAttribute('data-lead')), C = W._gcLeadWatch && W._gcLeadWatch.core, H = W._gcLeadsHub, Q = W._gcLeadMake, me = Q && Q.who ? Q.who() : {}, was0 = t.textContent, m0 = box.querySelector('[data-rec-msg]'); if (!C || !H || typeof H.patchLead !== 'function' || !recCanMark(lead(lid))) return;\n"
  "    var good = t.hasAttribute('data-rec-good'), why = t.getAttribute('data-rec-reason'); t.disabled = true; t.textContent = 'Saving…';\n"
  "    Promise.resolve(H.patchLead(lid, function(x){ Object.assign(x, good ? C.makeFields(x, me, Date.now()) : C.notLeadFields(x, why, me, Date.now())); })).then(function(ok){ return ok !== false; }, function(){ return false; }).then(function(ok){\n"
  "      if (!ok) { t.disabled = false; t.textContent = was0; if (m0) m0.textContent = 'Could not save. Try again.'; return; }\n"
  "      var mk = box.querySelector('[data-rec-mark]'); if (mk) mk.outerHTML = '<div data-rec-marked style=\"margin-top:10px;font-weight:700;color:' + (good ? '#166534\">✓ Good lead' : '#475569\">Not a lead: ' + esc(why) + '. Moved to Archived.') + '</div>'; });\n"
  "    return;\n  }\n", 'the buttons'),
 ("W._gcLeadMake = { waiting: waiting,", "W._gcLeadMake = { who: who, waiting: waiting,", 'who pressed it'),
]
MSG = [
 ("function fileHtml(f, n){ var im =", "function fileHtml(f, n){ if (f.ref && (/\\.(mp3|m4a|wav)$/i.test(s(f.name)) || /^audio\\//.test(s(f.type)))) return '<button type=\"button\" class=\"mo-file\" data-mo=\"play\" data-ref=\"' + esc(f.ref) + '\">▶ ' + esc(s(f.name).replace(/\\.\\w+$/, '') || 'Play') + '</button>'; var im =", 'the voicemail in Messages'),
 ("    if (a === 'file') { var r = b.getAttribute('data-ref')", "    if (a === 'play') { b.disabled = true; Promise.resolve(W._gcFileBlob(b.getAttribute('data-ref'))).then(function(bl){ var au = document.createElement('audio'); au.controls = true; au.autoplay = true; au.style.cssText = 'display:block;width:100%;max-width:320px;margin-top:6px'; au.src = URL.createObjectURL(new Blob([bl], { type: 'audio/mpeg' })); b.replaceWith(au); }).catch(function(x3){ b.disabled = false; warn(x3); }); return; }   /* patch CALLTEXTS */\n    if (a === 'file') { var r = b.getAttribute('data-ref')", 'playing it'),
]
n = 0
t = open('index.html', encoding='utf-8').read()
for a, b, w in REPL + MSG: t, k = sub(t, a, b, w); n += k
if n: open('index.html', 'w', encoding='utf-8').write(t)
u = open('tools/msgone_block.js', encoding='utf-8').read(); m = 0
for a, b, w in MSG: u, k = sub(u, a, b, w + ' (copy)'); m += k
if m: open('tools/msgone_block.js', 'w', encoding='utf-8').write(u)
print('CALLTEXTS: ' + ('patched ' + str(n + m) if n + m else 'already patched'))
