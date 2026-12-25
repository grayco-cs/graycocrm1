#!/usr/bin/env python3
"""patch COSEND: two things that stopped halfway with nobody told.
1. A change order written on the phone. The rule stays (why AND a photo before it goes to the customer): the form's own "Why" is the reason, one photo
   button on the form (camera or library), and after Save one honest line: it goes on as before, or "Add a photo" with the button right there. It saves
   without a photo and says so in the job's list. No new message to anybody.
2. "Save & Send to Customer" on the job opened a Gmail window without the PDF and the invoice was already "Sent". Now it is saved as a draft and goes
   through the CRM's own send (invsend.js: the PDF, the holds, once); "Sent" only when the server says so.
The same in tools/fieldsimple.js and tools/pmfield2_tail.js. A second run prints "already patched"."""
import os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
if 'patch APMCO' in open(os.path.join(R, 'index.html'), encoding='utf-8').read(): print('COSEND already patched (patch APMCO is on top of it)'); raise SystemExit(0)
HOLD = "'<div style=\"margin:10px 0 0\"><label style=\"display:flex;align-items:center;justify-content:center;min-height:48px;border:1px solid #d1d5db;border-radius:12px;background:#fff;font-weight:700;font-size:16px;margin:0;cursor:pointer\">"
E = [
 # ── 1a. the desk form's own save takes the proof along ──
 ("      created: today()\n    };\n    cos.push(newCO);\n",
  "      created: today()\n    };\n    try{ var _pf=window._gcCOProof; window._gcCOProof=null; window._gcCOSaved=''; if(_pf && String(_pf.pid)===String(_ctx.pid)){ Object.assign(newCO,_pf.fields); window._gcCOSaved=newCO.id; } }catch(e){}   /* patch COSEND: why + photos from the phone form */\n    cos.push(newCO);\n"),
 # ── 1b. the proof ──
 ("    var pid = s(co.pid), reason = s(co.proofReason), photos = arr(co.proofPhotos).slice();\n",
  "    var pid = s(co.pid), reason = s(co.proofReason) || s(co.reason), photos = arr(co.proofPhotos).slice();   /* patch COSEND: the why of the form */\n"),
 ("W._gcCoProof = { ready: ready, open: openProof, flag: flagSupp };\n",
  "/* patch COSEND: photos added right after the change order was saved on the phone → 'ok' | 'why' (the reason is still missing) */\n"
  "function addPhotos(coId, metas){\n  return loadCO().then(function(){\n    var co = coList().concat(CO_IDB).filter(function(x){ return x && String(x.id) === String(coId); })[0]; if (!co) throw new Error('This change order is not on this phone yet. Open the job again.');\n"
  "    var fields = { proofReason: s(co.proofReason) || s(co.reason), proofPhotos: arr((PROOF[s(coId)] || co).proofPhotos).concat(arr(metas)), proofBy: myName(), proofAt: nowIso(), updatedAt: nowIso() };\n"
  "    return setCO(coId, function(c){ return Object.assign({}, c, fields); }).then(function(ok){\n      if (!ok) throw new Error('The photo is not saved on the change order. Try again.');\n      PROOF[s(coId)] = fields; touchLists(coId, fields); if (!fields.proofReason) return 'why';\n      STATS.coProof++; return Promise.resolve(flagSupp(Object.assign({}, co, fields))).catch(function(){}).then(function(){ return 'ok'; });\n    });\n  });\n}\n"
  "W._gcCoProof = { ready: ready, open: openProof, flag: flagSupp, add: addPhotos };\n"),
 ("function reqFor(kind, refId){", "W._gcCoWaits = function(co){ return !!(co && co.id && co.pid && coOpen(co) && s(co.createdAt || co.date).slice(0, 10) >= BOOT_DATE && !reqFor('change_order', co.id) && !coProofOk(co)); };   /* patch COSEND: saved, but the customer does not get it yet */\nfunction reqFor(kind, refId){"),
 # ── 1c. the phone form ──
 ("    '<input data-fs-co=\"reason\" placeholder=\"Or type the reason\" style=\"margin-top:6px\">' +\n",
  "    '<input data-fs-co=\"reason\" placeholder=\"Or type the reason\" style=\"margin-top:6px\">' +\n"
  "    '<label>Photo</label><div data-fs-cophl style=\"display:flex;gap:8px;flex-wrap:wrap\"></div><div data-fs-cophbox>' + coPick('Add a photo') +   /* patch COSEND */\n"
  "    '<div class=\"m\" style=\"margin-top:4px\">The customer gets it to sign once it has a photo. You can also save now and add one later.</div></div>' +\n"),
 ("function coSheet(p){\n",
  "/* patch COSEND: one button, camera or library (the phone asks) */\n"
  "function coPick(t){ return " + HOLD + "📷 ' + t + '<input type=\"file\" accept=\"image/*\" multiple data-fs-coph style=\"position:absolute;width:1px;height:1px;opacity:0\"></label></div>'; }\n"
  "function coStore(o, files, pid){\n"
  "  return Promise.all(Array.prototype.slice.call(files || []).map(function(f){ return W._gcStoreFile(f, { kind: 'photo', pid: pid, name: f.name }).then(function(m){ if (!m || !m.ref) throw new Error('no file'); return { ref: m.ref, name: m.name, src: 'upload', at: new Date().toISOString(), by: who(), _u: URL.createObjectURL(f) }; }); }));\n}\n"
  "function who(){ try { return s(C2().user && C2().user.name) || 'GrayCo'; } catch (e) { return 'GrayCo'; } }\n"
  "function noUrl(l){ return arr(l).map(function(x){ var y = Object.assign({}, x); delete y._u; return y; }); }\n"
  "function coSheet(p){\n"),
 ("  o.setAttribute('data-fs-co-pid', pid);\n",
  "  o.setAttribute('data-fs-co-pid', pid); o.__ph = []; o.__up = Promise.resolve();\n"
  "  o.addEventListener('change', function(e){   /* patch COSEND */\n"
  "    var i = e.target; if (!i.matches || !i.matches('[data-fs-coph]') || !i.files || !i.files.length) return; var fs = Array.prototype.slice.call(i.files), late = !!o.__co; i.value = '';\n"
  "    if (late) stat(o, 'Saving the photo…', '');\n"
  "    var up = coStore(o, fs, pid).then(function(l){\n"
  "      if (late) return W._gcCoProof.add(o.__co.id, noUrl(l)).then(function(r){ coSaid(o, r === 'ok'); });\n"
  "      o.__ph = o.__ph.concat(l); var b = o.querySelector('[data-fs-cophl]'); if (b) b.innerHTML = o.__ph.map(function(x){ return '<img alt=\"Photo\" src=\"' + esc(x._u) + '\" style=\"width:72px;height:72px;object-fit:cover;border-radius:10px;border:1px solid #d1d5db\">'; }).join('');\n"
  "    }).catch(function(x){ warn(x); if (late) coSaid(o, false); toast('The photo did not save. Try again.'); });\n"
  "    if (!late) o.__up = o.__up.then(function(){ return up; });\n"
  "  });\n"),
 ("    if (t.closest('[data-fs-cosave]')) coSave(o, p, num(), V);\n",
  "    if (t.closest('[data-fs-cosave]') && !o.__busy) { o.__busy = true; o.__up.then(function(){ return coSave(o, p, num(), V); }).then(function(){ o.__busy = false; }, function(x){ o.__busy = false; warn(x); }); }   /* patch COSEND: the photo first; two taps save once */\n"
  "    if (t.closest('[data-fs-cowhy]')) W._gcCoProof.open(o.__co.id, function(){ coSaid(o, true); });\n"),
 ("function coSave(o, p, amt, V){\n",
  "/* patch COSEND: after Save, what happens with it now */\n"
  "function coSaid(o, ready){\n"
  "  var c = o.__co, m = '', bx = o.querySelector('[data-fs-cophbox]'); if (bx) bx.hidden = true; try { m = W._gcNoCustMoney && W._gcNoCustMoney() ? '' : ' — ' + esc(money(c.amt)); } catch (e) {}\n"
  "  if (c.status !== 'pending') return stat(o, '✅ Change order saved' + m + (c.status === 'approved' ? ' (the job\\'s contract value now includes it)' : '') + '. Tap 📄 Make the document for the paper to print or send.', 'ok');\n"
  "  if (ready) return stat(o, '✅ Change order saved' + m + '. It goes to ✅ Approvals, then to the customer to sign.', 'ok');\n"
  "  stat(o, '<div data-fs-cowait>✅ Saved' + m + '. The customer does not have it yet. ' + (c.reason ? 'Add a photo to send it to the customer.</div>' + coPick('Add a photo') : 'Say why and add a photo to send it to the customer.</div><button type=\"button\" class=\"pri\" data-fs-cowhy style=\"width:100%;min-height:48px;margin-top:10px\">Say why and add a photo</button>'), 'warn');\n"
  "}\n"
  "function coSave(o, p, amt, V){\n"),
 ("    var pr = A.save();\n",
  "    var pf = { proofReason: V('reason'), proofPhotos: noUrl(o.__ph) }; if (pf.proofReason && pf.proofPhotos.length) { pf.proofBy = who(); pf.proofAt = new Date().toISOString(); }\n    W._gcCOProof = { pid: p.id, fields: pf };   /* patch COSEND */\n    var pr = A.save();\n"),
 ("      B2.coSaved++; o.__co = { pid: p.id,", "      B2.coSaved++; o.__co = { id: s(W._gcCOSaved), pid: p.id,"),
 ("    var fin = function(){\n      later(function(){ if (W.confirm === noBox)", "    var fin = function(){\n      W._gcCOProof = null;   /* patch COSEND */\n      later(function(){ if (W.confirm === noBox)"),
 ("      stat(o, '✅ Change order saved — ' + esc(money(amt)) + (status === 'approved' ? ' (the job\\'s contract value now includes it)' : '') + '. Tap 📄 Make the document for the paper to print or send.', 'ok');\n",
  "      var done = !!(pf.proofReason && pf.proofPhotos.length); coSaid(o, done);\n      if (done && W._gcCoProof) Promise.resolve(W._gcCoProof.flag(Object.assign({ id: o.__co.id, pid: p.id, desc: desc, amt: amt }, pf))).catch(warn);   /* an insurance job: the claim's list, as the proof window does */\n"),
 ("    if (pr && typeof pr.then === 'function') pr.then(fin,", "    if (pr && typeof pr.then === 'function') return pr.then(fin,"),
 # ── 1d. the job's list on the phone ──
 ("  co: function(p){\n    var pid = s(p.id), L = cosOf(pid)", "  co: function(p){\n    var usd = function(n){ return noCo() ? '' : usd0(n); };   /* patch COSEND: an APM sees no amounts */\n    var pid = s(p.id), L = cosOf(pid)"),
 ("<span>Waiting to sign</span></div><div><b>' + usd(tot) + '</b><span>Approved</span></div></div>' : '') +", "<span>Waiting to sign</span></div>' + (noCo() ? '' : '<div><b>' + usd(tot) + '</b><span>Approved</span></div>') + '</div>' : '') +"),
 ("      (L.length ? L.map(function(c){ var st = s(c.status) || 'pending';\n", "      (L.length ? L.map(function(c){ var st = s(c.status) || 'pending', ph = W._gcCoWaits && W._gcCoWaits(c);\n"),
 ("'</span></div><div style=\"margin-top:6px\">' + chip(st, statTone(st)) + '</div>' +\n          (coWaiting(c) ?",
  "'</span></div><div style=\"margin-top:6px\">' + chip(st, statTone(st)) + (ph ? ' ' + chip('Not with the customer yet', 'o') : '') + '</div>' +\n          (ph ? '<button type=\"button\" class=\"gc-pj-sm\" data-pj=\"coproof:' + esc(c.id) + '\" data-pid=\"' + esc(pid) + '\">📷 ' + (s(c.proofReason) || s(c.reason) ? 'Add a photo' : 'Say why and add a photo') + ' to send it</button>' : '') +\n          (coWaiting(c) ?"),
 ("function coWaiting(c){", "function noCo(){ try { return !!(W._gcNoCustMoney && W._gcNoCustMoney()); } catch (e) { return false; } }\nvar usd0 = usd;\nfunction coWaiting(c){"),
 ("  if (k === 'pdone') {", "  if (k === 'coproof') { try { W._gcCoProof.open(arg, function(){ SHEETS.co(p); }); } catch (e) { warn(e); toast('Not on this phone yet.'); } return; }   /* patch COSEND */\n  if (k === 'pdone') {"),
 # ── 2. the job's "Save & Send to Customer" ──
 ("window.gcProjInvoices = {\n", "window.gcProjInvoices = {\n  _busy: false,\n"),
 ("  create: async function(){\n    var mount = document.getElementById('gc-projinv-mount');", "  create: async function(asDraft){\n    var mount = document.getElementById('gc-projinv-mount');"),
 ("    if(!amt||!date){ if(errEl) errEl.textContent='Amount and date required.'; return; }\n", "    if(asDraft===true && status!=='paid') status='draft';   /* patch COSEND: \"Sent\" only once it went */\n    if(!amt||!date){ if(errEl) errEl.textContent='Amount and date required.'; return; }\n"),
 ("    // reflect live for dashboard/P&L\n    try{ if(window._crm && window._crm.invoices) window._crm.invoices.push(invs[invs.length-1]); }catch(e){}\n    if(mount){mount._gcPIMounted=false;mount.innerHTML='';}\n    setTimeout(function(){var m=document.getElementById('gc-projinv-mount');if(m){m._gcPIMounted=true;renderInvPayTab(m);}},100);\n  },\n",
  "    // reflect live for dashboard/P&L\n    try{ if(window._crm && window._crm.invoices && !window._crm.invoices.some(function(i){return i&&i.id===_newInvId;})) window._crm.invoices.push(invs[invs.length-1]); }catch(e){}\n    if(mount){mount._gcPIMounted=false;mount.innerHTML='';}\n    setTimeout(function(){var m=document.getElementById('gc-projinv-mount');if(m){m._gcPIMounted=true;renderInvPayTab(m);}},100);\n    return _newInvId;\n  },\n"),
]
# the old body of createAndSend, whole
A0 = "  createAndSend: async function(){\n"; A1 = "  markPaid: async function(invId){\n"
NEW = """  createAndSend: async function(){   /* patch COSEND: the CRM's own send (invsend.js): the PDF, every hold, once; it stays a draft until the server says it went */
    var me = window.gcProjInvoices; if(me._busy) return; me._busy = true;
    try{
      var id = await me.create(true); if(!id) return;
      await new Promise(function(r){ setTimeout(r, 250); });
      if(window._gcInvSend) window._gcInvSend.ask(id);
      else { var er = document.getElementById('gc-pi-err'); if(er) er.textContent = 'Saved as a draft, not sent. Open the CRM again, then press Send on the invoice.'; }
    }catch(e){ var e2 = document.getElementById('gc-pi-err'); if(e2) e2.textContent = 'It could not be sent. If the invoice is in the list below, press Send there.'; }
    finally { me._busy = false; }
  },
"""
E += [
 ("              (status!=='paid'?'<button onclick=\"window.gcProjInvoices.markPaid(", "              (status==='draft'&&window._gcInvSend&&window._gcInvSend.may(inv)?'<button onclick=\"window._gcInvSend.ask(\\''+inv.id+'\\')\" style=\"background:#15803d;border:1px solid #15803d;color:#fff;border-radius:4px;padding:3px 9px;cursor:pointer;font-size:10px;font-weight:700;font-family:inherit;white-space:nowrap;\">Send</button>':'')+   /* patch COSEND */\n              (status!=='paid'?'<button onclick=\"window.gcProjInvoices.markPaid("),
 ("it saves the invoice, files a PDF in the job\\'s Docs, and opens a ready-to-send email.", "it saves the invoice, shows you who gets it and how much, and the CRM sends it with the PDF. It says \"Sent\" only once it went."),
 ("**📧 Save & Send to Customer**. The e-mail waits on Approvals.", "**📧 Save & Send to Customer**. The CRM shows who gets it and how much; press Send and it goes with the PDF."),
 ("**📧 Save & Send to Customer**. Sending waits on Approvals.", "**📧 Save & Send to Customer**. Press Send in the window and it goes to the customer with the PDF."),
 ("→ 📧 Save & Send to Customer | The invoice is on the job, and its e-mail is waiting on 📋 Approvals (not sent) |", "→ 📧 Save & Send to Customer → Cancel | The invoice is on the job as a draft (not sent) |"),
]
for f, must in (('index.html', True), ('tools/fieldsimple.js', False), ('tools/pmfield2_tail.js', False)):
    p = os.path.join(R, f); t = open(p, encoding='utf-8', newline='').read(); n = 0; skip = 0
    if must and NEW not in t:
        i = t.index(A0); j = t.index(A1, i); assert t.count(A0) == 1 and j - i < 2600, (j - i); t = t[:i] + NEW + t[j:]; n += 1
    for a, b in E:
        if b in t: continue
        c = t.count(a)
        if c != 1:
            assert not must and c == 0, (f, c, a[:110]); skip += 1; continue
        t = t.replace(a, b); n += 1
    if n: open(p, 'w', encoding='utf-8', newline='').write(t)
    print(f + (': patched (%d)' % n if n else ': already patched') + (', %d not in this copy' % skip if skip else ''))
