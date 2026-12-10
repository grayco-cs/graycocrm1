#!/usr/bin/env python3
"""patch DENYREASON (owner 12/10, a sub sign-up on ✅ Approvals with "✕ Deny sign-up"): "if i deny i need to tell them a reason and
email that deny with why, sometimes ill just deny sometimes they have wrong info etc, i also need to see the pdf documents they are
giving me here too".
  python3 tools/patch_DENYREASON.py [index.html]

The server (netlify/functions/portal-access.js s-bids-approve { deny }, _lib/signupdeny.js; subportal.js signup-resubmit) and the
bid site (subportal-app/src/SignupFix.jsx) carry the rest. What changes in index.html (the CRM):
  · a new <script id="gc-patch-denyreason"> right after patch BPAPPR's block: window._gcDenyReason —
      - open(b, onDeny): the in-page Deny panel (no alert / confirm): "Just deny" (a short polite e-mail), "Deny — wrong / missing
        info" (reasons: COI missing / expired, workers' comp missing, W-9 missing, wrong company info, wrong trade, license, other + a
        note; the e-mail says what to fix with a link to fix and resubmit), "Deny — not a fit" (optional note); "Don't e-mail them";
        👁 Preview e-mail (the server's own words, nothing sent); room on the button row for a future "Block";
      - docsHtml(b): the papers the sign-up uploaded (COI, WC / exemption, W-9, license, other PDFs / images) with what the COI reader
        found (insurer, policy, dates, limits); Open = inline viewer for admins / owners (by role: __GC_AUTH__.isAdmin), others ⬇ download;
      - rowHtml hook (patch APX rowHtml → W._gcDenyDocsRow): the papers on the ✅ Approvals sign-up row.
  · patch SUB's window._gcSubsBids: decide(id, ok, deny) passes the reason; preview(id, deny).
  · patch SUB's Subs → 🔨 Bid site requests "Deny" opens the same panel.
  · patch BPAPPR: the row's "✕ Deny sign-up" and the 📋 Review sheet's ✕ Deny open the panel (were W.confirm); the sheet lists the
    papers; the row title says "↩ Resubmitted after: <reasons>" for a sign-up sent back after a "fix" denial; the toast says e-mailed or not.
Anchors are asserted to occur exactly once; a re-run prints "already patched". Marker: /* DENYREASON */
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '/* DENYREASON */'

def once(t, a, b, name):
    n = t.count(a)
    assert n == 1, '%s: anchor found %d times: %r' % (name, n, a[:100])
    return t.replace(a, b)

t = open(path, encoding='utf-8').read()
if MARK in t:
    print('already patched')
    sys.exit(0)

BLOCK = r"""<script id="gc-patch-denyreason">
/* DENYREASON */
/* __GC_PATCH_DENYREASON__ — ✕ Deny a sub sign-up WITH A REASON, and see the papers they sent (owner 12/10; tools/patch_DENYREASON.py).
   The Deny panel (in the page, no pop-up): Just deny · Deny — wrong / missing info (reasons + note; the e-mail lists what to fix and links
   to fix and resubmit — everything they entered is kept) · Deny — not a fit (optional note). "Don't e-mail them". 👁 Preview e-mail.
   Server: portal-access.js s-bids-approve { approve: false, deny: { mode, reasons, note, email } } (admin / office, as before) — the
   e-mail goes from the portal sender in the sub's language and the denial is logged on the sign-up (who, when, reasons, note, e-mailed).
   The papers: s-sync's bids[].docs (staff only) — Open inline for admins / owners (by role), ⬇ download for everyone else.
   Console: _gcDenyReason.open(b, onDeny), .docsHtml(b), .state() */
