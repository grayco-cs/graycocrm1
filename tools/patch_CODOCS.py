#!/usr/bin/env python3
"""patch CODOCS — 🏢 Company documents (not a job) from the 📦 Import ZIP dialog and 📂 Unsorted (owner 12/3: "some of these are
company documents overhead etc certifications" — ApprovalCertificate_…, LetterApproval_…, Logo_Use_GuideLines_… went to
"❓ needs a job").

  python3 tools/patch_CODOCS.py [index.html]

Where company documents live: the existing 📁 Company documents library (patch COMPANYDOCS — Docs → 📁 Company documents,
⚙ Admin → 📄 Company documents, _gcOpenCompanyDocuments()). Files go through the same file store as job files
(window._gcStoreFile → sb:crm-files/<sha256>.<ext>) and are listed by the server (gc-portal docs-*: admins + the office file and
remove — remove = archived, kept in the history; staff see "everyone on the staff" documents; never customers or subs).
This patch:
  1. COMPANYDOCS: two more folders — 🏅 Certifications & approvals, 📑 Overhead — and window._gcCompanyLib.{cats, guess,
     canFile, addFile, addRef, names} (the company categories, the name / text reader, filing one file).
  2. ZIPIMPORT: "🏢 Company documents (not a job)" in each file's and each folder's job pulldown, "🏢 All to company documents"
     in "Where do the files go?"; a company row shows the company categories and no portal box; the footer counts
     "N to company documents"; Import files them in the library (never on a job, never in ✅ Approvals' needs-a-job card).
     Automatic read: a file with no job PO / address / name match that reads as a company paper (certificate / approval /
     accreditation, license, logo / brand guidelines, GrayCo's W-9 or insurance, policies / handbook / safety program,
     overhead bills / leases / subscriptions) is suggested as 🏢 Company documents + a category. The office's 📥 Place sheet
     (✅ Approvals) offers the same choice.
  3. DOCUNIFY 📂 Unsorted "Put in →": "🏢 Company documents (not a job)" files it in the library and archives the job copy.
Only admins and the office see the company choice (the server checks the role again). Each anchor occurs exactly once; a
re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/* patch CODOCS: company library API */'
if MARK in src:
    print('already patched')
    sys.exit(0)


def rep(anchor, new, where=None):
    global src
    n = src.count(anchor)
    assert n == 1, ('anchor', anchor[:80], n)
    src = src.replace(anchor, new)


# ── 1. COMPANYDOCS: folders + the API ─────────────────────────────────────────────────────────────────────
rep("['licenses', '🪪', 'Licenses'], ['safety'", "['licenses', '🪪', 'Licenses'], ['certs', '🏅', 'Certifications & approvals'], ['safety'")
rep("['company', '🏢', 'Company info'], ['leadasb'", "['overhead', '📑', 'Overhead'], ['company', '🏢', 'Company info'], ['leadasb'")

LIB = r"""W._gcCompanyDocsForGC = forGC;
/* patch CODOCS: company library API — filing a company paper from the 📦 ZIP import / 📂 Unsorted (owner 12/3) */
var CO_CATS = [
  { key: 'certs', label: 'Certifications & approvals', folder: 'certs', kind: 'cert', access: 'all' },
  { key: 'licenses', label: 'Licenses', folder: 'licenses', kind: 'license', access: 'all' },
  { key: 'insurance', label: 'Insurance & bonding', folder: 'insurance', kind: 'other', access: 'all' },
  { key: 'tax', label: 'Tax & W-9', folder: 'tax', kind: 'other', access: 'office' },
  { key: 'brand', label: 'Brand & marketing', folder: 'marketing', kind: 'marketing', access: 'all' },
  { key: 'overhead', label: 'Overhead (bills, contracts, leases, subscriptions)', folder: 'overhead', kind: 'overhead', access: 'office' },
  { key: 'policies', label: 'Policies & safety', folder: 'safety', kind: 'safety', access: 'all' },
  { key: 'other', label: 'Other', folder: 'company', kind: 'other', access: 'all' }];
