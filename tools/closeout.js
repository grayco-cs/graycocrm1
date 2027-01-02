/* __GC_PATCH_CLOSEOUT__ — 📦 CLOSEOUT on the job (owner 12/9): "Make sure closing documents can be easily accessed when jobs are finished
   on projects. All the closing warranty closing documents lien waivers o and m all that can be sent easily from documents on the Job if
   requested".
   WHERE: the job's documents (desk: a 📦 Closeout card under 🧭 Steps & papers; phone: 📄 Documents → 📦 Closeout), 🧰 Job tools →
     📄 Papers → "📦 Closeout docs" on a finished job (Completed / Closed / done …), and a small "📦 Closeout" on a finished job's row of the
     Projects list. All open the same sheet: window._gcCloseout.open(pid).
   THE SHEET: every closeout paper the job needs, from what the CRM already has (the job's files — the same list as 📄 Documents —
     signed papers, invoices, pay apps, permits, GrayCo Photos, the 🏁 Final walkthrough, 🧪 Materials & SDS), each with its status:
     ✓ On file · Missing · ✨ Can be made. ⬆ Upload adds a file to the job (private — not in the customer's portal until someone puts it
     there); ✨ Make it fills the CRM's own paper for the job (📚 Documents: warranty, final lien waivers, certificate of substantial
     completion, final inspection / walkthrough sign-off) and saves it on the job as a PDF (private too).
   SEND (✉️ Send closeout package): tick the papers, tick who gets it (the job's contacts: the customer, the GC's contacts, the owner's
     billing contact, the PM — nothing is ticked for you; or type an address), a short message you can change, attach the files (up to 5)
     or one combined PDF. It goes ONLY on your click, through the same staff e-mail path as 📄 Documents → ✉️ E-mail (send-email
     "jobshare": from your own GrayCo address, the server checks every file is this job's own and that a customer never gets a sub-cost
     paper; data-entry mode / the paused automations apply there exactly as before — nothing here goes around them). Each send is logged
     on the job (job.shareLog, closeout: true — and the server's gc_job_shares).
   Sub papers: a sub's invoice / bill / price is never listed here. Subs' and suppliers' lien waivers are listed, never ticked for you —
     a person picks them when the GC asks for them.
   ⬇ Download all (staff): one ZIP of the papers on file (patch FIELDDOCS' ZIP maker); 📄 One PDF: the ticked papers in one PDF with a
     cover page (pdf-lib, /vendor first).
   No pop-up dialogs, no timers that reach the cloud (the page is only looked at every 2 s), nothing goes to a customer by itself.
   API: window._gcCloseout = { open(pid), items(pid), rows(), finished(p), send(pid, o), combined(pid, keys), state() } */
