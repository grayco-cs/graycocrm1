#!/usr/bin/env python3
"""Idempotent patch JOBPAGE2 (owner 12/9, desk job page + the job setup checklist).

A. Layout
  • 🔗 Portals: one block at the top of the job's tools with two halves — 🏠 Customer portal (📎 Requested from customer as a
    compact row with what is waiting, + the 🏠 Portal card) and 👷 Sub portal (👷 Subs & portal messages + trade contacts).
    The sub portal no longer sits alone lower on the page. "Open" on the requested row opens inline (no popup).
  • 🧰 Job tools: the long row of buttons becomes a few groups — 📄 Papers ▾ · 🎬 Media ▾ (+ the single buttons that are
    one action, + ⋯ More ▾ for anything new). A group opens an inline list under the row (never a popup); each item is the
    original button's action (one tap). The original row stays in the page, hidden, so every other patch keeps working.
  • 📏 Measure / Plans (the bottom of the job's tools): 🏠 Roof from address (was a standalone card under the job title, big
    orange button), 📏 Measurements & notes, 📐 PlanBuilder. Open by itself on roofing jobs; one tap on other jobs.
  • No navy: the requested-from-customer buttons, the paperwork card and the Portals block use the staff accent.
B. Setup checklist (owner 12/9: "none of that is [required] except signed contract — the others are tools if needed")
  • One helper, window._gcSetupReq: isRequired(item) — ONLY the signed contract (🧭 steps c1 / r1, 📑 paper gcb_contract);
    contractSigned(p) — a signed contract, OR a signed proposal / estimate sent through the CRM / portal; missing(p).
  • 🧭 Steps & papers: the signed-contract step ticks itself from a signed proposal / estimate; every other step is
    "Suggested" (lighter, ✕ Not needed) under "Optional tools ▾"; "➡ Next:" only while the signed contract is missing,
    then a quiet "Suggested: …".
  • 📑 Paperwork: the header says Required: signed contract (✓ / missing) + N optional tools (no "0 of 9 done"); the
    agreement row ticks itself from a signed proposal / estimate; plain suggested "before" papers sit under "Optional tools ▾"
    (papers the law or the office made required — 🔒 Start-job gates, EPA / HUD, office-added — stay as they are).
  • "Finish job setup" To-Do (SETUPTO): only when the signed contract is missing; its label lists only that.
Every find-string must occur exactly once. Usage: python3 tools/patch_JOBPAGE2.py [index.html]
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_JOBPAGE2__'
if MARK in src:
    print('JOBPAGE2: already patched'); sys.exit(0)

def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, ('JOBPAGE2 find-string count != 1', n, old[:100])
    src = src.replace(old, new)

def rep_in(start, end, old, new, count=None):
    """replace inside the slice [start .. end) (start must be unique)"""
    global src
    assert src.count(start) == 1, ('JOBPAGE2 slice start count != 1', start[:80])
    i = src.index(start); j = src.index(end, i)
    part = src[i:j]
    n = part.count(old)
    assert n >= 1 and (count is None or n == count), ('JOBPAGE2 in-slice count', n, old[:80])
    src = src[:i] + part.replace(old, new) + src[j:]

ACC = '#7c3aed'

MODULE = r"""<script id="gc-patch-jobpage2">
/* __GC_PATCH_JOBPAGE2__ — the desk job page (owner 12/9): 🔗 Portals (customer | sub) at the top of the job's tools,
   🧰 Job tools in a few groups (inline lists, never popups), 📏 Measure / Plans at the bottom (🏠 Roof from address),
   and the job setup checklist: ONLY the signed contract is required (a signed proposal / estimate counts) — every other
   step is a suggested, optional tool.
   API: window._gcSetupReq = { isRequired(x), counts(x), contractSigned(p), missing(p), jdState(p, x), jdHead(p, items) },
        window._gcJp2Slot(box, 'cust' | 'sub' | 'measure'), window._gcJp2Inline(host, title, sub), window._gcJp2 = { paint, groups } */
(function(W){
'use strict';
if (W.__GC_PATCH_JOBPAGE2__) return; W.__GC_PATCH_JOBPAGE2__ = true;
var D = W.document, SI = W.__GC_NATIVE_SETINTERVAL__ || W.setInterval, ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
var ACC = '__ACC__';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function proj(pid){ return arr(W._crm && W._crm.projects).filter(function(p){ return p && s(p.id) === s(pid); })[0] || null; }
function field(){ return D.documentElement.classList.contains('_fieldmode'); }

/* (B. the required / suggested helper — window._gcSetupReq — is in <script id="gc-patch-jobpage2-req">, early in the page: SETUPTO uses it) */

/* 🧭 📲 Put selected in portal (header, once): the portal-defaults branch posts the papers switched on — only on this tap */
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest ? e.target.closest('#gc-js [data-jp2-postsel]') : null; if (!b) return;
  var c = D.getElementById('gc-js'), pid = c && c.getAttribute('data-pid'), p = pid && (W._crm && W._crm.projects || []).find(function(x){ return x && String(x.id) === String(pid); }); if (!p) return;
  e.preventDefault();
  try { var r = W._gcPortalDef && typeof W._gcPortalDef.postSelected === 'function' ? W._gcPortalDef.postSelected(p) : W._gcPortalDoc.post(p); if (r && r.then) { b.disabled = true; r.then(function(){ b.disabled = false; }, function(){ b.disabled = false; }); } } catch (x) {}
}, true);
/* 🧭 a suggested step → ✕ Not needed (written on the job like a tick, as "not needed") */
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest ? e.target.closest('#gc-js [data-js-na]') : null; if (!b) return;
  var c = D.getElementById('gc-js'), r = b.closest('[data-step]'); if (!c || !r) return;
  e.preventDefault(); b.disabled = true;
  try { W._gcJobSteps.done(c.getAttribute('data-pid'), r.getAttribute('data-step'), 'na'); } catch (x) {}
}, true);

