#!/usr/bin/env python3
"""Idempotent patch ESTKEEP (owner 12/23, on Owner 2's computer) — run after patch_ONEPRICE.py:
  · "I edited a bunch of contract language, exclusions, clicked them … make proposal, nothing changed" and "all info clicked into estimate should
    be saving as we type it": the full builder's autosave now sees the ticks, your own notes, payment terms and draw schedule; a new estimate is
    kept as soon as something is typed; the easy estimate saves by itself 1.5 s after the last change (and keeps an unfinished one on the device).
  · "Hit pdf … this came up": PDF never picks the staff material list (or any internal file) as the proposal, and in the builder it prints what is
    on the screen. A saved web page shows as a page, never as its code. The same guard on the job's papers and in the portal.
  · "Some of these should be checked auto depending on the type of job …": notes, exclusions and clauses follow the job's type — the ones for that
    type are ticked, the ones for other types are not listed.
  · Word: the pictures (logo, QR codes) are inside the file.
  · The portal QR is the job's own link only when the estimate and the job agree on the customer or the address.
Usage: python3 tools/patch_ESTKEEP.py [index.html]"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
t = open(p, encoding='utf-8').read()
if '/* patch ESTKEEP */' in t:
    print('ESTKEEP: already patched'); sys.exit(0)
copies = {}
def cp(f):
    if f not in copies: copies[f] = open(os.path.join(ROOT, f), encoding='utf-8').read()
    return copies[f]
def once(f, old, new):
    global t
    assert t.count(old) == 1, ('ESTKEEP anchor', f, t.count(old), old[:160]); t = t.replace(old, new)
    if f:
        c = cp(f); assert c.count(old) == 1, ('ESTKEEP copy anchor', f, c.count(old), old[:160]); copies[f] = c.replace(old, new)
QE, EA, PT = 'tools/quickest_tail.js', 'tools/estany.js', 'tools/propterms.js'

# ── the full builder: everything on the screen counts as a change ──
once(None, "return v.join('|') + '#' + JSON.stringify(bLines());", "return v.join('|') + '#' + JSON.stringify(bLines()) + '#' + (W._gcPropTerms && W._gcPropTerms.sig ? W._gcPropTerms.sig() : '');   /* patch ESTKEEP */")
once(PT, "W._gcPropTerms = { myPref: myPref,", "W._gcPropTerms = { sig: function(){ var x = slotState(); return x ? JSON.stringify([x.custBy === 'person' ? x.cust : '', x._fe, x.add, x.pay, x.draw]) : ''; }, myPref: myPref,")
once(None, "  var name = fld('ej-name'); if (!name || !bLines().length) return false;\n",
"""  var name = fld('ej-name'); if (!name) { var nx = fld('ej-gc') || fld('ej-address'), nb = D.getElementById('ej-name'); if (nx && nb && D.activeElement !== nb) { nb.value = nx; name = nx; } }   /* no name yet: the customer's */
  if (!name || !(bLines().length || (M.sess && M.sess.typed))) return false;
