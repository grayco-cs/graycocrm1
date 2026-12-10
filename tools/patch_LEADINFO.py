#!/usr/bin/env python3
"""Idempotent patch LEADINFO (owner 12/10: "i need the messages and what they say on websites phone calls recordings for calls
voicemails etc when we get the lead text so i know some info on the project before i call back").
The server side (the lead texts, the push, the 🔔 notice) is netlify/functions/_lib/leadinfo.js. Here, the lead window:
  · "💬 What they said" at the top (under the 🎧 Call box when there is one): the source, the customer's own words in full (the
    website form / e-mail / text / Google message / what they said to the call screening), the key facts (service, address, best
    time, insurance claim yes / no), the phone (tap to call). Card / bank / SSN-like numbers are masked. Local data only (the lead
    and the Lead Inbox copy the page already has) — no cloud call; it runs in the 🎧 Call box's existing local check (no new timer).
  · the 🎧 Call box (▶ Play through the signed-in call-recording function) also shows for any lead whose Lead Inbox copy has a
    recording / transcript; the full transcript is open (not folded); "Transcript not ready yet" while it is on its way.
  · the "🔔 new for you" card shows the customer's own words first.
usage: python3 tools/patch_LEADINFO.py [repo root]"""
import sys, os
root = sys.argv[1] if len(sys.argv) > 1 else '.'
MARK = 'patch LEADINFO'

def once(src, a, b, what):
    c = src.count(a)
    assert c == 1, 'LEADINFO %s: expected 1 of %r, found %d' % (what, a[:90], c)
    return src.replace(a, b)

P = os.path.join(root, 'index.html')
s = open(P, encoding='utf-8').read()
if MARK in s:
    print('already patched'); sys.exit(0)

s = once(s, "function recLeadOk(l){ var ex = (l && l.leadExtra) || {}; return !!l && (lsaAny(l) || !!(l.missedCall || ex.missedCall || l.callSid || ex.callSid) || /missed call/i.test(s(l.source))); }",
            "function recLeadOk(l){ var ex = (l && l.leadExtra) || {}; return !!l && (lsaAny(l) || !!(l.missedCall || ex.missedCall || l.callSid || ex.callSid) || /missed call/i.test(s(l.source)) || liHasCall(l)); }   /* patch LEADINFO: + any lead with a recording / transcript */",
            'recLeadOk')
s = once(s, "'<details style=\"margin-top:4px\"><summary style=\"cursor:pointer;color:#1d4ed8;font-size:13px\">Full transcript</summary>",
            "'<details open style=\"margin-top:4px\"><summary style=\"cursor:pointer;color:#1d4ed8;font-size:13px\">Full transcript</summary>",
            'transcript open')
s = once(s, "+ (i.txError && !i.transcript ? '<div style=\"font-size:12.5px;color:#b91c1c\">Transcript: ' + esc(i.txError) + '</div>' : '')",
            "+ (i.txError && !i.transcript ? '<div style=\"font-size:12.5px;color:#b91c1c\">Transcript: ' + esc(i.txError) + '</div>' : '')"
            " + ((recs.length || i.google) && !i.transcript && !i.txError && st.transcribe ? '<div data-rec-wait style=\"font-size:12.5px;color:#64748b;margin-top:4px\">📝 Transcript not ready yet — it shows here when it is.</div>' : '')",
            'transcript wait')

s = once(s, "'<div data-rec-sum style=\"margin-top:6px;font-size:13.5px;color:#0f172a\">📝 ' + esc(i.transcript.summary || '') + '",
            "'<div data-rec-sum style=\"margin-top:6px;font-size:13.5px;color:#0f172a\">' + (s(i.transcript.summary) ? '📝 ' + esc(i.transcript.summary) : '') + '",
            'no empty summary')

