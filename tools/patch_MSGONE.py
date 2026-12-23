#!/usr/bin/env python3
"""MSGONE (owner 12/23: "One should be able to text from GrayCo, use portal messages and email all from CRM directly in messages"):
💬 Messages has ONE box with 👥 Team · 📱 Text · 🌐 Portal · ✉️ E-mail over it, one thread in time order, and ＋ New message.
  · tools/msgone_block.js goes in word for word (<script id="gc-patch-msgone">, after gc-patch-msgroute);
  · the job messages' own code calls it (render, the 45 s check), takes a file on a team note, and says when a note waits for signal;
  · _gcTexts.send passes the message's own id / files / record on; _gcMailSend = the ✉️ New e-mail send without its window;
  · tools/fieldsimple.js (phone sheet) steps aside; the Messages page and the phone's job picker get ＋ New message + 🌐 questions.
Server: texts.js, portal-access.js, send-email.js, comms.js. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
rd = lambda f: open(f, encoding='utf-8', newline='').read()
t = rd(p); t0 = t
def ed(old, new):
    global t
    if new in t: return
    if t.count(old) != 1: sys.exit('MSGONE: found %d times: %s' % (t.count(old), old[:90]))
    t = t.replace(old, new)
# 1. the job messages' own code
ed("""          if(_unsent && !(cb && cb.__pushes)) pushMsgs();""", """          if(!_unsent) window.__gcJmOkAt=new Date().toISOString();   /* patch MSGONE: every note of mine is in the cloud */
          try{ if(window._gcMsgOne) setTimeout(window._gcMsgOne.tick, 0); }catch(e){}   /* patch MSGONE */
          if(_unsent && !(cb && cb.__pushes)) pushMsgs();""")
ed("""    var _failed=function(why){
      try{ console.warn('[GC] job message not sent yet""", """    var _at0=new Date().toISOString();   /* patch MSGONE */
    var _failed=function(why){
      window.__gcJmFailAt=_at0;   /* patch MSGONE: the thread says "Waiting for signal" */
      try{ console.warn('[GC] job message not sent yet""")
ed("""_failed('HTTP '+(r && r.status)); else if(_jmVer>0){""", """_failed('HTTP '+(r && r.status)); else if((window.__gcJmOkAt=_at0, window.__gcJmFailAt='', _jmVer>0)){""")
ed("""  function addMsg(pid, text, tags){
""", """  window._gcJobMsgPull = pullMsgs;   /* patch MSGONE */
  function addMsg(pid, text, tags, more){   /* patch MSGONE: more = { files, onLead } */
""")
ed("""tags:tags||[], at:new Date().toISOString() };
    try{ if(window._gcJM) window._gcJM.stamp(newMsg);""", """tags:tags||[], at:new Date().toISOString() };
    if(more) Object.keys(more).forEach(function(k){ if(!(k in newMsg)) newMsg[k]=more[k]; });   /* patch MSGONE */
    try{ if(window._gcJM) window._gcJM.stamp(newMsg);""")
ed("""    function render(){
      try{ if(window._gcJM) window._gcJM.keep(ov, pid); }""", """    function render(){
      try{ if(window._gcMsgOne && window._gcMsgOne.render(ov, pid)) return; }catch(e){ try{ console.warn('[GC MSGONE]', e); }catch(_e){} }   /* patch MSGONE: one box — team, text, portal, e-mail (tools/msgone_block.js) */
      try{ if(window._gcJM) window._gcJM.keep(ov, pid); }""")
# 2. the text sender: the message's own id, files, record
ed("function send(to, text, pid, anyway){\n  return j(FN + '?send=1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ to: to, text: text, pid: pid || '', checkQuiet: !anyway }) })",
   "function send(to, text, pid, anyway, more){   /* patch MSGONE: more = { cid, files, manual, rec, purpose, schedule } */\n  return j(FN + '?send=1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ to: to, text: text, pid: pid || '', checkQuiet: !anyway }, more && anyway ? { anyway: true } : {}, more || {})) })")
ed("return yes ? send(to, text, pid, true) : o; }); }", "return yes ? send(to, text, pid, true, more) : o; }); }")
# 2b. "Sent." over the box says nothing the thread does not (the bubble has ✓ Sent); who was told is still said
ed("  toast(told.length ? 'Sent — ' + told.join(', ')", "  if (told.length || !(ov && ov.__mo)) toast(told.length ? 'Sent — ' + told.join(', ')")
# 3. ✉️ the same e-mail as ✉️ New e-mail, without its window
ed("window._gcCompose = function(o){\n", """/* patch MSGONE: one e-mail from your own GrayCo address, the way ✉️ New e-mail sends it (o.cid: sent once however often it is asked) */
window._gcMailSend = function(o){
  var me = meNow(), html = '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#14202E;white-space:pre-wrap">' + esc(o.body) + '</div>' +
    '<div style="font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#55626F;margin-top:14px">' + esc(me.name) + '<br>GrayCo Construction Services · (901) 585-0944</div>';
  return window.fetch('/.netlify/functions/send-email', { method:'POST', headers:{ 'Content-Type':'application/json' }, keepalive: !!o.keep,
    body: JSON.stringify({ mode:'personal', to: o.to, cc: '', subject: o.subject, html: html, fromName: me.name, attachments: o.attachments || [], pid: o.pid || '', customer: o.customer || '', about: o.about || '', cid: o.cid || '' }) })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j.__s = r.status; if (j.ok) emailLogCache = null; if (j.ok && j.entry) logAdd(j.entry); return j; }); }, function(){ return { ok: false, __s: 0, error: 'No signal.' }; });
};
window._gcCompose = function(o){
""")
# 4. the phone's own message sheet steps aside (tools/fieldsimple.js has the same words)
ed("if (!MSGFULL && W._gcOpenJobMessages === w && on()", "if (!MSGFULL && !(W._gcMsgOne && W._gcMsgOne.on()) && W._gcOpenJobMessages === w && on()")
# 5. the Messages page and the phone's job picker
ed("""<div id="gc-rp-msg"><h2>💬 Messages</h2><div style="color:#64748b">""", """<div id="gc-rp-msg"><div style="display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap"><h2 style="margin:0">💬 Messages</h2>' + (W._gcMsgOne ? W._gcMsgOne.newBtn() : '') + '</div><div style="color:#64748b">""")
ed("""  list.sort(function(a, b){ return un(b) - un(a) || ((W._gcJobMsgLast""", """  var ask = function(p){ try { return W._gcMsgOne && W._gcMsgOne.on() ? W._gcMsgOne.asked(p.id) : 0; } catch (e) { return 0; } };   /* patch MSGONE: 🌐 customers' portal questions not read yet */
  list.sort(function(a, b){ return (un(b) + ask(b)) - (un(a) + ask(a)) || ((W._gcJobMsgLast""")
ed("""+ (n ? '<span class="un">' + n + '</span>' : '') + '</button>'; }).join('') || '<div class="gc-rp-empty">No jobs match.</div>';""", """+ (ask(p) ? '<span class="un" title="Question in the customer portal">🌐 ' + ask(p) + '</span>' : '') + (n ? '<span class="un">' + n + '</span>' : '') + '</button>'; }).join('') || '<div class="gc-rp-empty">No jobs match.</div>';""")
ed("""    var rows=projects.map(function(p){
      var un=(window._gcJobMsgUnread&&window._gcJobMsgUnread(p.id))||0;""", """    var rows=projects.map(function(p){
      var un=window._gcMsgOne&&window._gcMsgOne.on()?window._gcMsgOne.unread(p.id):(window._gcJobMsgUnread&&window._gcJobMsgUnread(p.id))||0;   /* patch MSGONE: + 🌐 portal questions */""")
ed("""      +'<input id="_jpSearch" type="search\"""", """      +(window._gcMsgOne&&window._gcMsgOne.on()?'<div data-mo-pick0 style="margin-bottom:10px">'+window._gcMsgOne.newBtn()+'</div>':'')   /* patch MSGONE */
      +'<input id="_jpSearch" type="search\"""")
ed("""    ov.querySelector('#_jpX').onclick=function(){ ov.remove(); };
    function wire(){""", """    ov.querySelector('#_jpX').onclick=function(){ ov.remove(); };
    ov.setAttribute('data-mo-pick','1');   /* patch MSGONE: ＋ New message closes this list */
    function wire(){""")
# 5b. a text one of us wrote to one person (＋ New message, 💬 Text on a phone number) is not "unsorted": it is in that person's thread (tools/msgclear_block.js has the same words)
ed("!/^bidjob:/.test(s(m.pid)) && !s(m.onLead) && !(W._gcMsgLeadOf", "!/^bidjob:/.test(s(m.pid)) && !s(m.onLead) && !(m.manual && s(m.dir) === 'out') && !(W._gcMsgLeadOf")
ed("!/^(portalwatch|localsafe)$/.test(s(m.source)) && !s(m.onLead) &&", "!/^(portalwatch|localsafe)$/.test(s(m.source)) && !s(m.onLead) && !(m.manual && s(m.dir) === 'out') &&")
# 6. the block
b = rd(os.path.join(here, 'msgone_block.js')).strip(); head = '<script id="gc-patch-msgone">'
i = t.find(head)
if i < 0:
    a = t.find('<script id="gc-patch-msgroute">'); e = t.find('</script>', a)
    if a < 0: sys.exit('MSGONE: gc-patch-msgroute not found')
    e += len('</script>'); t = t[:e] + '\n' + head + '\n' + b + '\n</script>' + t[e:]
else:
    i += len(head); e = t.find('</script>', i)
    if t[i:e].strip() != b: t = t[:i] + '\n' + b + '\n' + t[e:]
if t != t0: open(p, 'w', encoding='utf-8', newline='').write(t); print('MSGONE: patched')
else: print('MSGONE: already patched')
