#!/usr/bin/env python3
"""Idempotent patch PBEASY: PlanBuilder's "📤 Send walk-through" goes through the CRM's own customer-portal post path.

window._gcPBEST.postWalk(pid, { text, video, type, name, poster }) — a person's tap in PlanBuilder only (never automatic):
  * staff only, by ROLE (admin / office / estimator / PM / APM — never by name);
  * the poster picture and the video are stored like every job file (window._gcStoreFile, crm-files);
  * the post is appended to project.portalPosts exactly like the PM's 📣 Post to customer (window._gcAut.saveProject),
    so the customer sees it on their portal page the same way (the portal's quiet hours apply on the server);
  * the post carries only the message, the poster picture (files, shown like a photo) and the video (post.walk) —
    never prices, quantities or takeoff data.
window._gcPBEST.walkRole() → 'admin' | 'office' | 'estimator' | 'pm' | 'apm' | ''.
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_PBEASY__'
if MARK in src:
    print('already patched'); sys.exit(0)

BLOCK = r'''
<script>
/* ============================================================================
   GrayCo — PlanBuilder walk-through → the customer portal (patch PBEASY)   __GC_PATCH_PBEASY__
   Owner 12/15: "Be able to send a model walking through an area of the design." PlanBuilder records the walk-through in
   the browser; 📤 Send there calls window._gcPBEST.postWalk — the same path as the PM's 📣 Post to customer
   (project.portalPosts). A person's tap only; staff by role; no prices, quantities or takeoff in the post.
   ========================================================================== */
(function(W){
'use strict';
var PB = W._gcPBEST = W._gcPBEST || {};
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function authEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meUser(){ var e = authEmail(); if (!e) return null; return arr(W._crm && W._crm.users).filter(function(u){ return u && low(u.email) === e; })[0] || null; }
function active(u){ return !!u && u.active !== false && !u.departed && !/disabled|inactive|terminated/i.test(s(u.status)); }
function vas(){ try { return !!(W._gcVAS && W._gcVAS.active && W._gcVAS.active()); } catch (e) { return false; } }
PB.walkRole = function(){
  if (vas()) return '';
  try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return 'admin'; } catch (e) {}
  var u = meUser(); if (!active(u)) return '';
  var r = low(u.role) + ' ' + low(u.profile);
  if (/^admin$/.test(low(u.role)) || low(u.payType) === 'owner') return 'admin';
  if (/office/.test(r)) return 'office';
  if (/estimat/.test(r)) return 'estimator';
  if (/\bapm\b|assistant project/.test(r)) return 'apm';
  if (/project manager|\bpm\b/.test(r)) return 'pm';
  return '';
};
function asFile(b, name, type){ try { return new File([b], name, { type: type || b.type || 'application/octet-stream' }); } catch (e) { b.name = name; return b; } }
PB.postWalk = async function(pid, o){
  o = o || {};
  var role = PB.walkRole();
  if (!/^(admin|office|estimator|pm|apm)$/.test(role)) return { ok: false, error: 'Only office staff, estimators, PMs and admins can post to a customer portal.' };
  var A = W._gcAut; if (!A || typeof A.saveProject !== 'function' || typeof A.proj !== 'function') return { ok: false, error: 'Posting is not ready on this screen yet — try again in a moment.' };
  var p = A.proj(pid); if (!p) return { ok: false, error: 'That job was not found.' };
  if (p.importedHistory === true || p.noSend === true || p.historyOnly === true) return { ok: false, error: 'This job is a history record — nothing is posted to its portal.' };
  if (!o.video || !o.video.size) return { ok: false, error: 'No video to post.' };
  if (typeof W._gcStoreFile !== 'function') return { ok: false, error: 'File storage is not ready — try again in a moment.' };
  var files = [], walk = null, base = s(o.name).replace(/\.[a-z0-9]+$/i, '') || 'walk-through';
  try {
    if (o.poster && o.poster.size) { var pm = await W._gcStoreFile(asFile(o.poster, base + '.jpg', 'image/jpeg'), { kind: 'photo', pid: pid, name: base + '.jpg' }); if (pm && pm.ref) files.push({ ref: pm.ref, name: pm.name || base + '.jpg', type: 'image/jpeg', size: pm.size || o.poster.size }); }
    var type = s(o.type) || o.video.type || 'video/webm', ext = /mp4/.test(type) ? 'mp4' : 'webm';
    var vm = await W._gcStoreFile(asFile(o.video, base + '.' + ext, type), { kind: 'doc', pid: pid, name: base + '.' + ext });
    if (!vm || !vm.ref) return { ok: false, error: 'The video could not be saved.' };
    walk = { ref: vm.ref, name: vm.name || base + '.' + ext, type: type, size: vm.size || o.video.size };
  } catch (e) { return { ok: false, error: 'The video could not be saved (' + (e && e.message || e) + ').' }; }
  var by = s(meUser() && meUser().name) || authEmail() || 'GrayCo';
  var post = { id: 'pp_walk_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: new Date().toISOString(), by: by, text: s(o.text).slice(0, 1000) || 'A walk-through of the new design.', files: files, walk: walk, source: 'planbuilder' };
  await A.saveProject(pid, function(q){ var l = arr(q.portalPosts).slice(); if (l.some(function(x){ return x && x.id === post.id; })) return false; l.push(post); q.portalPosts = l; });
  try { if (W._gcSyncQ && typeof W._gcSyncQ.flush === 'function') W._gcSyncQ.flush(); } catch (e) {}
  return { ok: true, id: post.id };
};
try { console.log('[GC] PlanBuilder walk-through → customer portal post (patch PBEASY) — _gcPBEST.postWalk'); } catch (e) {}
})(window);
</script>
'''
if not src.endswith('\n'):
    src += '\n'
src += BLOCK.lstrip('\n')
open(path, 'w', encoding='utf-8').write(src)
print('patched')
