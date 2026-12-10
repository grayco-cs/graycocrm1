#!/usr/bin/env python3
"""patch MAILQUOTE2 (owner 12/10, a job's "Bids received": an e-mailed sub bid forwarded to bids@ — "this is for belltower not this job",
and "$166,460 summed — the lines added up" read from the sub's signature) — the CRM side.
Leads -> 📨 Sub bids:
  · "⚠ Needs a job" first: e-mailed bids whose job the e-mail does not clearly name (subject / body / attachment / thread) — never a
    guess (netlify/functions/_lib/subbids.js, _lib/bidshow.js settle); one taken off a job it was guessed onto says which ("was on …").
    Each has the job chooser.
  · every e-mailed bid: "↔ Move to another job…" (or back to "⚠ Not sure — Needs a job"); the server checks the ROLE (admin / office /
    estimator / PM — _lib/bidmove.js) and keeps every move on the record (who / when / from -> to; archive, never purge). The last move is
    shown on the row. No alert() — the message shows on the row.
📊 All bids (a job's bids): each e-mailed bid's amount cell gets the same "↔ Move to another job" (staff who manage bids).
No amount read → "Amount not found — check the attachment" (never a number made up; the server reads the attached quote).
Marker __GC_PATCH_MAILQUOTE2__; each anchor asserted once; idempotent (a rerun says "already patched")."""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_MAILQUOTE2__'
if MARK in src:
    print('patch MAILQUOTE2: already patched')
    sys.exit(0)