(function(W, D){
'use strict';
if (W.__GC_PATCH_DENYREASON__) return; W.__GC_PATCH_DENYREASON__ = true;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC DENYREASON]', e && e.message || e); } catch (x) {} }
function toast(t, bad){ try { if (W._gcSys && W._gcSys.toast) return W._gcSys.toast(t, bad); } catch (e) {} }
function admin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
var REASONS = [['coi', 'COI missing / expired'], ['wc', 'Workers\' comp missing'], ['w9', 'W-9 missing'], ['company', 'Wrong company info'], ['trade', 'Wrong trade'], ['license', 'License'], ['other', 'Other']];
var MODES = [['plain', 'Just deny', 'They get a short, polite "your sign-up was not approved" e-mail.'],
  ['fix', 'Deny — wrong / missing info', 'Pick what is wrong. The e-mail tells them exactly what to fix, with a link to fix it and resubmit — everything they entered is kept.'],
  ['fit', 'Deny — not a fit', 'A polite "not a fit for our work right now" e-mail, with your note if you add one.']];
var P = null;   /* the open panel's state */
function css(){
  if (D.getElementById('gcdr-css')) return;
  var st = D.createElement('style'); st.id = 'gcdr-css';
  st.textContent = '#gcdr-panel{position:fixed;inset:0;z-index:100320;background:rgba(17,24,39,.45);display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box}'
    + '#gcdr-panel .gcdr-box{background:#fff;border-radius:14px;max-width:620px;width:100%;max-height:92vh;overflow:auto;padding:16px;font:14px/1.45 system-ui,Arial;color:#1f2937;box-sizing:border-box}'
    + '.gcdr-hd{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}.gcdr-hd b{font-size:17px;color:#991b1b}.gcdr-x{border:0;background:#f3f4f6;border-radius:8px;width:38px;height:38px;font-size:18px;cursor:pointer}'
    + '.gcdr-who{color:#4b5563;font-size:13px;margin:2px 0 10px;overflow-wrap:anywhere}'
    + '.gcdr-mode{display:block;border:1px solid #e5e7eb;border-radius:10px;padding:9px 11px;margin:0 0 8px}.gcdr-mode.on{border-color:#ef4444;background:#fef2f2}'
    + '.gcdr-mode b{font-size:14px}.gcdr-mode small{display:block;color:#4b5563;font-size:12.5px;margin-left:24px}.gcdr-mode input{margin-right:8px;transform:scale(1.15)}'
    + '.gcdr-rs{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:6px;margin:8px 0 4px 24px}.gcdr-r{display:flex;gap:7px;align-items:center;border:1px solid #e5e7eb;border-radius:8px;padding:7px 9px;background:#fff;cursor:pointer;font-size:13.5px}.gcdr-r.on{border-color:#f87171;background:#fff7f7}'
    + '.gcdr-note{width:100%;box-sizing:border-box;min-height:70px;border:1px solid #d1d5db;border-radius:8px;padding:8px 10px;font:14px/1.4 system-ui,Arial;margin:6px 0 2px;resize:vertical}'
    + '.gcdr-lbl{font-weight:700;font-size:13px;margin-top:8px;display:block}.gcdr-nm{display:flex;gap:8px;align-items:center;margin:10px 0 2px;font-size:14px;cursor:pointer}'
    + '.gcdr-info{font-size:12.5px;color:#4b5563;margin:2px 0 8px}.gcdr-err{color:#b91c1c;font-weight:700;margin:6px 0}'
    + '.gcdr-bs{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px}.gcdr-b{border-radius:8px;padding:9px 14px;font:700 14px system-ui,Arial;cursor:pointer;min-height:40px;border:1px solid #d1d5db;background:#fff;color:#1f2937}'
    + '.gcdr-b.dn{background:#b91c1c;border-color:#b91c1c;color:#fff}.gcdr-b[disabled]{opacity:.6;cursor:wait}.gcdr-slot{display:contents}'
    + '.gcdr-pv{margin-top:10px;border:1px solid #e5e7eb;border-radius:10px;overflow:hidden}.gcdr-pvh{background:#f9fafb;padding:7px 10px;font-size:13px;border-bottom:1px solid #e5e7eb;overflow-wrap:anywhere}.gcdr-pvf{width:100%;height:440px;border:0;display:block;background:#fff}'
    + '.gcdr-docs{margin-top:6px;border:1px solid #e5e7eb;border-radius:10px;padding:7px 9px;background:#fafafa;font-size:13px;color:#1f2937;max-width:100%;box-sizing:border-box;overflow-wrap:anywhere}'
    + '.gcdr-dh{font-weight:700;font-size:12.5px;color:#374151;margin-bottom:4px}.gcdr-dh small{font-weight:400;color:#6b7280}'
    + '.gcdr-doc{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;padding:5px 0;border-top:1px dashed #e5e7eb}.gcdr-doc:first-of-type{border-top:0}.gcdr-dl{font-weight:700}.gcdr-fn{color:#4b5563}.gcdr-ex{color:#4b5563;font-size:12px}.gcdr-ex.bad{color:#b45309;font-weight:700}'
    + '.gcdr-op{border:1px solid #d1d5db;background:#fff;border-radius:7px;padding:4px 10px;font:700 12.5px system-ui,Arial;cursor:pointer;color:#1f2937;text-decoration:none;min-height:30px;display:inline-flex;align-items:center}'
    + '.gcdr-read{width:100%;font-size:12px;color:#065f46;background:#ecfdf5;border-radius:6px;padding:3px 7px}.gcdr-read.typed{color:#92400e;background:#fffbeb}'
    + '#gcdr-view{position:fixed;inset:0;z-index:100330;background:rgba(17,24,39,.6);display:flex;align-items:center;justify-content:center;padding:10px;box-sizing:border-box}'
    + '#gcdr-view .gcdr-vb{background:#fff;border-radius:12px;width:min(980px,100%);height:min(92vh,1100px);display:flex;flex-direction:column;overflow:hidden}'
    + '.gcdr-vh{display:flex;gap:8px;align-items:center;padding:8px 10px;border-bottom:1px solid #e5e7eb;font-size:14px}.gcdr-vh b{flex:1;overflow-wrap:anywhere}.gcdr-vbody{flex:1;min-height:0;background:#f3f4f6;display:flex;justify-content:center;overflow:auto}'
    + '.gcdr-vbody iframe{width:100%;height:100%;border:0;background:#fff}.gcdr-vbody img{max-width:100%;object-fit:contain;align-self:flex-start}'
    + '@media (max-width:560px){#gcdr-panel{padding:0;align-items:flex-end}#gcdr-panel .gcdr-box{border-radius:14px 14px 0 0;max-height:94vh}.gcdr-rs{margin-left:0}.gcdr-pvf{height:360px}}';
  (D.head || D.documentElement).appendChild(st);
}
/* ── the papers ── */
function money(n){ n = Number(n); return n > 0 ? '$' + n.toLocaleString('en-US') : ''; }
function readLine(d){
  var r = d && d.read; if (!r) return '';
  var a = [];
  if (r.insurer) a.push(esc(r.insurer)); if (r.policy) a.push('policy ' + esc(r.policy));
  if (r.exemptKind) a.push('exemption' + (r.state ? ' (' + esc(r.state) + ')' : ''));
  if (r.eff || r.readExp) a.push(esc(r.eff || '?') + ' → ' + esc(r.readExp || '?'));
  if (r.eachOcc) a.push(money(r.eachOcc) + ' each occurrence'); if (r.aggregate) a.push(money(r.aggregate) + ' aggregate'); if (r.wcEach) a.push('WC ' + money(r.wcEach) + ' each accident');
  arr(r.also).forEach(function(p){ if (p && (p.insurer || p.policy || p.exp)) a.push('also ' + esc(p.kind) + (p.insurer ? ' ' + esc(p.insurer) : '') + (p.exp ? ' exp ' + esc(p.exp) : '')); });
  if (!a.length) return '';
  var typed = arr(r.typed).length || r.expFrom === 'typed';
  return '<div class="gcdr-read' + (typed ? ' typed' : '') + '" data-gcdr-read="1">🔎 Read from the paper' + (r.auto ? '' : '') + ': ' + a.join(' · ') + (typed ? ' · ✍ some of it typed by the sub' : '') + '</div>';
}
function dlUrl(d){ var u = s(d.url); if (!u) return ''; return u + (u.indexOf('?') > -1 ? '&' : '?') + 'download=' + encodeURIComponent(s(d.name) || 'document'); }
function docsHtml(b){
  if (!b) return '';
  var L = arr(b.docs), today = new Date().toISOString().slice(0, 10), bid = esc(b.id), inl = admin();
  if (!L.length) return '<div class="gcdr-docs" data-gcdr-docs="' + bid + '" data-n="0"><div class="gcdr-dh">📎 Documents they uploaded <small>· staff only</small></div><span class="gcdr-fn">No documents uploaded yet.</span></div>';
  return '<div class="gcdr-docs" data-gcdr-docs="' + bid + '" data-n="' + L.length + '"><div class="gcdr-dh">📎 Documents they uploaded (' + L.length + ') <small>· staff only — never shown to other subs or customers</small></div>'
    + L.map(function(d, i){
      var ic = d.kind === 'img' ? '🖼' : '📄', ex = '';
      if (d.exempt) ex = '<span class="gcdr-ex">exempt</span>';
      else if (d.exp) ex = '<span class="gcdr-ex' + (d.exp < today ? ' bad' : '') + '">' + (d.exp < today ? '⚠ expired ' : 'exp ') + esc(d.exp) + '</span>';
      else if (d.expUnknown) ex = '<span class="gcdr-ex bad">expiry not found on the paper</span>';
      var lic = d.lic && (d.lic.state || d.lic.number) ? ' <span class="gcdr-ex">' + esc([d.lic.state, d.lic.type, d.lic.number ? '#' + d.lic.number : ''].filter(Boolean).join(' ')) + '</span>' : '';
      var btn = !d.url ? '<span class="gcdr-ex">file not available</span>'
        : inl ? '<button type="button" class="gcdr-op" data-gcdr-open="' + bid + '|' + i + '">Open</button>'
        : '<a class="gcdr-op" data-gcdr-dl="' + bid + '|' + i + '" href="' + esc(dlUrl(d)) + '" download="' + esc(d.name) + '" rel="noopener">⬇ Download</a>';
      return '<div class="gcdr-doc" data-gcdr-doc="' + esc(d.type) + '"><span class="gcdr-dl">' + ic + ' ' + esc(d.label) + '</span><span class="gcdr-fn">' + esc(d.name) + '</span>' + ex + lic + btn + readLine(d) + '</div>';
    }).join('') + '</div>';
}
function bidOf(id){ return arr(W._gcSubsBids && W._gcSubsBids.list()).filter(function(x){ return x && s(x.id) === s(id); })[0] || null; }
W._gcDenyDocsRow = function(r){ try { if (!r || r.kind !== 'bid_signup') return ''; return docsHtml(bidOf(r.id)); } catch (e) { warn(e); return ''; } };
function view(b, i){
  if (!admin()) return;   /* inline for admins / owners only (the others get the download link) */
  var d = arr(b && b.docs)[i]; if (!d || !d.url) return;
  css(); var old = D.getElementById('gcdr-view'); if (old) old.remove();
  var v = D.createElement('div'); v.id = 'gcdr-view'; v.setAttribute('data-gc-keep', '1'); v.setAttribute('data-gc-noac', '1'); v.setAttribute('role', 'dialog'); v.setAttribute('aria-label', 'Document');
  v.innerHTML = '<div class="gcdr-vb"><div class="gcdr-vh"><b>' + esc(d.label) + ' — ' + esc(d.name) + ' · ' + esc(b.company || b.email) + '</b><a class="gcdr-op" href="' + esc(dlUrl(d)) + '" download="' + esc(d.name) + '" rel="noopener">⬇ Download</a><button type="button" class="gcdr-x" data-gcdr-vx="1" aria-label="Close">✕</button></div>'
    + '<div class="gcdr-vbody" data-gcdr-shown="' + esc(d.name) + '">' + (d.kind === 'img' ? '<img alt="' + esc(d.name) + '" src="' + esc(d.url) + '">' : d.kind === 'pdf' ? '<iframe title="' + esc(d.name) + '" src="' + esc(d.url) + '"></iframe>' : '<div style="padding:24px">This file cannot be shown here — use ⬇ Download.</div>') + '</div></div>';
  v.addEventListener('click', function(ev){ var t = ev.target; if (t === v || (t.closest && t.closest('[data-gcdr-vx]'))) v.remove(); });
  D.body.appendChild(v);
}
D.addEventListener('click', function(ev){
  var t = ev.target && ev.target.closest ? ev.target.closest('[data-gcdr-open]') : null; if (!t) return;
  ev.preventDefault(); ev.stopPropagation();
  var p = s(t.getAttribute('data-gcdr-open')).split('|'); view(bidOf(p[0]) || (P && P.b && s(P.b.id) === p[0] ? P.b : null) || sheetBid(p[0]), Number(p[1]) || 0);
}, true);
function sheetBid(id){ return W.__gcdrSheetB && s(W.__gcdrSheetB.id) === s(id) ? W.__gcdrSheetB : null; }
/* ── the Deny panel ── */
function denyObj(){ var k = []; REASONS.forEach(function(r){ if (P.reasons[r[0]]) k.push(r[0]); }); return { mode: P.mode, reasons: P.mode === 'fix' ? k : [], note: P.mode === 'plain' ? '' : s(P.note), email: !P.noMail }; }
function check(){ var d = denyObj(); if (d.mode === 'fix' && !d.reasons.length) return 'Pick what they need to fix (or use "Just deny").'; if (d.mode === 'fix' && d.reasons.indexOf('other') > -1 && !d.note) return 'You picked "Other" — add a note saying what to fix.'; return ''; }
function draw(){
  var m = D.getElementById('gcdr-panel'); if (!m || !P) return;
  var b = P.b, d = denyObj(), es = s(b.lang) === 'es';
  var h = '<div class="gcdr-box" role="dialog" aria-label="Deny sign-up"><div class="gcdr-hd"><b>✕ Deny sign-up — ' + esc(b.company || b.name || b.email) + '</b><button type="button" class="gcdr-x" data-gcdr="x" aria-label="Close">✕</button></div>'
    + '<div class="gcdr-who">' + esc([b.name, b.email, b.phone].filter(Boolean).join(' · ')) + (b.resubmitted ? ' · ↩ resubmitted after: ' + esc(arr(b.resubmitted.reasons).join(', ')) : '') + '</div>';
  MODES.forEach(function(x){
    var on = P.mode === x[0];
    h += '<div class="gcdr-mode' + (on ? ' on' : '') + '" data-gcdr-modebox="' + x[0] + '"><label style="cursor:pointer;display:block"><input type="radio" name="gcdr-mode" data-gcdr-mode="' + x[0] + '"' + (on ? ' checked' : '') + '><b>' + esc(x[1]) + '</b><small>' + esc(x[2]) + '</small></label>';
    if (on && x[0] === 'fix') h += '<div class="gcdr-rs">' + REASONS.map(function(r){ var c = !!P.reasons[r[0]]; return '<label class="gcdr-r' + (c ? ' on' : '') + '"><input type="checkbox" data-gcdr-r="' + r[0] + '"' + (c ? ' checked' : '') + '>' + esc(r[1]) + '</label>'; }).join('') + '</div>';
    h += '</div>';
  });
  if (P.mode !== 'plain') h += '<label class="gcdr-lbl" for="gcdr-note">' + (P.mode === 'fix' ? 'Note — what to fix, in your words (they see this' + (d.reasons.indexOf('other') > -1 ? '; needed for "Other"' : '; optional') + ')' : 'Note to them (optional — they see this)') + '</label><textarea id="gcdr-note" class="gcdr-note" data-gcdr-note="1" maxlength="1200" placeholder="' + (P.mode === 'fix' ? 'e.g. The COI you sent expired 10/1 — send the renewal' : 'e.g. We have enough painters in Shelby County right now') + '">' + esc(P.note) + '</textarea>';
  h += '<label class="gcdr-nm"><input type="checkbox" data-gcdr-nomail="1"' + (P.noMail ? ' checked' : '') + '> Don\'t e-mail them</label>'
    + '<div class="gcdr-info" data-gcdr-info="1">' + (P.noMail ? 'Nothing is e-mailed. The sign-up is denied and the reason is logged on it.' : (b.email ? 'The e-mail goes to ' + esc(b.email) + ' from the GrayCo portal, in ' + (es ? 'Spanish' : 'English') + '.' : 'There is no e-mail on this sign-up — nothing will be sent.')) + ' Logged on the sign-up: who denied, when, how, reasons, note' + (P.noMail ? '' : ', e-mailed') + '.</div>'
    + (P.err ? '<div class="gcdr-err" role="alert">' + esc(P.err) + '</div>' : '')
    + '<div class="gcdr-bs"><button type="button" class="gcdr-b dn" data-gcdr="go"' + (P.busy ? ' disabled' : '') + '>' + (P.busy ? 'Denying…' : '✕ Deny sign-up' + (P.noMail ? '' : ' & e-mail')) + '</button>'
    + (P.noMail ? '' : '<button type="button" class="gcdr-b" data-gcdr="pv">' + (P.pv ? '▲ Hide e-mail preview' : '👁 Preview e-mail') + '</button>')
    + '<span class="gcdr-slot" data-gcdr-slot="block"></span><button type="button" class="gcdr-b" data-gcdr="x">Cancel</button></div>';
  if (P.pv && !P.noMail) h += '<div class="gcdr-pv" data-gcdr-pv="1">' + (P.pv.loading ? '<div class="gcdr-pvh">Loading the preview…</div>' : P.pv.err ? '<div class="gcdr-pvh gcdr-err">' + esc(P.pv.err) + '</div>'
    : '<div class="gcdr-pvh"><b>To:</b> ' + esc(P.pv.to || '(no e-mail)') + ' &nbsp; <b>Subject:</b> <span data-gcdr-subj="1">' + esc(P.pv.subject) + '</span></div><iframe class="gcdr-pvf" title="E-mail preview" data-gcdr-pvf="1" sandbox="allow-same-origin"></iframe>') + '</div>';
  h += '</div>';
  m.innerHTML = h;
  var f = m.querySelector('[data-gcdr-pvf]'); if (f && P.pv && P.pv.html) { try { f.srcdoc = P.pv.html; } catch (e) {} }
}
function preview(){
  var e = check(); if (e) { P.err = e; draw(); return; }
  P.err = ''; P.pv = { loading: true }; draw();
  var my = P, SB = W._gcSubsBids;
  if (!SB || !SB.preview) { P.pv = { err: 'Preview is not available — reload the page.' }; draw(); return; }
  Promise.resolve(SB.preview(P.b.id, denyObj())).then(function(r){ if (P !== my || !P.pv) return; var pv = r && r.data && r.data.preview; P.pv = pv ? { to: pv.to, subject: pv.subject, html: pv.html } : { err: (r && r.data && r.data.error) || 'The preview did not load.' }; draw(); },
    function(){ if (P === my) { P.pv = { err: 'The preview did not load — check the connection.' }; draw(); } });
}
function go(){
  var e = check(); if (e) { P.err = e; draw(); return; }
  P.err = ''; P.busy = true; draw();
  var my = P;
  Promise.resolve(P.onDeny(denyObj())).then(function(r){
    if (P !== my) return;
    if (r && r.ok) { close(); if (my.after) try { my.after(r); } catch (x) { warn(x); } return; }
    P.busy = false; P.err = (r && r.data && r.data.error) || 'Not saved — try again.'; draw();
  }, function(){ if (P === my) { P.busy = false; P.err = 'Not saved — check the connection and try again.'; draw(); } });
}
function close(){ var m = D.getElementById('gcdr-panel'); if (m) m.remove(); P = null; }
function open(b, onDeny, after){
  if (!b || typeof onDeny !== 'function') return;
  css(); close();
  P = { b: b, onDeny: onDeny, after: after, mode: 'plain', reasons: {}, note: '', noMail: false, busy: false, err: '', pv: null };
  var m = D.createElement('div'); m.id = 'gcdr-panel'; m.setAttribute('data-gc-keep', '1'); m.setAttribute('data-gc-noac', '1');
  m.addEventListener('click', function(ev){
    var t = ev.target; if (t === m) return close();
    var a = t.closest && t.closest('[data-gcdr]'); if (!a) return;
    var k = a.getAttribute('data-gcdr'); if (k === 'x') return close(); if (P && P.busy) return;
    if (k === 'go') return go(); if (k === 'pv') { if (P.pv) { P.pv = null; draw(); } else preview(); }
  });
  m.addEventListener('change', function(ev){
    var t = ev.target; if (!P || !t) return;
    if (t.hasAttribute('data-gcdr-mode')) { P.mode = t.getAttribute('data-gcdr-mode'); P.err = ''; P.pv = null; draw(); }
    else if (t.hasAttribute('data-gcdr-r')) { P.reasons[t.getAttribute('data-gcdr-r')] = !!t.checked; P.err = ''; P.pv = null; draw(); }
    else if (t.hasAttribute('data-gcdr-nomail')) { P.noMail = !!t.checked; P.pv = null; draw(); }
  });
  m.addEventListener('input', function(ev){ var t = ev.target; if (P && t && t.hasAttribute('data-gcdr-note')) { P.note = t.value; if (P.pv && !P.pv.loading) { P.pv = null; var pv = m.querySelector('[data-gcdr-pv]'); if (pv) pv.remove(); var pb = m.querySelector('[data-gcdr="pv"]'); if (pb) pb.textContent = '👁 Preview e-mail'; } } });
  m.addEventListener('keydown', function(ev){ if (ev.key === 'Escape') close(); });
  D.body.appendChild(m); draw();
  try { var r = m.querySelector('[data-gcdr-mode="plain"]'); if (r) r.focus(); } catch (e) {}
}
try { css(); } catch (e) { warn(e); }   /* the papers' look is on the row from the start */
W._gcDenyReason = { open: open, close: close, docsHtml: docsHtml, view: view, state: function(){ return P ? { mode: P.mode, reasons: denyObj().reasons, note: P.note, noMail: P.noMail, busy: P.busy, err: P.err } : null; } };
try { console.log('[GC] patch DENYREASON: ✕ Deny sign-up with a reason + the papers on the row — _gcDenyReason'); } catch (e) {}
})(window, document);
</script>
"""

# 1. the new block, right after patch BPAPPR's block
A1 = """try { console.log('[GC] patch BPAPPR: 🏗 Bid portal items in ✅ Approvals — _gcBpAppr.rows()'); } catch (e) {}
})(window, document);
</script>
"""
t = once(t, A1, A1 + BLOCK, 'block')

# 2. patch SUB's _gcSubsBids: decide(id, ok, deny) + preview(id, deny)
A2 = """  decide: function(id, ok){ var b0 = ST.bids.filter(function(x){ return x && x.id === id; })[0] || { id: id }; return api({ action: 's-bids-approve', id: id, approve: !!ok }).then("""
B2 = """  preview: function(id, deny){ return api({ action: 's-bids-approve', id: id, approve: false, deny: deny, preview: true }); },   /* DENYREASON */
  decide: function(id, ok, deny){ var b0 = ST.bids.filter(function(x){ return x && x.id === id; })[0] || { id: id }; return api(Object.assign({ action: 's-bids-approve', id: id, approve: !!ok }, !ok && deny ? { deny: deny } : {})).then("""
t = once(t, A2, B2, 'subsbids')

# 3. Subs → 🔨 Bid site requests: Deny opens the panel
A3 = """      if (act === 'bids-ok' || act === 'bids-no') return api({ action: 's-bids-approve', id: id, approve: act === 'bids-ok' })"""
B3 = """      if (act === 'bids-no' && window._gcDenyReason) { b.disabled = false; window._gcDenyReason.open(ST.bids.filter(function(x){ return x && x.id === id; })[0] || { id: id }, function(deny){ return window._gcSubsBids.decide(id, false, deny); },   /* DENYREASON */
        function(r){ toast('✕ Denied' + (r && r.data && r.data.emailed ? ' — they got the e-mail' : ' — not e-mailed')); el.__at = 0; subsTick(); }); return; }
      if (act === 'bids-ok' || act === 'bids-no') return api({ action: 's-bids-approve', id: id, approve: act === 'bids-ok' })"""
t = once(t, A3, B3, 'subspanel')

# 4. patch BPAPPR: the sheet (papers + Deny → panel), the row's Deny, decide(…, deny), the toast, the title
A4 = """+ matchLine(b) + P   /* SUBSIGNUP: */"""
B4 = """+ matchLine(b) + P   /* SUBSIGNUP: */ + (W._gcDenyReason ? (W.__gcdrSheetB = b, W._gcDenyReason.docsHtml(b)) : '')   /* DENYREASON: the papers they sent */"""
t = once(t, A4, B4, 'sheet docs')
A5 = """    var ok = t.getAttribute('data-bpa') === 'ok'; if (!ok && !W.confirm('Deny ' + (b.company || b.email) + '? They will not see GrayCo\\'s bid jobs.')) return;
    decide(b, ok).then(function(){ m.remove(); }); });"""
B5 = """    var ok = t.getAttribute('data-bpa') === 'ok'; if (!ok) return denyPanel(b, function(){ m.remove(); });   /* DENYREASON: the in-page Deny panel (was W.confirm) */
    decide(b, ok).then(function(){ m.remove(); }); });"""
t = once(t, A5, B5, 'sheet deny')
A6 = """function toast(t, bad){ try { if (W._gcSys && W._gcSys.toast) return W._gcSys.toast(t, bad); } catch (e) {} }
/* patch SUBSYNC: is this sign-up already in the CRM?"""
B6 = """function toast(t, bad){ try { if (W._gcSys && W._gcSys.toast) return W._gcSys.toast(t, bad); } catch (e) {} }
/* DENYREASON: ✕ Deny → the panel (Just deny · wrong / missing info · not a fit; e-mail or not); after = once it went through */
function denyPanel(b, after){ if (!W._gcDenyReason) { warn('deny panel missing'); return; } W._gcDenyReason.open(b, function(deny){ return decide(b, false, deny); }, after); }
/* patch SUBSYNC: is this sign-up already in the CRM?"""
t = once(t, A6, B6, 'denyPanel fn')
A7 = """function decide(b, ok){
  if (BUSY[b.id]) { toast('⏳ Still working on ' + (b.company || b.email) + '…'); return BUSY[b.id]; }"""
B7 = """function decide(b, ok, deny){   /* DENYREASON: + the reason */
  if (BUSY[b.id]) { toast('⏳ Still working on ' + (b.company || b.email) + '…'); return BUSY[b.id]; }"""
t = once(t, A7, B7, 'decide sig')
A8 = """  return (BUSY[b.id] = W._gcSubsBids.decide(b.id, ok).then(function(r){ delete BUSY[b.id]; toast(r && r.ok ? (ok ? '✅ ' + (b.company || b.email) + (b.vet ? ' checked and approved' : ' approved — they got the e-mail') : '✕ Denied') :"""
B8 = """  return (BUSY[b.id] = W._gcSubsBids.decide(b.id, ok, deny).then(function(r){ delete BUSY[b.id]; toast(r && r.ok ? (ok ? '✅ ' + (b.company || b.email) + (b.vet ? ' checked and approved' : ' approved — they got the e-mail') : '✕ Denied' + (r.data && r.data.emailed ? ' — they got the e-mail' : r.data && r.data.denied ? ' — not e-mailed' : '')) :"""
t = once(t, A8, B8, 'decide call')
A9 = """doc: { l: '✕ Deny sign-up', f: function(){ if (W.confirm('Deny ' + (b.company || b.email) + '? They will not see GrayCo\\'s bid jobs.')) decide(b, false); } },"""
B9 = """doc: { l: '✕ Deny sign-up', f: function(){ denyPanel(b); } },   /* DENYREASON */"""
t = once(t, A9, B9, 'row deny')
A10 = """function signupTitle(b){ return 'New sub signed up: ' + s(b.company || b.name || b.email)"""
B10 = """function signupTitle(b){ return (b.resubmitted ? '↩ Resubmitted after: ' + arr(b.resubmitted.reasons).join(', ') + ' — ' : '') /* DENYREASON */ + 'New sub signed up: ' + s(b.company || b.name || b.email)"""
t = once(t, A10, B10, 'title')

# 5. patch APX rowHtml: the papers on the sign-up row
A11 = """    + adStrip(r, where)   /* patch APPRDOC: the document on the card */
"""
B11 = """    + adStrip(r, where)   /* patch APPRDOC: the document on the card */
    + (W._gcDenyDocsRow ? W._gcDenyDocsRow(r, where) : '')   /* DENYREASON: a sub sign-up's papers (staff only) */
"""
t = once(t, A11, B11, 'rowHtml')

open(path, 'w', encoding='utf-8').write(t)
print('patched DENYREASON')
