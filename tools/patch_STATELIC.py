#!/usr/bin/env python3
"""patch STATELIC — the license of the job's state on every job paper, and the Mississippi 3.5% contractor tax by the job's address
(owner 12/11: "when making estimate in CRM make sure we have the correct license number for the correct state we are doing work in
and the auto 3.5% contractor tax for MS jobs"; "the template in CRM will have all 3" — the job's state first, then the other two).

  python3 tools/patch_STATELIC.py [index.html]

Adds <script src="statelic-core.js"> + <script id="gc-patch-statelic"> (tools/statelic_block.js) at the end of the page and
edits the places that decide the work state, the MS tax and the printed license line. Idempotent: each edit is skipped when
its new text is already there; a missing anchor stops the run (nothing is written).
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
orig = src
done, skipped = [], []

def rep(name, old, new, count=1):
    global src
    if new in src and (old not in src or old in new):
        skipped.append(name); return
    n = src.count(old)
    if n != count:
        sys.exit('patch STATELIC: anchor for %s found %d times (want %d)' % (name, n, count))
    src = src.replace(old, new)
    done.append(name)

M = '   /* patch STATELIC */'

# ── 1. the Estimate Builder: the work state follows the job's address; never a silent TN ─────────────────────────────
rep('detect', "function detectJobState(addr){\n  if(!addr||addr.trim().length<4){",
    "function detectJobState(addr){\n  if(window._gcStateLic&&window._gcStateLic.builder){ try{ return window._gcStateLic.builder.detect(addr); }catch(_sl){ try{ console.warn('[STATELIC]', _sl); }catch(_x){} } }" + M + "\n  if(!addr||addr.trim().length<4){")
rep('save-state', "    state:qs('ej-state')?.value||'TN',jobType:", "    state:qs('ej-state')?.value||'',jobType:")
rep('save-jobstate', "  settings.jobState=qs('ej-state')?.value||'TN';\n  const _n=", "  settings.jobState=qs('ej-state')?.value||'';" + M + "\n  const _n=")
rep('load-state', "  if(qs('ej-state'))qs('ej-state').value=f.state||'TN';", "  if(qs('ej-state'))qs('ej-state').value=f.state||'';" + M)
rep('load-jobstate', "  settings.jobState=f.state||'TN';\n", "  settings.jobState=f.state||'';" + M + "\n")
rep('settings-state', "const stateEl=qs('ej-state');if(stateEl)settings.jobState=stateEl.value||'TN';", "const stateEl=qs('ej-state');if(stateEl)settings.jobState=stateEl.value||'';")
rep('onstate', "  const state=qvs('ej-state')||'TN';\n  settings.jobState=state;", "  const state=qvs('ej-state')||'';" + M + "\n  settings.jobState=state;")
rep('prop-state', "      state:(qs('ej-state')?qs('ej-state').value:'')||settings.jobState||'TN',\n      jobState:settings.jobState||((qs('ej-state')?qs('ej-state').value:'')||'TN'),",
    "      state:(qs('ej-state')?qs('ej-state').value:'')||settings.jobState||'',\n      jobState:settings.jobState||((qs('ej-state')?qs('ej-state').value:'')||''),   /* patch STATELIC: no silent TN */")
rep('est-override', "const est={id:_stableId,_isDraft:false,", "const est={id:_stableId,_isDraft:false,jobStateOverride:(window._gcStateLic?window._gcStateLic.builder.override():''),")
# the MS tax in the builder's lines: on for an MS job unless the "only over $75,000" setting waives it
rep('ms-base', "  if(settings.jobState==='MS')return base*(1+(settings.msContractorTax||3.5)/100);",
    "  if(settings.jobState==='MS'&&!settings.msTaxWaived)return base*(1+(settings.msContractorTax||3.5)/100);" + M)
rep('ms-pct', "function _gcMsPct(){ return settings.jobState === 'MS' ? ", "function _gcMsPct(){ return (settings.jobState === 'MS' && !settings.msTaxWaived) ? ")
rep('ms-label', "${settings.jobState==='MS'&&(l.type||'labor')!=='mh'?", "${settings.jobState==='MS'&&!settings.msTaxWaived&&(l.type||'labor')!=='mh'?")
rep('ms-summary', "    ${settings.jobState==='MS'?`<div class=\"sr\" style=\"font-size:11px;color:var(--amber);font-weight:600\">",
    "    ${settings.jobState==='MS'&&!settings.msTaxWaived?`<div class=\"sr\" style=\"font-size:11px;color:var(--amber);font-weight:600\">")
rep('ms-inlines', "msInLines:settings.jobState==='MS', settings:{jobState:settings.jobState, msContractorTax:settings.msContractorTax}",
    "msInLines:settings.jobState==='MS'&&!settings.msTaxWaived, settings:{jobState:settings.jobState, msContractorTax:settings.msContractorTax, msTaxWaived:!!settings.msTaxWaived}", 2)
# the same math elsewhere honours the waiver
rep('ms-est2', "  var ms = s(st.jobState || T.jobState).toUpperCase() === 'MS' ? 1 + ", "  var ms = s(st.jobState || T.jobState).toUpperCase() === 'MS' && !st.msTaxWaived ? 1 + ")
rep('ms-estbig', "return st.jobState === 'MS' ? b * (1 + (num(st.msContractorTax) || 3.5) / 100) : b; }", "return st.jobState === 'MS' && !st.msTaxWaived ? b * (1 + (num(st.msContractorTax) || 3.5) / 100) : b; }")
rep('ms-bidest', "  if (st.jobState === 'MS') base = base * (1 + (num(st.msContractorTax) || 3.5) / 100);", "  if (st.jobState === 'MS' && !st.msTaxWaived) base = base * (1 + (num(st.msContractorTax) || 3.5) / 100);")
rep('ms-pbest', "  if (st.jobState === 'MS') b = b * (1 + (+st.msContractorTax || 3.5) / 100);", "  if (st.jobState === 'MS' && !st.msTaxWaived) b = b * (1 + (+st.msContractorTax || 3.5) / 100);")
rep('ms-propinlines', "    return !!(est.settings && String(est.settings.jobState || '').toUpperCase() === 'MS') && est._msTaxApplied !== true;",
    "    return !!(est.settings && String(est.settings.jobState || '').toUpperCase() === 'MS' && !est.settings.msTaxWaived) && est._msTaxApplied !== true;")
# the GrayCo proposal: is the job in Mississippi (the job's address, ZIP included, and the ⚙ setting)?
rep('prop-isms', "  function isMS(est){\n    var s=String((est&&(est.state||est.address))||'').toUpperCase();",
    "  function isMS(est){\n    try{ if(window._gcMsTax && est){ var _r = window._gcMsTax.forEst(est, { amount: parseFloat(est.totalCharge) || null }); if(_r.state) return _r.applies; } }catch(_sl){}" + M + "\n    var s=String((est&&(est.state||est.address))||'').toUpperCase();")
# a job's estimate started from the job / lead: its full address, its job on the tab, and the state right away
rep('newest', "var a = D.getElementById('ej-address'); if (a && !a.value) a.value = s(p.address);",
    "var a = D.getElementById('ej-address'); if (a && !a.value) a.value = (W._gcStateLic ? W._gcStateLic.addrOf(p) : s(p.address));")
rep('newest-detect', "    try { var n2 = D.getElementById('ej-name'); if (n2) n2.focus(); } catch (e) {}\n  });\n}",
    "    try { var _sl = openSlots[activeSlot]; if (_sl && pid) _sl.pid = s(pid); if (_sl && lid) _sl._gcLeadId = lid; var _dj = function(){ try { if (W.detectJobState) W.detectJobState((D.getElementById('ej-address') || {}).value || ''); } catch (e) {} }; _dj(); later(_dj, 1300); } catch (e) {}" + M + "\n    try { var n2 = D.getElementById('ej-name'); if (n2) n2.focus(); } catch (e) {}\n  });\n}")
# PlanBuilder estimates: the job's state, not whatever the builder had open last
rep('pb-upsert', "      var job = plan.kind === 'lead' ? leadOf(plan.pid) : jobOf(plan.pid);\n",
    "      var job = plan.kind === 'lead' ? leadOf(plan.pid) : jobOf(plan.pid);\n"
    "      try { if (W._gcMsTax && W._gcMsTax.settingsFor) { st = W._gcMsTax.settingsFor(st, job || { address: s(est && est.address) }, { amount: +(plan.est && plan.est.total) || null, override: est && est.jobStateOverride }); if (est) est.settings = Object.assign({}, est.settings || {}, { jobState: st.jobState, msContractorTax: st.msContractorTax, msTaxWaived: !!st.msTaxWaived }); } } catch (e) {}" + M + "\n")
rep('pb-new', "  var job = null; try { job = arr(W._crm && (o.kind === 'lead' ? W._crm.leads : W._crm.projects)).filter(function(p){ return s(p.id) === s(o.pid); })[0] || null; } catch (e) {}\n",
    "  var job = null; try { job = arr(W._crm && (o.kind === 'lead' ? W._crm.leads : W._crm.projects)).filter(function(p){ return s(p.id) === s(o.pid); })[0] || null; } catch (e) {}\n"
    "  try { if (W._gcMsTax && W._gcMsTax.settingsFor) st = W._gcMsTax.settingsFor(st, job || { address: s(o.address) }); } catch (e) {}" + M + "\n")

# ── 2. papers: the job's state license first ─────────────────────────────────────────────────────────────────────
rep('dochead', "'\">' + LIC + (o.tin ?", "'\">' + ((W._gcStateLic && W._gcStateLic.headLine(o.job)) || LIC) + (o.tin ?")
rep('pdflogo', "if (!opts.noLicense) line(LIC, 8, false, [90, 100, 115], ty + 23);", "if (!opts.noLicense) line((W._gcStateLic && W._gcStateLic.pdfLine(opts.job)) || LIC, 8, false, [90, 100, 115], ty + 23);" + M)
rep('est-print', "+(window._gcPrintHead?window._gcPrintHead():'<div class=\"hdr\"><h1>GrayCo Construction Services</h1><div class=\"sub\">TN License",
    "+(window._gcPrintHead?window._gcPrintHead({job:(window._gcStateLic?window._gcStateLic.builder.job():null)}):'<div class=\"hdr\"><h1>GrayCo Construction Services</h1><div class=\"sub\">TN License")
rep('est-proposal', "    +(window._gcPrintHead?window._gcPrintHead():'<div class=\"hdr\"><h1>GrayCo Construction Services</h1>'\n",
    "    +(window._gcPrintHead?window._gcPrintHead({job:(window._gcStateLic?window._gcStateLic.jobOfEst(est):null)}):'<div class=\"hdr\"><h1>GrayCo Construction Services</h1>'\n")
rep('gc-proposal', "(window._gcDocHeader?window._gcDocHeader({ tin: true }):", "(window._gcDocHeader?window._gcDocHeader({ tin: true, job: (window._gcStateLic?window._gcStateLic.jobOfEst(est):null) }):")
rep('printdoc1', "function printDoc(html, title){\n  if(Array.isArray(html)) html = html.join('');\n",
    "function printDoc(html, title){\n  if(Array.isArray(html)) html = html.join('');\n  try{ if(window._gcStateLic) html = window._gcStateLic.rewriteDoc(html); }catch(_sl){}" + M + "\n")
rep('printdoc2', "function printDoc(html, title){\n  var w = {document:{write:function(s){ window._gcOpenDocHTML(s); },close:function(){}}};",
    "function printDoc(html, title){\n  try{ if(window._gcStateLic && typeof html === 'string') html = window._gcStateLic.rewriteDoc(html); }catch(_sl){}" + M + "\n  var w = {document:{write:function(s){ window._gcOpenDocHTML(s); },close:function(){}}};")
rep('subscope', "'<div class=\"gc-scope-sub\">Bartlett, TN · TN License #85034 BCB · AR License #0486990627 · MS License #27769 · grayco-cs.com</div>',",
    "'<div class=\"gc-scope-sub\">Bartlett, TN · '+((window._gcStateLic&&window._gcStateLic.headLine(proj))||'TN License #85034 BCB · AR License #0486990627 · MS License #27769')+' · grayco-cs.com</div>',")
rep('payapp-g702', "    var doc = new J({ unit: 'pt', format: 'letter' });\n    pdfHead(doc, 'APPLICATION AND CERTIFICATE FOR PAYMENT (G702)'",
    "    var doc = new J({ unit: 'pt', format: 'letter' }); try { if (W._gcStateLic) W._gcStateLic.setDocJob(p, 8000); } catch (e) {}" + M + "\n    pdfHead(doc, 'APPLICATION AND CERTIFICATE FOR PAYMENT (G702)'")
rep('payapp-std', "    var doc = new J({ unit: 'pt', format: 'letter' });\n    pdfHead(doc, 'PAY APPLICATION #' + app.n,",
    "    var doc = new J({ unit: 'pt', format: 'letter' }); try { if (W._gcStateLic) W._gcStateLic.setDocJob(p, 8000); } catch (e) {}" + M + "\n    pdfHead(doc, 'PAY APPLICATION #' + app.n,")
rep('payapp-ms', "    y += 6; doc.setFont('helvetica', 'bold'); doc.text('Change order summary', 36, y);",
    "    try { var _ms = W._gcMsTax ? W._gcMsTax.forJob(p, { amount: c.l3 }) : null; if (_ms && _ms.applies) { doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text('Mississippi Contractor\\u2019s Tax (' + _ms.msPct + '%), included in the contract sum: ' + money(W._gcMsTax.includedIn(c.l3, _ms.msPct)), 40, y); y += 14; doc.setFontSize(10); } } catch (e) {}" + M + "\n"
    "    y += 6; doc.setFont('helvetica', 'bold'); doc.text('Change order summary', 36, y);")
rep('es-pdf', "line('(901) 585-0944 · billing@grayco-cs.com · TN License # 85034 BCB', 9, false, 8);",
    "line('(901) 585-0944 · billing@grayco-cs.com · ' + ((W._gcStateLic && W._gcStateLic.pdfLine(W._gcStateLic.jobOfEst(e))) || 'TN #85034 BCB · AR #0486990627 · MS #27769'), 9, false, 8);" + M)
rep('es-fallback', "billing@grayco-cs.com · TN License # 85034 BCB</div><h2>' + esc(est.name)",
    "billing@grayco-cs.com · ' + ((W._gcStateLic && W._gcStateLic.headLine(W._gcStateLic.jobOfEst(est))) || 'TN #85034 BCB · AR #0486990627 · MS #27769') + '</div><h2>' + esc(est.name)")
rep('es-label', "License line (blank = TN License # 85034 BCB)", "License line (blank = the job\\u2019s state license first, then TN / AR / MS)")
rep('workauth', "'I authorize GrayCo Construction Services, LLC (TN license #85034) to perform the work at '",
    "'I authorize GrayCo Construction Services, LLC (' + ((window._gcStateLic && window._gcStateLic.pdfLine(p)) || 'TN license #85034') + ') to perform the work at '")
# ── 3. the contract and the change order (📚 Forms & Docs): the MS tax line follows the job's address and the ⚙ setting ──
rep('contract-isms', "        var _isMS=/\\bMS\\b|MISSISSIPPI/.test(_st);",
    "        var _gm=(typeof window!=='undefined'&&window._gcMsTax)||null, _isMS=_gm?_gm.stateOf(j)==='MS':/\\bMS\\b|MISSISSIPPI/.test(_st);" + M)
rep('contract-applies', "          if(_msLine || (!_isResidential && _amt>10000)){",
    "          var _msAll=!!(_gm&&_gm.forJob(j,{amount:_amt||null}).applies);" + M + "\n          if(_msLine || (_gm ? _msAll : (!_isResidential && _amt>10000))){")
rep('contract-note', "(_msLine&&(_isResidential||_amt<=10000)?", "((_msLine||_msAll)&&(_isResidential||_amt<=10000)?")
rep('contract-note-text', "+'<p style=\"font-size:9px;color:#666\">Mississippi imposes a 3.5% contractor\\'s tax on non-residential construction where the total contract price exceeds $10,000 (Miss. Code Title 27, Ch. 65). This tax is included above and remitted by GrayCo as prime contractor.'+",
    "+'<p style=\"font-size:9px;color:#666\">'+(_gm&&_gm.contractNote?_gm.contractNote(j,_amt).included:'Mississippi imposes a 3.5% contractor\\'s tax on non-residential construction where the total contract price exceeds $10,000 (Miss. Code Title 27, Ch. 65). This tax is included above and remitted by GrayCo as prime contractor.')+")
rep('contract-notax-text', "<p style=\"font-size:10px\">This is a residential or sub-$10,000 Mississippi project. Mississippi sales/use tax (7%) on component materials is included in the contract price above; the 3.5% contractor\\'s tax does not apply.</p>';",
    "<p style=\"font-size:10px\">'+(_gm&&_gm.contractNote?_gm.contractNote(j,_amt).notApplied:'This is a residential or sub-$10,000 Mississippi project. Mississippi sales/use tax (7%) on component materials is included in the contract price above; the 3.5% contractor\\'s tax does not apply.')+'</p>';")
rep('co-ms', "        '<tr><td colspan=\"4\"><b>TOTAL CHANGE ORDER AMOUNT</b></td><td><b>'+(_pco?_coAmt:'$____________')+'</b></td></tr>'+\n      '</table>',",
    "        '<tr><td colspan=\"4\"><b>TOTAL CHANGE ORDER AMOUNT</b></td><td><b>'+(_pco?_coAmt:'$____________')+'</b></td></tr>'+\n"
    "        (function(){ try{ var _m = window._gcMsTax && p ? window._gcMsTax.forJob(p) : null; if(!_m || !_m.applies) return ''; return '<tr data-gc-co-ms=\"1\"><td colspan=\"4\">Mississippi Contractor\\'s Tax ('+_m.msPct+'%), included in the change order amount</td><td>'+(_pco?fmt$(window._gcMsTax.includedIn(_pco.amt,_m.msPct)):'')+'</td></tr>'; }catch(_sl){ return ''; } })()+" + M + "\n"
    "      '</table>',")
# ── 4. ⚙ Proposal rules' old license list reads the one table ──────────────────────────────────────────────────────
rep('pt-liclist', "function licList(){ var sv = S.saved || lsGet(LS) || {}, L = sv.licenses && typeof sv.licenses === 'object' ? sv.licenses : {}, o = coLic(); Object.keys(L).forEach(function(k){ if (/^[A-Z]{2}$/.test(k) && s(L[k])) o[k] = s(L[k]); }); return o; }",
    "function licList(){ var sv = S.saved || lsGet(LS) || {}, L = sv.licenses && typeof sv.licenses === 'object' ? sv.licenses : {}, o = W._gcStateLic ? W._gcStateLic.mapFor('construction') : coLic(); Object.keys(L).forEach(function(k){ if (/^[A-Z]{2}$/.test(k) && s(L[k]) && (!W._gcStateLic || !o[k])) o[k] = s(L[k]); }); return o; }" + M)
rep('pt-licfor', "function licenseFor(p){ var st = stateOf(p), L = licList();", "function licenseFor(p){ if (W._gcStateLic && p) { var _L = W._gcStateLic.lineFor(p); return _L.hasLicense ? _L.text : ''; } var st = stateOf(p), L = licList();")
rep('pt-onto', "function licenseOnto(html, p){ var l = licenseFor(p);", "function licenseOnto(html, p){ if (W._gcStateLic && p) return W._gcStateLic.rewrite(String(html || ''), p, { html: true }); var l = licenseFor(p);")
rep('pt-apply', "  html = licenseOnto(html, st.job);", "  html = licenseOnto(html, st.job || (W._gcStateLic ? W._gcStateLic.jobOfEst(e) : null));" + M)
rep('pt-ui', "    (function(){ var L = licList(), rm = licReminder(), sts = ",
    "    (function(){ if (W._gcStateLic) { var _m = W._gcStateLic.mapFor('construction'); return '<label>Licenses by state</label><div data-pr-lics-moved=\"1\" style=\"font-size:12px\">' + Object.keys(_m).map(function(k){ return esc(k) + ' #' + esc(_m[k]); }).join(' · ') + ' — edited in <a href=\"#\" onclick=\"window._gcStateLic.openSettings();return false\">🪪 Licenses by state</a> (⚙ Admin settings). Every job paper prints the job\\u2019s state first.</div>'; }" + M + " var L = licList(), rm = licReminder(), sts = ")
rep('pt-save', "licenses: lic, v: 1,", "licenses: (Object.keys(lic).length ? lic : ((S.saved && S.saved.licenses) || {})), v: 1,")

# ── 5. the page part ─────────────────────────────────────────────────────────────────────────────────────────────
block = open(os.path.join(HERE, 'statelic_block.js'), encoding='utf-8').read()
TAG = '<script id="gc-patch-statelic">'
if TAG in src:
    a = src.index(TAG) + len(TAG); b = src.index('</script>', a)
    if src[a:b].strip() != block.strip():
        src = src[:a] + '\n' + block + src[b:]; done.append('block (updated)')
    else: skipped.append('block')
else:
    src = src.rstrip('\n') + '\n<script src="statelic-core.js"></script>   <!-- patch STATELIC: shared with netlify/functions/_lib/statetax.js -->\n' + TAG + '\n' + block + '</script>\n'
    done.append('block')

if src != orig:
    open(path, 'w', encoding='utf-8').write(src)
print('patch STATELIC: %d edits applied%s; %d already there' % (len(done), (' (' + ', '.join(done) + ')') if done else '', len(skipped)))
