/* __GC_PATCH_THEIRPO__ — the customer's (GC's / owner's) PO on the job (owner 12/9, on the "Pay applications — PO H393 · Somerville
   ceilings" window): "When we do completion to date pay apps, we also have to put other companies pos on their ways to get paid I need a
   spot for that we need ours too but their po needs to be on it".
   • One field on the job, the one the CRM already had: job.customerPO ("Customer's PO" — the 🧾 data check and the new-job form's
     🏢 Commercial details), plus job.customerJobNo (their job / contract #, optional). Older spellings are read too (customerPo,
     clientPO, clientPo, custPO, gcPO) — never p.po / p.poNumber (that is often OUR number). Unknown → nothing is printed (never invented).
   • Edited: 🏗 Pay apps (prefilled from the job; a change there is saved on the job), ✏️ Job info on the phone, and on the desk
     🧰 Job tools → 📄 Papers → "🧾 Their PO / contract #" (a small inline sheet — no pop-up dialogs).
   • Printed: the G702 / G703 header ("Our PO: H393 · Their PO: …"), the customer invoice (the animated invoice page and the jsPDF
     invoice), the GrayCo lien waivers (gcDocLib), and the pay app e-mail. Each one only when their PO is known.
   API: window._gcTheirPo(p | pid) → { our, po, job } · _gcPoLine(p, onlyTheirs) · _gcPoTag2(p) · _gcPoRows(p) · _gcPoChip(p) ·
        _gcTheirPoEdit(pid) · _gcTheirPoSave(pid, { po, job }) */
