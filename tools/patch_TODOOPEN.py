#!/usr/bin/env python3
"""patch TODOOPEN (owner 12/28: "everything on to-do I need to be able to click it so I can see what the to-do is and do it"): a click anywhere on a
To-Do row opens the thing itself (tools/todoopen_block.js, word for word, inside patch TD2); "Q&amp;A" reads "Q&A"; "Which job is this bill for?" opens a
light job picker. tools/apprphonesec_block.js and tools/jobmatch_tail.js carry the same lines. Run tools/patch_AUTOREGSYNC.py after it."""
import pathlib, sys
R = pathlib.Path(__file__).resolve().parent.parent; h = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else R / 'index.html'; x = h.read_text()
B = (R / 'tools/todoopen_block.js').read_text().rstrip('\n')
M = '/* ── __GC_PATCH_TODOOPEN__'; E = '/* ── /TODOOPEN ── */'
if M in x:
    a, b = x.index(M), x.index(E) + len(E)
    if x[a:b] == B: print('TODOOPEN: already patched'); sys.exit(0)
    h.write_text(x[:a] + B + x[b:]); print('TODOOPEN: block updated'); sys.exit(0)
PICK = r"""  window._gcOpenSubMatch = function(invId){   /* patch TODOOPEN: light, every word escaped, no pop-ups; the saved fields are the ones from before */
    function s(v){ return v==null?'':String(v).trim(); }
    function dec(v){ return s(v).replace(/&(amp|lt|gt|quot|apos|#0?39|#x27);/gi, function(m,k){ return ({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",'#39':"'",'#039':"'",'#x27':"'"})[k.toLowerCase()]; }); }
    function esc(v){ return dec(v).replace(/[&<>"']/g, function(c){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]; }); }
    function say(m){ try{ if(typeof window._gcToast==='function') return window._gcToast(m); }catch(e){} }
    if(!isAdminLike()){ say('Picking the job for a bill is for the office or an admin.'); return; }
    var q=[]; try{ q=JSON.parse(localStorage.getItem('gc_sub_approvals')||'[]'); }catch(e){}
    var a=q.find(function(x){return x&&x.invId===invId;});
    if(!a){ say('That bill is not waiting for a job any more.'); return; }
    var projects=(window._crm&&window._crm.projects)||[], iv=((window._crm&&window._crm.invoices)||[]).find(function(x){return x&&x.id===invId;})||{};
    var byId=function(id){ return projects.find(function(p){return p&&String(p.id)===String(id);}); };
    var sug=[], add=function(id,why){ var p=byId(id); if(p&&!sug.some(function(y){return y.p===p;})) sug.push({p:p,why:s(why)}); };
    if(a.jobGuess) add(a.jobGuess, a.jobConf?Math.round(a.jobConf)+'% sure':'');
    try{ var st=window._gcJobMatchUI&&window._gcJobMatchUI.state(a); ((st&&st.cands)||[]).forEach(function(c){ add(c.pid,c.why); }); }catch(e){}
    var line=function(p){ return (p.autoPO||p.po?(p.autoPO||p.po)+' · ':'')+(p.name||p.address||p.client||'Job')+(p.pm?' ('+p.pm+')':''); };
    var opt=function(p,why){ return '<option value="'+esc(p.id)+'">'+esc(line(p)+(why?' — '+why.slice(0,60):''))+'</option>'; };
    var rest=projects.filter(function(p){return p&&p.name&&!p.deleted&&!p.mergedInto&&!/(completed|closed|lost)/i.test(p.status||'')&&!sug.some(function(y){return y.p===p;});}).sort(function(x,y){return String(x.name).localeCompare(String(y.name));});
    var amt='$'+(parseFloat(a.amt!=null?a.amt:iv.amt)||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}), memo=s(a.desc)||s(iv.desc)||s(iv.memo), num=s(iv.invNum||iv.num||iv.number||a.invNum), day=s(iv.date||iv.invoiceDate||a.date).slice(0,10);
    if(/^\d{4}-\d\d-\d\d$/.test(day)) day=(+day.slice(5,7))+'/'+(+day.slice(8,10))+'/'+day.slice(0,4);
    var old=document.getElementById('_smBox'); if(old) old.remove();
    var ov=document.createElement('div'); ov.id='_smBox'; ov.setAttribute('data-gc-keep','1');
    ov.style.cssText='position:fixed;inset:0;z-index:100230;background:rgba(15,23,42,.4);display:flex;align-items:flex-start;justify-content:center;padding:max(5vh,16px) 12px 16px;overflow-y:auto;font:14.5px/1.45 Inter,-apple-system,sans-serif;color:#0f172a;text-align:left';
    var B2='width:100%;min-height:44px;padding:10px 14px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font:700 14.5px Inter,-apple-system,sans-serif;cursor:pointer;margin-top:8px;';
    var row=function(l,v){ return v?'<div style="display:flex;gap:10px;padding:3px 0"><span style="flex:0 0 78px;color:#64748b">'+l+'</span><span style="flex:1;min-width:0;overflow-wrap:anywhere;font-weight:600">'+esc(v)+'</span></div>':''; };
    ov.innerHTML='<div role="dialog" aria-label="Which job is this bill for?" style="background:#fff;width:100%;max-width:540px;border-radius:14px;padding:18px;box-shadow:0 18px 50px rgba(15,23,42,.28);box-sizing:border-box">'+
      '<div style="display:flex;align-items:center;gap:10px"><b style="flex:1;font-size:18px">Which job is this bill for?</b><button type="button" id="_smCancel" aria-label="Close" style="border:0;background:#f1f5f9;border-radius:9px;width:40px;height:40px;font-size:16px;cursor:pointer;color:#334155">✕</button></div>'+
      '<div style="margin:12px 0;padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px">'+row('Company',a.sub||iv.sub||'Not on the bill')+row('Bill #',num)+row('Amount',amt)+row('Date',day)+row('Memo',memo)+'<button type="button" id="_smPdf" style="'+B2+'display:none">📄 See the bill</button></div>'+
      (sug[0]?'<div style="margin-bottom:8px">Best match: <b>'+esc(line(sug[0].p))+'</b>'+(sug[0].why?' <span style="color:#64748b">— '+esc(sug[0].why)+'</span>':'')+'</div>':'<div style="margin-bottom:8px;color:#64748b">Nothing on the bill points to one job. Pick it here.</div>')+
      '<select id="_smJob" aria-label="Job" style="width:100%;padding:11px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-size:16px;min-height:46px;box-sizing:border-box"><option value="">— Pick the job —</option>'+
      (sug.length?'<optgroup label="Suggested">'+sug.map(function(y){return opt(y.p,y.why);}).join('')+'</optgroup>':'')+'<optgroup label="Open jobs">'+rest.map(function(p){return opt(p,'');}).join('')+'</optgroup></select>'+
      '<div id="_smErr" role="status" style="color:#b91c1c;font-weight:600;min-height:20px;margin-top:4px"></div>'+
      '<button type="button" id="_smSave" style="'+B2+'background:#16a34a;border-color:#16a34a;color:#fff;margin-top:2px;min-height:48px;overflow-wrap:anywhere">Yes, this job</button>'+
      '<button type="button" id="_smNone" style="'+B2+'">None of these / overhead</button></div>';
    document.body.appendChild(ov);
    var sel=ov.querySelector('#_smJob'), down=null; if(sug[0]) sel.value=String(sug[0].p.id);
    var label=function(){ var p=byId(sel.value); ov.querySelector('#_smSave').textContent=p?'Yes — '+dec(p.name||p.address||'this job').slice(0,60):'Confirm the job'; ov.querySelector('#_smErr').textContent=''; };
    label(); sel.addEventListener('change',label);
    var close=function(){ document.removeEventListener('keydown',key,true); ov.remove(); }, key=function(e){ if(e.key==='Escape'){ if(ov.isConnected) close(); else document.removeEventListener('keydown',key,true); } };
    document.addEventListener('keydown',key,true);
    ov.addEventListener('pointerdown',function(e){ down=e.target; }); ov.addEventListener('click',function(e){ if(e.target===ov&&(down===ov||!down)) close(); });
    ov.querySelector('#_smCancel').onclick=close;
    try{ if(window._gcHasSubPDF) window._gcHasSubPDF(invId,function(has){ var b=ov.querySelector('#_smPdf'); if(!has||!b) return; b.style.display=''; b.onclick=function(){ window._gcViewSubPDF(invId,s(iv.pid)); }; }); }catch(e){}
    function save(jobId, overhead){
      var job=jobId?byId(jobId):null, at=new Date().toISOString(), who=localStorage.getItem('grayco_user')||'office';
      var q2=[]; try{ q2=JSON.parse(localStorage.getItem('gc_sub_approvals')||'[]'); }catch(e){}
      q2=q2.map(function(x){ return x&&x.invId===invId ? Object.assign({},x,{ pid:jobId, matched:true, certain:true, pmName:(job?job.pm:''), status:'pending_pm', _officeMatchedBy:who, updatedAt:at }, overhead||x.overhead?{ overhead:!!overhead }:{}) : x; });   /* patch QSTAMP */
      localStorage.setItem('gc_sub_approvals', JSON.stringify(q2));
      if(window._setInvoices){ window._setInvoices(function(list){ return (list||[]).map(function(x){ return x&&x.id===invId ? Object.assign({},x,{pid:jobId,_matchConfirmed:true}, overhead||x.overhead?{ overhead:!!overhead }:{}) : x; }); }); }
      if(window._gcSyncQueues) window._gcSyncQueues();
      close();
      say(overhead?'✓ Overhead, no job. It waits for approval.':'✓ On '+dec(job?job.name:'the job')+'. It goes to '+(job&&job.pm?job.pm:'the PM')+' to approve.');
      try{ if(window._gcTD2) window._gcTD2.paint(); }catch(e){}
      if(window.__GC_REFRESH_UI__) setTimeout(window.__GC_REFRESH_UI__, 60);
    }
    ov.querySelector('#_smSave').onclick=function(){ if(!sel.value||!byId(sel.value)){ ov.querySelector('#_smErr').textContent='Pick the job first.'; return; } save(sel.value,false); };
    ov.querySelector('#_smNone').onclick=function(){ var oh=projects.find(function(p){return p&&p.overhead===true&&!p.deleted;}); save(oh?oh.id:'', !oh); };
  };
"""
a = x.index("  window._gcOpenSubMatch = function(invId){\n"); b = x.index("  // ── Sync the queues (checks, sub approvals) to Supabase", a)
x = x[:a] + PICK + "\n" + x[b:]
FIX = r"""/* patch TODOOPEN: "↩ Fix and resend" opens the denied thing itself in the To-Do's panel — the same edit form / sent-back card as here, no second one.
   → { html, save } a money record · { html, msg, l, f } a sent-back message (l / f: its estimate, change order, lead) · { gone } */
var FIXR = null;
W._gcApprFix = function(d){
  d = d || {}; var src = s(d.src), id = s(d.id).replace(/#\d+$/, '');
  if (src === 'queue') {
    var x = queue().filter(function(y){ return s(y.id) === id; })[0];
    if (!x) return { gone: 'That one is not on the Approvals list any more.' };
    if (x.archived) return { gone: 'It was archived — it will not be sent.' };
    if (x.status !== 'rejected') return { gone: 'It already went back to Approvals.' };
    if (x.noResubmit || x.spam) return { gone: 'It was turned down for good — nothing to resend.' };
    var o = { d: d, x: x }, m = x.meta || {}, invId = s(m.invoiceId), inv = invId ? arr(crm().invoices).filter(function(i){ return i && s(i.id) === invId; })[0] : null, e = null; try { e = editForQueue(x, invId, inv); } catch (er) {}
    delete SB.msg[id];
    return { html: function(){ var was = SB.open[id]; SB.open[id] = 1; var h = sbCard(o); if (!was) delete SB.open[id]; return h; }, msg: function(){ return SB.msg[id] || null; }, l: e && e.f && /estimate|change order|lead|document/i.test(e.l) ? e.l : '', f: e && e.f && /estimate|change order|lead|document/i.test(e.l) ? e.f : null };
  }
  if (src === 'eq') return { l: 'Open the e-mail', f: function(){ panelAt('[data-email="' + cssq(id) + '"]'); } };
  if (!/^(exp|sub|inv)$/.test(src)) return null;
  var r = { key: s(d.key), src: src, id: id, eid: id, pid: s(d.pid), edit: { l: { exp: '✏️ Open expense', sub: '✏️ Open sub invoice', inv: '✏️ Open invoice' }[src], form: src } };
  if (!recFor(r)) return { gone: 'That record is not in the CRM any more.' };
  return { html: function(){ FIXR = r; return editFormHtml(r); }, save: function(box){ saveEdit(r, box.querySelector('.apx-edit') || box); FIXR = null; }, end: function(){ FIXR = null; } };
};
"""
L = [
 ("norm(t){ return low(t).replace(/[‘’'\".,:;!?()\\[\\]]/g, '').replace(/\\s+/g, ' ').trim(); }\nfunction warn(e){ try { console.warn('[GC TD2]'", "norm(t){ return low(dec(t)).replace(/[‘’'\".,:;!?()\\[\\]]/g, '').replace(/\\s+/g, ' ').trim(); }   /* patch TODOOPEN: dec — \"Q&amp;A\" and \"Q&A\" are one company */\nfunction warn(e){ try { console.warn('[GC TD2]'", 1),
 ("return p ? s(p.name || p.address || p.client) : ''; }\nfunction run(code)", "return p ? dec(p.name || p.address || p.client) : ''; }\nfunction run(code)", 1),
 ("  o.thing = o.thing || o.key; o.sig = o.sig || hash(o.title); o.vis = o.vis || 'company';\n", "  o.thing = o.thing || o.key; o.sig = o.sig || hash(o.title); o.vis = o.vis || 'company';\n  o.title = say(dec(o.title), o); o.sub = dec(o.sub);   /* patch TODOOPEN: words only, after the done mark's sig */\n", 1),
 ("var n = low(name || (p && (p.client || p.customer))); if (!n) return '';\n  var CR", "var n = low(dec(name || (p && (p.client || p.customer)))); if (!n) return '';\n  var CR", 1),
 ("[low(x.name), low(x.company)].forEach(function(k){ if (!cm.has(k)) cm.set(k, x); });", "[low(dec(x.name)), low(dec(x.company))].forEach(function(k){ if (!cm.has(k)) cm.set(k, x); });", 1),
 ("else if (tag === 'Sub Match') { o.roll = 'submatch'; o.act = { l: 'Assign job', f: it.action }; }", "else if (tag === 'Sub Match') { o.roll = 'submatch'; o.sig = hash(text); o.title = text.replace(/^Assign sub to job: /, 'Which job is this bill for? '); o.act = { l: 'Pick the job', f: it.action }; }   /* patch TODOOPEN: the wording only (key and done mark from the old words) */", 1),
 ("'submatch': 'Assign ' + n + ' sub invoices to their jobs'", "'submatch': 'Which job are these ' + n + ' bills for?'", 1),
 ("p.act = { l: 'Assign jobs', f: function(){ if (!call('_gcOpenSubApprovals'))", "p.act = { l: 'Pick the jobs', f: function(){ if (!call('_gcOpenSubApprovals'))", 1),
 ("g.title = s(g.subName || g.title.split(':')[0]) + (need.length", "g.title = dec(g.subName || g.title.split(':')[0]) + (need.length", 1),
 ("' — ' + s(iv.client || iv.customer || iv.customerName || (pj && pj.client) || 'customer'); if (!g.due)", "' — ' + dec(iv.client || iv.customer || iv.customerName || (pj && pj.client) || 'customer'); if (!g.due)", 1),
 ("    else if (t.invId || t.invoiceId) { var iv2 =", "    else if (apprAllDone(r)) why = 'decided on Approvals';   /* patch TODOOPEN */\n    else if (t.invId || t.invoiceId) { var iv2 =", 1),
 ("(it.act && (it.act.f || tot) ? '<button type=\"button\" class=\"td2-act\" data-td2=\"act\">' + esc(it.act.l) + '</button>' : '')", "(it.act && (it.act.f || tot) ? '<button type=\"button\" class=\"td2-act\" data-td2=\"act\">' + esc(it.act.l) + '</button>' : '<button type=\"button\" class=\"td2-act lt\" data-td2=\"open\">Open</button>' /* patch TODOOPEN */)", 1),
 ("title=\"Done — for everyone it is for\" aria-label=\"Done\">'", "title=\"Done, take it off the list' + (it.personal ? '' : ' (for everyone it is for)') + '\" aria-label=\"Done, take it off the list\">'", 1),
 ("title=\"Snooze · Reassign · Delete\">⋯</button>'\n    + '</div>';", "title=\"Snooze · Reassign · Delete\">⋯</button>'\n    + (depth && it.src === 'roll' ? '' : '<button type=\"button\" class=\"td2-rm\" data-td2=\"rm\" title=\"' + esc(rmLabel(it)) + '\" aria-label=\"' + esc(rmLabel(it)) + '\">✕<span> Remove</span></button>') /* patch TODOOPEN */\n    + '</div>';", 1),
 ("    if (a === 'open') { openItem(it, root); return; }\n", "    if (a === 'open') { openItem(it, root); return; }\n    if (a === 'rm') { e.stopPropagation(); if (it) removeRows([it]); return; }   /* patch TODOOPEN */\n", 1),
 ("function keep(x){ return !(x && x.cat === 'appr'); }", "function keep(x){ return !(x && (x.cat === 'appr' || repeatsAppr(x))); }   /* patch TODOOPEN: repeatsAppr */", 1),
 ("<button type=\"button\" data-m=\"na\">✓ Not needed (archive)</button></div>'", "<button type=\"button\" data-m=\"na\">✕ Remove (archive)</button></div>' + (alike(it).length > 2 ? '<div class=\"td2-mr\"><button type=\"button\" data-m=\"rmall\">✕ Remove all ' + alike(it).length + ' like this</button></div>' : '')", 1),
 ("else if (a === 'na') { notNeeded(it, true); paint(true); toast('✓ Not needed (archived): ' + it.title.slice(0, 60), function(){ notNeeded(it, false); paint(true); }); }", "else if (a === 'na') removeRows([it]); else if (a === 'rmall') removeRows(alike(it));", 1),
 ("  return { n: n, h: '<button type=\"button\" class=\"apx-pin-1\" data-apx-go=\"1\">' + (n ?", "  /* patch TODOOPEN: ✕ takes the line away until another approval comes; it decides no card */\n  var off = 0; try { off = +localStorage.getItem('gc_appr_line_off') || 0; if (off && n < off) localStorage.setItem('gc_appr_line_off', String(off = n)); } catch (e) {}\n  if (n && off >= n) return { n: n, h: '' };\n  return { n: n, h: (n ? '<button type=\"button\" data-apx-off=\"' + n + '\" title=\"Remove from my list (the approvals stay on Approvals)\" aria-label=\"Remove from my list\" style=\"float:right;border:0;background:none;color:#166534;min-width:44px;min-height:40px;font:600 13px Inter,Arial,sans-serif;cursor:pointer\">✕</button>' : '') + '<button type=\"button\" class=\"apx-pin-1\"' + (n ? ' style=\"width:calc(100% - 52px)\"' : '') + ' data-apx-go=\"1\">' + (n ?", 1),
 ("<span class=\"td2-dot\"></span><div class=\"td2-tt\"><span class=\"td2-ti\">' + esc(x.title) + '</span><span class=\"td2-sub\">until '", "<span class=\"td2-dot\"></span><div class=\"td2-tt\" data-td2=\"open\"><span class=\"td2-ti\">' + esc(x.title) + '</span><span class=\"td2-sub\">until '", 1),
 ("<span class=\"td2-ckd\">✓</span><div class=\"td2-tt\"><span class=\"td2-ti\">' + esc(x.title) + (x.n > 1", "<span class=\"td2-ckd\">✓</span><div class=\"td2-tt\" data-td2=\"full\"><span class=\"td2-ti\">' + esc(x.title) + (x.n > 1", 1),
 ("""function openItem(it, root){
  if (!it) return;
  if ((it.children || arr(it.subs).length)) { UI.open[it.key] = !UI.open[it.key]; paint(true); return; }
  if (it.act && it.act.f) return doAct(it, root);
  if (it.pid) { closeHostOverlay(root); later(function(){ run(actJob(it.pid).f); }, 30); }
}
""", "/* openItem: patch TODOOPEN (tools/todoopen_block.js) */\n", 1),
 ("var b = e.target.closest('[data-td2]'); if (!b && isField()) b = rowTap(e.target, root);   /* patch FIELDTAP */", "var b = e.target.closest('[data-td2]'); if (!b) b = rowTap(e.target, root);   /* patch FIELDTAP; TODOOPEN: everywhere */", 1),
 ("it = row ? ITEMS[row.getAttribute('data-k')] : null;\n    if (a === 'chip')", "it = row ? itemOf(row.getAttribute('data-k')) : null;\n    if (a === 'full') { b.parentNode.classList.toggle('full'); return; }   /* patch TODOOPEN: a done row shows its full words */\n    if (a === 'chip')", 1),
 ("""display:none}.td2-as .td2-big{font-size:18px}';   /* patch OFFICETAB */
""", """display:none}.td2-as .td2-big{font-size:18px}';   /* patch OFFICETAB */
""" + B + "\n", 1),
 ("  find: function(re){ re = re instanceof RegExp ? re : new RegExp(String(re), 'i'); return state(true)", "  toast: toast, target: function(key){ state(true); var it = itemOf(key); return it ? targetOf(it) : null; }, openRow: function(key){ state(true); var it = itemOf(key); if (it) openItem(it, null); return !!it; },   /* patch TODOOPEN */\n  find: function(re){ re = re instanceof RegExp ? re : new RegExp(String(re), 'i'); return state(true)", 1),
 ("rowByKey(EJ.key)", "(rowByKey(EJ.key) || (FIXR && FIXR.key === EJ.key ? FIXR : null))", 2),
 ("/* ── wiring (one delegated listener) ──────────────────────────────────────── */\nD.addEventListener('click', function(ev){\n  var t = ev.target; if (!t || !t.closest) return;\n  /* patch INLINEAPPR */", FIX + "\n/* ── wiring (one delegated listener) ──────────────────────────────────────── */\nD.addEventListener('click', function(ev){\n  var t = ev.target; if (!t || !t.closest) return;\n  var aof = t.closest('[data-apx-off]'); if (aof) { ev.preventDefault(); ev.stopPropagation(); try { localStorage.setItem('gc_appr_line_off', aof.getAttribute('data-apx-off')); } catch (e) {} try { pinRoots(); } catch (e) {} if (W._gcTD2 && W._gcTD2.toast) W._gcTD2.toast('✕ Line removed. The approvals still wait on ✅ Approvals.', function(){ try { localStorage.removeItem('gc_appr_line_off'); } catch (e) {} try { pinRoots(); } catch (e) {} }); return; }   /* patch TODOOPEN */\n  /* patch INLINEAPPR */", 1),
 ("return t ? '<div class=\"apx-say\" style=\"font-size:13px;color:#0f172a;background:#f1f5f9;border-radius:8px;padding:6px 8px;margin:4px 0\">' + esc(t) + '</div>' : ''; })() : '')", "var dq = x && x.kind === 'dup_review' && x.meta && x.meta.dup; return t ? '<div class=\"apx-say\" style=\"font-size:13px;color:#0f172a;background:#f1f5f9;border-radius:8px;padding:6px 8px;margin:4px 0\">' + (dq && (dq.aLine || dq.bLine) ? '<div style=\"overflow-wrap:anywhere;margin-bottom:4px\"><b>1.</b> ' + esc(dq.aLine) + '<br><b>2.</b> ' + esc(dq.bLine) + '</div>' /* patch TODOOPEN: both jobs, side by side */ : '') + esc(t) + '</div>' : ''; })() : '')", 1),
 ("W._gcJobContactSheet = function(){\n", "W._gcJobContactSave = function(pid, ph, em){ save(pid, ph10(ph) ? s(ph) : '', okEmail(em) ? s(em) : ''); ST.call(W, sweep, 800); };   /* patch TODOOPEN: the To-Do's phone / e-mail boxes */\nW._gcJobContactSheet = function(){\n", 1),
]
S = [   # the same lines in index.html and in the tools/ copy
 ("tools/apprphonesec_block.js", "var m = /\\[data-(sub|inv|email)=", "var m = /\\[data-(sub|inv|email|ap2)="),
 ("tools/apprphonesec_block.js", "k = { sub: 'sub', inv: 'inv', email: 'eq' }[m[1]]", "k = { sub: 'sub', inv: 'inv', email: 'eq', ap2: 'ap2' }[m[1]]"),
 ("tools/apprsmooth_block.js", "    if (/^Last try:|^✏️/.test(t)) d.classList.add('gc-as-keep');", "    if (/^Last try:|^✏️/.test(t) || (x.kind === 'dup_review' && /^For the office/.test(t))) d.classList.add('gc-as-keep');   /* patch TODOOPEN: a duplicate card names both jobs */"),
 ("tools/jobmatch_tail.js", "  var P = projects(), pid = s(a.pid || (iv && iv.pid));\n", "  var P = projects(), pid = s(a.pid || (iv && iv.pid));\n  if (!pid && a.overhead === true) return { id: id, pid: '', state: 'picked', label: '✓ Overhead — no job', why: 'picked by ' + s(a._officeMatchedBy), found: '', noJobAt: '', cands: [], best: '', block: false };   /* patch TODOOPEN */\n"),
]
for a, b, n in L:
    assert x.count(a) == n, (x.count(a), a[:140]); x = x.replace(a, b)
for f, a, b in S:
    assert x.count(a) == 1, (x.count(a), a[:140]); x = x.replace(a, b)
    if h == R / 'index.html':
        p = R / f; t = p.read_text()
        if b not in t: assert t.count(a) == 1, (f, t.count(a), a[:100]); p.write_text(t.replace(a, b))
h.write_text(x); print('TODOOPEN: patched')
