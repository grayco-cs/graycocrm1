#!/usr/bin/env python3
"""patch DOCTRUTH, part 3: index.html (owner 12/28: "any real document with signatures is real and what is fact" · "a signed document always takes away the
unsigned" · "signed documents change contract amounts, change orders do too"). Loads /doctruth.js and hands it the papers an admin or the office puts in; the
signed amount goes through the contract log (also over a typed amount, Undo puts that back); the SIGNEDREP block checks that the signed file opens before an
unsigned copy goes, and moves its links. Idempotent."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); n = 0
F = os.path.join(R, 'index.html'); t = t0 = open(F, encoding='utf-8', newline='').read()
def once(a, b, what):
    global n, t
    if b in t: return
    if t.count(a) != 1: sys.exit('DOCTRUTH: %s found %d times' % (what, t.count(a)))
    n += 1; t = t.replace(a, b)

once("""<script src="invvoid.js" id="gc-patch-invvoid"></script>""", """<script src="invvoid.js" id="gc-patch-invvoid"></script>
<script src="doctruth.js" id="gc-patch-doctruth"></script>""", 'script tag')
# the reader's hook, before its own rules
once("""  var fill = o && o.read && o.read.fill, m = o && o.m, card = o && o.card;
""", """  if (o && o.card && !o._dt && W._gcDocTruth && W._gcDocTruth.takes(o)) return W._gcDocTruth.run(o, run);   /* patch DOCTRUTH: a signed paper / our own invoice from the office */
  var fill = o && o.read && o.read.fill, m = o && o.m, card = o && o.card;
