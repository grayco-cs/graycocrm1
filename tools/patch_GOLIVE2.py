#!/usr/bin/env python3
"""patch GOLIVE2 (owner 12/4: "i dont want anything from past going out ever, once its jan 1 or feb 1 its everything new from
there"). The page side of the go-live cutoff and the customer-message decisions (the server side is netlify/functions/_lib/golive.js,
autoappr.js, esttext.js, portal.js, pause.js …):
  1. the ⚡ Automations registry the page carries word for word (/* AUTOREG-BEGIN */ … /* AUTOREG-END */) = _lib/automations.js again
     (new wording for estimate follow-ups, weekly update, thank-you, "we need from you");
  2. the ✅ Approvals auto-send mirror (window._gcAutoAp) = _lib/autoappr.js: only a card CREATED on / after the start date goes by itself
     (no more "counts from Feb 1"); the thank-you + review request and a lead's first e-mail never go by themselves;
  3. Admin → ⚡ Automations → 🚀 Go-live card: shows the go-live cutoff (nothing dated before it is ever e-mailed / texted) and what
     go-live turns OFF; an admin changes the cutoff inline (tap twice — no popup), logged on the server;
  4. the job-paid thank-you asks the server also when the job has a cell number but no e-mail (it is a TEXT now);
  5. an appointment confirmation carries the schedule item's own date (sourceAt) so one made before the cutoff never goes.
  6. January (owner 12/4): a January card never goes by itself; the go-live card shows the January window (admin moves its end);
  7. an appointment confirmation carries the appointment time (apptAt) — a January card expires at it.
Idempotent; every anchor must occur exactly once.  Usage: python3 tools/patch_GOLIVE2.py [index.html]"""
import os, re, sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
here = os.path.dirname(os.path.abspath(__file__))
src = open(path, encoding='utf-8').read()
orig = src
done = []

def rep(name, old, new, mark=None):
    """replace `old` (exactly once) with `new`; already done when `new` (or `mark`, for a step a later step builds on) is there"""
    global src
    if mark is not None and mark in src:
        assert src.count(mark) == 1, ('mark count != 1', name, src.count(mark))
        return
    if new in src:
        assert src.count(new) == 1, ('patched text count != 1', name, src.count(new))
        return
    assert src.count(old) == 1, ('anchor count != 1', name, src.count(old))
    src = src.replace(old, new)
    done.append(name)

# 1. the registry, word for word
reg_path = os.path.join(os.path.dirname(os.path.abspath(path)), 'netlify', 'functions', '_lib', 'automations.js')
if not os.path.exists(reg_path):
    reg_path = os.path.join(here, '..', 'netlify', 'functions', '_lib', 'automations.js')
reg = open(reg_path, encoding='utf-8').read()
B, E = '/* AUTOREG-BEGIN */\n', '/* AUTOREG-END */'
assert src.count(B) == 1 and src.count(E) == 1, ('AUTOREG markers', src.count(B), src.count(E))
i = src.index(B) + len(B); j = src.index(E)
assert i <= j
if src[i:j] != reg:
    src = src[:i] + reg + src[j:]; done.append('registry')

# 2. the auto-send mirror (patch AUTOAPPROVE's page copy)
rep('autoap labels',
    "var LBL = { price: '💲 price change', ads: 'paid ads / spends money', payments: 'payment or refund', security: 'security', legal: 'legal', hold: '⏸ on hold',",
    "var LBL = { price: '💲 price change', ads: 'paid ads / spends money', payments: 'payment or refund', security: 'security', legal: 'legal', hold: '⏸ on hold', review: 'thank-you / review request — a person always approves it', late: 'a lead reply is never sent a day late',   /* patch GOLIVE2 */",
    mark="review: 'thank-you / review request — a person always approves it'")
rep('autoap excluded',
    "  c = c || cfg(); var k = low(x && x.kind), m = (x && x.meta) || {}, fl = flagsOf(x), t = s(x && x.title);\n  if (x && x.onHold) return 'hold';\n",
    "  c = c || cfg(); var k = low(x && x.kind), m = (x && x.meta) || {}, fl = flagsOf(x), t = s(x && x.title);\n  if (x && x.onHold) return 'hold';\n  if (/thank_?you|review_req/.test(k)) return 'review';   /* patch GOLIVE2 */\n  if (k === 'lead_first_contact') return 'late';           /* patch GOLIVE2 */\n")