/* ══ A. layout ══ */
function css(){
  if (D.getElementById('gc-jp2-css')) return;
  var st = D.createElement('style'); st.id = 'gc-jp2-css';
  st.textContent = ''
    + '#gc-job-widgets:not(:empty){display:flex;flex-direction:column}#gc-job-widgets::before{order:-10}'
    + '#gc-job-widgets>#gc-js{order:-9}#gc-job-widgets>.gcja-bar{order:-8}#gc-job-widgets>#gc-jp2-auto{order:-8}#gc-job-widgets>#gc-jp2-portals{order:-7}#gc-job-widgets>#gc-jp2-tools{order:-6}#gc-job-widgets>#gc-jp2-measure{order:90}'
    + '.gcjp2-auto{background:#fff;border:1px solid #e2e8f0;border-left:4px solid ' + ACC + ';border-radius:12px;padding:10px 12px;margin:0 0 10px;font:14px Inter,Arial,sans-serif;color:#0f172a}.gcjp2-auto .gcjp2-ah{margin:0 0 4px}'
    + '.gcjp2-auto .gcjp2-def{display:inline-block;margin-left:6px;font:600 10.5px Inter,Arial,sans-serif;color:#64748b;border:1px solid #e2e8f0;border-radius:999px;padding:0 6px}'
    + '.gcjp2-aa{display:flex;gap:8px;align-items:center;margin-top:8px}.gcjp2-aa button{border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:6px 12px;font:700 13px Inter,Arial,sans-serif;cursor:pointer;min-height:34px}.gcjp2-aa button.pri{background:' + ACC + ';border-color:' + ACC + ';color:#fff}'
    + '.gc-js .jp2-ph{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;border:1px solid #eef2f7;border-radius:10px;padding:6px 8px;margin:6px 0}.gc-js .jp2-ph .gcef-st{flex:1 0 100%;margin:0}.gc-js .jp2-pha{display:flex;gap:6px;flex-wrap:wrap;margin-left:auto}'
    + '.gc-js .jp2-pb{display:inline-flex;gap:4px;flex-wrap:wrap;margin-right:4px}.gc-js .jp2-who select{font:600 12px Inter,Arial,sans-serif;border:1px solid #cbd5e1;border-radius:6px;padding:1px 4px;background:#fff;color:#0f172a}'
    + '.gc-js .jp2-jd,.gc-js .jp2-alt{display:flex;flex-wrap:wrap;align-items:center;gap:5px 8px;margin:4px 0 0;font-size:12.5px}.gc-js .jp2-alt{color:#475569}'
    + '.gc-js .jp2-jd .ok{color:#166534;font-weight:700}.gc-js .jp2-jd .due,.gc-js .tag{color:#475569;font-size:12px}.gc-js .jp2-jd .bad{color:#b91c1c;font-weight:800}'
    + '.gc-js .nf{color:#92400e;background:#fffbeb;border:1px solid #fde68a;border-radius:6px;padding:1px 7px;font-size:12px;font-weight:700}.gc-js .lock{color:#991b1b;background:#fef2f2;border:1px solid #fca5a5;border-radius:6px;padding:1px 7px;font-size:11.5px;font-weight:700}'
    + '.gc-js .em{background:#ecfeff;border:1px solid #a5f3fc;color:#155e75;border-radius:8px;padding:6px 9px;margin:6px 0;font-size:12.5px}'
    + '.gc-js button.g{background:#166534;color:#fff;border-color:#166534}'
    + '.gc-js .jp2-da{display:inline-block;margin:4px 6px 0 0;font-size:12.5px;color:#334155}'
    + '.gc-js .jp2-gate{background:#fef2f2;border:1px solid #fca5a5;color:#991b1b;border-radius:8px;padding:8px 10px;margin:6px 0;font-size:13px}'
    + '.gc-js .jp2-jdh,.gc-js .jp2-dah{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;border:1px solid #eef2f7;border-radius:10px;background:#fafafa;padding:6px 10px;margin:6px 0}.gc-js .jp2-jdh>.em,.gc-js .jp2-jdh>div{flex:1 1 100%}'
    + '.gc-js .jp2-sec{font-weight:800;font-size:11.5px;color:' + ACC + ';margin:8px 0 2px;text-transform:uppercase;letter-spacing:.03em}'
    + '.gc-js .st.old{opacity:.65}'
    + '.gc-js .jp2-inp{display:inline-block;margin-left:6px;font:700 11px Inter,Arial,sans-serif;color:#166534;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:999px;padding:0 7px}'
    + '#gc-job-widgets .gcja-bar,#gc-job-widgets .gcsp-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:#fff;border:1px solid #e2e8f0;border-left:4px solid ' + ACC + ';border-radius:10px;padding:8px 12px;margin:0 0 10px;color:#0f172a;font:13px Inter,Arial,sans-serif}'
    + '#gc-job-widgets .gcja-bar{justify-content:space-between}#gc-job-widgets .gcja-bar>span{flex:1 1 300px;min-width:0}#gc-job-widgets .gcsp-bar>b,#gc-job-widgets .gcsp-bar>span:first-child{margin-right:4px}'
    + '#gc-job-widgets .gcja-bar button,#gc-job-widgets .gcsp-bar button{border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:999px;padding:6px 14px;font:700 12.5px Inter,Arial,sans-serif;cursor:pointer;min-height:34px;box-shadow:none}'
    + '#gc-job-widgets .gcja-bar button:hover,#gc-job-widgets .gcsp-bar button:hover{border-color:' + ACC + ';color:' + ACC + '}#gc-job-widgets .gcsp-bar button.sp-hot{background:' + ACC + ';border-color:' + ACC + ';color:#fff}'
    + '.gc-js .gcef-b.pri{background:' + ACC + ';border-color:' + ACC + ';color:#fff}.gc-js .gcef-b{min-height:30px;font-size:12px;padding:3px 9px;border-radius:7px}.gc-js details.jp2-other{border-top:1px solid #e2e8f0;padding:6px 0}.gc-js details.jp2-other>summary{font-weight:700;cursor:pointer}'
    + '#gc-job-widgets>.gc-a8-bar[data-jp2-src]{display:none!important}'
    + '.gcjp2-portals{background:#fff;border:1px solid #e2e8f0;border-left:4px solid ' + ACC + ';border-radius:12px;padding:10px 12px;margin:0 0 10px;font:14px Inter,Arial,sans-serif;color:#0f172a}'
    + '.gcjp2-portals>h4{margin:0 0 6px;font-size:15px}.gcjp2-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px}'
    + '@media (max-width:900px){.gcjp2-grid{grid-template-columns:minmax(0,1fr)}}'
    + '.gcjp2-half{display:flex;flex-direction:column;min-width:0;border:1px solid #eef2f7;border-radius:10px;padding:8px;background:#fafafa}'
    + '.gcjp2-half>.gcjp2-hh{order:-3;font:800 12px Inter,Arial,sans-serif;letter-spacing:.04em;text-transform:uppercase;color:#475569;margin:0 0 4px}'
    + '.gcjp2-half>.gca11-jobbar{order:-2}.gcjp2-half>.gcjp2-inl{order:-1}'
    + '.gcjp2-half>*{margin-left:0!important;margin-right:0!important;max-width:100%;box-sizing:border-box}'
    + '.gcjp2-half .gca11-bar{margin:0 0 6px;padding:6px 8px;background:#fff;border-color:#e2e8f0}.gcjp2-half .gca11-bar button{min-height:32px;padding:5px 12px}'
    + '#gc-jp2-portals .gca11-bar button{background:' + ACC + ';border:1px solid ' + ACC + ';color:#fff;border-radius:999px;font-weight:700;cursor:pointer;font-family:inherit}'
    + '#gc-jp2-portals [data-q="ped"]{background:' + ACC + '!important;border-color:' + ACC + '!important}'
    + '.gcjp2-half .gcsub-row{border-left-color:' + ACC + ';margin:0 0 6px}.gcjp2-half .gcsub-open{background:' + ACC + '!important}'
    + '.gcjp2-inl{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:10px;margin:0 0 6px;font:14px Inter,Arial,sans-serif;color:#0f172a}'
    + '.gcjp2-inl .gcjp2-ih{display:flex;justify-content:space-between;gap:8px;align-items:flex-start}.gcjp2-inl h3{margin:0 0 2px;font-size:15px}'
    + '.gcjp2-tools{display:flex;flex-wrap:wrap;gap:6px;align-items:center;background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:6px 10px;margin:0 0 10px;font:600 12.5px Inter,Arial,sans-serif;color:#0f172a}'
    + '.gcjp2-tools>b{margin-right:4px}.gcjp2-tools button,#gc-jp2-measure button{border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:8px;padding:6px 11px;font:700 12.5px Inter,Arial,sans-serif;cursor:pointer;min-height:34px}'
    + '.gcjp2-tools button[data-jp2-g][aria-expanded="true"]{background:' + ACC + ';border-color:' + ACC + ';color:#fff}'
    + '.gcjp2-panel{flex:1 0 100%;display:flex;flex-wrap:wrap;gap:6px;border-top:1px solid #eef2f7;padding:6px 0 2px}.gcjp2-panel[hidden]{display:none}'
    + '#gc-jp2-measure{background:#fff;border:1px solid #e2e8f0;border-left:4px solid ' + ACC + ';border-radius:12px;padding:8px 12px;margin:6px 0 10px;font:14px Inter,Arial,sans-serif;color:#0f172a}'
    + '#gc-jp2-measure>summary{cursor:pointer;font-weight:800}#gc-jp2-measure .gcjp2-mbtns{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}'
    + '#gc-jp2-measure .gcrm{border-left-color:' + ACC + ';margin:6px 0 0}#gc-jp2-measure .gcrm button.pri{background:' + ACC + ';border-color:' + ACC + '}'
    + '.gc-js .st.sug .x{color:#475569}.gc-js .st.sug .w{color:#64748b}.gc-js .sugt,.gc-jd .sugt{display:inline-block;font:700 10.5px Inter,Arial,sans-serif;color:#64748b;border:1px solid #cbd5e1;border-radius:999px;padding:0 7px;margin-left:6px;text-transform:none;letter-spacing:0}'
    + '.gc-js .reqt,.gc-jd .reqt{display:inline-block;font:700 10.5px Inter,Arial,sans-serif;color:' + ACC + ';border:1px solid ' + ACC + ';border-radius:999px;padding:0 7px;margin-left:6px;text-transform:none;letter-spacing:0}'
    + '.gc-js details.jp2-opt,.gc-jd details.jp2-opt{border-top:1px dashed #e2e8f0;margin-top:4px;padding:4px 0}.gc-js details.jp2-opt>summary,.gc-jd details.jp2-opt>summary{font-weight:700;color:#475569;font-size:13px;cursor:pointer}'
    + '.gc-jd .r.jp2-sug b{font-weight:600;color:#334155}';
  (D.head || D.documentElement).appendChild(st);
}
/* staff screens: a <button> with no class and no style of its own gets the CRM's small secondary look (never on print) */
(function(){ if (D.getElementById('gc-jp2-btnfix')) return; var st = D.createElement('style'); st.id = 'gc-jp2-btnfix';
  st.textContent = '@media screen{:where(main,#gc-job-widgets) button:where(:not([class]):not([style])){border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:999px;padding:5px 13px;font:700 12.5px Inter,Arial,sans-serif;cursor:pointer;min-height:32px;line-height:1.2}'
    + ':where(main,#gc-job-widgets) button:where(:not([class]):not([style])):hover{border-color:' + ACC + ';color:' + ACC + '}:where(main,#gc-job-widgets) button:where(:not([class]):not([style])):disabled{opacity:.6;cursor:default}}';
  (D.head || D.documentElement).appendChild(st); })();
function backBtn(){ var m = D.querySelector('main'); if (!m) return null; var bs = m.getElementsByTagName('button'); for (var i = 0; i < bs.length && i < 80; i++) if (/^\s*←\s*All Projects\s*$/.test(bs[i].textContent || '')) return bs[i]; return null; }
function jobBox(){ if (field()) return null; var b = backBtn(); return b && typeof W._gcJobBox === 'function' ? W._gcJobBox(b) : null; }
function openPid(){ var op = W._gcOpenProject; return op && op.id ? s(op.id) : ''; }
function roofJob(p){ return !!p && /\broof|shingle|re-?roof/i.test([p.type, p.jobType, p.name, p.trade, p.workType].map(s).join(' ')); }

function ensurePortals(box){
  var P = box.querySelector(':scope > #gc-jp2-portals');
  if (!P) {
    var old = D.getElementById('gc-jp2-portals'); if (old) old.remove();
    P = D.createElement('section'); P.id = 'gc-jp2-portals'; P.className = 'gcjp2-portals'; P.setAttribute('data-gc-keep', '1'); P.setAttribute('aria-label', 'Portals');
    P.innerHTML = '<h4>🔗 Portals</h4><div class="gcjp2-grid"><div class="gcjp2-half" data-jp2-half="cust"><div class="gcjp2-hh">🏠 Customer portal</div></div>'
      + '<div class="gcjp2-half" data-jp2-half="sub"><div class="gcjp2-hh">👷 Sub portal</div></div></div>';
    box.insertBefore(P, box.firstChild);
  }
  return P;
}
function ensureMeasure(box){
  var pid = openPid(), M = box.querySelector(':scope > #gc-jp2-measure');
  if (!M) {
    var old = D.getElementById('gc-jp2-measure'); if (old) old.remove();
    M = D.createElement('details'); M.id = 'gc-jp2-measure'; M.setAttribute('data-gc-keep', '1');
    M.innerHTML = '<summary>📏 Measure / Plans ▾</summary><div class="gcjp2-mbody"><div class="gcjp2-mbtns"></div></div>';
    box.appendChild(M);
  }
  if (M.getAttribute('data-pid') !== pid) { M.setAttribute('data-pid', pid); M.open = roofJob(proj(pid)); }   /* roofing jobs: open by itself */
  return M.querySelector('.gcjp2-mbody');
}
W._gcJp2Slot = function(box, which){
  css();
  if (which === 'measure') { box = box || jobBox(); return box ? ensureMeasure(box) : null; }
  if (!box || box.id !== 'gc-job-widgets' || field()) return box;
  var P = ensurePortals(box);
  return P.querySelector('[data-jp2-half="' + which + '"]') || box;
};
/* an inline panel under a row (the requested-from-customer list) — the same shape the overlay had: { ov, body } */
W._gcJp2Inline = function(host, title, sub){
  css();
  var nx = host.nextElementSibling; if (nx && nx.classList.contains('gcjp2-inl')) nx.remove();
  var el = D.createElement('div'); el.className = 'gcjp2-inl'; el.setAttribute('data-gc-keep', '1'); el.setAttribute('role', 'region'); el.setAttribute('aria-label', s(title));
  el.innerHTML = '<div class="gcjp2-ih"><div><h3>' + esc(title) + '</h3><div class="gca11-mut">' + esc(sub || '') + '</div></div><button type="button" class="gca11-btn o" data-jp2-x="1" aria-label="Close">✕</button></div><div data-b="1"></div>';
  host.parentNode.insertBefore(el, host.nextSibling);
  el.addEventListener('click', function(e){ if (e.target.closest && e.target.closest('[data-jp2-x]')) el.remove(); });
  return { ov: el, body: el.querySelector('[data-b]') };
};
/* 📎 what is waiting on the customer, on the compact row */
var NEED = {};
W._gcJp2NeedCount = function(pid, bar){
  var c = NEED[pid], show = function(){ var x = NEED[pid], t = bar.querySelector('[data-jp2-need]'); if (!t || !x || !x.ok) return;
    t.textContent = x.n ? (x.open ? x.open + ' waiting on the customer' : 'everything asked for came in ✓') : 'nothing asked for yet — insurance papers, HOA letter, colors, codes…'; };
  if (c && Date.now() - c.at < 120000) { show(); return; }
  NEED[pid] = { at: Date.now(), ok: false };
  try {
    W.fetch('/.netlify/functions/cust-care', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'needs-list', pid: pid }), cache: 'no-store' })
      .then(function(r){ return r.json(); }).then(function(j){ if (!j || !j.ok) return; var it = arr(j.items); NEED[pid] = { at: Date.now(), ok: true, n: it.length, open: it.filter(function(x){ return x && x.status === 'open'; }).length }; show(); }, function(){});
  } catch (e) {}
};

