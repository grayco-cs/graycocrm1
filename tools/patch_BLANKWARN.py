#!/usr/bin/env python3
"""Idempotent patch BLANKWARN — owner 12/16 (iPhone, staff phone app, "Pick a Job"): a white box with only ⚠, an empty white pill by
the Menu tab, and the gold "❓ Bid questions" chip floating over the job cards.

  python3 tools/patch_BLANKWARN.py [index.html]

Root cause: the phone app's light theme (PHONEUI) paints every dark-blue (#0f2440 / #0a1628) box white and darkens the white text of its
CHILDREN only. A dark-blue toast / pill whose OWN text is white (AWAY "⚠ …" toasts, the file notice, "Updating…" from CTRFIX2 …) became
white on white: the person saw a white box with only the colour ⚠ emoji (FIELDOPEN, 12/1, guessed an empty message) and an empty pill.

  1. PHONEUI light theme (index.html and tools/phoneui_block.html): a dark-blue box's own white text turns dark too.
  2. "Updating…" sits at the top right in the phone app (not on the Menu tab, not over the job cards) and fades after 8 s
     (BOOTWATCH still updates the page by itself).
  3. ❓ Bid questions is docked in the Pick a Job header (a full-width row) instead of floating over the list.
  4. A floating notice / toast whose text is only an icon (⚠ and nothing else) is never shown.
Every anchor must occur exactly once (else nothing is written). A second run prints "already patched".
"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
BLOCK = os.path.join(HERE, 'phoneui_block.html')
MARK = '__GC_PATCH_BLANKWARN__'

THEME_OLD = ("html.gc-pu-app [style*=\"background: rgb(15, 36, 64)\"]:not(button){background:#fff!important;border-color:#e2e8f0!important}' +\n")
SELF = ('html.gc-pu-app [style*="background:#0a1628"][style*="color:#fff"]:not(button),html.gc-pu-app [style*="background:#0f2440"][style*="color:#fff"]:not(button),'
        'html.gc-pu-app [style*="background: rgb(10, 22, 40)"][style*="color: rgb(255, 255, 255)"]:not(button),'
        'html.gc-pu-app [style*="background: rgb(15, 36, 64)"][style*="color: rgb(255, 255, 255)"]:not(button){color:#0f172a!important}')
THEME_NEW = THEME_OLD + ("    /* patch BLANKWARN: the dark-blue box's OWN white text as well — else a white box with only the ⚠ emoji (a toast) or an empty pill */\n"
                         "    '" + SELF + "' +\n")

BID_OLD = """    if (!btn) { btn = document.createElement('button'); btn.type = 'button'; btn.id = 'gcsub-bidq-btn'; btn.className = 'gcsub-btn g'; btn.setAttribute('data-gc-keep', '');
      btn.style.cssText = 'position:fixed;left:12px;bottom:calc(84px + env(safe-area-inset-bottom,0px));z-index:99990;box-shadow:0 4px 14px rgba(0,0,0,.3)';
      btn.onclick = function(){ bidQSheet(); }; document.body.appendChild(btn); }"""
BID_NEW = """    /* patch BLANKWARN: docked in the Pick a Job header (a full-width row), never floating over the job cards */
    var host = pk.children.length > 1 ? pk.firstElementChild : null;
    if (btn && host && btn.parentNode !== host) { btn.remove(); btn = null; }
    if (!btn) { btn = document.createElement('button'); btn.type = 'button'; btn.id = 'gcsub-bidq-btn'; btn.className = 'gcsub-btn g'; btn.setAttribute('data-gc-keep', '');
      btn.onclick = function(){ bidQSheet(); };
      if (host) { btn.style.cssText = 'display:flex;align-items:center;justify-content:center;gap:6px;width:100%;box-sizing:border-box;margin-top:10px;min-height:40px'; host.appendChild(btn); }
      else { btn.style.cssText = 'position:fixed;left:12px;bottom:calc(var(--gc-pu-tabs,84px) + 8px + env(safe-area-inset-bottom,0px));z-index:99990;box-shadow:0 4px 14px rgba(0,0,0,.3)'; document.body.appendChild(btn); } }"""

SCRIPT = r"""
<script id="gc-patch-blankwarn">
/* __GC_PATCH_BLANKWARN__ (owner 12/16, iPhone, Pick a Job: a white box with only ⚠, an empty white pill by Menu). The light-theme fix is
   in PHONEUI; here: "Updating…" sits at the top (off the bottom bar and the cards) and fades after 8 s; a floating notice whose text is only an icon never shows. */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_PATCH_BLANKWARN__) return; W.__GC_PATCH_BLANKWARN__ = true;
