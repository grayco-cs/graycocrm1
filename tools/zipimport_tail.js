/* patch ZIPIMPORT — 📦 IMPORT A ZIP OF JOB FILES (owner 11/25: "On the 💎 diamond menu I want import mass zip files. These files
   should be read and put into the correct job. If there is a question because no address / job name / PO is present, send to office
   and admin for approval for the right project … be able to choose which job the files go to instead of automatic read — a pull
   down for the project." + "make sure all documents when I send this zip also go into the portal under their documents too").
   · 💎 → "📦 Import ZIP of job files" (admins, the office and PMs — by role). An in-page sheet (light, no pop-ups).
   · Pick .zip files (or plain files / a whole folder). The job pulldown: "🔎 Read each file and place it (automatic)" or one job
     (every file goes there).
   · Automatic: each file's folders (deepest first, the ZIP's own name last), then its file name, then (PDFs only, when the path says
     nothing) the text of the PDF (window._gcPdfText — no new library) are matched against every job's PO (autoPO / po), street
     address (house number + street name), job name and client. One job → that job; none or several → "❓ needs a job".
   · Preview before anything is saved: each file's job (pulldown per file, and per folder = the whole folder at once), its
     category (the job Docs tab's categories) and ☑ "Show in the customer's portal" (ON by default — OFF, with the reason, for
     anything that reads as sub / internal paperwork: sub invoices, bids / quotes, W-9, a sub's COI, payroll, cost sheets, pricing;
     standing rule: never reveal sub data to customers).
   · Import → each file goes through the CRM file store (window._gcStoreFile: Supabase Storage "crm-files", the record keeps only
     sb:crm-files/<sha256>.<ext>) and onto the job's projectDocs list (the job's Docs / Files & Docs; the portal function reads the
     same list): portalShare true + portalLive (patch PORTALPOL: staff put it there, it shows at once) or portalShare false.
     A re-run skips a file already on that job (same job + name + size).
   · "Needs a job" files are stored too and wait as ONE card per import in ✅ Approvals (admins + the office): each file with a job
     pulldown → 📥 Place (its portal choice from the preview goes with it), or 🚫 Leave out.
   · Every import is logged in gc_kv "gc_zip_import" (a list of imports: who, when, each file and where it went). Never purged.
   Console: _gcZipImport.open(), .state(), .match(text), .refresh() */
