/* opendoc.js — patch OPENDOC (owner screen recording, Approvals, r228).
   Loaded by index.html (tools/patch_OPENDOC.py). Styles only:
     · the paper template library (📄 GrayCo Document Library: rows with ✨ Generate filled · 📄 Blank · 👁 Preview · ＋ Add to job ·
       ✏️ Customize · Companies) was dark navy — staff UI rule: no navy. Restyled to the house staff palette (white cards, gray
       borders, green primary), the same palette as the Approvals inbox;
     · the "↩ Back" button in the document viewer beside an Approvals card.
   The behaviour changes (Open document = the card's own file; the job-tab helper; estimate → Pipeline only on a person's action)
   are in index.html, inside the screens they belong to. */
(function(){
'use strict';
if (window.__GC_OPENDOC_CSS__) return; window.__GC_OPENDOC_CSS__ = true;
var D = document;
function css(){
  if (D.getElementById('gc-opendoc-css')) return;
  var st = D.createElement('style'); st.id = 'gc-opendoc-css';
  var BOX = ['#gc-doclib-box', '#gc-cdocs-body', '#gc-forms-nav-mount'];
  var any = function(sel){ return BOX.map(function(b){ return b + ' ' + sel; }).join(','); };
  st.textContent = [
    /* the library itself */
    '#gc-doclib-box{background:#f8fafc!important;color:#111827!important;border-radius:12px!important}',
    '.gc-dl-tabs{border-bottom-color:#e5e7eb!important}',
    '.gc-dl-tab{color:#4b5563!important}.gc-dl-tab.on{color:#065f46!important;border-bottom-color:#059669!important}',
    '.gc-dl-card{background:#fff!important;border:1px solid #e5e7eb!important;color:#111827!important}',
    '.gc-dl-card:hover{border-color:#059669!important}',
    '.gc-dl-title{color:#111827!important}.gc-dl-desc{color:#4b5563!important}',
    '.gc-dl-btn-fill{background:#059669!important;color:#fff!important;border:1px solid #059669!important}',
    '.gc-dl-btn-blank{background:#fff!important;color:#374151!important;border:1px solid #d1d5db!important}',
    '.gc-dl-job-sel{background:#fff!important;border:1px solid #d1d5db!important;color:#111827!important}',
    /* the inline-styled bits of the newer library (patch DOCLIB3): text colours first, then the buttons */
    any('[style*="#e8eef5"]') + '{color:#111827!important}',
    any('[style*="#6b8ab5"]') + '{color:#6b7280!important}',
    any('[style*="color:#93c5fd"]') + '{color:#374151!important}',
    any('[style*="#1e3a5f"]') + ',' + any('[style*="#0a1628"]:not([style*="#d4a017"])') + '{background:#fff!important;color:#374151!important;border:1px solid #d1d5db!important}',
    any('[style*="background:#d4a017"]') + '{background:#059669!important;color:#fff!important;border:1px solid #059669!important}',
    any('[data-d3="fav"]') + '{background:none!important;border:0!important}',
    /* 📄 Documents · 🎓 Training tabs above the library (patch TRAIN) */
    '[data-trtab][aria-pressed="true"]{background:#059669!important;color:#fff!important;border-color:#059669!important}',
    /* the viewer beside an Approvals card: ↩ Back to the same card */
    '.apxd-back{border:1px solid #d1d5db;background:#fff;color:#111827;border-radius:8px;min-height:40px;padding:0 12px;font:700 14px Arial,sans-serif;cursor:pointer}',
    '.apxd-load[data-od-missing]{font-weight:700;color:#991b1b}'
  ].join('\n');
  (D.head || D.documentElement).appendChild(st);
}
if (D.head) css(); else D.addEventListener('DOMContentLoaded', css);
})();