(function(W){
'use strict';
if (W.__GC_PATCH_THEIRPO__) return; W.__GC_PATCH_THEIRPO__ = true;
var D = W.document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout, SI = W.__GC_NATIVE_SETINTERVAL__ || W.setInterval;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function proj(pid){ pid = s(pid); return arr(W._crm && W._crm.projects).filter(function(p){ return p && s(p.id) === pid; })[0] || (W._gcCurrentJob && s(W._gcCurrentJob.id) === pid ? W._gcCurrentJob : null); }
var PO_KEYS = ['customerPO', 'customerPo', 'clientPO', 'clientPo', 'custPO', 'gcPO'], JOB_KEYS = ['customerJobNo'];
function first(p, ks){ for (var i = 0; i < ks.length; i++) { var v = p && p[ks[i]]; if (v != null && typeof v !== 'object' && s(v)) return s(v); } return ''; }
function theirPo(p){
  if (p && typeof p !== 'object') p = proj(p);
  p = p || {};
  return { our: s(p.autoPO || p.po), po: first(p, PO_KEYS), job: first(p, JOB_KEYS) };
}
/* "Our PO: H393 · Their PO: 4500123 · Their job #: 22-118" (the parts that are known); onlyTheirs → '' when theirs is unknown */
function poLine(p, onlyTheirs){
  var t = theirPo(p); if (onlyTheirs && !t.po && !t.job) return '';
  return [t.our ? 'Our PO: ' + t.our : '', t.po ? 'Their PO: ' + t.po : '', t.job ? 'Their job #: ' + t.job : ''].filter(Boolean).join(' · ');
}
/* the pay app's page header: as before (PO H393 · name) unless their PO is known */
function poTag2(p){
  var t = theirPo(p), nm = s(p && p.name);
  if (!t.po && !t.job) return [t.our ? 'PO ' + t.our : '', nm].filter(Boolean).join(' · ');
  return [poLine(p), nm].filter(Boolean).join(' · ');
}
/* the G702's info rows */
function poRows(p){
  var t = theirPo(p), r = [];
  if (t.our) r.push(['Our PO:', t.our]);
  if (t.po) r.push(['Their PO:', t.po]);
  if (t.job) r.push(['Their job / contract #:', t.job]);
  return r;
}
/* the invoice page's job chip: " · PO H393" as before; " · Our PO H393 · Their PO X" when theirs is known (HTML, escaped) */
function poChip(p){
  var t = theirPo(p);
  if (!t.po && !t.job) return t.our ? ' &middot; PO ' + esc(t.our) : '';
  return (t.our ? ' &middot; Our PO ' + esc(t.our) : '') + (t.po ? ' &middot; Their PO ' + esc(t.po) : '') + (t.job ? ' &middot; Their job # ' + esc(t.job) : '');
}
/* ── save on the job (the CRM's person-edit job writer) ── */
function save(pid, v){
  v = v || {};
  var p = proj(pid); if (!p) return Promise.reject(new Error('Open the job first.'));
  var patch = {}, cur = theirPo(p);
  if (v.po != null && s(v.po) !== cur.po) patch.customerPO = s(v.po).slice(0, 60);
  if (v.job != null && s(v.job) !== cur.job) patch.customerJobNo = s(v.job).slice(0, 60);
  if (!Object.keys(patch).length) return Promise.resolve({ ok: true, unchanged: true });
  if (typeof W._gcxPatchJob === 'function') return Promise.resolve(W._gcxPatchJob(s(pid), patch, 'their PO / job #')).then(function(){ return { ok: true, patch: patch }; });
  if (W._gcAut && W._gcAut.saveProject) return Promise.resolve(W._gcAut.saveProject(s(pid), function(q){ Object.keys(patch).forEach(function(k){ q[k] = patch[k]; }); })).then(function(){ return { ok: true, patch: patch }; });
  return Promise.reject(new Error('Reload the page and try again.'));
}
/* ── the small sheet (desk 🧰 Job tools; anyone may call it) ── */
function css(){
  if (D.getElementById('gctp-css')) return;
  var st = D.createElement('style'); st.id = 'gctp-css';
  st.textContent = '.gctp-ov{position:fixed;inset:0;z-index:2147483100;background:rgba(15,23,42,.45);display:flex;align-items:flex-start;justify-content:center;padding:60px 16px 16px;font:14px Inter,-apple-system,Arial,sans-serif;color:#0f172a;box-sizing:border-box}'
    + '.gctp-in{background:#fff;border-radius:14px;max-width:440px;width:100%;padding:16px;box-shadow:0 12px 40px rgba(0,0,0,.25);box-sizing:border-box}'
    + '.gctp-in h3{margin:0 0 4px;font-size:17px}.gctp-in .m{color:#475569;font-size:12.5px;margin:0 0 10px}'
    + '.gctp-in label{display:block;font-weight:700;font-size:13px;margin:8px 0 3px}.gctp-in input{width:100%;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:8px;padding:9px 10px;font:15px Inter,Arial,sans-serif;min-height:42px}'
    + '.gctp-act{display:flex;gap:8px;justify-content:flex-end;margin-top:12px}.gctp-act button{min-height:40px;border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:6px 14px;font:700 14px Inter,Arial,sans-serif;cursor:pointer}'
    + '.gctp-act .pri{background:#7c3aed;border-color:#7c3aed;color:#fff}.gctp-st{font-size:12.5px;margin-top:8px;color:#166534;min-height:1em}.gctp-st.bad{color:#b91c1c}';
  (D.head || D.documentElement).appendChild(st);
}
function edit(pid){
  var p = proj(pid); if (!p) return null;
  css();
  var o0 = D.getElementById('gctp-ov'); if (o0) o0.remove();
  var t = theirPo(p), o = D.createElement('div'); o.id = 'gctp-ov'; o.className = 'gctp-ov'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('data-pid', s(p.id));
  o.innerHTML = '<div class="gctp-in" role="dialog" aria-label="Their PO">' +
    '<h3>🧾 Their PO / contract #</h3><div class="m">' + esc(p.name) + (t.our ? ' · our PO ' + esc(t.our) : '') + ' — the GC\'s / owner\'s own number for this job. It prints on ' + ((W._gcPayApps && W._gcPayApps.show(p)) ? 'pay apps (G702 / G703), ' : '') + 'invoices and lien waivers next to ours. Leave it blank if they have none.</div>' +
    '<label for="gctp-po">Their PO #</label><input id="gctp-po" data-tp="po" autocomplete="off" value="' + esc(t.po) + '" placeholder="e.g. their purchase order #">' +
    '<label for="gctp-job">Their job / contract # (optional)</label><input id="gctp-job" data-tp="job" autocomplete="off" value="' + esc(t.job) + '">' +
    '<div class="gctp-st" data-tp-st role="status"></div><div class="gctp-act"><button type="button" data-tp-a="x">Close</button><button type="button" class="pri" data-tp-a="save">💾 Save on the job</button></div></div>';
  o.addEventListener('click', function(e){
    if (e.target === o) { o.remove(); return; }
    var b = e.target.closest && e.target.closest('[data-tp-a]'); if (!b) return;
    if (b.getAttribute('data-tp-a') === 'x') { o.remove(); return; }
    var st = o.querySelector('[data-tp-st]'); b.disabled = true;
    save(p.id, { po: o.querySelector('[data-tp="po"]').value, job: o.querySelector('[data-tp="job"]').value }).then(function(r){
      b.disabled = false; st.className = 'gctp-st'; st.textContent = r.unchanged ? 'Nothing changed.' : '✓ Saved on the job.';
      if (!r.unchanged) ST.call(W, function(){ if (o.parentNode) o.remove(); }, 700);
    }, function(err){ b.disabled = false; st.className = 'gctp-st bad'; st.textContent = 'Not saved — ' + s(err && err.message); });
  });
  D.body.appendChild(o);
  try { o.querySelector('[data-tp="po"]').focus(); } catch (e) {}
  return o;
}
/* 🧰 Job tools (desk): one button, kept through the bar's rebuilds ([data-mkt2] children stay — the ESTIN / OFFFEAT pattern) */
function wants(p){
  if (!p) return false;
  var t = theirPo(p); if (t.po || t.job) return true;
  try { if (W._gcJA && W._gcJA.groupOf && W._gcJA.groupOf(p) === 'commercial') return true; } catch (e) {}
  return p.gcJob === true || p.hiredByGc === true || p.isCommercial === true || arr(p.payApps).length > 0 || /commercial|industrial|\bgc\b|\bti\b/i.test(s(p.type) + ' ' + s(p.jobType));
}
function deco(){
  if (D.hidden) return;
  var bars = D.querySelectorAll('.gc-a8-bar[data-pid]:not(#gc-a8-admin)');
  for (var i = 0; i < bars.length; i++) {
    var b = bars[i], pid = b.getAttribute('data-pid'), p = proj(pid), have = b.querySelector(':scope > [data-mkt2="theirpo"]'), on = wants(p);
    if (!on) { if (have) have.remove(); continue; }
    var t = theirPo(p), lab = '🧾 Their PO / contract #' + (t.po ? ': ' + t.po : '');
    if (have && have.getAttribute('data-l') === lab) continue;
    if (have) have.remove();
    var w = D.createElement('span'); w.setAttribute('data-mkt2', 'theirpo'); w.setAttribute('data-l', lab); w.style.display = 'contents';
    w.innerHTML = '<button type="button" data-gctp-edit="' + esc(pid) + '">' + esc(lab) + '</button>';
    b.appendChild(w);
  }
}
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest ? e.target.closest('[data-gctp-edit]') : null; if (!b) return;
  e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
  edit(b.getAttribute('data-gctp-edit'));
}, true);
SI.call(W, deco, 1500); ST.call(W, deco, 900);   /* the page only — nothing here reaches the cloud */
W._gcTheirPo = theirPo; W._gcPoLine = poLine; W._gcPoTag2 = poTag2; W._gcPoRows = poRows; W._gcPoChip = poChip;
W._gcTheirPoEdit = edit; W._gcTheirPoSave = save;
try { console.log('[GC] 🧾 Their PO on the job — pay apps, invoices, lien waivers (patch THEIRPO)'); } catch (e) {}
})(window);
