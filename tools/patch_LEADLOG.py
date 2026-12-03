#!/usr/bin/env python3
"""Idempotent patch LEADLOG: what staff do to reach a lead shows on the lead (owner 12/3: "when we reach out via email here
it should log that the calls and texts when we reach out to leads").

The lead window's Contact row (Leads tab):
  ✉️ E-mail  — Gmail opens as before, with the lead's CRM copy address in Bcc (lead+<lead>@in.grayco-cs.com). The e-mail as
               sent lands in Notes & activity as "✉️ E-mail to <name> — subject — first lines…" (tap to read it all); the lead's
               replies too (the e-mail-history copy / the All GrayCo e-mail index, matched by the lead's address). Server:
               bid-inbox.js + _lib/leadlog.js keep it; lead-mail.js hands it to the lead window (staff only).
  📞 Call / 💬 Text — the phone's dialer / messages open as before; coming back to the CRM shows an inline strip on the lead:
               Call → ✅ Answered / 📵 No answer / 📼 Left voicemail (+ optional note); Text → "What did you send?" + Save.
               One tap saves it on the "📞 Called from the Leads tab" entry with who / when; ignored → the plain entry stays.
  🏢 Text from the GrayCo number — when the CRM's texting is there: the text goes from the GrayCo number (texts.js, the
               existing data-entry-mode rules: "⏸ won't be sent — data-entry mode") and is logged on the lead.
  Any of these marks the lead ✅ Contacted (first-contact time) when it is not already; the "Not contacted" count follows.
No popups, no timers that reach the cloud (the lead window asks for its e-mail when it opens, when you come back after
✉️ E-mail, or on "↻ Check for e-mail").
Every find-string must occur exactly once. Usage: python3 tools/patch_LEADLOG.py [index.html]
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* patch LEADLOG'
if MARK in src:
    print('LEADLOG: already patched'); sys.exit(0)

def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, ('LEADLOG find-string count != 1', n, old[:90])
    src = src.replace(old, new)

# 1. ✉️ E-mail carries the lead's CRM copy address (Bcc); 🏢 Text from the GrayCo number
rep("""data-d="log" data-k="email" target="_blank" rel="noopener" href="https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(c.email) + '&su=' + encodeURIComponent(s(l.name || l.title)) + '">✉️ E-mail</a>' : '')""",
    """data-d="log" data-k="email" target="_blank" rel="noopener" href="' + esc(llMailHref(l, c)) + '" title="Opens Gmail with this lead\\'s CRM copy address in Bcc — keep it there and the e-mail is saved on the lead">✉️ E-mail</a>' : '')   """ + MARK + """: the Bcc */
    + (c.phone && W._gcTexts ? '<button type="button" class="b" data-d="llgc">🏢 Text from the GrayCo number</button>' : '')""")

# 2. the caption says what gets logged; the return strip / GrayCo-number box live under it
rep("""<div class="note">Calls, texts and e-mails you start here are logged on the lead.</div></section>'""",
    """<div class="note gcll-cap">' + LL_CAP + (c.email ? ' <button type="button" class="gcll-lnk" data-d="llcheck">↻ Check for e-mail</button>' : '') + '</div>' + llStrip(l, c) + '</section>'   """ + MARK + """ */""")

# 3. Notes & activity: the logged e-mails (expandable); the bare "E-mailed from the Leads tab" goes once the real e-mail is there
rep("""arr(l.activity).forEach(function(h){ tl.push({ at: h.at, t: ({ call: '📞'""",
    """llEntries(l).forEach(function(m){ tl.push({ at: m.at, html: llHtml(l, c, m), by: m.dir === 'out' ? s(m.from && (m.from.name || m.from.email)) : '' }); });   """ + MARK + """ */
  arr(l.activity).forEach(function(h){ if (llHideTap(l, h)) return; tl.push({ at: h.at, t: ({ call: '📞'""")
rep("""return '<li>' + esc(h.t) + ' <i>'""", """return '<li>' + (h.html || esc(h.t)) + ' <i>'""")