try {
  var st = D.createElement('style'); st.id = 'gc-blankwarn-css';
  st.textContent = 'html.gc-pu-app #gc-ctr-updating{bottom:auto!important;top:calc(env(safe-area-inset-top,0px) + 8px)!important}'
    + '#gc-ctr-updating{animation:gcBwFade .4s ease 8s forwards}@keyframes gcBwFade{to{opacity:0;visibility:hidden}}'
    + '[data-gc-blank]{display:none!important}';
  (D.head || D.documentElement).appendChild(st);
} catch (e) {}
/* only icons, symbols and spaces — no words */
var ICONS = /[\s  -⯿️‍⃣\ud800-\udfff.!?:\-]/g;
function blank(el){
  try {
    if (!el || el.nodeType !== 1 || el.matches('button,a,input,select,textarea,img,svg,video,canvas,iframe,[role=button]')) return false;
    var tag = (el.id || '') + ' ' + (typeof el.className === 'string' ? el.className : '') + ' ' + (el.getAttribute('role') || '');
    if (!/toast|note|notice|warn|banner|alert|status|pill|snack/i.test(tag)) return false;
    if (el.querySelector('button,a,input,select,textarea,img,svg,video,canvas,iframe')) return false;
    var t = String(el.textContent || '');
    if (!t.replace(/\s+/g, '').length && !el.children.length) { watch(el); return false; }   /* patch BLANKWARN2b: an empty toast is being filled — never hidden (the page's watcher governor waits while the mouse moves) */
    if (t.replace(ICONS, '').length) return false;
    var cs = W.getComputedStyle(el); return cs.position === 'fixed' || cs.position === 'absolute' || cs.position === 'sticky';
  } catch (e) { return false; }
}
function check(el){ if (blank(el)) { el.setAttribute('data-gc-blank', '1'); watch(el); } else if (el && el.nodeType === 1 && el.hasAttribute('data-gc-blank')) el.removeAttribute('data-gc-blank'); }
/* patch BLANKWARN2: a toast added empty and filled right after (words, ↩ Undo) shows again — a hidden one is watched */
function watch(el){ try { if (el.__gcBwMo) return; el.__gcBwMo = new MutationObserver(function(){ check(el); }); el.__gcBwMo.observe(el, { childList: true, subtree: true, characterData: true }); } catch (e) {} }
function start(){
  if (!D.body) return;
  Array.prototype.forEach.call(D.body.children, check);
  /* checked the moment a toast is added (the page's watchers are coalesced and paused while someone touches the screen) */
  try { var BA = D.body.appendChild; if (!BA.__gcBw) { D.body.appendChild = function(n){ var r = BA.apply(this, arguments); check(n); return r; }; D.body.appendChild.__gcBw = 1; } } catch (e) {}
  try {
    new MutationObserver(function(ms){
      for (var i = 0; i < ms.length; i++) {
        for (var j = 0; j < ms[i].addedNodes.length; j++) check(ms[i].addedNodes[j]);
      }
    }).observe(D.body, { childList: true });
  } catch (e) {}
}
if (D.body) start(); else D.addEventListener('DOMContentLoaded', start);
W._gcBlankWarn = { blank: blank, check: check };
try { console.log('[GC] patch BLANKWARN: dark-blue toasts read in the phone app; icon-only notices never show; Bid questions docked'); } catch (e) {}
})();
</script><!-- /BLANKWARN -->
"""

src = open(path, encoding='utf-8').read()
blk = open(BLOCK, encoding='utf-8').read() if os.path.exists(BLOCK) else None
if MARK in src:
    if blk is not None and SELF not in blk and blk.count(THEME_OLD) == 1:
        open(BLOCK, 'w', encoding='utf-8').write(blk.replace(THEME_OLD, THEME_NEW, 1)); print('phoneui_block.html patched')
    print('already patched'); sys.exit(0)

for old, label in ((THEME_OLD, 'PHONEUI light theme'), (BID_OLD, 'bid questions button')):
    n = src.count(old)
    if n != 1:
        print('anchor %s found %d times — nothing written' % (label, n)); sys.exit(1)
src = src.replace(THEME_OLD, THEME_NEW, 1).replace(BID_OLD, BID_NEW, 1)
src = src.rstrip('\n') + '\n' + SCRIPT
open(path, 'w', encoding='utf-8').write(src)
if blk is not None and SELF not in blk:
    if blk.count(THEME_OLD) == 1:
        open(BLOCK, 'w', encoding='utf-8').write(blk.replace(THEME_OLD, THEME_NEW, 1)); print('phoneui_block.html patched')
    else:
        print('note: phoneui_block.html anchor not found once')
print('patched (3 edits)')
