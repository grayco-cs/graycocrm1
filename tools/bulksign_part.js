/*BULKSIGN*/ /* ── patch BULKSIGN (owner 12/4: "when I bulk enter files they need to match well to the jobs in the CRM. Sometimes I have 30 files for a
   couple jobs or the same job and they need to be read and go in the correct spot in the CRM. Contract value needs to be read, all
   signatures need to be signed …"). In the 📦 ZIP import:
   · ONE DROP, ONE JOB: when most files of a drop (the same folder, else the whole ZIP / pick) confidently match job X, the files of that
     drop that named no job are pre-set to X — "same drop as N other files for X" (still changeable in the pulldown). A file that names
     another job is never moved; a file whose name ties between jobs is set only when X is one of them. A drop that clearly covers 2–3
     jobs: its unplaced files get those jobs only, as one-tap picks.
   · THE RIGHT SPOT: each file is classified from its name + the words inside a PDF (window._gcBulkSign.classify: contract / proposal,
     change order, signed or not, permit, insurance, lien waiver, invoice / bill, pay application, photos, plans, RRP / lead forms,
     schedule of values …) and filed in the category the CRM already uses for job documents (+ Lien Waivers / Photos of the job upload);
     the row shows the spot ("📂 Contracts · signed contract"). The record keeps it (bsKind, bsSigned, docKind for the portal's sections;
     a signed paper is marked signed, so the contract reader treats it as the binding one).
   · NO DUPLICATES: besides the same name + size, the same file (its SHA-256 from the file store) already on that job is skipped.
   · A SIGNED CONTRACT filed here starts the contract-amount reader (window._gcCAmt.run — patch CONTRACTAMT / CAREADER) for that job at
     once, so the Contract column fills without waiting.
   · ONE SUMMARY at the end: "30 files → 2 jobs: 12 papers, 4 signed contracts, 14 photos; 2 need a person". ── */
