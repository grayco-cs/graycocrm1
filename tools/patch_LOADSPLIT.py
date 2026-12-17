#!/usr/bin/env python3
"""Idempotent patch LOADSPLIT: the CRM opens fast (owner: "19 s desktop / 13 s phone load ... that can't happen").

The page's ~1,200 inline scripts are moved into /gcb/<content hash>.js files at DEPLOY time by tools/build_split.mjs (index.html
in the repo stays the one source every tools/patch_*.py edits). This patch makes the rest of the site keep those files:
  * netlify.toml [build] command runs `node tools/build_split.mjs --deploy` (rewrites the published index.html, writes gcb/);
  * _headers: /gcb/* are immutable (a file's name is its content hash) — cached for a year;
  * crm-push-sw.js (FASTOPEN's worker): /gcb/<hash>.js answered from its own cache (gc-crm-gcb-v1) first, else the network
    (and kept). The page can ask it to fetch a list of files (gcbPrefetch) and to drop every file not in a list (gcbKeep);
  * index.html (after FASTOPEN's page script): once the worker is ready, it keeps this page's files; when FASTOPEN keeps a NEW
    build's page, that build's files are fetched too (/gcb/build-<BUILD>.json), so the saved page also opens with no signal,
    and files of builds no longer kept are dropped. On a page that is not split (the repo copy, the tests) this does nothing.
Usage: python3 tools/patch_LOADSPLIT.py [index.html]
"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
MARK = '__GC_PATCH_LOADSPLIT__'

PAGE_BLOCK = r'''<script id="gc-patch-loadsplit">
/* __GC_PATCH_LOADSPLIT__ (tools/patch_LOADSPLIT.py, tools/build_split.mjs) — the published page's scripts live in /gcb/<hash>.js
   files (window.__gcbFiles). Once the service worker is ready it keeps them (gcbPrefetch: fetched from the browser's cache when
   they are there); when FASTOPEN keeps a newer build's page (window.__gcbKept), that build's files are fetched as well and the
   files of other builds are dropped (gcbKeep). Nothing here on a page that is not split. */
(function(){
'use strict';
var W = window, NAV = W.navigator || {};
if (W.__gcbKeepOn) return; W.__gcbKeepOn = 1;
var NF = W.fetch;
function mine(){ return (W.__gcbFiles || []).slice(); }
function worker(){ try { return NAV.serviceWorker ? NAV.serviceWorker.ready.then(function(r){ return r && r.active; }) : Promise.resolve(null); } catch (e) { return Promise.resolve(null); } }
function post(m){ return worker().then(function(a){ if (a) a.postMessage(m); }).catch(function(){}); }
function list(build){
  return NF.call(W, '/gcb/build-' + encodeURIComponent(build) + '.json', { cache: 'no-cache', credentials: 'same-origin' })
    .then(function(r){ return r && r.ok ? r.json() : null; }).then(function(j){ return j && Array.isArray(j.files) ? j.files : []; }, function(){ return []; });
}
W.__gcbKept = function(build){
  if (!mine().length || !build) return;
  (build === W.__gcbBuild ? Promise.resolve(mine()) : list(build)).then(function(f){ if (f.length) post({ gcbPrefetch: f, gcbKeep: mine().concat(f) }); });
};
if (mine().length && NAV.serviceWorker) { try { NAV.serviceWorker.ready.then(function(){ post({ gcbPrefetch: mine() }); }).catch(function(){}); } catch (e) {} }
})();
</script>
'''
FO_OLD = ".then(function(){ log('kept build ' + live + (newer ?"
FO_NEW = ".then(function(){ try { if (W.__gcbKept) W.__gcbKept(live); } catch (e) {} log('kept build ' + live + (newer ?"

SW_ANCHOR = "self.addEventListener('fetch', function(e){\n  var req = e.request;\n  if (req.method !== 'GET' || req.mode !== 'navigate') return;"
SW_BLOCK = r"""/* patch LOADSPLIT: the page's script files (/gcb/<content hash>.js — a published file never changes) come from this worker's own
   cache first, else the network (and are kept). The page asks for a list to be fetched (gcbPrefetch) and for every file not
   in a list to be dropped (gcbKeep). Nothing else is touched. */
