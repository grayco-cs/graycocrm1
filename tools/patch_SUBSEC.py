#!/usr/bin/env python3
"""patch SUBSEC (owner 12/10: "if I take someone out of the portal they are out for good") -- index.html, 🔐 Sub portal accounts:
 * deleting an account says plainly what happened: "Removed — signed out of the bid site and GrayCo Portal; can't log back in."
 * the delete box explains it is for good (the copy is archived; only an admin can restore); the link-off tick is gone (always off now)
 * a "🚫 Removed" tab lists the removed accounts (who / when / where / why) with ↩ Restore for an ADMIN only (by role, server-checked),
   an inline two-step confirm (no alert()/confirm()), own gold / grey / red buttons (no navy).
Idempotent: every anchor must occur exactly once; a rerun prints "already patched"."""
import sys, io
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
MARK = '__GC_PATCH_SUBSEC__'
t = io.open(P, encoding='utf-8').read()
if MARK in t:
    print('already patched'); sys.exit(0)

def rep(old, new):
    global t
    n = t.count(old)
    assert n == 1, 'anchor found %d times: %r' % (n, old[:90])
    t = t.replace(old, new)

LINE = "Removed — signed out of the bid site and GrayCo Portal; can\\'t log back in."

# 1. the filter tabs + marker + own CSS (no navy)
rep("""['unconfirmed', '✉️ E-mail not confirmed']];""",
    """['unconfirmed', '✉️ E-mail not confirmed'], ['removed', '🚫 Removed']];   /* """ + MARK + """: + 🚫 Removed (out of both sites for good; ↩ Restore = admin) */
var SSEC = { list: null, canRestore: false, ask: '', busy: '', err: '', msg: '' };
var SSEC_CSS = '#gc-sa .sa-gone{background:#fef2f2;border:1px solid #fecaca;color:#991b1b;border-radius:8px;padding:8px 10px;margin:8px 0;font-weight:700}'
  + '#gc-sa button.sa-rs{background:#d4a017;color:#1f2937}#gc-sa button.sa-gr{background:#e5e7eb;color:#374151}#gc-sa .sa-ask{background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:8px 10px;margin-top:6px}'
  + '#gc-sa .sa-rm td{color:#374151}#gc-sa .sa-rm .back{color:#166534;font-weight:700}';""")

# 2. paint: the banner after a removal + the Removed tab
rep("""  if (UI.err) h += '<div class="err">' + esc(UI.err) + '</div>';
  if (UI.list === null) h += '<div class="w" data-sa-loading>Loading the accounts…</div>';""",
    """  if (UI.err) h += '<div class="err">' + esc(UI.err) + '</div>';
  if (SSEC.msg) h += '<div class="sa-gone" data-sa-gone role="status">🚫 ' + esc(SSEC.msg) + '</div>';   /* patch SUBSEC */
  if (UI.f === 'removed') { box.innerHTML = h + removedHtml() + '</div>'; return; }
  if (UI.list === null) h += '<div class="w" data-sa-loading>Loading the accounts…</div>';""")

