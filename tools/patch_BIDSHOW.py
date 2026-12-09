#!/usr/bin/env python3
"""patch BIDSHOW (owner 12/9: "i know we have bids that was sent here some to the bids@ email some manual, where are they") — the CRM side.
Leads -> 📨 Sub bids: an e-mailed bid the server now puts on a bid job because the e-mail names it EXACTLY (bid id / PO / full project name /
street address; netlify/functions/_lib/bidshow.js, read at load time) says so ("✓ on the bid site"); one still unsure keeps a one-tap
"Attach to bid…" picker (was "Put on bid job →").
patch BIDPDF (owner 12/9: "Make sure bids@ … matches the PDF to the correct job in our portal so we can pull it up and bid with it"):
the same panel lists "📎 Bid documents e-mailed to bids@" (bid-inbox.js ?biddocs=1): each file opens; an unfiled one has "Attach to bid…"
(copies the files onto that bid job, 🔒 GrayCo only until shared) and "Nothing to attach"; attached ones name their job.
Each section once (its own marker); each anchor once; idempotent."""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
SECTIONS = []
MARK1 = '/* patch BIDSHOW */'
SECTIONS.append((MARK1, [
  ("'<select data-sbj=\"' + esc(x.id) + '\"><option value=\"\">' + (x.jobId ? 'Change job…' : 'Put on bid job →') + '</option>'",
   "'<select data-sbj=\"' + esc(x.id) + '\"><option value=\"\">' + (x.jobId ? 'Change job…' : 'Attach to bid…') + '</option>'   " + MARK1),
  ("  var job = x.jobId ? '<b>' + esc(x.jobTitle || x.jobId) + '</b>' + (x.match ? ' <span class=\"em\">(' + esc(x.match) + ')</span>' : '')",
   "  var job = x.jobId ? '<b>' + esc(x.jobTitle || x.jobId) + '</b>' + (x.match ? ' <span class=\"em\">(' + esc(x.match) + ')</span>' : '') + (x.autoMatched ? ' <span class=\"em\" data-sb-auto=\"' + esc(x.id) + '\">✓ on the bid site</span>' : '')"),
]))
MARK2 = '/* patch BIDPDF */'
BD_JS = r"""/* patch BIDPDF: 📎 bid documents e-mailed to bids@ (plans / specs / bid forms) — on their bid job, or unfiled with "Attach to bid…" */
W._gcBidDocs = function(box){
  if (!box) return;
  function bdApi(body){ return W.fetch('/.netlify/functions/bid-inbox?biddocs=1', body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' } : { cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status)); return j; }); }); }
  var D = { items: [], jobs: [] };
  function fileBtns(x){ return arr(x.files).map(function(f, i){ return f.ref ? '<button type="button" class="lk" data-bdf="' + esc(x.id) + '|' + i + '">📎 ' + esc(f.name) + '</button>' : '<span class="em">📎 ' + esc(f.name) + ' (not kept' + (f.why ? ': ' + esc(f.why) : '') + ')</span>'; }).join(' '); }
  function one(x){
    var who = esc((x.orig && (x.orig.name || x.orig.email)) || (x.from && (x.from.name || x.from.email)) || '') + (x.orig && x.from ? ' <span class="em">· ✉ forwarded by ' + esc(x.from.name || x.from.email) + '</span>' : '');
    var where = x.status === 'attached' ? '<span data-bd-on="' + esc(x.id) + '">✓ on <b>' + esc(x.jobTitle || x.jobId) + '</b>' + (x.match ? ' <span class="em">(' + esc(x.match) + ')</span>' : '') + ' — open it on the bid site: the job → Plans &amp; Documents</span>'
      : x.status === 'done' ? '<span class="em">nothing to attach</span>' : '<span style="color:#b45309;font-weight:700">Not on a bid job yet</span>';
    var pick = x.status === 'unfiled' ? '<select data-bdj="' + esc(x.id) + '"><option value="">Attach to bid…</option>' + D.jobs.map(function(j){ return '<option value="' + esc(j.id) + '">' + esc(j.title || j.id) + (j.po ? ' (PO ' + esc(j.po) + ')' : '') + '</option>'; }).join('') + '</select> <button type="button" data-bdd="' + esc(x.id) + '">Nothing to attach</button>' : '';
    return '<div class="gc-sb-row" data-bd-row="' + esc(x.id) + '" data-bd-st="' + esc(x.status) + '"><div>' + who + ' <span class="em">· ' + esc(s(x.at).slice(0, 16).replace('T', ' ')) + '</span></div><div>' + where + '</div><div class="em">' + esc(x.subject) + '</div>'
      + '<div>' + fileBtns(x) + '</div>' + (x.tooBig ? '<div data-bd-big="' + esc(x.id) + '" style="color:#b45309">⚠ ' + esc(x.tooBig) + '</div>' : '') + '<div class="acts">' + pick + ' <span class="em" data-bd-msg="' + esc(x.id) + '"></span></div></div>';
  }
  function draw(err){
    var un = D.items.filter(function(x){ return x && x.status === 'unfiled'; }), on = D.items.filter(function(x){ return x && x.status !== 'unfiled'; }).slice(0, 15);
    var prev = W.__GC_MANUAL_SAVE__; W.__GC_MANUAL_SAVE__ = true;
    try { box.innerHTML = '<div style="margin-top:10px"><b>📎 Bid documents e-mailed to bids@</b> <span class="em">(plans, specs, bid forms — put on the bid job the e-mail names exactly)</span></div>'
      + (err ? '<div style="color:#b91c1c">' + esc(err) + '</div>' : '')
      + (un.length ? '<div data-bd-unfiled>' + un.map(one).join('') + '</div>' : '<div class="em" data-bd-none>No unfiled bid documents.</div>')
      + (on.length ? '<details data-bd-filed><summary>On a bid job (' + on.length + ')</summary>' + on.map(one).join('') + '</details>' : ''); } finally { W.__GC_MANUAL_SAVE__ = prev; }
  }
  function msg(id, t){ var m = box.querySelector('[data-bd-msg="' + id + '"]'); if (m) m.textContent = t; }
  function load(){ return bdApi().then(function(j){ D.items = arr(j.items); D.jobs = arr(j.jobs); draw(''); }, function(e){ draw(s(e && e.message)); }); }
  box.onclick = function(ev){
    var b = ev.target.closest && ev.target.closest('button'); if (!b || !box.contains(b)) return;
    if (b.hasAttribute('data-bdf')) { ev.stopPropagation(); var p = b.getAttribute('data-bdf').split('|'), x = D.items.filter(function(y){ return y.id === p[0]; })[0], f = x && arr(x.files)[+p[1]];
      if (f && f.ref && typeof W._gcFileUrl === 'function') Promise.resolve(W._gcFileUrl(f.ref)).then(function(u){ W.open(u, '_blank', 'noopener'); }, function(e){ msg(p[0], 'Could not open the file: ' + s(e && e.message)); }); }
    if (b.hasAttribute('data-bdd')) { ev.stopPropagation(); b.disabled = true; bdApi({ op: 'done', id: b.getAttribute('data-bdd') }).then(load, function(e){ b.disabled = false; msg(b.getAttribute('data-bdd'), s(e && e.message)); }); }
  };
  box.onchange = function(ev){
    var sel = ev.target; if (!sel || !sel.hasAttribute || !sel.hasAttribute('data-bdj') || !sel.value) return; ev.stopPropagation();
    var id = sel.getAttribute('data-bdj'), j = D.jobs.filter(function(x){ return x.id === sel.value; })[0] || {}; sel.disabled = true; msg(id, 'Attaching…');
    bdApi({ op: 'attach', id: id, jobId: sel.value, jobTitle: j.title || '' }).then(load, function(e){ sel.disabled = false; msg(id, 'Not attached: ' + s(e && e.message)); });
  };
  draw(''); box.querySelector('[data-bd-none]') && (box.querySelector('[data-bd-none]').textContent = 'Loading…');
  return load();
};   """ + MARK2 + "\nfunction openPanel(){\n  var o = document.getElementById('gc-sb-pop'); if (o) o.remove();"
SECTIONS.append((MARK2, [
  ("      + (done.length ? '<details><summary>Handled (' + done.length + ')</summary>' + done.map(row).join('') + '</details>' : ''));\n    try { if (W._gcBidNote) W._gcBidNote.decorateSb(el, SB.items); } catch (e) {}",
   "      + (done.length ? '<details><summary>Handled (' + done.length + ')</summary>' + done.map(row).join('') + '</details>' : '') + '<div data-bd-box></div>');\n    try { if (W._gcBidDocs) W._gcBidDocs(el.querySelector('[data-bd-box]')); } catch (e) {}   /* patch BIDPDF */\n    try { if (W._gcBidNote) W._gcBidNote.decorateSb(el, SB.items); } catch (e) {}"),
  ("function openPanel(){\n  var o = document.getElementById('gc-sb-pop'); if (o) o.remove();", BD_JS),
]))
todo = [(m, e) for m, e in SECTIONS if m not in src]
if not todo:
    print('already patched'); sys.exit(0)
for m, edits in todo:
    for a, _ in edits:
        assert src.count(a) == 1, ('anchor count != 1', m, a[:70], src.count(a))
n = 0
for m, edits in todo:
    for a, b in edits:
        src = src.replace(a, b); n += 1
open(path, 'w', encoding='utf-8').write(src)
print('patched', n)