function coCat(k){ return CO_CATS.filter(function(c){ return c.key === k; })[0] || CO_CATS[CO_CATS.length - 1]; }
function coNorm(t){ return ' ' + String(t == null ? '' : t).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\.[a-z0-9]{1,5}$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' '; }
var CO_GC = /\bgray ?co\b/;
var CO_CERT = /\bcertificat(?:e|es|ion|ions)\b|\bcertified\b|\baccredit\w*|\bapproval (?:letter|certificate)\b|\bletter (?:of )?approval\b|\bapproved (?:installer|applicator|contractor|vendor|supplier)\b|\bpre ?qualif\w*/;
var CO_CERT_NOT = /\boccupancy\b|\bcompletion\b|\bsubstantial\b|\bpayment\b|\bpayroll\b|\bmail\w*|\bdelivery\b|\bwarrant\w*|\blien\b|\binsurance\b|\binsured\b|\bclearance\b|\btest\w*|\banalysis\b|\bdisposal\b|\bdestruction\b|\brecycl\w*|\binspection\b|\bpay app\b/;
var CO_SUBISH = /\bsubs?\b|subcontract\w*|\bfor gray ?co\b|\bto gray ?co\b|\bholder\b/;
/* {cat, why} when a file reads as GrayCo's own paper (certification, license, brand, W-9, insurance, policy, overhead); null otherwise */
function coGuess(p, text){
  var n = coNorm(p), gc = CO_GC.test(n), R = [
    ['brand', /\blogos?\b|\bbrand(?:ing)?\b|\bstyle guide|\bvisual identity\b|\bletterhead\b|\bbusiness cards?\b/.test(n), 'logo / brand guidelines'],
    ['tax', gc && /\bw ?9\b|\btaxpayer\b|\bein letter\b/.test(n) && !CO_SUBISH.test(n), 'GrayCo’s W-9 / tax paper'],
    ['insurance', (gc && /\bcoi\b|\binsurance\b|\bpolicy declarations?\b|\bdec page\b|\bumbrella\b|\bworkers comp\w*/.test(n) && !CO_SUBISH.test(n)) || /\bbonding\b|\bsurety\b|\bbond (?:capacity|letter)\b/.test(n), 'GrayCo’s insurance / bonding'],
    ['overhead', /\boverhead\b|\bsubscriptions?\b|\butilit(?:y|ies)\b|\b(?:electric|water|gas|phone|internet|cell|cellular) bill\b|\binternet\b|\boffice (?:lease|rent)\b|\blease agreement\b|\bsoftware\b|\bsaas\b|\bfleet\b|\bvehicle (?:lease|registration|payment)\b|\boffice supplies\b|\bjanitorial\b/.test(n), 'an overhead bill / contract'],
    ['licenses', /\blicen[cs]es?\b|\blicensed\b/.test(n) && !/\bdriver\w*/.test(n), 'a license'],
    ['certs', CO_CERT.test(n) && !CO_CERT_NOT.test(n), 'a certification / approval'],
    ['policies', /\bhandbook\b|\bpolicies\b|\bpolicy manual\b|\bcompany policy\b|\bcode of conduct\b|\bsafety (?:program|manual)\b|\bhazard communication\b|\brespiratory protection\b|\bdrug (?:free|testing)\b|\bemployee manual\b|\bstandard operating\b/.test(n), 'a company policy / safety program']];
  for (var i = 0; i < R.length; i++) if (R[i][1]) return { cat: R[i][0], why: R[i][2] + ' (file name)' };
  var t = text ? coNorm(String(text).slice(0, 20000)) : '';
  if (t && CO_GC.test(t) && !/\binsurance\b|\binsured\b|\bsubcontract\w*/.test(t) && /\bcertificate of (?:approval|accreditation|registration|achievement|qualification)\b|\bthis (?:is to )?certif(?:y|ies) that\b|\bhas been (?:approved|accredited|certified)\b/.test(t)) return { cat: 'certs', why: 'a certification / approval (text inside the PDF)' };
  return null;
}
function coAdd(o){
  if (!canEdit()) return Promise.reject(new Error('Only an admin or the office can file company documents.'));
  var c = coCat(o.cat), title = s(o.title) || s(o.name).replace(/\.[a-z0-9]{1,5}$/i, '') || c.label;
  return api({ action: 'docs-add', kind: c.kind, folder: c.folder, title: title.slice(0, 120), ref: o.ref, name: o.name, type: o.type || '', access: c.access, shareGc: false, sendToGcs: false, from: s(o.from) })
    .then(function(j){ if (CL.docs) CL.docs.push(Object.assign({ folder: c.folder, access: c.access, shareGc: false, current: true, name: o.name }, j.doc || {})); if (CL.ov || CL.box) refresh(); return { doc: j.doc || {}, folder: c.folder, cat: c.key, label: c.label }; });
}
W._gcCompanyLib.cats = function(){ return CO_CATS.map(function(c){ return { key: c.key, label: c.label, folder: c.folder, access: c.access }; }); };
W._gcCompanyLib.guess = coGuess;
W._gcCompanyLib.canFile = function(){ return signedIn() && canEdit(); };
W._gcCompanyLib.addRef = coAdd;   /* { ref, name, type, cat, title, from } → Promise<{ doc, folder, cat, label }> */
W._gcCompanyLib.addFile = function(file, o){ return storeFile(file).then(function(m){ return coAdd(Object.assign({}, o || {}, { ref: m.ref, name: m.name, type: m.type })); }); };
W._gcCompanyLib.names = function(){ return (CL.docs ? Promise.resolve(CL.docs) : refresh()).then(function(){ var h = {}; live().forEach(function(d){ if (d.name) h[low(d.name)] = 1; }); return h; }); };
W._gcCompanyLib.toast = toast;
"""
rep("W._gcCompanyDocsForGC = forGC;\n", LIB)

# ── 2. ZIPIMPORT ───────────────────────────────────────────────────────────────────────────────────────────
rep("var tx = await W._gcPdfText(by);", "var tx = await W._gcPdfText(by); r._tx = s(tx).slice(0, 20000);   /* patch CODOCS: the company reader looks too */")
rep("  msg('');\n}\nfunction applyMode(){", "  coSuggest();   /* patch CODOCS */\n  msg('');\n}\nfunction applyMode(){")
rep(">🚫 Leave this file out</option>');\n}", ">🚫 Leave this file out</option>' + coOpt(sel));   /* patch CODOCS */\n}")
rep("jobOpts('', '<option value=\"auto\" selected>🔎 Read each file and place it (automatic)</option>')",
    "jobOpts('', '<option value=\"auto\" selected>🔎 Read each file and place it (automatic)</option>' + coOpt('', true))")

ZHELP = r"""/* ── patch CODOCS (owner 12/3: "some of these are company documents overhead etc certifications"): 🏢 Company documents (not a job)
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
"""
rep("function rowHow(r){\n", ZHELP)
rep("var c = { go: 0, q: 0, skip: 0, dup: 0 };", "var c = { go: 0, q: 0, skip: 0, dup: 0, co: 0 };")
rep("S.rows.forEach(function(r){ if (r.pid === '__skip') c.skip++; else if (!r.pid) c.q++;",
    "S.rows.forEach(function(r){ if (r.pid === '__skip') c.skip++; else if (r.pid === '__co') c.co++; else if (!r.pid) c.q++;")
rep("(c.go + c.q ? '' : ' disabled') + '>⬆ Import ' + (c.go + c.q) + ' file' + (c.go + c.q === 1 ? '' : 's')",
    "(c.go + c.q + c.co ? '' : ' disabled') + '>⬆ Import ' + (c.go + c.q + c.co) + ' file' + (c.go + c.q + c.co === 1 ? '' : 's')")
rep("'<span class=\"mut\">' + c.go + ' to jobs · ' + c.q + ' need a job",
    "'<span class=\"mut\">' + c.go + ' to jobs · ' + (c.co ? c.co + ' to company documents · ' : '') + c.q + ' need a job")
rep("  L.innerHTML = h;\n  var c = counts();", "  L.innerHTML = h;\n  coDecorate(L);   /* patch CODOCS */\n  var c = counts();")
rep("if (!r.sched || r.pid === '__skip') return '';", "if (!r.sched || r.pid === '__skip' || r.pid === '__co') return '';")
rep("var dups = docIndex(await docsNow()), waiting = waitingIndex();",
    "var dups = docIndex(await docsNow()), waiting = waitingIndex();\n  var coN = 0, coHave = {};   /* patch CODOCS */\n  if (S.rows.some(function(r){ return r.pid === '__co'; }) && coLib()) { try { coHave = await coLib().names(); } catch (e) { warn(e); } }")
