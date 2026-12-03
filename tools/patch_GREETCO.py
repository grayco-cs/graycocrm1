#!/usr/bin/env python3
"""patch GREETCO (owner 12/3: "It's Head Start, that's not a first and last name. Commercial jobs are named by companies."):
every place the CRM page made a first name out of the CUSTOMER's name now asks /greetname.js (window.gcGreetName — the same file
the server requires): a company → its contact's first name, else the whole company name ("Head Start" on buttons, "Head Start
team" in greetings); a person → the first name; nothing → "there". Staff names (Nudge, To-Do, PM) are not touched, and neither is
the starter portal password (portal-access.js starterOf). Each anchor is asserted exactly once. Idempotent."""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '<script src="greetname.js"></script>'
if MARK in src:
    print('already patched'); sys.exit(0)
G = 'window.gcGreetName'
E = [
  # the shared helper, loaded first thing in <head> (every site below runs later, on a click / a paint)
  ('<!DOCTYPE html>\n<html lang="en">\n  <head>\n',
   '<!DOCTYPE html>\n<html lang="en">\n  <head>\n' + MARK + '   <!-- patch GREETCO: who a customer message / button is addressed to (the server requires the same file) -->\n'),
  # celebrate link / thank-you message / thank-you e-mail
  ("  window._gcCelebrateLink = function(proj){\n    var first = ((proj.client||'').trim().split(/\\s+/)[0]) || '';",
   "  window._gcCelebrateLink = function(proj){\n    var first = " + G + ".who(proj);   /* patch GREETCO */"),
  ("  window._gcThankYouDefault = function(proj){\n    var first = ((proj.client||'').trim().split(/\\s+/)[0]) || 'there';",
   "  window._gcThankYouDefault = function(proj){\n    var first = " + G + ".hi(proj);   /* patch GREETCO */"),
  ("  window._gcBuildThankYou = function(proj, messageBody){\n    var first = ((proj.client||'').trim().split(/\\s+/)[0]) || '';",
   "  window._gcBuildThankYou = function(proj, messageBody){\n    var first = " + G + ".hi(proj, null, { fallback: '' });   /* patch GREETCO */"),
  ("    var name=(job.client||'').split(' ')[0]||'there';\n    var subject='\\uD83C\\uDF89 Thank You from GrayCo Construction!';",
   "    var name=" + G + ".hi(job);   /* patch GREETCO */\n    var subject='\\uD83C\\uDF89 Thank You from GrayCo Construction!';"),
  # field invoice text, the job panel's e-mail draft
  ("var body='Hi'+(j&&j.client?(' '+j.client.split(' ')[0]):'')+', here is your invoice from GrayCo Construction",
   "var body='Hi'+(j&&j.client?(' '+" + G + ".hi(j)):'')+', here is your invoice from GrayCo Construction"),
  ("var subj='GrayCo \\u2014 '+name; var body='Hi'+(client?(' '+client.split(' ')[0]):'')+',\\n\\n';",
   "var subj='GrayCo \\u2014 '+name; var body='Hi'+(client?(' '+" + G + ".hi(job)):'')+',\\n\\n';"),
  # the portal card: link e-mailed toast, the invite text, post / docs sheets
  ("toast('Portal link e-mailed to ' + (first(p.client) || 'the customer') + '.');",
   "toast('Portal link e-mailed to ' + (" + G + ".who(p) || 'the customer') + '.');"),
  ("function message(p, url){ return 'Hi ' + (first(p.client) || 'there') + ', this is '",
   "function message(p, url){ return 'Hi ' + " + G + ".hi(p) + ', this is '"),
  ("var sh = sheet('gcq-post', '📣 Post to ' + (first(p.client) || 'the customer'));",
   "var sh = sheet('gcq-post', '📣 Post to ' + (" + G + ".who(p) || 'the customer'));"),
  ("toast('Posted ✓ — ' + (first(p.client) || 'the customer') + ' sees it on their page.');",
   "toast('Posted ✓ — ' + (" + G + ".who(p) || 'the customer') + ' sees it on their page.');"),
  ("var sh = sheet('gcq-docs', '📄 What ' + (first(p.client) || 'the customer') + ' sees');",
   "var sh = sheet('gcq-docs', '📄 What ' + (" + G + ".who(p) || 'the customer') + ' sees');"),
  # selections
  ("'🎨 Customer choices — ' + (s(p.client).split(/\\s+/)[0] || s(p.name) || 'customer')",
   "'🎨 Customer choices — ' + (" + G + ".who(p) || s(p.name) || 'customer')"),
  ("confirm('Post your selections to ' + ((s((proj(pid) || {}).client).split(/\\s+/)[0]) || 'the customer') + '’s portal page?');",
   "confirm('Post your selections to ' + (" + G + ".who(proj(pid) || {}) || 'the customer') + '’s portal page?');"),
  # ✉️ E-mail <customer> buttons (customer card, field job screen, the desk job header by the PO)
  ("var mb = mailBtn('✉️ E-mail ' + s(cname).split(/\\s+/)[0]);",
   "var mb = mailBtn('✉️ E-mail ' + (" + G + ".who(s(cname)) || s(cname)));"),
  ("var b = mailBtn('✉️ E-mail ' + (job.client ? s(job.client).split(/\\s+/)[0] : 'the customer'));",
   "var b = mailBtn('✉️ E-mail ' + (" + G + ".who(job) || 'the customer'));"),
  ("b.textContent = '✉️ E-mail ' + (job.client ? String(job.client).split(/\\s+/)[0] : 'the customer');",
   "b.textContent = '✉️ E-mail ' + (" + G + ".who(job) || 'the customer');   /* patch GREETCO: \"✉️ E-mail Head Start\", never \"Head\" */"),
  # the job-message e-mail body
  ("  return '<p>Hi ' + esc(first(p.client)) + ',</p><p>' + lead + '</p>' +",
   "  return '<p>Hi ' + esc(" + G + ".hi(p)) + ',</p><p>' + lead + '</p>' +"),
  # the review ask text
  ("encodeURIComponent('Hi ' + (C.firstName(p.client) || 'there') + ', thank you for choosing GrayCo!",
   "encodeURIComponent('Hi ' + " + G + ".hi(p) + ', thank you for choosing GrayCo!"),
  # the estimate-ready e-mail
  ("var html = '<p>Hello' + (p.client ? ' ' + esc(String(p.client).split(/\\s+/)[0]) : '') + ',</p><p>Your estimate from GrayCo",
   "var html = '<p>Hello' + (p.client ? ' ' + esc(" + G + ".hi(p)) : '') + ',</p><p>Your estimate from GrayCo"),
  # the claim (insured) message draft
  ("name = s(p.client || c.insured).split(/\\s+/)[0] || 'there';",
   "name = " + G + ".hi(s(p.client) ? p : s(c.insured));   /* patch GREETCO */"),
  # the portal editor (what the customer sees, post / ask / add a job / e-mail about new papers)
  ("'<div class=\"pe-note\">' + esc(o.note || ('Shows in ' + (first(p.client) || 'the customer') + '’s portal.",
   "'<div class=\"pe-note\">' + esc(o.note || ('Shows in ' + (" + G + ".who(p) || 'the customer') + '’s portal."),
  ("'Turn sections of ' + esc(first(p.client) || 'the customer') + '’s portal on or off for this job.'",
   "'Turn sections of ' + esc(" + G + ".who(p) || 'the customer') + '’s portal on or off for this job.'"),
  ("<span>Ask ' + esc(first(p.client) || 'the customer') + ' a question</span>",
   "<span>Ask ' + esc(" + G + ".who(p) || 'the customer') + ' a question</span>"),
  ("➕ Add a job for ' + esc(first(p.client) || 'this customer') + '</button>",
   "➕ Add a job for ' + esc(" + G + ".who(p) || 'this customer') + '</button>"),
  ("✉️ E-mail ' + esc(first(p.client) || 'the customer') + ' about new papers in the portal",
   "✉️ E-mail ' + esc(" + G + ".who(p) || 'the customer') + ' about new papers in the portal"),
]
for a, b in E:
    n = src.count(a)
    assert n == 1, ('anchor count != 1', n, a[:90])
for a, b in E:
    src = src.replace(a, b)
# the portal editor's own "who" lines (3 of them: the same text in three functions)
W1 = "  var who = first(p.client) || 'the customer';\n"
W2 = "  var who = first(p.client) || 'the customer', h = '';\n"
assert src.count(W1) == 2, ('W1', src.count(W1))
assert src.count(W2) == 1, ('W2', src.count(W2))
src = src.replace(W1, "  var who = " + G + ".who(p) || 'the customer';   /* patch GREETCO */\n")
src = src.replace(W2, "  var who = " + G + ".who(p) || 'the customer', h = '';   /* patch GREETCO */\n")
open(path, 'w', encoding='utf-8').write(src)
print('patched', len(E) + 3, 'sites')