""")
once(None, "  if (isNew && (!fld('ej-name') || !bLines().length)) { M.skip", "  if (isNew && (!(fld('ej-name') || fld('ej-gc') || fld('ej-address')) || !(bLines().length || M.sess.typed))) { M.skip")
once(None, "['input', 'change', 'keydown', 'pointerdown', 'paste', 'drop'].forEach(function(n){ D.addEventListener(n, function(ev){ try { var t = ev.target; if (M.sess && t && t.closest && t.closest('#gc-est-overlay')) M.sess.touched = true;",
           "['input', 'change', 'keydown', 'pointerdown', 'paste', 'drop'].forEach(function(n){ W.addEventListener(n, function(ev){ try { var t = ev.target; if (M.sess && t && t.closest && t.closest('#gc-est-overlay')) { M.sess.touched = true; if (ev.isTrusted && (n === 'input' || n === 'change')) M.sess.typed = true; }")
once(None, "  if (rec && sess.pid && rec.pid === sess.pid) setCrm(rec);\n  M.saves++;", "  if (rec) setCrm(rec);   /* every save reaches the company list, with a job or without */\n  M.saves++;")
once(None, "  later(function(){ try { if (W._gcEstPdfOpenId) W._gcEstPdfOpenId(rec.id); else W.printEst(); } catch (e) { warn(e); } }, 300);",
           "  try { if (W._gcEstPdfOpen) W._gcEstPdfOpen(rec, { current: true }); else W.printEst(); } catch (e) { warn(e); }   /* what is on the screen now; earlier copies stay on 📐 All estimates */")

# ── a new estimate being filled in is never replaced when the builder finishes loading its old tabs ──
once(None, "    var keep=openSlots.filter(function(x){ return x&&x._savedEstId&&!ids[x.slotId]; });\n    if(!keep.length) return null;\n    try{ saveSlotState(); }catch(e){}\n",
           "    try{ saveSlotState(); }catch(e){}\n    var keep=openSlots.filter(function(x){ var f=(x&&x.fields)||{}; return x&&(x._savedEstId||x._gcNew||(x.lines||[]).length||f.name||f.gc)&&!ids[x.slotId]; });   /* patch ESTKEEP: + one that is being typed */\n    if(!keep.length) return null;\n")
once(None, "    try { var n2 = D.getElementById('ej-name'); if (n2) n2.focus(); } catch (e) {}\n  });\n}\nfunction dup(){", "    try { var n2 = D.getElementById('ej-name'); if (n2) n2.focus(); } catch (e) {}\n    try { openSlots[activeSlot]._gcNew = 1; saveSlotState(); } catch (e) { warn(e); }   /* the job's name and customer stay when the builder draws itself again */\n  });\n}\nfunction dup(){")

# ── the PDF viewer ──
once(None, "window._gcEstSentCopies = async function(est){\n", "/* a file that is the estimate's proposal — never the material list, a sub's paper or any internal file that carries the estimate's id */\nwindow._gcEstPaper = function(d){ return !!d && d.deleted !== true && d.internal !== true && d.materialList !== true && !d.scopeDoc && !d.subId && !d.subOnly && !/^material list\\b/i.test(s(d.name)); };\nfunction plainHtml(x){ var m = /^data:text\\/html[^,]*,/i.exec(s(x)); if (!m) return x; var b = s(x).slice(m[0].length); try { return /;base64/i.test(m[0]) ? new TextDecoder().decode(Uint8Array.from(atob(b), function(c){ return c.charCodeAt(0); })) : decodeURIComponent(b); } catch (e) { return x; } }\nwindow._gcEstSentCopies = async function(est){\n")
once(None, "    if(!d) return;\n    var mine = ids[s(d.estId)]", "    if(!window._gcEstPaper(d)) return;\n    var mine = ids[s(d.estId)]")
once(None, "  removeViewer();\n  if(kind === 'html' && window._gcBrandPrintHtml)", "  removeViewer();\n  if(kind === 'html') body = plainHtml(body);\n  if(kind === 'html' && window._gcBrandPrintHtml)")
once(None, "window._gcEstPdfOpen = async function(est){", "window._gcEstPdfOpen = async function(est, o){")
once(None, "  var copies = await window._gcEstSentCopies(est);\n  var title = (est.name || 'Estimate')", "  if(o && o.current) return viewer((est.name || 'Estimate') + (est.num ? ' · #' + est.num : ''), 'As it is now · ' + fmtDay(iso()), currentDoc(est), 'html', '');\n  var copies = await window._gcEstSentCopies(est);\n  var title = (est.name || 'Estimate')")
once(None, "  var est = (list || []).find(function(e){ return e && s(e.id) === s(id); }) || ((window._gcEstimatesState || []).find(function(e){ return e && s(e.id) === s(id); }));",
           "  var est = [list, window._gcEstimatesState || []].map(function(L){ return (L || []).find(function(e){ return e && s(e.id) === s(id); }); }).filter(Boolean).sort(function(a, b){ return s(b.updatedAt || b.savedAt).localeCompare(s(a.updatedAt || a.savedAt)); })[0];   /* the newest one */")
once(None, "      var pdf = docs.filter(function(d){ return s(d.estimateId) === s(e.id); })[0];\n      out.push({ k: 'est',", "      var pdf = docs.filter(function(d){ return s(d.estimateId) === s(e.id) && (!W._gcEstPaper || W._gcEstPaper(d)); })[0];\n      out.push({ k: 'est',")
once(None, "return d && d.deleted !== true && String(d.estimateId) === String(e.id) && /^sb:crm-files\\//.test(s(d.ref)); })[0] || null; }", "return d && d.deleted !== true && String(d.estimateId) === String(e.id) && /^sb:crm-files\\//.test(s(d.ref)) && (!window._gcEstPaper || window._gcEstPaper(d)); })[0] || null; }")

# ── the easy estimate saves by itself ──
once(QE, "function touch(){ if (S.cur) { S.cur.dirty = true; } }", """/* patch ESTKEEP */ function touch(){ if (S.cur) { S.cur.dirty = true; S.cur.unrem = true; clearTimeout(S.qt); S.qt = later(quiet, 1500); } }
/* saves what is typed, without redrawing the form (the prices are kept for the price list when the person saves or leaves) */
function quiet(){
  var st = S.cur; if (!st || !st.dirty || st.busy) return; if (D.getElementById('gc-qe-pv')) return;   /* the paper saves its own */
  try { if (ready() || (!st.id && !st.typed)) { keepHere(st); return; }
    var e = build('draft'); put(e); st.id = e.id; st.dirty = false; keepHere(null); var b = D.querySelector('#gc-qe [data-qe-msg]'); if (b && !(S.msg && S.msg[1] === 'warn')) status0('Saved ✓'); } catch (x) { warn(x); }
}
function status0(t){ var b = D.querySelector('#gc-qe [data-qe-msg]'); S.msg = [t, 'ok']; if (b) { b.className = 'st on ok'; b.textContent = t; } }
/* not ready to be an estimate yet (no job or customer picked): kept on this device for the same person, and put back next time */
var KEEP = 'gc_qe_keep';
function keepHere(st){ try { if (!st) { localStorage.removeItem(KEEP); return; } if (!st.typed || st.id) return; var c = clone(st); c.busy = false; var v = JSON.stringify({ at: Date.now(), by: meName(), st: c }); if (v.length < 400000) localStorage.setItem(KEEP, v); } catch (e) {} }
function keptHere(pid, lid){ try { var k = JSON.parse(localStorage.getItem(KEEP) || 'null'); return k && k.st && k.by === meName() && Date.now() - k.at < 14 * 864e5 && s(k.st.pid) === s(pid) && s(k.st.leadId) === s(lid) ? k.st : null; } catch (e) { return null; } }
W.addEventListener('pagehide', function(){ quiet(); }); D.addEventListener('visibilitychange', function(){ if (D.hidden) quiet(); });""")
once(QE, "function onInput(ev){\n  var t = ev.target, st = S.cur; if (!st || !t || !t.getAttribute) return;\n", "function onInput(ev){\n  var t = ev.target, st = S.cur; if (!st || !t || !t.getAttribute) return;\n  if (t.tagName !== 'SELECT') st.typed = true;\n")
once(QE, "  autoPrice(S.cur); S.cur.dirty = false; paint(); watchView();", "  var bk = !dr && !ctx.estId ? keptHere(S.cur.pid, S.cur.leadId) : null; if (bk) S.cur = Object.assign(S.cur, bk, { busy: false });\n  autoPrice(S.cur); S.cur.dirty = !!bk; paint(); watchView(); if (bk) status('Here is what you typed before. Pick a template to start over.', 'ok');")
once(QE, "    if (!st.dirty) { close(); return; }\n", "    if (!st.dirty && !st.unrem) { close(); return; }\n")
once(QE, "    if (st.dirty && S.leave !== st) { if (ready())", "    if ((st.dirty || st.unrem) && S.leave !== st) { keepHere(st); if (ready())")
once(QE, "  put(e); st.id = e.id; st.dirty = false;\n  return seen(e)", "  put(e); st.id = e.id; st.dirty = false; st.unrem = false; keepHere(null);\n  return seen(e)")
once(QE, "if (st.dirty && !ready()) save('draft');   /* patch QELINES: making", "if ((st.dirty || st.unrem) && !ready()) save('draft');   /* patch QELINES: making")
once(QE, "repaint: function(){ paint(); }, status: status, canEditTpl", "repaint: function(){ paint(); if (S.cur && S.cur.dirty) { S.cur.typed = true; touch(); } }, status: status, canEditTpl")
once(EA, "lines need a sub\\'s price. Nothing is saved or sent until you do it.'", "lines need a sub\\'s price. Nothing is sent until you send it.'")

# ── notes / exclusions / clauses by the job's type ──
once(PT, "function state(e, id){\n", """/* patch ESTKEEP: which job types an item belongs to (its templates; the never-ticked ones by their family), and this job's own types */
var FAM = { r_: [RES, ROOFT], cs: [COM], cg: [COMGC], m_: [MIT], i_: [INS], e_: [ENV], nc: [NEW] },
  FAMX = { n_drying: [MIT], n_equip_prop: [MIT], n_rebuild: [MIT], n_mold: [MIT], n_asbestos: [MIT, ENV], x_dumpster: [COM, COMGC], x_bonds: [COM, COMGC], n_permits: [RES, ROOFT, ENV, NEW] },
  ROOFX = { r_x_deck: 1, r_x_gutters: 1, r_x_landscape: 1 }, TWIN = { r_x_scope: 'x_scope', x_dumpster: 'x_sub_equip', nc_n_dep: '*', cs_x_permits: 'x_bonds' },
  KWORD = {}; KWORD[RES] = 'residential'; KWORD[ROOFT] = 'roofing'; KWORD[COM] = 'commercial'; KWORD[COMGC] = 'commercial'; KWORD[MIT] = 'mitigation'; KWORD[INS] = 'insurance'; KWORD[ENV] = 'environmental'; KWORD[NEW] = 'new construction';