rep('autoap dueAt',
    "  var made = Date.parse(s(x.createdAt)); if (!isFinite(made)) return 0;\n  return businessShift(Math.max(made, startMs(c)) + c.hours * 3600e3);",
    "  var made = Date.parse(s(x.createdAt)); if (!isFinite(made)) return 0;\n  if (made < startMs(c)) return 0;   /* patch GOLIVE2: made before the start date → never by itself (a person approves or dismisses it) */\n  return businessShift(made + c.hours * 3600e3);")
rep('autoap note',
    "⏸ Data-entry mode holds everything. An item that came in before the start date counts from the start date.</div>'",
    "⏸ Data-entry mode holds everything. Only items that come in on or after the start date go by themselves — one that came in before it waits for a person. The thank-you + review request always waits for a person.</div>'")
rep('autoap banner',
    "' h without an answer.</div>';",
    "' h without an answer (only items that come in from then on).</div>';")

# 3. the go-live card: the cutoff and what turns OFF
rep('golive card cutoff',
    "(k.on ? 'ON now' : 'OFF now') + ')</span></li>'; }).join('') + '</ul>';",
    "(k.on ? 'ON now' : 'OFF now') + ')</span></li>'; }).join('') + '</ul>' +\n"
    "      /* patch GOLIVE2: what go-live turns OFF (portal only) and the go-live cutoff */\n"
    "      ((o.off || []).length ? '<div style=\"font-weight:700;font-size:13px;margin:6px 0 2px\">These switch OFF (portal only — never e-mailed or texted):</div><ul data-gl=\"off\" style=\"margin:0 0 6px 18px;padding:0;font-size:12.5px\">' + o.off.map(function(k){ return '<li data-gl-off=\"' + esc(k.key) + '\"><b>' + esc(k.name) + '</b> <span class=\"' + (k.on ? 'gcap-on' : 'gcap-off') + '\">(' + (k.on ? 'ON now' : 'OFF now') + ')</span></li>'; }).join('') + '</ul>' : '') +\n"
    "      (o.cutoff ? '<div data-gl=\"cutoff\" data-gl-cutoff=\"' + esc(o.cutoff.date) + '\" style=\"border-top:1px solid #bfdbfe;margin-top:6px;padding-top:6px;font-size:12.5px\"><b>✂ Go-live cutoff: ' + esc(glDate(o.cutoff.date)) + ', 12:00 AM Central.</b> ' + esc(o.cutoff.say || '') + (o.cutoff.by ? ' <span class=\"gcap-meta\">(set by ' + esc(o.cutoff.by) + ', ' + esc(when(o.cutoff.setAt)) + ')</span>' : '') +\n"
    "        (a2 ? '<div class=\"gcap-bar\" style=\"margin-top:4px\"><label style=\"font-size:12px;font-weight:700\">Cutoff <input type=\"date\" data-gl=\"cutoff-date\" value=\"' + esc(o.cutoff.date) + '\" style=\"font:13px Inter,sans-serif;padding:5px;border:1px solid #cbd5e1;border-radius:6px\"></label><button type=\"button\" class=\"gcap-b2\" data-gl-act=\"cutoff\">Change cutoff</button></div>' : '<div class=\"gcap-gd\">Only an admin can change the cutoff.</div>') + '</div>' : '');",
    mark='data-gl="cutoff" data-gl-cutoff=')
rep('golive card cutoff act',
    "      if (act === 'date') { extra.date",
    "      if (act === 'cutoff') {   /* patch GOLIVE2: tap twice (no popup) */\n"
    "        extra.date = s((el.querySelector('[data-gl=\"cutoff-date\"]') || {}).value);\n"
    "        if (b.getAttribute('data-gl-armed') !== extra.date) { b.setAttribute('data-gl-armed', extra.date); b.textContent = 'Tap again: cutoff ' + glDate(extra.date) + ' 12:00 AM'; return; }\n"
    "      }\n"
    "      if (act === 'date') { extra.date",
    mark="if (act === 'cutoff') {   /* patch GOLIVE2: tap twice (no popup) */")

