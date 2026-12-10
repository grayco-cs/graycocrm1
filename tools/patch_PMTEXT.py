#!/usr/bin/env python3
r"""Idempotent patch PMTEXT (owner 12/10): "make sure pms can text the grayco text with po and a pdf or any info estimate contracts
everything and it goes into our text and gets put in the correct spot in the crm too".

Server: netlify/functions/_lib/pmtext.js (what each texted item is, where it goes) + _lib/textin.js (patch TEXTIN, extended).
The server already puts every item in its own place (the job's Documents rows "doc:<id>", GrayCo Photos, the receipts / invoices
intake, the job's notes) and keeps the text in Job Messages with a `filed` list. This page block only SHOWS that list:
  · in Job Messages, under a texted-in message: one chip per item ("📄 PDF → Documents → Contracts", "📸 photo → GrayCo Photos")
    that opens the stored file (window._gcFileUrl — the same signed link every CRM file uses), plus "📂 Job documents" and
    "📸 Job photos" — added to the message bar (window._gcMsgRoute.bar, patch MSGROUTE), no new list, no new store.
  · nothing polls the cloud and no timer is added: the chips are drawn when the thread is drawn.
Usage: python3 tools/patch_PMTEXT.py [index.html]
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
MARK = '__GC_PATCH_PMTEXT__'

ANCHOR = """try { console.log('[GC] 📱 Texted in — files staff text to the GrayCo number (patch TEXTIN) — _gcTextIn.open()'); } catch (e) {}
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
</script>"""

BLOCK = r"""
<script id="gc-patch-pmtext">
/* """ + MARK + r""" patch PMTEXT: a PM's texted-in items, each in its spot — the links under the message in Job Messages
   (netlify/functions/_lib/pmtext.js, _lib/textin.js). Drawn with the thread; no timer, no cloud call until a chip is tapped. */
(function(W, D){
'use strict';
if (!W || !D || W._gcPmText) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var ICON = { photo: '📸', PDF: '📄', video: '🎞', file: '📎' };
var SEEN = {};
var CHIP = 'display:inline-flex;align-items:center;gap:4px;padding:4px 9px;border-radius:999px;font:700 11.5px Arial,sans-serif;cursor:pointer;max-width:100%;white-space:normal;text-align:left;';
function chips(m){
  if (!m || s(m.source) !== 'pmtext') return '';
  SEEN[s(m.id)] = m;
  var f = Array.isArray(m.filed) ? m.filed : [], h = '';
  if (m.held && !f.length) return '<div class="gc-pmt" data-gc-keep="1" style="flex:1 1 100%;margin-top:4px"><span style="' + CHIP + 'border:1px solid #f59e0b;background:#fffbeb;color:#92400e;cursor:default">📥 Waiting for the PO</span></div>';
  f.forEach(function(x, i){
    var ok = x.ok !== false, chk = !!x.check;
    var st = chk ? 'border:1px solid #f59e0b;background:#fffbeb;color:#92400e;' : ok ? 'border:1px solid #86efac;background:#f0fdf4;color:#166534;' : 'border:1px solid #fca5a5;background:#fef2f2;color:#991b1b;';
    h += '<button type="button" data-pmt-open="' + esc(m.id) + '" data-pmt-i="' + i + '" title="Open the file" style="' + CHIP + st + '">' + (ICON[x.n] || '📎') + ' ' + esc(x.n) + ' → ' + esc(ok ? x.where : (x.label + ' — not filed')) + '</button>';
  });
  if (s(m.pid)) {
    if (f.some(function(x){ return x.docId; })) h += '<button type="button" data-pmt-docs="' + esc(m.pid) + '" style="' + CHIP + 'border:1px solid #d1d5db;background:#fff;color:#374151">📂 Job documents</button>';
    if (f.some(function(x){ return x.photoId; })) h += '<button type="button" data-pmt-photos="' + esc(m.pid) + '" style="' + CHIP + 'border:1px solid #d1d5db;background:#fff;color:#374151">📸 Job photos</button>';
  }
  if (m.note) h += '<span style="' + CHIP + 'border:1px solid #d1d5db;background:#f9fafb;color:#374151;cursor:default">📝 note → Job notes</span>';
  return h ? '<div class="gc-pmt" data-gc-keep="1" style="flex:1 1 100%;margin-top:4px;display:flex;flex-wrap:wrap;gap:6px">' + h + '</div>' : '';
}
function wrap(){
  var R = W._gcMsgRoute; if (!R || typeof R.bar !== 'function') return false;
  if (R.__pmt) return true;
  var orig = R.bar;
  R.bar = function(m){ var a = '', b = ''; try { a = chips(m); } catch (e) {} try { b = orig.apply(this, arguments) || ''; } catch (e) {} return a + b; };
  R.__pmt = true; return true;
}
if (!wrap()) { try { D.addEventListener('DOMContentLoaded', wrap); W.addEventListener('load', wrap); } catch (e) {} }
D.addEventListener('click', function(ev){
  var t = ev.target && ev.target.closest ? ev.target.closest('[data-pmt-open],[data-pmt-docs],[data-pmt-photos]') : null; if (!t) return;
  ev.preventDefault(); ev.stopPropagation();
  if (t.hasAttribute('data-pmt-docs')) { try { var ov = D.getElementById('_gcJobMsgOv'); if (ov) ov.remove(); W._navToJobDocs ? W._navToJobDocs(t.getAttribute('data-pmt-docs')) : W._navToJob(t.getAttribute('data-pmt-docs')); } catch (e) {} return; }
  if (t.hasAttribute('data-pmt-photos')) { try { var ov2 = D.getElementById('_gcJobMsgOv'); if (ov2) ov2.remove(); W._gcPhotos.open(t.getAttribute('data-pmt-photos')); } catch (e) {} return; }
  var m = SEEN[t.getAttribute('data-pmt-open')], x = m && m.filed && m.filed[+t.getAttribute('data-pmt-i')];
  if (!x || !x.ref || typeof W._gcFileUrl !== 'function') return;
  var win = null; try { win = W.open('', '_blank'); } catch (e) {}
  Promise.resolve(W._gcFileUrl(x.ref)).then(function(u){ if (!u) throw new Error('no link'); if (win) win.location = u; else W.location.assign(u); }, function(){ if (win) win.close(); t.textContent = '⚠ The file could not be opened — try again'; });
}, true);
W._gcPmText = { chips: chips, wrap: wrap, state: function(){ return { wrapped: !!(W._gcMsgRoute && W._gcMsgRoute.__pmt), seen: Object.keys(SEEN).length }; } };
try { console.log('[GC] 📱 Texted-in items, each in its spot — links in Job Messages (patch PMTEXT) — _gcPmText.state()'); } catch (e) {}
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
</script>"""

src = open(path, encoding='utf-8').read()
if MARK in src:
    print('PMTEXT: already applied')
    sys.exit(0)
if src.count(ANCHOR) != 1:
    print('PMTEXT: anchor not found exactly once (%d)' % src.count(ANCHOR))
    sys.exit(1)
src = src.replace(ANCHOR, ANCHOR + BLOCK, 1)
open(path, 'w', encoding='utf-8').write(src)
print('PMTEXT: applied')