/* ── 🧰 Job tools in groups ── */
var GROUPS = [
  { k: 'papers', l: '📄 Papers', re: /statement|lien|waiver|unsigned|change order|\bcos?\b|files?\b|docs?\b|proposal|estimate|find all|papers?\b|contract|pay app|invoice/i },
  { k: 'media', l: '🎬 Media', re: /photo|video|flyer|picture|camera/i },
  { k: 'measure', l: '', re: /measure|plan/i },   /* → 📏 Measure / Plans at the bottom */
  { k: 'one', l: '', re: /walkthrough|customer\b/i },
  { k: 'more', l: '⋯ More', re: /./ }
];
function groupOf(t){ for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i].re.test(t)) return GROUPS[i].k; return 'more'; }
function label(b){ return s(b.textContent).replace(/\s+/g, ' '); }
function paint(){
  try {
    if (D.hidden || field()) return;
    var box = D.getElementById('gc-job-widgets'), bar = D.getElementById('gc-jp2-tools'); if (box) css();
    var src = box && box.querySelector(':scope > .gc-a8-bar:not([data-field]):not(#gc-a8-admin)');
    if (!src) { if (bar) bar.remove(); return; }
    css(); src.setAttribute('data-jp2-src', '1');
    var B = [].slice.call(src.querySelectorAll('button')), G = { papers: [], media: [], measure: [], one: [], more: [] };
    B.forEach(function(b, i){ var t = label(b); if (!t) return; G[groupOf(t)].push({ i: i, t: t }); });
    var pid = s(src.getAttribute('data-pid')), sig = pid + '|' + B.map(label).join('|');
    if (!bar || bar.parentNode !== box) { if (bar) bar.remove(); bar = D.createElement('div'); bar.id = 'gc-jp2-tools'; bar.className = 'gcjp2-tools'; bar.setAttribute('data-gc-keep', '1'); bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Job tools'); box.insertBefore(bar, src.nextSibling); bar.__open = ''; }
    if (bar.__sig !== sig) {
      bar.__sig = sig; bar.setAttribute('data-pid', pid);
      var it = function(x){ return '<button type="button" data-jp2-i="' + x.i + '" data-jp2-t="' + esc(x.t) + '">' + esc(x.t) + '</button>'; };
      var h = '<b>🧰 Job tools</b>' + G.one.map(it).join('');
      var panels = '';
      GROUPS.forEach(function(g){ if (!g.l || !G[g.k].length) return;
        var on = bar.__open === g.k;
        h += '<button type="button" data-jp2-g="' + g.k + '" aria-expanded="' + (on ? 'true' : 'false') + '">' + g.l + ' ▾</button>';
        panels += '<div class="gcjp2-panel" data-jp2-panel="' + g.k + '"' + (on ? '' : ' hidden') + '>' + G[g.k].map(it).join('') + '</div>'; });
      bar.innerHTML = h + panels;
    }
    /* 📏 the measure group (bottom): the original's measuring buttons + 📐 PlanBuilder; the roof card is put there by ROOFMEASURE */
    var mb = W._gcJp2Slot(box, 'measure'), mbt = mb && mb.querySelector('.gcjp2-mbtns');
    if (mbt) { var mh = G.measure.map(function(x){ return '<button type="button" data-jp2-i="' + x.i + '" data-jp2-t="' + esc(x.t) + '">' + esc(x.t) + '</button>'; }).join('') + (typeof W._setView === 'function' ? '<button type="button" data-jp2-pb="1">📐 PlanBuilder</button>' : '');
      if (mbt.__h !== mh) { mbt.__h = mh; mbt.innerHTML = mh; } }
  } catch (e) { W.__gcJp2Err = String(e && e.stack || e); }
}
D.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target.closest('#gc-jp2-tools [data-jp2-g],#gc-jp2-tools [data-jp2-i],#gc-jp2-measure [data-jp2-i],#gc-jp2-measure [data-jp2-pb]') : null; if (!t) return;
  e.preventDefault(); e.stopPropagation();
  var bar = D.getElementById('gc-jp2-tools'), g = t.getAttribute('data-jp2-g');
  if (g) {   /* one group open at a time, inline under the row */
    var open = bar.__open === g ? '' : g; bar.__open = open;
    [].forEach.call(bar.querySelectorAll('[data-jp2-g]'), function(b){ b.setAttribute('aria-expanded', b.getAttribute('data-jp2-g') === open ? 'true' : 'false'); });
    [].forEach.call(bar.querySelectorAll('[data-jp2-panel]'), function(p){ p.hidden = p.getAttribute('data-jp2-panel') !== open; });
    return;
  }
  if (t.hasAttribute('data-jp2-pb')) { try { W._setView('planbuilder'); } catch (x) {} return; }
  var src = D.querySelector('#gc-job-widgets > .gc-a8-bar[data-jp2-src]'); if (!src) return;
  var B = src.querySelectorAll('button'), b = B[+t.getAttribute('data-jp2-i')], want = t.getAttribute('data-jp2-t');
  if (!b || label(b) !== want) b = [].filter.call(B, function(x){ return label(x) === want; })[0];
  if (b) b.click();
}, true);
SI.call(W, paint, 800);
/* ── 📄 the job's papers: on the desk they live in 🧭 Steps & papers (ESTFLOW's card is kept as the engine, never mounted twice) ── */
W._gcPaperRowHooks = W._gcPaperRowHooks || [];    /* fn({ p, pid, stepId, docId, doc }) → html on that paper's row (e.g. an "In portal" switch) */
W._gcPaperHeadHooks = W._gcPaperHeadHooks || [];  /* fn({ p, pid, docs }) → html in the papers header (e.g. "Put selected in portal") */
W._gcJp2Papers = function(pid, card){
  if (field() || D.getElementById('_gcJobDash') || !backBtn()) return false;   /* the phone / no real desk job page: ESTFLOW places its own card */
  W._gcJp2Card = card; if (card && card.parentNode) card.parentNode.removeChild(card);
  return true;
};
function patchJob(pid, fn){
  var now = new Date().toISOString();
  var f = function(list){ var out = (list || []).map(function(p){ if (!p || s(p.id) !== s(pid)) return p; var n = Object.assign({}, p); fn(n); n.updatedAt = now; return n; }); try { if (W._gcApplySync) W._gcApplySync('projects', out); } catch (e) {} return out; };
  if (W._setProjects) W._setProjects(f); else if (W._crm) W._crm.projects = f(W._crm.projects);
}
/* → Assign: who the paper is for / who does it, right on its row */
D.addEventListener('change', function(e){
  var t = e.target; if (!t || !t.getAttribute || !t.hasAttribute('data-js-who')) return;
  var c = D.getElementById('gc-js'); if (!c || !c.contains(t)) return;
  var key = t.getAttribute('data-js-who'), v = s(t.value);
  patchJob(c.getAttribute('data-pid'), function(n){ var w = Object.assign({}, n.stepWho || {}); w[key] = v; n.stepWho = w; });
}, true);

/* ── 🤖 Customer automations: the job's existing ⚙ Automations (patch JA — enforced by the server's job-auto.js), edited inline ── */
function canEditAuto(p){
  try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {}
  try { if (W._gcIsOfficeFull && W._gcIsOfficeFull()) return true; } catch (e) {}
  var em = ''; try { em = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) {}
  var u = arr(W._crm && W._crm.users).filter(function(x){ return x && em && low(x.email) === em; })[0];
  if (!u) return false;
  if (/admin|owner|exec|office/i.test(s(u.role) + ' ' + s(u.adminTier) + ' ' + s(u.payType))) return true;
  return !!p && (low(p.pm || p.projectManager) === low(u.name) || (em && low(p.pmEmail) === em));
}
function channelOf(p){
  var v = '';
  try { if (W._gcContactPrefs && typeof W._gcContactPrefs.get === 'function') { var r = W._gcContactPrefs.get(p); v = s(r && (r.channel || r.pref || r)); } } catch (e) {}
  if (!v) v = s(p.preferredContact || p.prefContact || p.contactPref);
  if (!v) { try { var cu = arr(W._crm && W._crm.customers).filter(function(c){ return c && s(c.id) === s(p.customerId); })[0]; v = s(cu && (cu.preferredContact || cu.prefContact)); } catch (e) {} }
  return v;
}
W._gcJp2Auto = function(pid, bar){
  var JA = W._gcJA, p = proj(pid); if (!JA || !JA.renderBox || !p || !bar || !bar.parentNode) return false;
  css();
  var nx = bar.nextElementSibling; if (nx && nx.id === 'gc-jp2-auto') { nx.remove(); return true; }
  var g = JA.groupOf(p), def = JA.defaultsFor(g) || {}, ed = canEditAuto(p), ch = channelOf(p);
  var el = D.createElement('div'); el.id = 'gc-jp2-auto'; el.className = 'gcjp2-auto'; el.setAttribute('data-gc-keep', '1'); el.setAttribute('data-pid', s(pid)); el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Customer automations for this job');
  el.innerHTML = '<div class="gcjp2-ah"><b>🤖 Customer automations — this job</b><span class="gca11-mut"> Each switch is for THIS job only (the company default is shown on each). Off = it never goes out — the server checks it before anything is sent. Changing a switch sends nothing.</span></div>'
    + '<div class="gca11-mut" data-jp2-channel>Channel: ' + (ch ? '<b>' + esc(ch) + '</b> (the customer\'s contact preference)' : 'the customer portal + e-mail (no contact preference saved on this customer)') + '</div>'
    + '<div data-jp2-host></div><div class="gcjp2-aa">' + (ed ? '<button type="button" data-jp2-asave class="pri">Save for this job</button>' : '<span class="gca11-mut">Only an owner, the office or this job\'s PM can change these.</span>') + '<button type="button" data-jp2-ax>Close</button></div>';
  bar.parentNode.insertBefore(el, bar.nextSibling);
  var st = { group: g, vals: Object.assign({}, JA.effective(p)), mode: 'job', title: '⚡ What this job does by itself', sub: 'Default for this job type: ' + g, onChange: function(v){ st.vals = v; ST.call(W, mark, 0); } };
  var host = el.querySelector('[data-jp2-host]');
  function mark(){
    [].forEach.call(host.querySelectorAll('.gcja-opt[data-k]'), function(o){ var k = o.getAttribute('data-k'), l = o.querySelector('.gcja-l'); if (!l || l.querySelector('.gcjp2-def')) return;
      var sp = D.createElement('span'); sp.className = 'gcjp2-def'; sp.textContent = 'default: ' + (def[k] ? 'on' : 'off'); l.appendChild(sp); });
    if (!ed) [].forEach.call(host.querySelectorAll('input,button'), function(x){ x.disabled = true; });
  }
  JA.renderBox(host, st); mark();
  host.addEventListener('click', function(){ ST.call(W, mark, 0); });
  el.addEventListener('click', function(e){
    var b = e.target && e.target.closest ? e.target.closest('[data-jp2-asave],[data-jp2-ax]') : null; if (!b) return;
    if (b.hasAttribute('data-jp2-ax')) { el.remove(); return; }
    if (!ed) return;
    b.disabled = true; b.textContent = 'Saving…';
    Promise.resolve(JA.set(pid, st.vals)).then(function(){ b.textContent = '✓ Saved'; ST.call(W, function(){ if (el.parentNode) el.remove(); }, 900); }, function(){ b.disabled = false; b.textContent = 'Save for this job'; });
  });
  return true;
};
/* the desk job page draws every paper in 🧭 Steps & papers (JOBDOCS / DOCAUTO stop drawing their own desk cards) */
W._gcJp2Merged = function(p){ return !field() && !!(W._gcJobSteps && W._gcJobSteps.repaint); };
/* a second tap instead of a yes/no popup: the first tap says what will happen, the second does it (6 s) */
W._gcJp2Arm = function(b, txt){
  if (!b) return false;
  if (b.getAttribute('data-jp2-armed') === '1') { b.removeAttribute('data-jp2-armed'); return true; }
  var was = b.textContent; b.setAttribute('data-jp2-armed', '1'); b.textContent = txt || 'Tap again to confirm';
  ST.call(W, function(){ if (b.getAttribute('data-jp2-armed') === '1') { b.removeAttribute('data-jp2-armed'); b.textContent = was; } }, 6000);
  return false;
};
/* ✏️ Edit Project: the outside GC portal (the GC's own site) — a plain field, kept on the job (gcPortalOutside); the 🏗 GC portal data stays */
W._gcJp2GcField = function(e, re, z, De, R){
  try {
    if (!e || !re || !z) return null;
    return e.jsx(re, { l: 'Outside GC portal — link / login (if the job has one)', children: e.jsx('input', { 'data-jp2-gcout': '1', style: R, value: z.gcPortalOutside || '',
      onChange: function(G){ var v = G.target.value; De(function(St){ return Object.assign({}, St, { gcPortalOutside: v }); }); }, placeholder: 'https://… · user name (never a password)' }) });
  } catch (x) { return null; }
};
W._gcJp2 = { paint: paint, groups: function(){ return GROUPS.map(function(g){ return g.k; }); }, groupOf: groupOf };
})(window);
</script>
""".replace('__ACC__', ACC)

REQMOD = r"""<script id="gc-patch-jobpage2-req">
/* patch JOBPAGE2 (tools/patch_JOBPAGE2.py) — the job setup checklist's one helper, early in the page (the "Finish job setup" To-Do
   below uses it as soon as a job is approved): ONLY the signed contract is required — a signed proposal / estimate counts. */