# 4. the taps
rep("""  if (k === 'log') { var kind = t.getAttribute('data-k'); patchLead(l.id, function(x){ logAct(x, kind, ({ call: 'Called', text: 'Texted', email: 'E-mailed' }[kind]) + ' from the Leads tab'); if (!s(x.lastContact)) x.lastContact = nowIso(); }); return; }""",
    """  if (k === 'log') { llTap(l, t.getAttribute('data-k')); return; }   """ + MARK + """: logged + ✅ Contacted; the strip on the way back */
  if (/^ll/.test(k) && llClick(l, k, t)) return;""")

# 5. the lead window asks for its e-mail when it opens; what is typed in the strip survives a redraw
rep("""  if (UI.open !== id) SC = { mode: 'manual', text: s(l.subScope), busy: false, err: '' };""",
    """  if (UI.open !== id) SC = { mode: 'manual', text: s(l.subScope), busy: false, err: '' };
  if (UI.open !== id) later(function(){ llFetch(id, false); }, 0);   """ + MARK + """ */""")
rep("""  var top = d.scrollTop, html = drawerHtml(l), nob = !showBid(l);""", """  var llF = llFocus(d), top = d.scrollTop, html = drawerHtml(l), nob = !showBid(l);""")
rep("""d.scrollTop = top;   /* patch LEADBULK: 🏢 Bidding to hides with ⏰ Bid */""", """d.scrollTop = top; llRefocus(d, llF);   /* patch LEADBULK: 🏢 Bidding to hides with ⏰ Bid */""")
rep("""d.addEventListener('input', function(ev){ if (ev.target.getAttribute('data-d') === 'scope') SC.text = ev.target.value; });""",
    """d.addEventListener('input', function(ev){ if (ev.target.getAttribute('data-d') === 'scope') SC.text = ev.target.value; if (ev.target.hasAttribute('data-gcll-in')) llInput(ev.target); });""")