rep("""function load(){
  var seq = ++UI.seq; UI.err = '';""",
    """/* patch SUBSEC: 🚫 Removed — out of the bid site and the GrayCo Portal for good; ↩ Restore = an admin (the server checks the role) */
function removedHtml(){
  if (!D.getElementById('gc-sa-ssec-css')) { var st = D.createElement('style'); st.id = 'gc-sa-ssec-css'; st.textContent = SSEC_CSS; D.head.appendChild(st); }
  var h = '<div class="w" style="margin:6px 0">Accounts taken out for good: signed out of <b>bids.grayco-cs.com</b> and the <b>GrayCo Portal</b>, every link, code and invite ended, and they can\\'t log back in. A new sign-up with the same e-mail, phone or company comes in flagged <b>⚠ Previously removed</b> and is never approved by itself. Their record is archived, never erased.' + (SSEC.canRestore ? '' : ' <b>Only an admin can ↩ Restore.</b>') + '</div>';
  if (SSEC.err) h += '<div class="err">' + esc(SSEC.err) + '</div>';
  if (SSEC.list === null) return h + '<div class="w" data-sa-loading>Loading…</div>';
  if (!SSEC.list.length) return h + '<div class="w" data-sa-empty>No removed accounts.</div>';
  return h + '<div class="tbl"><table class="sa-rm" data-sa-removed><thead><tr><th>Company</th><th>E-mail</th><th>Removed</th><th class="hide-s">Where / why</th><th>By</th><th></th></tr></thead><tbody>'
    + SSEC.list.map(function(e){
      var act = !SSEC.canRestore ? '' : SSEC.ask === e.id
        ? '<div class="sa-ask" data-sa-rsask-box="' + esc(e.id) + '">Let <b>' + esc(e.company || e.email) + '</b> back in? A new sign-in is made and a “choose a new password” e-mail goes to them.<div class="acts" style="display:flex;gap:6px;margin-top:6px"><button type="button" class="sa-rs" data-sa="rsyes" data-id="' + esc(e.id) + '"' + (SSEC.busy ? ' disabled' : '') + '>' + (SSEC.busy ? esc(SSEC.busy) : '↩ Yes, restore') + '</button><button type="button" class="sa-gr" data-sa="rscancel">Cancel</button></div></div>'
        : '<button type="button" class="sa-rs" data-sa="rsask" data-id="' + esc(e.id) + '">↩ Restore…</button>';
      return '<tr data-sa-rm="' + esc(e.id) + '"><td><b>' + esc(e.company || '—') + '</b>' + (e.role === 'supplier' ? ' <span class="w">supplier</span>' : '') + '</td><td>' + esc(e.email || '—') + '</td><td>' + when(e.at, true) + '</td>'
        + '<td class="hide-s">' + esc(e.on || '—') + (e.why ? '<div class="w">' + esc(e.why) + '</div>' : '') + '</td><td>' + esc(e.by || '—') + '</td><td>' + act + '</td></tr>';
    }).join('') + '</tbody></table></div>';
}
function loadRemoved(){
  SSEC.err = ''; return api('removed-list', {}).then(function(j){ SSEC.list = arr(j.removed); SSEC.canRestore = !!j.canRestore; UI.counts.removed = SSEC.list.length; paint(); },
    function(e){ SSEC.list = SSEC.list || []; SSEC.err = e.message; paint(); });
}
function load(){
  if (UI.f === 'removed') return loadRemoved();   /* patch SUBSEC */
  var seq = ++UI.seq; UI.err = '';""")

# 3. clicks on the Removed tab (two-step restore, no confirm())
rep("""    else if (a === 'reload') { UI.list = null; paint(); load(); }""",
    """    else if (a === 'rsask') { SSEC.ask = b.getAttribute('data-id'); SSEC.err = ''; paint(); }   /* patch SUBSEC */
    else if (a === 'rscancel') { SSEC.ask = ''; paint(); }
    else if (a === 'rsyes' && !SSEC.busy) { var rid = b.getAttribute('data-id'); SSEC.busy = 'Restoring…'; paint();
      api('restore', { removedId: rid }).then(function(j){ SSEC.busy = ''; SSEC.ask = ''; SSEC.msg = ''; toast('↩ Restored — ' + (j.mailed ? 'a “choose a new password” e-mail went to them.' : 'use 🔑 Reset to send them a password e-mail.')); loadRemoved(); },
        function(e){ SSEC.busy = ''; SSEC.err = e.message; paint(); }); }
    else if (a === 'reload') { UI.list = null; paint(); load(); }""")

# 4. the delete box says what it does
rep("""(SH.del ? '<div>Deletes their sign-in and bid-site profile. <b>The CRM Subs record, its files and their bids stay.</b></div>""",
    """(SH.del ? '<div data-sa-delsays>Removes them <b>for good</b>: signed out of the bid site and the GrayCo Portal at once (every session, link, code and invite ends) and they can\\'t log back in. A new sign-up from them comes in flagged “⚠ Previously removed”. A copy is archived; <b>the CRM Subs record, its files and their bids stay.</b> Only an admin can ↩ Restore (🚫 Removed tab).</div>""")
rep("""<label style="display:flex;gap:6px;align-items:center;font-weight:600;color:#0f172a"><input type="checkbox" data-sa-dellink checked> Also turn their sub-portal link off</label>'""", """'""")
rep("""    var opts = { confirm: conf, papers: (m.querySelector('[data-sa-delpapers]') || {}).checked ? 'delete' : '', linkOff: !!(m.querySelector('[data-sa-dellink]') || {}).checked };""",
    """    var opts = { confirm: conf, papers: (m.querySelector('[data-sa-delpapers]') || {}).checked ? 'delete' : '' };   /* patch SUBSEC: the portal link always goes off */""")

# 5. after a delete: the plain line, kept on the page
rep("""    return api('delete', Object.assign({ id: SH.id }, opts)).then(function(){ SH.busy = ''; closeSheet(); toast('🗑 Account deleted — the CRM Subs record stays'); load(); },""",
    """    return api('delete', Object.assign({ id: SH.id }, opts)).then(function(j){ SH.busy = ''; var who = s((g.profile || {}).company || r.email); closeSheet(); SSEC.msg = (who ? who + ': ' : '') + s((j && j.line) || '""" + LINE + """'); SSEC.list = null; toast(SSEC.msg); load(); },   /* patch SUBSEC */""")

io.open(P, 'w', encoding='utf-8').write(t)
print('patched SUBSEC')
