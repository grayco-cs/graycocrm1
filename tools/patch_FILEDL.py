#!/usr/bin/env python3
"""Idempotent patch FILEDL: a job file row's download said "Couldn't download - No file".

The job Docs folder row (📥) and the Files & Docs grid (⬇ Download) built the link from record.data only. Files kept in the
company file store have only `ref` (sb:crm-files/<sha256>.<ext>) and no `data`, and older records use url / fileUrl / dataUrl /
path / an expired signed link, so the link pointed at "undefined" (404 -> "No file").

Now the rows call window._gcFileDl (filedl.js): the name opens the in-page viewer, 📥 / ⬇ fetch the bytes fresh each time from
whatever field holds the file, and a file that is truly gone shows "File missing — upload again". The job-hub list (_ajLoadDocs)
hands over the ref when there is no data. Older code paths stay as the fallback when filedl.js is not loaded."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '/* patch FILEDL */'
if MARK in t:
    print('FILEDL: already patched'); sys.exit(0)

def once(old, new):
    global t
    n = t.count(old)
    assert n == 1, ('FILEDL anchor count != 1', n, old[:90])
    t = t.replace(old, new)

# 1. the job Docs folder row: 📥 → fresh bytes from any field shape
once('onClick:()=>{const Xt=document.createElement("a");Xt.href=ut.data,Xt.download=ut.name,Xt.click()},title:"Download",children:"📥"',
     'onClick:()=>{if(window._gcFileDl){window._gcFileDl.download(ut);return}' + MARK + 'const Xt=document.createElement("a");Xt.href=ut.data,Xt.download=ut.name,Xt.click()},title:"Download",children:"📥"')
# 2. the row's name opens the file in the in-page viewer
once('title:ut.name,children:[e.jsx("b",{children:ut.name})',
     'title:ut.name,children:[e.jsx("b",{"data-gc-fdl-open":ut.id,role:"button",tabIndex:0,style:{cursor:"pointer",textDecoration:"underline",textDecorationColor:"#cbd5e1"},onClick:()=>{window._gcFileDl?window._gcFileDl.open(ut):window._viewFile&&window._viewFile(ut.ref||ut.data,ut.name)},onKeyDown:_k=>{if(_k.key==="Enter"&&window._gcFileDl)window._gcFileDl.open(ut)},children:ut.name})')
# 3. the Files & Docs grid: ⬇ Download
once('e.jsx("a",{href:_f.link||_f.data,download:_f.link?undefined:_f.name,',
     'e.jsx("a",{href:_f.link||_f.data||_f.ref||"#","data-gc-fdl-dl":_f.id||"",onClick:_ev=>{if(_f.link||!window._gcFileDl||_ev.defaultPrevented)return;_ev.preventDefault();_ev.stopPropagation();window._gcFileDl.download(_f)},download:_f.link?undefined:_f.name,')
# 4. the job hub list: the ref when the record has no data
once('window._ajDocCache={};docs.forEach(function(d){window._ajDocCache[d.id]=d.data;});',
     'window._ajDocCache={};docs.forEach(function(d){window._ajDocCache[d.id]=d.data||d.ref||d.url||d.fileUrl||d.dataUrl||"";});/* patch FILEDL */')
# 5. the module
t = t.rstrip('\n') + '\n<script src="filedl.js" defer></script>   <!-- patch FILEDL: job file rows open / download whatever their record shape -->\n'
open(p, 'w', encoding='utf-8').write(t)
print('FILEDL: patched')