rep("      var blob = null;\n      if (!r.size) { blob = await r.get(); r.size = blob.size; }\n",
    "      var blob = null;\n      if (!r.size) { blob = await r.get(); r.size = blob.size; }\n"
    "      if (r.pid === '__co') { if (!blob) blob = await r.get(); var coE = await coFile(r, blob, i, coHave); batch.files.push(coE); if (coE.skipped) skipped++; else coN++; continue; }   /* patch CODOCS */\n")
rep("batch.counts = { placed: placed,", "batch.counts = { company: coN, placed: placed,")
rep("(queued ? '<br>❓ '", "(coN ? '<br>🏢 ' + coN + ' file' + (coN === 1 ? '' : 's') + ' filed in <b>Company documents</b> — staff only, not on any job, never in a portal. <button type=\"button\" class=\"btn\" data-zi=\"codocs\">🏢 Open Company documents</button>' : '') +\n    (queued ? '<br>❓ '")
rep("(queued ? ' · ' + queued + ' sent to the office' : '')", "(queued ? ' · ' + queued + ' sent to the office' : '') + (coN ? ' · ' + coN + ' to company documents' : '')")
rep("return f && f.ref && !f.pid && !f.dropped && !f.failed && !f.skipped;", "return f && f.ref && !f.pid && !f.company && !f.dropped && !f.failed && !f.skipped;   /* patch CODOCS: filed as a company document */")
rep("jobOpts('', '<option value=\"\">— pick the job —</option>')", "jobOpts('', '<option value=\"\">— pick the job —</option>' + coOpt(''))")
rep("function placeOne(b, fid, pid){\n", "function placeOne(b, fid, pid){\n  if (pid === '__co') return placeCo(b, fid);   /* patch CODOCS */\n")
rep("pid: r.pid, auto: r.auto, cat: r.cat,", "pid: r.pid, auto: r.auto, cat: r.cat, coCat: r.coCat || '',")