EDITS = [
  # 1 the job line: Needs a job (+ the job it was guessed onto)
  ("""    : '<span style="color:#b45309;font-weight:700">No matching bid job</span>';""",
   """    : '<span style="color:#b45309;font-weight:700" data-sb-needs="' + esc(x.id) + '">⚠ Needs a job</span> <span class="em">— the e-mail does not name its job clearly; pick it below</span>'   /* """ + MARK + """ — patch MAILQUOTE2 */
      + (x.wasJob && x.wasJob.jobId ? ' <span class="em" data-sb-was="' + esc(x.id) + '">(it was put on <b>' + esc(x.wasJob.jobTitle || x.wasJob.jobId) + '</b> by a guess — not named in the e-mail)</span>' : '');
  var mv = arr(x.jobLog), mvl = mv.length ? mv[mv.length - 1] : null;
  if (mvl) job += ' <span class="em" data-sb-moved="' + esc(x.id) + '">· ↔ moved by ' + esc(mvl.byName || mvl.by) + ' ' + esc(s(mvl.at).slice(0, 16).replace('T', ' ')) + ' from ' + esc((mvl.from && (mvl.from.jobTitle || mvl.from.jobId)) || 'Needs a job') + (mv.length > 1 ? ' (' + mv.length + ' moves kept)' : '') + '</span>';"""),
  # 2 the chooser
  ("""  var pick = '<select data-sbj="' + esc(x.id) + '"><option value="">' + (x.jobId ? 'Change job…' : 'Attach to bid…') + '</option>'""",
   """  var pick = SB.canMove === false ? '' : '<select data-sbj="' + esc(x.id) + '" aria-label="' + (x.jobId ? 'Move to another job' : 'Pick the job') + '"><option value="">' + (x.jobId ? '↔ Move to another job…' : 'Attach to bid…') + '</option>' + (x.jobId ? '<option value="__none">⚠ Not sure — Needs a job</option>' : '')   /* patch MAILQUOTE2 */"""),
  # 3 the load keeps who may move
  ("""SB.unmatched = +j.unmatched || 0; SB.at = Date.now();""",
   """SB.unmatched = +j.unmatched || 0; SB.canMove = j.canMove !== false; SB.at = Date.now();   /* patch MAILQUOTE2 */"""),
  # 4 the role rule for the 📊 All bids control
  ("""function canSee(){ var m = me(); return isAdmin() || isEst(m) || /project manager|^pm$|apm|office/i.test(s(m.role)); }""",
   """function canSee(){ var m = me(); return isAdmin() || isEst(m) || /project manager|^pm$|apm|office/i.test(s(m.role)); }
W._gcSbCanMove = function(){ try { return canSee() && SB.canMove !== false; } catch (e) { return false; } };   /* patch MAILQUOTE2: by role, never by name */
W._gcSbJobs = function(){ return load(false).then(function(){ return SB.jobs.slice(); }); };   /* patch MAILQUOTE2 */"""),
  # 5 Needs a job first, under its own heading
  ("""      + (open.length ? open.map(row).join('') : '<div class="em">No sub bids waiting.</div>')""",
   """      + (function(){ var nj = open.filter(function(x){ return x && !x.jobId && x.status === 'unmatched' && !x.own && x.kind !== 'unsorted'; }), rest = open.filter(function(x){ return nj.indexOf(x) < 0; });   /* patch MAILQUOTE2 */
          return (nj.length ? '<div data-sb-needsbox style="margin:6px 0;padding:6px 8px;border:1px solid #fcd34d;background:#fffbeb;border-radius:8px"><b>⚠ Needs a job (' + nj.length + ')</b> <span class="em">— the e-mail does not clearly name the job (subject, body, attachment or thread). Pick it; nothing is guessed.</span>' + nj.map(row).join('') + '</div>' : '')
            + (rest.length ? rest.map(row).join('') : nj.length ? '' : '<div class="em">No sub bids waiting.</div>'); })()"""),
  # 6 the pick: "Needs a job" option, the message on the row (no alert)
  ("""      var j = SB.jobs.filter(function(x){ return x.id === sel.value; })[0] || {};
      api('POST', { op: 'assign', id: sel.getAttribute('data-sbj'), jobId: sel.value, jobTitle: j.title || '' }).then(function(){ W._gcRenderSubBids(el); }, function(e){ alert(s(e && e.message)); });""",
   """      var j = SB.jobs.filter(function(x){ return x.id === sel.value; })[0] || {}, to = sel.value === '__none' ? '' : sel.value;   /* patch MAILQUOTE2 */
      sel.disabled = true;
      api('POST', { op: 'assign', id: sel.getAttribute('data-sbj'), jobId: to, jobTitle: j.title || '' }).then(function(){ W._gcRenderSubBids(el); }, function(e){ sel.disabled = false; var r = sel.closest('.acts'), m = r && r.querySelector('.gc-sb-mvmsg'); if (r && !m) { m = document.createElement('span'); m.className = 'gc-sb-mvmsg'; m.style.color = '#b91c1c'; r.appendChild(m); } if (m) m.textContent = ' Not moved: ' + s(e && e.message); });"""),
  # 7 the amount not found (📨 row)
  ("""(amt == null ? (q.hasFile ? '❓ amount not found — open the file' : '❓ amount not stated')""",
   """(amt == null ? '❓ ' + esc(q.notFound || (q.hasFile ? 'Amount not found — check the attachment' : 'Amount not found — no price in the e-mail'))   /* patch MAILQUOTE2 */"""),
  # 8 the amount not found (📊 cell) + ↔ Move to another job
  ("""  return '<div class="gc-mq" data-mq-cell="' + esc(b.id) + '">' + notes(q) + (b.amount == null ? '<div class="ck">' + (q.hasFile ? '❓ amount not found — open the file' : '❓ amount not stated') + '</div>' : '')""",
   """  var mvb = b.emailId && typeof W._gcSbCanMove === 'function' && W._gcSbCanMove() ? '<div class="gc-mq-f" data-mqc-mvbox="' + esc(b.emailId) + '"><button type="button" data-mqc-move="' + esc(b.emailId) + '">↔ Move to another job</button></div>' : '';   /* patch MAILQUOTE2 */
  return '<div class="gc-mq" data-mq-cell="' + esc(b.id) + '">' + notes(q) + (b.amount == null ? '<div class="ck">❓ ' + esc(q.notFound || (q.hasFile ? 'Amount not found — check the attachment' : 'Amount not found — no price in the e-mail')) + '</div>' : '') + mvb"""),
  # 9 the 📊 move control: pick → POST assign (role checked on the server; the move kept on the record)
  ("""W._gcMq = { state: function(){ return { css: !!D.getElementById('gc-mq-css') }; } };""",
   """/* patch MAILQUOTE2: ↔ Move to another job from a job's bids (📊 All bids) */
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-mqc-move],[data-mqc-mvgo],[data-mqc-mvx]') : null; if (!b) return;
  ev.preventDefault();
  var f = b.closest('.gc-mq-f'); if (!f) return;
  if (b.hasAttribute('data-mqc-mvx')) { f.innerHTML = '<button type="button" data-mqc-move="' + esc(b.getAttribute('data-mqc-mvx')) + '">↔ Move to another job</button>'; return; }
  if (b.hasAttribute('data-mqc-move')) {
    var id = b.getAttribute('data-mqc-move'); b.disabled = true;
    Promise.resolve(typeof W._gcSbJobs === 'function' ? W._gcSbJobs() : []).then(function(jobs){
      f.innerHTML = '<select data-mqc-mvto aria-label="Move to"><option value="">Pick the job it is for…</option><option value="__none">⚠ Not sure — Needs a job</option>' + arr(jobs).map(function(j){ return '<option value="' + esc(j.id) + '">' + esc(j.title || j.id) + (j.po ? ' (PO ' + esc(j.po) + ')' : '') + '</option>'; }).join('') + '</select>'
        + '<button type="button" class="go" data-mqc-mvgo="' + esc(id) + '">Move</button><button type="button" data-mqc-mvx="' + esc(id) + '">Cancel</button><span class="mu">The move is kept on the bid (who / when / from → to).</span>';
    }, function(e){ b.disabled = false; say(b, s(e && e.message), true); });
    return;
  }
  if (b.hasAttribute('data-mqc-mvgo')) {
    var sel = f.querySelector('[data-mqc-mvto]'), v = sel ? sel.value : ''; if (!v) { say(b, 'Pick the job first.', true); return; }
    b.disabled = true;
    api({ op: 'assign', id: b.getAttribute('data-mqc-mvgo'), jobId: v === '__none' ? '' : v }).then(function(){ f.innerHTML = '<span class="mu" data-mqc-moved>↔ Moved' + (v === '__none' ? ' to Needs a job (Leads → 📨 Sub bids)' : '') + ' — open the job\\'s bids again to see it there.</span>'; }, function(e){ b.disabled = false; say(b, 'Not moved: ' + s(e && e.message), true); });
  }
});
W._gcMq = { state: function(){ return { css: !!D.getElementById('gc-mq-css') }; } };"""),
]
for old, new in EDITS:
    n = src.count(old)
    assert n == 1, 'patch MAILQUOTE2: anchor found %d times: %s' % (n, old[:90])
for old, new in EDITS:
    src = src.replace(old, new, 1)
open(path, 'w', encoding='utf-8').write(src)
print('patch MAILQUOTE2: applied (%d edits)' % len(EDITS))
