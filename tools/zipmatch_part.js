/*ZIPMATCH*/ /* patch ZIPMATCH (owner 12/4: "if names are in the document it should definitely match but read the pdfs and match them correctly
   by address customer name po project etc") — files like "GrayCo_RRP_PreRenovation_Acknowledgment_Des_Arc (1).pdf" find the job.
   · Word runs: a name (folder, file name, PDF text) is split on _ - . spaces and CamelCase; paper words (GrayCo, CDI, RRP, Schedule of
     Values, Lead Left in Place, SIGN, copies "(1)", dates, numbers, state names …) break it into runs ("Des Arc"). Each job gives runs
     the same way from its name, its city / address, its customer. A run matches when the job's whole run is in the file's words
     ("Des_Arc" = "Des Arc", "De_Valls_Bluff" = "De Valls bluff"), or when a whole run of the file is part of the job's run
     ("Phillips" = customer "Mary Phillips"). Glued words match too ("DesArc"). In a file / folder name a one-letter slip is
     forgiven (two in long names); PDF text matches exactly. A word run that fits more than 3 jobs says nothing and is ignored.
   · Certain only when one job is clearly best: the most letters matched, and no other job matched another part of the name.
     A tie (or two places named) → still "❓ needs a job", with the jobs that match as one-tap picks. Open jobs beat
     closed / archived ones; never a guess between two open jobs.
   · The PDF is read (window._gcPdfText — the reader the page already has) when the folders / file name do not settle it:
     PO, street address, job name, customer, then word runs (city / job name). A file name tie + the PDF picking one of those
     jobs → that job. A blank form (no job named anywhere) stays "needs a job".
   · Each placed file says why: "file name (“Des Arc” = the job’s town)", "text inside the PDF (PO + address)". */
var ZM_NOISE = {};
('grayco gray co cdi rrp pre prerenovation renovation renovations renovate acknowledgment acknowledgement acknowledgments ack schedule sched ' +
 'of values value sov approval approvals approved approve sign signed signature signatures sig lead lbp left in place pdf doc docx xls xlsx ' +
 'csv txt jpg jpeg png heic tif tiff copy copies final draft rev revised revision version ver the and for to at on by with an or from ' +
 'form forms document documents doc scan scanned page pages notice letter contract contracts invoice inv change order orders permit permits ' +
 'job jobs project projects site photo photos pic pics img image report reports pay app apps application w9 coi certificate cert certs ' +
 'insurance receipt agreement proposal bid bids estimate est quote plans plan drawing drawings sub subs subcontract subcontractor owner ' +
 'owners customer homeowner client pamphlet epa hud disclosure inspection test testing abatement asbestos mold safe work practices ' +
 'checklist record records log new old updated update misc other info address residence res house home property no number name date ' +
 'kitchen bath bathroom roof roofing remodel repair repairs addition flooring floor paint painting hvac plumbing electrical window windows ' +
 'door doors siding gutter gutters deck fence concrete drywall demo demolition interior exterior water fire damage restoration mitigation ' +
 'construction office school church gym county city town phase main total amount due balance signed please page ' +
 'jan feb mar apr may jun jul aug sep sept oct nov dec january february march april june july august september october november december ' +
 'arkansas ar tennessee tn mississippi ms missouri mo alabama al louisiana la texas tx oklahoma ok kentucky ky georgia ga usa us ' +
 'st street rd road ave avenue dr drive ln lane ct court blvd hwy highway pkwy way pl cir suite ste apt unit bldg building ' +
 'north south east west ne nw se sw show portal portals internal only past versions superseded read first index readme').split(' ').forEach(function(w){ if (w) ZM_NOISE[w] = 1; });
