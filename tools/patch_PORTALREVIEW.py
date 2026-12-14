#!/usr/bin/env python3
"""patch PORTALREVIEW (owner 12/13, Review 4 — customer portal decisions). The CRM page side (index.html); the rest is in
netlify/functions (portal-access.js, portal.js, _lib/payopts.js, _lib/portalpay.js, _lib/cardfee.js, _lib/portalpapers.js,
_lib/automations.js, _lib/golive.js) and portal.html.
  1. ⚡ Automations list (the page's copy of _lib/automations.js LIST): portal_invite_email (automatic from the go-live),
     portal_gate_queue (ON: uploads → ✅ Approvals; CRM-made papers show by themselves), weekly_update + portal_docs_notice (OFF).
  2. The portal-link text a PM sends: "you will pick your own password the first time you sign in" (the first sign-in forces it).
  3. ⚙ Admin → 💳 Customer payments: Venmo REMOVED (an archived note — old Venmo payments stay readable, waiting reports can still be
     confirmed); a new 💳 Card fee section (OFF by default, %, only in the ticked states — TN / MS / AR, bank always free).
  4. "Venmo for this job" on a job's ledger / Invoices tab is gone, and "Venmo" is no longer offered in Record a Payment.
Every anchor must be found exactly once; a second run says "already patched".
Usage: python3 tools/patch_PORTALREVIEW.py [index.html]"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_PORTALREVIEW__'
if MARK in src:
    print('already patched'); sys.exit(0)
R = []
def rep(a, b): R.append((a, b))

# 1. the ⚡ Automations rows (identical to netlify/functions/_lib/automations.js)
ROWS = [('  [\'portal_docs_notice\', \'cust\', \'A\', 0, 0, \'server\', \'"Something new in your portal" e-mails\', \'Tells the customer new papers are in the portal.\'],', '  [\'portal_docs_notice\', \'cust\', \'A\', 0, 0, \'server\', \'"Something new in your portal" e-mails\', \'Tells the customer new papers are in the portal. Owner 12/13 (PORTALREVIEW): OFF — the PM tells the customer; go-live keeps it off.\'],'), ("  ['weekly_update', 'cust', 'C', 0, 0, 'server', 'Weekly customer update queueing', 'Friday: a drafted weekly update per active portal job goes on ✅ Approvals; approved, it is posted in the customer portal only (GOLIVE2: never e-mailed).'],", "  ['weekly_update', 'cust', 'C', 0, 0, 'server', 'Weekly customer update queueing', 'Friday: a drafted weekly update per active portal job goes on ✅ Approvals; approved, it is posted in the customer portal only (GOLIVE2: never e-mailed). Owner 12/13 (PORTALREVIEW): OFF — the go-live no longer turns it on.'],"), ("  ['portal_gate_queue', 'cust', 'C', 0, 0, 'server', 'New portal items → Approvals', 'New portal papers / photos / certificates are put on ✅ Approvals before the customer sees them. OFF: they stay hidden, not queued.'],", "  ['portal_gate_queue', 'cust', 'C', 0, 1, 'server', 'New portal items → Approvals', 'Owner 12/13 (PORTALREVIEW): papers the CRM MAKES (a proposal once its send is approved, invoices, signed papers, the schedule, change orders to sign, generated papers) show by themselves; files people UPLOAD for the customer wait for the PM on ✅ Approvals (a card per file — nothing is sent to the customer). OFF: uploads stay hidden, no card.'],"), ("  ['portal_invite_email', 'cust', 'C', 0, 0, 'both', 'New-job portal link e-mail', 'Every new job’s portal link e-mail is queued.'],", "  ['portal_invite_email', 'cust', 'A', 0, 0, 'both', 'New-job portal link e-mail', 'Owner 12/13 (PORTALREVIEW): automatic — each new job’s portal link e-mail goes by itself (no approval), only from the go-live (Jan 1, when data-entry mode ends; the go-live turns this on). Quiet hours hold it for 7 AM; STOP / consent / the job’s switches and the customer welcome (one portal e-mail, never two) apply.'],")]
for a, b in ROWS: rep(a, b)

# 2. the PM's portal-link message
rep("you can change it after you sign in).'", "you will pick your own password the first time you sign in).'")

# 3. ⚙ Admin → 💳 Customer payments
rep("""    + '<p class="note">Until then customers do not see card / bank at all — they see Venmo (allowed jobs only) and the check instructions.'""",
    """    + '<p class="note">Until then customers do not see card / bank at all — they see the check instructions.'""")
rep("""  var h = '<div class="gc-po" data-po-box="1"><p>What customers see under each open invoice in the portal. GrayCo pays every fee — the customer pays the invoice amount, no surcharge.</p>';""",
    """  var sc = st.surcharge || {}, scSt = arr(sc.states), scMax = d.cardFeeMax || 3;   /* patch PORTALREVIEW */
  var h = '<div class="gc-po" data-po-box="1" data-pr-box="__GC_PATCH_PORTALREVIEW__"><p>What customers see under each open invoice in the portal. ' + (sc.on ? 'Bank payments are free; a card fee of ' + esc(sc.pct) + '% is added in ' + esc(scSt.join(', ')) + ' only.' : 'GrayCo pays every fee — the customer pays the invoice amount, no card fee.') + '</p>';""")
rep("""  h += '<h4>Venmo Business</h4><div class="card"><p class="note"><b>Off on every job by default.</b> A job shows "Pay with Venmo" only after the office or an admin turns on <b>Allow Venmo</b> for that job (a job\\'s 💵 Payment Ledger → Venmo for this job). The customer pays first; the office confirms it in Venmo before the invoice is marked paid.</p>'
    + '<label class="row"><input type="checkbox" data-po-f="venmoOn"' + (ve.on ? ' checked' : '') + '> Venmo is available (on allowed jobs only)</label>'
    + '<label class="fld"><span>Venmo business handle</span><input type="text" data-po-f="handle" placeholder="@GrayCo-Construction" autocomplete="off" value="' + esc(ve.handle ? '@' + ve.handle : '') + '"></label>'
    + '<div class="note" data-po-hmsg="1"></div>';
  var jobs = arr(d.venmoJobs);
  h += '<p style="margin-top:8px"><b>Jobs with Venmo allowed (' + jobs.length + ')</b></p>' + (jobs.length ? jobs.map(function(j){ return '<div class="wt" data-po-vjob="' + esc(j.pid) + '"><span>' + esc(jobName(j.pid)) + ' <span class="note">— allowed by ' + esc(j.by) + ', ' + esc(day(j.at)) + '</span></span><button type="button" class="btn sec" data-po-act="jobOff" data-pid="' + esc(j.pid) + '">Turn off</button></div>'; }).join('') : '<p class="note">None.</p>') + '</div>';""",
    """  /* patch PORTALREVIEW (owner 12/13): the optional card fee — OFF by default, only in the states ticked here, bank always free */
  h += '<h4>💳 Card fee (surcharge)</h4><div class="card" data-pr-fee="1"><p class="note"><b>Off by default.</b> Turn it on only after you confirm the rules for each state (and register the surcharge with the card brands / Stripe). It is added to <b>card</b> payments only, never bank (ACH); the customer sees the fee before paying; it is never put on the invoice — the invoice gets the invoice amount, the fee shows on the receipt.</p>'
    + '<label class="row"><input type="checkbox" data-po-f="feeOn"' + (sc.on ? ' checked' : '') + '> Add a card fee on card payments</label>'
    + '<label class="fld"><span>Card fee, % (most ' + esc(scMax) + '%)</span><input type="text" inputmode="decimal" data-po-f="feePct" maxlength="5" value="' + esc(sc.pct != null ? sc.pct : 3) + '"></label>'
    + '<div class="fld"><span>Only for jobs in these states (the job\\'s address)</span><div style="display:flex;gap:14px;flex-wrap:wrap">' + ['TN', 'MS', 'AR'].map(function(c){ return '<label class="row"><input type="checkbox" data-po-st="' + c + '"' + (scSt.indexOf(c) > -1 ? ' checked' : '') + '> ' + c + '</label>'; }).join('') + '</div></div>'
    + '<div class="note" data-po-feemsg="1"></div></div>';
  var jobs = arr(d.venmoJobs);
  h += '<h4>Venmo — removed</h4><div class="card" data-pr-venmo="removed"><p class="note">Venmo is no longer offered to customers (owner 12/13). Payments already made or reported by Venmo stay on the invoices and in the ledger; any still waiting below can be confirmed.' + (ve.handle || jobs.length ? ' Archived: ' + (ve.handle ? 'handle @' + esc(ve.handle) : '') + (ve.handle && jobs.length ? ', ' : '') + (jobs.length ? jobs.length + ' job' + (jobs.length === 1 ? '' : 's') + ' had it allowed' : '') + '.' : '') + '</p></div>';""")
rep("""  return { stripe: { on: f('stripeOn').checked }, venmo: { on: f('venmoOn').checked, handle: s(f('handle').value) },
    check: { on: f('checkOn').checked, payTo: s(f('payTo').value), address: s(f('address').value), note: s(f('note').value) } };""",
    """  var sts = []; Array.prototype.forEach.call(box.querySelectorAll('[data-po-st]'), function(c){ if (c.checked) sts.push(c.getAttribute('data-po-st')); });   /* patch PORTALREVIEW */
  return { stripe: { on: f('stripeOn').checked }, surcharge: { on: f('feeOn').checked, pct: s(f('feePct').value), states: sts },
    check: { on: f('checkOn').checked, payTo: s(f('payTo').value), address: s(f('address').value), note: s(f('note').value) } };""")
rep("""    if (!okHandle(v.venmo.handle) || (v.venmo.on && !s(v.venmo.handle).replace(/^@+/, ''))) { if (hi) hi.classList.add('bad'); var t0 = !okHandle(v.venmo.handle) ? 'The Venmo handle looks wrong — type it like @GrayCo-Construction (5–30 letters, numbers, - or _).' : 'Type the Venmo business handle to turn Venmo on.'; if (hm) { hm.textContent = t0; hm.className = 'note bad'; } say(t0, true); return; }""",
    """    var fp = parseFloat(String(v.surcharge.pct).replace(/[%\\s]/g, '')), fm = BOX.querySelector('[data-po-feemsg]');   /* patch PORTALREVIEW: the card fee, checked here and on the server */
    var t1 = !(fp > 0 && fp <= ((S.data && S.data.cardFeeMax) || 3)) ? 'The card fee must be more than 0% and at most ' + ((S.data && S.data.cardFeeMax) || 3) + '%.' : (v.surcharge.on && !v.surcharge.states.length ? 'Tick at least one state where a card fee is allowed — or leave the card fee off.' : '');
    if (t1) { if (fm) { fm.textContent = t1; fm.className = 'note bad'; } S.draft = v; S.msg = t1; S.msgBad = true; var mm = BOX.querySelector('[data-po-msg]'); if (mm) { mm.textContent = t1; mm.className = 'msg bad'; } return; }   /* in place — and the draft keeps what was just ticked if anything repaints */
    if (fm) { fm.textContent = ''; fm.className = 'note'; }""")
# 3b. the re-render after validation: say() repaints from the SAVED settings, so "Saving…" and a server refusal (e.g. a state not
#     allowed, a % over the cap) used to wipe what the owner had just typed / ticked. Now the form keeps a draft until a save succeeds,
#     every repaint draws from it, and the in-browser check writes its message in place (and into S.msg so a later repaint keeps it).
rep("""  var d = S.data, st = d.settings || {}, ve = st.venmo || {}, ch = st.check || {}, df = d.defaults || {};""",
    """  var d = S.data, st = d.settings || {}, ve = st.venmo || {}, ch, df = d.defaults || {};
  if (S.draft) st = { stripe: S.draft.stripe, surcharge: S.draft.surcharge, check: S.draft.check, venmo: ve };   /* patch PORTALREVIEW: unsaved edits survive a repaint */
  ch = st.check || {};""")
rep("""    say('Saving…');
    api('POST', 'opts=1', v).then(function(j){
      if (j.__s === 403) { S.denied = true; paint(); return; }
      if (!j || !j.ok) { say(s(j && j.error) || 'Not saved — try again.', true); return; }
      S.data = j; say('✓ Saved — the portal shows the new choices.');""",
    """    S.draft = v; say('Saving…');   /* patch PORTALREVIEW: the draft keeps the form as typed while saving / after a refusal */
    api('POST', 'opts=1', v).then(function(j){
      if (j.__s === 403) { S.denied = true; S.draft = null; paint(); return; }
      if (!j || !j.ok) { var te = s(j && j.error) || 'Not saved — try again.'; say(te, true); var fe = /fee|state|%/i.test(te) && BOX && BOX.querySelector('[data-po-feemsg]'); if (fe) { fe.textContent = te; fe.className = 'note bad'; } return; }
      S.draft = null; S.data = j; say('✓ Saved — the portal shows the new choices.');""")

rep("d: 'Stripe card / bank · Venmo (allowed jobs only) · check — what customers see in the portal · Owners only'", "d: 'Stripe card / bank · card fee (off unless turned on) · check — what customers see in the portal · Owners only'")

rep("""function say(t, bad){ S.msg = t; S.msgBad = !!bad; paint(); }
function render(box){ css(); BOX = box; box.__h = ''; S.msg = ''; paint(); load(); }""",
    """function say(t, bad){ S.msg = t; S.msgBad = !!bad; paint(); }
function render(box){ css(); BOX = box; box.__h = ''; S.msg = ''; S.draft = null; paint(); load(); }   /* patch PORTALREVIEW: reopening starts from the saved settings */""")

# 4. no more "Venmo for this job"; no "Venmo" in Record a Payment
rep("""function jobSlot(pid){
  pid = s(pid); if (!pid) return ''; css();""", """function jobSlot(pid){
  return '';   /* patch PORTALREVIEW (owner 12/13): Venmo removed — no "Venmo for this job" */
  pid = s(pid); if (!pid) return ''; css();""")
rep("""              '<option value="Venmo">Venmo</option>',   // patch PAYOPTS
""", "")

for a, b in R:
    n = src.count(a)
    if n != 1:
        print('anchor found %d times (need 1): %r' % (n, a[:90])); sys.exit(1)
for a, b in R:
    src = src.replace(a, b)
assert MARK in src
open(path, 'w', encoding='utf-8').write(src)
print('PORTALREVIEW: patched %d places' % len(R))