(function(W){
'use strict';
if (W.__GC_PATCH_CLOSEOUT__) return; W.__GC_PATCH_CLOSEOUT__ = true;
var D = W.document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout, SI = W.__GC_NATIVE_SETINTERVAL__ || W.setInterval;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function num(v){ var n = parseFloat(v); return isFinite(n) ? n : 0; }
function nowIso(){ return new Date().toISOString(); }
function warn(e){ try { console.warn('[GC CLOSEOUT]', e && e.message || e); } catch (x) {} }
function C(){ return W._crm || {}; }
function proj(pid){ pid = s(pid); if (!pid) return null; var p = null; try { if (W._gcAut && W._gcAut.proj) p = W._gcAut.proj(pid); } catch (e) {} return p || arr(C().projects).filter(function(x){ return x && s(x.id) === pid; })[0] || (W._gcCurrentJob && s(W._gcCurrentJob.id) === pid ? W._gcCurrentJob : null); }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function myName(){ var e = myEmail(), u = arr(C().users).filter(function(x){ return e && low(x.email) === e; })[0]; return u ? s(u.name) : e; }
function token(){ try { var x = W.__GC_AUTH__ && W.__GC_AUTH__.session && W.__GC_AUTH__.session(); if (x && x.access_token) return x.access_token; } catch (e) {} try { return (JSON.parse(W.localStorage.getItem('gc_auth_v1') || 'null') || {}).access_token || ''; } catch (e) { return ''; } }
function okMail(v){ return /^[^@\s,;]+@[^@\s,;]+\.[a-z]{2,}$/i.test(s(v)); }
var S = { opens: 0, sends: [], gens: 0, ups: 0, zips: 0, pdfs: 0, pid: '', items: [], sel: {}, errs: [] };

/* ── finished? ── */
var DONE = /complet|closed|close-?out|finish|^done$|warrant|archiv/i, DEAD = /lost|dead|cancel|declin/i;
function finished(p){
  if (!p || p.deleted === true) return false;
  var st = low(p.status) + ' ' + low(p.jobStage || p.stage);
  if (DEAD.test(st)) return false;
  return DONE.test(low(p.status)) || /complet|closed|close-?out|finish/i.test(low(p.jobStage || p.stage)) || !!p.closeout || (num(p.pct) >= 100 && !!s(p.completedAt || p.completionDate));
}
function nearDone(p){ return finished(p) || (!!p && !DEAD.test(low(p.status)) && (/punch|substantial|final/i.test(low(p.status) + ' ' + low(p.jobStage || p.stage)) || num(p.pct) >= 95)); }
function group(p){ try { if (W._gcJA && W._gcJA.groupOf) return s(W._gcJA.groupOf(p)); } catch (e) {} return /commercial|industrial/i.test(s(p.type) + ' ' + s(p.jobType)) ? 'commercial' : /insur|claim|restor|roof/i.test(s(p.type) + ' ' + s(p.jobType)) ? 'insurance' : 'residential'; }
function payOk(p){ try { return !!(W._gcPayApps && W._gcPayApps.show(p)); } catch (e) { return false; } }   /* patch PAYAPPINV */
function lab(r, p){ return r.k === 'final_bill' && !payOk(p) ? 'Final invoice' : r.l; }
function commercial(p){ return group(p) === 'commercial' || p.isCommercial === true || p.gcJob === true || arr(p.payApps).length > 0; }

/* ── what a closeout needs (in this order) ── */
var ROWS = [
  { k: 'warranty', ic: '🛡', l: 'Warranty letter / certificate', hint: 'GrayCo\'s workmanship warranty for this job — the template for the job\'s type (👁 to see it, change the type or set the contract\'s term).',
    gen: function(p){ var W2 = W._gcWarranty, t = ''; try { t = W2 ? W2.typeLabel(W2.pick(p)) : ''; } catch (e) {} return [{ uid: 'gen:warranty', l: 'Warranty' + (t ? ' (' + t + ')' : '') }]; } },   /* patch WARRANTY: one warranty, per job type */
  { k: 'lien_ours', ic: '📜', l: 'Final lien waiver — GrayCo (conditional / unconditional)', hint: 'Conditional with the final pay request; unconditional once the final payment is in.',
    gen: function(){ return [{ uid: 'gen:lien_cond_final_gc', l: 'Conditional final' }, { uid: 'gen:lien_uncond_final_gc', l: 'Unconditional final' }]; } },
  { k: 'lien_subs', ic: '🧾', l: 'Lien waivers from subs & suppliers', hint: 'The ones collected from the subs and suppliers on this job. Never ticked for you — tick them when the GC asks; they can go only to the job\'s GC side (never to a homeowner). W-9s and sub invoices never go.', staff: true },
  { k: 'om', ic: '📘', l: 'O&M manuals · product data · manufacturer warranties · SDS', hint: 'Operation & maintenance manuals, product data / spec sheets, manufacturers\' warranties (passed through — GrayCo does not extend them), safety data sheets, care guides.' },
  { k: 'asbuilt', ic: '📐', l: 'As-builts / plans', hint: 'Record drawings and the final plans.' },
  { k: 'inspect', ic: '🏛', l: 'Final inspection · permits · C.O.', hint: 'The final inspection, the permit card(s), the certificate of occupancy.' },
  { k: 'subst', ic: '🏁', l: 'Certificate of substantial completion', hint: 'Signed by the owner / GC.', gen: function(){ return [{ uid: 'gen:cert_completion', l: 'Certificate' }]; } },
  { k: 'punch', ic: '✅', l: 'Punch list sign-off', hint: 'The final walkthrough the customer signed.', gen: function(){ return [{ uid: 'gen:final_inspection', l: 'Sign-off sheet' }]; } },
  { k: 'final_bill', ic: '💵', l: 'Final pay app / invoice', hint: 'The final application for payment (G702 / G703) or the final invoice.' },
  { k: 'coi', ic: '📋', l: 'COI · W-9', hint: 'GrayCo\'s certificate of insurance and W-9 (📚 Company Documents). The sharing rule keeps any paper named W-9 from a customer — hand it over yourself if asked.' },
  { k: 'photos', ic: '📸', l: 'Photos', hint: 'Finished-work photos the customer may see (GrayCo Photos).' }
];
function rowOf(k){ return ROWS.filter(function(r){ return r.k === k; })[0] || null; }
function txt(it){ var d = it.d || {}; return low([it.t, it.name, d.name, d.fileName, d.title, d.cat, d.category, d.kind, d.source, d.tag].concat(arr(d.labels)).join(' ')); }
function isSubPaper(it){ var d = it.d || {}, t = txt(it); return !!s(d.subId || d.subName || d.vendorId || d.supplier) || it.k === 'coi' || (/\bsubs?\b|subcontractor|supplier|vendor/.test(t) && !/grayco/.test(t)); }
function classify(it){
  var d = it.d || {}, t = txt(it);
  if (s(d.closeout) && rowOf(s(d.closeout))) return s(d.closeout);
  if (it.k === 'est' || it.k === 'sign' && /contract|proposal|estimate/.test(t)) return '';
  if (/lien|waiver/.test(t)) return isSubPaper(it) ? 'lien_subs' : 'lien_ours';
  if (/substantial completion|certificate of completion/.test(t)) return 'subst';
  if (/punch|walk-?\s?through|final inspection sign/.test(t)) return 'punch';
  if (it.k === 'permit' || /inspection|permit|occupancy|\bc\.\s?o\.\s/.test(t)) return 'inspect';
  if (/warrant/.test(t) && /manufactur|\bmfg\b|product|shingle|system warranty/.test(t)) return 'om';   /* a manufacturer's warranty: with the product papers (GrayCo's own warranty is its own row) */
  if (/warrant/.test(t)) return 'warranty';
  if (/\bo\s?&\s?m\b|o&amp;m|operations? (and|&) maint|maintenance manual|\bmanuals?\b|product data|data sheets?|\bsds\b|safety data|spec(ification)?s? sheets?|cut sheets?|care guide|submittals?/.test(t)) return 'om';
  if (it.k === 'plan' || /as[- ]?builts?|record drawings?/.test(t) || it.g === 'plans') return 'asbuilt';
  if (it.k === 'inv' || /pay ?app|application (and certificate )?for payment|g70[23]|retainage|final payment|sworn statement|affidavit/.test(t) || (/invoice/.test(t) && !isSubPaper(it))) return 'final_bill';
  if (it.k === 'coi' || /\bcoi\b|certificate of insurance|insurance cert|\bw-?9\b/.test(t)) return 'coi';
  return '';
}
/* a sub's / supplier's lien waiver (never a W-9, invoice, bill, quote or price): may go to the job's GC side when a person ticks it
   (the server's _lib/jobshare.js subWaiver / gcSide, send-email "jobshare" with closeout: true) */
var SW_BAD = /\bw-?9\b|\binvoice|\bbill(s|ing)?\b|\bquote|\bbid\b|\bprice|\bpricing|\bcost|\bstatement|\bpayroll|\bprofit|\bmargin|\bagreement|\bcontract\b|\bpay\s*app/i;
function subWaiver(it){ var d = it.d || {}, t = txt(it); return it.row === 'lien_subs' && ['doc', 'jfile', 'jdoc'].indexOf(it.k) >= 0 && d.type !== 'sub' && !s(d.subInvId) && /\blien\b/.test(t) && /waiver|release/.test(t) && !SW_BAD.test(t); }
function gcJob(p){ return !!p && (p.gcJob === true || arr(p.gcContacts).length > 0 || !!s(p.gcName || p.generalContractor || p.gcEmail)); }
/* the server's sharing rule (FIELDSIMPLE's copy of _lib/jobshare.js): why a paper may not go to a customer ('' = it may) */
var SUBCOST = /\bsub(?:contractor)?s?['’]?\s*(?:[a-z]+\s+){0,2}(?:bill|invoice|agreement|contract|quote|bid|price|pricing|cost|costs|pay|payment|draw|statement|lien)s?\b|\b(?:bill|invoice|quote|bid|statement)s?\s+from\s+(?:the\s+)?(?:sub|vendor)|\bprofit\b|\bmargin\b|\bjob\s*cost|\bcost\s*(?:sheet|report|breakdown)|\bw-?9\b|\bpayroll\b|\bsub[-\s]?costs?\b|\bour\s+cost\b/i;
function custBlock(it){
  try { var R = W._gcFieldSimple && W._gcFieldSimple.rules; if (R && typeof R.blockFor === 'function') return s(R.blockFor('customer', it)); } catch (e) {}
  var d = it.d || {};
  if (it.subCost === true || d.type === 'sub' || SUBCOST.test(txt(it))) return 'a sub-cost paper never goes to a customer';
  return it.custOk === false ? 'kept from the customer' : '';
}
/* a sub's bill / invoice / price: never on this sheet (a paper that is ONLY sub cost — not a lien waiver) */
function subCostOnly(it){ var d = it.d || {}; return d.type === 'sub' || s(d.subInvId) || (it.k === 'inv' && d.type === 'sub') || (/\b(?:bill|invoice|quote|bid|price|pricing|statement)s?\b/i.test(txt(it)) && isSubPaper(it) && !/lien|waiver/.test(txt(it))) || /\bprofit\b|\bmargin\b|job\s*cost|payroll/i.test(txt(it)); }
function extOf(it){ var n = low(it.name || (it.d && (it.d.name || it.d.fileName)) || ''), m = /\.([a-z0-9]{2,5})$/.exec(n); if (m) return m[1]; m = /\.([a-z0-9]{2,5})$/i.exec(s(it.ref)); if (m) return low(m[1]); var ty = low(it.d && (it.d.type || it.d.mime)); return /pdf/.test(ty) ? 'pdf' : /png/.test(ty) ? 'png' : /jpe?g/.test(ty) ? 'jpg' : /html/.test(ty) ? 'html' : ''; }
function attachable(it){ return !!it.file && !it.big && it.k !== 'plan' && it.k !== 'link' && /^(pdf|png|jpe?g)$/.test(extOf(it)); }

/* ── the job's papers (patch FIELDDOCS' list = FIELDPORTAL2's + FIELDSIMPLE's sources) + GrayCo Photos ── */
function photoRecs(pid){
  var L = []; try { L = arr(W._gcPhotos && W._gcPhotos.records ? W._gcPhotos.records() : []); } catch (e) {}
  var seen = {};
  return L.filter(function(r){ if (!r || r.deleted === true || r.source === 'ccflag' || s(r.jobId) !== s(pid) || !s(r.ref) || seen[r.id]) return false; seen[r.id] = 1;
    var cu = false; try { cu = W._gcPhotos && W._gcPhotos.sharedOf ? !!W._gcPhotos.sharedOf(r) : (r.shared === true || (r.shared == null && s(r.tag) !== 'Damage')); } catch (e) {}
    return cu; }).sort(function(a, b){ return s(a.at) < s(b.at) ? 1 : -1; });
}
function items(pid){
  var F = W._gcFieldDocs;
  var P = F && typeof F.items === 'function' ? Promise.resolve(F.items(pid)).then(arr, function(){ return []; }) : Promise.resolve([]);
  return P.then(function(L){
    var out = [], seen = {};
    L.forEach(function(x){
      if (!x || !x.key || seen[x.key]) return;
      var it = Object.assign({}, x); it.row = classify(it);
      if (!it.row || subCostOnly(it)) return;
      seen[x.key] = 1; it.why = custBlock(it); it.att = attachable(it); it.subWaiver = subWaiver(it); out.push(it);
    });
    photoRecs(pid).slice(0, 24).forEach(function(r){
      var key = 'photo:' + s(r.id); if (seen[key]) return; seen[key] = 1;
      out.push({ k: r.source === 'customer' ? 'cphoto' : 'photo', id: s(r.id), key: key, row: 'photos', t: (s(r.tag) || 'Photo') + (s(r.note) ? ' — ' + s(r.note).slice(0, 50) : ''), at: s(r.at), ref: s(r.ref), file: true, photo: true, custOk: true,
        name: (s(r.fileName) || ((s(r.tag) || 'photo') + ' ' + s(r.at).slice(0, 10) + ' ' + s(r.id).slice(-4) + '.jpg')).replace(/[\\/:*?"<>|]+/g, '-'), d: { name: s(r.fileName), type: 'image/jpeg', tag: s(r.tag) }, why: '', att: true });
    });
    return out;
  });
}
/* the extra "on file" facts that are not a file (the signed walkthrough, the queued pay apps, materials on the job) */
function facts(p){
  var f = {};
  try { if (W._gcA8 && W._gcA8.wt && W._gcA8.wt.signed && W._gcA8.wt.signed(p)) f.punch = '✓ The customer signed the 🏁 Final walkthrough'; } catch (e) {}
  if (!f.punch && p.walkthrough && p.walkthrough.signed) f.punch = '✓ The customer signed the 🏁 Final walkthrough';
  var apps = arr(p.payApps).filter(function(a){ return a && !a.removed && a.status !== 'draft'; });
  if (apps.length) f.final_bill = apps.length + ' pay app' + (apps.length === 1 ? '' : 's') + ' made' + (payOk(p) ? ' (🏗 Pay apps)' : '');
  var mats = arr(p.materials).filter(function(m){ return m && m.status !== 'removed'; });
  if (mats.length) f.om = mats.length + ' material' + (mats.length === 1 ? '' : 's') + ' on the job in 🧪 Materials & SDS (their SDS links are there)';
  return f;
}

/* ── storing a paper on the job (private: not in the portal) ── */
function store(p, blob, name, rowK, how){
  if (typeof W._gcStoreFile !== 'function') return Promise.reject(new Error('The file store is not ready — reload and try again.'));
  var type = blob.type || (/\.pdf$/i.test(name) ? 'application/pdf' : /\.png$/i.test(name) ? 'image/png' : /\.jpe?g$/i.test(name) ? 'image/jpeg' : 'application/octet-stream');
  var file; try { file = blob instanceof W.File && blob.name === name ? blob : new W.File([blob], name, { type: type }); } catch (e) { file = blob; }
  return Promise.resolve(W._gcStoreFile(file, { kind: 'doc', pid: s(p.id), name: name })).then(function(meta){
    if (!meta || !meta.ref) throw new Error('The file was not stored — check the signal and try again.');
    var now = nowIso(), rec = { id: 'co_' + rowK + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), pid: s(p.id), name: name, cat: 'Closeout', closeout: rowK, type: type, size: meta.size || blob.size || 0,
      ref: meta.ref, hash: meta.hash || '', uploaded: now.slice(0, 10), uploadedAt: now, by: myName(), portalShare: false, source: 'closeout-' + how, savedAt: now, updatedAt: now };
    var add = W._gcAut && W._gcAut.addJobDoc;
    if (typeof add !== 'function') throw new Error('Reload the page and try again.');
    return Promise.resolve(add(rec)).then(function(){ return rec; });
  });
}
function loadScript(urls){
  urls = [].concat(urls);
  return new Promise(function(res, rej){
    var i = 0; (function next(){ if (i >= urls.length) return rej(new Error('could not load')); var sc = D.createElement('script'); sc.src = urls[i++]; sc.onload = function(){ res(); }; sc.onerror = function(){ sc.remove(); next(); }; D.head.appendChild(sc); })();
  });
}
function pdfLib(){ if (W.PDFLib) return Promise.resolve(W.PDFLib); return loadScript(['/vendor/pdf-lib-1.17.1.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js']).then(function(){ if (!W.PDFLib) throw new Error('PDF maker not loaded'); return W.PDFLib; }); }
function h2p(){ if (W.html2pdf) return Promise.resolve(W.html2pdf); return loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js').then(function(){ if (!W.html2pdf) throw new Error('no html2pdf'); return W.html2pdf; }); }
function htmlToPdf(h, name){
  return h2p().then(function(lib){
    var holder = D.createElement('div'); holder.className = 'gccl-pdfh'; holder.style.cssText = 'position:fixed;left:-99999px;top:0;width:816px;background:#fff';
    holder.innerHTML = W._gcPdfHolderHtml ? W._gcPdfHolderHtml(h, '.gccl-pdfh') : h; D.body.appendChild(holder);
    var opt = { margin: 0, filename: name, image: { type: 'jpeg', quality: 0.95 }, html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' }, jsPDF: { unit: 'pt', format: 'letter', orientation: 'portrait' } };
    return Promise.resolve(lib().set(opt).from(holder).toPdf().get('pdf')).then(function(pdf){ try { holder.remove(); } catch (e) {} return pdf.output('blob'); }, function(e){ try { holder.remove(); } catch (x) {} throw e; });
  });
}
/* ✨ Make it: the CRM's own paper (📚 Documents), filled for the job → a PDF on the job */
function generate(pid, rowK, uid){
  var p = proj(pid), D3 = W._gcDocs3; if (!p) return Promise.reject(new Error('Open the job first.'));
  if (!D3 || typeof D3.html !== 'function') return Promise.reject(new Error('📚 Documents is still loading — try again in a moment.'));
  return Promise.resolve(D3.entry ? D3.entry(uid) : null).then(function(e){
    var title = (s(e && e.title) || (rowOf(rowK) || {}).l || 'Document').replace(/\s*\([^)]*\)\s*$/, '');   /* "Warranty (per job type …)" → "Warranty" */
    return Promise.resolve(D3.html(uid, s(p.id), true)).then(function(h){
      if (!h) throw new Error('Could not fill "' + title + '" for this job.');
      var name = (title + ' — ' + s(p.name)).replace(/[\\/:*?"<>|]+/g, '-').slice(0, 120) + '.pdf';
      return htmlToPdf(h, name).then(function(blob){ return store(p, blob, name, rowK, 'made'); }, function(err){
        /* no PDF maker on this computer: the filled page goes on the job (📚 Documents' ＋ Add to job) */
        if (typeof D3.addToJob !== 'function') throw err;
        return Promise.resolve(D3.addToJob(uid, s(p.id))).then(function(d){ if (!d) throw new Error('Could not make "' + title + '".'); return Object.assign({ pageOnly: true }, d); });
      });
    });
  }).then(function(rec){ S.gens++; return rec; });
}

/* ── one PDF of the ticked papers (a cover page first) ── */
function winAnsi(t){ return s(t).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/·/g, '-').replace(/[^\x20-\x7e -ÿ]/g, '').trim(); }
function blobOf(it){ var F = W._gcFieldDocs; if (F && F.blobOf) return Promise.resolve(F.blobOf(it)); if (it.ref && W._gcFileBlob) return Promise.resolve(W._gcFileBlob(it.ref)); return Promise.reject(new Error('no file')); }
function combined(pid, list){
  var p = proj(pid); if (!p) return Promise.reject(new Error('Open the job first.'));
  return pdfLib().then(function(L){
    return L.PDFDocument.create().then(function(doc){
      return doc.embedFont(L.StandardFonts.Helvetica).then(function(font){
        return doc.embedFont(L.StandardFonts.HelveticaBold).then(function(bold){
          var pg = doc.addPage([612, 792]), y = 740, put = function(t, sz, f, x){ t = winAnsi(t); if (!t) return; pg.drawText(t.slice(0, 110), { x: x || 54, y: y, size: sz || 11, font: f || font, color: L.rgb(0.1, 0.12, 0.16) }); y -= (sz || 11) + 7; };
          put('Closeout package', 22, bold); y -= 4;
          put(s(p.name), 14, bold); if (s(p.address)) put(s(p.address), 11);
          var pl = W._gcPoLine ? W._gcPoLine(p) : (s(p.autoPO) ? 'Our PO: ' + s(p.autoPO) : ''); if (pl) put(pl, 11);
          put('GrayCo Construction Services, LLC - ' + window._gcDay(), 10); y -= 10;
          put('Contents', 13, bold);
          var skipped = [], k = 0;
          list.forEach(function(it, i){ if (y > 60) put((i + 1) + '. ' + lab(rowOf(it.row) || {}, p) + ' - ' + s(it.name), 10); });
          return (function next(){
            if (k >= list.length) return null;
            var it = list[k++], ex = extOf(it);
            return blobOf(it).then(function(b){ return b.arrayBuffer(); }).then(function(buf){
              if (ex === 'pdf') return L.PDFDocument.load(buf, { ignoreEncryption: true }).then(function(src){ return doc.copyPages(src, src.getPageIndices()).then(function(ps){ ps.forEach(function(x){ doc.addPage(x); }); }); });
              if (/^(png|jpe?g)$/.test(ex)) return (ex === 'png' ? doc.embedPng(buf) : doc.embedJpg(buf)).then(function(img){ var pp = doc.addPage([612, 792]), sc = Math.min(540 / img.width, 700 / img.height, 1); pp.drawImage(img, { x: (612 - img.width * sc) / 2, y: (792 - img.height * sc) / 2, width: img.width * sc, height: img.height * sc }); });
              skipped.push(it.name);
            }).then(null, function(){ skipped.push(it.name); }).then(next);
          })().then(function(){ return doc.save(); }).then(function(bytes){ S.pdfs++; return { blob: new Blob([bytes], { type: 'application/pdf' }), skipped: skipped }; });
        });
      });
    });
  });
}

/* ── who can get it: the job's contacts (a person ticks them) ── */
function contacts(p){
  var out = [], seen = {}, add = function(name, email, role, side, gc){ email = low(email); if (!okMail(email) || seen[email]) return; seen[email] = 1; out.push({ name: s(name) || email, email: email, role: role, side: side, gc: !!gc }); }, gj = gcJob(p);
  var c = null; try { c = W._gcAut && W._gcAut.customerFor ? W._gcAut.customerFor(p) : null; } catch (e) {}
  add(p.client || (c && c.name), p.clientEmail || p.customerEmail || p.email, gj ? 'Customer (GC job)' : 'Customer', 'customer', gj);
  if (c) add(c.name || c.company, c.email, 'Customer', 'customer', gj);
  arr(p.gcContacts).forEach(function(x){ if (x && x.active !== false) add(x.name, x.email, 'GC' + (s(x.role) ? ' · ' + s(x.role) : ''), 'customer', true); });
  var g = (c && c.gcInfo) || {}; if (g.billingEmail) add(g.billingContact || (c && (c.company || c.name)), g.billingEmail, 'Owner / GC billing', 'customer', true);
  if (p.gcEmail) add(p.gcContact || p.gc, p.gcEmail, 'GC', 'customer', true);
  if (p.ownerEmail) add(p.ownerName || p.owner, p.ownerEmail, 'Owner', 'customer', gj);
  var pm = arr(C().users).filter(function(u){ return u && s(p.pm) && low(u.name) === low(p.pm); })[0]; if (pm) add(pm.name, pm.email, 'PM (GrayCo)', 'staff');
  return out;
}

/* ═════ the sheet ═════ */
function css(){
  if (D.getElementById('gc-closeout-css')) return;
  var st = D.createElement('style'); st.id = 'gc-closeout-css';
  st.textContent = [
    '.gccl-ov{position:fixed;inset:0;z-index:2147483000;background:rgba(15,23,42,.45);display:flex;justify-content:center;align-items:flex-start;padding:24px 16px;overflow-y:auto;box-sizing:border-box;font:14px Inter,-apple-system,Arial,sans-serif;color:#0f172a}',
    '.gccl-ov *{box-sizing:border-box}.gccl-in{background:#fff;border-radius:14px;width:100%;max-width:860px;padding:14px 16px 18px;box-shadow:0 14px 44px rgba(0,0,0,.28)}',
    '.gccl-hd{display:flex;align-items:center;gap:8px}.gccl-hd b{flex:1;min-width:0;font-size:18px;overflow-wrap:anywhere}.gccl-x{min-width:44px;min-height:44px;border:1px solid #cbd5e1;border-radius:10px;background:#fff;font-size:18px;cursor:pointer}',
    '.gccl-sub{color:#475569;font-size:12.5px;margin:2px 0 10px;overflow-wrap:anywhere}',
    '.gccl-bar{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 8px}.gccl-in button,.gccl-up{min-height:40px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:9px;padding:6px 12px;font:700 13px Inter,Arial,sans-serif;cursor:pointer;display:inline-flex;align-items:center;gap:4px}',
    '.gccl-in button.pri{background:#7c3aed;border-color:#7c3aed;color:#fff}.gccl-in button:disabled{opacity:.55;cursor:default}',
    '.gccl-st{min-height:1.2em;font-size:13px;margin:4px 0 8px;color:#166534;overflow-wrap:anywhere}.gccl-st.bad{color:#b91c1c}',
    '.gccl-row{border:1px solid #e2e8f0;border-radius:12px;padding:10px 12px;margin:0 0 8px}.gccl-row.miss{border-left:4px solid #d97706}.gccl-row.ok{border-left:4px solid #16a34a}',
    '.gccl-rh{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px}.gccl-rh b{flex:1 1 220px;min-width:0;overflow-wrap:anywhere}.gccl-rh .ic{font-size:18px}',
    '.gccl-chip{font:800 11.5px Inter,Arial,sans-serif;border-radius:999px;padding:2px 9px;white-space:nowrap}.gccl-chip.ok{background:#dcfce7;color:#166534}.gccl-chip.miss{background:#fef3c7;color:#92400e}.gccl-chip.gen{background:#ede9fe;color:#5b21b6}',
    '.gccl-hint{color:#64748b;font-size:12px;margin:3px 0 4px}.gccl-fact{color:#166534;font-size:12.5px;font-weight:700;margin:3px 0}',
    '.gccl-f{list-style:none;margin:4px 0;padding:0}.gccl-f li{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;padding:4px 0;border-top:1px solid #f1f5f9}.gccl-f label{flex:1 1 200px;min-width:0;display:flex;gap:8px;align-items:center;overflow-wrap:anywhere;min-height:36px}',
    '.gccl-f input[type=checkbox]{width:20px;height:20px;flex:0 0 auto}.gccl-f small{color:#64748b}.gccl-f .lock{color:#991b1b;font-size:11.5px;font-weight:700}',
    '.gccl-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.gccl-up input{display:none}',
    '.gccl-send{border:2px solid #7c3aed;border-radius:12px;padding:12px;margin:10px 0}.gccl-send h4{margin:0 0 6px;font-size:15px}',
    '.gccl-send label.t{display:block;font-weight:700;font-size:12.5px;margin:8px 0 3px}.gccl-send input[type=text],.gccl-send input[type=email],.gccl-send textarea{width:100%;border:1px solid #cbd5e1;border-radius:8px;padding:8px 10px;font:14px Inter,Arial,sans-serif;min-height:40px}',
    '.gccl-to{display:flex;align-items:center;gap:8px;min-height:40px;border-top:1px solid #f1f5f9;overflow-wrap:anywhere}.gccl-to input{width:20px;height:20px;flex:0 0 auto}.gccl-to small{color:#64748b}',
    '.gccl-mode{display:flex;flex-wrap:wrap;gap:6px 16px;margin:6px 0}.gccl-mode label{display:flex;gap:6px;align-items:center;min-height:36px}',
    '.gccl-log{font-size:12.5px;color:#334155;margin-top:8px}.gccl-log li{margin:2px 0;overflow-wrap:anywhere}',
    '.gccl-card{background:#fff;border:1px solid #e2e8f0;border-left:4px solid #7c3aed;border-radius:12px;padding:10px 12px;margin:0 0 10px;font:14px Inter,Arial,sans-serif;color:#0f172a;display:flex;flex-wrap:wrap;align-items:center;gap:8px}',
    '.gccl-card .m{flex:1 1 260px;min-width:0;color:#334155;font-size:13px}.gccl-card button{min-height:36px;border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:5px 12px;font:700 13px Inter,Arial,sans-serif;cursor:pointer}.gccl-card button.pri{background:#7c3aed;border-color:#7c3aed;color:#fff}',
    '.gccl-pl{margin-left:6px;border:1px solid #c4b5fd;background:#f5f3ff;color:#5b21b6;border-radius:999px;padding:1px 8px;font:700 11px Inter,Arial,sans-serif;cursor:pointer;vertical-align:middle}',
    '@media (max-width:600px){.gccl-ov{padding:0}.gccl-in{border-radius:0;min-height:100%;padding:10px 12px 18px}}'
  ].join('\n');
  (D.head || D.documentElement).appendChild(st);
}
function stat(o, t, bad){ var e = o && o.querySelector('[data-cl-st]'); if (e) { e.className = 'gccl-st' + (bad ? ' bad' : ''); e.innerHTML = t; } }
function dateOf(v){ var t = s(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : ''; }
function rowsHtml(p, L){
  var F = facts(p), h = '';
  ROWS.forEach(function(r){
    var mine = L.filter(function(it){ return it.row === r.k; }), gens = r.gen ? r.gen(p) : [], fact = F[r.k] || '';
    var on = mine.length > 0 || !!fact, chip = on ? '<span class="gccl-chip ok">✓ On file' + (mine.length ? ' (' + mine.length + ')' : '') + '</span>' : gens.length ? '<span class="gccl-chip gen">✨ Can be made</span>' : '<span class="gccl-chip miss">Missing</span>';
    h += '<div class="gccl-row ' + (on ? 'ok' : 'miss') + '" data-row="' + r.k + '" data-status="' + (on ? 'on' : gens.length ? 'gen' : 'missing') + '"><div class="gccl-rh"><span class="ic">' + r.ic + '</span><b>' + esc(lab(r, p)) + '</b>' + chip + '</div>' +
      '<div class="gccl-hint">' + esc(lab(r, p) === r.l ? r.hint : 'The final invoice.') + '</div>' + (fact ? '<div class="gccl-fact">' + esc(fact) + '</div>' : '');
    if (mine.length) h += '<ul class="gccl-f">' + mine.map(function(it){
      var cant = it.why ? '🔒 ' + it.why : !it.att ? (it.big ? 'big plan set — ⬇ download' : 'not a PDF / photo — cannot be attached') : '';
      return '<li data-key="' + esc(it.key) + '"><label><input type="checkbox" data-cl-ck="' + esc(it.key) + '"' + (S.sel[it.key] ? ' checked' : '') + '> <span>' + esc(it.name || it.t) + (r.staff ? ' <small>(sub / supplier paper)</small>' : '') + '</span></label>' +
        (dateOf(it.at) ? '<small>' + esc(dateOf(it.at)) + '</small>' : '') + (cant ? '<span class="lock">' + esc(cant) + '</span>' : '') + (it.file && !it.big ? '<button type="button" data-cl-a="dl" data-key="' + esc(it.key) + '" aria-label="Download ' + esc(it.name) + '">⬇</button>' : '') + '</li>';
    }).join('') + '</ul>';
    h += '<div class="gccl-acts">' + gens.map(function(g){ return '<button type="button" data-cl-a="gen" data-row="' + r.k + '" data-uid="' + esc(g.uid) + '">✨ Make ' + esc(g.l) + '</button>'; }).join('') +
      '<label class="gccl-up"><input type="file" multiple accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" data-cl-up="' + r.k + '">⬆ Upload</label>' +
      (r.k === 'warranty' && W._gcWarranty ? '<button type="button" data-cl-a="wy">👁 Type, term & preview</button>' : '') +
      (r.k === 'punch' && W._gcA8 && W._gcA8.wt ? '<button type="button" data-cl-a="wt">🏁 Final walkthrough</button>' : '') +
      (r.k === 'final_bill' && payOk(p) && W._gcA8 && W._gcA8.payApp ? '<button type="button" data-cl-a="payapps">🏗 Pay apps</button>' : '') +
      (r.k === 'om' && W._gcSds && W._gcSds.open && (!W._gcSdsCo || !W._gcSdsCo.jobOk || W._gcSdsCo.jobOk(p)) ? '<button type="button" data-cl-a="sds">🧪 Materials & SDS</button>' : '') +
      (r.k === 'photos' && W._gcPhotos && W._gcPhotos.open ? '<button type="button" data-cl-a="photos">📸 GrayCo Photos</button>' : '') + '</div></div>';
  });
  return h;
}
function logHtml(p){
  var l = arr(p.shareLog).filter(function(x){ return x && x.closeout; }).slice(-12).reverse();
  if (!l.length) return '';
  return '<b>Sent before</b><ul>' + l.map(function(x){ return '<li>' + esc(s(x.at).slice(0, 16).replace('T', ' ')) + ' — ' + esc(x.by) + ' → ' + esc(x.toName || x.to) + ' · ' + arr(x.docs).length + ' paper' + (arr(x.docs).length === 1 ? '' : 's') + (x.combined ? ' (one PDF)' : '') + '</li>'; }).join('') + '</ul>';
}
function sendHtml(p){
  var cs = contacts(p), sel = picked();
  var tpl = W._gcPoLine ? W._gcPoLine(p, true) : '';
  var msg = 'Hello,\n\nAttached are the closeout documents for ' + s(p.name) + (tpl ? ' (' + tpl + ')' : '') + '. Please let us know if you need anything else to close out the job.\n\nThank you,\n' + myName() + '\nGrayCo Construction Services';
  return '<h4>✉️ Send closeout package</h4><div class="gccl-hint">' + sel.length + ' paper' + (sel.length === 1 ? '' : 's') + ' ticked. Nothing goes until you click Send. It goes from your own GrayCo e-mail, the same way as 📄 Documents → ✉️ E-mail.</div>' +
    '<label class="t">Send to (tick who gets it)</label>' + (cs.length ? cs.map(function(c, i){ return '<label class="gccl-to"><input type="checkbox" data-cl-to="' + i + '"><span><b>' + esc(c.name) + '</b> <small>' + esc(c.role) + ' · ' + esc(c.email) + '</small></span></label>'; }).join('') : '<div class="gccl-hint">No e-mail on the job\'s contacts — type one below (✏️ Job info or the GC contacts add them to the job).</div>') +
    '<label class="t" for="gccl-typed">Someone else (optional)</label><input type="email" id="gccl-typed" data-cl-f="typed" placeholder="name@example.com" autocomplete="off">' +
    '<label class="gccl-to"><input type="checkbox" data-cl-f="custside" checked><span>They are on the customer\'s side (GC / owner / architect) — <small>the customer\'s rules apply</small></span></label>' +
    '<label class="t" for="gccl-subj">Subject</label><input type="text" id="gccl-subj" data-cl-f="subject" value="' + esc('Closeout documents — ' + s(p.name) + (tpl ? ' · ' + tpl : '')) + '">' +
    '<label class="t" for="gccl-msg">Message</label><textarea id="gccl-msg" data-cl-f="msg" rows="6">' + esc(msg) + '</textarea>' +
    '<div class="gccl-mode"><label><input type="radio" name="gccl-mode" value="files" checked> Attach the files (up to 5)</label><label><input type="radio" name="gccl-mode" value="one"> One combined PDF</label></div>' +
    '<div class="gccl-bar"><button type="button" class="pri" data-cl-a="go">✉️ Send</button><button type="button" data-cl-a="cancel">Cancel</button></div>';
}
function picked(){ return S.items.filter(function(it){ return S.sel[it.key]; }); }
var OV = null;
function paint(o, p){
  if (!o || !D.body.contains(o)) return;
  o.querySelector('[data-cl-rows]').innerHTML = rowsHtml(p, S.items);
  o.querySelector('[data-cl-log]').innerHTML = logHtml(p);
  var on = ROWS.filter(function(r){ return S.items.some(function(it){ return it.row === r.k; }) || facts(p)[r.k]; }).length;
  var n = o.querySelector('[data-cl-n]'); if (n) n.textContent = on + ' of ' + ROWS.length + ' on file';
  selPaint(o);
}
function selPaint(o){ var n = picked().length, b = o.querySelector('[data-cl-a="send"]'); if (b) b.textContent = '✉️ Send closeout package' + (n ? ' (' + n + ')' : ''); var b2 = o.querySelector('[data-cl-a="one"]'); if (b2) b2.textContent = '📄 One PDF' + (n ? ' (' + n + ')' : ''); }
function reload(o, pid){
  return items(pid).then(function(L){ S.items = L; var p = proj(pid); if (p && OV === o) paint(o, p); return L; }, function(e){ warn(e); stat(o, 'Could not read the job\'s papers — try again.', true); });
}
function open(pid){
  var p = proj(pid); if (!p) { try { if (W._gcToast) W._gcToast('Open a job first.'); } catch (e) {} return null; }
  css(); S.opens++;
  if (OV && OV.parentNode) OV.remove();
  S.pid = s(p.id); S.sel = {}; S.items = [];
  var pl = W._gcPoLine ? W._gcPoLine(p) : (s(p.autoPO) ? 'PO ' + s(p.autoPO) : '');
  var o = D.createElement('div'); o.className = 'gccl-ov'; o.id = 'gccl-ov'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('data-gcnav-ignore', '1'); o.setAttribute('data-gc-pu-own', '1'); o.setAttribute('data-pid', s(p.id));
  o.innerHTML = '<div class="gccl-in" role="dialog" aria-label="Closeout documents"><div class="gccl-hd"><b>📦 Closeout — ' + esc(p.name) + '</b><button type="button" class="gccl-x" data-cl-a="x" aria-label="Close">✕</button></div>' +
    '<div class="gccl-sub">' + esc([pl, s(p.status) ? 'Status: ' + s(p.status) : ''].filter(Boolean).join(' · ')) + ' · <span data-cl-n>…</span></div>' +
    '<div class="gccl-bar"><button type="button" class="pri" data-cl-a="send">✉️ Send closeout package</button><button type="button" data-cl-a="zip">⬇ Download all</button><button type="button" data-cl-a="one">📄 One PDF</button></div>' +
    '<div class="gccl-st" data-cl-st role="status"></div><div class="gccl-send" data-cl-send hidden></div><div data-cl-rows><div class="gccl-hint">Reading the job\'s papers…</div></div><div class="gccl-log" data-cl-log></div></div>';
  D.body.appendChild(o); OV = o;
  o.addEventListener('click', function(e){ if (e.target === o) { o.remove(); return; } onClick(e, o); });
  o.addEventListener('change', function(e){ onChange(e, o); });
  reload(o, p.id);
  return o;
}
function onChange(e, o){
  var t = e.target; if (!t) return;
  var k = t.getAttribute('data-cl-ck'); if (k != null) { S.sel[k] = !!t.checked; selPaint(o); return; }
  var up = t.getAttribute('data-cl-up');
  if (up != null && t.files && t.files.length) {
    var p = proj(o.getAttribute('data-pid')), fs = Array.prototype.slice.call(t.files, 0, 10); t.value = '';
    stat(o, 'Saving ' + fs.length + ' file' + (fs.length === 1 ? '' : 's') + ' on the job…');
    var n = 0;
    (function next(i){
      if (i >= fs.length) { S.ups += n; stat(o, '✓ ' + n + ' file' + (n === 1 ? '' : 's') + ' saved on the job (private — not in the customer\'s portal).'); return reload(o, p.id); }
      var f = fs[i]; if (f.size > 25 * 1048576) { stat(o, esc(f.name) + ' is over 25 MB.', true); return next(i + 1); }
      store(p, f, f.name, up, 'upload').then(function(){ n++; next(i + 1); }, function(err){ stat(o, 'Not saved — ' + esc(s(err && err.message)), true); });
    })(0);
  }
}
function onClick(e, o){
  var b = e.target.closest && e.target.closest('[data-cl-a]'); if (!b || b.disabled) return;
  var a = b.getAttribute('data-cl-a'), pid = o.getAttribute('data-pid'), p = proj(pid); if (!p) return;
  if (a === 'x') { o.remove(); return; }
  if (a === 'dl') { var it = S.items.filter(function(x){ return x.key === b.getAttribute('data-key'); })[0]; if (!it) return;
    var F = W._gcFieldDocs; if (it.big && F && F.planUrl) return F.planUrl(it).then(function(u){ F.saveUrl(u, it.name); });
    return blobOf(it).then(function(bl){ if (F && F.saveBlob) F.saveBlob(bl, it.name); }, function(){ stat(o, 'Could not get that file.', true); }); }
  if (a === 'gen') { b.disabled = true; var lab = b.textContent; b.textContent = 'Making…';
    return generate(pid, b.getAttribute('data-row'), b.getAttribute('data-uid')).then(function(rec){ stat(o, rec.pageOnly ? '✓ Saved on the job as a page (this computer could not make a PDF — open it and print to PDF to attach it).' : '✓ ' + esc(rec.name) + ' — made and saved on the job (private).'); return reload(o, pid); },
      function(err){ b.disabled = false; b.textContent = lab; stat(o, 'Not made — ' + esc(s(err && err.message)), true); }); }
  if (a === 'wy') { try { W._gcWarranty.open(pid); } catch (x) {} return; }
  if (a === 'wt') { try { W._gcA8.wt.open(pid); } catch (x) {} return; }
  if (a === 'payapps') { try { W._gcA8.payApp.open(pid); } catch (x) {} return; }
  if (a === 'sds') { try { W._gcSds.open(pid); } catch (x) {} return; }
  if (a === 'photos') { try { W._gcPhotos.open(pid); } catch (x) {} return; }
  if (a === 'zip') return zipAll(o, p);
  if (a === 'one') { var L = picked(); if (!L.length) L = S.items.filter(function(it){ return it.att; });
    if (!L.length) { stat(o, 'No PDF or photo papers on file yet.', true); return; }
    b.disabled = true; stat(o, 'Making one PDF of ' + L.length + ' paper' + (L.length === 1 ? '' : 's') + '…');
    return combined(pid, L.filter(function(it){ return it.att; })).then(function(r){ b.disabled = false; var F = W._gcFieldDocs, nm = ('Closeout package — ' + s(p.autoPO ? p.autoPO + ' ' : '') + s(p.name)).replace(/[\\/:*?"<>|]+/g, '-') + '.pdf';
      if (F && F.saveBlob) F.saveBlob(r.blob, nm); stat(o, '✓ One PDF saved' + (r.skipped.length ? ' · not included: ' + esc(r.skipped.join(', ')) : '') + '.'); }, function(err){ b.disabled = false; stat(o, 'Could not make the PDF — ' + esc(s(err && err.message)), true); }); }
  if (a === 'send') { var box = o.querySelector('[data-cl-send]'); if (!picked().length) { stat(o, 'Tick the papers to send first (the boxes by each file).', true); return; } box.innerHTML = sendHtml(p); box.hidden = false; stat(o, ''); try { box.scrollIntoView({ block: 'nearest' }); } catch (x) {} return; }
  if (a === 'cancel') { var bx = o.querySelector('[data-cl-send]'); bx.hidden = true; bx.innerHTML = ''; return; }
  if (a === 'go') return sendClick(o, p, b);
}
function zipAll(o, p){
  var F = W._gcFieldDocs; if (!F || !F.zipTo) { stat(o, 'The ZIP maker is not loaded yet — reload.', true); return; }
  var L = S.items.filter(function(it){ return it.file && !it.big; }); if (!L.length) { stat(o, 'No files on file yet.', true); return; }
  var idx = function(k){ for (var i = 0; i < ROWS.length; i++) if (ROWS[i].k === k) return i; return ROWS.length; };
  var entries = L.map(function(it){ var i = idx(it.row), r = ROWS[i] || { l: 'Other' }; return { name: ('0' + (i + 1)).slice(-2) + ' ' + lab(r, p).replace(/[\\/:*?"<>|]+/g, '-') + '/' + it.name, it: it, get: function(){ return blobOf(it); } }; });
  var base = ('Closeout — ' + (s(p.autoPO) ? s(p.autoPO) + ' ' : '') + s(p.name)).replace(/[\\/:*?"<>|]+/g, '-');
  stat(o, 'Making the ZIP of ' + L.length + ' file' + (L.length === 1 ? '' : 's') + '…');
  return F.zipTo(entries, base + '.zip', function(n, t){ stat(o, 'Adding ' + n + ' of ' + t + '…'); }).then(function(z){ S.zips++; S.lastZip = z.names.slice(); stat(o, '✓ ZIP saved — ' + z.names.length + ' file' + (z.names.length === 1 ? '' : 's') + (z.skipped && z.skipped.length ? ' · not included: ' + esc(z.skipped.join(', ')) : '')); },
    function(e){ if (e && e.name === 'AbortError') { stat(o, 'Not saved.'); return; } stat(o, 'The ZIP could not be made (' + esc(s(e && e.message)) + ').', true); });
}
/* ✉️ Send: through send-email "jobshare" (the staff path 📄 Documents → ✉️ E-mail uses), one person at a time, only on this click */
function post(body){
  return W.fetch('/.netlify/functions/send-email', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() }, body: JSON.stringify(body) })
    .then(function(r){ return r.json().catch(function(){ return { ok: false, error: 'HTTP ' + r.status }; }).then(function(j){ j = j || {}; j.__status = r.status; return j; }); }, function(e){ return { ok: false, error: s(e && e.message) || 'no signal' }; });
}
function sendClick(o, p, btn){
  var box = o.querySelector('[data-cl-send]'), cs = contacts(p), L = picked();
  var to = [].map.call(box.querySelectorAll('[data-cl-to]:checked'), function(c){ return cs[+c.getAttribute('data-cl-to')]; }).filter(Boolean);
  var typed = s((box.querySelector('[data-cl-f="typed"]') || {}).value), side = !!(box.querySelector('[data-cl-f="custside"]') || {}).checked;
  if (typed) { if (!okMail(typed)) { stat(o, 'That e-mail does not look right.', true); return; } if (!to.some(function(c){ return c.email === low(typed); })) to.push({ name: typed, email: low(typed), role: 'Typed', gc: false, side: side ? 'customer' : 'other' }); }
  if (!to.length) { stat(o, 'Tick who gets it (or type an address).', true); return; }
  if (!L.length) { stat(o, 'Tick the papers to send.', true); return; }
  var mode = (box.querySelector('input[name="gccl-mode"]:checked') || {}).value || 'files';
  var noAtt = L.filter(function(it){ return !it.att; }); if (noAtt.length) { stat(o, '🚫 Not sent — these cannot be attached (not a PDF / photo): ' + esc(noAtt.map(function(x){ return x.name; }).join(', ')) + '. Untick them, or download and send them yourself.', true); return; }
  var custSide = to.filter(function(c){ return c.side !== 'staff'; });
  var allGc = custSide.length > 0 && custSide.every(function(c){ return c.gc; });
  var bad = custSide.length ? L.filter(function(it){ return it.why && !(allGc && it.subWaiver); }) : [];   /* a ticked sub lien waiver may go to the GC side only */
  if (bad.length) { stat(o, '🚫 Not sent — not for the customer\'s side: ' + esc(bad.map(function(x){ return x.name + ' (' + x.why + ')'; }).join('; ')), true); return; }
  if (mode === 'files' && L.length > 5) { stat(o, 'At most 5 files in one e-mail — pick "One combined PDF", or send the rest in a second e-mail.', true); return; }
  var subj = s((box.querySelector('[data-cl-f="subject"]') || {}).value), msg = String((box.querySelector('[data-cl-f="msg"]') || {}).value || '').trim();
  if (!subj || !msg) { stat(o, 'Add a subject and a message.', true); return; }
  btn.disabled = true; btn.textContent = 'Sending…';
  var prep = mode === 'one'
    ? combined(p.id, L).then(function(r){ var nm = ('Closeout package — ' + (s(p.autoPO) ? s(p.autoPO) + ' ' : '') + s(p.name)).replace(/[\\/:*?"<>|]+/g, '-').slice(0, 120) + '.pdf'; return store(p, r.blob, nm, 'package', 'package'); })
        .then(function(rec){ return { combined: true, items: [{ k: 'doc', id: s(rec.id), ref: s(rec.ref), name: rec.name }], docs: L }; })
    : Promise.resolve({ combined: false, items: L.map(function(it){ return { k: it.k, id: s(it.id), ref: s(it.ref), name: it.name }; }), docs: L });
  prep.then(function(pk){
    var res = [], i = 0;
    return (function next(){
      if (i >= to.length) return res;
      var c = to[i++], aud = c.side === 'customer' ? 'customer' : c.side === 'staff' ? 'customer' : 'other';
      return post({ mode: 'jobshare', closeout: true, pid: s(p.id), to: c.email, audience: aud, items: pk.items, subject: subj, message: msg }).then(function(j){ res.push({ c: c, j: j }); return next(); });
    })().then(function(res){
      var okL = res.filter(function(r){ return r.j && r.j.ok; }), badL = res.filter(function(r){ return !(r.j && r.j.ok); });
      var entries = okL.map(function(r){ return { id: s(r.j.share && r.j.share.id) || ('sh_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)), pid: s(p.id), at: nowIso(), via: 'email', by: myName(), to: r.c.email, toName: r.c.name, audience: s(r.j.audience) || 'customer',
        docs: pk.docs.map(function(x){ return { k: x.k, id: s(x.id), name: x.name }; }), closeout: true, combined: pk.combined, subject: subj }; });
      S.sends = S.sends.concat(entries);
      if (entries.length) logOnJob(p.id, entries);
      btn.disabled = false; btn.textContent = '✉️ Send';
      var msgs = [];
      if (okL.length) msgs.push('✓ Sent to ' + esc(okL.map(function(r){ return r.c.name; }).join(', ')) + (okL.some(function(r){ return r.j.held; }) ? ' — it goes at 7:00 AM (quiet hours)' : '') + '. Logged on the job.');
      if (badL.length) msgs.push('⚠ Not sent to ' + badL.map(function(r){ return esc(r.c.name) + ' — ' + esc(s(r.j && (r.j.error || r.j.message)) || 'try again'); }).join('; '));
      stat(o, msgs.join(' '), !okL.length);
      if (okL.length && !badL.length) { btn.disabled = true; btn.textContent = '✓ Sent'; }
      later(function(){ var q = proj(p.id); if (q && OV === o) o.querySelector('[data-cl-log]').innerHTML = logHtml(q); }, 600);
    });
  }).then(null, function(err){ btn.disabled = false; btn.textContent = '✉️ Send'; stat(o, 'Not sent — ' + esc(s(err && err.message)), true); });
}
function logOnJob(pid, entries){
  try {
    var cur = proj(pid) || {}, l0 = arr(cur.shareLog), add = entries.filter(function(x){ return !l0.some(function(y){ return y && y.id === x.id; }); });
    if (!add.length) return;
    if (typeof W._gcxPatchJob === 'function') W._gcxPatchJob(s(pid), { shareLog: l0.concat(add) }, 'closeout package sent');
    else if (W._gcAut && W._gcAut.saveProject) W._gcAut.saveProject(s(pid), function(q){ var l = arr(q.shareLog); q.shareLog = l.concat(add.filter(function(x){ return !l.some(function(y){ return y && y.id === x.id; }); })); });
  } catch (e) { warn(e); }
}

/* ═════ the doors ═════ */
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest ? e.target.closest('[data-gccl-open]') : null; if (!b) return;
  e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
  open(b.getAttribute('data-gccl-open'));
}, true);
/* 🧰 Job tools (desk + phone): "📦 Closeout docs" on a finished job — a [data-mkt2] child, kept through the bar's rebuilds */
function decoBars(){
  var bars = D.querySelectorAll('.gc-a8-bar[data-pid]:not(#gc-a8-admin)');
  for (var i = 0; i < bars.length; i++) {
    var b = bars[i], p = proj(b.getAttribute('data-pid')), have = b.querySelector(':scope > [data-mkt2="closeout"]');
    if (!finished(p)) { if (have) have.remove(); continue; }
    if (have) continue;
    var w = D.createElement('span'); w.setAttribute('data-mkt2', 'closeout'); w.style.display = 'contents';
    w.innerHTML = '<button type="button" data-gccl-open="' + esc(p.id) + '">📦 Closeout docs</button>';
    b.appendChild(w);
  }
}
/* the desk job page's papers (#gc-job-widgets, right under 🧭 Steps & papers): the 📦 Closeout card */
function deskCard(){
  var box = D.getElementById('gc-job-widgets'), have = D.getElementById('gccl-card');
  var op = W._gcOpenProject, p = box && op && op.id ? proj(op.id) : null;
  if (!box || !p || !nearDone(p)) { if (have) have.remove(); return; }
  css();
  var sig = s(p.id) + '|' + (finished(p) ? 1 : 0);
  if (have && have.parentNode === box && have.__sig === sig) return;
  if (have) have.remove();
  var c = D.createElement('div'); c.id = 'gccl-card'; c.className = 'gccl-card'; c.setAttribute('data-gc-keep', '1'); c.setAttribute('data-pid', s(p.id)); c.__sig = sig; c.style.order = '-9';
  c.innerHTML = '<b>📦 Closeout documents</b><span class="m">' + (finished(p) ? 'The job is finished: ' : 'Almost done: ') + 'warranty, final lien waivers (ours and the subs\'), O&amp;M / product data / SDS, as-builts, final inspection, substantial completion, punch sign-off, the final pay app / invoice, COI / W-9, photos — see what is on file, make or upload the rest, and send them when the GC / owner asks.</span>' +
    '<button type="button" class="pri" data-gccl-open="' + esc(p.id) + '">📦 Open closeout</button>';
  var js = box.querySelector(':scope > #gc-js');
  if (js && js.nextSibling) box.insertBefore(c, js.nextSibling); else box.appendChild(c);
}
/* the Projects list: a small "📦 Closeout" on a finished job's name cell (the row's own hook, window._gcInsBadge) */
function wrapBadge(){
  var f = W._gcInsBadge; if (f && f.__gccl) return;
  var w = function(p, e){
    var orig = null; try { orig = typeof f === 'function' ? f.apply(this, arguments) : null; } catch (x) {}
    try {
      if (!p || !e || !e.jsx || !finished(p)) return orig;
      css();
      var btn = e.jsx('button', { key: 'gccl', type: 'button', className: 'gccl-pl', 'data-gccl-open': s(p.id), title: 'Closeout documents for this job', children: '📦 Closeout' });
      return e.jsx('span', { children: [orig ? e.jsx('span', { key: 'o', children: orig }) : null, btn] });
    } catch (x) { return orig; }
  };
  try { if (f) Object.keys(f).forEach(function(k){ if (!(k in w)) w[k] = f[k]; }); } catch (x) {}
  w.__gccl = true; W._gcInsBadge = w;
}
function tick(){ if (D.hidden) return; try { wrapBadge(); } catch (e) {} try { decoBars(); } catch (e) {} try { deskCard(); } catch (e) {} }
try { (W.__gcJobPaint = W.__gcJobPaint || []).push(function(){ try { decoBars(); deskCard(); } catch (e) {} }); } catch (e) {}
SI.call(W, tick, 2000); later(tick, 700);   /* the page only — nothing here reaches the cloud */
W._gcCloseout = { open: open, items: items, rows: function(){ return ROWS.map(function(r){ return { k: r.k, l: r.l }; }); }, finished: finished, nearDone: nearDone, contacts: contacts, classify: classify,
  combined: function(pid, keys){ var L = keys && keys[0] && keys[0].key ? keys : /* patch JOBTRAIL: the papers themselves, from the close-out screen */ S.items.filter(function(it){ return keys ? keys.indexOf(it.key) >= 0 : it.att; }); return combined(pid, L); }, generate: generate, state: function(){ return S; } };
try { console.log('[GC] 📦 Closeout documents on the job (patch CLOSEOUT) — _gcCloseout.open(pid)'); } catch (e) {}
})(window);