# 6. the code
BLOCK = MARK + r""" (owner 12/3: "when we reach out via email here it should log that the calls and texts when we reach out to leads") ──
   ✉️ E-mail: Gmail with lead+<lead>@in.grayco-cs.com in Bcc → bid-inbox.js / _lib/leadlog.js keep the e-mail as sent and the
   lead's replies; lead-mail.js hands them here (asked when the lead window opens, when you come back after ✉️, or ↻).
   📞 / 💬: the tap is logged at once ("Called from the Leads tab"); back in the CRM (visibilitychange / focus — or 2.5 s later when
   the page never left) the lead shows an inline strip: Answered / No answer / Left voicemail + note, or "What did you send?".
   Any outreach marks the lead ✅ Contacted (first-contact time). No popups; nothing here runs on a timer against the cloud. */
var LL_CAP = '📞 Call / 💬 Text: when you come back to the CRM, tap how it went (or what you texted) — it is saved under Notes &amp; activity with your name and the time. ✉️ E-mail: the e-mail you send (keep the CRM copy address in Bcc) and the lead\'s replies show under Notes &amp; activity. Any of these marks the lead ✅ Contacted.';
var LLG = { log: {}, pend: null, mail: null, gc: {}, st: null };
try { var llP0 = JSON.parse(sessionStorage.getItem('gc_leadlog_pend') || 'null'); if (llP0 && llP0.id && Date.now() - (+llP0.t || 0) < 3 * 3600e3) LLG.pend = llP0; } catch (e) {}
function llSave(){ try { if (LLG.pend) sessionStorage.setItem('gc_leadlog_pend', JSON.stringify(LLG.pend)); else sessionStorage.removeItem('gc_leadlog_pend'); } catch (e) {} }
function llTok(id){ return low(id).replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60); }
function llAddr(id){ var t = llTok(id); return t ? 'lead+' + t + '@in.grayco-cs.com' : ''; }
function llMailHref(l, c){ var b = llAddr(l.id); return 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(c.email) + '&su=' + encodeURIComponent(s(l.name || l.title)) + (b ? '&bcc=' + encodeURIComponent(b) : ''); }
function llFirst(x, at, who){ x.lastContact = at; if (!s(x.contactedAt)) { x.contactedAt = at; x.contactedBy = who || myName() || myEmail(); } if (stageOf(x) === 'New Lead') { x.stage = 'Contacted'; x.stageChangedAt = at; } }
function llAct(x, aid, type, text){
  var a = arr(x.activity).slice(), i = -1; a.forEach(function(h, k){ if (h && aid && h.id === aid) i = k; });
  if (i >= 0) a[i] = Object.assign({}, a[i], { text: s(text).slice(0, 500), savedAt: nowIso(), savedBy: myName() || myEmail() });
  else a.push({ id: aid || ('LL' + Date.now().toString(36)), type: type, text: s(text).slice(0, 500), at: nowIso(), by: myName() || myEmail() });
  x.activity = a.slice(-200);
}
function llPaint(){ var p = LLG.pend; if (p && UI.open === p.id && D.getElementById('gcl-drawer')) openDrawer(p.id); }
function llTap(l, kind){
  kind = /^(call|text|email)$/.test(kind) ? kind : 'call';
  var at = nowIso(), aid = 'LL' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  patchLead(l.id, function(x){ var a = arr(x.activity).slice(); a.push({ id: aid, type: kind, text: ({ call: 'Called', text: 'Texted', email: 'E-mailed' }[kind]) + ' from the Leads tab', at: at, by: myName() || myEmail(), tap: 1 }); x.activity = a.slice(-200); llFirst(x, at); });
  if (kind === 'email') { LLG.mail = { id: l.id, t: Date.now(), away: false }; return; }
  LLG.pend = { id: l.id, kind: kind, aid: aid, t: Date.now(), back: false, away: false, note: '' }; llSave();
  later(function(){ var p = LLG.pend; if (p && p.aid === aid && !p.away && !p.back) { p.back = true; llSave(); llPaint(); } }, 2500);   /* the page never left (a desktop) */
}
function llAway(){ var p = LLG.pend; if (p && !p.back) { p.away = true; llSave(); } if (LLG.mail) LLG.mail.away = true; }
function llBack(){
  var p = LLG.pend; if (p && p.away && !p.back) { p.back = true; llSave(); llPaint(); }
  var m = LLG.mail; if (m && m.away) { LLG.mail = null; llFetch(m.id, true); }
}
D.addEventListener('visibilitychange', function(){ if (D.hidden) llAway(); else llBack(); });
W.addEventListener('blur', llAway); W.addEventListener('focus', llBack);
function llEntries(l){ return arr((LLG.log[s(l && l.id)] || {}).list); }
function llHideTap(l, h){
  if (!h || h.type !== 'email' || !(h.tap || /from the Leads tab$/.test(s(h.text)))) return false;
  var t0 = Date.parse(h.at); if (!isFinite(t0)) return false;
  return llEntries(l).some(function(m){ var t = Date.parse(m.at); return m.dir === 'out' && t >= t0 - 5 * 60e3 && t <= t0 + 6 * 3600e3; });
}
function llHtml(l, c, m){
  var nm = s(c && c.name) || s(l.client || l.contactName) || 'the lead', f = m.from || {}, txt = s(m.text), one = txt.replace(/\s+/g, ' ').trim();
  var who = m.dir === 'out' ? '✉️ E-mail to ' + nm : '✉️ E-mail from ' + (s(f.name) || nm);
  var files = arr(m.files).length ? '<div class="note">📎 ' + esc(arr(m.files).join(', ')) + '</div>' : '';
  return '<details class="gcll-em"><summary>' + esc(who) + (s(m.subject) ? ' — <b>' + esc(m.subject) + '</b>' : '') + (one ? ' — <span class="gcll-sn">' + esc(one.slice(0, 90)) + (one.length > 90 ? '…' : '') + '</span>' : '') + '</summary>'
    + '<div class="gcll-emb"><div class="note">' + esc((m.dir === 'out' ? 'From ' + (s(f.name) || s(f.email)) : 'From ' + [s(f.name), s(f.email)].filter(Boolean).join(' ')) + (arr(m.to).length ? ' · To ' + arr(m.to).join(', ') : '')) + '</div>'
    + '<div class="gcll-txt">' + (txt ? esc(txt) : '<i>(no text)</i>') + '</div>' + files + (m.snippet ? '<div class="note">The first lines only — the whole e-mail is in Gmail.</div>' : '') + '</div></details>';
}
function llFetch(id, force){
  id = s(id); if (!id) return;
  var c0 = LLG.log[id]; if (c0 && c0.busy) return; if (c0 && !force && Date.now() - c0.at < 60000) return;
  var prev = c0 ? c0.list : [];
  LLG.log[id] = { at: Date.now(), busy: true, list: prev };
  fn('lead-mail?lead=' + encodeURIComponent(id)).then(function(j){
    var list = arr(j && j.entries).filter(function(m){ return m && m.id && m.at; });
    LLG.log[id] = { at: Date.now(), list: list };
    if (JSON.stringify(list) !== JSON.stringify(prev) && UI.open === id && D.getElementById('gcl-drawer')) openDrawer(id);
    llContacted(id, list);
  }, function(){ LLG.log[id] = { at: Date.now(), list: prev }; });
}
function llContacted(id, list){
  var out = arr(list).filter(function(m){ return m.dir === 'out'; }).sort(function(a, b){ return s(a.at).localeCompare(s(b.at)); });
  if (!out.length) return;
  var l = leads().filter(function(x){ return x.id === id; })[0]; if (!l || s(l.contactedAt)) return;
  patchLead(id, function(x){ if (s(x.contactedAt)) return false; llFirst(x, out[0].at, s(out[0].from && (out[0].from.name || out[0].from.email))); if (s(x.lastContact) < s(out[out.length - 1].at)) x.lastContact = out[out.length - 1].at; });
}
function llStrip(l, c){
  var p = LLG.pend, h = '';
  if (p && p.back && p.id === l.id) {
    if (p.kind === 'call') h = '<div class="gcll-strip" data-gcll="call" role="group" aria-label="How did the call go?"><div class="gcll-h"><span>📞 How did the call go?</span><button type="button" class="gcll-x" data-d="llx" aria-label="Not now">✕</button></div>'
      + '<input type="text" data-gcll-in="note" maxlength="300" placeholder="Note (optional) — what they said, what is next" aria-label="Call note" value="' + esc(p.note) + '">'
      + '<div class="gcll-row">' + [['answered', '✅ Answered'], ['noanswer', '📵 No answer'], ['vm', '📼 Left voicemail']].map(function(o){ return '<button type="button" class="gcll-b" data-d="llout" data-o="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>'
      + '<div class="note">One tap saves it on Notes &amp; activity.</div></div>';
    else h = '<div class="gcll-strip" data-gcll="text" role="group" aria-label="What did you text?"><div class="gcll-h"><span>💬 What did you send?</span><button type="button" class="gcll-x" data-d="llx" aria-label="Not now">✕</button></div>'
      + '<textarea data-gcll-in="note" maxlength="600" rows="2" placeholder="Type or paste the text you sent" aria-label="What did you send?">' + esc(p.note) + '</textarea>'
      + '<div class="gcll-row"><button type="button" class="gcll-b pri" data-d="lltxt">✓ Save</button></div></div>';
  }
  var g = LLG.gc[s(l.id)];
  if (g && g.open && c.phone) {
    var st = LLG.st, why = !st ? 'Checking the GrayCo number…' : st.paused ? '⏸ won\'t be sent — data-entry mode' : !st.ready ? 'Texting from the GrayCo number is not set up yet.' : '';
    h += '<div class="gcll-strip gcll-gc" data-gcll="gc"><div class="gcll-h"><span>🏢 Text ' + esc(c.name || c.phone) + ' from the GrayCo number</span><button type="button" class="gcll-x" data-d="llgcx" aria-label="Close">✕</button></div>'
      + '<textarea data-gcll-in="gc" maxlength="560" rows="2" placeholder="Your text (signed with your first name)" aria-label="Text from the GrayCo number">' + esc(g.text) + '</textarea>'
      + '<div class="gcll-row"><button type="button" class="gcll-b pri" data-d="llgcsend"' + (why || g.busy ? ' disabled' : '') + '>' + (g.busy ? 'Sending…' : '📤 Send') + '</button></div>'
      + (why ? '<div class="note' + (st && st.paused ? ' gcll-paused' : '') + '">' + esc(why) + '</div>' : '<div class="note">It goes from the GrayCo number and is saved here; their reply comes back to the CRM.</div>')
      + (g.msg ? '<div class="note gcll-msg">' + esc(g.msg) + '</div>' : '') + '</div>';
  }
  return h;
}
function llVal(k){ var x = D.querySelector('#gcl-drawer [data-gcll-in="' + k + '"]'); return x ? s(x.value) : ''; }
function llInput(el){ var k = el.getAttribute('data-gcll-in'); if (k === 'note' && LLG.pend) { LLG.pend.note = s(el.value).slice(0, 600); llSave(); } if (k === 'gc') { var g = LLG.gc[s(UI.open)]; if (g) g.text = s(el.value).slice(0, 560); } }
function llFocus(d){ var a = D.activeElement; if (!a || !d.contains(a) || !a.hasAttribute || !a.hasAttribute('data-gcll-in')) return null; var pos = null; try { pos = a.selectionStart; } catch (e) {} return { k: a.getAttribute('data-gcll-in'), pos: pos }; }
function llRefocus(d, f){ if (!f) return; var x = d.querySelector('[data-gcll-in="' + f.k + '"]'); if (!x) return; try { x.focus({ preventScroll: true }); if (f.pos != null) x.setSelectionRange(f.pos, f.pos); } catch (e) {} }
function llClick(l, k, t){
  var p = LLG.pend;
  if (k === 'llout') {
    if (!p || p.id !== l.id) return true;
    var o = t.getAttribute('data-o'), lab = { answered: '✅ Answered', noanswer: '📵 No answer', vm: '📼 Left voicemail' }[o] || '', note = (llVal('note') || s(p.note)).trim().slice(0, 300);
    LLG.pend = null; llSave();
    patchLead(l.id, function(x){ llAct(x, p.aid, 'call', 'Called from the Leads tab — ' + lab + (note ? ': ' + note : '')); x.lastCallAt = new Date(p.t).toISOString(); x.lastCallOutcome = o; llFirst(x, x.lastCallAt); })
      .then(function(ok){ toast(ok ? '📞 Saved on Notes & activity' : 'Could not save — try again'); });
    return true;
  }
  if (k === 'lltxt') {
    if (!p || p.id !== l.id) return true;
    var tx = (llVal('note') || s(p.note)).trim().slice(0, 600);
    if (!tx) { var ta = D.querySelector('#gcl-drawer [data-gcll-in="note"]'); if (ta) ta.focus(); toast('Type what you sent first'); return true; }
    LLG.pend = null; llSave();
    patchLead(l.id, function(x){ llAct(x, p.aid, 'text', 'Texted from the Leads tab: "' + tx + '"'); llFirst(x, new Date(p.t).toISOString()); })
      .then(function(ok){ toast(ok ? '💬 Saved on Notes & activity' : 'Could not save — try again'); });
    return true;
  }
  if (k === 'llx') { LLG.pend = null; llSave(); openDrawer(l.id); return true; }
  if (k === 'llcheck') { llFetch(l.id, true); toast('Looking for new e-mail on this lead…'); return true; }
  if (k === 'llgc') {
    LLG.gc[s(l.id)] = { open: true, text: (LLG.gc[s(l.id)] || {}).text || '', busy: false, msg: '' }; openDrawer(l.id);
    try { Promise.resolve(W._gcTexts && W._gcTexts.status && W._gcTexts.status(true)).then(function(st){ LLG.st = st || { ready: false }; if (UI.open === l.id) openDrawer(l.id); }, function(){ LLG.st = { ready: false }; if (UI.open === l.id) openDrawer(l.id); }); } catch (e) {}
    return true;
  }
  if (k === 'llgcx') { delete LLG.gc[s(l.id)]; openDrawer(l.id); return true; }
  if (k === 'llgcsend') {
    var g = LLG.gc[s(l.id)], ph = s(l.phone || l.clientPhone || (inboxOf(l) || {}).phone || ((inboxOf(l) || {}).contact || {}).phone).replace(/\D/g, '').replace(/^1(\d{10})$/, '$1'), body = (llVal('gc') || s(g && g.text)).trim();
    if (!g || g.busy) return true; if (!body) { toast('Type the text first'); return true; }
    if (LLG.st && LLG.st.paused) { g.msg = '⏸ won\'t be sent — data-entry mode'; openDrawer(l.id); return true; }
    g.busy = true; g.text = body; g.msg = ''; openDrawer(l.id);
    fn('texts?send=1', { body: { to: ph, text: body, pid: '' } }).then(function(j){
      g.busy = false; g.text = ''; g.msg = j && j.held ? '⏰ Sent after 7:00 AM (quiet hours) — saved on the lead.' : '✅ Sent from the GrayCo number — saved on the lead.';
      patchLead(l.id, function(x){ llAct(x, '', 'text', '💬 Text from the GrayCo number: "' + body + '"' + (j && j.held ? ' (goes 7:00 AM)' : '')); llFirst(x, nowIso()); });
    }, function(e){ g.busy = false; g.msg = s(e && e.message) || 'Could not send — try again.'; if (/data-entry/i.test(g.msg)) g.msg = '⏸ won\'t be sent — data-entry mode'; if (UI.open === l.id) openDrawer(l.id); });
    return true;
  }
  return false;
}
(function(){ try { if (D.getElementById('gcll-css')) return; var st = D.createElement('style'); st.id = 'gcll-css';
  st.textContent = '#gcl-drawer .gcll-strip{margin:8px 0;padding:10px;border:2px solid #86efac;background:#f0fdf4;border-radius:10px;box-sizing:border-box;max-width:100%}'
    + '#gcl-drawer .gcll-gc{border-color:#cbd5e1;background:#f8fafc}'
    + '#gcl-drawer .gcll-h{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;font:800 14px Arial,sans-serif;color:#14532d}'
    + '#gcl-drawer .gcll-x{border:0;background:transparent;font-size:16px;cursor:pointer;min-width:40px;min-height:40px;color:#334155}'
    + '#gcl-drawer .gcll-strip input,#gcl-drawer .gcll-strip textarea{display:block;width:100%;box-sizing:border-box;min-height:42px;border:1px solid #cbd5e1;border-radius:8px;padding:8px;font:15px Arial,sans-serif;color:#0f172a;background:#fff}'
    + '#gcl-drawer .gcll-row{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}'
    + '#gcl-drawer .gcll-b{flex:1 1 30%;min-width:0;min-height:44px;border-radius:8px;border:1px solid #166534;background:#fff;color:#14532d;font:700 14px Arial,sans-serif;cursor:pointer;padding:6px 8px}'
    + '#gcl-drawer .gcll-b.pri{background:#166534;color:#fff}#gcl-drawer .gcll-b[disabled]{opacity:.5;cursor:not-allowed}'
    + '#gcl-drawer .gcll-paused{color:#92400e;font-weight:700}#gcl-drawer .gcll-msg{font-weight:700;color:#166534}'
    + '#gcl-drawer .gcll-lnk{border:0;background:none;padding:0 2px;color:#166534;font:700 12px Arial,sans-serif;text-decoration:underline;cursor:pointer}'
    + '#gcl-drawer .gcll-em{display:inline}#gcl-drawer .gcll-em summary{cursor:pointer;overflow-wrap:anywhere}'
    + '#gcl-drawer .gcll-sn{color:#475569}#gcl-drawer .gcll-emb{margin:6px 0 4px;padding:8px;border-left:3px solid #86efac;background:#f8fafc;border-radius:6px}'
    + '#gcl-drawer .gcll-txt{white-space:pre-wrap;overflow-wrap:anywhere;font:13px/1.45 Arial,sans-serif;color:#1f2937;max-height:320px;overflow:auto}';
  (D.head || D.documentElement).appendChild(st); } catch (e) {} })();
W._gcLeadLog = { addr: llAddr, href: llMailHref, pend: function(){ return LLG.pend; }, log: function(id){ return llEntries({ id: id }); }, fetch: llFetch, tok: llTok };
"""
rep("""function drawerClick(ev){""", "/* ── " + BLOCK + "\nfunction drawerClick(ev){")

open(path, 'w', encoding='utf-8').write(src)
print('LEADLOG: patched', path)