var GCB = 'gc-crm-gcb-v1', GCBRX = /^\/gcb\/[0-9a-f]{20}\.js$/;
function gcbGet(c, p){ return fetch(p, { credentials: 'same-origin' }).then(function(r){ if (r && r.ok && r.status === 200) return c.put(p, r.clone()).then(function(){ return r; }, function(){ return r; }); return r; }); }
self.addEventListener('fetch', function(e){
  var req = e.request; if (req.method !== 'GET') return;
  var u; try { u = new URL(req.url); } catch (x) { return; }
  if (u.origin !== self.location.origin || u.search || !GCBRX.test(u.pathname)) return;
  e.respondWith(caches.open(GCB).then(function(c){ return c.match(u.pathname).then(function(hit){ return hit || gcbGet(c, u.pathname); }); }).catch(function(){ return fetch(req); }));
});
function gcbMsg(d){
  var want = (d.gcbPrefetch || []).filter(function(p){ return GCBRX.test(String(p)); }), keep = d.gcbKeep ? d.gcbKeep.map(String) : null;
  return caches.open(GCB).then(function(c){
    return Promise.all(want.map(function(p){ return c.match(p).then(function(h){ return h || gcbGet(c, p).catch(function(){}); }); })).then(function(){
      if (!keep || !keep.length) return;
      return c.keys().then(function(ks){ return Promise.all(ks.map(function(k){ var p = ''; try { p = new URL(k.url).pathname; } catch (x) {} if (keep.indexOf(p) < 0) return c.delete(k); })); });
    });
  }).catch(function(){});
}
"""
SW_MSG_OLD = "  if (d.gcShellQ) {"
SW_MSG_NEW = "  if (d.gcbPrefetch || d.gcbKeep) { e.waitUntil(gcbMsg(d)); return; }   /* patch LOADSPLIT */\n  if (d.gcShellQ) {"

TOML_OLD = '[build]\n  publish = "."\n  functions = "netlify/functions"\n'
TOML_NEW = ('[build]\n  publish = "."\n  functions = "netlify/functions"\n'
            '  # patch LOADSPLIT: the published index.html carries its scripts in /gcb/<content hash>.js files (tools/build_split.mjs).\n'
            '  # The repo copy of index.html stays the one source the tools/patch_*.py scripts edit; this only rewrites the deploy\'s copy.\n'
            '  command = "node tools/build_split.mjs --deploy"\n')
HDR_ADD = ('\n# patch LOADSPLIT: the page\'s script files are named by their content hash (tools/build_split.mjs): a published file never changes\n'
           '/gcb/*\n  Cache-Control: public, max-age=31536000, immutable\n')


def once(t, old, new, name):
    if t.count(old) != 1:
        raise SystemExit('LOADSPLIT: anchor %s found %d times' % (name, t.count(old)))
    return t.replace(old, new)


def patch_file(p, fn):
    t = open(p, encoding='utf-8').read()
    n = fn(t)
    if n != t:
        open(p, 'w', encoding='utf-8').write(n)
        return True
    return False


def page(t):
    if MARK in t:
        return t
    t = once(t, FO_OLD, FO_NEW, 'FASTOPEN kept')
    i = t.find('<script id="gc-patch-fastopen">')
    if i < 0 or t.count('<script id="gc-patch-fastopen">') != 1:
        raise SystemExit('LOADSPLIT: the FASTOPEN page script is not there once')
    j = t.find('</script>\n', i) + len('</script>\n')
    return t[:j] + PAGE_BLOCK + t[j:]


def sw(t):
    if 'patch LOADSPLIT' in t:
        return t
    t = once(t, SW_ANCHOR, SW_BLOCK + SW_ANCHOR, 'sw fetch')
    return once(t, SW_MSG_OLD, SW_MSG_NEW, 'sw message')


def toml(t):
    if 'build_split.mjs' in t:
        return t
    return once(t, TOML_OLD, TOML_NEW, 'netlify.toml [build]')


def headers(t):
    if '/gcb/*' in t:
        return t
    return t.rstrip('\n') + '\n' + HDR_ADD


def gitignore(t):
    if '/gcb/' in t.split('\n'):
        return t
    return (t.rstrip('\n') + '\n' if t.strip() else '') + '# patch LOADSPLIT: written by tools/build_split.mjs at deploy time\n/gcb/\n'


def main():
    p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
    did = patch_file(p, page)
    if len(sys.argv) <= 1:
        for f, fn in (('crm-push-sw.js', sw), ('netlify.toml', toml), ('_headers', headers)):
            did = patch_file(os.path.join(ROOT, f), fn) or did
        g = os.path.join(ROOT, '.gitignore')
        if not os.path.exists(g):
            open(g, 'w').close()
        did = patch_file(g, gitignore) or did
    print('LOADSPLIT: patched' if did else 'LOADSPLIT: already patched')


if __name__ == '__main__':
    main()