(function(W){
'use strict';
if (W._gcSetupReq) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
/* ══ B. required / suggested — the one helper ══ */
var REQ_STEP = { c1: 1, r1: 1 }, REQ_DOC = { gcb_contract: 1 };
function isRequired(x){
  if (!x) return false;
  if (Array.isArray(x)) return !!REQ_STEP[x[0]];   /* 🧭 step: [id, when, what, paper, who] */
  return !!REQ_DOC[s(x.doc)];                      /* 📑 paper */
}
/* what may count as "missing" anywhere: the signed contract — and the papers the law / the office hold the start for */
function counts(x){ return isRequired(x) || (!Array.isArray(x) && !!x && !!(x.gate || x.hold || x.xr)); }
function estsOf(pid){
  var L = arr(W._crm && W._crm.estimates); if (!L.length && Array.isArray(W._gcEstimatesState)) L = W._gcEstimatesState;
  return L.filter(function(e){ return e && s(e.pid || e.projectId) === s(pid) && e.deleted !== true && e._isDraft !== true; });
}
function sentEst(e){ return !!(e.sentPdf || arr(e.sentPdfs).length || s(e.sentAt) || s(e.sentDate) || s(e.portalPostedAt) || s(e._sentAt)); }
function estSigned(e){
  var st = low(e.status || e.clientStatus);
  return e.customerSigned === true || e.signed === true || !!s(e.signedAt) || !!s(e.esignedAt) || !!s(e.contractSignedAt) || !!s(e.acceptedAt)
    || low(e.contractStatus) === 'signed' || /^(signed|accepted|won)$/.test(st) || (st === 'approved' && sentEst(e));
}
function isProposal(e){ return /proposal/i.test([e.kind, e.type, e.docType, e.name, e.title].map(s).join(' ')); }
var signedHooks = [];   /* fn(job, 'contract') → { signed, via, txt } */
function contractSigned(p){
  if (!p) return { signed: false };
  if (p.contractSigned === true || s(p.contractSignedAt) || s(p.contractUrl) || s(p.contractFile) || p.contractTypedAt || low(p.jobStage) === 'signed' || (p.autoDocs && p.autoDocs.contract))
    return { signed: true, via: 'contract', txt: 'signed contract' };
  try { var J = W._gcJobDocs, st = J && J.paperState ? J.paperState(p, 'gcb_contract') : null; if (st && st.done && !st.sent && !st.na) return { signed: true, via: 'paper', txt: 'signed contract' }; } catch (e) {}
  for (var hi = 0; hi < signedHooks.length; hi++) { try { var hr = signedHooks[hi](p, 'contract'); if (hr && hr.signed) return { signed: true, via: hr.via || 'contract', txt: hr.txt || 'signed contract' }; } catch (e) {} }   /* a shared signed-state function (another patch) plugs in here */
  var E = estsOf(p.id).filter(estSigned);
  if (E.length) return { signed: true, via: isProposal(E[0]) ? 'proposal' : 'estimate', txt: isProposal(E[0]) ? 'signed proposal' : 'signed estimate' };
  var docs = arr(W._crm && W._crm.projectDocs).filter(function(d){ return d && s(d.pid || d.projectId) === s(p.id) && !d.deleted; });
  for (var i = 0; i < docs.length; i++) {
    var d = docs[i], t = [d.cat, d.category, d.name, d.title, d.filename].map(s).join(' ');
    if (/unsigned|draft|template/i.test(t)) continue;
    if (/signed/i.test(t) && /proposal/i.test(t)) return { signed: true, via: 'proposal', txt: 'signed proposal' };
    if (/signed/i.test(t) && /estimate/i.test(t)) return { signed: true, via: 'estimate', txt: 'signed estimate' };
    if (/contract|agreement/i.test(t) && (d.signed === true || s(d.signedAt) || /signed/i.test(t))) return { signed: true, via: 'contract', txt: 'signed contract' };
  }
  return { signed: false };
}
function emergency(p){ try { return !!(W._gcJobDocs && W._gcJobDocs.emergency && W._gcJobDocs.emergency(p)); } catch (e) { return false; } }
/* the REQUIRED items still missing (the "Finish job setup" To-Do, the ➡ Next line): only the signed contract */
function missing(p){ if (!p || emergency(p)) return []; return contractSigned(p).signed ? [] : ['signed contract']; }
/* 📑 the agreement row: ✓ from a signed proposal / estimate (the paper's own state wins when there is one) */
function jdState(p, x){
  if (!isRequired(x)) return null;
  var c = contractSigned(p); if (!c.signed || c.via === 'paper') return null;
  return { done: true, older: true, txt: '✓ ' + c.txt };
}
function jdHead(p, items){
  var req = arr(items).filter(isRequired), opt = arr(items).length - req.length, c = req.length ? contractSigned(p) : null;
  return ' <span class="m" data-jp2-req="' + (req.length ? (c.signed ? 'ok' : 'missing') : 'none') + '">· '
    + (req.length ? (c.signed ? '<b style="color:#166534">✓ Signed contract</b>' + (c.via === 'proposal' || c.via === 'estimate' ? ' (' + esc(c.txt) + ')' : '') : '<b style="color:#b91c1c">Required: signed contract</b>') + ' · ' : '')
    + opt + ' optional tool' + (opt === 1 ? '' : 's') + '</span>';
}
W._gcSetupReq = { isRequired: isRequired, counts: counts, contractSigned: contractSigned, missing: missing, jdState: jdState, jdHead: jdHead, estSigned: estSigned, signedHooks: signedHooks };
})(window);
</script>
"""
# the helper, before SETUPTO (its first user)
AUTOI = src.index('// GrayCo CRM — Automation Suite\n// #13  Won Job Auto-Setup'); assert src.count('// GrayCo CRM — Automation Suite\n// #13  Won Job Auto-Setup') == 1
AUTOS = src.rindex('<script>', 0, AUTOI); assert AUTOI - AUTOS < 200
src = src[:AUTOS] + REQMOD + src[AUTOS:]
# ── the helper + the layout, before 🧭 JOBSTEPS ──
rep('<script id="gc-patch-jobsteps">', MODULE + '<script id="gc-patch-jobsteps">')

# ── SETUPTO: the To-Do counts only the REQUIRED item (the signed contract) ──
rep("  function missing(p){\n    var m = [];\n    if (!s(p.pm || p.projectManager)) m.push('PM assignment');",
    "  function missing(p){\n    if (W._gcSetupReq) return W._gcSetupReq.missing(p);   /* patch JOBPAGE2: only the signed contract is required */\n    var m = [];\n    if (!s(p.pm || p.projectManager)) m.push('PM assignment');")

# ── 🧭 JOBSTEPS ──
rep("function autoDone(p, x){\n  try {\n    if (FINV[x[0]])",
    "function autoDone(p, x){\n  try {\n    if (W._gcSetupReq && W._gcSetupReq.isRequired(x)) { var cs = W._gcSetupReq.contractSigned(p); if (cs.signed) return cs.txt; }   /* patch JOBPAGE2: a signed proposal / estimate counts */\n    if (FINV[x[0]])")
rep("function nextOf(p, l){ for (var i = 0; i < l.length; i++) if (!OPT[l[i][0]] && !stepDone(p, l[i])) return l[i]; return null; }",
    "function isReq(x){ return W._gcSetupReq ? W._gcSetupReq.isRequired(x) : !OPT[x[0]]; }   /* patch JOBPAGE2 */\n"
    "function nextOf(p, l){ for (var i = 0; i < l.length; i++) if (!OPT[l[i][0]] && isReq(l[i]) && !stepDone(p, l[i])) return l[i]; return null; }   /* patch JOBPAGE2: the next REQUIRED step */\n"
    "function nextSug(p, l){ for (var i = 0; i < l.length; i++) if (!OPT[l[i][0]] && !isReq(l[i]) && !stepDone(p, l[i])) return l[i]; return null; }")
rep("if (on) st[id] = { by: me(), at: now }; else delete st[id];",
    "if (on) st[id] = on === 'na' ? { by: me(), at: now, na: true } : { by: me(), at: now }; else delete st[id];   /* patch JOBPAGE2: ✕ Not needed */")
# html(): required step(s) first, the rest under "Optional tools ▾"
H0 = "function html(p){\n  var K = kinds(p), st = p.steps || {}"
assert src.count(H0) == 1
i = src.index(H0); j = src.index("\nfunction findBack(){", i)
NEW_HTML = r"""/* patch JOBPAGE2: the job's 📄 papers (ESTFLOW's packet) live here — one place for papers: each on its step, the rest under 📎 Other papers */
function pk(p){ try { var F = W._gcEstFlow; return F && F.allowed && F.allowed() && F.packet ? F.packet(p.id) : null; } catch (e) { return null; } }
var PMAP = { proposal: { c1: 1, r1: 1 }, co: { c4: 1 }, warranty: { c8: 1, r8: 1 } };
var WHO = ['Customer signs', 'Customer', 'PM', 'Office', 'Sub', 'Crew', 'File'];
function stat(){ var c = W._gcJp2Card, e = c && c.querySelector('[data-gcef-st]'); return e ? e.innerHTML : ''; }
function jp2Sig(p){ var k = pk(p); return [JSON.stringify(p.stepWho || {}), k ? k.est.id + ':' + k.docs.map(function(d){ return d.id; }).join(',') : '', stat(), W._gcJp2Card && W._gcJp2Card.__sig || '', pdSig(p)].join('|'); }
function pdSig(p){ try { var D2 = W._gcPortalDef; if (D2 && typeof D2.paperSig === 'function') return s(D2.paperSig(p)); var PD = W._gcPortalDoc; if (PD && PD.isOn) return Object.keys(PD_KEYS).map(function(k){ return PD.isOn(p, k) ? 1 : 0; }).join(''); } catch (e) {} return ''; }
function hooks(L, a){ var h = ''; (Array.isArray(L) ? L : []).forEach(function(f){ try { var r = typeof f === 'function' ? f(a) : ''; if (r) h += r; } catch (e) {} }); return h; }   /* other patches add their per-paper switches here (e.g. In portal) */
function whoSel(p, key, def){
  var cur = s((p.stepWho || {})[key]) || s(def), o = WHO.slice(); if (o.indexOf(s(def)) < 0 && s(def)) o.unshift(s(def)); if (cur && o.indexOf(cur) < 0) o.unshift(cur);
  return '<label class="jp2-who">→ <select data-js-who="' + esc(key) + '" aria-label="Assign: who it is for / who does it">' + o.map(function(v){ return '<option' + (v === cur ? ' selected' : '') + '>' + esc(v) + '</option>'; }).join('') + '</select></label>';
}
function pBtns(d){ return '<span class="jp2-pb"><button type="button" data-gcef-a="open" data-gcef-id="' + esc(d.id) + '" aria-label="Open ' + esc(d.name) + '">👁 Open</button><button type="button" data-gcef-a="dl" data-gcef-id="' + esc(d.id) + '" aria-label="Download ' + esc(d.name) + '" title="Download">⬇ Download</button><button type="button" data-gcef-a="pr" data-gcef-id="' + esc(d.id) + '" aria-label="Print ' + esc(d.name) + '" title="Print">🖨 Print</button></span>'; }
var PD_KEYS = { proposal: 1, co: 1, warranty: 1, cancel: 1, lien: 1 };
function pdKey(x, d){ var k = d ? s(d.id) : ''; return PD_KEYS[k] ? k : ''; }
function inPortal(p, x, d){
  var PD = W._gcPortalDoc, pk2 = pdKey(x, d);
  if (PD && pk2 && typeof PD.renderSwitch === 'function') { try { var sw = PD.renderSwitch(p, pk2); if (sw) return ' <span class="jp2-pdsw" data-jp2-pdsw="' + esc(pk2) + '">' + sw + '</span>'; } catch (e) {} }   /* the portal-defaults branch's own switch */
  var on = false;
  try { if (d && d.id === 'proposal') on = /In the customer.s portal|Signed by the customer/.test(stat()); else if (x && x[3] && W._gcJobDocs && W._gcJobDocs.paperState) { var st = W._gcJobDocs.paperState(p, x[3]); on = !!(st && st.sent); } } catch (e) {}
  return on ? ' <span class="jp2-inp" data-js-inportal="1">📲 In portal</span>' : '';
}
/* patch JOBPAGE2 (owner: "don't duplicate"): every paper of the job in ONE list — 📄 ESTFLOW's filled papers, 📑 the job-type papers
   (JOBDOCS: state · 📤 Send · ✓ Done · N/A), ✍️ the e-sign papers (DOCAUTO: status · ✍️ Send to sign). A paper sits on its step's row;
   the rest under 📎 Other papers. The key is the paper's library key (gcb_…); ESTFLOW's change order / warranty ARE those papers. */