""", 'docfill hook')
once("""    var dec = decide(p, m, read, it && it.name);
    if (dec.act === 'none' || !docId) return null;""", """    if (docId && W._gcDocTruth && W._gcDocTruth.takes({ m: m, read: read, rec: { id: docId } })) return null;   /* patch DOCTRUTH: it marks and asks once */
    var dec = decide(p, m, read, it && it.name);
    if (dec.act === 'none' || !docId) return null;""", 'onRead')
once("""pid: force.pid || CTX.pid, subId: force.subId || CTX.subId, audience: force.audience, kind: force.kind })""", """pid: force.pid || CTX.pid, subId: force.subId || CTX.subId, audience: force.audience, kind: force.kind, sig: true })""", 'sig')
# the contract log: a named paper, also over a typed amount or an admin's own number
once("""async function use(pid){
  var p = projById(pid); if (!p || !isStaffMoney()) return false;
  var docs = await docsList(), o = plan(p, docs); if (!o.top) return false;
""", """async function use(pid, px){   /* patch DOCTRUTH: px = one signed paper { docId, file, amount, at, by, date } */
  var p = projById(pid); if (!p || !isStaffMoney()) return false;
  var o = px && num(px.amount) > 0 ? { top: { kind: 'doc', docId: s(px.docId), file: s(px.file), amount: r2(px.amount), at: s(px.date) || s(px.at), by: s(px.by) } } : plan(p, await docsList()); if (!o.top) return false;
""", 'use')
once("""via: 'contractamt' }, contractLog: logOf(p).concat([e]) };
  if (isPipe(p)) { patch.status = sgU;""", """via: 'contractamt' }, contractLog: logOf(p).concat([e]) };
  if (px) {   /* patch DOCTRUTH */
    e.was.contractOverride = p.contractOverride || null; e.was.contractTypedAt = s(p.contractTypedAt); patch.contractFrom.paperDate = s(px.date);
    if (ovr(p)) patch.contractOverride = { state: 'auto', cleared: true, at: e.at, by: e.by, why: 'signed paper: ' + s(px.file) };
    ['contractAmount', 'contractAmt'].forEach(function(k){ if (p[k] != null && p[k] !== '') { patch[k] = o.top.amount; e.was[k] = p[k]; } });
  }
  if (isPipe(p)) { patch.status = sgU;""", 'use patch')
once("""    patch.contract = x.was.contract; patch.contractFrom = x.was.contractFrom || { cleared: at };""", """    if ('contractTypedAt' in x.was) { patch.contractTypedAt = x.was.contractTypedAt || null; if (x.was.contractOverride) patch.contractOverride = x.was.contractOverride; ['contractAmount', 'contractAmt'].forEach(function(k){ if (x.was[k] != null) patch[k] = x.was[k]; }); }   /* patch DOCTRUTH: what a person had typed is back */
    patch.contract = x.was.contract; patch.contractFrom = x.was.contractFrom || { cleared: at };""", 'undo')
once("""    o.top = top; o.others = sig.filter(function(x){ return x !== top; });
    if (typed) {""", """    o.top = top; o.others = sig.filter(function(x){ return x !== top; });
    if (cur > 0 && top.kind === 'doc' && Math.abs(cur - top.amount) >= 0.01 && Math.abs(cur + cosOf(p.id).reduce(function(z, c){ return z + num(c.amt != null ? c.amt : c.amount); }, 0) - top.amount) < 0.01) o.act = 'none';   /* patch DOCTRUTH: its total is this contract with the approved change orders */
    else if (typed) {""", 'with change orders')
# signed copies: the file opens first, its links go along, look before doing
once("""function run(){
  ST.runs++;
  var at = nowIso(), by = myName();
  return Promise.all([docsNow(), reqsNow()]).then(function(v){
    var list = v[0], reqs = v[1], ids = {}, SR = C();
""", """/* patch DOCTRUTH: before an unsigned copy goes, the signed file has to open from the storage (not empty, a PDF is a PDF). Checked first, then the list is read fresh */
var OKS = {}, NOK = {};
function fk(d){ return s(d.ref) || s(d.id); }
function opens(d){
  var r = s(d.ref) || s(d.data || d.url || d.dataUrl), pdf = /\\.pdf$/i.test(s(d.name)) || /pdf/.test(s(d.type)); if (OKS[fk(d)]) return Promise.resolve(true);
  if (/^portal-signature/.test(s(d.source))) { OKS[fk(d)] = true; return Promise.resolve(true); }   /* signed in the CRM or the portal: the signature itself is kept with the request */
  if (/^data:/i.test(r)) { OKS[fk(d)] = r.length > 200; return Promise.resolve(OKS[fk(d)]); }
  if (!r || typeof W._gcFileUrl !== 'function') return Promise.resolve(false);
  return Promise.resolve(W._gcFileUrl(r)).then(function(u){ return u ? W.fetch(u, { headers: { Range: 'bytes=0-2047' } }) : null; }).then(function(x){ return x && x.ok ? x.arrayBuffer() : null; }).then(function(b){ var a = b ? new Uint8Array(b) : [], ok = a.length > 0 && (!pdf || String.fromCharCode.apply(null, [].slice.call(a, 0, 1024)).indexOf('%PDF') >= 0); if (ok) OKS[fk(d)] = true; return ok; }).catch(function(){ return false; });
}
function check(o){
  return Promise.all([docsNow(), reqsNow()]).then(function(v){ var dry = C().sweep(v[0], Object.assign({ reqs: v[1], at: nowIso(), by: myName() }, o || {}));
    return Promise.all(dry.replaced.map(function(x){ var k = fk(x.signed); if (!(o && o.only) && NOK[k] > 3) return false; return opens(x.signed).then(function(ok){ if (!ok) NOK[k] = (NOK[k] || 0) + 1; return ok; }); })).then(function(r){ return { pairs: dry.replaced.filter(function(x, i){ return r[i]; }), broken: dry.replaced.filter(function(x, i){ return !r[i]; }).map(function(x){ return x.signed; }) }; }); });
}
function run(o){ return check(o).then(function(){ return run1(o); }); }
function run1(o){
  ST.runs++;
  var at = nowIso(), by = myName();
  return Promise.all([docsNow(), reqsNow()]).then(function(v){
    var list = v[0], reqs = v[1], ids = {}, SR = C();
""", 'run')
once("""    var sw = SR.sweep(list, { reqs: reqs, at: at, by: by });
""", """    var sw = SR.sweep(list, Object.assign({ reqs: reqs, at: at, by: by, opens: function(d){ return OKS[fk(d)] === true; } }, o || {}));
""", 'sweep opts')
once("""    ST.ask = sw.ask; ST.last""", """    if (!o) ST.ask = sw.ask; ST.last""", 'ask')
once("""    return save(list, ids).then(function(n){ ST.saved += n || 0;""", """    return save(list, ids).then(function(n){ if (sw.replaced.length && W._gcDocTruth) W._gcDocTruth.relink(sw.replaced); ST.saved += n || 0;""", 'relink')
once("""  ST.queued = serial(run).then(""", """  ST.queued = serial(function(){ return run(); }).then(""", 'serial run')
once("""function restore(id){ return act(function(list, o){ return C().restore(list, id, o); }).then(function(n){""", """/* patch DOCTRUTH: "Check these papers again": look says what would go (nothing is written), go does it for those signed copies */
function look(ids){ return canUse() && C() ? check({ all: true, only: function(d){ return !!ids[s(d.id)]; } }) : Promise.resolve({ pairs: [], broken: [] }); }
function go(ids){ return canUse() && C() ? serial(function(){ return run({ all: true, only: function(d){ return !!ids[s(d.id)]; } }); }) : Promise.resolve(null); }
function restore(id){ return act(function(list, o){ return C().restore(list, id, o); }).then(function(n){ if (n && W._gcDocTruth) W._gcDocTruth.unlink(id);""", 'restore')
once("""W._gcSignedRep = { tick: tick,""", """W._gcSignedRep = { look: look, go: go, tick: tick,""", 'exports')
once("""    var host = D.getElementById('gcsr-job'), pid = openPid(), tab = subtab();
""", """    var host = D.getElementById('gcsr-job'), pid = openPid(), tab = subtab(), TR = W._gcDocTruth, ag = '';
    if (TR && !D.hidden) { TR.job(pid); TR.paint(); ag = TR.again(pid); }   /* patch DOCTRUTH */
""", 'paint job')
once("""    if (!rep.length && !ask.length) { if (host) host.remove(); return; }
    var h = '<div class="t">✍ Signed copies</div>';""", """    if (!rep.length && !ask.length && !ag) { if (host) host.remove(); return; }
    var h = '<div class="t">✍ Signed copies</div>' + ag; if (ag) TR.css();""", 'button')
# 💎 Import ZIP: the short summary, and who the office is
once("""  S.done = h; paint();
  toast('📦 '""", """  h = '<div class="gctr" data-gctr-sum="' + esc(batch.id) + '"></div>' + h;   /* patch DOCTRUTH: what the papers changed */
  S.done = h; paint(); try { if (W._gcDocTruth) W._gcDocTruth.into(); } catch (e) { warn(e); }
  toast('📦 '""", 'summary')
once("""  refresh: function(){ return refresh(true); }, list: cache, items: items, canImport: canImport,
""", """  refresh: function(){ return refresh(true); }, list: cache, items: items, canImport: canImport, office: officeOrAdmin,   /* patch DOCTRUTH */
  admin: function(){ var st = rpStatus(); return st && st.admin && st.viewAs ? /^admin/i.test(s(st.viewAs)) : realAdmin(); },
""", 'office')
# the page says when its lists (jobs, invoices, change orders) are loaded: a paper never changes a job before that (a second change order, a lost invoice)
once("""ce.useEffect(()=>{t||(ia.current=!0)},[t])""", """ce.useEffect(()=>{t||(ia.current=!0,window.__gcListsIn=!0)},[t])""", 'lists loaded')
# a ZIP paper of mine left half read by a closed page is read again on any page, not only when its job is open
once("""  var pid = openPid(); if (!pid || !canRead()) return;
  docsAll().forEach(function(d){ var r = d.docRead; if (!r || s(d.pid) !== pid ||""", """  var pid = openPid(); if (!canRead()) return;
  docsAll().forEach(function(d){ var r = d.docRead; if (!r || (!(pid && s(d.pid) === pid) && !(r.state === 'reading' && s(d.source) === 'zip-import' && s(d.pid) && mine(d) && W._gcDocTruth && W._gcDocTruth.live(d) /* patch DOCTRUTH */)) ||""", 'half read')
# an archived paper (replaced by its signed copy, or an older version) is not in the job's own list and count any more; 🗄 Show archived has it
once("""wa=gt.filter(G=>G.pid===j.id),""", """wa=gt.filter(G=>G.pid===j.id&&G.docArchived!==!0/* patch DOCTRUTH */),""", 'job files')
once("""var docs=window._gcRank(crm.projectDocs,function(d){ return d&&window._gcHit(""", """var docs=window._gcRank(crm.projectDocs,function(d){ return d&&d.docArchived!==true/* patch DOCTRUTH */&&window._gcHit(""", 'search')
# 💎 Import ZIP, versions: an unsigned copy with exactly the signed one's name is left to the signed-copy step (it checks that the signed file opens and moves the links)
P1 = ("""  return C.plan(items, { jobWords: jw, pick: S.dsPick || {} });""", """  var G = C.plan(items, { jobWords: jw, pick: S.dsPick || {} }), SR = W.GCSignedRep;   /* patch DOCTRUTH */
  if (SR && SR.ident) G.forEach(function(g){ if (g.chosen) return; g.members.forEach(function(m){ if (m.status === 'archive' && !m.sup && g.members.some(function(x){ return x.signed && SR.ident(x.name).key === SR.ident(m.name).key; })) m.status = 'twin'; }); });
  return G;""")
P2 = ("""keep: ['keep', 'kept (not a version)']""", """keep: ['keep', 'kept (not a version)'], twin: ['sg', '✍ the signed copy takes its place']""")
once(P1[0], P1[1], 'plan'); once(P2[0], P2[1], 'chip')
FP = os.path.join(R, 'tools', 'docsuper_part.js'); y = open(FP, encoding='utf-8', newline='').read(); y0 = y
for a, b in (P1, P2):
    if b not in y: assert y.count(a) == 1, a; y = y.replace(a, b)
if y != y0: open(FP, 'w', encoding='utf-8', newline='').write(y); print('docsuper_part.js: patched')
# a scan whose reading timed out is read once more
once("""kind: force.kind, sig: true })).then(function(j){ it.preRead = null;""", """kind: force.kind, sig: true })).then(function(j){ var b0 = j && j.items && j.items[0]; if (!(b0 && b0.read && b0.read.unread === 'busy') || it.again2) return j; it.again2 = 1; return post({ action: 'read', items: [{ ref: it.ref, name: it.name, mime: it.type }], pid: force.pid || CTX.pid, subId: force.subId || CTX.subId, audience: force.audience, kind: force.kind, sig: true }).then(function(k){ return k && k.ok ? k : j; }); }).then(function(j){ it.preRead = null;""", 'read again')
if t != t0: open(F, 'w', encoding='utf-8', newline='').write(t); print('DOCTRUTH: %d changes' % n)
else: print('DOCTRUTH: already patched')