(function(){
'use strict';
if (window.__GC_ZIPIMP__) return; window.__GC_ZIPIMP__ = true;
var W = window, D = document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout, SI = W.__GC_NATIVE_SETINTERVAL__ || W.setInterval;
var K = 'gc_zip_import', LS = 'gc_zipimp_cache';
var SB_DEF = 'https://ieeonhpfahmwwecizdut.supabase.co';
var JSZIP = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
var JSZIP_SRI = 'sha384-+mbV2IY1Zk/X1p/nWllGySJSUN8uMs+gUAN10Or95UBH0fpj6GfKgPmgC5EXieXG';
var CATS = (Array.isArray(W._AJ_DOC_CATS) && W._AJ_DOC_CATS.length) ? W._AJ_DOC_CATS.slice() : ['Plans/Drawings', 'Contracts', 'Permits', 'Sub Docs', 'Receipts', 'Change Orders', 'Invoices', 'Insurance Certs', 'Bid Responses', 'Warranty Docs', 'Specs', 'Other'];
var MAX_FILE = 50 * 1024 * 1024;

function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC zip import]', e && e.message || e); } catch (x) {} }
function crm(){ return W._crm || {}; }
function nowIso(){ return new Date().toISOString(); }
function uid(p){ return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function kb(n){ n = +n || 0; return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }

/* ── who ── */
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function realAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function meU(){ var e = myEmail(); return arr(crm().users).filter(function(u){ return u && e && low(u.email) === e; })[0] || null; }
function myName(){ var u = meU(); if (u && s(u.name)) return s(u.name); try { return s(localStorage.getItem('grayco_user')) || myEmail(); } catch (e) { return myEmail(); } }
function role(){ try { if (W._gcRP && typeof W._gcRP.role === 'function') { var r = s(W._gcRP.role()); if (r) return r; } } catch (e) {} var u = meU(); return s(u && u.role); }
function rpStatus(){ try { return W._gcRP && W._gcRP.status ? W._gcRP.status() : null; } catch (e) { return null; } }
/* admins and the office: the approval card (an admin previewing another role sees that role's view) */
function officeOrAdmin(){
  if (!myEmail()) return false;
  var st = rpStatus();
  if (st && st.admin && st.viewAs) return /^(office|admin)/i.test(s(st.viewAs));
  if (realAdmin()) return true;
  var u = meU();
  return /^(office|admin)/i.test(role()) || !!(u && (/office|admin/i.test(s(u.role)) || low(u.payType) === 'owner'));
}
/* the import itself: admins, the office and PMs (an APM counts as a PM) */
function canImport(){
  if (officeOrAdmin()) return true;
  var r = role(), u = meU();
  return /project manager|^pm$|^apm$|assistant\s*(pm|project)/i.test(r) || !!(u && /project manager|^pm$|^apm$|assistant\s*(pm|project)/i.test(s(u.role)));
}

/* ── jobs ── */
function projects(){
  var dead = {}; try { if (typeof W._gcxDeadIds === 'function') arr(W._gcxDeadIds('projects')).forEach(function(id){ dead[id] = 1; }); } catch (e) {}
  return arr(crm().projects).filter(function(p){ return p && p.id != null && p.deleted !== true && p._deleted !== true && !dead[p.id] && !/^deleted$/i.test(s(p.status)); });
}
function proj(pid){ return projects().filter(function(p){ return String(p.id) === String(pid); })[0] || null; }
function poOf(p){ return s(p.autoPO || p.po || p.poNumber); }
function jobLabel(p){ return [s(p.name) || 'Job', s(p.address), poOf(p)].filter(Boolean).join(' — '); }
function jobsSorted(){
  var act = function(p){ return /complete|closed|cancel|lost|archiv/i.test(s(p.status)) ? 1 : 0; };
  return projects().slice().sort(function(a, b){ return act(a) - act(b) || low(a.name).localeCompare(low(b.name)); });
}

/* ── matching: PO, street address, job name, client ── */
function norm(t){ return ' ' + low(t).replace(/[^a-z0-9]+/g, ' ').trim() + ' '; }
function rxq(t){ return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
var DIR = '(?:n|s|e|w|ne|nw|se|sw|north|south|east|west)';
function keysOf(p){
  var k = { pid: String(p.id), po: [], addr: null, name: '', client: '' };
  [p.autoPO, p.po, p.poNumber].forEach(function(v){
    var c = low(v).replace(/^\s*(p\.?\s?o\.?|po)\s*[#:._-]*\s*/, '').replace(/[^a-z0-9]/g, '');
    if (c.length < 3 || !/\d/.test(c) || k.po.some(function(x){ return x.c === c; })) return;
    var m = /^([a-z]*)(\d+)([a-z]*)$/.exec(c), rx;
    if (m && !m[1] && !m[3]) rx = new RegExp(' (?:po|p o) ?' + c + ' ');              /* digits only: "PO 3001" / "PO-3001", never a bare number */
    else if (m) rx = new RegExp(' ' + m[1] + ' ?' + m[2] + (m[3] ? ' ?' + m[3] : '') + ' ');   /* K791 / "K 791" / "PO K791" */
    else rx = new RegExp(' ' + rxq(c) + ' ');
    k.po.push({ c: c, rx: rx });
  });
  var a = /^\s*(\d{1,6})[a-z]?\s+(?:(?:n|s|e|w|north|south|east|west)\.?\s+)?([a-z0-9]+)/i.exec(s(p.address));
  if (a && !/^(st|street|rd|road|ave|avenue|dr|drive|ln|lane|ct|court|blvd|hwy|highway)$/i.test(a[2])) k.addr = new RegExp(' ' + a[1] + ' (?:' + DIR + ' )?' + rxq(low(a[2])) + ' ');
  var n = norm(p.name).trim(); if (n.length >= 5) k.name = ' ' + n + ' ';
  var c2 = norm(p.client || p.customer).trim(); if (c2.length >= 4) k.client = ' ' + c2 + ' ';
  return k;
}
var KEYS = null, KEYSIG = '';
function allKeys(){
  var ps = projects(), sig = ps.length + ':' + ps.map(function(p){ return p.id + '|' + poOf(p) + '|' + s(p.address) + '|' + s(p.name) + '|' + s(p.client); }).join('~').length;
  if (!KEYS || sig !== KEYSIG) { KEYS = ps.map(keysOf); KEYSIG = sig; }
  return KEYS;
}
/* best job for a piece of text: {pid, why} when one job scores highest, {cands} when several tie, {} when none */
function match(text, min){
  var t = norm(text); if (t.length < 3) return {};
  var best = 0, tops = [], whys = {};
  allKeys().forEach(function(k){
    var sc = 0, why = [];
    if (k.po.some(function(x){ return x.rx.test(t); })) { sc += 10; why.push('PO'); }
    if (k.addr && k.addr.test(t)) { sc += 8; why.push('address'); }
    if (k.name && t.indexOf(k.name) >= 0) { sc += 4; why.push('job name'); }
    if (k.client && t.indexOf(k.client) >= 0) { sc += 2; why.push('client'); }
    if (!sc || sc < (min || 1)) return;
    whys[k.pid] = why;
    if (sc > best) { best = sc; tops = [k.pid]; } else if (sc === best) tops.push(k.pid);
  });
  if (tops.length === 1) return { pid: tops[0], why: whys[tops[0]].join(' + '), score: best };
  if (tops.length > 1) return { cands: tops, score: best };
  return {};
}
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

/* ── category (the job Docs tab's categories) and the portal rule ── */
function pick(cat){ return CATS.indexOf(cat) >= 0 ? cat : 'Other'; }
function guessCat(path, type){
  var t = low(path);
  if (/change.?order|\bc\.?o\.?\s?#?\d/.test(t)) return pick('Change Orders');
  if (/\bw-?9\b|\bcoi\b|certificate of insurance|insurance/.test(t)) return pick('Insurance Certs');
  if (/\bsubs?\b|subcontract/.test(t)) return pick('Sub Docs');
  if (/\bbids?\b|\bquotes?\b|bid response|proposal from/.test(t)) return pick('Bid Responses');
  if (/contract|agreement|signed|work auth|\bproposal/.test(t)) return pick('Contracts');
  if (/permit/.test(t)) return pick('Permits');
  if (/\bplans?\b|drawing|blueprint|elevation|floor ?plan|site ?plan|\.(dwg|dxf)$|\bsheet [a-z]?\d/.test(t)) return pick('Plans/Drawings');
  if (/invoice|\binv\b|pay ?app|billing|statement/.test(t)) return pick('Invoices');
  if (/receipt/.test(t)) return pick('Receipts');
  if (/warrant/.test(t)) return pick('Warranty Docs');
  if (/\bspecs?\b|specification|submittal/.test(t)) return pick('Specs');
  return 'Other';
}
function isPhoto(name, type){ return /^image\//.test(s(type)) || /\.(jpe?g|png|gif|webp|heic|heif|bmp|tiff?)$/i.test(s(name)); }
/* the same words the portal keeps out by itself (netlify/functions/portal.js INTERNAL_DOC) + the owner's list */
var INTERNAL_RULES = [
  [/\bw-?9\b/, 'a W-9 (tax form)'],
  [/\bcoi\b|certificate of insurance|insurance cert/, 'an insurance certificate (a sub’s COI)'],
  [/\bsubs?\b|subcontract|sub-?contractor|sub.?agreement/, 'sub paperwork'],
  [/\bbids?\b|\bquotes?\b|bid response|bid form|pricing|price ?sheet|\bcosts?\b|cost ?sheet|budget|takeoff|margin|markup/, 'pricing / cost paperwork'],
  [/payroll|timesheet|pay ?stub|commission|\b1099\b|tax return/, 'payroll / tax paperwork'],
  [/vendor|supplier|purchase order/, 'vendor / supplier paperwork'],
  [/internal|job sheet|onboarding|operations manual/, 'internal paperwork'],
  /* PORTALSTRICT (owner 11/26: "only paperwork for the work — contracts, schedules, notices etc.; no sub scopes, internal, money documents") */
  [/invoice|\bbills?\b|pay ?app|payment|\bcheck\b|receipt|estimate|proposal|change order|retainage|lien|deposit|balance|statement|\$/, 'money paperwork (invoices, payments, estimates, change orders)'],
  [/scope/, 'a scope (sub / internal scopes stay off the portal)'],
  [/superintendent|hotels?|per ?diem|first day|toolbox|field forms?|legal checklist|labels?\b|\bsigns?\b|pickup|order checklist|read first|\bindex\b|training plan/, 'crew / field paperwork for GrayCo']
];
/* PORTALSTRICT: the portal box starts ticked ONLY for customer paperwork about the work */
var CUST_OK = /owner portal|for signature|signature|authorization|acknowledg|compliance (plan|package)|contract|agreement|schedule|look ?ahead|timeline|notice|notification|letter|memo|permit|plans?\b|drawings?|blueprint|specs?\b|specification|submittal|warranty|completion|closeout|close-out|inspection|report|minutes|meeting|safety plan|site plan|photo|certificate of occupancy|\bco\b cert|approval/;
function custOk(path){ return CUST_OK.test(low(path).replace(/[_]+/g, ' ')); }
/* patch PORTALFIX (owner's Head Start ZIPs): what a FOLDER (or the file name) says beats the file-name rules.
   never  — "do NOT show in any portal", "not for portal", "no portal", "past / old versions", "superseded", "internal only"
   subs   — "Show in Sub Portal": the job's subs see it (shareSubs), never the customer
   owner  — "Show in Owner Portal" / "Owner Portal": the customer sees it (change orders and pay apps in it too) — but never sub /
            W-9 / COI / payroll / vendor papers (standing rule: never sub data to customers)
   readme — a README / index / read-first note (.txt / .md / .rtf): never in any portal
   The deepest folder that says something wins; "never" anywhere in the path wins over everything. */
var FR_NEVER = /\b(?:do\s*n[o']?t|don'?t|never)\s+(?:show|share|post|put)\b[^\/]*\bportals?\b|\bnot\s+(?:for|in|on)\s+(?:any\s+|the\s+)?(?:\w+\s+)?portals?\b|\bno\s+portals?\b|\bpast\s+versions?\b|\bold\s+versions?\b|\bsuperseded\b|\binternal\s+only\b/;
var FR_SUB = /\b(?:show|share|post|put)\s+(?:in|on|to)\s+(?:the\s+)?sub(?:contractor)?s?['\u2019]?\s*portal|\bsub(?:contractor)?s?['\u2019]?\s*portal\b/;
var FR_OWNER = /\b(?:show|share|post|put)\s+(?:in|on|to)\s+(?:the\s+)?(?:owner|customer|client)s?['\u2019]?\s*portal|\b(?:owner|customer|client)s?['\u2019]?\s*portal\b/;
var FR_HARD = /\bw-?9\b|\bcoi\b|certificate of insurance|insurance cert|\bsubs?\b|subcontract|sub-?contractor|sub.?agreement|payroll|timesheet|pay ?stub|commission|\b1099\b|tax return|vendor|supplier|purchase order/;
function frNorm(t){ return low(t).replace(/[_]+/g, ' ').replace(/\s+/g, ' '); }
function isReadme(name){ var n = low(name); return /\.(txt|md|rtf)$/.test(n) && /read\s*-?\s*me|^index\b|read first|^instructions?\b/.test(n.replace(/[_]+/g, ' ')); }
function folderRule(path, name){
  var segs = s(path).split('/').filter(Boolean), nm = s(name) || segs[segs.length - 1] || '';
  if (segs.some(function(x){ return FR_NEVER.test(frNorm(x)); })) return { rule: 'never', why: 'the folder says it is not for any portal' };
  if (isReadme(nm) || (W.GCPortalSec && W.GCPortalSec.isIndex(nm))) return { rule: 'readme', why: 'a README / index note' };   /* patch PORTALFIX3: "00 Index - Read First.pdf" too */
  for (var i = segs.length - 1; i >= 0; i--) {
    var t = frNorm(segs[i]);
    if (FR_SUB.test(t)) return { rule: 'subs', why: 'the folder says Show in Sub Portal' };
    if (FR_OWNER.test(t)) {
      var rest = frNorm(segs.join(' / ')).replace(FR_OWNER, ' ').replace(/\b(?:show|share|post|put)\s+(?:in|on|to)\b/g, ' ');
      if (FR_HARD.test(rest)) return { rule: '', why: '' };   /* sub / tax / payroll / vendor paper: the file-name rule keeps it out */
      return { rule: 'owner', why: 'the folder says Show in Owner Portal' };
    }
  }
  return { rule: '', why: '' };
}
/* the portal fields a folder rule sets on a doc (null = not set) */
var FR_KEYS = ['portalShare', 'portalLive', 'shareSubs', 'hideFromCustomer', 'hideFromSubs', 'internal', 'portalNever', 'portalOffWhy', 'portalRule'];
function frTarget(fr){
  if (fr.rule === 'never' || fr.rule === 'readme') return { portalShare: false, portalLive: false, shareSubs: false, hideFromCustomer: true, hideFromSubs: true, internal: true, portalNever: true, portalOffWhy: fr.why, portalRule: fr.rule };
  if (fr.rule === 'subs') return { portalShare: false, portalLive: false, shareSubs: true, hideFromCustomer: true, hideFromSubs: null, internal: null, portalNever: null, portalOffWhy: fr.why + ' (the job\u2019s subs see it, never the customer)', portalRule: 'subs' };
  if (fr.rule === 'owner') return { portalShare: true, portalLive: true, shareSubs: null, hideFromCustomer: null, internal: null, portalNever: null, portalOffWhy: null, portalRule: 'owner' };
  return null;
}
function frBlank(k){ return k === 'portalOffWhy' || k === 'portalRule' ? '' : false; }
function frSnap(d){ var o = {}; FR_KEYS.forEach(function(k){ o[k] = d && d[k] != null && d[k] !== '' ? d[k] : null; }); return o; }
function frSame(a, b, keys){ return (keys || FR_KEYS).every(function(k){ var x = a[k], y = b[k]; if (typeof x === 'boolean' || typeof y === 'boolean' || x == null || y == null) return !!x === !!y; return String(x) === String(y); }); }
var FR_FLAGS = ['portalShare', 'shareSubs', 'hideFromCustomer', 'hideFromSubs', 'internal', 'portalNever'];
/* changed by a person after the import (or after the last re-check)? then a re-check never touches it */
function frHand(d){
  if (d.zipPortal && typeof d.zipPortal === 'object') return !frSame(frSnap(d), d.zipPortal, FR_FLAGS);
  if (d.portalHand === true || s(d.subOnly) || d.shareSubs === true || d.hideFromCustomer === true || d.hideFromSubs === true) return true;
  if (d.portalShare === true && d.internal === true) return true;
  if (d.portalShare === true && s(d.portalLiveAt) && s(d.uploadedAt) && s(d.portalLiveAt) !== s(d.uploadedAt)) return true;   /* ticked again later */
  if (d.portalShare !== true && s(d.portalLiveAt)) return true;   /* it was in the portal, someone took it out */
  return false;
}
function applyFolder(r){
  var fr = folderRule(r.path, r.name); r.portalRule = fr.rule;
  if (fr.rule === 'never' || fr.rule === 'readme') { r.portal = false; r.portalWhy = fr.why; r.portalNote = ''; }
  else if (fr.rule === 'subs') { r.portal = false; r.portalWhy = ''; r.subs = true; r.portalNote = fr.why + ' — the job’s subs see it, never the customer'; }
  else if (fr.rule === 'owner') { r.portal = true; r.portalWhy = ''; r.portalNote = ''; }
}
function internalWhy(path){
  var t = low(path).replace(/[_]+/g, ' ');
  for (var i = 0; i < INTERNAL_RULES.length; i++) if (INTERNAL_RULES[i][0].test(t)) return INTERNAL_RULES[i][1];
  return '';
}

/* ── JSZip on demand (the page's pinned copy + its integrity hash) ── */
var zipP = null;
function loadZip(){
  if (W.JSZip) return Promise.resolve(W.JSZip);
  if (zipP) return zipP;
  zipP = new Promise(function(res, rej){
    var sc = D.createElement('script'); sc.src = JSZIP; sc.integrity = JSZIP_SRI; sc.crossOrigin = 'anonymous';
    sc.onload = function(){ W.JSZip ? res(W.JSZip) : rej(new Error('the ZIP reader did not load')); };
    sc.onerror = function(){ zipP = null; rej(new Error('the ZIP reader could not be loaded — check the internet connection')); };
    D.head.appendChild(sc);
  });
  return zipP;
}

/* ── gc_kv "gc_zip_import": every import (who, when, each file and where it went), merged by id, never purged ── */
function creds(){ var u = '', k = ''; try { u = s(localStorage.getItem('grayco_sb_url')).replace(/\/$/, ''); k = s(localStorage.getItem('grayco_sb_key')); } catch (e) {} return { u: u || SB_DEF, k: k }; }
function hdr(c, json){ var h = { apikey: c.k, Authorization: 'Bearer ' + c.k }; if (json) { h['Content-Type'] = 'application/json'; h.Prefer = 'resolution=merge-duplicates,return=minimal'; } return h; }
function parseList(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return arr(v).filter(function(x){ return x && typeof x === 'object' && x.id; }); }
function newer(a, b){ return s(b.updatedAt) > s(a.updatedAt) ? b : a; }
function mergeFiles(a, b){ var out = [], at = {}; arr(a).concat(arr(b)).forEach(function(f){ if (!f || !f.id) return; if (!(f.id in at)) { at[f.id] = out.length; out.push(f); } else out[at[f.id]] = newer(out[at[f.id]], f); }); return out; }
function mergeLists(a, b){
  var out = [], at = {};
  arr(a).concat(arr(b)).forEach(function(x){
    if (!x || !x.id) return;
    if (!(x.id in at)) { at[x.id] = out.length; out.push(x); return; }
    var y = out[at[x.id]], n = newer(y, x), m = Object.assign({}, n === y ? x : y, n); m.files = mergeFiles(y.files, x.files); if (y.contractReads || x.contractReads) m.contractReads = mergeFiles(y.contractReads, x.contractReads); if (y.docReads || x.docReads) m.docReads = mergeFiles(y.docReads, x.docReads); out[at[x.id]] = m;   /* patch CONTRACTREAD2: + docReads */
  });
  return out.sort(function(p, q){ return s(q.at).localeCompare(s(p.at)); });
}
function cache(){ try { return parseList(localStorage.getItem(LS)); } catch (e) { return []; } }
function setCache(l){ try { localStorage.setItem(LS, JSON.stringify(l)); } catch (e) {} }
var readAt = 0, reading = null;
function refresh(force){
  if (reading) return reading;
  if (!force && Date.now() - readAt < 45000) return Promise.resolve(cache());
  var c = creds(); if (!c.k) return Promise.resolve(cache());
  reading = W.fetch(c.u + '/rest/v1/gc_kv?key=eq.' + K + '&select=value', { headers: hdr(c), cache: 'no-store' })
    .then(function(r){ if (!r || !r.ok) throw new Error('read ' + (r && r.status)); return r.json(); })
    .then(function(rows){ readAt = Date.now(); var l = mergeLists(cache(), parseList(rows && rows[0] && rows[0].value)); setCache(l); fresh(); return l; })
    .catch(function(e){ warn(e); return cache(); })
    .then(function(l){ reading = null; return l; });
  return reading;
}
/* a phone's write guard (FIELDGUARD) sends only the keys a person changed: an import / a placement is one */
function personWrote(keys){ try { var fg = W.__gcFG; if (fg && fg.dirty) { keys.forEach(function(k){ fg.dirty[k] = Date.now(); }); } } catch (e) {} }
var wq = Promise.resolve();
function saveBatch(b){
  b.updatedAt = nowIso();
  setCache(mergeLists(cache(), [b])); fresh();
  wq = wq.then(function(){
    var c = creds(); if (!c.k) return false;
    return W.fetch(c.u + '/rest/v1/gc_kv?key=eq.' + K + '&select=value', { headers: hdr(c), cache: 'no-store' })
      .then(function(r){ if (!r || !r.ok) throw new Error('read ' + (r && r.status)); return r.json(); })
      .then(function(rows){
        var l = mergeLists(mergeLists(parseList(rows && rows[0] && rows[0].value), cache()), [b]); setCache(l);
        personWrote([K]);
        return W.fetch(c.u + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: hdr(c, true), body: JSON.stringify({ key: K, value: l, updated_at: nowIso() }) })
          .then(function(r){ if (!r || !r.ok) throw new Error('write ' + (r && r.status)); return true; });
      })
      .catch(function(e){ warn(e); setTimeoutRetry(); return false; });
  });
  return wq;
}
var retryT = null;
function setTimeoutRetry(){ if (retryT) return; retryT = later(function(){ retryT = null; var l = cache(); if (l[0]) saveBatch(l[0]); }, 30000); }

/* ── the job's documents: projectDocs (the job Docs tab, Files & Docs count, the customer portal) ── */
function docsNow(){
  return Promise.resolve(typeof W.idbGet === 'function' ? W.idbGet('projectDocs') : null).catch(function(){ return null; }).then(function(all){
    return Array.isArray(all) ? all : arr(crm().projectDocs || W._gcProjectDocs);
  });
}
function addDocs(recs){
  if (!recs.length) return Promise.resolve(0);
  return docsNow().then(function(all){
    var have = {}; all.forEach(function(d){ if (d && d.id) have[d.id] = 1; });
    var add = recs.filter(function(r){ return !have[r.id]; }); if (!add.length) return 0;
    var next = all.concat(add);
    return Promise.resolve(typeof W.idbSet === 'function' ? W.idbSet('projectDocs', next) : null).catch(function(){}).then(function(){
      try { if (W._setProjectDocs) W._setProjectDocs(function(prev){ if (!Array.isArray(prev)) return next; var h = {}; prev.forEach(function(d){ if (d && d.id) h[d.id] = 1; }); return prev.concat(add.filter(function(r){ return !h[r.id]; })); }); } catch (e) {}
      try { if (W._crm) W._crm.projectDocs = next; } catch (e) {}
      personWrote(['projectDocs']);
      try { if (W._supaUpsert) W._supaUpsert('projectDocs', next); } catch (e) {}
      return add.length;
    });
  });
}
function dupKey(pid, name, size){ return String(pid) + '|' + low(name) + '|' + (+size || 0); }
function docIndex(all){ var h = {}; arr(all).forEach(function(d){ if (!d || d.deleted === true || d.pid == null) return; h[dupKey(d.pid, d.name, d.size)] = 1; if (d.origSize) h[dupKey(d.pid, d.name, d.origSize)] = 1; }); return h; }
/* a file that went to the office before (waiting, placed from ✅ Approvals or left out) is not sent again */
function waitingIndex(){ var h = {}; cache().forEach(function(b){ arr(b.files).forEach(function(f){ if (f && f.ref && (f.queued || !f.pid)) h[dupKey('?', f.name, f.size)] = 1; }); }); return h; }
function docRec(pid, f, meta, batchId, by){
  var at = nowIso(), on = !!f.portal;
  var r = { id: 'zdoc_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), pid: String(pid), name: f.name, cat: f.cat || 'Other',
    type: meta.type || f.type || '', size: f.size, storedSize: meta.size || f.size, origSize: f.size, ref: meta.ref, hash: meta.hash || '',
    uploaded: at.slice(0, 10), uploadedAt: at, by: by, source: 'zip-import', zipBatch: batchId, zipPath: f.path, savedAt: at, updatedAt: at,
    portalShare: on };
  if (on) { r.portalLive = true; r.portalLiveAt = at; r.portalLiveBy = by; }   /* patch PORTALPOL: staff put it in the portal — live at once */
  else if (f.portalWhy) { r.internal = true; r.portalNever = true; r.portalOffWhy = f.portalWhy; }
  /* patch PORTALFIX: the folder's instruction (from the stored path) — "never" / README always win; "subs" unless a person ticked the customer box */
  var fr = folderRule(f.path, f.name), tg = frTarget(fr);
  if (tg && (fr.rule === 'never' || fr.rule === 'readme' || (fr.rule === 'subs' && !on))) {
    Object.keys(tg).forEach(function(k){ if (tg[k] == null) delete r[k]; else r[k] = tg[k]; });
    delete r.portalLiveAt; delete r.portalLiveBy;
  } else if (fr.rule) r.portalRule = fr.rule;
  r.zipPortal = frSnap(r);
  return r;
}

/* ── patch ZIPSCHED (owner 11/25: "when I send mass zips to put into each job's documents, if you read a schedule or tentative
   schedule make sure to put those into the schedule"): a schedule file in the import (its name / folder says schedule, tentative
   schedule, look-ahead, 3-week, construction schedule, timeline, Gantt, baseline) is read — Excel / CSV with the Schedule screen's
   own 📥 Import column guessing (task / activity, start, end / finish, duration, assignee / sub, trade), PDF text (window._gcPdfText:
   rows that pair an activity with a date or a date range — one row per line, or MS Project / P6 cell-per-line layouts), Word
   (window._gcDocxText). Fewer than 2 dated rows = not read (nothing guessed). The rows go on the job's Schedule like the Schedule
   screen's own import (same record shape; scope 'tentative' + tentative:true = the 📋 Tentative tab), tagged source 'zip-import',
   zipBatch, fromFile; never twice (same job + title + start). A needs-a-job file carries its rows to the office's 📥 Place. ── */
var SCHED_RX = /schedul|look.?ahead|\b\d{1,2}.?(week|wk)s?\b|timeline|gantt|baseline|milestones/i;
var TENT_RX = /tentative|proposed|draft|preliminary|prelim\b/i;
var XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
var XLSX_SRI = 'sha384-vtjasyidUo0kW94K5MXDXntzOJpQgBKXmE7e2Ga4LG0skTTLeBi97eFAXsqewJjw';
var xlP = null;
function loadXlsx(){
  if (W.XLSX && W.XLSX.read) return Promise.resolve(W.XLSX);
  if (xlP) return xlP;
  xlP = new Promise(function(res, rej){
    var sc = D.createElement('script'); sc.src = XLSX_URL; sc.integrity = XLSX_SRI; sc.crossOrigin = 'anonymous';
    sc.onload = function(){ W.XLSX && W.XLSX.read ? res(W.XLSX) : rej(new Error('the Excel reader did not load')); };
    sc.onerror = function(){ xlP = null; rej(new Error('the Excel reader could not be loaded')); };
    D.head.appendChild(sc);
  });
  return xlP;
}
function p2(n){ return String(n).padStart(2, '0'); }
function okY(y){ return y >= 2020 && y <= 2099; }
var MONS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
var MON_SRC = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
function monOf(w){ w = low(w); return MONS[w.slice(0, 4)] || MONS[w.slice(0, 3)] || 0; }
function ymd(v){
  if (v == null || v === '') return '';
  if (v instanceof Date && !isNaN(v.getTime())) return okY(v.getFullYear()) ? v.getFullYear() + '-' + p2(v.getMonth() + 1) + '-' + p2(v.getDate()) : '';
  if (typeof v === 'number') { if (v > 43000 && v < 80000) { var d = new Date(Math.round((v - 25569) * 864e5)); return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()); } return ''; }
  var t = s(v).toLowerCase().replace(/^(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*\.?,?\s+/, '').replace(/\s+\d{1,2}:\d{2}(\s*[ap]m)?$/, '');
  var m, y, mo, da;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t))) { y = +m[1]; mo = +m[2]; da = +m[3]; }
  else if ((m = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2}|\d{4})$/.exec(t))) { y = +(m[3].length === 2 ? '20' + m[3] : m[3]); mo = +m[1]; da = +m[2]; }
  else if ((m = new RegExp('^' + MON_SRC + '\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4}|\\d{2})$').exec(t))) { mo = monOf(m[1]); da = +m[2]; y = +(m[3].length === 2 ? '20' + m[3] : m[3]); }
  else if ((m = new RegExp('^(\\d{1,2})[\\s\\-]' + MON_SRC + '\\.?[\\s\\-,]+(\\d{4}|\\d{2})$').exec(t))) { mo = monOf(m[2]); da = +m[1]; y = +(m[3].length === 2 ? '20' + m[3] : m[3]); }
  else return '';
  if (!okY(y) || mo < 1 || mo > 12 || da < 1 || da > 31) return '';
  var dt = new Date(y, mo - 1, da); if (dt.getMonth() !== mo - 1) return '';
  return y + '-' + p2(mo) + '-' + p2(da);
}
function addDays(d, n){ var x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + p2(x.getMonth() + 1) + '-' + p2(x.getDate()); }
/* a table (rows of cells) → items, with the Schedule screen's 📥 Import column guessing; rows without a readable start are left out */
function hnorm(c){ return low(c).replace(/[_\-.#]/g, ' ').replace(/\s+/g, ' ').trim(); }
function hasWord(h, w){ return h === w || (' ' + h + ' ').indexOf(' ' + w + ' ') >= 0; }
var TKW = ['task', 'phase', 'activity', 'item', 'work', 'scope', 'milestone', 'name', 'title', 'task name', 'activity name', 'deliverable', 'line item', 'wbs name', 'description'];
var DKW = ['start', 'date', 'begin', 'planned start', 'actual start', 'start date', 'day', 'when', 'target start', 'finish'];
function rowsToItems(rows){
  var ne = arr(rows).filter(function(r){ return arr(r).some(function(c){ return s(c); }); });
  if (ne.length < 2) return [];
  var hIdx = -1;
  for (var i = 0; i < Math.min(15, ne.length); i++) {
    var rr = ne[i].map(hnorm);
    if (rr.some(function(h){ return TKW.some(function(k){ return hasWord(h, k); }); }) && rr.some(function(h){ return DKW.some(function(k){ return hasWord(h, k); }); })) { hIdx = i; break; }
  }
  if (hIdx < 0) return [];
  var hd = ne[hIdx].map(hnorm), dt = ne.slice(hIdx + 1);
  var fi = function(groups, not){ for (var g = 0; g < groups.length; g++) for (var x = 0; x < hd.length; x++) { if (not && not.indexOf(x) >= 0) continue; if (groups[g].some(function(w){ return hasWord(hd[x], w); })) return x; } return -1; };
  var tC = fi([['task name', 'activity name', 'wbs name'], ['task', 'phase', 'activity', 'item', 'work item', 'scope', 'milestone'], ['title', 'name', 'deliverable', 'line item'], ['description', 'desc']]);
  if (tC < 0) return [];
  var sC = fi([['start date', 'planned start', 'actual start', 'target start', 'early start'], ['start', 'begin', 'date', 'day', 'when', 'scheduled']], [tC]);
  var eC = fi([['end date', 'finish date', 'planned finish', 'completion date', 'early finish'], ['finish', 'end', 'complete', 'due', 'deadline']], [tC, sC]);
  var duC = fi([['duration', 'dur', 'days', 'length', 'span', 'orig dur', 'original duration']], [tC, sC, eC]);
  var aC = fi([['resource', 'resources', 'resource names', 'assigned', 'assignee', 'crew', 'responsible', 'superintendent', 'foreman', 'sub', 'subcontractor', 'contractor', 'who']], [tC, sC, eC, duC]);
  var tyC = fi([['trade', 'type', 'category']], [tC, sC, eC, duC, aC]);
  var siC = fi([['center', 'site', 'location', 'campus', 'building', 'facility']], [tC, sC, eC, duC, aC, tyC]);   /* patch SCHEDNEWEST: the center / site of each row */
  if (sC < 0 && eC < 0) return [];
  var out = [];
  dt.forEach(function(row){
    var t = s(row[tC]).replace(/\s+/g, ' '); if (!t || /^(grand )?(total|subtotal)$/i.test(t)) return;
    var st = sC >= 0 ? ymd(row[sC]) : '', en = eC >= 0 ? ymd(row[eC]) : '', du = duC >= 0 ? parseInt(String(row[duC]).replace(/[^\d]/g, ''), 10) || 0 : 0;
    if (!st && en && du > 0) st = addDays(en, -(du - 1));
    if (!st) return;
    if (en && en < st) en = '';
    out.push({ t: t.slice(0, 120), s: st, e: en && en !== st ? en : '', du: du, who: aC >= 0 ? s(row[aC]).slice(0, 80) : '', trade: tyC >= 0 ? s(row[tyC]).slice(0, 60) : '', site: siC >= 0 ? s(row[siC]).slice(0, 60) : '' });
  });
  return out;
}
function csvRows(txt){
  var rows = [], row = [], cur = '', q = false, sep = ',';
  var first = String(txt).split(/\r?\n/)[0] || ''; if ((first.match(/;/g) || []).length > (first.match(/,/g) || []).length) sep = ';'; else if ((first.match(/\t/g) || []).length > (first.match(/,/g) || []).length) sep = '\t';
  for (var i = 0; i < txt.length; i++) {
    var c = txt[i];
    if (q) { if (c === '"') { if (txt[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; continue; }
    if (c === '"') q = true; else if (c === sep) { row.push(cur); cur = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && txt[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; } else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}
/* text (PDF / Word) → items: a line with an activity and one or two dates; or (cell-per-line layouts) an activity line followed by
   its date lines. Header, page and print lines are left out. */
var DATE_SRC = '(?:(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*\\.?,?\\s+)?(?:\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}[\\/\\-.]\\d{1,2}[\\/\\-.](?:\\d{4}|\\d{2})(?![\\d\\/])|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}|\\d{1,2}[\\s\\-](?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?[\\s\\-,]+(?:\\d{4}|\\d{2}))';
var NOT_ACT = /^(revised|revision|rev|updated|update|as of|issued|dated|effective|activity|task|task name|activity name|description|name|start|finish|end|duration|id|wbs|printed|print date|run date|data date|date|page|project|report|as of|prepared|layout|filter|total float|resource)\b|\bpage \d+ of \d+/i;
function cleanAct(t){
  return s(t).replace(/^[\s\-–•*]*(?:[A-Z]{0,4}[\-.]?\d+(?:[.\-]\d+)*[\s.)\-:]+)?/, '').replace(/\s+\d+(?:\.\d+)?\s*(?:d|day|days|wd|wk|wks|week|weeks|edays|h|hrs)\.?\s*$/i, '').replace(/\s+\d+\s*$/, '').replace(/[\s,;:|\-–]+$/, '').replace(/\s+/g, ' ');
}
function datesIn(line){ var rx = new RegExp(DATE_SRC, 'gi'), m, out = []; while ((m = rx.exec(line))) { var d = ymd(m[0].replace(/\.$/, '')); if (d) out.push({ d: d, i: m.index, n: m[0].length }); } return out; }
function schedFromText(text){
  var lines = String(text || '').split(/\n+/).map(function(l){ return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
  var one = [], seen = {};
  var push = function(L, t, a, b){ t = cleanAct(t); if (!/[a-z].*[a-z].*[a-z]/i.test(t) || t.length > 120 || NOT_ACT.test(t)) return; if (b && b < a) b = ''; var k = low(t) + '|' + a; if (seen[k]) return; seen[k] = 1; L.push({ t: t, s: a, e: b && b !== a ? b : '', du: 0, who: '', trade: '' }); };
  var sec = '';   /* patch SCHEDNEWEST: the section header above a row ("Center A") and a milestone / key / deadline mark */
  lines.forEach(function(l){ var ds = datesIn(l); if (!ds.length) { if (l.length <= 80 && /[a-z]{3}/i.test(l)) sec = l; return; } if (ds[0].i < 3) return; var n0 = one.length; push(one, l.slice(0, ds[0].i), ds[0].d, ds[1] ? ds[1].d : ''); if (one.length > n0) { one[n0].sec = sec; if (/\b(milestone|key date|deadline)\b|\bkey\b/i.test(l)) one[n0].key = true; } });
  if (one.length >= 2) return one.slice(0, 400);
  /* cell per line: an activity, then its start / finish on the lines that follow */
  var seq = [], cur = null; seen = {};
  var flush = function(){ if (cur && cur.d.length) push(seq, cur.t, cur.d[0], cur.d[1] || ''); cur = null; };
  lines.forEach(function(l){
    var ds = datesIn(l);
    var rest = ds.reduce(function(acc, x){ return acc.replace(l.substr(x.i, x.n), ' '); }, l).replace(/\b\d+(?:\.\d+)?\s*(?:d|days?|wd|wks?|weeks?|h|hrs)?\b/gi, ' ').replace(/[\s%$,.\-–]+/g, '');
    if (ds.length && !rest) { if (cur) { ds.forEach(function(x){ if (cur.d.length < 2) cur.d.push(x.d); }); if (cur.d.length >= 2) flush(); } return; }
    if (ds.length) { flush(); if (ds[0].i >= 3) push(seq, l.slice(0, ds[0].i), ds[0].d, ds[1] ? ds[1].d : ''); return; }
    if (!/[a-z]{3}/i.test(l)) return;   /* a duration / number cell between the activity and its dates */
    flush(); if (l.length <= 120 && !NOT_ACT.test(l)) cur = { t: l, d: [] };
  });
  flush();
  return seq.length >= 2 ? seq.slice(0, 400) : [];
}
function isSchedFile(r){ return SCHED_RX.test(r.path) && /\.(xlsx|xlsm|xls|csv|txt|pdf|docx)$/i.test(r.name); }
async function readSched(r){
  var b = await r.get(); if (!r.size) r.size = b.size;
  if (b.size > 25 * 1048576) return { items: [], text: '' };
  var ext = (/\.([a-z0-9]+)$/i.exec(r.name) || [])[1].toLowerCase(), items = [], text = '';
  if (ext === 'csv' || ext === 'txt') { text = await b.text(); items = rowsToItems(csvRows(text)); if (!items.length) items = schedFromText(text); }
  else if (/^xls/.test(ext)) {
    var XL = await loadXlsx(), wb = XL.read(new Uint8Array(await b.arrayBuffer()), { type: 'array', cellDates: true, raw: false });
    wb.SheetNames.forEach(function(n){ var ws = wb.Sheets[n]; if (!ws || !ws['!ref'] || items.length) return; var rows = XL.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false, blankrows: false }); items = rowsToItems(rows); if (!text) text = rows.slice(0, 8).map(function(x){ return arr(x).join(' '); }).join('\n'); });
  }
  else if (ext === 'pdf' && typeof W._gcPdfText === 'function') { text = s(await W._gcPdfText(new Uint8Array(await b.arrayBuffer()))); items = schedFromText(text); }
  else if (ext === 'docx' && typeof W._gcDocxText === 'function') { text = s(await W._gcDocxText(new Uint8Array(await b.arrayBuffer()))); items = schedFromText(text); }
  try { var dd = W.GCSchedNewest ? W.GCSchedNewest.docDate(text, r.name, '') : null; if (dd && dd.date) items.forEach(function(it){ it.dd = dd.date; it.ddWhy = dd.why; }); } catch (e) { warn(e); }   /* patch SCHEDNEWEST: the date printed on it */
  return { items: items, text: text.slice(0, 4000) };
}
async function detectScheds(){
  var L = S.rows.filter(function(r){ return !r.schedRead && r.status !== 'big' && isSchedFile(r); });
  for (var i = 0; i < L.length; i++) {
    var r = L[i]; r.schedRead = true;
    try {
      msg('Reading the schedule in ' + r.name + '…');
      var x = await readSched(r);
      if (x.items.length) r.sched = { on: true, tent: TENT_RX.test(r.path) || TENT_RX.test(x.text.slice(0, 3000)), open: false, items: x.items.map(function(it){ it.on = true; return it; }) };
    } catch (e) { warn(e); }
  }
  msg('');
}
function schedPicked(r){ return r.sched && r.sched.on ? r.sched.items.filter(function(it){ return it.on !== false; }) : []; }
function schedRecs(pid, items, tent, ctx){
  var p = proj(pid) || {};
  return arr(items).map(function(it, i){
    var notes = [it.e ? 'End: ' + it.e : '', it.du ? it.du + ' days' : '', it.trade ? 'Trade: ' + it.trade : '', 'From ' + ctx.file].filter(Boolean).join(' | ');
    return { id: 'SCH' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + '_' + i, pid: String(pid), title: it.t, date: it.s, endDateSch: it.e || '',
      time: '08:00', endTime: '17:00', assignee: it.who || '', vendor: '', type: 'work', address: s(p.address), notes: notes,
      scope: tent ? 'tentative' : 'company', tentative: !!tent, by: ctx.by, createdBy: ctx.by, source: 'zip-import', zipBatch: ctx.batch, fromFile: ctx.file, createdAt: nowIso(), site: s(it.site), sec: s(it.sec), keyHint: it.key === true, docDate: s(it.dd) };   /* patch SCHEDNEWEST */
  });
}
function schedKey(x){ return String(x.pid) + '|' + low(x.title) + '|' + s(x.date); }
function addSched(recs){
  if (!recs.length) return Promise.resolve(0);
  if (!recs.__plain && W._gcSchedNewest && typeof W._gcSchedNewest.viaAdd === 'function') return W._gcSchedNewest.viaAdd(recs, function(r2){ r2 = r2.slice(); r2.__plain = true; return addSched(r2); });   /* patch SCHEDNEWEST: newest wins, contract dates by approval */
  return Promise.resolve(typeof W.idbGet === 'function' ? W.idbGet('schedule') : null).catch(function(){ return null; }).then(function(cur){
    var live = (Array.isArray(cur) ? cur : []).concat(arr(crm().schedule)), have = {};
    live.forEach(function(e){ if (e && e.pid != null && e.deleted !== true) have[schedKey(e)] = 1; });
    var add = recs.filter(function(m){ var k = schedKey(m); if (have[k]) return false; have[k] = 1; return true; });
    if (!add.length) return 0;
    personWrote(['schedule']);
    var added = 0;   /* patch SCHEDCOUNT */
    var put = function(base){
      var h = {}; base.forEach(function(e){ if (e && e.pid != null) h[schedKey(e)] = 1; });
      var fresh = add.filter(function(m){ return !h[schedKey(m)]; }); added = fresh.length;   /* the rows really appended (not the ones already there) */
      var out = base.concat(fresh);
      try { if (W.idbSet) W.idbSet('schedule', out); } catch (e) {}
      try { if (W._supaUpsert) W._supaUpsert('schedule', out); } catch (e) {}
      return out;
    };
    if (typeof W._setSchedule === 'function') { var done = false; W._setSchedule(function(prev){ var out = put(Array.isArray(prev) ? prev : (Array.isArray(cur) ? cur : [])); done = true; return out; }); if (!done) put(Array.isArray(cur) ? cur : []); }
    else { var out = put(Array.isArray(cur) ? cur : []); try { if (W._crm) W._crm.schedule = out; } catch (e) {} }
    return added;   /* patch SCHEDCOUNT: what was added after the de-dupe, not what was asked for */
  });
}

/* ── patch CONTRACTREAD (owner 11/26, Clarendon - CSI: "I entered a contract, it should have read the contract and took the info out
   of it for the contract price"): a contract-type file in the import (category Contracts, or its name says contract / agreement /
   award / notice to proceed / purchase order / bid proposal form / schedule of values) is read — PDF (_gcPdfText), Word
   (_gcDocxText), Excel (SheetJS) — for a LABELLED total: Contract Sum / Price / Amount, Total Contract, Award Amount, Total Base
   Bid, Grand Total (and "Total" on a schedule of values). The largest of the strongest labels wins; unit prices, insurance limits,
   per-day amounts, dates and phone numbers are never read; no label = nothing. Sub / vendor / change-order / pay-app paperwork and a
   file that went to several jobs never set a job's contract. Several files on one job → the most confident one.
   An empty / $0 contract is set (window._gcxPatchJob: a person's edit by the importer, SYNC-A) and the job remembers where it came
   from (contractFrom); a job that already has a contract is never changed — its page shows "📄 <file> says $X — the job shows $Y
   · ✅ Use $X · Keep" under the money tiles until someone answers. Kept in gc_zip_import (contractReads), so every computer sees it. ── */
var CT_NAME = /contract|agreement|\baward|notice to proceed|\bntp\b|purchase order|bid proposal|proposal form|bid form|schedule of values|\bsov\b/i;
var CT_NOT = /\bsubs?\b|subcontract|sub-?contractor|sub.?agreement|vendor|supplier|\bw-?9\b|\bcoi\b|insurance|payroll|change.?order|\bc\.?o\.?\s?#?\d|pay ?app|invoice|lien|waiver|amendment/i;
var CT_STRONG = /(original\s+)?contract\s+(sum|price|amount|total|value)|total\s+contract(\s+(sum|price|amount|value))?|award(ed)?\s+amount|amount\s+of\s+(the\s+)?award|total\s+base\s+bid|base\s+bid\s+total|total\s+bid(\s+amount|\s+price)?|grand\s+total|lump\s+sum(\s+price|\s+amount)?|total\s+project\s+(cost|price|amount)/i;
var CT_WEAK = /^\s*(sov\s+)?total\b|\btotal\s*(:|\$)|\btotals?\s*$/i;
var CT_BAD = /insurance|limit|occurrence|aggregate|liquidated|per\s+day|per\s+diem|retain|deductible|bond\s+amount|penalty|unit\s+price|allowance|per\s+(sf|sq|lf|ea|hour|hr|unit|each)|\/\s?(sf|lf|hr|ea|day)\b|hourly|rate/i;
var MONEY = /\$\s*\d[\d,]*(?:\.\d{2})?|\b\d{1,3}(?:,\d{3})+(?:\.\d{2})?\b/g;
function moneyIn(t){ var m, out = []; MONEY.lastIndex = 0; while ((m = MONEY.exec(t))) { var after = t.slice(m.index + m[0].length, m.index + m[0].length + 14); if (/^\s*(\/|per\b|each\b|ea\b|sf\b|lf\b|hr\b)/i.test(after)) continue; var v = parseFloat(m[0].replace(/[$,\s]/g, '')); if (v >= 500 && v < 1e9) out.push(v); } return out; }
/* text → { amount, label, conf } (conf 3 = a contract-sum label, 2 = "Total" on a schedule of values) or null */
function contractFromText(text, sov){
  var lines = String(text || '').split(/\n+/).map(function(l){ return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean), best = null;
  var take = function(v, label, conf){ if (!best || conf > best.conf || (conf === best.conf && v > best.amount)) best = { amount: Math.round(v * 100) / 100, label: label, conf: conf }; };
  for (var i = 0; i < lines.length; i++) {
    var l = lines[i], m = CT_STRONG.exec(l), conf = 3;
    if (!m && sov && CT_WEAK.test(l)) { m = CT_WEAK.exec(l); conf = 2; }
    if (!m) continue;
    var tail = l.slice(m.index + m[0].length), ctx = l.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40);
    if (CT_BAD.test(ctx)) continue;
    var vs = moneyIn(tail.slice(0, 200));
    if (!vs.length && i + 1 < lines.length && !CT_STRONG.test(lines[i + 1]) && lines[i + 1].length < 200) vs = moneyIn(lines[i + 1]);   /* the amount on the next line (cell-per-line PDFs) */
    if (!vs.length) continue;
    take(Math.max.apply(null, vs), m[0].replace(/\s+/g, ' ').trim(), conf);
  }
  return best;
}
/* a sheet (rows of cells) → the same: a row whose words are a contract-sum / total label, its largest amount */
function contractFromRows(rows, sov){
  var best = null;
  arr(rows).forEach(function(r){
    var words = arr(r).filter(function(c){ return typeof c === 'string' && /[a-z]{3}/i.test(c); }).join(' '), nums = [];
    arr(r).forEach(function(c){ var v = typeof c === 'number' ? c : (/^\s*\$?\s*[\d,]+(\.\d+)?\s*$/.test(String(c)) ? parseFloat(String(c).replace(/[$,\s]/g, '')) : NaN); if (isFinite(v) && v >= 500 && v < 1e9) nums.push(v); });
    if (!words || !nums.length || CT_BAD.test(words)) return;
    var conf = CT_STRONG.test(words) ? 3 : (sov && /^\s*(grand\s+)?totals?\b|\btotals?\s*$/i.test(words) ? 2 : 0);
    if (!conf) return;
    var v = Math.max.apply(null, nums);
    if (!best || conf > best.conf || (conf === best.conf && v > best.amount)) best = { amount: Math.round(v * 100) / 100, label: words.slice(0, 60), conf: conf };
  });
  return best;
}
function isContractFile(r){ return /\.(pdf|docx|xlsx|xls)$/i.test(r.name) && !CT_NOT.test(r.path) && (r.cat === 'Contracts' || CT_NAME.test(r.path)); }
async function readContract(get, name, path){
  var b = await get(); if (b.size > 25 * 1048576) return null;
  var ext = ((/\.([a-z0-9]+)$/i.exec(name) || [])[1] || '').toLowerCase(), sov = /schedule of values|\bsov\b/i.test(path);
  if (ext === 'pdf' && typeof W._gcPdfText === 'function') { var t = s(await W._gcPdfText(new Uint8Array(await b.arrayBuffer()))); return contractFromText(t, sov || /schedule of values/i.test(t.slice(0, 2000))); }
  if (ext === 'docx' && typeof W._gcDocxText === 'function') { var t2 = s(await W._gcDocxText(new Uint8Array(await b.arrayBuffer()))); return contractFromText(t2, sov || /schedule of values/i.test(t2.slice(0, 2000))); }
  if (/^xls/.test(ext)) {
    var XL = await loadXlsx(), wb = XL.read(new Uint8Array(await b.arrayBuffer()), { type: 'array', raw: true }), best = null;
    wb.SheetNames.forEach(function(n){ var ws = wb.Sheets[n]; if (!ws || !ws['!ref']) return; var rows = XL.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true, blankrows: false });
      var sv = sov || rows.slice(0, 6).some(function(r){ return /schedule of values/i.test(arr(r).join(' ')); }); var x = contractFromRows(rows, sv); if (x && (!best || x.conf > best.conf || (x.conf === best.conf && x.amount > best.amount))) best = x; });
    return best;
  }
  return null;
}
function money2(n){ return '$' + (Math.round((+n || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function curContract(p){ return parseFloat(String(p && (p.contract != null && p.contract !== '' ? p.contract : p.contractAmount) || '').replace(/[$,\s]/g, '')) || 0; }
/* one read → the job: set it when the job has none, else an open "Use / Keep" note */
async function applyContract(pid, rd, file, batch, by){
  if (W._gcCAmt) return null;   /* patch CONTRACTAMT: the contract comes from signed papers only (it reads the job's papers itself) */
  var p = proj(pid); if (!p || !rd) return null;
  var cur = curContract(p), at = nowIso();
  if (!cur && +rd.cloudCur > 0) cur = +rd.cloudCur;   /* patch CONTRACTREAD2: the cloud's copy of the job already has one (typed on another computer) */
  var rec = { id: 'ct_' + String(pid) + '_' + low(file).replace(/[^a-z0-9]+/g, '_').slice(0, 40), pid: String(pid), job: s(p.name), file: file, amount: rd.amount, label: rd.label, conf: rd.conf, was: cur, at: at, by: by, updatedAt: at };
  /* patch CONTRACTREAD2: a person's ✅ Use / Keep on this job is final — a later read only records itself, it never asks again */
  var decided = ctFor(pid).filter(function(o){ return o.x.state === 'used' || o.x.state === 'kept'; })[0];
  if (decided) { rec.state = 'after-decision'; rec.decided = decided.x.state; batch.contractReads = arr(batch.contractReads).filter(function(x){ return x.id !== rec.id; }).concat([rec]); return rec; }
  if (rd.noteOnly) rec.noteOnly = true;
  if (!cur && rd.noteOnly) rec.state = 'open';   /* a proposal / estimate: never the price by itself — ✅ Use / Keep */
  else if (!cur) {
    var ok = false;
    if (typeof W._gcxPatchJob === 'function') { try { ok = await W._gcxPatchJob(String(pid), { contract: rd.amount, contractFrom: { file: file, amount: rd.amount, label: rd.label, at: at, by: by, zipBatch: batch.id } }, 'Contract ' + money2(rd.amount) + ' read from ' + file); } catch (e) { warn(e); } }
    rec.state = ok ? 'set' : 'open';
  } else rec.state = Math.abs(cur - rd.amount) < 0.01 ? 'same' : 'open';
  batch.contractReads = arr(batch.contractReads).filter(function(x){ return x.id !== rec.id; }).concat([rec]);
  return rec;
}
function ctLine(x){ return x.state === 'set' ? '💲 Contract price read: ' + esc(x.job) + ' ' + money2(x.amount) + ' (from ' + esc(x.file) + ')'
  : x.state === 'open' ? '💲 ' + esc(x.job) + ': ' + esc(x.file) + ' says ' + money2(x.amount) + ' — the job shows ' + money2(x.was) + ' (✅ Use / Keep on the job page)'
  : x.state === 'same' ? '💲 ' + esc(x.job) + ': ' + esc(x.file) + ' says ' + money2(x.amount) + ' — the same as the job' : ''; }
/* the job page: the open note (and the last read, as the job's own record of where its contract came from) */
function ctFor(pid){ var out = []; cache().forEach(function(b){ arr(b.contractReads).forEach(function(x){ if (x && String(x.pid) === String(pid)) out.push({ x: x, b: b }); }); }); return out.sort(function(a, c){ return s(c.x.updatedAt).localeCompare(s(a.x.updatedAt)); }); }
function ctStrip(){ var b = [].slice.call(D.querySelectorAll('main button, #root button')).filter(function(x){ return /^Files & Docs \(/.test(s(x.textContent)); })[0]; return b ? b.parentElement : null; }
var ctSig = '';
function ctPaint(){
  try {
    var op = W._gcOpenProject, pid = op && op.id, el = D.getElementById('gc-zipct');
    var st = pid && canImport() ? ctStrip() : null;
    if (!st) { if (el) el.remove(); return; }
    var L = ctFor(pid), open = L.filter(function(o){ return o.x.state === 'open'; }), p = proj(pid) || op, cur = curContract(p);
    open = open.filter(function(o){ return Math.abs(cur - o.x.amount) >= 0.01; });
    var last = L.filter(function(o){ return o.x.state === 'set' || o.x.state === 'used'; })[0];
    var sig = pid + '|' + cur + '|' + open.map(function(o){ return o.x.id + o.x.amount; }).join(',') + '|' + (last ? last.x.id + last.x.state : '');
    if (!open.length && !last) { if (el) el.remove(); return; }
    if (el && el.__sig === sig && el.nextElementSibling === st) return;
    if (!el) { el = D.createElement('div'); el.id = 'gc-zipct'; el.setAttribute('data-gc-keep', '1'); }
    el.__sig = sig;
    el.style.cssText = 'margin:8px 0;display:flex;flex-direction:column;gap:6px;font:13px Inter,-apple-system,Arial,sans-serif';
    el.innerHTML = open.map(function(o){ var x = o.x;
      return '<div data-ct="' + esc(x.id) + '" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:#fffbeb;border:1px solid #fcd34d;color:#78350f;border-radius:10px;padding:8px 12px">' +
        '<span style="flex:1 1 240px;min-width:0;overflow-wrap:anywhere">📄 <b>' + esc(x.file) + '</b> says <b>' + money2(x.amount) + '</b> — the job shows ' + money2(cur) + (x.label ? ' <span style="color:#92400e;font-size:12px">(“' + esc(x.label) + '”)</span>' : '') + '</span>' +
        '<button type="button" data-ct-use="' + esc(x.id) + '" style="border:1px solid #15803d;background:#16a34a;color:#fff;border-radius:8px;padding:6px 12px;font:700 13px inherit;cursor:pointer">✅ Use ' + money2(x.amount) + '</button>' +
        '<button type="button" data-ct-keep="' + esc(x.id) + '" style="border:1px solid #d6dbe3;background:#fff;color:#334155;border-radius:8px;padding:6px 12px;font:600 13px inherit;cursor:pointer">Keep</button></div>'; }).join('') +
      (last && !open.length ? '<div style="color:#64748b;font-size:12px">📄 Contract ' + money2(last.x.amount) + ' read from ' + esc(last.x.file) + ' · ' + esc(s(last.x.updatedAt).slice(0, 10)) + (last.x.state === 'used' ? ' (used by ' + esc(last.x.decidedBy || '') + ')' : last.b.id === DR_ID ? ' (read from the job\'s documents)' : ' (ZIP import by ' + esc(last.x.by) + ')') + '</div>' : '');
    st.parentNode.insertBefore(el, st);
    el.querySelectorAll('[data-ct-use],[data-ct-keep]').forEach(function(bt){ bt.onclick = function(){ var use = bt.hasAttribute('data-ct-use'); ctDecide(pid, bt.getAttribute(use ? 'data-ct-use' : 'data-ct-keep'), use); }; });
  } catch (e) { warn(e); }
}
async function ctDecide(pid, id, use){
  var hit = null; ctFor(pid).forEach(function(o){ if (o.x.id === id && !hit) hit = o; }); if (!hit) return;
  var x = hit.x, by = myName(), at = nowIso();
  if (use) {
    var ok = false; try { ok = typeof W._gcxPatchJob === 'function' && await W._gcxPatchJob(String(pid), { contract: x.amount, contractFrom: { file: x.file, amount: x.amount, label: x.label, at: at, by: by, zipBatch: hit.b.id, replaced: x.was } }, 'Contract ' + money2(x.amount) + ' from ' + x.file); } catch (e) { warn(e); }
    if (!ok) { toast('Could not change the job — open it and try again.'); return; }
  }
  var b = hit.b; b.contractReads = arr(b.contractReads).map(function(y){ return y.id === id ? Object.assign({}, y, { state: use ? 'used' : 'kept', decidedBy: by, decidedAt: at, updatedAt: at }) : y; });
  await saveBatch(b);
  toast(use ? '✅ Contract set to ' + money2(x.amount) : 'Kept ' + money2(curContract(proj(pid))));
  ctSig = ''; var el = D.getElementById('gc-zipct'); if (el) el.__sig = ''; later(ctPaint, 50);
}
var ctReadAt = 0;
SI.call(W, function(){ try { if (D.hidden) return; var op = W._gcOpenProject; if (op && op.id && canImport() && Date.now() - ctReadAt > 60000) { ctReadAt = Date.now(); refresh(false).then(ctPaint); } ctPaint(); drPaint(); } catch (e) {} }, 1500);

/* ── patch CONTRACTREAD2 + DOCSCHED (owner 11/27, the Projects list with every Head Start job at Contract $0.00: "my contracts with
   amounts officially are in the crm and under contracts it should be reading that and entering here" + "this should be reading my
   schedule and putting it in here if i put any schedule in for the job in the documents"): the documents ALREADY on the jobs are
   read — not only a ZIP being imported. The CRM page reads them (it has the PDF / Word / Excel readers), quietly, a few jobs at a
   time when the page is idle, on a computer of an admin, the office or a PM (by role). Any way a file got onto a job (📦 ZIP, the
   job's Documents upload / drag-drop, the field app, the portals) lands in projectDocs, and that list is what is looked at.
   · The contract: category Contracts or a contract-like name; never a subcontract / sub agreement (nor category Sub Docs), nor
     change orders, invoices, insurance, lien waivers. In order: "contract" + "signed" / "executed" → an exhibit / award → any
     other "contract" / "agreement" → (only when nothing else exists) a proposal / estimate / quote. The first of those that has a
     labelled amount (CONTRACTREAD's own reader) is used. An empty / $0 contract is set through window._gcxPatchJob (contract +
     contractFrom only); a job that has a contract only gets the "📄 <file> says $X — the job shows $Y · ✅ Use · Keep" note; a
     proposal / estimate, or one file on several jobs, never sets the price — it is always the note. A person's Use / Keep is final.
   · A schedule (any category; schedule / tentative schedule / look-ahead / timeline / Gantt / calendar — never a schedule of
     values) is read with ZIPSCHED's reader and added like ZIPSCHED (never twice: same job + title + start; nothing is removed, the
     person-typed Start / Finish entries stay). A tentative one goes on the 📋 Tentative tab and, on a job that is already active /
     approved / scheduled, TENTPOST's card asks on the job page "📅 Tentative schedule found in <file> (N items) — ✅ Post as the
     schedule · ✏️ Edit first · Later". Never posted silently.
   · Each file is read once: gc_kv gc_zip_import keeps one record "zi_docread" (docReads per document id + the contractReads the job
     page shows), so every computer knows what was read. A file that could not be fetched is tried again (3 times).
   · 💎 → "📄 Read contract prices and schedules from job documents" (admins): runs it now for every job, with the results listed.
   Console: _gcDocRead.run({ all: true }), .state(), .tier(doc), .isSched(doc) ── */
var DR_ID = 'zi_docread';
var DR = { busy: false, runs: 0, startAt: Date.now(), last: [], errs: 0, lastRun: '' };
var DR_NEW_SINCE = +W.__GC_DOCREAD_SINCE__ || Date.parse('2026-11-27T21:00:00Z');   /* patch DRONCE */
var DR_FIRST = +W.__GC_DOCREAD_FIRST__ || 180000, DR_EVERY = +W.__GC_DOCREAD_EVERY__ || 120000, DR_JOBS = +W.__GC_DOCREAD_JOBS__ || 1;   /* patch DRSLOW (11/27, after the database outage): one job every 2 minutes, never a burst */
var GO_ST = /^(active|approved|in[ _-]?progress|scheduled)$/i;
function isAdminNow(){
  if (!myEmail()) return false;
  var st = rpStatus(); if (st && st.admin && st.viewAs) return /^admin/i.test(s(st.viewAs));
  if (realAdmin()) return true;
  var u = meU(); return /^admin/i.test(role()) || !!(u && (/^admin/i.test(s(u.role)) || low(u.payType) === 'owner'));
}
function drRec(){ var b = cache().filter(function(x){ return x.id === DR_ID; })[0]; return b ? JSON.parse(JSON.stringify(b)) : { id: DR_ID, kind: 'docread', at: '2026-11-27T00:00:00.000Z', by: 'CRM (job documents)', files: [], contractReads: [], docReads: [] }; }
function docPid(d){ return s(d && (d.pid != null && d.pid !== '' ? d.pid : (d.projectId || d.jobId))); }
function docName(d){ return s(d && (d.name || d.fileName || d.title)); }
function docExt(d){ var m = /\.([a-z0-9]{2,5})$/i.exec(docName(d)) || /\.([a-z0-9]{2,5})$/i.exec(s(d && d.ref)); return m ? m[1].toLowerCase() : ''; }
function docSrc(d){ if (/^sb:crm-files\/[0-9a-f]{64}\.[a-z0-9]{1,8}$/.test(s(d && d.ref))) return 'ref'; if (/^data:[a-z]/i.test(s(d && (d.data || d.url)))) return 'data'; return ''; }
function nmz(t){ return ' ' + low(t).replace(/\.[a-z0-9]{2,5}$/, '').replace(/[^a-z0-9]+/g, ' ').trim() + ' '; }
var CT2_NOT = /\bsub ?contract|\bsub(contractor)? ?agreement|\bsubs?\b|change ?order|\bco \d|invoice|\blien\b|waiver|insurance|\bcoi\b|\bw ?9\b|payroll|pay ?app|vendor|supplier|amendment/;
/* the contract file's rank: 1 signed contract · 2 contract / agreement · 3 exhibit / award · 4 proposal / estimate (the note only) · 0 not one */
function ctTier(d){
  if (!d || !/^(pdf|docx|xlsx|xls)$/.test(docExt(d))) return 0;
  if (d.docFilled === true) return 0;   /* patch DOCFILL: read when it was posted (📄 Post job files) */
  var n = nmz(docName(d)), cat = low(d.cat);
  if (/\bsub/.test(cat) || CT2_NOT.test(n)) return 0;
  if (!(cat === 'contracts' || /contract|agreement|award|exhibit|proposal|estimate|quote/.test(n))) return 0;
  if (/contract/.test(n) && /\b(signed|executed)\b/.test(n)) return 1;
  if (/exhibit|\baward/.test(n)) return 3;
  if (/contract|agreement/.test(n)) return 2;
  if (/proposal|estimate|\bquote\b|\bbid\b/.test(n)) return 4;
  return 0;
}
function isSchedDoc(d){
  if (!d || !/^(pdf|docx|xlsx|xlsm|xls|csv|txt)$/.test(docExt(d))) return false;
  var n = nmz(docName(d));
  if (/schedule of values|\bsov\b|pay ?app|invoice|\bpay ?schedule|payment schedule|draw schedule/.test(n)) return false;
  return /schedul|look ?ahead|timeline|gantt|calendar/.test(n);
}
/* read at its ZIP import already (CONTRACTREAD / ZIPSCHED of that import) */
function zipHandled(d, kind){
  if (!d || !d.zipBatch) return false;
  var b = cache().filter(function(x){ return x.id === d.zipBatch; })[0]; if (!b) return false;
  if (kind === 'contract') return arr(b.contractReads).some(function(x){ return x && String(x.pid) === docPid(d) && low(x.file) === low(docName(d)); });
  return arr(b.files).some(function(f){ return f && f.docId === d.id && +f.schedItems > 0; });
}
function readsOf(rec){ var h = {}; arr(rec.docReads).forEach(function(x){ if (x && x.id) h[x.id] = x; }); return h; }
function needRead(h, id){ var x = h[id]; if (!x) return true; return x.state === 'retry' && (+x.tries || 0) < 3 && Date.now() - (Date.parse(x.updatedAt) || 0) > 10 * 60000; }
function putRead(rec, h, o){ o.updatedAt = nowIso(); h[o.id] = o; rec.docReads = arr(rec.docReads).filter(function(x){ return x && x.id !== o.id; }).concat([o]); return o; }
async function docBlob(d){
  if (docSrc(d) === 'ref') { if (typeof W._gcFileBlob !== 'function') { var e0 = new Error('the file store is not on this page'); e0.code = 'offline'; throw e0; } return await W._gcFileBlob(d.ref); }
  var r = await W.fetch(s(d.data || d.url)); return await r.blob();
}
function workOf(pid, docs, rec){
  var h = readsOf(rec), ct = [], sc = [];
  docs.forEach(function(d){
    if (docPid(d) !== pid) return;
    var t = W._gcCAmt ? 0 : ctTier(d); /* patch CONTRACTAMT decides the contract */ if (t && !zipHandled(d, 'contract') && needRead(h, 'ct|' + d.id)) ct.push({ d: d, t: t });
    if (isSchedDoc(d) && !zipHandled(d, 'sched') && needRead(h, 'sc|' + d.id) && !(W._gcSchedNewest && W._gcSchedNewest.owns(d))) sc.push(d);   /* patch SCHEDNEWEST reads the newer ones */
  });
  return { ct: ct, sc: sc };
}
function retryOrGiveUp(rec, h, id, base, e){
  var x = h[id], n = (+(x && x.tries) || 0) + 1, code = s(e && e.code);
  var soft = code === 'offline' || code === 'missing' || /fetch|network|storage|reach/i.test(s(e && e.message));
  return putRead(rec, h, Object.assign(base, { state: soft && n < 3 ? 'retry' : 'unreadable', tries: n, why: s(e && e.message || e).slice(0, 120) }));
}
/* the job as the cloud has it now (null = could not be read) */
function cloudJob(pid){
  var c = creds(); if (!c.k) return Promise.resolve(null);
  return W.fetch(c.u + '/rest/v1/gc_kv?key=eq.projects&select=value', { headers: hdr(c), cache: 'no-store' })
    .then(function(r){ if (!r || !r.ok) throw new Error('read ' + (r && r.status)); return r.json(); })
    .then(function(rows){ var v = rows && rows[0] && rows[0].value; if (typeof v === 'string') v = JSON.parse(v); return arr(v).filter(function(q){ return q && String(q.id) === String(pid); })[0] || {}; })
    .catch(function(e){ warn(e); return null; });
}
/* patch OPENPDF: the paper's name in a result line opens it (a job-document link that still works after a reload) */
function zdl(d, nm){ return W.GCOpen && d && s(d.id) ? '<a href="#" role="button" class="gcop-a" data-gcop-doc="' + esc(d.id) + '">' + esc(nm) + '</a>' : esc(nm); }
async function drContract(pid, docs, rec, by, out){
  var p = proj(pid); if (!p) return;
  var h = readsOf(rec), cands = workOf(pid, docs, rec).ct; if (!cands.length) return;
  var best = 9;
  arr(rec.docReads).forEach(function(x){ if (x && x.kind === 'contract' && String(x.pid) === pid && +x.amount > 0 && x.tier && x.state !== 'unreadable') best = Math.min(best, +x.tier); });
  cache().forEach(function(b){ if (b.id !== DR_ID && arr(b.contractReads).some(function(x){ return x && String(x.pid) === pid; })) best = Math.min(best, 2); });
  for (var t = 1; t <= 4; t++) {
    var L = cands.filter(function(c){ return c.t === t; }); if (!L.length) continue;
    if (t > best) { L.forEach(function(c){ putRead(rec, h, { id: 'ct|' + c.d.id, kind: 'contract', docId: c.d.id, pid: pid, file: docName(c.d), tier: t, state: 'skipped', why: 'a better contract file was read', at: nowIso(), by: by }); }); continue; }
    var got = null;
    for (var i = 0; i < L.length; i++) {
      var d = L[i].d, nm = docName(d), base = { id: 'ct|' + d.id, kind: 'contract', docId: d.id, pid: pid, job: s(p.name), file: nm, tier: t, at: nowIso(), by: by };
      var rd = null;
      try { rd = await readContract(function(){ return docBlob(d); }, nm, nm); }
      catch (e) { warn(e); var rr = retryOrGiveUp(rec, h, base.id, base, e); out.push({ pid: pid, job: s(p.name), kind: 'contract', file: nm, state: rr.state, line: rr.state === 'retry' ? '⏳ ' + esc(p.name) + ': ' + zdl(d, nm) + ' could not be fetched yet — tried again later' : '⚠ ' + esc(p.name) + ': ' + zdl(d, nm) + ' could not be read (' + esc(rr.why) + ')' }); continue; }
      putRead(rec, h, Object.assign(base, rd ? { state: 'read', amount: rd.amount, label: rd.label, conf: rd.conf } : { state: 'no-amount', amount: 0 }));
      if (!rd) { out.push({ pid: pid, job: s(p.name), kind: 'contract', file: nm, state: 'no-amount', line: '⚠ ' + esc(p.name) + ': no labelled contract amount in ' + zdl(d, nm) + ' (a scanned PDF has no text to read) — type the contract on the job' }); continue; }
      if (!got || rd.conf > got.rd.conf || (rd.conf === got.rd.conf && rd.amount > got.rd.amount)) got = { rd: rd, d: d };
    }
    if (!got) continue;
    best = t;
    var gd = got.d, gn = docName(gd);
    var multi = docs.some(function(o){ return o && o.id !== gd.id && docPid(o) && docPid(o) !== pid && ((s(o.hash) && s(o.hash) === s(gd.hash)) || (low(docName(o)) === low(gn) && (+o.size || 0) === (+gd.size || 0) && (+gd.size || 0) > 0)); });
    var cloudCur = 0;
    if (!curContract(proj(pid)) && !(t === 4 || multi)) {   /* before setting a price: the cloud's newest copy of the job must not have one either */
      var cj = await cloudJob(pid);
      if (cj === null) { var dr0 = h['ct|' + gd.id]; putRead(rec, h, Object.assign({}, dr0, { state: 'retry', tries: (+dr0.tries || 0) + 1, why: 'the cloud copy of the job could not be checked' })); out.push({ pid: pid, job: s(p.name), kind: 'contract', file: gn, state: 'retry', line: '⏳ ' + esc(p.name) + ': ' + zdl(gd, gn) + ' says ' + money2(got.rd.amount) + ' — set once the cloud can be checked' }); return; }
      cloudCur = curContract(cj);
    }
    var x = await applyContract(pid, Object.assign({}, got.rd, { noteOnly: t === 4 || multi, cloudCur: cloudCur }), gn, rec, by);
    if (x) {
      var dr = h['ct|' + gd.id]; if (dr) putRead(rec, h, Object.assign({}, dr, { state: 'applied', result: x.state, noteOnly: !!(t === 4 || multi), multiJob: multi || undefined }));
      var ln = ctLine(x);
      if (x.state === 'after-decision') ln = '💲 ' + esc(p.name) + ': ' + zdl(gd, gn) + ' says ' + money2(x.amount) + ' — the contract was already decided on the job (' + esc(x.decided) + '), not asked again';
      if (x.state === 'open' && x.noteOnly && !x.was) ln = '💲 ' + esc(p.name) + ': ' + zdl(gd, gn) + ' says ' + money2(x.amount) + (multi ? ' (the same file is on other jobs)' : ' (a proposal / estimate — not the contract)') + ' — ✅ Use / Keep on the job page';
      out.push({ pid: pid, job: s(p.name), kind: 'contract', file: gn, state: x.state, amount: x.amount, line: ln });
    }
  }
}
async function drSched(pid, docs, rec, by, out){
  var p = proj(pid); if (!p) return;
  var h = readsOf(rec), L = workOf(pid, docs, rec).sc;
  for (var i = 0; i < L.length; i++) {
    var d = L[i], nm = docName(d), base = { id: 'sc|' + d.id, kind: 'schedule', docId: d.id, pid: pid, job: s(p.name), file: nm, at: nowIso(), by: by };
    var x = null;
    try { x = await readSched({ name: nm, path: nm, size: +d.size || 0, get: function(){ return docBlob(d); } }); }
    catch (e) { warn(e); var rr = retryOrGiveUp(rec, h, base.id, base, e); out.push({ pid: pid, job: s(p.name), kind: 'schedule', file: nm, state: rr.state, line: (rr.state === 'retry' ? '⏳ ' : '⚠ ') + esc(p.name) + ': the schedule ' + zdl(d, nm) + (rr.state === 'retry' ? ' could not be fetched yet — tried again later' : ' could not be read') }); continue; }
    if (!x || !arr(x.items).length) {
      putRead(rec, h, Object.assign(base, { state: 'none', n: 0, noText: !s(x && x.text) }));
      out.push({ pid: pid, job: s(p.name), kind: 'schedule', file: nm, state: 'none', line: '📅 ' + esc(p.name) + ': no dated rows found in ' + zdl(d, nm) + (!s(x && x.text) ? ' (no text in the file — a scan?)' : '') });
      continue;
    }
    var tent = TENT_RX.test(nm) || TENT_RX.test(s(x.text).slice(0, 3000));
    var recs = schedRecs(pid, x.items, tent, { file: nm, batch: DR_ID, by: by }).map(function(r){ r.source = 'job-doc'; r.fromDocId = s(d.id); return r; });
    var added = 0; try { added = await addSched(recs); } catch (e) { warn(e); }
    /* the page's own copy (window._crm.schedule — what TENTPOST and the job page read) is rebuilt only when another list changes: add the new rows to it */
    try { if (added && W._crm && Array.isArray(W._crm.schedule)) { var hv = {}; W._crm.schedule.forEach(function(e){ if (e && e.pid != null && e.deleted !== true) hv[schedKey(e)] = 1; }); var nw = recs.filter(function(r){ if (hv[schedKey(r)]) return false; hv[schedKey(r)] = 1; return true; }); if (nw.length) W._crm.schedule = W._crm.schedule.concat(nw); } } catch (e) { warn(e); }
    var ask = tent && GO_ST.test(s(p.status));
    putRead(rec, h, Object.assign(base, { state: tent ? (ask ? 'tent-ask' : 'tentative') : 'posted', n: x.items.length, added: added, tent: tent }));
    out.push({ pid: pid, job: s(p.name), kind: 'schedule', file: nm, state: tent ? 'tentative' : 'posted', n: x.items.length,
      line: '📅 ' + esc(p.name) + ': ' + x.items.length + (tent ? ' tentative' : '') + ' schedule item' + (x.items.length === 1 ? '' : 's') + ' read from ' + zdl(d, nm) + (added < x.items.length ? ' (' + (x.items.length - added) + ' already on the schedule)' : '') + (tent ? (ask ? ' — ✅ Post / ✏️ Edit first on the job page' : ' — on the 📋 Tentative tab until the job goes active') : ' — on the job\'s Schedule') });
  }
}
async function drRun(o){
  o = o || {};
  if (DR.busy) return [];
  if (typeof W._gcPdfText !== 'function' || typeof W._gcFileBlob !== 'function') return [];   /* the readers are not on this page yet */
  DR.busy = true; DR.runs++; var out = [];
  try {
    var docs = arr(await docsNow()).filter(function(d){ return d && d.deleted !== true && d._deleted !== true && docPid(d) && docSrc(d); });
    /* patch DRONCE (owner 11/27: "contract reader should read one time when it goes in and when a change order is added, that's it"): on its own
       the reader only reads documents that came in from now on — once each; older ones only by the admin's 📄 Read button (o.all). A change
       order needs no reading: an approved one is added to the job's total by itself. */
    if (!o.all && !isAdminNow()) docs = docs.filter(function(d){ var t = Date.parse(s(d.uploadedAt || d.savedAt || d.createdAt || '')); return isFinite(t) && t >= DR_NEW_SINCE; });   /* patch DRNOW: an admin's CRM also reads the older documents, once each */
    var pick = function(rec){ return projects().map(function(p){ return String(p.id); }).filter(function(pid){ var w = workOf(pid, docs, rec); return w.ct.length || w.sc.length; })
      .sort(function(a, b){ return (curContract(proj(a)) ? 1 : 0) - (curContract(proj(b)) ? 1 : 0); }); };
    if (!pick(drRec()).length) return out;
    await refresh(true);
    var todo = pick(drRec()), by = myName();
    if (o.onStart) o.onStart(todo.length);
    for (var i = 0; i < todo.length; i++) {
      if (!o.all && i >= (o.max || DR_JOBS)) break;
      var rec = drRec(), n0 = out.length;
      try { await drContract(todo[i], docs, rec, by, out); } catch (e) { DR.errs++; warn(e); }
      try { await drSched(todo[i], docs, rec, by, out); } catch (e) { DR.errs++; warn(e); }
      await saveBatch(rec);
      if (o.onLine) o.onLine(out.slice(n0), i + 1, todo.length);
    }
  } catch (e) { DR.errs++; warn(e); }
  finally { DR.busy = false; DR.lastRun = nowIso(); DR.last = out.map(function(x){ return x.line.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&'); }).slice(-60); }
  if (out.length) { var el = D.getElementById('gc-zipct'); if (el) el.__sig = ''; later(ctPaint, 50); }
  return out;
}
/* idle: a few jobs at a time, on a computer of an admin / the office / a PM, the page shown, nobody typing */
function drIdle(){
  try {
    if (DR.busy || D.hidden || !canImport() || Date.now() - DR.startAt < DR_FIRST || W.__GC_IS_TYPING__ || D.getElementById('gczi-ov')) return;
    if (!projects().length) return;
    var go = function(){ drRun({ max: DR_JOBS }); };
    if (typeof W.requestIdleCallback === 'function') W.requestIdleCallback(go, { timeout: 8000 }); else go();
  } catch (e) { warn(e); }
}
SI.call(W, drIdle, DR_EVERY);
/* the job page: where its schedule came from, and TENTPOST's card for a tentative schedule read from a document */
function drPaint(){
  var op = W._gcOpenProject, pid = op && op.id ? String(op.id) : '', el = D.getElementById('gc-docsched');
  var st = pid && canImport() ? ctStrip() : null;
  var rec = cache().filter(function(x){ return x.id === DR_ID; })[0];
  var L = rec && pid ? arr(rec.docReads).filter(function(x){ return x && x.kind === 'schedule' && String(x.pid) === pid && +x.n > 0; }).sort(function(a, b){ return s(b.updatedAt).localeCompare(s(a.updatedAt)); }) : [];
  if (!st || !L.length) { if (el) el.remove(); }
  else {
    var x = L[0], tp = W._gcTentPost, left = 0;
    try { left = tp && tp.tentOf ? tp.tentOf(pid).filter(function(r){ return s(r.fromFile) === s(x.file); }).length : 0; } catch (e) {}
    var h = '📅 ' + x.n + ' schedule item' + (+x.n === 1 ? '' : 's') + ' read from ' + esc(x.file) + ' · ' + esc(s(x.updatedAt).slice(0, 10)) + (x.tent ? (left ? ' (tentative — not posted yet)' : ' (tentative)') : ' (on the Schedule)');
    if (!el) { el = D.createElement('div'); el.id = 'gc-docsched'; el.setAttribute('data-gc-keep', '1'); el.style.cssText = 'margin:4px 0 8px;color:#64748b;font:12px Inter,-apple-system,Arial,sans-serif'; }
    if (el.__h !== h) { el.innerHTML = h; el.__h = h; }
    if (el.nextElementSibling !== st) st.parentNode.insertBefore(el, st);
  }
  /* TENTPOST asks once per document on the job's page */
  try {
    var T = W._gcTentPost; if (!pid || !T || !T.ask || !rec) return;
    var ask = arr(rec.docReads).filter(function(x){ return x && x.kind === 'schedule' && x.state === 'tent-ask' && String(x.pid) === pid; })[0];
    if (!ask || ASKED[ask.id]) return;
    var n = T.tentOf(pid).filter(function(r){ return s(r.fromFile) === s(ask.file); }).length;
    if (!n) return;
    ASKED[ask.id] = 1;
    T.ask(pid, 'document', { file: ask.file, n: n, readId: ask.id });
  } catch (e) { warn(e); }
}
var ASKED = {};
/* TENTPOST tells which button was pressed: the answer is kept (✅ Post / ✏️ Edit first / Later — never asked again) */
W.__gcTentDecided = function(pid, act, info){
  try {
    if (!info || !info.readId) return;
    var rec = drRec(), h = readsOf(rec), x = h[info.readId]; if (!x || x.state !== 'tent-ask') return;
    putRead(rec, h, Object.assign({}, x, { state: 'tent-' + act, decidedBy: myName(), decidedAt: nowIso() }));
    saveBatch(rec);
  } catch (e) { warn(e); }
};
/* 💎 → 📄 Read contract prices and schedules from job documents (admins): all jobs now, the results listed */
function drOpen(){
  if (!isAdminNow()) { toast('Reading every job\'s documents is for admins.'); return; }
  var body = shell('gcdr-ov', '📄 Read contract prices and schedules from job documents');
  body.innerHTML = '<div class="mut">The documents already on every job are read once: the contract (the signed contract first — never a subcontract or sub agreement) and any schedule. ' +
    'An empty or $0 contract is set from it; a job that already has a contract only gets “📄 … says $X · ✅ Use · Keep” on its page. A schedule goes on the job\'s Schedule; a tentative one waits for ✅ Post on the job page. Files read before are not read again. This also runs by itself, a few jobs at a time.</div>' +
    '<div class="pick"><button type="button" class="btn go" data-dr="go">▶ Read now (all jobs)</button></div><div class="mut" data-dr="msg"></div><div class="sum" data-dr="list" style="display:none"></div>';
  var go = body.querySelector('[data-dr="go"]'), m = body.querySelector('[data-dr="msg"]'), list = body.querySelector('[data-dr="list"]');
  go.onclick = function(){
    if (DR.busy) { m.textContent = 'Already reading — a moment…'; return; }
    go.disabled = true; m.textContent = 'Looking at every job\'s documents…'; list.style.display = 'none'; list.innerHTML = '';
    var shown = 0;
    drRun({ all: true,
      onStart: function(n){ m.textContent = n + ' job' + (n === 1 ? '' : 's') + ' with documents not read yet…'; },
      onLine: function(lines, i, n){ m.textContent = 'Read ' + i + ' of ' + n + ' jobs…'; lines.forEach(function(x){ shown++; list.style.display = 'block'; var dv = D.createElement('div'); dv.style.cssText = 'padding:4px 0;border-top:1px solid #eef2f7'; dv.innerHTML = x.line; dv.setAttribute('data-dr-line', x.kind); list.appendChild(dv); }); }
    }).then(function(out){
      go.disabled = false;
      m.textContent = shown ? '✓ Done — ' + out.length + ' result' + (out.length === 1 ? '' : 's') + '.' : '✓ Nothing new to read — every contract and schedule document on the jobs was read before.';
    });
  };
}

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

/*DOCSUPER*/ /* ── patch DOCSUPER (owner 12/11: "archive the old documents and always use the most recent or signed documents if i add documents that
   are the same again, signed is very important always have on their portal the documents they already signed and show documents needing
   signature, sometimes people dont use portal so when i get new documents in i post all the job files at once" + "certified payroll stuff
   can be shown to customers, other payroll shouldn't, and other money-paying-to-subs documents, no sub scopes with prices etc allowed in
   portals"). The rules: /docsuper-core.js (window.GCDocSuper — the portal server uses the same file).
   · The preview: "🔁 Same document, more than one version" — each group ("3 versions of “Key Dates Schedule” → keeping …"), the files
     of the drop AND the ones already on the job; under each file what happens to it (✓ kept / 🗄 archived / ✅ signed — stays / 🆕 newer —
     stays beside the signed one); "Keep:" per group (automatic, one of them, or keep all — not versions). Nothing is saved before Import.
   · Import: an older version is ARCHIVED (docArchived + supersededBy / supersededByName / archivedAt / archivedBy) — kept in the job's
     files, off every portal (docver-core.js treats it as replaced), never deleted; a signed paper is never archived. The ones already on
     the job are archived once the kept version is saved (if it was not saved, nothing of that group is archived).
   · The job's Files & Docs: "🗄 Archived versions (N) · Show archived" — each with its line and ↩ Restore (admins, the office, PMs).
   · Money papers: certified payroll → the portal box ON ("Certified payroll — OK for the customer's portal"), category Certified
     Payroll; sub money paperwork → the box off and locked ("Sub money paperwork — never shown to customers"; the portal server refuses
     it too); other payroll / tax stays off as before. A folder that says "not for any portal" still wins.
   Nothing is sent to anyone (no e-mail, no text). ── */
function DSC(){ return W.GCDocSuper && typeof W.GCDocSuper.plan === 'function' ? W.GCDocSuper : null; }
if (CATS.indexOf('Certified Payroll') < 0) CATS.splice(Math.max(0, CATS.indexOf('Other')), 0, 'Certified Payroll');
var DS_SN = null;   /* patch SCOPERULE: the sub / supplier names (Subs + Vendors), read again when the lists change */
function dsSubNames(){ var C = DSC(), c = W._crm || {}, k = (c.subs ? c.subs.length : 0) + ':' + (c.vendors ? c.vendors.length : 0);
  if (!C || !C.subNameList) return []; if (!DS_SN || DS_SN.k !== k || DS_SN.c !== c.subs) { try { DS_SN = { k: k, c: c.subs, n: C.subNameList(c) }; } catch (e) { DS_SN = { k: k, c: c.subs, n: [] }; } } return DS_SN.n; }
function dsMoney(o){ var C = DSC(); return C ? C.moneyClass(o.name, o.path, '', { subs: dsSubNames() }) : ''; }   /* patch SCOPERULE: + the sub names */
function dsScope(o){ var C = DSC(); try { return C && C.scopeFor ? C.scopeFor(o.name, o.path, '', { subs: dsSubNames() }) : { k: '', sub: '' }; } catch (e) { return { k: '', sub: '' }; } }
function dsUnscope(p){ return s(p).replace(/\bscopes?\s+of\s+(?:the\s+)?work\b|\bscopes?\b|\bsow\b|statement\s+of\s+work/gi, ' '); }
function dsRowMoney(r, k){
  if (k === 'certpay') { r.certPay = true; r.cat = pick('Certified Payroll'); if (r.portalRule !== 'never' && r.portalRule !== 'readme' && r.portalRule !== 'subs') { r.portal = true; r.portalWhy = ''; r.portalNote = ''; } }
  else if (k === 'subscope') {   /* patch SCOPERULE: a scope that names a sub (or sits in a Sub Portal folder) → the job's subs, never the customer, not internal */
    var sc = dsScope(r); r.scopeSubs = true; r.scopeSub = sc.sub || ''; r.portal = false; r.portalWhy = ''; r.subs = true;
    if (r.portalRule !== 'subs') r.portalNote = (sc.sub ? 'Names ' + sc.sub : 'A sub’s scope') + ' — the job’s subs see it, never the customer';
  }
  else if (k === 'submoney' && r.portalRule === 'subs') { r.subSideMoney = true; r.portal = false; }   /* patch DOCSHARE: a sub-folder paper still goes to the subs — only the customer is blocked */
  else if (k === 'submoney') { r.subMoney = true; r.portal = false; r.portalWhy = r.portalWhy || 'sub money paperwork'; r.portalNote = ''; }
}
function dsAfter(){ if (!S) return; S.rows.forEach(function(r){ if (r.certPay && !r.catHand) r.cat = pick('Certified Payroll'); }); }
function dsRowSigned(r){ var C = DSC(); return !!(r.bs && r.bs.signed === 'signed' && !r.bs.photo) || /signed/i.test(s(r.cat)) || !!(C && C.signedName(r.name)); }
function dsDocSigned(d){
  if (d.signed === true || /signed/i.test(s(d.cat))) return true;
  try { var V = W.GCDocVer, rq = W._gcDocVer && W._gcDocVer.reqsNow ? W._gcDocVer.reqsNow() : []; return !!(V && V.signOf(d, rq).signed); } catch (e) { return false; }
}
function dsRowOk(r, dups){ return r.pid && r.pid !== '__skip' && r.pid !== '__co' && r.status !== 'big' && !isPhoto(r.name, r.type) && !(dups && dups[dupKey(r.pid, r.name, r.size)]); }
/* the plan over the drop + the job's own files (not deleted, not archived) */
function dsPlan(all, dups){
  var C = DSC(); if (!C || !S) return [];
  var rows = S.rows.filter(function(r){ return dsRowOk(r, dups); }), pids = {}, items = [], jw = {};
  rows.forEach(function(r, i){ pids[r.pid] = 1; items.push({ id: 'row:' + r.id, pid: String(r.pid), name: r.name, path: r.path, mtime: r.mtime || 0, order: i + 1, signed: dsRowSigned(r) }); });
  arr(all).forEach(function(d){ if (!d || d.deleted === true || d.docArchived === true || !pids[String(d.pid)] || isPhoto(d.name, d.type) || s(d.source) === 'portal-signature') return;
    items.push({ id: 'd:' + d.id, pid: String(d.pid), name: s(d.name), path: s(d.zipPath), mtime: s(d.uploadedAt || d.savedAt), existing: true, signed: dsDocSigned(d) }); });
  Object.keys(pids).forEach(function(pid){ jw[pid] = C.jobWords(proj(pid)); });
  return C.plan(items, { jobWords: jw, pick: S.dsPick || {} });
}
function dsIndex(groups){ var h = {}; arr(groups).forEach(function(g){ g.members.forEach(function(m){ h[m.id] = { m: m, g: g }; }); }); return h; }
function dsShort(n){ n = s(n); return n.length > 70 ? n.slice(0, 67) + '…' : n; }
var DS_ST = { win: ['win', '✓ the version kept'], kept: ['kept', '✅ signed — stays on the portal'], beside: ['beside', '🆕 newer version — stays beside the signed one (to be signed)'], keep: ['keep', 'kept (not a version)'] };
function dsChip(m, g){
  if (m.status === 'archive') return '<span class="tag ds arch" data-ds-st="archive">🗄 ' + (g.lone ? 'says SUPERSEDED — archived' : 'older version — archived, superseded by “' + esc(dsShort(g.winName)) + '”') + '</span>';
  var x = DS_ST[m.status]; return x ? '<span class="tag ds ' + x[0] + '" data-ds-st="' + m.status + '">' + esc(x[1]) + '</span>' : '';
}
function dsTag(r){ var x = S && S.dsIx && S.dsIx['row:' + r.id]; return x ? ' ' + dsChip(x.m, x.g) : ''; }
function dsHtml(){
  var C = DSC(); if (!C || !S) return '';
  dsCss(); S.ds = dsPlan(S.dsDocs, S.dups); S.dsIx = dsIndex(S.ds);
  if (!S.ds.length) return '';
  var h = '<div class="dsbox" data-ds="groups"><b>🔁 Same document, more than one version (' + S.ds.length + ')</b><div class="mut">The kept version goes on the job as usual. Older versions are archived — kept in the job’s files (🗄 Show archived), off the customer’s portal, never deleted. A signed copy is never archived.</div>';
  S.ds.forEach(function(g){
    var pk = (S.dsPick || {})[g.sig] || '';
    h += '<div class="dsg" data-ds-g="' + esc(g.sig) + '"><div class="dsl">' + esc(C.say(g)) + (S.ds.some(function(x){ return x.pid !== g.pid; }) ? ' <span class="mut">· ' + esc(bsName(g.pid)) + '</span>' : '') + '</div><ul>';
    g.members.forEach(function(m){ h += '<li data-ds-m="' + esc(m.id) + '"><span class="dsn">' + esc(m.name) + '</span> ' + (m.existing ? '<span class="tag ds on">already on the job</span> ' : '') + (m.signed ? '<span class="tag ds sg">✅ signed</span> ' : '') + (m.sup ? '<span class="tag ds sp">SUPERSEDED in the name</span> ' : '') + dsChip(m, g) + '</li>'; });
    h += '</ul><label class="dsk">Keep: <select data-ds-pick="' + esc(g.sig) + '">' + (g.lone
      ? '<option value=""' + (!pk ? ' selected' : '') + '>Archive it (it says SUPERSEDED)</option><option value="__all"' + (pk === '__all' ? ' selected' : '') + '>Keep it as a current paper</option>'
      : '<option value=""' + (!pk ? ' selected' : '') + '>Automatic — signed, else the newest</option>' + g.members.map(function(m){ return '<option value="' + esc(m.id) + '"' + (pk === m.id ? ' selected' : '') + '>Keep “' + esc(dsShort(m.name)) + '”</option>'; }).join('') + '<option value="__all"' + (pk === '__all' ? ' selected' : '') + '>Keep all — they are not versions</option>') + '</select></label></div>';
  });
  return h + '</div>';
}
function dsWire(L){
  L.querySelectorAll('[data-ds-pick]').forEach(function(sel){ sel.onchange = function(){ S.dsPick = S.dsPick || {}; if (sel.value) S.dsPick[sel.getAttribute('data-ds-pick')] = sel.value; else delete S.dsPick[sel.getAttribute('data-ds-pick')]; paint(); }; });
}
function dsCount(groups){ var n = 0; arr(groups).forEach(function(g){ g.members.forEach(function(m){ if (m.status === 'archive') n++; }); }); return n; }
function dsFoot(F){
  try { var n = dsCount(S && S.ds); if (!n) return; var d = F.querySelector('[data-bs="preview"]'); var t = ' · 🗄 ' + n + ' older version' + (n === 1 ? '' : 's') + ' archived (kept on the job, off the portal)';
    if (d) d.textContent += t; else { var f = F.querySelector('.foot'); if (f) { var e = D.createElement('div'); e.className = 'mut'; e.setAttribute('data-ds', 'foot'); e.textContent = t.slice(3); f.insertBefore(e, f.firstChild); } } } catch (e) { warn(e); }
}
/* the import: the plan again over the job's files as they are now; the kept version of each group gets its record id up front */
function dsPrep(all, dups){
  var g = dsPlan(all, dups), ix = dsIndex(g), wins = {};
  S.rows.forEach(function(r){ r.dsSt = null; r.dsId = ''; });
  g.forEach(function(x){ if (x.win && /^row:/.test(x.win)) { var r = rowById(x.win.slice(4)); if (r) { r.dsId = 'zdoc_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); wins[x.sig] = r; } } });
  S.rows.forEach(function(r){ var x = ix['row:' + r.id]; if (x) r.dsSt = { status: x.m.status, g: x.g }; });
  return { groups: g, wins: wins, saved: {}, arch: {}, at: nowIso(), by: myName() };
}
function dsWinDoc(run, gr){ if (!gr.win) return ''; if (/^d:/.test(gr.win)) return gr.win.slice(2); var r = run.wins[gr.sig]; return r && run.saved[r.dsId] ? r.dsId : ''; }
function dsStamp(rec, r, ent, run){
  var C = DSC(); if (!rec) return rec;
  if (r.certPay) rec.certPayroll = true;
  if (r.std) { rec.docType = r.std.key; rec.docStd = true; }   /* patch DOCNAMES: filed from a standard name */
  if (r.scopeSubs && !r.subMoney) {   /* patch SCOPERULE */
    rec.scopeFor = 'subs'; rec.portalShare = false; rec.portalLive = false; rec.shareSubs = true; rec.hideFromCustomer = true; delete rec.internal; delete rec.portalNever; delete rec.portalLiveAt; delete rec.portalLiveBy;
    if (r.scopeSub) { rec.scopeSub = r.scopeSub; var sb = (W._crm && Array.isArray(W._crm.subs) ? W._crm.subs : []).filter(function(x){ return x && C && C.subNamed(s(x.company || x.name), [r.scopeSub]); }); if (sb.length === 1 && sb[0].id != null) rec.subOnly = String(sb[0].id); }
    rec.portalOffWhy = (r.scopeSub ? 'Names ' + r.scopeSub : 'A sub’s scope') + ' — the sub portal only, never shown to customers';
  }
  if (r.subSideMoney && !r.subMoney) { rec.subSideMoney = true; rec.portalShare = false; rec.portalLive = false; rec.hideFromCustomer = true; rec.portalOffWhy = 'Sub money paperwork — sub portal only, never shown to customers'; delete rec.portalLiveAt; delete rec.portalLiveBy; }   /* patch DOCSHARE */
  if (r.subMoney) { rec.subMoney = true; rec.portalShare = false; rec.portalLive = false; rec.internal = true; rec.portalNever = true; rec.portalOffWhy = 'Sub money paperwork — never shown to customers'; delete rec.portalLiveAt; delete rec.portalLiveBy; }
  if (r.dsId) { rec.id = r.dsId; if (run) run.saved[r.dsId] = 1; }
  var st = r.dsSt;
  if (C && st && st.status === 'archive') {
    var g = st.g, to = '', toName = '';
    if (g.win) { to = /^d:/.test(g.win) ? g.win.slice(2) : ((run && run.wins[g.sig] && run.wins[g.sig].dsId) || ''); toName = g.winName; }
    Object.assign(rec, C.archive(rec, { to: to, toName: toName, at: run ? run.at : nowIso(), by: run ? run.by : myName(), why: g.lone ? 'marked SUPERSEDED' : 'superseded' }));
    rec.archivedHow = 'ZIP import'; if (run) run.arch[r.id] = rec.id; if (ent) ent.archived = toName ? 'superseded by ' + toName : 'marked SUPERSEDED';
  }
  return rec;
}
/* after the files are saved: the job's own older versions are archived (only when the kept one is there); a kept one that was not saved
   (a duplicate, a failure) → that group's new files stay current */
async function dsFinish(run){
  var out = { archived: 0, back: 0, log: [] }; if (!run || !run.groups.length) return out;
  var C = DSC(), all = await docsNow(), ids = {}, byId = {}; all.forEach(function(d){ if (d && d.id) byId[d.id] = d; });
  var next = all.slice(), idx = {}; next.forEach(function(d, i){ if (d && d.id) idx[d.id] = i; });
  run.groups.forEach(function(g){
    if (g.all) return;
    var wid = dsWinDoc(run, g), lost = !g.lone && !wid;
    g.members.forEach(function(m){
      if (m.status !== 'archive') return;
      if (/^d:/.test(m.id)) {
        var id = m.id.slice(2), d = byId[id]; if (!d || lost || d.docArchived === true || dsDocSigned(d)) return;
        next[idx[id]] = Object.assign(C.archive(d, { to: wid, toName: g.winName, at: run.at, by: run.by, why: 'superseded' }), { archivedHow: 'ZIP import' }); ids[id] = 1; out.archived++;
      } else {
        var r = rowById(m.id.slice(4)); if (!r) return;
        var nd = byId[run.arch[r.id]];
        if (!nd || nd.docArchived !== true) return;
        if (lost) { next[idx[nd.id]] = C.restore(nd, { at: run.at, by: run.by }); ids[nd.id] = 1; out.back++; } else out.archived++;
      }
    });
    out.log.push({ pid: g.pid, label: g.label, kept: g.winName, keptId: wid, said: C.say(g), archived: g.members.filter(function(m){ return m.status === 'archive'; }).map(function(m){ return m.name; }), lost: lost });
  });
  if (Object.keys(ids).length) await rcSave(next, ids);
  return out;
}
function dsDone(o){
  if (!o || (!o.archived && !o.back)) return '';
  return '<div class="bssum" data-ds="done">🗄 ' + o.archived + ' older version' + (o.archived === 1 ? '' : 's') + ' archived — kept in the job’s files (Files & Docs → 🗄 Show archived), off the customer’s portal, never deleted.' + (o.back ? '<br>' + o.back + ' file' + (o.back === 1 ? '' : 's') + ' kept as current: the version to keep was not saved.' : '') + '</div>';
}
/* the job's Files & Docs: 🗄 Archived versions — Show archived / ↩ Restore (admins, the office, PMs) */
var DSA = { pid: '', open: false, sig: '' };
function dsCss(){
  if (D.getElementById('gcds-css')) return;
  var cs = D.createElement('style'); cs.id = 'gcds-css';
  cs.textContent = '.gczi .dsbox{border:1px solid #fde68a;background:#fffbeb;border-radius:12px;padding:10px 12px;margin:10px 0;font-size:13.5px;color:#1f2937}.gczi .dsg{border-top:1px solid #fde68a;padding:8px 0 4px;margin-top:8px}.gczi .dsl{font-weight:700;overflow-wrap:anywhere}.gczi .dsg ul{margin:4px 0;padding-left:18px}.gczi .dsg li{margin:3px 0;overflow-wrap:anywhere}.gczi .dsk{display:flex;gap:6px;align-items:center;flex-wrap:wrap;font-weight:600}.gczi .dsk select{flex:1 1 220px}' +
    '.gczi .tag.ds{font-weight:600}.gczi .tag.ds.arch{background:#f1f5f9;color:#475569}.gczi .tag.ds.win{background:#dcfce7;color:#166534}.gczi .tag.ds.kept,.gczi .tag.ds.sg{background:#dcfce7;color:#166534}.gczi .tag.ds.beside{background:#fef3c7;color:#92400e}.gczi .tag.ds.sp{background:#fee2e2;color:#991b1b}.gczi .tag.ds.on{background:#e0f2fe;color:#075985}.gczi .why.cp{color:#166534}' +
    '#gcds-arch{margin:0 0 10px;font:13px Inter,Arial,sans-serif;color:#1f2937}#gcds-arch .mut{color:#64748b}#gcds-arch .dsab{border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:6px 10px;font:700 13px Inter,Arial,sans-serif;min-height:36px;cursor:pointer;color:#0f172a}#gcds-arch .dsar{display:flex;gap:8px;align-items:flex-start;border-top:1px solid #e2e8f0;padding:6px 0}#gcds-arch .dsat{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}#gcds-arch .dsat small{display:block;color:#64748b}#gcds-arch .dsrs{border:1px solid #cbd5e1;background:#f8fafc;border-radius:8px;padding:4px 10px;min-height:34px;font:600 13px Inter,Arial,sans-serif;cursor:pointer;color:#0f172a}';
  D.head.appendChild(cs);
}
function dsArchList(pid){ return arr(crm().projectDocs || W._gcProjectDocs).filter(function(d){ return d && String(d.pid) === String(pid) && d.docArchived === true && d.deleted !== true; }); }
function dsArchDraw(host, pid){
  var C = DSC(), L = dsArchList(pid);
  var h = '<div class="pdh" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><button type="button" class="dsab" data-dsa-toggle aria-expanded="' + (DSA.open ? 'true' : 'false') + '">' + (DSA.open ? '▾ Hide archived' : '▸ Show archived') + ' (' + L.length + ')</button><span class="mut">🗄 older versions — kept, off the customer’s portal</span></div>';
  if (DSA.open) {
    if (!L.length) h += '<div class="mut" style="padding:6px 0">No archived versions on this job.</div>';
    L.forEach(function(d){ h += '<div class="dsar" data-dsa-id="' + esc(d.id) + '"><div class="dsat"><b>' + (W.GCOpen ? W.GCOpen.link(d, s(d.name)) : esc(d.name)) /* patch OPENPDF */ + '</b><small>' + esc(C ? C.archLine(d) : '🗄 Archived') + (d.archivedBy ? ' · by ' + esc(d.archivedBy) : '') + '</small></div><button type="button" class="dsrs" data-dsa-restore="' + esc(d.id) + '">↩ Restore</button></div>'; });
  }
  host.innerHTML = h;
}
function dsRestore(id){
  var C = DSC(); if (!C || !canImport()) return Promise.resolve(0);
  return docsNow().then(function(all){
    var ids = {}, at = nowIso(), next = all.map(function(d){ if (!d || d.id !== id) return d; ids[d.id] = 1; return C.restore(d, { at: at, by: myName() }); });
    return rcSave(next, ids);
  }).then(function(n){ toast(n ? '↩ Restored — it is a current paper again (back on the portal if it was shared).' : 'Nothing to restore.'); DSA.sig = ''; dsPaint(); return n; });
}
function dsPaint(){
  try {
    var host = D.getElementById('gcds-arch'), j = W._gcOpenProject && W._gcOpenProject.id ? proj(W._gcOpenProject.id) : null, tab = '';
    try { tab = sessionStorage.getItem('grayco_subtab') || ''; } catch (e) {}
    var b = [].slice.call(D.querySelectorAll('main button')).filter(function(x){ return /^Files & Docs \(/.test(s(x.textContent)); })[0], st = b ? b.parentElement : null;
    if (!st || !j || tab !== 'projfiles' || D.hidden || !canImport() || !DSC()) { if (host) host.remove(); return; }
    var L = dsArchList(j.id);
    if (!L.length && !DSA.open) { if (host) host.remove(); return; }
    if (DSA.pid !== String(j.id)) { DSA = { pid: String(j.id), open: false, sig: '' }; }
    dsCss();
    if (!host) {
      host = D.createElement('div'); host.id = 'gcds-arch'; host.setAttribute('data-gc-keep', '1');
      host.addEventListener('click', function(e){
        var t = e.target.closest ? e.target : null; if (!t) return;
        if (t.closest('[data-dsa-toggle]')) { DSA.open = !DSA.open; DSA.sig = ''; dsPaint(); }
        else if (t.closest('[data-dsa-restore]')) { var bt = t.closest('[data-dsa-restore]'); bt.disabled = true; dsRestore(bt.getAttribute('data-dsa-restore')); }
      });
    }
    var n = st.nextElementSibling, after = st; while (n && n !== host && n.getAttribute && n.getAttribute('data-gc-keep') === '1') { after = n; n = n.nextElementSibling; }
    if (n !== host) after.parentElement.insertBefore(host, after.nextSibling);
    var sig = j.id + '|' + DSA.open + '|' + L.map(function(d){ return d.id + ':' + s(d.archivedAt); }).join(',');
    if (sig !== DSA.sig || !host.firstChild) { DSA.sig = sig; dsArchDraw(host, j.id); }
  } catch (e) { warn(e); }
}
/*DOCSUPER-END*/

/*DOCSHARE*/
/* ── patch DOCSHARE: who sees each file — 🔒 CRM only / 👁 Show on portal / 📣 Portal + let the customer know (window._gcDocShare).
   A file the rules allow starts 👁 (the owner: "most will be on portal"); a blocked one is 🔒 only, with the reason; a file that reads
   as sub / internal paperwork starts 🔒 (a person may still pick 👁 — the old "⚠ you turned it on"). Never 📣 by default.
   📣: on Import, for each job ONE message listing its files (✉️ / 📱 as picked at the foot) goes to ✅ Approvals. ── */
function DSH(){ return W._gcDocShare || null; }
function dshRow(r){
  var X = DSH(); r.shareWhy = X ? X.block({ name: r.name, path: r.path, cat: r.cat, portalRule: r.portalRule, subMoney: r.subMoney }) : '';
  r.share = r.shareWhy || (r.portalWhy && !r.certPay) ? 'crm' : 'portal';
  r.portal = r.share !== 'crm';
}
function dshTw(r){ var X = DSH(); return X ? X.tellWhy(r.pid) : 'not ready'; }
function dshPick(r){ var X = DSH(); if (!X) return 'Show in the customer’s portal'; if (!r.share) r.share = r.portal ? 'portal' : 'crm'; if (r.share !== 'crm' && !r.portal) r.share = 'crm'; if (r.share === 'crm' && r.portal) r.share = 'portal'; if (r.share === 'tell' && dshTw(r)) r.share = 'portal'; return X.pickHtml(r.id, r.share, r.shareWhy || '', dshTw(r), !!(r.portalWhy || r.subMoney || r.portalNote)); }   /* the dialog's own reason line already says why */
function dshTellPids(){ var o = {}; S.rows.forEach(function(r){ if (r.share === 'tell' && r.portal && r.pid && !/^__/.test(r.pid)) o[r.pid] = 1; }); return Object.keys(o); }
function dshAllHtml(){ var X = DSH(); if (!X) return ''; if (S.dshAll == null) S.dshAll = X.lastAll(); return X.allHtml(S.dshAll); }
function dshSetAll(v){
  S.dshAll = v; var X = DSH(); if (X) X.remember(v);
  S.rows.forEach(function(r){ if (r.status === 'big' || r.pid === '__co' || r.pid === '__skip') return; if (r.shareWhy) { r.share = 'crm'; r.portal = false; return; } r.share = v === 'tell' && dshTw(r) ? 'portal' : v; r.portal = r.share !== 'crm'; });
}
function dshFoot(F){
  var X = DSH(), pids = dshTellPids(), foot = F.querySelector('.foot'); if (!X || !foot || !pids.length) return;
  if (!S.dshHow) S.dshHow = X.howDefault(pids);
  var n = S.rows.filter(function(r){ return r.share === 'tell' && r.portal && r.pid && !/^__/.test(r.pid); }).length;
  var w = D.createElement('div'); w.style.cssText = 'flex:1 1 100%'; w.innerHTML = X.howHtml(S.dshHow, pids).replace('<b>📣 Let the customer know by:</b>', '<b>📣 ' + n + ' file' + (n === 1 ? '' : 's') + ' — let the customer know by:</b>');
  foot.insertBefore(w, foot.firstChild);
  w.addEventListener('change', function(e){ if (e.target.matches && e.target.matches('[data-gcsh-hw]')) { S.dshHow = X.readHow(w, S.dshHow); X.rememberHow(S.dshHow); } });
}
function dshWire(L){
  if (L.__dsh) return; L.__dsh = true;
  L.addEventListener('click', function(e){
    if (!S || S.busy) return;
    var a = e.target.closest && e.target.closest('[data-gcsh-allv]'); if (a) { dshSetAll(a.getAttribute('data-gcsh-allv')); paint(); return; }
    var b = e.target.closest && e.target.closest('[data-gcsh-v]'); if (!b || b.disabled) return;
    var pk = b.closest('[data-gcsh-pick]'), r = pk && rowById(pk.getAttribute('data-gcsh-pick')); if (!r) return;
    e.preventDefault();
    r.share = b.getAttribute('data-gcsh-v'); r.portal = r.share !== 'crm'; paint();
  });
}
var DSH_T = null;
function dshStamp(rec, r, by){
  rec.docShare = rec.portalShare === true ? (r.share === 'tell' ? 'tell' : 'portal') : 'crm'; rec.docShareAt = rec.uploadedAt; rec.docShareBy = by;
  if (rec.docShare === 'tell') { DSH_T = DSH_T || {}; (DSH_T[rec.pid] = DSH_T[rec.pid] || []).push(rec.id); }
}
async function dshSend(bid, prog){
  var X = DSH(), T = DSH_T, out = []; DSH_T = null; if (!X || !T) return out;
  var all = await docsNow(), by = {}; all.forEach(function(d){ if (d && d.id) by[d.id] = d; });
  for (var pid in T) {
    var files = T[pid].map(function(id){ return by[id]; }).filter(function(d){ return d && d.portalShare === true && d.docArchived !== true; }).map(function(d){ return { id: d.id, name: d.name }; });
    if (!files.length) continue;
    var h = X.howFor(pid, S.dshHow || X.lastHow());
    if (!h.email && !h.text) { out.push({ pid: pid, n: files.length, r: { ok: false, error: (S.dshHow && S.dshHow.text && !S.dshHow.email ? 'no cell on file' : S.dshHow && S.dshHow.email && !S.dshHow.text ? 'no e-mail on file' : 'no e-mail or cell picked / on file') + '.' } }); continue; }
    if (prog) prog.textContent = '📣 Asking ✅ Approvals to tell the customer of ' + (proj(pid) ? s(proj(pid).name) : 'the job') + '…';
    var r = await X.notify(pid, files, h, bid + '_' + String(pid).replace(/[^A-Za-z0-9]/g, '').slice(0, 14));
    out.push({ pid: pid, n: files.length, r: r });
  }
  return out;
}
function dshDone(out){ var X = DSH(); if (!X || !out || !out.length) return ''; return '<div class="sum" data-gcsh-done>' + out.map(function(o){ return esc(X.sayResult(o.pid, o.r, o.n)); }).join('<br>') + '</div>'; }
/* the job's Files & Docs "📎 Upload Files": this dialog, on that job, the file picker open */
function dshOpenFor(pid, pick){
  open(); if (!S) return;
  var sel = D.querySelector('#gczi-ov [data-zi="mode"]');
  if (sel && proj(pid)) { sel.value = String(pid); S.mode = String(pid); applyMode(); }
  if (pick) { var inp = D.querySelector('#gczi-ov [data-zi-in="files"]'); if (inp) { try { inp.click(); } catch (e) {} } }
}
/*DOCSHARE-END*/

/* ── the sheet ── */
var S = null;   /* { rows: [...], mode, zips, busy, done } */
function css(){
  if (D.getElementById('gczi-css')) return;
  var st = D.createElement('style'); st.id = 'gczi-css';
  st.textContent = '.gczi-ov{position:fixed;inset:0;z-index:100060;background:rgba(15,23,42,.35);display:flex;justify-content:center;align-items:flex-start;padding:24px 16px;overflow:auto;font-family:Inter,-apple-system,Segoe UI,Arial,sans-serif;box-sizing:border-box}' +
    '.gczi{background:#fff;color:#1f2937;border-radius:14px;width:100%;max-width:1000px;box-shadow:0 16px 48px rgba(15,23,42,.22);padding:18px;box-sizing:border-box;min-width:0}' +
    '.gczi *{box-sizing:border-box}.gczi h2{margin:0;font-size:18px;color:#0f172a}.gczi .mut{color:#64748b;font-size:12.5px}' +
    '.gczi .hd{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:6px}' +
    '.gczi .x{border:1px solid #d6dbe3;background:#fff;border-radius:8px;padding:6px 12px;cursor:pointer;font:600 13px inherit;color:#334155}' +
    '.gczi .pick{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}' +
    '.gczi .btn{display:inline-flex;align-items:center;gap:6px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;border-radius:10px;padding:9px 14px;font:600 14px Inter,Arial,sans-serif;cursor:pointer;min-height:42px}' +
    '.gczi .btn.go{background:#16a34a;border-color:#15803d;color:#fff}.gczi .btn[disabled]{opacity:.5;cursor:default}' +
    '.gczi select,.gczi input[type=text]{font:14px Inter,Arial,sans-serif;border:1px solid #cbd5e1;border-radius:8px;padding:7px 8px;background:#fff;color:#0f172a;max-width:100%;min-width:0}' +
    '.gczi .jobsel{width:100%;font-weight:600;min-height:42px}' +
    '.gczi .grp{border:1px solid #e2e8f0;border-radius:12px;margin:10px 0;overflow:hidden}' +
    '.gczi .gh{background:#f1f5f9;padding:8px 10px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}.gczi .gh b{flex:1 1 200px;min-width:0;overflow-wrap:anywhere;font-size:13.5px}' +
    '.gczi .gh select{flex:1 1 260px}' +
    '.gczi .row{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;padding:8px 10px;border-top:1px solid #eef2f7}' +
    '.gczi .fn{flex:1 1 220px;min-width:0;overflow-wrap:anywhere;font-size:13.5px}.gczi .fn small{display:block;color:#64748b;font-size:11.5px}' +
    '.gczi .row .rj{flex:1 1 240px}.gczi .row .rc{flex:0 1 150px}' +
    '.gczi .pt{display:flex;align-items:center;gap:6px;font-size:12.5px;flex:1 1 200px;min-width:0}.gczi .pt input{width:20px;height:20px;accent-color:#16a34a;flex:none}' +
    '.gczi .pt .why{color:#b45309;font-size:11.5px}' +
    '.gczi .tag.bs{background:#f1f5f9;color:#334155;font-weight:600}.gczi .bssum{background:#f0fdf4;border:1px solid #bbf7d0;color:#14532d;border-radius:10px;padding:10px 12px;font-size:13.5px;margin:10px 0}.gczi .tag{display:inline-block;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:700}.gczi .tag.ok{background:#dcfce7;color:#166534}.gczi .tag.q{background:#fef3c7;color:#92400e}.gczi .tag.dup{background:#e0e7ff;color:#3730a3}.gczi .tag.skip{background:#f1f5f9;color:#475569}' +
    '.gczi .bar{height:10px;background:#e2e8f0;border-radius:999px;overflow:hidden;margin:8px 0}.gczi .bar i{display:block;height:100%;background:#16a34a;width:0;transition:width .2s}' +
    '.gczi .sum{background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;font-size:13.5px;margin:10px 0}' +
    '.gczi .foot{position:sticky;bottom:-24px;background:#fff;border-top:1px solid #e2e8f0;padding:10px 0 4px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}' +
    '.gczi .sch{margin:0 10px 8px 10px;padding:8px 10px;border:1px dashed #93c5fd;background:#eff6ff;border-radius:10px;display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;font-size:13px}.gczi .sch details{flex:1 1 100%;min-width:0}.gczi .sch summary{cursor:pointer;color:#1d4ed8;font-size:12.5px}' +
    '.gczi .schl{max-height:260px;overflow:auto;margin-top:6px}.gczi .si{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;padding:3px 0;border-top:1px solid #dbeafe;font-size:12.5px}.gczi .si input{width:18px;height:18px;flex:none}.gczi .si .st{flex:1 1 160px;min-width:0;overflow-wrap:anywhere}.gczi .si .sd{color:#475569;white-space:nowrap}' +
    '@media (max-width:640px){.gczi-ov{padding:0}.gczi{border-radius:0;min-height:100%;padding:14px 12px}.gczi .row .rc{flex:1 1 140px}}';
  D.head.appendChild(st);
}
function toast(m){ try { var t = D.createElement('div'); t.textContent = m; t.setAttribute('data-gc-keep', '1'); t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#fff;color:#1f2937;border:1px solid #d6dbe3;box-shadow:0 8px 24px rgba(15,23,42,.16);padding:10px 18px;border-radius:10px;z-index:100070;font:600 14px Inter,Arial,sans-serif;max-width:92vw'; D.body.appendChild(t); later(function(){ t.remove(); }, 4200); } catch (e) {} }
function shell(id, title){
  css();
  var old = D.getElementById(id); if (old) old.remove();
  var ov = D.createElement('div'); ov.id = id; ov.className = 'gczi-ov'; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('data-gc-noac', '1'); ov.setAttribute('data-gcnav-ignore', '1');
  ov.innerHTML = '<div class="gczi" role="dialog" aria-label="' + esc(title) + '"><div class="hd"><h2>' + esc(title) + '</h2><button type="button" class="x" data-zi="close">✕ Close</button></div><div data-zi-body></div></div>';
  D.body.appendChild(ov);
  ov.addEventListener('click', function(e){ var c = e.target.closest && e.target.closest('[data-zi="close"]'); if (c) { if (S && S.busy) { toast('Still importing — wait for it to finish.'); return; } ov.remove(); } });
  return ov.querySelector('[data-zi-body]');
}
function jobOpts(sel, extra){
  return (extra || '') + jobsSorted().map(function(p){ return '<option value="' + esc(p.id) + '"' + (String(sel) === String(p.id) ? ' selected' : '') + '>' + esc(jobLabel(p)) + '</option>'; }).join('');
}
function rowOpts(sel){
  return jobOpts(sel, '<option value=""' + (!sel ? ' selected' : '') + '>❓ Needs a job — the office picks it</option><option value="__skip"' + (sel === '__skip' ? ' selected' : '') + '>🚫 Leave this file out</option>' + coOpt(sel));   /* patch CODOCS */
}
function open(){
  if (!canImport()) { toast('Importing ZIPs is for admins, the office and PMs.'); return; }
  S = { rows: [], mode: 'auto', zips: [], busy: false, done: null };
  var body = shell('gczi-ov', '📦 Import ZIP of job files');
  body.innerHTML = '<div class="mut">Pick one or more ZIP files (or plain files, or a whole folder). Nothing is saved until you press Import. A folder per address / PO works best.</div>' +
    '<div class="pick"><label class="btn">📦 Choose ZIP or files<input type="file" multiple data-zi-in="files" style="display:none"></label>' +
    '<label class="btn">📁 Choose a folder<input type="file" multiple webkitdirectory directory data-zi-in="dir" style="display:none"></label></div>' +
    '<label style="display:block;font-weight:700;font-size:13px;margin:6px 0 4px">Where do the files go?</label>' +
    '<select class="jobsel" data-zi="mode">' + jobOpts('', '<option value="auto" selected>🔎 Read each file and place it (automatic)</option>' + coOpt('', true)) + '</select>' +
    '<div data-zi="msg" class="mut" style="margin-top:8px"></div><div data-zi="list"></div><div data-zi="foot"></div>';
  body.querySelector('[data-zi="mode"]').onchange = function(){ S.mode = this.value; applyMode(); paint(); };
  Array.prototype.forEach.call(body.querySelectorAll('[data-zi-in]'), function(inp){
    inp.onchange = function(){ var fl = Array.prototype.slice.call(this.files || []); this.value = ''; addInputs(fl); };
  });
  refresh(true);
}
function msg(t){ var m = D.querySelector('#gczi-ov [data-zi="msg"]'); if (m) m.textContent = t; }
var JUNK = /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db|desktop\.ini)(\/|$)|(^|\/)\._/i;
/* patch DOCNAMES (owner 12/11): a standard name (docname-core.js) is read EXACTLY before any guessing — PO → the job, the type → the
   category and the portal rule (customer / our money paper / sub portal only / never the customer / CRM only), the sub, SIGNED, the
   date; "Company - …" → 🏢 Company documents under its category. A folder that says "not for any portal" still wins. */
function DNC(){ return W.GCDocName && typeof W.GCDocName.parse === 'function' ? W.GCDocName : null; }
function dnRow(r){
  var X = DNC(), p = null; if (!X) return; try { p = X.parse(r.name); } catch (e) { p = null; } if (!p) return;
  var fr = r.portalRule, hard = fr === 'never' || fr === 'readme';
  r.std = p; r.stdHow = X.say(p); r.cat = pick(p.cat);
  if (p.rule === 'customer') { if (!hard && fr !== 'subs') { r.portal = true; r.portalWhy = ''; r.portalNote = ''; } }
  else if (p.rule === 'custmoney') { if (fr !== 'owner') { r.portal = false; r.portalWhy = 'our money paper (' + p.type + ') — CRM only until you share it'; } r.portalNote = ''; }
  else if (p.rule === 'never') { r.portal = false; r.portalWhy = p.type + ' paperwork'; r.portalNote = ''; if (p.money === 'submoney' && fr !== 'subs') r.subMoney = true; }
  else if (p.rule === 'crm') { r.portal = false; r.portalWhy = 'CRM only (' + p.type + (p.variant ? ' - ' + p.variant : '') + ') — tick to share it'; r.portalNote = ''; }
  if (r.size > MAX_FILE) return;
  if (p.company) { if (coOK()) { r.coSeen = true; r.coCat = p.libCat || 'other'; r.coWhy = r.stdHow; r.auto = { pid: '__co', how: 'company document — ' + r.stdHow, coCat: r.coCat }; } return; }
  var hit = null; try { hit = X.findJob(p, projects()); } catch (e) { hit = null; }
  if (hit) r.auto = { pid: String(hit.id), how: r.stdHow + ' → ' + (poOf(hit) ? 'PO ' + poOf(hit) : s(hit.name)) };
}
/* after the 🔒 / 👁 choice: our money papers and CRM-only papers are not "never shown to customers" — the reason moves to the note */
function dnShare(r){ if (r.std && !r.portal && (r.std.rule === 'custmoney' || r.std.rule === 'crm') && r.portalWhy && !r.subMoney) { r.portalNote = r.portalWhy; r.portalWhy = ''; } }
function dnAfter(){ if (!S) return; S.rows.forEach(function(r){ if (r.std && !r.catHand) r.cat = pick(r.std.cat); }); }
function addRow(o){
  if (JUNK.test(o.path) || !o.name) return;
  var dsM = dsMoney(o), dsSc = dsM ? '' : dsScope(o).k, why = dsM === 'certpay' ? '' : dsM === 'submoney' ? 'sub money paperwork' : dsSc === 'custscope' ? internalWhy(dsUnscope(o.path)) : internalWhy(o.path);   /* patch SCOPERULE: a scope that names no sub is a customer paper */   /* patch DOCSUPER: certified payroll may go to the customer; sub money never */
  var r = { id: 'r' + S.rows.length, path: o.path, folder: o.path.split('/').slice(0, -1).join('/') || '(top level)', name: o.name, size: o.size, type: o.type || '', get: o.get, zipName: o.zipName || '', mtime: +o.mtime || 0,
    cat: isPhoto(o.name, o.type) ? 'Other' : guessCat(o.path, o.type), portal: !why && custOk(o.path), portalWhy: why, portalNote: (!why && !custOk(o.path)) ? 'not clearly customer paperwork — tick to share it' : '', auto: null, pid: '', status: '' };   /* PORTALSTRICT */
  applyFolder(r);   /* patch PORTALFIX: the folder's instruction */
  dsRowMoney(r, dsM);   /* patch DOCSUPER (after the folder: "not for any portal" still wins) */
  dnRow(r);   /* patch DOCNAMES: the standard name first (job, category, portal rule) */
  dshRow(r);   /* patch DOCSHARE: 🔒 / 👁 (never 📣 by default) */
  dnShare(r);   /* patch DOCNAMES */
  if (r.size > MAX_FILE) r.status = 'big';
  S.rows.push(r);
}
async function addInputs(files){
  if (!files.length || !S) return;
  msg('Reading ' + files.length + ' file' + (files.length > 1 ? 's' : '') + '…');
  for (var i = 0; i < files.length; i++) {
    var f = files[i];
    if (/\.zip$/i.test(f.name)) {
      try {
        var JSZ = await loadZip();
        var z = await JSZ.loadAsync(await f.arrayBuffer());
        S.zips.push(f.name);
        Object.keys(z.files).forEach(function(n){
          var e = z.files[n]; if (!e || e.dir) return;
          var nm = n.split('/').pop();
          var size = (e._data && e._data.uncompressedSize) || 0;
          addRow({ path: n, name: nm, size: size, zipName: f.name, mtime: e.date ? +e.date : 0, get: function(){ return e.async('blob'); } });
        });
      } catch (e) { msg('Could not open “' + f.name + '”: ' + (e && e.message || e)); warn(e); }
    } else {
      addRow({ path: s(f.webkitRelativePath) || f.name, name: f.name, size: f.size, type: f.type, mtime: f.lastModified || 0, get: (function(ff){ return function(){ return Promise.resolve(ff); }; })(f) });
    }
  }
  await autoPlace();
  await detectScheds();   /* patch ZIPSCHED */
  try { await bsAfter(); } catch (e) { warn(e); }   /* patch BULKSIGN */
  try { dsAfter(); } catch (e) { warn(e); }   /* patch DOCSUPER */
  try { dnAfter(); } catch (e) { warn(e); }   /* patch DOCNAMES: the standard name's category stays */
  applyMode(); paint();
}
/* sizes of ZIP entries are known only once read — read the ones without one when the time comes */
async function autoPlace(){
  var pdfs = [];
  S.rows.forEach(function(r){
    if (r.auto) return;
    var a = placeByPath(r.path, r.zipName);
    r.auto = a;
    if (!a.pid && /\.pdf$/i.test(r.name) && r.size < 20 * 1048576) pdfs.push(r);
  });
  if (pdfs.length && typeof W._gcPdfText === 'function') {
    var n = 0;
    for (var i = 0; i < pdfs.length && i < 80; i++) {
      var r = pdfs[i];
      try {
        msg('Reading the first pages of ' + r.name + '…');
        var b = await r.get(); if (!r.size) r.size = b.size;
        var by = new Uint8Array(await b.slice(0, 3 * 1048576).arrayBuffer());
        var tx = await W._gcPdfText(by); r._tx = s(tx).slice(0, 20000); r.bsTx = r._tx;   /* patch CODOCS: the company reader looks too · patch BULKSIGN: the classifier too */
        var m = zmText(tx, r.auto && r.auto.amb ? r.auto.amb.cands : null);   /* patch ZIPMATCH: PO, address, job name, customer, city */
        if (m.pid) { r.auto = { pid: m.pid, how: 'text inside the PDF (' + m.why + ')' }; n++; }
        else if (m.cands && m.cands.length) r.auto = m.keep && r.auto && r.auto.amb ? { amb: { cands: m.cands, at: r.auto.amb.at } } : { amb: { cands: m.cands, at: 'text inside the PDF' } };
      } catch (e) { warn(e); }
    }
  }
  coSuggest();   /* patch CODOCS */
  msg('');
}
function applyMode(){
  S.rows.forEach(function(r){
    if (r.status === 'big') { r.pid = '__skip'; return; }
    r.pid = S.mode === 'auto' ? ((r.auto && r.auto.pid) || '') : S.mode;
  });
}
/* ── patch CODOCS (owner 12/3: "some of these are company documents overhead etc certifications"): 🏢 Company documents (not a job)
   — admins + the office (the server checks the role). A company row: the company categories, no portal box; Import files it in
   📁 Company documents (window._gcCompanyLib), never on a job, never in ✅ Approvals' needs-a-job card. ── */
function coLib(){ var L = W._gcCompanyLib; return L && typeof L.addFile === 'function' && typeof L.guess === 'function' ? L : null; }
function coOK(){ return !!coLib() && officeOrAdmin(); }
function coOpt(sel, all){ return coOK() ? '<option value="__co"' + (sel === '__co' ? ' selected' : '') + '>' + (all ? '🏢 All to company documents (not a job)' : '🏢 Company documents (not a job)') + '</option>' : ''; }
function coSuggest(){
  var L = coLib(); if (!L || !S) return;
  S.rows.forEach(function(r){
    if (r.coSeen) return; r.coSeen = true;
    var g = null; try { g = L.guess(r.path, r._tx); } catch (e) { warn(e); } r._tx = '';
    r.coCat = g ? g.cat : 'other'; r.coWhy = g ? g.why : '';
    /* only when no job PO / address / name matched (a tie between jobs is still a job question) */
    if (g && coOK() && r.auto && !r.auto.pid && !r.auto.amb && r.status !== 'big') r.auto = { pid: '__co', how: 'company document — ' + g.why, coCat: g.cat };
  });
}
function coCss(){
  if (D.getElementById('gczi-co-css')) return;
  var st = D.createElement('style'); st.id = 'gczi-co-css';
  st.textContent = '.gczi .tag.co{background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0}.gczi .co-note{flex:1 1 100%;color:#065f46;font-size:12px}';
  D.head.appendChild(st);
}
function coDecorate(L){
  if (!S) return; coCss();
  var cats = coLib() ? coLib().cats() : [];
  S.rows.forEach(function(r){
    if (r.pid !== '__co') return;
    var row = L.querySelector('[data-zi-row="' + r.id + '"]'); if (!row) return;
    if (!r.coCat) { var g = null; try { g = coLib() && coLib().guess(r.path); } catch (e) {} r.coCat = g ? g.cat : 'other'; }
    var pt = row.querySelector('[data-zi-portal]'), lb = pt && pt.closest('label'); if (lb) lb.remove();
    var cs = row.querySelector('[data-zi-cat]');
    if (cs) {
      cs.removeAttribute('data-zi-cat'); cs.setAttribute('data-zi-cocat', r.id); cs.setAttribute('aria-label', 'Company documents category');
      cs.innerHTML = cats.map(function(c){ return '<option value="' + esc(c.key) + '"' + (c.key === r.coCat ? ' selected' : '') + '>' + esc(c.label) + '</option>'; }).join('');
      cs.onchange = function(){ r.coCat = cs.value; };
    }
    if (!row.querySelector('.co-note')) { var nt = D.createElement('span'); nt.className = 'co-note'; nt.textContent = '🏢 Company documents — staff only, not on a job, never in a customer or sub portal'; row.appendChild(nt); }
  });
}
async function coFile(r, blob, i, have){
  var L = coLib(); if (!L) throw new Error('Company documents are not ready — reload the page');
  var cat = r.coCat || 'other', key = low(r.name);
  if (have[key]) return { id: 'f' + i, name: r.name, path: r.path, size: r.size, company: cat, skipped: 'already in company documents', updatedAt: nowIso() };
  if (blob.size > MAX_FILE) throw new Error('over 50 MB');
  var file = blob instanceof File && blob.name === r.name ? blob : new File([blob], r.name, { type: r.type || blob.type || '' });
  var j = await L.addFile(file, { cat: cat, from: 'zip-import' });
  have[key] = 1; if (S && !S.coFolder) S.coFolder = j.folder;   /* 🏢 Open Company documents → the first file's folder */
  return { id: 'f' + i, name: r.name, path: r.path, size: r.size, type: file.type || '', company: cat, companyFolder: j.folder, companyDocId: s(j.doc && j.doc.id),
    how: r.auto && r.auto.pid === '__co' ? r.auto.how : 'picked in the preview', updatedAt: nowIso() };
}
/* ✅ Approvals → 📥 Place: a file that is GrayCo's own paper → Company documents */
function placeCo(b, fid){
  var f = arr(b.files).filter(function(x){ return x.id === fid; })[0], L = coLib();
  if (!f || f.pid || f.company || !L) return Promise.resolve(false);
  var g = null; try { g = L.guess(f.path || f.name); } catch (e) {}
  var cat = g ? g.cat : 'other';
  return L.addRef({ ref: f.ref, name: f.name, type: f.type, cat: cat, from: 'zip-import' }).then(function(j){
    f.company = cat; f.companyFolder = j.folder; f.companyDocId = s(j.doc && j.doc.id); f.placedAt = nowIso(); f.placedBy = myName(); f.placedFrom = 'approvals'; f.updatedAt = nowIso();
    toast('🏢 ' + f.name + ' → Company documents › ' + j.label);
    return saveBatch(b);
  }, function(e){ toast(e && e.message || 'Could not file it in Company documents.'); return false; });
}
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest ? e.target.closest('#gczi-ov [data-zi="codocs"]') : null; if (!b) return;
  var L = W._gcCompanyLib; if (!L || !L.open) return;
  var f = (S && S.coFolder) || 'certs'; var o = D.getElementById('gczi-ov'); if (o && !(S && S.busy)) o.remove(); L.open(f);
});
function rowHow(r){
  if (r.pid === '__co') return '<span class="tag co">🏢 ' + (S.mode === 'auto' && r.auto && r.auto.pid === '__co' ? esc(r.auto.how) : 'company document — not a job') + '</span>';   /* patch CODOCS */
  if (r.status === 'big') return '<span class="tag skip">over 50 MB — use 🔗 Add a link</span>';
  if (r.pid === '__skip') return '<span class="tag skip">left out</span>';
  if (r.pid && S.dups && S.dups[dupKey(r.pid, r.name, r.size)]) return '<span class="tag dup">already on this job — skipped</span>';
  if (!r.pid) return '<span class="tag q">❓ needs a job' + (r.auto && r.auto.amb ? ' — ' + r.auto.amb.cands.length + ' jobs match the ' + esc(r.auto.amb.at) + ' — pick one' : ' — no PO / address / job name found') + '</span>' + zmPicks(r);   /* patch ZIPMATCH */
  if (r.zmPicked && S.mode === 'auto' && r.auto && r.auto.amb && r.auto.amb.cands.indexOf(r.pid) >= 0) return '<span class="tag ok">picked from the jobs that match</span>';
  if (S.mode !== 'auto') return '<span class="tag ok">picked</span>';
  if (r.auto && r.auto.pid === r.pid) return '<span class="tag ok">🔎 ' + esc(r.auto.how) + '</span>';
  return '<span class="tag ok">changed by you</span>';
}
function counts(){
  var c = { go: 0, q: 0, skip: 0, dup: 0, co: 0 };
  S.rows.forEach(function(r){ if (r.pid === '__skip') c.skip++; else if (r.pid === '__co') c.co++; else if (!r.pid) c.q++; else if (S.dups && S.dups[dupKey(r.pid, r.name, r.size)]) c.dup++; else c.go++; });
  return c;
}
function paint(){
  var ov = D.getElementById('gczi-ov'); if (!ov || !S) return;
  var L = ov.querySelector('[data-zi="list"]'), F = ov.querySelector('[data-zi="foot"]');
  if (S.done) { L.innerHTML = S.done; F.innerHTML = '<div class="foot"><button type="button" class="btn" data-zi="again">📦 Import more</button><button type="button" class="btn" data-zi="close">Close</button></div>'; F.querySelector('[data-zi="again"]').onclick = open; return; }
  if (!S.rows.length) { L.innerHTML = ''; F.innerHTML = ''; return; }
  if (!S.dups && !S.dupsLoading) { S.dupsLoading = true; loadDups(); }   /* the duplicate check reads the job files once */
  var groups = [], gi = {};
  S.rows.forEach(function(r){ var k = (r.zipName ? r.zipName + ' › ' : '') + r.folder; if (!(k in gi)) { gi[k] = groups.length; groups.push({ k: k, rows: [] }); } groups[gi[k]].rows.push(r); });
  var h = ''; try { h = dsHtml(); } catch (e) { warn(e); }   /* patch DOCSUPER: the version groups first */
  try { h = dshAllHtml() + h; } catch (e) { warn(e); }   /* patch DOCSHARE: Set all files */
  groups.forEach(function(g, x){
    var same = g.rows.every(function(r){ return r.pid === g.rows[0].pid; }), gsel = same ? g.rows[0].pid : '__mixed';
    h += '<div class="grp" data-zi-grp="' + x + '"><div class="gh"><b>📁 ' + esc(g.k) + ' <span class="mut">(' + g.rows.length + ' file' + (g.rows.length > 1 ? 's' : '') + ')</span></b>' +
      '<select data-zi-fold="' + x + '" aria-label="Job for the whole folder">' + (gsel === '__mixed' ? '<option value="__mixed" selected>— files go to different jobs —</option>' : '') + rowOpts(gsel === '__mixed' ? '-' : gsel) + '</select></div>';
    g.rows.forEach(function(r){
      h += '<div class="row" data-zi-row="' + r.id + '"><div class="fn">' + esc(r.name) + '<small>' + (r.size ? kb(r.size) + ' · ' : '') + rowHow(r) + bsTag(r) + dsTag(r) + '</small></div>' +
        '<select class="rj" data-zi-job="' + r.id + '" aria-label="Job">' + rowOpts(r.pid) + '</select>' +
        '<select class="rc" data-zi-cat="' + r.id + '" aria-label="Category">' + CATS.map(function(c){ return '<option' + (c === r.cat ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' +
        '<label class="pt"><input type="checkbox" data-zi-portal="' + r.id + '"' + (r.portal ? ' checked' : '') + (r.portalRule === 'never' || r.portalRule === 'readme' || r.subMoney ? ' disabled' : '') + ' hidden><span>' + dshPick(r) +   /* patch DOCSHARE: the three choices (the box stays, hidden, in step) */
         (!r.portalWhy && r.portalNote && !r.portal ? '<br><span class="why">Off: ' + esc(r.portalNote) + '</span>' : '') + (r.subMoney ? '<br><span class="why" data-ds-money="sub">Sub money paperwork — never shown to customers</span>' : r.certPay && r.portal ? '<br><span class="why cp" data-ds-money="cert">Certified payroll — OK for the customer’s portal</span>' : r.portalWhy ? '<br><span class="why">' + (r.portal ? '⚠ looks like ' : 'Off: looks like ') + esc(r.portalWhy) + ' — never shown to customers' + (r.portal ? ' (you turned it on)' : '') + '</span>' : '') + '</span></label></div>' + schedHtml(r);
    });
    h += '</div>';
  });
  L.innerHTML = h;
  coDecorate(L);   /* patch CODOCS */
  var c = counts();
  F.innerHTML = '<div class="foot"><button type="button" class="btn go" data-zi="go"' + (c.go + c.q + c.co ? '' : ' disabled') + '>⬆ Import ' + (c.go + c.q + c.co) + ' file' + (c.go + c.q + c.co === 1 ? '' : 's') + '</button>' +
    '<span class="mut">' + c.go + ' to jobs · ' + (c.co ? c.co + ' to company documents · ' : '') + c.q + ' need a job (they go to the office / admins on ✅ Approvals)' + (c.dup ? ' · ' + c.dup + ' already imported' : '') + (c.skip ? ' · ' + c.skip + ' left out' : '') + '</span>' +
    '<div class="bar" data-zi="bar" style="flex:1 1 100%;display:none"><i></i></div><div class="mut" data-zi="prog" style="flex:1 1 100%"></div></div>';
  L.querySelectorAll('[data-zi-job]').forEach(function(sel){ sel.onchange = function(){ var r = rowById(sel.getAttribute('data-zi-job')); if (r) { r.pid = sel.value; paint(); } }; });
  L.querySelectorAll('[data-zi-cat]').forEach(function(sel){ sel.onchange = function(){ var r = rowById(sel.getAttribute('data-zi-cat')); if (r) { r.cat = sel.value; r.catHand = true; } }; });
  L.querySelectorAll('[data-zi-portal]').forEach(function(cb){ cb.onchange = function(){ var r = rowById(cb.getAttribute('data-zi-portal')); if (r) { r.portal = cb.checked; r.share = cb.checked ? (r.share === 'tell' ? 'tell' : 'portal') : 'crm'; paint(); }   /* patch DOCSHARE: in step */ }; });
  L.querySelectorAll('[data-zi-fold]').forEach(function(sel){ sel.onchange = function(){ if (sel.value === '__mixed') return; var g = groups[+sel.getAttribute('data-zi-fold')]; g.rows.forEach(function(r){ if (r.status !== 'big') r.pid = sel.value; }); paint(); }; });
  schedWire(L);
  bsFoot(F);   /* patch BULKSIGN: the summary before anything is saved */
  try { dsWire(L); dsFoot(F); } catch (e) { warn(e); }   /* patch DOCSUPER */
  try { dshWire(L); dshFoot(F); } catch (e) { warn(e); }   /* patch DOCSHARE */
  F.querySelector('[data-zi="go"]').onclick = run;
}
/* patch ZIPSCHED: under a schedule file — the rows found, the job's Schedule, Tentative */
function schedHtml(r){
  if (!r.sched || r.pid === '__skip' || r.pid === '__co') return '';
  var x = r.sched, p = r.pid ? proj(r.pid) : null, n = x.items.length, on = schedPicked(r).length;
  var where = p ? esc(s(p.name)) + '’s Schedule' : 'the Schedule of the job the office picks';
  return '<div class="sch" data-zs="' + r.id + '"><label class="pt"><input type="checkbox" data-zs-on="' + r.id + '"' + (x.on ? ' checked' : '') + '><span>📅 <b>' + n + ' schedule item' + (n === 1 ? '' : 's') + ' found</b> → add ' + (on < n && x.on ? on + ' ' : '') + 'to ' + where + '</span></label>' +
    '<label class="pt"><input type="checkbox" data-zs-tent="' + r.id + '"' + (x.tent ? ' checked' : '') + '><span>Tentative <span class="mut">(📋 Tentative tab)</span></span></label>' +
    '<details data-zs-det="' + r.id + '"' + (x.open ? ' open' : '') + '><summary>Show the rows</summary><div class="schl">' +
    x.items.map(function(it, i){ return '<label class="si"><input type="checkbox" data-zs-it="' + r.id + ':' + i + '"' + (it.on !== false ? ' checked' : '') + '><span class="st">' + esc(it.t) + '</span><span class="sd">' + esc(it.s) + (it.e ? ' → ' + esc(it.e) : '') + '</span></label>'; }).join('') + '</div></details></div>';
}
function schedWire(L){
  L.querySelectorAll('[data-zs-on]').forEach(function(cb){ cb.onchange = function(){ var r = rowById(cb.getAttribute('data-zs-on')); if (r && r.sched) { r.sched.on = cb.checked; paint(); } }; });
  L.querySelectorAll('[data-zs-tent]').forEach(function(cb){ cb.onchange = function(){ var r = rowById(cb.getAttribute('data-zs-tent')); if (r && r.sched) r.sched.tent = cb.checked; }; });
  L.querySelectorAll('[data-zs-det]').forEach(function(d){ d.addEventListener('toggle', function(){ var r = rowById(d.getAttribute('data-zs-det')); if (r && r.sched) r.sched.open = d.open; }); });
  L.querySelectorAll('[data-zs-it]').forEach(function(cb){ cb.onchange = function(){ var a = cb.getAttribute('data-zs-it').split(':'), r = rowById(a[0]); if (r && r.sched && r.sched.items[+a[1]]) { r.sched.items[+a[1]].on = cb.checked; paint(); } }; });
}
function rowById(id){ return S.rows.filter(function(r){ return r.id === id; })[0] || null; }
/* the duplicate check reads the job files once a list is shown */
function loadDups(){ return docsNow().then(function(all){ if (S) { S.dups = docIndex(all); S.dsDocs = all; paint(); } }); }   /* patch DOCSUPER: the job's files for the version groups */

async function run(){
  if (!S || S.busy) return;
  if (typeof W._gcStoreFile !== 'function') { msg('File storage is not ready yet — try again in a moment.'); return; }
  S.busy = true;
  var ov = D.getElementById('gczi-ov'), bar = ov.querySelector('[data-zi="bar"]'), prog = ov.querySelector('[data-zi="prog"]'), go = ov.querySelector('[data-zi="go"]');
  go.disabled = true; bar.style.display = 'block';
  ov.querySelectorAll('.gczi select, .gczi input').forEach(function(x){ x.disabled = true; });
  var by = myName(), bid = uid('zi_'), at = nowIso();
  var batch = { id: bid, at: at, by: by, byEmail: myEmail(), zips: S.zips.slice(), mode: S.mode === 'auto' ? 'automatic' : 'one job', files: [] };
  var bsAll = await docsNow(), dups = docIndex(bsAll), waiting = waitingIndex(), bsH = bsHashIndex(bsAll), bsCt = {};   /* patch BULKSIGN */
  var bsItems = S.rows.filter(function(r){ return r.pid === '__skip'; }).map(function(){ return { left: true }; });
  var dsRun = null; try { dsRun = dsPrep(bsAll, dups); } catch (e) { warn(e); }   /* patch DOCSUPER */
  DSH_T = null;   /* patch DOCSHARE */
  var coN = 0, coHave = {};   /* patch CODOCS */
  if (S.rows.some(function(r){ return r.pid === '__co'; }) && coLib()) { try { coHave = await coLib().names(); } catch (e) { warn(e); } }
  var todo = S.rows.filter(function(r){ return r.pid !== '__skip'; }), done = 0, placed = 0, queued = 0, skipped = 0, failed = 0, recs = [], perJob = {};
  var sRecs = [], sFound = 0, sJobs = {};   /* patch ZIPSCHED */
  var ctCand = [];   /* patch CONTRACTREAD: contract-type files placed / skipped as already there / sent to the office */
  var schedFor = function(r){ var it = schedPicked(r); sFound += r.sched ? r.sched.items.length : 0; if (!r.pid || !it.length) return 0; var L = schedRecs(r.pid, it, r.sched.tent, { file: r.name, batch: bid, by: by }); sRecs = sRecs.concat(L); sJobs[r.pid] = 1; return L.length; };
  for (var i = 0; i < todo.length; i++) {
    var r = todo[i];
    prog.textContent = 'Saving ' + (i + 1) + ' of ' + todo.length + ': ' + r.name;
    bar.firstChild.style.width = Math.round(100 * i / todo.length) + '%';
    try {
      var blob = null;
      if (!r.size) { blob = await r.get(); r.size = blob.size; }
      if (r.pid === '__co') { bsItems.push({ co: true }); if (!blob) blob = await r.get(); var coE = await coFile(r, blob, i, coHave); batch.files.push(coE); if (coE.skipped) skipped++; else coN++; continue; }   /* patch CODOCS */
      var key = r.pid ? dupKey(r.pid, r.name, r.size) : dupKey('?', r.name, r.size);
      if ((r.pid ? dups : waiting)[key]) { skipped++; bsItems.push({ dup: true }); var sk = { id: 'f' + i, name: r.name, path: r.path, size: r.size, pid: r.pid || '', skipped: 'already imported', schedItems: r.pid ? schedFor(r) : 0, updatedAt: nowIso() }; batch.files.push(sk); if (r.pid && isContractFile(r)) ctCand.push({ r: r, ent: sk }); continue; }   /* a re-run adds no schedule row twice (same job + title + start) */
      if (!blob) blob = await r.get();
      if (blob.size > MAX_FILE) { failed++; bsItems.push({ failed: true }); batch.files.push({ id: 'f' + i, name: r.name, path: r.path, size: blob.size, failed: 'over 50 MB', updatedAt: nowIso() }); continue; }
      var file = blob instanceof File && blob.name === r.name ? blob : new File([blob], r.name, { type: r.type || blob.type || '' });
      var meta = await W._gcStoreFile(file, { kind: 'doc', pid: r.pid || undefined, name: r.name });
      if (!meta || !meta.ref) throw new Error('no reference');
      if (r.pid && meta.hash && bsH[String(r.pid) + '|' + meta.hash]) { skipped++; bsItems.push({ dup: true }); batch.files.push({ id: 'f' + i, name: r.name, path: r.path, size: r.size, pid: String(r.pid), skipped: 'the same file is already on this job', updatedAt: nowIso() }); continue; }   /* patch BULKSIGN: the same file (SHA-256) under another name */
      var ent = { id: 'f' + i, name: r.name, path: r.path, size: r.size, type: meta.type || r.type || '', ref: meta.ref, hash: meta.hash || '', storedSize: meta.size || r.size,
        cat: r.cat, portal: !!r.portal, portalWhy: r.portalWhy || '', how: r.pid ? (S.mode === 'auto' ? (r.auto && r.auto.pid === r.pid ? r.auto.how : 'picked in the preview') : 'one job picked') : '', updatedAt: nowIso() }; ent.bs = bsLog(r.bs);   /* patch BULKSIGN */
      if (r.pid) {
        var rec = docRec(r.pid, ent, meta, bid, by); bsStampF(rec, r.bs); dsStamp(rec, r, ent, dsRun); dshStamp(rec, r, by);   /* patch DOCSUPER · DOCSHARE */ recs.push(rec); dups[key] = 1; if (meta.hash) bsH[String(r.pid) + '|' + meta.hash] = 1;   /* patch BULKSIGN */
        bsItems.push({ pid: String(r.pid), bs: r.bs }); if (bsBaseSigned(r.bs)) bsCt[String(r.pid)] = 1;
        ent.pid = String(r.pid); ent.docId = rec.id; ent.placedAt = rec.uploadedAt; ent.placedBy = by; placed++;
        perJob[r.pid] = (perJob[r.pid] || 0) + 1;
        if (r.sched) ent.schedItems = schedFor(r);
      } else { ent.pid = ''; ent.queued = true; waiting[key] = 1; queued++; bsItems.push({ pid: '', bs: r.bs });
        if (r.sched) { sFound += r.sched.items.length; var pk = schedPicked(r); if (pk.length) ent.sched = { tent: !!r.sched.tent, items: pk.map(function(x){ return { t: x.t, s: x.s, e: x.e, du: x.du, who: x.who, trade: x.trade, site: x.site || '', sec: x.sec || '', key: x.key === true, dd: x.dd || '' }; }) }; }   /* patch ZIPSCHED: goes with the file to 📥 Place */
      }
      batch.files.push(ent);
      if (isContractFile(r)) ctCand.push({ r: r, ent: ent });
      if (recs.length >= 25) { await addDocs(recs.splice(0)); }
    } catch (e) { failed++; bsItems.push({ failed: true }); warn(e); batch.files.push({ id: 'f' + i, name: r.name, path: r.path, size: r.size, failed: s(e && e.message || e).slice(0, 120), updatedAt: nowIso() }); }
    done++;
  }
  if (recs.length) await addDocs(recs.splice(0));
  var dsOut = { archived: 0, back: 0, log: [] }; try { dsOut = await dsFinish(dsRun); } catch (e) { warn(e); }   /* patch DOCSUPER: the job's own older versions */
  var dshOut = []; try { dshOut = await dshSend(bid, prog); } catch (e) { warn(e); }   /* patch DOCSHARE: 📣 ONE message per job → ✅ Approvals (after the versions: an archived file is not listed) */
  var bsCtOut = []; try { bsCtOut = await bsContracts(bsCt, prog); } catch (e) { warn(e); }   /* patch BULKSIGN: a signed contract → its amount now */
  var sAdded = 0; try { sAdded = await addSched(sRecs); } catch (e) { warn(e); }   /* patch ZIPSCHED */
  /* patch CONTRACTREAD: the contract price — one read per file; a file that went to several jobs sets none; the best read per job */
  var ctMulti = {}, ctBest = {};
  ctCand.forEach(function(c){ var k = low(c.r.name) + '|' + c.r.size; (ctMulti[k] = ctMulti[k] || {})[c.r.pid || '?'] = 1; });
  for (var ci = 0; ci < ctCand.length; ci++) {
    var c = ctCand[ci]; if (Object.keys(ctMulti[low(c.r.name) + '|' + c.r.size]).length > 1) continue;
    prog.textContent = 'Reading the contract price in ' + c.r.name + '…';
    var rd = null; try { rd = await readContract(c.r.get, c.r.name, c.r.path); } catch (e) { warn(e); }
    if (!rd) continue;
    c.ent.contractRead = rd;
    if (c.r.pid) { var cb = ctBest[c.r.pid]; if (!cb || rd.conf > cb.rd.conf || (rd.conf === cb.rd.conf && rd.amount > cb.rd.amount)) ctBest[c.r.pid] = { rd: rd, file: c.r.name }; }
  }
  for (var cp in ctBest) { try { await applyContract(cp, ctBest[cp].rd, ctBest[cp].file, batch, by); } catch (e) { warn(e); } }
  bar.firstChild.style.width = '100%';
  batch.counts = { company: coN, placed: placed, waiting: queued, skipped: skipped, failed: failed, schedFound: sFound, schedAdded: sAdded, schedJobs: Object.keys(sJobs).length, contractsSet: arr(batch.contractReads).filter(function(x){ return x.state === 'set'; }).length, contractsToCheck: arr(batch.contractReads).filter(function(x){ return x.state === 'open'; }).length };
  batch.jobs = Object.keys(perJob).map(function(pid){ var p = proj(pid); return { pid: pid, name: p ? s(p.name) : pid, n: perJob[pid] }; });
  var bsO = bsCount(bsItems); batch.summary = bsLine(bsO); batch.contractsNow = bsCtOut;   /* patch BULKSIGN */
  batch.versions = dsOut.log;   /* patch DOCSUPER */
  batch.told = dshOut.map(function(o){ return { pid: o.pid, files: o.n, ok: !!(o.r && o.r.ok), id: s(o.r && o.r.id), via: s(o.r && o.r.via), error: o.r && !o.r.ok ? s(o.r.error) : '' }; });   /* patch DOCSHARE */
  prog.textContent = 'Saving the import log…';
  await saveBatch(batch);
  S.busy = false;
  var h = bsDone(bsO, bsCtOut) + dsDone(dsOut) + dshDone(dshOut) + '<div class="sum"><b>✓ Import finished.</b><br>' + placed + ' file' + (placed === 1 ? '' : 's') + ' put on ' + batch.jobs.length + ' job' + (batch.jobs.length === 1 ? '' : 's') +
    (coN ? '<br>🏢 ' + coN + ' file' + (coN === 1 ? '' : 's') + ' filed in <b>Company documents</b> — staff only, not on any job, never in a portal. <button type="button" class="btn" data-zi="codocs">🏢 Open Company documents</button>' : '') +
    (queued ? '<br>❓ ' + queued + ' file' + (queued === 1 ? '' : 's') + ' need a job — sent to the office and admins (✅ Approvals → “📦 Files from a ZIP need a job”).' : '') +
    (sFound ? '<br>📅 ' + sAdded + ' schedule item' + (sAdded === 1 ? '' : 's') + ' added to ' + Object.keys(sJobs).length + ' job schedule' + (Object.keys(sJobs).length === 1 ? '' : 's') + (sRecs.length > sAdded ? ' (' + (sRecs.length - sAdded) + ' already there)' : '') + '.' : '') +
    arr(batch.contractReads).map(function(x){ var t = ctLine(x); return t ? '<br>' + t : ''; }).join('') +
    (skipped ? '<br>' + skipped + ' already imported before — skipped.' : '') + (failed ? '<br><span style="color:#b91c1c">' + failed + ' could not be saved (see the log).</span>' : '') + '</div>';
  h += batch.jobs.map(function(j){ return '<div class="row"><div class="fn">📁 ' + esc(j.name) + '</div><span class="mut">' + j.n + ' file' + (j.n === 1 ? '' : 's') + '</span></div>'; }).join('');
  S.done = h; paint();
  toast('📦 ' + placed + ' file' + (placed === 1 ? '' : 's') + ' imported' + (queued ? ' · ' + queued + ' sent to the office' : '') + (coN ? ' · ' + coN + ' to company documents' : ''));
}

/* ── ✅ Approvals: one card per import with files that need a job (admins + the office) ── */
function waitingFiles(b){ return arr(b.files).filter(function(f){ return f && f.ref && !f.pid && !f.company && !f.dropped && !f.failed && !f.skipped;   /* patch CODOCS: filed as a company document */ }); }
function pendingBatches(){ return cache().filter(function(b){ return waitingFiles(b).length; }); }
function cardTitle(b){ var n = waitingFiles(b).length; return '📦 ' + n + ' file' + (n === 1 ? '' : 's') + ' from a ZIP need' + (n === 1 ? 's' : '') + ' a job'; }
function cardSub(b){ var w = waitingFiles(b); return 'Imported by ' + s(b.by) + ' · ' + s(b.at).slice(0, 10) + ' · ' + w.slice(0, 3).map(function(f){ return f.name; }).join(', ') + (w.length > 3 ? ' …' : ''); }
var ITM = { raw: null, l: [] };   /* APPRLAG: the waiting imports, worked out again only when the stored log changes */
function items(){ if (!officeOrAdmin()) return []; var raw = null; try { raw = localStorage.getItem(LS); } catch (e) {} if (raw === null || raw !== ITM.raw) ITM = { raw: raw, l: pendingBatches().map(function(b){ return { id: 'zipimp_' + b.id, b: b }; }) }; return ITM.l.slice(); }
function setAdd(r){
  try {
    if (!r || !r.groups) return r;
    var L = items(); if (!L.length) return r;
    var g = r.groups.other = arr(r.groups.other), have = {}; g.forEach(function(x){ have[s(x && x.id)] = 1; });
    var n = 0;
    L.forEach(function(it){ if (have[it.id]) return; have[it.id] = 1; n++;
      g.push({ id: it.id, title: cardTitle(it.b), sub: cardSub(it.b), at: s(it.b.at), act: { l: '📥 Pick the jobs', f: function(){ openPlace(it.b.id); } } }); });
    if (n) { r.total = (r.total || 0) + n; r.tip = (s(r.tip) ? s(r.tip) + ' · ' : '') + n + ' ZIP import' + (n === 1 ? '' : 's') + ' to place'; }
  } catch (e) { warn(e); }
  return r;
}
function wrapSet(){
  var f = W._gcApprovalSet; if (typeof f !== 'function' || f.__gcZipImp) return;
  var w = function(){ return setAdd(f.apply(this, arguments)); };
  try { Object.keys(f).forEach(function(k){ w[k] = f[k]; }); } catch (e) {}
  w.__gcZipImp = true; W._gcApprovalSet = w;
  fresh();
}
function rows(sc){
  if (sc && sc.kind && sc.kind !== 'admin' && sc.kind !== 'office') return [];
  return items().map(function(it){
    return { apdtSrc: function(){ return it; } /* patch OPENPDF: 🔍 Details */, key: 'zipimp:' + it.b.id, id: it.id, src: 'zipimp', group: 'zipimp', kind: 'zip_import', kindL: 'ZIP files to place', icon: '📦', title: cardTitle(it.b),
      pid: '', job: cardSub(it.b), pm: '', step: 'admin', waits: 'Admins or the office', since: Date.parse(it.b.at) || 0, clock: '', amount: 0, mine: true, escalated: false, chain: 'no PO / address / job name in the file',
      approve: { l: '📥 Pick the jobs', f: function(){ openPlace(it.b.id); } }, open: null, doc: null, edit: null, drop: 'td:' + it.id };
  });
}
var sig = '';
function fresh(){
  try { if (typeof W._gcApprovalSetFresh === 'function') W._gcApprovalSetFresh(); } catch (e) {}
  try { if (W._gcAPX && W._gcAPX.draw) W._gcAPX.draw(); } catch (e) {}
}
/* patch PORTALFIX: ↻ Re-check portal folders — the folder rules again, by each imported doc's stored ZIP path (zipPath) */
function rcPlan(all, pid){
  var out = { changes: [], hand: [], same: 0 };
  arr(all).forEach(function(d){
    if (!d || String(d.pid) !== String(pid) || !s(d.zipPath) || d.deleted === true || d.archived === true) return;
    var fr = folderRule(d.zipPath, d.name), tg = frTarget(fr); if (!tg) return;
    var before = frSnap(d), after = Object.assign({}, before, tg);
    if (frSame(before, after, FR_FLAGS)) { out.same++; return; }
    if (frHand(d)) { out.hand.push({ id: d.id, name: s(d.name), path: s(d.zipPath) }); return; }
    out.changes.push({ id: d.id, name: s(d.name), path: s(d.zipPath), rule: fr.rule, why: fr.why, before: before, after: after });
  });
  return out;
}
function rcSay(x){ return x.portalNever || x.internal && !x.shareSubs && !x.portalShare ? 'no portal' : x.portalShare ? 'customer portal' : x.shareSubs ? 'sub portal only' : 'not shared'; }
function rcSave(next, ids){
  return Promise.resolve(typeof W.idbSet === 'function' ? W.idbSet('projectDocs', next) : null).catch(function(){}).then(function(){
    var by = {}; next.forEach(function(d){ if (d && ids[d.id]) by[d.id] = d; });
    try { if (W._setProjectDocs) W._setProjectDocs(function(prev){ return Array.isArray(prev) ? prev.map(function(d){ return d && by[d.id] ? by[d.id] : d; }) : next; }); } catch (e) {}
    try { if (W._crm) W._crm.projectDocs = next; } catch (e) {}
    personWrote(['projectDocs']);
    try { if (W._supaUpsert) W._supaUpsert('projectDocs', next); } catch (e) {}
    return Object.keys(by).length;
  });
}
function rcApply(pid, plan){
  var run = uid('rc_'), at = nowIso(), by = myName(), want = {}; plan.changes.forEach(function(c){ want[c.id] = c; });
  return docsNow().then(function(all){
    var ids = {}, next = all.map(function(d){
      var c = d && want[d.id]; if (!c || !frSame(frSnap(d), c.before, FR_KEYS)) return d;   /* changed since the preview: left alone */
      var n = Object.assign({}, d);
      FR_KEYS.forEach(function(k){ n[k] = c.after[k] == null ? frBlank(k) : c.after[k]; });   /* explicit values (a dropped key can come back from a merge) */
      if (n.portalShare === true && d.portalShare !== true) { n.portalLiveAt = at; n.portalLiveBy = by; }
      n.portalRecheck = { run: run, at: at, by: by, before: c.before, beforeLiveAt: s(d.portalLiveAt), beforeLiveBy: s(d.portalLiveBy) }; n.zipPortal = frSnap(n); n.updatedAt = at; ids[d.id] = 1; return n;
    });
    return rcSave(next, ids).then(function(n){ RC.last = { run: run, pid: String(pid), n: n, at: at }; return { run: run, applied: n }; });
  });
}
function rcUndo(run){
  return docsNow().then(function(all){
    var ids = {}, kept = 0, at = nowIso(), next = all.map(function(d){
      var r = d && d.portalRecheck; if (!r || r.run !== run || r.undone) return d;
      if (d.zipPortal && !frSame(frSnap(d), d.zipPortal, FR_FLAGS)) { kept++; return d; }   /* changed by hand since: kept */
      var n = Object.assign({}, d);
      FR_KEYS.forEach(function(k){ n[k] = r.before[k] == null ? frBlank(k) : r.before[k]; });
      if (!r.before.portalShare && d.portalShare) { n.portalLiveAt = s(r.beforeLiveAt); n.portalLiveBy = s(r.beforeLiveBy); }
      n.portalRecheck = Object.assign({}, r, { undone: at }); n.zipPortal = frSnap(n); n.updatedAt = at; ids[d.id] = 1; return n;
    });
    return rcSave(next, ids).then(function(n){ return { undone: n, kept: kept }; });
  });
}
var RC = { last: null };
function rcOpen(pid){
  if (!canImport()) { toast('Re-checking portal folders is for admins, the office and PMs.'); return; }
  var p = proj(pid), body = shell('gczi-rc', '↻ Re-check portal folders' + (p ? ' — ' + (s(p.name) || 'job') : ''));
  body.innerHTML = '<div class="mut">Reading this job’s imported files…</div>';
  docsNow().then(function(all){
    var plan = rcPlan(all, pid);
    var h = '<div class="mut">The ZIP folder instructions, applied again to the files already imported (by the folder each one came from): “do NOT show in any portal” / “past versions” → no portal · “Show in Sub Portal” → the job’s subs only · “Show in Owner Portal” → the customer · README notes → no portal. Nothing changes until you press Apply.</div>';
    if (!plan.changes.length) h += '<div class="sum">✓ Nothing to change' + (plan.same ? ' — ' + plan.same + ' file' + (plan.same === 1 ? ' is' : 's are') + ' already right' : '') + '.</div>';
    else h += '<div class="grp">' + plan.changes.map(function(c){ return '<div class="row" data-rc="' + esc(c.id) + '"><div class="fn">' + esc(c.name) + '<small>' + esc(c.path) + ' · ' + esc(c.why) + '</small></div><div class="mut">' + esc(rcSay(c.before)) + ' → <b>' + esc(rcSay(c.after)) + '</b></div></div>'; }).join('') + '</div>';
    if (plan.hand.length) h += '<div class="mut" style="margin-top:8px">Left alone — changed by a person after the import: ' + plan.hand.map(function(x){ return esc(x.name); }).join(' · ') + '</div>';
    h += '<div class="foot">' + (plan.changes.length ? '<button type="button" class="btn go" data-rc-go>✓ Apply ' + plan.changes.length + ' change' + (plan.changes.length === 1 ? '' : 's') + '</button>' : '') + '<button type="button" class="btn" data-zi="close">Close</button></div><div data-rc-msg class="mut"></div>';
    body.innerHTML = h;
    var go = body.querySelector('[data-rc-go]');
    if (go) go.onclick = function(){ go.disabled = true; rcApply(pid, plan).then(function(r){
      var m = body.querySelector('[data-rc-msg]'); m.innerHTML = '✓ ' + r.applied + ' file' + (r.applied === 1 ? '' : 's') + ' changed. <button type="button" class="btn" data-rc-undo>↩ Undo</button>';
      toast('↻ ' + r.applied + ' file' + (r.applied === 1 ? '' : 's') + ' re-checked — ↩ Undo is in the sheet.');
      m.querySelector('[data-rc-undo]').onclick = function(){ this.disabled = true; rcUndo(r.run).then(function(u){ m.textContent = '↩ Undone — ' + u.undone + ' file' + (u.undone === 1 ? '' : 's') + ' back as before' + (u.kept ? ' (' + u.kept + ' changed by hand since: kept)' : '') + '.'; toast('↩ Re-check undone.'); }); };
    }, function(e){ go.disabled = false; toast('Not saved: ' + s(e && e.message || e)); }); };
  });
}
/* the button: the open job's Files & Docs tab, when it has imported files (staff who may import) — painted from the 3 s watch below */
function rcPaint(){
  try {
    var host = D.getElementById('gczi-rcbar'), j = W._gcOpenProject && W._gcOpenProject.id ? proj(W._gcOpenProject.id) : null, tab = '';
    try { tab = sessionStorage.getItem('grayco_subtab') || ''; } catch (e) {}
    var b = [].slice.call(D.querySelectorAll('main button')).filter(function(x){ return /^Files & Docs \(/.test(s(x.textContent)); })[0], st = b ? b.parentElement : null;
    var has = j && arr(W._gcProjectDocs || crm().projectDocs).some(function(d){ return d && String(d.pid) === String(j.id) && s(d.zipPath) && d.deleted !== true; });
    if (!st || !j || tab !== 'projfiles' || !has || !canImport() || D.hidden) { if (host) host.remove(); return; }
    if (!host) { host = D.createElement('div'); host.id = 'gczi-rcbar'; host.setAttribute('data-gc-keep', '1'); host.style.cssText = 'margin:0 0 10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;font:13px Inter,Arial,sans-serif';
      host.innerHTML = '<button type="button" data-rc-open style="border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:7px 12px;font:700 13px Inter,Arial,sans-serif;min-height:38px;cursor:pointer">↻ Re-check portal folders</button><span style="color:#64748b">ZIP folder instructions (no portal · sub portal · owner portal) applied again — preview first</span>';
      host.addEventListener('click', function(e){ if (e.target.closest && e.target.closest('[data-rc-open]')) { var jj = W._gcOpenProject; if (jj && jj.id) rcOpen(jj.id); } }); }
    host.setAttribute('data-pid', j.id);
    var n = st.nextElementSibling, after = st; while (n && n !== host && n.getAttribute && n.getAttribute('data-gc-keep') === '1') { after = n; n = n.nextElementSibling; }
    if (n !== host) after.parentElement.insertBefore(host, after.nextSibling);
  } catch (e) { warn(e); }
}
/* patch PORTALFIX3: "📄 Portal documents" — the job's portal list exactly as the customer sees it (portal.js portal-docs: the same
   numbers, sections, titles and job line), opened on a tap (no polling); "⋯" on a row → Portal section; "More ▸" → 🎨 Add material choices.
   Display only: a stored file is never renamed. */
var PD = { pid: '', open: false, busy: false, list: null, err: '', more: false };
function pdCats(){ return arr(crm().gc_doc_categories || W.gc_doc_categories); }
function pdSecs(){ var P = W.GCPortalSec; return P ? P.sections(pdCats()) : []; }
function pdFetch(pid){
  PD.busy = true; PD.err = ''; pdDraw();
  return W.fetch('/.netlify/functions/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'portal-docs', projectId: String(pid) }) })
    .then(function(r){ return r.json().catch(function(){ return {}; }); }).then(function(j){
      PD.busy = false; if (PD.pid !== String(pid)) return;
      if (!j || !j.ok) { PD.list = null; PD.err = (j && j.error) || 'Could not read the portal list just now.'; } else { PD.list = j; }
      pdDraw();
    }, function(){ PD.busy = false; PD.err = 'Offline — try again.'; pdDraw(); });
}
function pdBadge(g){ if (!g) return ''; if (g.state === 'needs') return '<span class="pdb need">✍️ Needs signature</span>'; if (g.state === 'signed') return '<span class="pdb ok">✅ Signed' + (g.at ? ' ' + esc(g.at) : '') + (g.by && g.by.length ? ' · ' + esc(g.by.join(' & ')) : '') + '</span>'; return ''; }
function pdDraw(){
  var host = D.getElementById('gcpd3'); if (!host) return;
  var L = PD.list && PD.list.docs || [], secL = {}; pdSecs().forEach(function(x){ secL[x.k] = x; });
  var h = '<div class="pdh"><button type="button" data-pd-toggle class="pdbtn">' + (PD.open ? '▾' : '▸') + ' 📄 Portal documents' + (PD.list ? ' (' + L.length + ')' : '') + '</button><span class="mut">as the customer sees them</span>'
    + (PD.open ? '<button type="button" data-pd-more class="pdlink">More ▸</button>' : '') + '</div>';
  if (PD.open) {
    if (PD.more) h += '<div class="pdmore"><button type="button" class="pdbtn" data-pd-mat>🎨 Add material choices</button><span class="mut">colors, brochures, spec sheets, links — customer-visible, never needs a signature, no notice sent</span></div>';
    if (PD.busy) h += '<div class="mut">Reading…</div>';
    else if (PD.err) h += '<div class="mut">' + esc(PD.err) + '</div>';
    else if (PD.list && !L.length) h += '<div class="mut">Nothing in this job’s customer portal yet.</div>';
    var last = '';
    L.forEach(function(d){
      if (d.section !== last) { last = d.section; var sx = secL[d.section] || { label: d.section, icon: '' }; h += '<div class="pdsec">' + esc((sx.icon ? sx.icon + ' ' : '') + sx.label) + '</div>'; }
      h += '<div class="pdrow" data-pd-n="' + d.n + '"><div class="pdt"><b>' + d.n + ' · ' + esc(d.title) + '</b>' + pdBadge(d.sign) + '<small>' + esc([d.sub, d.date].filter(Boolean).join(' · ')) + (d.file ? ' · <span title="the stored file">' + esc(d.file) + '</span>' : '') + '</small></div>'
        + (d.id && !d.link ? '<button type="button" class="pdlink" data-pd-sec="' + esc(d.id) + '" title="Portal section">⋯</button>' : '') + '</div>';
    });
  }
  host.innerHTML = h;
}
function pdSetSection(id, key){
  return docsNow().then(function(all){
    var ids = {}, at = nowIso(), next = all.map(function(d){ if (!d || d.id !== id) return d; ids[d.id] = 1; return Object.assign({}, d, { portalSection: key || '', portalSectionBy: myName(), portalSectionAt: at, updatedAt: at }); });
    return rcSave(next, ids);
  }).then(function(){ toast('Portal section saved.'); return pdFetch(PD.pid); });
}
function pdSecMenu(id, btn){
  var old = D.getElementById('gcpd3-menu'); if (old) old.remove();
  var cur = (PD.list && PD.list.docs || []).find(function(x){ return x.id === id; }) || {};
  var m = D.createElement('div'); m.id = 'gcpd3-menu'; m.className = 'pdmenu';
  m.innerHTML = '<div class="mut">Portal section</div><select data-pd-pick>' + '<option value="">Automatic (from the kind)</option>' + pdSecs().map(function(x){ return '<option value="' + esc(x.k) + '"' + (cur.override === x.k ? ' selected' : '') + '>' + esc((x.icon ? x.icon + ' ' : '') + x.label) + '</option>'; }).join('') + '</select>'
    + '<button type="button" class="pdbtn" data-pd-save>Save</button><button type="button" class="pdlink" data-pd-close>Cancel</button>';
  btn.parentNode.parentNode.insertBefore(m, btn.parentNode.nextSibling);
  m.addEventListener('click', function(e){
    if (e.target.closest('[data-pd-close]')) m.remove();
    if (e.target.closest('[data-pd-save]')) { var v = m.querySelector('[data-pd-pick]').value; m.remove(); pdSetSection(id, v); }
  });
}
/* 🎨 Add material choices: PDFs / pictures (stored like every job file) or a link — each with a title and an optional note */
function pdMat(pid){
  var p = proj(pid), body = shell('gczi-mat', '🎨 Add material choices' + (p ? ' — ' + (s(p.name) || 'job') : ''));
  body.innerHTML = '<div class="mut">Color charts, brochures, spec sheets or a link. They show in the customer’s portal under 🎨 Material choices & selections. Never a signature, no e-mail or text is sent.</div>'
    + '<label class="pdf">Title<input type="text" data-m-title maxlength="90" placeholder="Shingle colors — GAF Timberline HDZ"></label>'
    + '<label class="pdf">Note (optional)<input type="text" data-m-note maxlength="200" placeholder="Pick a shingle color by Dec 15"></label>'
    + '<label class="pdf">File (PDF or picture)<input type="file" data-m-file accept="application/pdf,image/*"></label>'
    + '<label class="pdf">…or a link<input type="url" data-m-url placeholder="https://"></label>'
    + '<div class="foot"><button type="button" class="btn go" data-m-go>Add to the portal</button><span class="mut" data-m-msg></span></div>';
  body.querySelector('[data-m-go]').addEventListener('click', function(){
    var t = s(body.querySelector('[data-m-title]').value), note = s(body.querySelector('[data-m-note]').value), f = body.querySelector('[data-m-file]').files[0], u = s(body.querySelector('[data-m-url]').value), msg = body.querySelector('[data-m-msg]');
    if (!f && !/^https:\/\/\S{4,}$/.test(u)) { msg.textContent = 'Add a file, or a link that starts with https://'; return; }
    msg.textContent = 'Adding…';
    pdMatAdd(pid, { title: t, note: note, file: f, url: u }).then(function(){ msg.textContent = '✓ Added'; toast('🎨 Added to the customer portal.'); if (PD.open && PD.pid === String(pid)) pdFetch(pid); }, function(e){ msg.textContent = 'Could not add it: ' + (e && e.message || e); });
  });
}
function pdMatAdd(pid, o){
  var at = nowIso(), by = myName(), title = s(o.title) || (o.file ? s(o.file.name) : 'Material choices');
  if (o.file) {
    if (typeof W._gcStoreFile !== 'function') return Promise.reject(new Error('file storage is not ready'));
    return Promise.resolve(W._gcStoreFile(o.file, { kind: 'doc' })).then(function(ref){
      ref = s(ref && ref.ref || ref); if (!ref) throw new Error('the file was not stored');
      var rec = { id: uid('mat_'), pid: String(pid), name: s(o.file.name) || 'Material choices.pdf', ref: ref, type: s(o.file.type), size: o.file.size || 0, uploadedAt: at, uploaded: at.slice(0, 10), savedAt: at, updatedAt: at,
        source: 'material-choices', docKind: 'selection', portalSection: 'selection', portalTitleText: title, portalNote: s(o.note).slice(0, 200), portalShare: true, portalLive: true, portalLiveAt: at, portalLiveBy: by, cat: 'Selections' };
      return docsNow().then(function(all){ var ids = {}; ids[rec.id] = 1; return rcSave(all.concat([rec]), ids); });
    });
  }
  var lk = { id: uid('ml_'), title: title.slice(0, 90), url: s(o.url), at: at, by: by, note: s(o.note).slice(0, 200), docKind: 'selection', portalSection: 'selection', portalLive: true, portalLiveAt: at, portalLiveBy: by };
  try { if (W._setProjects) W._setProjects(function(prev){ return (Array.isArray(prev) ? prev : []).map(function(x){ return x && String(x.id) === String(pid) ? Object.assign({}, x, { portalLinks: arr(x.portalLinks).concat([lk]), updatedAt: at }) : x; }); }); } catch (e) { return Promise.reject(e); }
  personWrote(['projects']);
  return Promise.resolve(lk);
}
function pdPaint(){
  try {
    var host = D.getElementById('gcpd3'), j = W._gcOpenProject && W._gcOpenProject.id ? proj(W._gcOpenProject.id) : null, tab = '';
    try { tab = sessionStorage.getItem('grayco_subtab') || ''; } catch (e) {}
    var b = [].slice.call(D.querySelectorAll('main button')).filter(function(x){ return /^Files & Docs \(/.test(s(x.textContent)); })[0], st = b ? b.parentElement : null;
    if (!st || !j || tab !== 'projfiles' || D.hidden) { if (host) host.remove(); return; }
    if (PD.pid !== String(j.id)) { PD = { pid: String(j.id), open: false, busy: false, list: null, err: '', more: false }; if (host) { host.remove(); host = null; } }
    if (!host) {
      if (!D.getElementById('gcpd3-css')) { var cs = D.createElement('style'); cs.id = 'gcpd3-css'; cs.textContent = '#gcpd3{margin:0 0 10px;font:13px Inter,Arial,sans-serif}#gcpd3 .pdh{display:flex;gap:8px;align-items:center;flex-wrap:wrap}#gcpd3 .mut{color:#64748b}#gcpd3 .pdbtn{border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:6px 10px;font:700 13px Inter,Arial,sans-serif;min-height:36px;cursor:pointer}#gcpd3 .pdlink{border:0;background:none;color:#1d4ed8;font:600 13px Inter,Arial,sans-serif;cursor:pointer;min-height:32px;padding:4px 8px}#gcpd3 .pdsec{margin:10px 0 2px;font-weight:800;color:#0f172a}#gcpd3 .pdrow{display:flex;gap:8px;align-items:flex-start;border-top:1px solid #e2e8f0;padding:6px 0}#gcpd3 .pdt{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}#gcpd3 .pdt small{display:block;color:#64748b}#gcpd3 .pdb{display:inline-block;margin-left:6px;border-radius:999px;padding:1px 8px;font-size:12px}#gcpd3 .pdb.need{background:#fef3c7;color:#92400e}#gcpd3 .pdb.ok{background:#dcfce7;color:#166534}#gcpd3 .pdmore,#gcpd3 .pdmenu{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0}#gcpd3 select{min-height:36px;max-width:100%}'; D.head.appendChild(cs); }
      host = D.createElement('div'); host.id = 'gcpd3'; host.setAttribute('data-gc-keep', '1');
      host.addEventListener('click', function(e){
        var t = e.target.closest ? e.target : null; if (!t) return;
        if (t.closest('[data-pd-toggle]')) { PD.open = !PD.open; if (PD.open && !PD.list && !PD.busy) pdFetch(PD.pid); else pdDraw(); }
        else if (t.closest('[data-pd-more]')) { PD.more = !PD.more; pdDraw(); }
        else if (t.closest('[data-pd-mat]')) pdMat(PD.pid);
        else if (t.closest('[data-pd-sec]')) pdSecMenu(t.closest('[data-pd-sec]').getAttribute('data-pd-sec'), t.closest('[data-pd-sec]'));
      });
    }
    host.setAttribute('data-pid', j.id);
    var n = st.nextElementSibling, after = st; while (n && n !== host && n.getAttribute && n.getAttribute('data-gc-keep') === '1') { after = n; n = n.nextElementSibling; }
    if (n !== host) after.parentElement.insertBefore(host, after.nextSibling);
    if (!host.firstChild) pdDraw();
  } catch (e) { warn(e); }
}
function watch(){
  pdPaint();   /* patch PORTALFIX3 */
  dsPaint();   /* patch DOCSUPER: 🗄 Show archived */
  rcPaint();   /* patch PORTALFIX */
  try { if (W._gcDocShare) W._gcDocShare.paintDocs(); } catch (e) { warn(e); }   /* patch DOCSHARE: who sees each document */
  try { if (W._gcSignedRep) W._gcSignedRep.tick(); } catch (e) { warn(e); }   /* patch SIGNEDREP: a signed copy replaces its unsigned twin (local data) */
  try { if (W._gcSchedNewest) W._gcSchedNewest.tick(); } catch (e) { warn(e); }   /* patch SCHEDNEWEST: schedule documents on the jobs (local data) */
  wrapSet();
  try { var n = items().map(function(x){ return x.id + ':' + waitingFiles(x.b).length; }).join('|'); if (n !== sig) { sig = n; fresh(); } } catch (e) { warn(e); }
}
function openPlace(bid){
  var b = cache().filter(function(x){ return x.id === bid; })[0];
  var body = shell('gczi-place', '📦 Files from a ZIP — pick the job');
  if (!b) { body.innerHTML = '<div class="mut">This import is not on this computer yet — wait a moment and try again.</div>'; refresh(true); return; }
  var paintP = function(){
    var w = waitingFiles(b), placed = arr(b.files).filter(function(f){ return f && f.pid && f.placedFrom === 'approvals'; });
    var h = '<div class="mut">Imported by ' + esc(b.by) + ' on ' + esc(s(b.at).slice(0, 16).replace('T', ' ')) + (arr(b.zips).length ? ' from ' + esc(b.zips.join(', ')) : '') + '. These files had no PO, address or job name the CRM could read. Pick the job for each, then 📥 Place.</div>';
    if (!w.length) h += '<div class="sum">✓ Every file of this import has a job now.</div>';
    h += '<div class="grp">' + w.map(function(f){
      return '<div class="row" data-zp="' + esc(f.id) + '"><div class="fn">' + esc(f.name) + '<small>' + esc(f.path) + ' · ' + kb(f.size) + ' · ' + esc(f.cat || 'Other') + (f.sched && arr(f.sched.items).length ? ' · 📅 ' + f.sched.items.length + ' schedule item' + (f.sched.items.length === 1 ? '' : 's') + (f.sched.tent ? ' (tentative)' : '') + ' go on the job’s Schedule' : '') + ' · ' + (f.portal ? 'goes in the customer portal' : 'staff only' + (f.portalWhy ? ' (' + esc(f.portalWhy) + ')' : '')) + '</small></div>' +
        '<select class="rj" data-zp-job="' + esc(f.id) + '" aria-label="Job">' + jobOpts('', '<option value="">— pick the job —</option>' + coOpt('')) + '</select>' +
        '<button type="button" class="btn go" data-zp-go="' + esc(f.id) + '">📥 Place</button><button type="button" class="btn" data-zp-drop="' + esc(f.id) + '">🚫 Leave out</button></div>';
    }).join('') + '</div>';
    if (placed.length) h += '<div class="mut" style="margin-top:8px">Placed: ' + placed.map(function(f){ var p = proj(f.pid); return esc(f.name) + ' → ' + esc(p ? p.name : f.pid); }).join(' · ') + '</div>';
    body.innerHTML = h;
    body.querySelectorAll('[data-zp-go]').forEach(function(bt){ bt.onclick = function(){
      var id = bt.getAttribute('data-zp-go'), sel = body.querySelector('[data-zp-job="' + id + '"]'), pid = sel && sel.value;
      if (!pid) { toast('Pick the job first.'); return; }
      bt.disabled = true; placeOne(b, id, pid).then(function(){ paintP(); });
    }; });
    body.querySelectorAll('[data-zp-drop]').forEach(function(bt){ bt.onclick = function(){
      var f = arr(b.files).filter(function(x){ return x.id === bt.getAttribute('data-zp-drop'); })[0]; if (!f) return;
      f.dropped = true; f.droppedBy = myName(); f.droppedAt = nowIso(); f.updatedAt = nowIso(); saveBatch(b); paintP();
    }; });
  };
  paintP();
}
function placeOne(b, fid, pid){
  if (pid === '__co') return placeCo(b, fid);   /* patch CODOCS */
  var f = arr(b.files).filter(function(x){ return x.id === fid; })[0]; if (!f || f.pid) return Promise.resolve(false);
  var by = myName();
  return docsNow().then(function(all){
    var dup = docIndex(all)[dupKey(pid, f.name, f.size)];
    var rec = dup ? null : docRec(pid, f, { ref: f.ref, hash: f.hash, type: f.type, size: f.storedSize || f.size }, b.id, by); if (rec && f.bs) bsStampF(rec, f.bs);   /* patch BULKSIGN */
    return (rec ? addDocs([rec]) : Promise.resolve(0)).then(function(){
      /* patch ZIPSCHED: the schedule rows found in the file go on that job's Schedule now */
      return f.sched && arr(f.sched.items).length ? addSched(schedRecs(pid, f.sched.items, f.sched.tent, { file: f.name, batch: b.id, by: by })).then(function(n){ f.schedAdded = n; }, function(e){ warn(e); }) : null;
    }).then(function(){
      /* patch CONTRACTREAD: the contract price read from the file goes to the job it is placed on */
      return f.contractRead ? applyContract(pid, f.contractRead, f.name, b, by).then(function(x){ if (x) toast(ctLine(x).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&')); }, function(e){ warn(e); }) : null;
    }).then(function(){
      f.pid = String(pid); f.docId = rec ? rec.id : ''; f.placedAt = nowIso(); f.placedBy = by; f.placedFrom = 'approvals'; f.updatedAt = nowIso();
      var p = proj(pid); toast('📥 ' + f.name + ' → ' + (p ? p.name : 'the job'));
      return saveBatch(b);
    });
  });
}

/* ── 💎 menu item (admins, the office, PMs): near the top, right after 🏗 Project Hubs ── */
function hubItem(panel){
  try {
    if (!panel) { var all = D.querySelectorAll('.gc-hub-panel'); for (var i = 0; i < all.length; i++) if (all[i].getClientRects().length) { panel = all[i]; break; } }
    if (!panel || !canImport()) return;
    var it = panel.querySelector('#gc-zipimp-hub');
    if (!it) {
      it = D.createElement('div'); it.id = 'gc-zipimp-hub'; it.className = 'gc-hub-item'; it.setAttribute('data-label', 'Import ZIP of job files');
      it.style.cssText = 'display:flex;align-items:center;gap:10px;padding:10px;border-radius:6px;cursor:pointer;font-size:13px;font-weight:600;color:#0f172a;border-bottom:1px solid #f1f5f9;';
      it.innerHTML = '<span class="gc-hub-icon" style="font-size:18px">📦</span><span>Import ZIP of job files</span>';
      it.onclick = function(){ later(open, 0); };
    }
    var ph = panel.querySelector('#gc-hub-projhub-link');
    if (ph && ph.parentNode === panel) { if (ph.nextSibling !== it) panel.insertBefore(it, ph.nextSibling); }
    else if (!it.parentNode) { var first = panel.querySelector('.gc-hub-item'); if (first && first.parentNode === panel) panel.insertBefore(it, first.nextSibling); else panel.insertBefore(it, panel.firstChild); }
    /* patch DRNOW (owner 11/27: "I don't want a button to read them, just make it read them now, delete that button"): no 💎 item — an
       admin's CRM reads the documents already on the jobs by itself (slowly, DRSLOW), once each */
    var dr = panel.querySelector('#gc-docread-hub'); if (dr) dr.remove();
  } catch (e) { warn(e); }
}
D.addEventListener('gc-hub-open', function(e){ var p = e && e.detail && e.detail.panel; hubItem(p); later(function(){ hubItem(p); }, 0); later(function(){ hubItem(p); }, 250); if (officeOrAdmin()) refresh(false); });

/* the list of imports: read at start, then every 2 minutes for admins / the office (the approval card), when the page is shown */
later(function(){ if (officeOrAdmin()) refresh(true); }, 5000);
SI.call(W, function(){ try { if (!D.hidden && officeOrAdmin()) refresh(false).then(watch); } catch (e) {} }, 120000);
wrapSet(); SI.call(W, watch, 3000);
W._gcApxExtra = arr(W._gcApxExtra); W._gcApxExtra.push(rows);

W._gcDocRead = { run: drRun, open: drOpen, tier: ctTier, isSched: isSchedDoc, record: drRec, paint: drPaint,
  state: function(){ return { busy: DR.busy, runs: DR.runs, lastRun: DR.lastRun, errs: DR.errs, last: DR.last.slice() }; } };   /* patch CONTRACTREAD2 */
W._gcZipImport = { open: open, openFor: dshOpenFor, ds: function(){ return S ? S.ds || [] : []; }, dsRestore: dsRestore, dsPaint: dsPaint, openPlace: openPlace, match: match, placeByPath: placeByPath, bsLine: bsLine, bsCount: bsCount, bsConsensus: function(){ return S ? bsConsensus() : 0; }, words: function(t){ return zmWords(t, true); }, pdfMatch: function(t, c){ return zmText(t, c || null); }, internalWhy: internalWhy, guessCat: guessCat,
  folderRule: folderRule, docRec: docRec, recheck: { plan: rcPlan, apply: rcApply, undo: rcUndo, open: rcOpen, paint: rcPaint, last: function(){ return RC.last; } },   /* patch PORTALFIX */
  portalDocs: { paint: pdPaint, fetch: pdFetch, state: function(){ return PD; }, setSection: pdSetSection, material: pdMat, addMaterial: pdMatAdd },   /* patch PORTALFIX3 */
  contractFromText: contractFromText, contractFromRows: contractFromRows, ctPaint: ctPaint,
  schedFromText: schedFromText, rowsToItems: rowsToItems, ymd: ymd, readSched: readSched,   /* patch SCHEDNEWEST */
  refresh: function(){ return refresh(true); }, list: cache, items: items, canImport: canImport,
  state: function(){ return S ? { rows: S.rows.map(function(r){ return { path: r.path, name: r.name, size: r.size, pid: r.pid, auto: r.auto, cat: r.cat, coCat: r.coCat || '', portal: r.portal, portalWhy: r.portalWhy, portalRule: r.portalRule || '', bs: r.bs || null, certPay: !!r.certPay, subMoney: !!r.subMoney, scopeSubs: !!r.scopeSubs, scopeSub: r.scopeSub || '', share: r.share || '', shareWhy: r.shareWhy || '', std: r.std ? r.std.key : '', stdRule: r.std ? r.std.rule : '', ds: S.dsIx && S.dsIx['row:' + r.id] ? S.dsIx['row:' + r.id].m.status : '', subs: !!r.subs, sched: r.sched ? { on: r.sched.on, tent: r.sched.tent, n: r.sched.items.length, items: r.sched.items } : null }; }), mode: S.mode, busy: S.busy, done: !!S.done } : null; } };
try { console.log('[GC] 📦 Import ZIP of job files (💎 menu) — _gcZipImport'); } catch (e) {}
/* patch CODOCS: company library API */
})();