var SAME = { co: 'gcb_change_order', warranty: 'gcb_warranty' };
function jdM(p){ try { var J = W._gcJobDocs; return J && J.deskParts ? J.deskParts(p) : null; } catch (e) { return null; } }
function daM(p){ try { var A = W._gcDocAuto; return A && A.view ? A.view(p) : null; } catch (e) { return null; } }
function jdWants(p){ var M = jdM(p); return !!(M && (M.wants || M.items.length)); }
function daOn(p){ try { return !!(W._gcDocAuto && W._gcDocAuto.active && W._gcDocAuto.active(p)); } catch (e) { return false; } }
function nt(t){ return s(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
function hsh(t){ t = String(t || ''); var h = 5381; for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + ':' + t.length; }
function mSig(p){ var a = ''; try { if (W._gcJobDocs && W._gcJobDocs.html) a = hsh(W._gcJobDocs.html(p)); } catch (e) {} var A = daM(p); return a + '|' + (A ? A.sig : ''); }
function daBits(p, A, b){
  if (!A || !b) return '';
  var st = A.stOf(b);
  return '<span class="jp2-da" data-daid="' + esc(b.id) + '">✍️ ' + (st.txt ? esc(st.txt) : 'e-sign') + '</span>' + (!st.req ? '<button type="button" data-da-one="' + esc(b.id) + '" title="Puts it in the customer\'s portal to e-sign">✍️ Send to sign</button>' : '');
}
function jdBits(P, x, withTitle, noOpen, jkHere){
  return '<span class="jp2-jd"' + (jkHere ? ' data-jk="' + esc(x.k) + '"' : '') + '>' + (withTitle ? '📄 <span data-ptitle="1">' + esc(x.label) + '</span> ' : '') + P.badges.replace(/<span class="(reqt|sugt)">[^<]*<\/span>/g, '') + ' ' + P.state + (noOpen ? '' : P.open) + P.acts + '</span>';
}
function row(p, x, sug, B, M, A){
  var ok = stepDone(p, x), d = B.d, jx = B.x, db = B.b, P = jx && M ? M.parts(jx) : null;
  var title = d ? d.name : jx ? jx.label : db ? db.name : '', showT = title && nt(x[2]).indexOf(nt(title)) < 0;
  var alt = d && jx && SAME[d.id] !== (s(jx.doc) || s(jx.k));   /* the proposal on the contract step, and the agreement too: both, each named once */
  var keys = [].concat(d ? ['ef:' + d.id] : [], jx ? [s(jx.doc) || s(jx.k)] : [], db ? [db.id] : []).filter(function(v, i, a){ return a.indexOf(v) === i; });
  return '<div class="st' + (ok ? ' done' : '') + (sug ? ' sug' : ' req') + '" data-step="' + esc(x[0]) + '"' + (d ? ' data-paper="' + esc(d.id) + '"' : '') + ' data-pks="' + esc(keys.join(' ')) + '"' + (P && !alt ? ' data-jk="' + esc(jx.k) + '"' : '') + '><input type="checkbox" data-js-done' + (ok ? ' checked' : '') + (ok && ok.auto ? ' disabled title="Ticked by itself"' : '') + ' aria-label="Done"><div><div class="w">' + esc(x[1]) + (sug ? ' <span class="sugt">Suggested</span>' : ' <span class="reqt">Required</span>') + '</div><div class="x">' + esc(x[2]) + (showT ? ' <span class="m">· 📄 <span data-ptitle="1">' + esc(title) + '</span></span>' : '') + '</div><div class="m">' + whoSel(p, x[0], x[4]) + (ok ? ' · ✓ ' + (ok.na ? 'not needed' + (ok.by ? ' (' + esc(ok.by) + ')' : '') : ok.auto ? esc(ok.auto) + ' (by itself)' : esc(ok.by) + ' ' + esc(nice(ok.at))) : '') + inPortal(p, x, d) + (P && !alt ? ' ' + P.tag.replace(/^<div class="tag">/, '<span class="tag">').replace(/<\/div>/, '</span>') : '') + '</div>'
    + (d ? pBtns(d) : jx ? '' : x[3] ? '<button type="button" data-js-doc="' + esc(x[3]) + '">📄 Open the paper</button>' : '') + (x[3] === 'gcb_lead_01' ? ' <a href="/epa-renovate-right.pdf" target="_blank" rel="noopener" style="display:inline-block;border:1px solid #cbd5e1;border-radius:7px;padding:3px 9px;font:600 12px Inter,Arial,sans-serif;color:#0f172a;text-decoration:none;margin-top:3px">📘 EPA pamphlet (print / give)</a>' : '')   /* EPAPAM */
    + (P ? (alt ? '<div class="jp2-alt" data-jk="' + esc(jx.k) + '">· or ' + jdBits(P, jx, true, false) + ' ' + P.tag.replace(/^<div class="tag">/, '<span class="tag">').replace(/<\/div>/, '</span>') + '</div>' : jdBits(P, jx, false, !!d)) : '')
    + daBits(p, A, db)
    + hooks(W._gcPaperRowHooks, { p: p, pid: s(p.id), stepId: x[0], docId: d ? d.id : s(x[3]), doc: d || null })
    + (sug && !ok ? ' <button type="button" data-js-na>✕ Not needed</button>' : '') + '</div></div>';
}
/* a paper that is not a step: 📎 Other papers */
function orow(p, B, M, A){
  var d = B.d, jx = B.x, db = B.b, P = jx && M ? M.parts(jx) : null, key = jx ? (s(jx.doc) || s(jx.k)) : d ? 'ef:' + d.id : db.id;
  var title = d ? d.name : jx ? jx.label : db.name, req = !!(P && (P.rq && W._gcSetupReq || P.legal));
  var keys = [].concat(d ? ['ef:' + d.id] : [], jx ? [s(jx.doc) || s(jx.k)] : [], db ? [db.id] : []).filter(function(v, i, a){ return a.indexOf(v) === i; });
  return '<div class="st ' + (req ? 'req' : 'sug') + (P && P.cls ? P.cls : '') + '"' + (d ? ' data-paper="' + esc(d.id) + '"' : '') + ' data-pks="' + esc(keys.join(' ')) + '"' + (jx ? ' data-jk="' + esc(jx.k) + '"' : '') + '><span></span><div><div class="x"><span data-ptitle="1">' + esc(title) + '</span>' + (P ? P.badges : ' <span class="sugt">Suggested</span>') + '</div>'
    + '<div class="m">' + whoSel(p, 'doc:' + (d ? d.id : key), d && d.sign || db ? 'Customer signs' : 'Customer') + inPortal(p, null, d) + (P ? ' ' + P.tag.replace(/^<div class="tag">/, '<span class="tag">').replace(/<\/div>/, '</span>') : '') + '</div>'
    + (d ? pBtns(d) : '') + (P ? jdBits(P, jx, false, !!d) : '') + daBits(p, A, db)
    + hooks(W._gcPaperRowHooks, { p: p, pid: s(p.id), stepId: '', docId: d ? d.id : key, doc: d || null }) + '</div></div>';
}
function html(p){
  var K = kinds(p), k = pk(p), M = jdM(p), A = daM(p), used = {}, h = '<h4>🧭 Steps & papers</h4><div class="m">What to do, which paper, and who it goes to — in order. Each paper is here once: on its step, or under 📎 Other papers. Only the signed contract is required (a signed proposal or estimate counts); the rest are optional tools.</div>';
  try { if (W._gcJobDocs && W._gcJobDocs.css) W._gcJobDocs.css(); } catch (e) {}
  /* the papers by key */
  var JI = {}, JO = [], JD = {}; (M ? M.items : []).forEach(function(x){ var kk = s(x.k) || s(x.doc), dk = s(x.doc) || kk; if (!kk || JI[kk]) return; JI[kk] = x; JO.push(kk); (JD[dk] = JD[dk] || []).push(kk); });
  var AI = {}, AO = []; (A ? A.list.concat(A.more) : []).forEach(function(b){ if (b && b.id && !AI[b.id]) { AI[b.id] = b; AO.push(b.id); } });
  var EO = k ? k.docs.slice() : [];
  var take = function(key, kk){ var B = { x: null, b: null, d: null }; if (!kk && key) kk = (JD[key] || []).filter(function(z){ return !used['jd:' + z]; })[0]; if (kk && JI[kk] && !used['jd:' + kk]) { B.x = JI[kk]; used['jd:' + kk] = 1; key = s(B.x.doc) || key; } if (key && AI[key] && !used['da:' + key]) { B.b = AI[key]; used['da:' + key] = 1; }
    if (key) EO.forEach(function(d){ if (!B.d && SAME[d.id] === key && !used['ef:' + d.id]) { B.d = d; used['ef:' + d.id] = 1; } }); return B; };
  /* the header: ✍️ e-sign gate, 📄 the packet, 📑 job-type papers, ✍️ e-sign papers */
  if (A && A.missing.length) h += '<div class="jp2-gate"><b>⛔ This job cannot start</b>' + A.gateNote + ' until these are in the customer\'s hands (portal, e-mail or signed): ' + A.missing.map(function(z){ return esc(z.name) + ' <button type="button" data-da-hand="' + esc(z.id) + '">✓ Given in person</button>'; }).join(' · ') + '</div>';
  if (k) {   /* the packet's header, once: ⬇ Download all · 🖨 Print all · the portal status (📤 Put in portal) */
    var c = W._gcJp2Card, mm = c && c.querySelector('.m'), lic = c && c.querySelector('[data-gcef-lic]');
    h += '<div class="jp2-ph" data-jp2-papers="1"><span class="m">📄 ' + (mm ? mm.innerHTML : esc(k.est.name || 'Estimate')) + '</span><span class="jp2-pha"><button type="button" data-gcef-a="dlall">⬇ Download all</button><button type="button" data-gcef-a="prall">🖨 Print all</button>' + (W._gcPortalDef && typeof W._gcPortalDef.postSelected === 'function' || W._gcPortalDoc && typeof W._gcPortalDoc.post === 'function' ? '<button type="button" data-jp2-postsel="1">📲 Put selected in portal</button>' : '') + hooks(W._gcPaperHeadHooks, { p: p, pid: s(p.id), docs: k.docs }) + '</span>'
      + '<div class="gcef-st" data-gcef-st>' + (stat() || '…') + '</div>' + (lic ? lic.outerHTML : '') + '</div>';
  }
  if (M && (M.items.length || M.wants)) h += '<div class="jp2-jdh" data-jp2-jdh="1"><span class="m">📑 Job-type papers' + (M.tyLabel ? ' · ' + esc(M.tyLabel) : '') + M.head + ' · nothing goes out by itself — 📤 Send is your click' + M.edit + '</span>' + M.top + (M.items.length ? '' : '<div class="m">No paperwork for this job type yet — set the job type (water, fire, mold, asbestos, lead, construction …).</div>') + '</div>';
  if (A && (A.list.length || A.more.length)) h += '<div class="jp2-dah" data-jp2-dah="1"><span class="m">✍️ E-sign papers · ' + A.signed + '/' + A.list.length + ' signed · at most ' + A.MAX + ', to the customer\'s portal (the customer gets one e-mail) · ' + (A.auto ? 'this job sends them by itself' : 'older job: tap to send') + '</span>' + (A.waiting ? '<button type="button" data-da-go>✍️ Send ' + A.waiting + ' paper' + (A.waiting === 1 ? '' : 's') + ' to sign</button>' : '') + '</div>';
  var dFor = function(x){ var B = take(s(x[3])); if (!B.d && k) { var d = k.docs.filter(function(z){ return PMAP[z.id] && PMAP[z.id][x[0]] && !used['ef:' + z.id]; })[0]; if (d) { B.d = d; used['ef:' + d.id] = 1; if (!B.x && SAME[d.id]) { var t2 = take(SAME[d.id]); B.x = t2.x; B.b = B.b || t2.b; } } } return B; };
  K.forEach(function(kk){
    var l = stepsFor(kk, p), req = l.filter(isReq), sug = l.filter(function(x){ return !isReq(x); }), rd = req.filter(function(x){ return stepDone(p, x); }).length, nx = nextOf(p, l), ns = nx ? null : nextSug(p, l);   /* patch DOCSTEPS + JOBPAGE2 */
    h += '<details' + (req.length && rd < req.length ? ' open' : '') + '><summary>' + esc(PLAY[kk][0]) + (req.length ? ' · required ' + rd + '/' + req.length : ' · optional tools') + '</summary>'
      + '<div class="m" data-js-next="' + esc(nx ? nx[0] : '') + '" data-js-sug="' + esc(ns ? ns[0] : '') + '" style="' + (nx ? 'font-weight:700;color:#0f766e;' : 'color:#64748b;') + 'margin:2px 0 4px">'
      + (nx ? '➡ Next: ' + esc(nx[2]) + ' (' + esc(nx[1]) + ')' : ns ? 'Suggested: ' + esc(ns[2]) : req.length ? '✓ Signed contract — nothing else is required' : '') + '</div>';
    req.forEach(function(x){ h += row(p, x, false, dFor(x), M, A); });
    if (sug.length) { var sh = sug.map(function(x){ return row(p, x, true, dFor(x), M, A); }).join(''); h += '<details class="jp2-opt"><summary>Optional tools ▾ (' + sug.length + ')</summary>' + sh + '</details>'; }
    h += '</details>';
  });
  /* 📎 Other papers: job-type papers by when (the ones the law / office made required stay in sight; plain ones under Optional tools), then the rest */
  var oh = '', n = 0, WN = (M && M.WHEN) || { before: 'Before work starts', during: 'During the job', after: 'At completion' };
  ['before', 'during', 'after'].forEach(function(w){
    var main = '', opt = '', no = 0;
    JO.forEach(function(kk){ var x = JI[kk]; if (used['jd:' + kk] || x.when !== w) return; var B = take(s(x.doc) || kk, kk), P = M.parts(x), r = orow(p, B, M, A); n++; if (P.sg) { opt += r; no++; } else main += r; });
    if (main || opt) oh += '<div class="jp2-sec">' + esc(WN[w] || w) + '</div>' + main + (opt ? '<details class="jp2-opt"><summary>Optional tools ▾ (' + no + ')</summary>' + opt + '</details>' : '');
  });
  var rest = '';
  JO.forEach(function(kk){ if (!used['jd:' + kk]) { var B = take(s(JI[kk].doc) || kk, kk); rest += orow(p, B, M, A); n++; } });
  EO.forEach(function(d){ if (used['ef:' + d.id]) return; used['ef:' + d.id] = 1; var B = { d: d, x: null, b: null }; if (SAME[d.id]) { var t3 = take(SAME[d.id]); B.x = t3.x; B.b = t3.b; } rest += orow(p, B, M, A); n++; });
  AO.forEach(function(id){ if (used['da:' + id]) return; used['da:' + id] = 1; rest += orow(p, { d: null, x: null, b: AI[id] }, M, A); n++; });
  if (rest) oh += (oh ? '<div class="jp2-sec">More papers for this job</div>' : '') + rest;
  if (n) h += '<details open class="jp2-other"><summary>📎 Other papers (' + n + ')</summary>' + oh + '</details>';
  if (M && M.bottom) h += M.bottom;
  return h;
}"""
src = src[:i] + NEW_HTML + src[j:]
rep("    if (!p || !kinds(p).length) { if (cur) cur.remove(); return; }",
    "    if (!p || (!kinds(p).length && !pk(p) && !jdWants(p) && !daOn(p))) { if (cur) cur.remove(); return; }   /* patch JOBPAGE2: every paper of the job shows here */")
rep("    var sig = JSON.stringify([p.id, kinds(p), p.steps || {}, kinds(p).map(function(k){ return doneIds(p, k).join(','); })]);",
    "    var sig = JSON.stringify([p.id, kinds(p), p.steps || {}, kinds(p).map(function(k){ return doneIds(p, k).join(','); }), jp2Sig(p), mSig(p)]);   /* patch JOBPAGE2: + papers / who / portal status / job-type + e-sign papers */")
rep_in('<script id="gc-patch-jobsteps">', '</script>', "    cur.setAttribute('data-pid', p.id); cur.setAttribute('data-sig', sig); cur.innerHTML = html(p);",
    "    cur.setAttribute('data-pid', p.id); cur.setAttribute('data-gcef', p.id); cur.setAttribute('data-sig', sig); cur.innerHTML = html(p);   /* patch JOBPAGE2: data-gcef — ESTFLOW's own buttons work here */", 1)
rep("SI.call(W, paint, 1400);\nW._gcJobSteps = {", "SI.call(W, paint, 1400);\nW._gcJobSteps = { repaint: function(){ var c = D.getElementById('gc-js'); if (c) c.setAttribute('data-sig', ''); paint(); },   /* patch JOBPAGE2 */")
# 📄 ESTFLOW: on the desk job page the packet is shown in 🧭 Steps & papers (its card is kept, not mounted — one list of papers)
rep("    var a = D.querySelector('main .gc-jobhead') || D.querySelector('.gc-jobhead'); if (!a || !a.parentNode) return;\n    var du = a.nextSibling",
    "    if (W._gcJp2Papers && W._gcJp2Papers(pid, h)) return;   /* patch JOBPAGE2: desk → 🧭 Steps & papers */\n    var a = D.querySelector('main .gc-jobhead') || D.querySelector('.gc-jobhead'); if (!a || !a.parentNode) return;\n    var du = a.nextSibling")
# ⚙ Customer automations: Change opens inline under the bar on the desk (the sheet stays for the phone)
rep("  b.addEventListener('click', function(e){ if (e.target && e.target.getAttribute('data-ja-open')) open(b.getAttribute('data-pid')); });",
    "  b.addEventListener('click', function(e){ if (e.target && e.target.getAttribute('data-ja-open')) { if (!field && W._gcJp2Auto && W._gcJp2Auto(b.getAttribute('data-pid'), b)) return; open(b.getAttribute('data-pid')); } });   /* patch JOBPAGE2: inline on the desk */")
rep("stepDone: stepDone, nextOf: nextOf };", "stepDone: stepDone, nextOf: nextOf, nextSug: nextSug };   /* patch JOBPAGE2: + nextSug */")

# ── 📑 JOBDOCS card ──
rep("' <span class=\"m\">· ' + done + ' of ' + items.length + ' done</span></h4>'",
    "(W._gcSetupReq ? W._gcSetupReq.jdHead(p, items) : ' <span class=\"m\">· ' + done + ' of ' + items.length + ' done</span>') + '</h4>'   /* patch JOBPAGE2: only the signed contract is required */")
rep("var st = stateOfItem(p, x), lock = x.gate && !em && !x.stale && !given(p, x);",
    "var st = stateOfItem(p, x) || (W._gcSetupReq ? W._gcSetupReq.jdState(p, x) : null), lock = x.gate && !em && !x.stale && !given(p, x);\n"
    "      var __rq = !W._gcSetupReq || W._gcSetupReq.isRequired(x), __sg = w === 'before' && !__rq && !(x.la || x.ep || x.gate || x.xr || x.hold || x.due || (EP && EP.meta && (EP.meta(x) || {}).due));   /* patch JOBPAGE2: a plain suggested paper */\n"
    "      if (__sg) nS++; var __row = '';")
rep("h += '<div class=\"r' + (x.stale ? ' old' : '') + '\" data-jk=\"' + esc(x.k) + '\"><div class=\"l\"><b>' + esc(x.label) + '</b>'",
    "__row += '<div class=\"r' + (x.stale ? ' old' : '') + (__sg ? ' jp2-sug' : '') + '\" data-jk=\"' + esc(x.k) + '\"><div class=\"l\"><b>' + esc(x.label) + '</b>' + (W._gcSetupReq && __rq ? ' <span class=\"reqt\">Required</span>' : __sg ? ' <span class=\"sugt\">Suggested</span>' : '')")
rep("    h += '<div class=\"sec\">' + WHEN[w] + '</div>';",
    "    h += '<div class=\"sec\">' + WHEN[w] + '</div>'; var sug = '', nS = 0;   /* patch JOBPAGE2 */")
rep("        + '</div></div>';\n    });\n  });\n  try { if (W._gcJobReq && W._gcJobReq.cardBottom)",
    "        + '</div></div>';\n      if (__sg) sug += __row; else h += __row;\n    });\n"
    "    if (sug) h += '<details class=\"jp2-opt\"><summary>Optional tools ▾ (' + nS + ')</summary>' + sug + '</details>';   /* patch JOBPAGE2 */\n  });\n  try { if (W._gcJobReq && W._gcJobReq.cardBottom)")
rep(".gc-jd{background:#fff;border:1px solid #e2e8f0;border-left:4px solid #241968;", ".gc-jd{background:#fff;border:1px solid #e2e8f0;border-left:4px solid " + ACC + ";")
rep(".gc-jd .sec{font-weight:800;font-size:12px;color:#241968;", ".gc-jd .sec{font-weight:800;font-size:12px;color:" + ACC + ";")
# EPAHUD card top: a paper the signed proposal / estimate already covers is not "to send"
rep("var L = toSend(p), over = L.filter(function(z){ return z.d.over; }).length",
    "var L = toSend(p).filter(function(z){ return !(W._gcSetupReq && z && z.x && W._gcSetupReq.jdState(p, z.x)); }), over = L.filter(function(z){ return z.d.over; }).length")

# ── 📎 AUTO11: compact row in the customer half, inline Open, no navy ──
rep_in("st.id = 'gc-a11-css';", "(D.head || D.documentElement).appendChild(st);", "#241968", ACC)
rep_in("st.id = 'gc-a11-css';", "(D.head || D.documentElement).appendChild(st);", "#1b1640", "#0f172a")
rep("function openNeeds(pid){\n  var p = proj(pid), O = overlay(",
    "function openNeeds(pid, host){\n  var p = proj(pid), O = (host && W._gcJp2Inline ? function(t, u){ return W._gcJp2Inline(host, '📎 Requested from customer', u); } : overlay)(")   # patch JOBPAGE2: inline under the row
rep("b.innerHTML = '<span><b>📎 Requested from customer</b> <span class=\"gca11-mut\">insurance papers, HOA letter, colors, codes…</span></span><button type=\"button\" data-a11=\"needs\">📎 Open</button>';",
    "b.innerHTML = '<span><b>📎 Requested from customer</b> <span class=\"gca11-mut\" data-jp2-need>insurance papers, HOA letter, colors, codes…</span></span><button type=\"button\" data-a11=\"needs\">Open</button>';   /* patch JOBPAGE2 */\n"
    "  try { if (W._gcJp2NeedCount) W._gcJp2NeedCount(String(p.id), b); } catch (e) {}")
rep("if (t) openNeeds(p.id);",
    "if (t) { var nx = b.nextElementSibling; if (nx && nx.classList.contains('gcjp2-inl')) { nx.remove(); return; } openNeeds(p.id, b.closest('#gc-jp2-portals') ? b : null); }   /* patch JOBPAGE2: inline */")
rep("var root = window._gcJobBox(back), have = root.querySelector(':scope > .gca11-jobbar');   /* patch JOBTOP */",
    "var root = window._gcJobBox(back); if (window._gcJp2Slot) root = window._gcJp2Slot(root, 'cust'); var have = root.querySelector(':scope > .gca11-jobbar');   /* patch JOBTOP + JOBPAGE2: 🔗 Portals → customer */")
# 🏠 Portal card (patch Q) → the customer half
rep("  var back = hit.back, root = window._gcJobBox(back);   /* patch JOBTOP: under the tabs, not above the summary */",
    "  var back = hit.back, root = window._gcJobBox(back);   /* patch JOBTOP: under the tabs, not above the summary */\n  if (window._gcJp2Slot) root = window._gcJp2Slot(root, 'cust');   /* patch JOBPAGE2: 🔗 Portals → customer */")
# 👷 Subs & portal messages → the sub half
rep("  var box = window._gcJobBox(hit.back);   /* patch JOBTOP */\n  if (have && have.getAttribute('data-pid') === String(op.id) && have.parentNode === box) return;",
    "  var box = window._gcJobBox(hit.back);   /* patch JOBTOP */\n  if (window._gcJp2Slot) box = window._gcJp2Slot(box, 'sub');   /* patch JOBPAGE2: 🔗 Portals → sub */\n  if (have && have.getAttribute('data-pid') === String(op.id) && have.parentNode === box) return;")
# 🏠 Roof from address → 📏 Measure / Plans at the bottom; the staff accent, not orange
rep("    if (!head || !head.parentNode) return;\n    var ef = D.querySelector('section.gcef[data-gcef]')",
    "    var __mg = W._gcJp2Slot ? W._gcJp2Slot(null, 'measure') : null;   /* patch JOBPAGE2: in 📏 Measure / Plans (bottom of the job's tools) */\n"
    "    if (__mg) { if (old.parentNode !== __mg) __mg.appendChild(old); return; }\n"
    "    if (!head || !head.parentNode) return;\n    var ef = D.querySelector('section.gcef[data-gcef]')")
rep("'.gcrm button.pri{background:#b45309;border-color:#b45309;color:#fff}", "'.gcrm button.pri{background:" + ACC + ";border-color:" + ACC + ";color:#fff}")

# 🏗 GC portal row: never on the job page (owner 12/9: "if it's for a GC they have a portal for a GC") — its code / data stay
rep("  var show = p && (isGc(p) || isCommercial(p));",
    "  var show = false;   /* patch JOBPAGE2 (owner 12/9): never on the job page — a GC customer uses the normal customer portal; isGc / the panel stay */")
# ✍️ Customer papers: the navy "Put N papers in the portal" button → the staff accent
rep('data-da-go style="border:0;background:#0F1D2F;', 'data-da-go style="border:0;background:' + ACC + ';')
# SETUPTO's "was it just approved?" memory: seeded once, 2 s after load — on a slow start the job list is not in yet, so the first
# approval on this computer was missed. Seed again until the list is in (never over a status already remembered).
rep("""setTimeout(async function(){
  var projects = await idb('projects'); if(!Array.isArray(projects)) projects = [];
  projects.forEach(function(p){ _lastProjectStatuses[p.id] = (p.status||'').toLowerCase(); });
}, 2000);""", """setTimeout(async function seedStatuses(){
  var projects = await idb('projects'); if(!Array.isArray(projects)) projects = [];
  projects.forEach(function(p){ if (!(p.id in _lastProjectStatuses)) _lastProjectStatuses[p.id] = (p.status||'').toLowerCase(); });
  if (!projects.length && (seedStatuses.n = (seedStatuses.n || 0) + 1) < 30) setTimeout(seedStatuses, 2000);   /* patch JOBPAGE2: the list was not in yet */
}, 2000);""")

# ══ JOBPAGE2 part 2 (owner: "don't duplicate"): the 📑 Paperwork list (JOBDOCS) and the ✍️ Customer papers card (DOCAUTO) are drawn
#    INSIDE 🧭 Steps & papers on the desk — each paper once (its step row, or 📎 Other papers), every function on that row.
#    JOBDOCS / DOCAUTO keep their data, timers and click handlers; they only stop drawing their own cards on the desk.

# ── 📑 JOBDOCS: one row's parts (state / Open / actions) as a function, and the card's top / bottom for the merged view ──
OLD_LOOP = """    L.forEach(function(x){
      var st = stateOfItem(p, x) || (W._gcSetupReq ? W._gcSetupReq.jdState(p, x) : null), lock = x.gate && !em && !x.stale && !given(p, x);
      var __rq = !W._gcSetupReq || W._gcSetupReq.isRequired(x), __sg = w === 'before' && !__rq && !(x.la || x.ep || x.gate || x.xr || x.hold || x.due || (EP && EP.meta && (EP.meta(x) || {}).due));   /* patch JOBPAGE2: a plain suggested paper */
      if (__sg) nS++; var __row = '';
"""
i = src.index(OLD_LOOP); assert src.count(OLD_LOOP) == 1
j = src.index("      if (__sg) sug += __row; else h += __row;\n    });\n", i)
body = src[i + len(OLD_LOOP):j]
# body = the "var due = …;" line + the "__row += …;" statement (as patched above)
due_line, row_stmt = body.split('\n', 1)
assert due_line.strip().startswith('var due = '), due_line[:40]
assert row_stmt.lstrip().startswith("__row += '<div class=\"r'"), row_stmt[:60]
# pieces of the row statement
def cut(a, b):
    ia = row_stmt.index(a); ib = row_stmt.index(b, ia) if b else len(row_stmt)
    return row_stmt[ia:ib]
BADGES = cut("(W._gcSetupReq && __rq ?", "\n        + '<div class=\"tag\">")
TAG = cut("'<div class=\"tag\">", " + '</div>'\n        + '<div class=\"b\">'")
STATE = cut("(st ? '<span class=\"' + (st.sent ? 'due' : 'ok') + '\">' + esc(st.txt) + '</span>' : due)", "\n        + (x.needsForm ?")
OPEN = cut("(x.needsForm ? (office() ?", "\n        + (x.doc === 'gcb_pay_app' ? (st")
ACTS = cut("(x.doc === 'gcb_pay_app' ? (st", "\n        + '</div></div>';")
# strip the trailing line comments inside ACTS (they end at a newline) so it can sit in one expression
import re
ACTS = re.sub(r"   /\*[^\n]*?\*/", "", ACTS)
BADGES = BADGES.rstrip()
NEW_LOOP = """    L.forEach(function(x){
      var P = itemParts(p, x, w, em, start); if (P.sg) nS++;   /* patch JOBPAGE2: the row's parts (also drawn in 🧭 Steps & papers) */
      var __row = '<div class="r' + P.cls + '" data-jk="' + esc(x.k) + '"><div class="l"><b>' + esc(x.label) + '</b>' + P.badges + P.tag + '</div><div class="b">' + P.state + P.open + P.acts + '</div></div>';
      if (P.sg) sug += __row; else h += __row;
    });
"""
src = src[:i] + NEW_LOOP + src[j + len("      if (__sg) sug += __row; else h += __row;\n    });\n"):]
PARTS = """/* patch JOBPAGE2: one paper's parts — the 📑 card's row and the same paper on its 🧭 Steps & papers row */
function itemParts(p, x, w, em, start){
  var st = stateOfItem(p, x) || (W._gcSetupReq ? W._gcSetupReq.jdState(p, x) : null), lock = x.gate && !em && !x.stale && !given(p, x);
  var __rq = !W._gcSetupReq || W._gcSetupReq.isRequired(x), __sg = w === 'before' && !__rq && !(x.la || x.ep || x.gate || x.xr || x.hold || x.due || (EP && EP.meta && (EP.meta(x) || {}).due));
""" + "  " + due_line.strip() + """
  return { st: st, rq: __rq, sg: __sg, lock: lock, legal: !!(x.la || x.ep || x.gate || x.xr || x.hold), cls: (x.stale ? ' old' : '') + (__sg ? ' jp2-sug' : ''),
    badges: """ + BADGES + """,
    tag: """ + TAG + """,
    state: """ + STATE + """,
    open: """ + OPEN + """,
    acts: """ + ACTS + """ };
}
/* patch JOBPAGE2: the card's top and bottom (header, ＋ add, EPA / HUD summary, emergency notes, history) for 🧭 Steps & papers */
function deskParts(p){
  if (!p) return null;
  var J = jd(p), saved = !!J.items, items = saved ? arr(J.items) : want(p).items, ty = saved ? arr(J.types) : types(p), em = emergency(p), start = s(p.startDate).slice(0, 10), top = '', bottom = '';
  try { if (W._gcJobReq && W._gcJobReq.cardAdd) top += W._gcJobReq.cardAdd(p); } catch (e) {}
  try { if (W._gcEpaHud && W._gcEpaHud.cardTop) top += W._gcEpaHud.cardTop(p, items); } catch (e) {}
  if (em) top += '<div class="em">🚨 Emergency mitigation job — these papers are due, but they never hold the job back.</div>';
  var ef = em && company(p) !== 'environmental' ? envFound(p) : []; if (ef.length) top += '<div class="em" style="background:#fff7ed;border-color:#fed7aa;color:#9a3412">☣️ ' + esc(ef.join(' / ')) + ' found on this emergency job — GrayCo Environmental needs to get involved (a To-Do is on the office list). The work here is not held back.</div>';
  if (!saved && items.length) top += '<div class="em" style="background:#f8fafc;border-color:#e2e8f0;color:#334155">This job does not have its paperwork list yet. <button type="button" data-jd="add" class="g">＋ Add this paperwork to the job</button></div>';
  try { if (W._gcJobReq && W._gcJobReq.cardBottom) bottom += W._gcJobReq.cardBottom(p); } catch (e) {}
  return { items: items, saved: saved, em: em, start: start, WHEN: WHEN, tyLabel: ty.length ? rowsLabel(ty) : '', top: top, bottom: bottom,
    head: W._gcSetupReq ? W._gcSetupReq.jdHead(p, items) : '', edit: admin() ? ' <button type="button" data-jd="edit" style="min-height:28px;padding:2px 8px">✏️ Edit the table</button>' : '',
    wants: !!(J.items || types(p).length || (W._gcJobReq && W._gcJobReq.canAdd && W._gcJobReq.canAdd(p))),
    parts: function(x){ return itemParts(p, x, x.when, em, start); } };
}
"""
rep("function rowsLabel(keys){ var rows = table().types;", PARTS + "function rowsLabel(keys){ var rows = table().types;")
rep("W._gcJobDocs = { stateOfItem: stateOfItem,", "W._gcJobDocs = { deskParts: deskParts, itemParts: itemParts,   /* patch JOBPAGE2 */ stateOfItem: stateOfItem,")
# the desk card is drawn in 🧭 Steps & papers (the field card #gc-jd-f stays)
rep("    signedRefresh(p.id); syncSigned(p);\n    var back = findBack(); if (!back || typeof W._gcJobBox !== 'function') return;\n    var box = W._gcJobBox(back); if (!box) return; css();\n    var body = html(p);",
    "    signedRefresh(p.id); syncSigned(p);\n    var back = findBack(); if (!back || typeof W._gcJobBox !== 'function') return;\n    var box = W._gcJobBox(back); if (!box) return; css();\n"
    "    if (W._gcJp2Merged && W._gcJp2Merged(p)) { if (cur) cur.remove(); return; }   /* patch JOBPAGE2: drawn in 🧭 Steps & papers (one list of papers) */\n    var body = html(p);")
rep("e.target.closest('#gc-jd [data-jd], #gc-jd-f [data-jd]') : null; if (!b) return;",
    "e.target.closest('#gc-jd [data-jd], #gc-jd-f [data-jd], #gc-js [data-jd]') : null; if (!b) return;   /* patch JOBPAGE2: + 🧭 Steps & papers */")
rep("var c = b.closest('#gc-jd, #gc-jd-f'), pid = c && c.getAttribute('data-pid')",
    "var c = b.closest('#gc-jd, #gc-jd-f, #gc-js'), pid = c && c.getAttribute('data-pid')")
rep("if (op && op.id && D.getElementById('gc-jd')) portalLog(proj(op.id));",
    "if (op && op.id && (D.getElementById('gc-jd') || D.getElementById('gc-js'))) portalLog(proj(op.id));   /* patch JOBPAGE2 */")

# ── ✍️ DOCAUTO: its papers' state for 🧭 Steps & papers; no own card on the desk; its buttons work there (no popups there) ──
rep("    var sig = JSON.stringify([p.id, missing(p), list.map(function(b){ return b.id; }), more.map(function(b){ return b.id; }), reqs.map(function(r){ return r.id + r.status + r.inPortal; }), sent]);\n",
    "    var sig = JSON.stringify([p.id, missing(p), list.map(function(b){ return b.id; }), more.map(function(b){ return b.id; }), reqs.map(function(r){ return r.id + r.status + r.inPortal; }), sent]);\n"
    "    if (W._gcJp2Merged && W._gcJp2Merged(p)) { if (cur) cur.remove(); if (MSIG[p.id] !== sig) { MSIG[p.id] = sig; try { if (W._gcJobSteps && W._gcJobSteps.repaint) W._gcJobSteps.repaint(); } catch (e) {} } return; }   /* patch JOBPAGE2: drawn in 🧭 Steps & papers */\n")
VIEW = """/* patch JOBPAGE2: the ✍️ papers' state, for 🧭 Steps & papers (the same words as the card) */
var MSIG = {};
function view(p){
  if (!p || !active(p)) return null;
  var c = PAPERS[p.id] || {}, l = LISTS[p.id] || {}, list = c.list || [], more = c.more || [], reqs = l.items || [], sent = (p.docAuto && p.docAuto.sent) || {};
  var rq = function(b){ return reqs.find(function(r){ return r.kind === 'doc' && s(r.refId) === 'dl_' + b.id && r.status !== 'void'; }); };
  var inList = function(b){ return list.some(function(z){ return z.id === b.id; }); };
  var stOf = function(b){ var r = rq(b);
    if (inList(b)) return { req: !!r, signed: !!(r && r.status === 'signed'), txt: !r ? (sent[b.id] ? '⏳ sending…' : '— not sent yet') : r.status === 'signed' ? '✅ Signed' + (r.signed && r.signed.name ? ' by ' + s(r.signed.name) : '') : r.status === 'declined' ? '⚠️ Declined' : r.inPortal ? '📬 In the portal — waiting to sign' : '⏳ waiting' };
    return { req: !!r, signed: !!(r && r.status === 'signed'), txt: r ? (r.status === 'signed' ? '✅ Signed' : '📬 In the portal') : '' }; };
  var mz = missing(p).map(function(id){ var b = byId(id); return { id: id, name: b ? b.name : id }; });
  return { list: list, more: more, stOf: stOf, inList: inList, missing: mz, gateNote: mz.length ? gateNote(p) : '', MAX: MAX,
    waiting: list.filter(function(b){ return !rq(b); }).length, signed: list.filter(function(b){ var r = rq(b); return r && r.status === 'signed'; }).length,
    auto: !!(started(p) || (p.docAuto && p.docAuto.on)), sig: JSON.stringify([list.map(function(b){ return b.id; }), more.map(function(b){ return b.id; }), reqs.map(function(r){ return r.id + r.status + r.inPortal; }), sent, mz.map(function(z){ return z.id; })]) };
}
"""
rep("D.addEventListener('click', function(e){\n  var hb = e.target && e.target.closest ? e.target.closest('#gc-da [data-da-hand]') : null;\n  if (hb) { var hid = hb.getAttribute('data-da-hand'), hp = D.getElementById('gc-da').getAttribute('data-pid'), hbn = byId(hid);\n    if (W.confirm('Mark \"",
    VIEW + "D.addEventListener('click', function(e){\n  var hb = e.target && e.target.closest ? e.target.closest('#gc-da [data-da-hand], #gc-js [data-da-hand]') : null;   /* patch JOBPAGE2: + 🧭 Steps & papers */\n"
    "  if (hb) { var hid = hb.getAttribute('data-da-hand'), hp = hb.closest('#gc-da, #gc-js').getAttribute('data-pid'), hbn = byId(hid);\n"
    "    var __ok = hb.closest('#gc-js') && W._gcJp2Arm ? W._gcJp2Arm(hb, '✓ Yes — given in person (keep the signed copy)') : null; if (__ok === false) return;   /* patch JOBPAGE2: a second tap, no popup */\n"
    "    if (__ok || W.confirm('Mark \"")
rep("  var b = e.target && e.target.closest ? e.target.closest('#gc-da [data-da-go], #gc-da [data-da-one]') : null; if (!b) return;\n  var pid = D.getElementById('gc-da').getAttribute('data-pid'), one = b.getAttribute('data-da-one');\n  if (paused()) { W.alert('⏸ Data-entry mode is on — nothing is sent.'); return; }",
    "  var b = e.target && e.target.closest ? e.target.closest('#gc-da [data-da-go], #gc-da [data-da-one], #gc-js [data-da-go], #gc-js [data-da-one]') : null; if (!b) return;   /* patch JOBPAGE2: + 🧭 Steps & papers */\n"
    "  var pid = b.closest('#gc-da, #gc-js').getAttribute('data-pid'), one = b.getAttribute('data-da-one');\n"
    "  if (paused()) { try { if (W._gcSys && W._gcSys.toast) W._gcSys.toast('⏸ Data-entry mode is on — nothing is sent.', true); else W.alert('⏸ Data-entry mode is on — nothing is sent.'); } catch (er) {} return; }   /* patch JOBPAGE2: a note, not a popup */")
rep("W._gcDocAuto = { gate: gate,", "W._gcDocAuto = { view: view,   /* patch JOBPAGE2 */ gate: gate,")

# ── ✏️ Edit Project: a small plain field for an outside GC portal (the GC's own site: link / user name — never a password) ──
rep("window._gcAMJobPanel?window._gcAMJobPanel(e,re,z,De):null/* patch APEMAILS */,",
    "window._gcAMJobPanel?window._gcAMJobPanel(e,re,z,De):null/* patch APEMAILS */,window._gcJp2GcField?window._gcJp2GcField(e,re,z,De,R):null/* patch JOBPAGE2 */,")
rep("          'moreClientEmails',\n", "          'moreClientEmails',\n          /* patch JOBPAGE2: the outside GC portal (link / login) on ✏️ Edit Project */\n          'gcPortalOutside',\n")

open(path, 'w', encoding='utf-8').write(src)
print('JOBPAGE2: patched')
