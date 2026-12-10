/* patch INVJOB2 — the ✅ Approvals re-check, part 2 (owner 12/10: "its matching it wrong here be able to edit where and match it to correct job").
   · a saved job the invoice does not support — the invoice names a street, the job has none on file (a city only) and its PO is not on it —
     is "❓ Pick the job", not "Job not confirmed". When a FINDER put it there (autoLinked / auto-routed / auto-matched, never a person), the
     guess is taken off (pid '' on the invoice, its approval row and its Sub Invoice expense; noAutoLink so no finder puts it back), with
     the old job kept on the record (_jobGuessWas) and a line in its linkLog. Nothing is deleted.
   · every pick (the card's picker, 📍 Job, ✏ Edit's Job field) writes "job changed from X to Y by <who>" in the invoice's linkLog and the
     approval row's jobLog, keeps the QuickBooks class / Customer:Job it carried (qbFieldsWas) and sets them to the new job. */
var IJ2 = { ug: {} };
function ij2PoN(v){ return s(v).toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function ij2Logs(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function ij2Job(pid){ pid = s(pid); return pid ? projects().filter(function(x){ return s(x.id) === pid; })[0] || null : null; }
/* put on its job by a finder (not by a person) */
function ij2Auto(iv, a){
  if (!iv || !s(iv.pid)) return false;
  if (iv.pidManual === true || iv._matchConfirmed || iv._jmPick || iv._linkReviewed || iv.autoLinkOk) return false;
  if (a && (a.jmPick || s(a._officeMatchedBy))) return false;
  if (/person|manual|picked|re-check|review|moved by|approvals|edit/i.test(s(iv.linkedBy) + ' ' + s(iv.autoLinkWhy))) return false;
  return iv.autoLinked === true || iv._autoRouted === true || iv.autoMatched === true;
}
/* the invoice's guess was taken off, but its approval row (or expense) came back with it from an older copy */
function ij2Stale(iv, a){ var gw = iv && iv._jobGuessWas; return !!(iv && !s(iv.pid) && gw && typeof gw === 'object' && a && s(a.pid) && s(a.pid) === s(gw.pid) && !a.jmPick); }
/* take a finder's guess off: the invoice, its approval row, its Sub Invoice expense */
function ij2Unset(id, v){
  id = s(id); var iv = invOf(id), a = rowOf(id), stale = ij2Stale(iv, a); if (!iv || !(stale || ij2Auto(iv, a))) return false;
  var old = stale ? s(a.pid) : s(iv.pid), p = ij2Job(old), at = new Date().toISOString(), jpo = s(p && (p.autoPO || p.po));
  var was = stale ? iv._jobGuessWas : { pid: old, name: p ? jobName(p) : old, po: jpo, line: p ? jobLine(p) : old, why: s(v && v.why), at: at, by: 'the CRM (no guessing)' };
  var log = { at: at, by: 'the CRM', how: 'unset', from: old, to: '', text: 'job taken off — ' + was.line + ' was a guess (' + was.why + '); pick the job' };
  try { var q = queue().map(function(x){ return (s(x.invId) === id || s(x.id) === id) && s(x.pid) === old ? Object.assign({}, x, { pid: '', matched: false, certain: false, jobNameWas: s(x.jobName), jobName: '', jobGuessWas: was, jobLog: ij2Logs(x.jobLog).concat([log]), updatedAt: at }) : x; }); localStorage.setItem('gc_sub_approvals', JSON.stringify(q)); } catch (e) {}
  if (!stale) try { if (W._setInvoices) W._setInvoices(function(list){ return (list || []).map(function(x){ return x && s(x.id) === id && s(x.pid) === old ? Object.assign({}, x, { pid: '', po: ij2PoN(x.po) && ij2PoN(x.po) === ij2PoN(jpo) ? '' : x.po, poWas: s(x.po), autoLinked: false, noAutoLink: true, _jobCertain: false, _jobGuess: '', _jobGuessName: '', _jobGuessWas: was, linkLog: ij2Logs(x.linkLog).concat([log]), updatedAt: at }) : x; }); }); } catch (e) {}
  try { if (W._setExpenses) W._setExpenses(function(list){ return (list || []).map(function(e){ return e && s(e.subInvId) === id && s(e.pid) === old ? Object.assign({}, e, { pid: '', pidWas: old, _jobSetBy: 'job taken off — no guessing', updatedAt: at }) : e; }); }); } catch (e) {}
  try { if (W._gcSyncQueues) W._gcSyncQueues(); } catch (e) {}
  try { console.log('[GC] INVJOB2: ' + id + ' — ' + log.text); } catch (e) {}
  return true;
}
function ij2UnsetSoon(id, v){
  var k = id + '|' + s(v && v.pid); if (IJ2.ug[k]) return; IJ2.ug[k] = 1;
  Promise.resolve().then(function(){ var did = false; try { did = ij2Unset(id, v); } catch (e) {} if (!did) return; C = { k: '', v: null }; try { if (W._gcAPX && typeof W._gcAPX.refresh === 'function') W._gcAPX.refresh(); } catch (e) {} });
}
/* "job changed from X to Y by <who>" (or "job confirmed: …" when it stays) */
function ij2Text(iv, p, by){
  var from = s(iv && iv.pid), fp = ij2Job(from), gw = iv && iv._jobGuessWas && typeof iv._jobGuessWas === 'object' ? iv._jobGuessWas : iv && iv.jobGuessWas && typeof iv.jobGuessWas === 'object' ? iv.jobGuessWas : null;
  var fromT = from ? (fp ? jobLine(fp) : from) : gw ? 'no job (the guess ' + s(gw.line || gw.name) + ' was taken off)' : 'no job';
  return from === s(p.id) ? 'job confirmed: ' + jobLine(p) + ' by ' + by : 'job changed from ' + fromT + ' to ' + jobLine(p) + ' by ' + by;
}
/* the fields a pick adds: the log line, the QuickBooks class / Customer:Job kept and set to the new job */
function ij2Change(iv, p, by, at, how){
  var from = s(iv.pid);
  var o = { linkLog: ij2Logs(iv.linkLog).concat([{ at: at, by: by, how: how || 'approvals', from: from, to: s(p.id), text: ij2Text(iv, p, by) }]), noAutoLink: false };
  if (/edit/i.test(s(how))) o.linkedBy = 'set in ✏ Edit sub invoice by ' + by;
  if (from !== s(p.id)) {
    var was = {}, nm = jobName(p);
    ['qbClass', 'qbJob', 'qbProject'].forEach(function(k){ if (s(iv[k]) && s(iv[k]) !== nm) { was[k] = iv[k]; o[k] = nm; } });
    if (/:/.test(s(iv.qbCust))) { var nc = s(iv.qbCust).split(':')[0].trim() + ':' + nm; if (nc !== s(iv.qbCust)) { was.qbCust = iv.qbCust; o.qbCust = nc; } }
    if (Object.keys(was).length) o.qbFieldsWas = ij2Logs(iv.qbFieldsWas).concat([Object.assign({ at: at, by: by }, was)]);
  }
  return o;
}