/* the word runs of a text: [[{w, o}…]…] (w lower case, o as written) */
function zmRuns(t){
  var parts = s(t).replace(/([a-z])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9]+/), runs = [], cur = [];
  parts.forEach(function(o){
    var w = o.toLowerCase();
    if (!w) return;
    if (/\d/.test(w) || w.length < 2 || ZM_NOISE[w]) { if (cur.length) runs.push(cur); cur = []; return; }
    cur.push({ w: w, o: o });
  });
  if (cur.length) runs.push(cur);
  return runs;
}
function zmCat(run, a, b){ var x = ''; for (var i = a; i < b; i++) x += run[i].w; return x; }
function zmOpen(p){ return !!p && p.archived !== true && p.closed !== true && !/complete|closed|cancel|lost|archiv|finished|dead/i.test(s(p.status)); }
function zmCity(p){
  var c = s(p.city || p.siteCity), a = s(p.address || p.siteAddress), parts = a.split(',');
  return [c, parts.length > 1 ? parts.slice(1).join(' ') : a].filter(Boolean).join(' , ');
}
var ZM = null, ZMSIG = '';
function zmIndex(){
  var ps = projects(), sig = ps.length + ':' + ps.map(function(p){ return [p.id, s(p.name), s(p.address), s(p.city), s(p.client || p.customer), s(p.status), p.archived ? 1 : 0].join('|'); }).join('~');
  if (ZM && sig === ZMSIG) return ZM;
  var full = {}, part = {}, list = [];
  ps.forEach(function(p){
    var pid = String(p.id), seen = {};
    [['job name', [p.name, p.jobName, p.projectName]], ['city', [zmCity(p)]], ['customer', [p.client, p.customer, p.clientName, p.customerName]]].forEach(function(F){
      F[1].forEach(function(v){
        zmRuns(v).forEach(function(run){
          var whole = zmCat(run, 0, run.length);
          if (whole.length >= 4 && !seen['f' + whole]) { seen['f' + whole] = 1; var e = { pid: pid, f: F[0], str: whole }; (full[whole] = full[whole] || []).push(e); list.push(e); }
          for (var a = 0; a < run.length; a++) for (var b = a + 1; b <= run.length; b++) {
            var x = zmCat(run, a, b); if (x.length < 4 || seen['p' + x]) continue; seen['p' + x] = 1;
            (part[x] = part[x] || []).push({ pid: pid, f: F[0], str: x });
          }
        });
      });
    });
  });
  ZM = { full: full, part: part, list: list, partKeys: Object.keys(part) }; ZMSIG = sig;
  return ZM;
}
function zmLev(a, b, max){
  if (a === b) return 0; var m = a.length, n = b.length; if (Math.abs(m - n) > max) return max + 1;
  var prev = [], cur, i, j; for (j = 0; j <= n; j++) prev[j] = j;
  for (i = 1; i <= m; i++) { cur = [i]; var lo = i; for (j = 1; j <= n; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (cur[j] < lo) lo = cur[j]; } if (lo > max) return max + 1; prev = cur; }
  return prev[n];
}
function zmSlip(x){ return x.length >= 9 ? 2 : x.length >= 5 ? 1 : 0; }
/* the jobs a text names by word runs: {pid, why, said} when one is clearly best, {cands} when several, {} when none.
   fuzzy: forgive a small slip (file / folder names, not PDF text). only: limit to these job ids. */
