#!/usr/bin/env python3
"""patch ADDRCODE (12/24) — the CRM page's part of "job address sign-in needs a code": on the job's portal card, admins see who else can open the
job with their own sign-in, with one tap [End] for each (a reset of the customer's login does not end those). The reset asks once more in the
button itself (no browser pop-up). Server: netlify/functions/portal-access.js s-login (others, op end).
  python3 tools/patch_ADDRCODE.py [index.html]      a second run says "already patched"."""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html')
E = [
("(ST.admin && loginInfo.changed ? '<button type=\"button\" class=\"gcsub-btn\" data-act=\"reset-pw\">Reset to starter password</button>' : '') + '</div>';",
 "(ST.admin && loginInfo.changed ? '<button type=\"button\" class=\"gcsub-btn\" data-act=\"reset-pw\">Reset to starter password</button>' : '') + '</div>';\n"
 "      h += othersCard();   /* patch ADDRCODE */"),
("  var lastH = null;\n  function bidJob(){ try {",
 """  /* patch ADDRCODE: who else can open this job with their own sign-in (admins) */
  function othersCard(){
    var L = ST.admin && loginInfo && loginInfo.others || []; if (!L.length) return '';
    return '<section class="gcsub-card" data-act="others"><b>Who else can open this job</b><div class="gcsub-muted">Their own sign-ins. A reset of the customer\\'s login does not end them.</div>' + L.map(function(x){
      var d = x.at ? new Date(x.at) : null;
      return '<div class="gcsub-row2" style="margin-top:10px;gap:10px;align-items:center;flex-wrap:nowrap" data-other="' + esc(x.id) + '"><div style="flex:1;min-width:0;overflow-wrap:anywhere"><b>' + esc(x.name || x.email || x.phone) + '</b><div class="gcsub-muted">' + esc([x.email, x.phone].filter(Boolean).join(' · ')) + '</div><div class="gcsub-muted">Added' + (d && !isNaN(d) ? ' ' + esc(d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })) : '') + (x.by ? ' by ' + esc(x.by) : '') + '</div></div>'
        + '<button type="button" class="gcsub-btn" style="flex:none;min-height:44px" data-act="end-other" data-kind="' + esc(x.kind) + '" data-id="' + esc(x.id) + '">End</button></div>'; }).join('') + '</section>';
  }
  var lastH = null;
  function bidJob(){ try {"""),
("    if (act === 'reset-pw') { if (!window.confirm('Reset this customer\\'s password to their first name?')) return; return api({ action: 's-login', projectId: pid, op: 'reset' }).then(function(r){ if (r.ok) { loginInfo = r.data; paint(); toast('Reset — their first name works again'); } else toast(r.data.error, true); }); }",
 """    if (act === 'reset-pw') {   /* patch ADDRCODE: asks once more in the button */
      if (!b.getAttribute('data-sure')) { b.setAttribute('data-sure', '1'); b.textContent = 'Tap again to reset'; return; }
      b.disabled = true; return api({ action: 's-login', projectId: pid, op: 'reset' }).then(function(r){ if (r.ok) { loginInfo = r.data; paint(); toast('Reset. ' + ((loginInfo.others || []).length ? 'Check below who else can open this job.' : 'They get a 6-digit code at the next sign-in.')); } else { b.disabled = false; toast(r.data.error, true); } });
    }
    if (act === 'end-other') { b.disabled = true; return api({ action: 's-login', projectId: pid, op: 'end', kind: b.getAttribute('data-kind'), id: b.getAttribute('data-id') }).then(function(r){ if (r.ok) { loginInfo = r.data; paint(); toast('Ended. They can no longer open this job.'); } else { b.disabled = false; toast(r.data.error, true); } }); }"""),
]
t = open(path, encoding='utf-8').read()
if 'patch ADDRCODE' in t:
    print('already patched'); sys.exit(0)
for a, b in E:
    assert t.count(a) == 1, 'anchor found %d times: %s' % (t.count(a), a[:80])
for a, b in E:
    t = t.replace(a, b)
open(path, 'w', encoding='utf-8').write(t)
print('ADDRCODE: patched ' + path)