# 4. the job-paid thank-you: a cell number is enough (the server texts it)
rep('thank-you phone',
    "var _ty = gets && (job.clientEmail||job.customerEmail);",
    "var _ty = gets && (job.clientEmail||job.customerEmail||job.clientPhone||job.customerPhone||job.phone);   /* patch GOLIVE2: a TEXT now (e-mail only with no cell) */")

# 5. the appointment confirmation's own date
rep('appt sourceAt',
    "A.queue({ kind: 'appt_confirm', projectId: p.id, ",
    "A.queue({ kind: 'appt_confirm', sourceAt: s(r.updatedAt || r.createdAt || ''), projectId: p.id, ", mark="A.queue({ kind: 'appt_confirm', sourceAt: ")   # patch GOLIVE2

# 6. patch GOLIVE2 JANUARY (owner 12/4: "first month january i want everything automatic to go to approvals and then february lets
#    roll"): the auto-send mirror never auto-sends a January card; the go-live card shows the January window, an admin moves its end
rep('autoap january',
    "  if (k === 'lead_first_contact') return 'late';           /* patch GOLIVE2 */\n",
    "  if (k === 'lead_first_contact') return 'late';           /* patch GOLIVE2 */\n  if (m.january === true) return 'january';                /* patch GOLIVE2 JANUARY */\n")
rep('autoap january label',
    "late: 'a lead reply is never sent a day late',   /* patch GOLIVE2 */",
    "late: 'a lead reply is never sent a day late', january: 'a January card — a person approves or dismisses it',   /* patch GOLIVE2 */")
rep('golive card january',
    "'<div class=\"gcap-gd\">Only an admin can change the cutoff.</div>') + '</div>' : '');",
    "'<div class=\"gcap-gd\">Only an admin can change the cutoff.</div>') + '</div>' : '') +\n"
    "      /* patch GOLIVE2 JANUARY: the January window (everything automatic waits on ✅ Approvals) */\n"
    "      (o.january ? '<div data-gl=\"january\" data-gl-jan=\"' + esc(o.january.until) + '\" style=\"border-top:1px solid #bfdbfe;margin-top:6px;padding-top:6px;font-size:12.5px\"><b>🗓 January: everything automatic waits for approval until ' + esc(glDate(o.january.until)) + ', 12:00 AM Central.</b> ' + esc(o.january.say || '') +\n"
    "        (a2 ? '<div class=\"gcap-bar\" style=\"margin-top:4px\"><label style=\"font-size:12px;font-weight:700\">Ends <input type=\"date\" data-gl=\"january-date\" value=\"' + esc(o.january.until) + '\" style=\"font:13px Inter,sans-serif;padding:5px;border:1px solid #cbd5e1;border-radius:6px\"></label><button type=\"button\" class=\"gcap-b2\" data-gl-act=\"january\">Change end</button></div>' : '') + '</div>' : '');")
rep('golive card january act',
    "      if (act === 'date') { extra.date",
    "      if (act === 'january') {   /* patch GOLIVE2 JANUARY: tap twice (no popup) */\n"
    "        extra.date = s((el.querySelector('[data-gl=\"january-date\"]') || {}).value);\n"
    "        if (b.getAttribute('data-gl-armed') !== extra.date) { b.setAttribute('data-gl-armed', extra.date); b.textContent = 'Tap again: January ends ' + glDate(extra.date) + ' 12:00 AM'; return; }\n"
    "      }\n"
    "      if (act === 'date') { extra.date")
# 7. an appointment confirmation carries the appointment time (a January card expires at it)
rep('appt apptAt',
    "A.queue({ kind: 'appt_confirm', sourceAt: s(r.updatedAt || r.createdAt || ''), projectId: p.id, ",
    "A.queue({ kind: 'appt_confirm', sourceAt: s(r.updatedAt || r.createdAt || ''), apptAt: s(r.date) + ' ' + s(r.time), projectId: p.id, ")

if src != orig:
    open(path, 'w', encoding='utf-8').write(src)
    print('patched: ' + ', '.join(done))
else:
    print('already patched')