function zmWords(text, fuzzy, only){
  var X = zmIndex(), runs = zmRuns(text), hits = {};   /* hits[span] = [{pid, f, sc, said}] */
  if (runs.length > 4000) runs = runs.slice(0, 4000);
  function add(key, list, sc, said){ (list || []).forEach(function(e){ if (only && only.indexOf(e.pid) < 0) return; (hits[key] = hits[key] || []).push({ pid: e.pid, f: e.f, sc: sc, said: said }); }); }
  runs.forEach(function(run, r){
    var n = run.length;
    for (var a = 0; a < n; a++) for (var b = a + 1; b <= n && b - a <= 5; b++) {
      var x = zmCat(run, a, b); if (x.length < 4) continue;
      var key = r + ':' + a + ':' + b, said = run.slice(a, b).map(function(t){ return t.o; }).join(' ');
      if (X.full[x]) add(key, X.full[x], x.length, said);                                 /* the job's whole run is in the text */
      if (a === 0 && b === n && X.part[x]) add(key, X.part[x].filter(function(e){ return !X.full[x] || !X.full[x].some(function(g){ return g.pid === e.pid; }); }), x.length, said);   /* the text's whole run is part of the job's */
      if (fuzzy && zmSlip(x)) {
        var mx = zmSlip(x);
        X.list.forEach(function(e){ if (e.str !== x && e.str.length >= 5 && zmLev(x, e.str, mx) <= Math.min(mx, zmSlip(e.str))) add(key, [e], x.length - 1, said); });
        if (a === 0 && b === n) X.partKeys.forEach(function(k){ if (k !== x && k.length >= 5 && zmLev(x, k, mx) <= Math.min(mx, zmSlip(k))) add(key, X.part[k], x.length - 1, said); });
      }
    }
  });
  /* per job: the best span, every span; a span that fits more than 3 jobs is ignored */
  var job = {};
  Object.keys(hits).forEach(function(key){
    var L = hits[key], ids = {};
    L.forEach(function(h){ ids[h.pid] = 1; });
    if (Object.keys(ids).length > 3) return;
    var sp = key.split(':').map(Number);
    L.forEach(function(h){
      var j = job[h.pid] = job[h.pid] || { pid: h.pid, sc: 0, spans: [], why: '', said: '' };
      j.spans.push(sp);
      if (h.sc > j.sc) { j.sc = h.sc; j.why = h.f; j.said = h.said; }
    });
  });
  var ids = Object.keys(job); if (!ids.length) return {};
  ids.sort(function(a, b){ return job[b].sc - job[a].sc; });
  var top = job[ids[0]];
  function inside(sp){ return top.spans.some(function(t){ return t[0] === sp[0] && sp[1] >= t[1] && sp[2] <= t[2]; }); }
  var group = [ids[0]].concat(ids.slice(1).filter(function(id){ var j = job[id]; return !(j.sc < top.sc && j.spans.every(inside)); }));
  var res = zmPrefer(group);
  if (res.pid) { var w = job[res.pid]; return { pid: res.pid, why: '“' + w.said + '” = ' + (w.why === 'city' ? 'the job’s town' : w.why === 'customer' ? 'the customer' : 'the job name') + (res.note || ''), score: w.sc }; }
  return { cands: res.cands, score: top.sc };
}
/* among several jobs: the one open job when the others are closed / archived */
function zmPrefer(ids){
  ids = arr(ids).map(String).filter(function(x, i, a){ return a.indexOf(x) === i; });
  if (ids.length === 1) return { pid: ids[0] };
  var op = ids.filter(function(id){ return zmOpen(proj(id)); });
  if (op.length === 1) return { pid: op[0], note: ' — the other match' + (ids.length > 2 ? 'es are' : ' is') + ' a closed job' };
  return { cands: op.length ? op : ids };
}
/* one piece of text (a folder, a file name): PO / address / job name / client first, then word runs */
function zmPlace(text){
  var r = match(text), w = null;
  if (r.cands) { var pr = zmPrefer(r.cands); if (pr.pid) return { pid: pr.pid, why: (whyOf(text, pr.pid) || 'match') + pr.note }; }
  if (r.pid) return r;
  w = zmWords(text, true);
  if (r.cands) {
    if (w.pid && r.cands.indexOf(w.pid) >= 0) return w;
    var both = w.cands ? w.cands.filter(function(id){ return r.cands.indexOf(id) >= 0; }) : [];
    if (both.length === 1) return { pid: both[0], why: whyOf(text, both[0]) || 'match' };
    return { cands: both.length ? both : r.cands };
  }
  return w;
}
function whyOf(text, pid){ var k = allKeys().filter(function(x){ return x.pid === String(pid); })[0], t = norm(text), why = []; if (!k) return ''; if (k.po.some(function(x){ return x.rx.test(t); })) why.push('PO'); if (k.addr && k.addr.test(t)) why.push('address'); if (k.name && t.indexOf(k.name) >= 0) why.push('job name'); if (k.client && t.indexOf(k.client) >= 0) why.push('client'); return why.join(' + '); }
/* the text inside a PDF; cands = the jobs the folders / file name tie between (or null) */
function zmText(tx, cands){
  var t = s(tx).slice(0, 20000); if (!t) return {};
  var m = match(t), out = null;
  if (m.cands) { var pr = zmPrefer(m.cands); if (pr.pid) m = { pid: pr.pid, why: (whyOf(t, pr.pid) || 'match') + pr.note }; }
  if (m.pid) out = m;
  else if (m.cands) {
    var w = zmWords(t, false, m.cands);
    out = w.pid ? { pid: w.pid, why: whyOf(t, w.pid) + ' + ' + w.why } : { cands: m.cands };
  } else out = zmWords(t, false);
  if (cands && cands.length) {
    if (out.pid) return out;
    var both = (out.cands || []).filter(function(id){ return cands.indexOf(id) >= 0; });
    if (both.length === 1) return { pid: both[0], why: 'file name + PDF text' };
    var w2 = zmWords(t, false, cands); if (w2.pid) return { pid: w2.pid, why: 'file name + PDF text (' + w2.why + ')' };
    return { cands: both.length ? both : cands, keep: true };
  }
  return out;
}
/* folders (deepest first, then the ZIP's name), then the file name, then the whole path */
function placeByPath(path, zipName){
  var seg = s(path).split('/').filter(Boolean), file = seg.pop() || '', base = file.replace(/\.[a-z0-9]{1,5}$/i, '');
  var dirs = seg.slice().reverse(); if (zipName) dirs.push(s(zipName).replace(/\.zip$/i, ''));
  var amb = null;
  for (var i = 0; i < dirs.length; i++) { var r = zmPlace(dirs[i]); if (r.pid) return { pid: r.pid, how: 'folder “' + dirs[i] + '” (' + r.why + ')' }; if (r.cands && !amb) amb = { cands: r.cands, at: 'folder “' + dirs[i] + '”' }; }
  var f = zmPlace(base); if (f.pid) return { pid: f.pid, how: 'file name (' + f.why + ')' };
  if (f.cands && !amb) amb = { cands: f.cands, at: 'file name' };
  var all = match(dirs.concat([base]).join(' / ')); if (all.pid) return { pid: all.pid, how: 'folder + file name (' + all.why + ')' };
  return amb ? { amb: amb } : {};
}
/* the jobs that tie, as one-tap picks under the file */
function zmPicks(r){
  var c = r.auto && r.auto.amb ? arr(r.auto.amb.cands) : []; if (!c.length) return '';
  return '<span class="zm-picks">' + c.slice(0, 6).map(function(id){ var p = proj(id); return p ? '<button type="button" class="zm-pick" data-zm-pick="' + esc(r.id) + '|' + esc(id) + '" title="Put this file on ' + esc(jobLabel(p)) + '">' + esc(s(p.name) || jobLabel(p)) + (zmOpen(p) ? '' : ' (closed)') + '</button>' : ''; }).join('') + '</span>';
}
(function(){
  try {
    var st = D.createElement('style'); st.id = 'gczi-zm-css';
    st.textContent = '.gczi .zm-picks{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}.gczi .zm-pick{border:1px solid #c7d2fe;background:#eef2ff;color:#3730a3;border-radius:999px;padding:2px 10px;font:600 12px Inter,Arial,sans-serif;cursor:pointer;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.gczi .zm-pick:hover{background:#e0e7ff}';
    (D.head || D.documentElement).appendChild(st);
  } catch (e) {}
  D.addEventListener('click', function(e){
    var b = e.target && e.target.closest ? e.target.closest('#gczi-ov [data-zm-pick]') : null; if (!b || !S || S.busy) return;
    var a = b.getAttribute('data-zm-pick').split('|'), r = rowById(a[0]); if (!r || !proj(a[1])) return;
    e.preventDefault(); r.pid = a[1]; r.zmPicked = true; paint();
  });
})();