function jobFams(key, e, p){
  var com = function(){ var r = null; try { r = T() && T().comRole ? T().comRole(p, e) : null; } catch (x) {} return r && r.role === 'gc' ? COMGC : COM; }, k = kindOf(p, e), F;
  if (key === ROOFT) F = [ROOFT, comJob(p, e) ? com() : RES]; else if (key !== 'std' && KWORD[key]) F = [key];
  else F = k === 'roofing' ? [ROOFT, comJob(p, e) ? com() : RES] : [{ commercial: com(), mitigation: MIT, insurance: INS, environmental: ENV, newcon: NEW }[k] || RES];
  if (F.indexOf(INS) < 0 && insKindPT(e, p, { kind: k })) F.push(INS);
  return F;
}
function famsOf(it){ var id = s(it.id); if (FAMX[id]) return FAMX[id]; if (arr(it.tpls).indexOf('std') >= 0) return null; var L = arr(it.tpls); return L.length ? L : FAM[id.slice(0, 2)] || null; }   /* null = any job */
function state(e, id){
""")
once(PT, "  var base = R.items.slice();\n", "  var base = R.items.slice(), JF = jobFams(key, e, p), mine = function(it){ var F = famsOf(it); return !F || F.some(function(f){ return JF.indexOf(f) >= 0; }); }, roofOn = null, isRoof = function(){ if (roofOn == null) { var re = wordsRe(ROOF); roofOn = JF.indexOf(ROOFT) >= 0 || lineItems(e).some(function(x){ return re.test(x.desc + ' ' + x.cat); }) || re.test(s(e.name) + ' ' + s(e.jobType)); } return roofOn; };\n")
once(PT, "    var re = wordsRe(it.conflict), hit = re ?", """    if (key === 'std') {   /* the GrayCo standard paper on this type of job: its type's own notes and exclusions too, never another type's */
      if (on && it.id === 'n_permits' && !mine(it)) on = false;
      if (!on && it.sect !== 'clause' && !arr(it.cust).length && !TWIN[it.id] && arr(it.tpls).some(function(k){ return JF.indexOf(k) >= 0; })) on = true;
    }
    var re = wordsRe(it.conflict), hit = re ?""")
once(PT, "auto: on, why: person ? '' : why, person: person });\n  });", "auto: on, why: person ? '' : why, person: person, fits: mine(it) && (!(it.need || ROOFX[it.id]) || isRoof()) });\n  });\n  /* two items that say the same thing: only the one that prints is listed */\n  items.forEach(function(x){ var w = TWIN[x.id]; if (!w || x.on) return; var y = items.filter(function(z){ return z.id === w; })[0]; if (w === '*' || (y && y.on)) x.fits = false; });\n  items.forEach(function(x){ if (x.id === 'x_scope' && !x.on && items.some(function(z){ return z.id === 'r_x_scope' && z.on; })) x.fits = false; });")
once(PT, "items: items, pay: payOf(e, key), job: p };\n", "items: items, pay: payOf(e, key), job: p, fams: JF, famWord: JF.map(function(f){ return KWORD[f]; }).filter(function(w, i, L){ return w && L.indexOf(w) === i; }).join(' + ') };\n")
once(PT, "return x.sect === sc; });\n    var addRow", "return x.sect === sc && (x.on || x.added || x.why || x.fits !== false); });   /* patch ESTKEEP: only what this type of job can use */\n    var addRow")
once(PT, "return '<div class=\"sec\">' + title + '</div>' + addRow", "return '<div class=\"sec\">' + title + (S2.famWord && sc !== 'clause' ? ' <span style=\"font-weight:500;color:#57534e\" data-pt-fam>— for a ' + esc(S2.famWord) + ' job</span>' : '') + '</div>' + addRow")

# ── Word with its pictures ──
once(QE, "        var blob = new Blob(['\\ufeff', h], { type: 'application/msword' }), url = URL.createObjectURL(blob), x = D.createElement('a');",
         "        var fn = 'GrayCo Proposal - ' + (s(e.name).replace(/[^a-zA-Z0-9 ]/g, '') || 'Estimate') + '.doc'; if (W._gcWordFile) { W._gcWordFile(h, fn).catch(warn); return; }\n        var blob = new Blob(['\\ufeff', h], { type: 'application/msword' }), url = URL.createObjectURL(blob), x = D.createElement('a');")
once(None, "      + '    var docHtml=document.documentElement.outerHTML;'\n", "      + '    var docHtml=document.documentElement.outerHTML;'\n      + '    var gw=null; try{ gw=[window,window.parent,window.opener].filter(function(x){ return x&&x._gcWordFile; })[0]; }catch(e0){} if(gw){ gw._gcWordFile(docHtml,\"GrayCo Proposal - '+esc(proj).replace(/[^a-zA-Z0-9 ]/g,'')+'.doc\"); return; }'\n")
once(None, "    var blob=new Blob(['\\ufeff'+html], {type:'application/msword'});\n", "    if(window._gcWordFile){ window._gcWordFile(html,(proj.replace(/[^a-z0-9]+/gi,'_')||'GrayCo_Estimate')+'.doc'); return true; }\n    var blob=new Blob(['\\ufeff'+html], {type:'application/msword'});\n")

# ── the portal QR: this customer's own job, or the plain sign-in page ──
once(None, "function portalOnto(html, e){\n", """/* the job's private link goes on the paper only when the estimate and the job name the same customer or the same place */
function linkFor(e, p){
  var u = linkOf(p); if (!u) return ''; var w = function(v){ return low(v).replace(/[^a-z0-9 ]+/g, ' ').split(/\\s+/).filter(function(x){ return x.length > 2 && !/^(the|and|llc|inc|company|homes?|construction)$/.test(x); }); }, sameName = function(a, b){ a = w(a); b = w(b); return !a.length || !b.length || a.some(function(x){ return b.indexOf(x) >= 0; }); };
  var ad = function(v){ var m = /^\\s*(\\d+)\\s+(?:[nsew]\\.?\\s+)?([a-z0-9]+)/i.exec(s(v)); return m ? m[1] + ' ' + low(m[2]) : ''; }, a = ad(e.address || (e.quick && e.quick.overview && e.quick.overview.location)), b = ad(p.address || p.jobAddress);
  if (a && b && a === b) return u; var en = s(e.client || e.gc || e.customer), ok = [p.client, p.clientName, p.customer, p.gc, p.company].map(s).filter(Boolean); if (en && ok.length && !ok.some(function(x){ return sameName(en, x); })) return '';
  return u;
}
function portalOnto(html, e){
""")
once(None, "portalHtml(BUILTIN[0], e, p, linkOf(p))", "portalHtml(BUILTIN[0], e, p, linkFor(e, p))")
once(None, "  var p = jobOfEst(e), url = linkOf(p);\n  if (s(t.title))", "  var p = jobOfEst(e), url = linkFor(e, p);\n  if (s(t.title))")

# ── one paper: PDF, "Make proposal" and the file kept on the job print the same thing Send does (ticks, notes, terms, template) ──
once(None, "  // Open the GrayCo-format proposal in a print/save window (or overlay if popups blocked).\n", """  /* the standard paper + this estimate's own ticks, notes, exclusions, payment terms and template (what Send has always used) */
  window._gcProposalPaper = function(est){
    var h = window._gcBuildGrayCoProposal(est);
    try { if (window._gcEstTpl && window._gcEstTpl.wrap && String(h).indexOf('data-gc-pt="1"') < 0) h = window._gcEstTpl.wrap(String(h).replace(/<!--gc-std-portal-->[\\s\\S]*?<!--\\/gc-std-portal-->/, ''), est); } catch (e) { console.warn('[GC] proposal paper', e); }
    return h;
  };
  // Open the GrayCo-format proposal in a print/save window (or overlay if popups blocked).
""")
once(None, "    var html=window._gcBuildGrayCoProposal(est);\n    if(window._gcOpenDocHTML)", "    var html=window._gcProposalPaper(est);\n    if(window._gcOpenDocHTML)")
once(None, "      var html = window._gcBuildGrayCoProposal(est);\n      var name = ((window._gcDocNameFor", "      var html = window._gcProposalPaper(est);\n      var name = ((window._gcDocNameFor")
once(None, "  try{ if(window._gcBuildGrayCoProposal) html = window._gcBuildGrayCoProposal(est); }catch(e){}\n  if(!html){ try{ html = window._gcEstimateDocument", "  try{ if(window._gcProposalPaper) html = window._gcProposalPaper(est); }catch(e){}\n  if(!html){ try{ html = window._gcEstimateDocument")
once(None, "archive(est, window._gcBuildGrayCoProposal(est), 'proposal')", "archive(est, window._gcProposalPaper(est), 'proposal')")
once(None, "return W._gcBuildGrayCoProposal(e); } },\n  { id: 'estimate_summary'", "return (W._gcProposalPaper || W._gcBuildGrayCoProposal)(e); } },\n  { id: 'estimate_summary'")
# "Make proposal" takes the saved estimate: the terms, the customer and the job go with it
once(None, "    if(!est.lines.length){ alert('Add some line items first, then generate the proposal.'); return; }\n", """    try{ if(window._gcEST3 && window._gcEST3.flush) window._gcEST3.flush();
      var _sv=(estimates||[]).filter(function(x){ return x&&x.id===(openSlots[activeSlot]||{})._savedEstId; })[0]||null, _c0=((window._crm&&window._crm.estimates)||[]).filter(function(x){ return _sv&&x&&x.id===_sv.id; })[0]||null;
      if(_sv){ est.id=_sv.id; est.pid=_sv.pid||(_c0&&_c0.pid)||''; est.leadId=_sv.leadId||''; est.gc=_sv.gc||''; est.client=est.client||_sv.client||_sv.gc||''; est.jobType=_sv.jobType||''; ['propTerms','payTerms','drawPlan','proposalTemplate','clientPhone','status'].forEach(function(k){ if(_sv[k]!=null) est[k]=_sv[k]; }); }
      else if(window._gcPropTerms && window._gcPropTerms.onSave){ est.gc=(qs('ej-gc')||{}).value||''; est.jobType=(qs('ej-type')||{}).value||''; window._gcPropTerms.onSave(est); }
    }catch(_oe){ console.warn('[GC] proposal terms', _oe); }
    if(!est.lines.length){ if(typeof window.toast==='function') window.toast('Add some line items first, then make the proposal.'); return; }
""")
once(None, "W._gcEST3 = {\n", "W._gcEST3 = {\n  flush: flush,\n")

# the paper viewer: a white bar with same-size buttons (no navy)
once(None, 'background:#0f2440;color:#fff;flex-wrap:wrap">\'\n    + \'<button id="gc-est-pdf-back" style="background:#334155;color:#fff;border:none;border-radius:6px;padding:8px 12px;font-weight:700;cursor:pointer">', 'background:#fff;color:#111827;border-bottom:1px solid #e5e7eb;flex-wrap:wrap">\'\n    + \'<button id="gc-est-pdf-back" style="background:#fff;color:#111827;border:1px solid #cbd5e1;border-radius:10px;min-height:44px;padding:8px 14px;font-weight:700;cursor:pointer">')
once(None, '<div style="font-size:11px;color:#9ab">\' + esc(sub || \'\') + \'</div></div>\'\n    + (window._gcEstSigned', '<div style="font-size:12px;color:#4b5563">\' + esc(sub || \'\') + \'</div></div>\'\n    + (window._gcEstSigned')
once(None, 'rel="noopener" style="background:#4f46e5;color:#fff;text-decoration:none;border-radius:6px;padding:8px 12px;font-weight:700;font-size:12px">Open in new tab</a>\'\n    + \'<button id="gc-est-pdf-x" style="background:#e5e7eb;color:#111;border:none;border-radius:6px;padding:8px 12px;font-weight:700;cursor:pointer">', 'rel="noopener" style="background:#fff;color:#111827;border:1px solid #cbd5e1;text-decoration:none;border-radius:10px;min-height:44px;box-sizing:border-box;display:inline-flex;align-items:center;padding:8px 14px;font-weight:700;font-size:14px">Open in new tab</a>\'\n    + \'<button id="gc-est-pdf-x" style="background:#fff;color:#111827;border:1px solid #cbd5e1;border-radius:10px;min-height:44px;padding:8px 14px;font-weight:700;cursor:pointer">')

once(None, '      if(!unsaved.length){ if(ind) ind.remove(); return; }\n', '      if(ind) ind.remove(); return;   /* patch ESTKEEP: estimates save by themselves (and an unfinished one is offered back on opening): no "click Save" sticker over the page */\n      if(!unsaved.length){ if(ind) ind.remove(); return; }\n')

# ── the Word maker, after everything else ──
block = '<script id="gc-patch-wordfile">\n' + open(os.path.join(ROOT, 'tools/wordfile.js'), encoding='utf-8').read().strip() + '\n</script>\n'
i = t.rfind('</script>') + len('</script>'); t = t[:i] + '\n' + block.rstrip('\n') + t[i:]
assert '/* patch ESTKEEP */' in t
open(p, 'w', encoding='utf-8').write(t)
if os.path.abspath(p) == os.path.join(ROOT, 'index.html'):
    for f, c in copies.items(): open(os.path.join(ROOT, f), 'w', encoding='utf-8').write(c)
print('ESTKEEP: patched')