# ── 3. DOCUNIFY 📂 Unsorted "Put in →" ─────────────────────────────────────────────────────────────────────
rep("'<option value=\"internal\">Job documents (internal)</option>' +\n      C.map(",
    "'<option value=\"internal\">Job documents (internal)</option>' + (W._gcCompanyLib && W._gcCompanyLib.canFile && W._gcCompanyLib.canFile() ? '<option value=\"co\">🏢 Company documents (not a job)</option>' : '') +   /* patch CODOCS */\n      C.map(")
DU = r"""/* patch CODOCS: 📂 Unsorted → 🏢 Company documents (not a job): filed in the company library, the job's copy archived (kept, never purged) */
function toCompany(d){
  var pid = s(d.pid), L = W._gcCompanyLib, say = function(t){ try { (L && L.toast ? L.toast : function(){})(t); } catch (e) {} };
  if (!L || !L.addRef) return Promise.resolve(null);
  var g = null; try { g = L.guess(docName(d)); } catch (e) {}
  return ensureRef(d).then(function(ref){
    if (!ref) { say('This file is not stored yet — open it on the computer that added it, then try again.'); paintUnsorted(pid, true); return null; }
    return L.addRef({ ref: ref, name: docName(d), type: s(d.type), cat: g ? g.cat : 'other', from: 'unsorted' }).then(function(j){
      var at = nowIso(), by = me();
      return setDoc(d.id, function(q){ q.unsorted = false; q.archived = true; q.archivedAt = at; q.archivedBy = by; q.archivedWhy = 'moved to Company documents'; q.portalShare = false; q.portalLive = false; q.shareSubs = false;
        q.movedToCompany = { id: s(j.doc && j.doc.id), folder: j.folder, cat: j.cat, at: at, by: by }; }).then(function(){ say('🏢 ' + docName(d) + ' → Company documents › ' + j.label); paintUnsorted(pid, true); place(); return { company: j.folder }; });
    });
  }).catch(function(e){ say(e && e.message || 'Could not file it in Company documents.'); paintUnsorted(pid, true); return null; });
}
function putIn(d, v, auto){
  if (v === 'co') return toCompany(d);   /* patch CODOCS */
"""
rep("function putIn(d, v, auto){\n", DU)

rep("try { console.log('[GC] 📦 Import ZIP of job files (💎 menu) — _gcZipImport'); } catch (e) {}",
    "try { console.log('[GC] 📦 Import ZIP of job files (💎 menu) — _gcZipImport'); } catch (e) {}\n" + MARK)

assert '</script' not in LIB.lower() and '</script' not in ZHELP.lower() and '</script' not in DU.lower()
open(path, 'w', encoding='utf-8').write(src)
print('CODOCS ok')