BLOCK = r"""
/* patch LEADINFO (owner 12/10: "i need the messages and what they say on websites phone calls recordings for calls voicemails etc when we
   get the lead text so i know some info on the project before i call back"): "💬 What they said" at the top of the lead window — the source,
   the customer's own words in full, the key facts and the phone. Local data only (the lead + its Lead Inbox copy); the lead text carries
   the first ~300 characters of the same words (server: _lib/leadinfo.js). */
var LI_C = { raw: null, by: {} };
var LI_SYS = /^(missed call \d{4}-|a potential customer (called|messaged)|a google local services|text message \d|referred by .{1,80}\(grayco referral program)/i;
function liInbox(l){
  var id = s(l && (l.inboxId || l.leadInboxId || l.fromInbox)); if (!id) return null;
  try { var raw = localStorage.getItem('gc_ldi_cache_v2'); if (raw !== LI_C.raw) { LI_C.raw = raw; LI_C.by = {}; var k = raw ? JSON.parse(raw) : null; (k && Array.isArray(k.items) ? k.items : []).forEach(function(x){ if (x && x.id && !LI_C.by[x.id]) LI_C.by[x.id] = x; }); } } catch (e) {}
  return LI_C.by[id] || null;
}
function liObj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function liMerge(l){ var it = liInbox(l) || {}; return { l: l || {}, it: it, ex: Object.assign({}, liObj(it.leadExtra), liObj(l && l.leadExtra)), said: Object.assign({}, liObj(it.said), liObj(liObj(it.leadExtra).said), liObj(l && l.said), liObj(liObj(l && l.leadExtra).said)) }; }
function liHasCall(l){ var m = liMerge(l), ex = m.ex; return (Array.isArray(ex.callRecs) && ex.callRecs.length > 0) || !!(ex.callTranscript && s(ex.callTranscript.text)) || /^https:\/\//.test(s(ex.lsaRecUrl)); }
function liMask(t){
  t = String(t == null ? '' : t);
  t = t.replace(/\b(routing|account|acct|a\/c|bank)(\s*(?:no\.?|number|num|#))?\s*[:#]?\s*\d[\d -]{3,}\d/gi, function(m, k, n){ return k + (n || '') + ' [number hidden]'; });
  t = t.replace(/\b\d{3}[- ]\d{2}[- ]\d{4}\b/g, '[number hidden]');
  return t.replace(/\d(?:[ -]?\d){8,}/g, function(m){ var d = m.replace(/\D/g, '').length; return d === 9 || (d >= 12 && d <= 19) ? '[number hidden]' : m; });
}
function liText(t){ t = String(t == null ? '' : t); if (/<[a-z!\/][^>]*>/i.test(t)) { var x = D.createElement('div'); x.innerHTML = t.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>|<\/(p|div|li)>/gi, '\n'); t = x.textContent || ''; } return liMask(t).replace(/\n{3,}/g, '\n\n').trim(); }
function liInfo(l){
  var m = liMerge(l), ex = m.ex, it = m.it, said = m.said, src = s(l.source || l.leadSource || it.source || ex.leadSource), label = '', words = '';
  var lt = Array.isArray(ex.lsaTexts) ? ex.lsaTexts.filter(Boolean) : [];
  if (lt.length) { label = 'Google LSA message'; words = lt.join('\n'); }
  else if (s(ex.textBody || l.textBody || it.textBody)) { label = 'Text message'; words = s(ex.textBody || l.textBody || it.textBody); }
  else if (s(ex.callerSaid || l.callerSaid)) { label = 'Said on the call'; words = s(ex.callerSaid || l.callerSaid); }
  else { var c = [said.message, it.message, l.message, it.scope, l.scope].map(s).filter(function(x){ return x && !LI_SYS.test(x); })[0] || '';
    if (c) { words = c; label = /e-?mail|leads@|bids@|claims@/i.test(src) ? 'E-mail' : (l.websiteLead || ex.websiteLead || /^website/i.test(src)) ? 'Website form' : /google\s*lsa|local services/i.test(src) ? 'Google LSA' : (src || 'Message'); } }
  var facts = [], svc = s(said.service || ex.service || ex.lsaJob || l.service || l.projectType || l.websiteForm || ex.websiteForm);
  if (svc) facts.push(['🔧', svc]);
  var where = [s(l.address || it.address), [s(l.city || it.city), s(l.state || it.state)].filter(Boolean).join(', ')].filter(Boolean).join(', ');
  if (where) facts.push(['📍', where]);
  if (s(said.bestTime)) facts.push(['🕒', 'Best time: ' + s(said.bestTime)]);
  var cl = low(said.claim || said.claimFiled || ex.claimFiled || l.claimFiled);
  if (/^(y|yes|true|filed|already)/.test(cl)) facts.push(['🧾', 'Insurance claim: yes']); else if (/^(n|no|false|not)/.test(cl)) facts.push(['🧾', 'Insurance claim: no']);
  var c0 = liObj(l.contact), ph = s(l.phone || l.clientPhone || c0.phone || liObj(it.contact).phone || ex.smsFrom).replace(/\D/g, '').slice(-10);
  return { label: label, words: liText(words), facts: facts, phone: ph.length === 10 ? ph : '', src: src };
}
function liWords(l){ try { var i = liInfo(l); return i.words; } catch (e) { return ''; } }
function liHtml(l){
  var i = liInfo(l); if (!i.words && !i.facts.length) return '';
  return '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px"><b>💬 What they said</b><span style="font-size:12.5px;color:#64748b">' + esc(i.label || i.src || 'Lead') + '</span>'
    + (i.phone ? '<a href="tel:' + esc(i.phone) + '" data-li-tel style="margin-left:auto;font-weight:700;color:#1d4ed8;text-decoration:none">📞 ' + esc(recTidy(i.phone)) + '</a>' : '') + '</div>'
    + (i.words ? '<div data-li-words style="white-space:pre-wrap;font-size:14px;line-height:1.45;color:#1f2937;background:#fff;border-left:3px solid #d4a017;padding:7px 10px;margin-top:6px;max-height:260px;overflow:auto">' + esc(i.words) + '</div>' : '')
    + (i.facts.length ? '<div data-li-facts style="font-size:13px;color:#334155;margin-top:6px;line-height:1.5">' + i.facts.map(function(f){ return f[0] + ' ' + esc(f[1]); }).join(' · ') + '</div>' : '');
}
function saidBox(){
  try {
    var d = D.getElementById('gcl-drawer'); if (!d || !d.getClientRects().length) return;
    var H = W._gcLeadsHub, id = H && H.ui && H.ui().open, l = id && lead(id), have = d.querySelector('#gc-lead-said');
    if (!l) { if (have) have.remove(); return; }
    var h = liHtml(l), sig = s(l.id) + '|' + h.length + '|' + h.slice(0, 40);
    if (!h) { if (have) have.remove(); return; }
    var rec = d.querySelector('#gc-call-rec'), dis = d.querySelector('#gc-lsa-dispute'), anchor = rec && rec.parentElement === d ? rec : dis && dis.parentElement === d ? dis : null;
    if (have && have.getAttribute('data-sig') === sig && (anchor ? have.previousElementSibling === anchor : have === d.firstChild)) return;
    if (have) have.remove();
    var b = D.createElement('div'); b.id = 'gc-lead-said'; b.setAttribute('data-sig', sig);
    b.style.cssText = 'margin:0 0 10px;padding:10px 12px;border-radius:10px;border:1px solid #e9c46a;background:#fffbeb;font:14px Inter,Arial,sans-serif;color:#1f2937';
    b.innerHTML = h;
    if (anchor) anchor.insertAdjacentElement('afterend', b); else d.insertBefore(b, d.firstChild);
  } catch (e) {}
}
W._gcLeadSaid = { info: liInfo, words: liWords, html: liHtml, mask: liMask };   /* patch LEADINFO */
"""
s = once(s, "W._gcCallRec = { info: function(id){ return recGet(id, true); }, html: recHtml };\n",
            "W._gcCallRec = { info: function(id){ return recGet(id, true); }, html: recHtml };\n" + BLOCK.lstrip('\n'),
            'said box')
s = once(s, "    var msg = s(l.message || l.notes || l.scope || l.description), ph = s(l.phone || l.clientPhone), ad = s(l.address);",
            "    var msg = s((W._gcLeadSaid && W._gcLeadSaid.words(l)) || l.message || l.notes || l.scope || l.description), ph = s(l.phone || l.clientPhone), ad = s(l.address);   /* patch LEADINFO: the customer's own words first */",
            'new-lead card')
s = once(s, "SI.call(W, callBox, 700);\n", "SI.call(W, function(){ callBox(); saidBox(); }, 700);   /* patch LEADINFO: the same local check, no new timer */\n", 'one timer')
open(P, 'w', encoding='utf-8').write(s)
print('patched index.html (' + MARK + ')')