function BSX(){ return W._gcBulkSign && typeof W._gcBulkSign.classify === 'function' ? W._gcBulkSign : null; }
['Lien Waivers', 'Photos'].forEach(function(c){ if (CATS.indexOf(c) < 0) CATS.splice(Math.max(0, CATS.indexOf('Other')), 0, c); });   /* the job upload's own categories */
function bsClass(r){
  var B = BSX(); if (!B) return null;
  var c = null; try { c = B.classify(r.name, r.bsTx || '', r.path); } catch (e) { warn(e); }
  r.bs = c;
  if (c && !r.catHand && c.k !== 'other' && CATS.indexOf(c.cat) >= 0 && (c.cat !== 'Other' || r.cat === 'Other')) r.cat = c.cat;
  return c;
}
/* the words inside the PDFs the matcher did not read (a paper the customer signs, or one the name says nothing about) */
async function bsRead(){
  if (typeof W._gcPdfText !== 'function') return;
  var L = S.rows.filter(function(r){ if (r.bsTx != null || !/\.pdf$/i.test(r.name) || r.status === 'big' || (r.size && r.size > 20 * 1048576)) return false; var c = bsClass(r); return !c || c.sign || c.k === 'other'; }).slice(0, 40);
  for (var i = 0; i < L.length; i++) {
    var r = L[i];
    try { msg('Reading ' + r.name + ' (what it is, signed or not)…'); var b = await r.get(); if (!r.size) r.size = b.size; var by = new Uint8Array(await b.slice(0, 3 * 1048576).arrayBuffer()); r.bsTx = s(await W._gcPdfText(by)).slice(0, 20000); }
    catch (e) { r.bsTx = ''; warn(e); }
  }
}
function bsTally(rows){
  var c = {}, n = 0;
  rows.forEach(function(r){ var a = r.auto; if (a && a.pid && a.pid !== '__co' && !a.drop && r.status !== 'big') { c[a.pid] = (c[a.pid] || 0) + 1; n++; } });
  return { c: c, n: n, ids: Object.keys(c).sort(function(a, b){ return c[b] - c[a]; }) };
}
function bsPick(t){
  if (t.n < 2) return null;
  var top = t.ids[0];
  if (t.c[top] >= 2 && t.c[top] / t.n >= 0.6) return { one: top, n: t.c[top] };
  if (t.ids.length >= 2 && t.ids.length <= 3) return { few: t.ids.slice(), c: t.c };
  return null;
}
function bsName(pid){ var p = proj(pid); return p ? s(p.name) || jobLabel(p) : String(pid); }
function bsApply(r, pk){
  var a = r.auto || {};
  if (pk.one) {
    if (a.amb && arr(a.amb.cands).length) { if (a.amb.cands.indexOf(pk.one) < 0) return false; }   /* a tie between other jobs: never moved */
    r.auto = { pid: pk.one, how: 'same drop as ' + (pk.n - (a.pid === pk.one ? 1 : 0)) + ' other file' + (pk.n === 1 ? '' : 's') + ' for ' + bsName(pk.one), drop: true, was: a.amb ? { amb: a.amb } : null };
    return true;
  }
  if (pk.few) {
    var at = 'drop (' + pk.few.map(function(id){ return bsName(id) + ': ' + pk.c[id] + ' file' + (pk.c[id] === 1 ? '' : 's'); }).join(' · ') + ')';
    var c = a.amb && arr(a.amb.cands).length ? a.amb.cands.filter(function(id){ return pk.few.indexOf(id) >= 0; }) : pk.few.slice();
    if (!c.length) return false;
    if (c.length === 1) { r.auto = { pid: c[0], how: 'same drop as ' + pk.c[c[0]] + ' other file' + (pk.c[c[0]] === 1 ? '' : 's') + ' for ' + bsName(c[0]) + ' (the only one of the drop’s jobs it can be)', drop: true }; return true; }
    r.auto = { amb: { cands: c, at: at }, drop: true }; return true;
  }
  return false;
}
function bsConsensus(){
  var open = function(r){ return r.status !== 'big' && !(r.auto && r.auto.pid) && !(r.auto && r.auto.drop); };
  var drops = {}, folders = {};
  S.rows.forEach(function(r){ var dk = r.zipName || '(files)'; (drops[dk] = drops[dk] || []).push(r); var fk = dk + '›' + r.folder; (folders[fk] = folders[fk] || []).push(r); });
  var n = 0;
  Object.keys(folders).forEach(function(fk){
    var rows = folders[fk], todo = rows.filter(open); if (!todo.length) return;
    var pk = bsPick(bsTally(rows)); if (!pk) return;
    todo.forEach(function(r){ if (bsApply(r, pk)) n++; });
  });
  Object.keys(drops).forEach(function(dk){
    var rows = drops[dk], todo = rows.filter(open); if (!todo.length) return;
    var pk = bsPick(bsTally(rows)); if (!pk) return;
    todo.forEach(function(r){ if (bsApply(r, pk)) n++; });
  });
  return n;
}
async function bsAfter(){
  if (!S) return;
  await bsRead();
  S.rows.forEach(bsClass);
  bsConsensus();
  msg('');
}
/* the spot, under each file */
function bsTag(r){
  if (!r.bs || r.pid === '__skip' || r.pid === '__co') return '';
  var B = BSX(), w = B ? B.say(r.bs) : r.bs.label;
  return ' <span class="tag bs" data-bs-k="' + esc(r.bs.k) + '" data-bs-signed="' + esc(r.bs.signed) + '">📂 ' + esc(r.cat) + ' · ' + esc(w) + (r.bs.sign && r.bs.signed !== 'signed' ? ' ✍️' : '') + '</span>';
}
/* the record keeps what it is */
function bsStampF(rec, c){
  if (!rec || !c) return rec;
  rec.bsKind = c.k; rec.bsLabel = c.label; rec.bsSign = !!c.sign; rec.bsSigned = c.signed || '';
  if (c.docKind && !rec.docKind) rec.docKind = c.docKind;
  if (c.signed === 'signed' && !c.photo) { rec.signed = true; rec.signedHow = 'ZIP import: ' + (c.sigWhy || 'read'); }
  return rec;
}
function bsLog(c){ return c ? { k: c.k, label: c.label, sign: !!c.sign, signed: c.signed || '', docKind: c.docKind || '', photo: !!c.photo, cat: c.cat, sigWhy: c.sigWhy || '' } : null; }
function bsHashIndex(all){ var h = {}; arr(all).forEach(function(d){ if (d && d.deleted !== true && d.pid != null && s(d.hash)) h[String(d.pid) + '|' + s(d.hash)] = 1; }); return h; }
function bsBaseSigned(c){ return !!c && c.signed === 'signed' && (c.k === 'contract' || c.k === 'proposal'); }
/* the counts a person reads: "30 files → 2 jobs: 12 papers, 4 signed contracts, 14 photos; 2 need a person" */
function bsCount(items){
  var o = { files: items.length, jobs: {}, papers: 0, signedCt: 0, photos: 0, person: 0, dup: 0, co: 0, sign: 0, left: 0, failed: 0 }, baseOk = {};
  items.forEach(function(x){ if (x.pid && bsBaseSigned(x.bs)) baseOk[x.pid] = 1; });   /* a job whose signed contract came in: its proposals need nothing */
  items.forEach(function(x){
    if (x.left) { o.left++; return; }
    if (x.failed) { o.failed++; return; }
    if (x.dup) { o.dup++; return; }
    if (x.co) { o.co++; return; }
    if (!x.pid) { o.person++; return; }
    o.jobs[x.pid] = 1;
    var c = x.bs;
    if (c && c.photo) o.photos++; else if (bsBaseSigned(c)) o.signedCt++; else o.papers++;
    if (c && c.sign && c.signed !== 'signed' && !c.photo && !((c.k === 'contract' || c.k === 'proposal') && baseOk[x.pid])) o.sign++;
  });
  o.nJobs = Object.keys(o.jobs).length;
  return o;
}
function bsLine(o){
  var p = function(n, one, many){ return n + ' ' + (n === 1 ? one : many); };
  var parts = [];
  if (o.papers) parts.push(p(o.papers, 'paper', 'papers'));
  if (o.signedCt) parts.push(p(o.signedCt, 'signed contract', 'signed contracts'));
  if (o.photos) parts.push(p(o.photos, 'photo', 'photos'));
  var t = p(o.files, 'file', 'files') + ' → ' + p(o.nJobs, 'job', 'jobs') + (parts.length ? ': ' + parts.join(', ') : '');
  var tail = [];
  if (o.person) tail.push(o.person + ' need' + (o.person === 1 ? 's' : '') + ' a person');
  if (o.dup) tail.push(o.dup + ' already on the job (skipped)');
  if (o.co) tail.push(p(o.co, 'company document', 'company documents'));
  if (o.left) tail.push(o.left + ' left out');
  if (o.failed) tail.push(o.failed + ' could not be saved');
  return t + (tail.length ? '; ' + tail.join(', ') : '');
}
function bsPreview(){
  return bsCount(S.rows.map(function(r){ return { pid: r.pid && r.pid !== '__co' && r.pid !== '__skip' ? r.pid : '', left: r.pid === '__skip', co: r.pid === '__co', dup: !!(r.pid && S.dups && S.dups[dupKey(r.pid, r.name, r.size)]), bs: r.bs }; }));
}
function bsFoot(F){
  try { var f = F && F.querySelector('.foot'); if (!f || !S || !S.rows.length) return; var o = bsPreview();
    var d = D.createElement('div'); d.className = 'mut'; d.setAttribute('data-bs', 'preview'); d.style.cssText = 'flex:1 1 100%;font-weight:600;color:#334155';
    d.textContent = '📋 ' + bsLine(o) + (o.sign ? ' · ✍️ ' + o.sign + ' to be signed by the customer (listed on the job)' : '');
    f.insertBefore(d, f.firstChild); } catch (e) { warn(e); }
}
/* after the import: the contract reader for the jobs that got a signed contract, now */
async function bsContracts(pids, prog){
  var out = []; pids = Object.keys(pids || {}); if (!pids.length) return out;
  var C = W._gcCAmt;
  if (C && typeof C.run === 'function') {
    try {
      if (prog) prog.textContent = 'Reading the contract amount' + (pids.length === 1 ? '' : 's') + '…';
      for (var w = 0; w < 60 && C.state && C.state().busy; w++) await new Promise(function(r){ later(r, 500); });
      await C.run({ by: myName() });
    } catch (e) { warn(e); }
  }
  pids.forEach(function(pid){ var p = proj(pid); out.push({ pid: pid, name: p ? s(p.name) : pid, amount: p ? curContract(p) : 0 }); });
  return out;
}
function bsDone(o, ct){
  var h = '<div class="bssum" data-bs="summary"><b>📋 ' + esc(bsLine(o)) + '</b>';
  if (o.sign) h += '<br>✍️ ' + o.sign + ' paper' + (o.sign === 1 ? '' : 's') + ' still need' + (o.sign === 1 ? 's' : '') + ' the customer’s signature — open the job: “✍️ Needs signing” → one tap sends it to their portal.';
  arr(ct).forEach(function(x){ h += '<br>💲 ' + esc(x.name) + ': ' + (x.amount > 0 ? 'contract ' + money2(x.amount) + ' (from the signed contract)' : 'signed contract filed — the amount was not clear; open the file on the job'); });
  return h + '</div>';
}
/*BULKSIGN-END*/
