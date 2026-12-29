#!/usr/bin/env python3
"""patch MKTNUMS (owner 12/28: "all marketing should be sending our 585 number for during business hours and our 582 number for texting and
emergencies"). index.html and GrayCo_AdGenerator.html carry netlify/functions/_lib/mktphone.js word for word; index.html's copy of
_lib/soc-content.js is brought in line; the ready-made marketing texts of the page use the same wording; a marketing card on Approvals shows
the right numbers as soon as it is read. Idempotent: a second run says "already patched". Run it again after a change to either _lib file."""
import pathlib, re, sys
R = pathlib.Path(__file__).resolve().parent.parent
LIB = R / 'netlify/functions/_lib'
PN = (LIB / 'mktphone.js').read_text(encoding='utf-8').rstrip('\n') + '\n'
B, E = '/* MKTNUMS-BEGIN */\n', '/* MKTNUMS-END */\n'
def sync(t, where):
    if t.count(B) != 1 or t.count(E) != 1: sys.exit('MKTNUMS: markers in ' + where)
    i, j = t.index(B) + len(B), t.index(E); return t[:i] + PN + t[j:]

H = R / 'index.html'; t0 = t = H.read_text(encoding='utf-8')
if B not in t:
    a = '<script id="gc-patch-mkt">'
    if t.count(a) != 1: sys.exit('MKTNUMS: gc-patch-mkt')
    t = t.replace(a, '<script id="gc-patch-mktnums">\n' + B + E + '</script>\n' + a)
t = sync(t, 'index.html')

# the page's copy of soc-content.js (one line of it reads the page's own contract amount: kept)
S = (LIB / 'soc-content.js').read_text(encoding='utf-8').rstrip('\n')
i = t.index('/* GrayCo Social — the shared content and rules (patch SOC).'); j = t.index('\nvar SC = W.__gcSocContent, X = null', i); k = t.rindex('\n});\n', i, j) + 4
rev = re.compile(r'^    if \(pl\) \{ out\.plats\[pl\]\.leads\+\+; if \(won\).*$', re.M)
own = rev.search(t[i:k]).group(0)
if '_gcAcctContract' not in own or len(rev.findall(S)) != 1: sys.exit('MKTNUMS: the contract line')
t = t[:i] + rev.sub(lambda m: own, S) + t[k:]

SIGN = "' + window.__gcMktPhone.SIGN + '"
NORM = "' + window.__gcMktPhone.NORMAL + '"
EDITS = [
 # the page's copy of mkt-content.js: the same lines as the server's
 ("  var C = factory();\n  if (typeof module === 'object' && module && module.exports) module.exports = C;\n  if (root && typeof root === 'object' && typeof root.document !== 'undefined') root.__gcMktContent = C;\n})(typeof self !== 'undefined' ? self : this, function(){",
  "  var C = factory(root.__gcMktPhone);   /* patch MKTNUMS: the phone wording */\n  if (typeof module === 'object' && module && module.exports) module.exports = C;\n  if (root && typeof root === 'object' && typeof root.document !== 'undefined') root.__gcMktContent = C;\n})(typeof self !== 'undefined' ? self : this, function(PN){"),
 ("  ph.forEach(function(p){ if (p.replace(/\\D/g, '').slice(-10) !== '9015850944') out.push({ k: 'phone', l: 'Shows a phone number that is not GrayCo’s (' + p + ').' }); });",
  "  ph.forEach(function(p){ if (['9015850944', '9015828255'].indexOf(p.replace(/\\D/g, '').slice(-10)) < 0) out.push({ k: 'phone', l: 'Shows a phone number that is not GrayCo’s (' + p + ').' }); });"),
 ("""<br><a href="tel:' + BRAND.tel + '" style="color:' + BRAND.navy + ';font-weight:bold;text-decoration:none">' + BRAND.phone + '</a> · <a""",
  """<br>Office <a href="tel:' + BRAND.tel + '" style="color:' + BRAND.navy + ';font-weight:bold;text-decoration:none">' + BRAND.phone + '</a> · Text or emergency <a href="tel:' + PN.ANY_TEL + '" style="color:' + BRAND.navy + ';font-weight:bold;text-decoration:none">' + PN.ANY + '</a> · <a"""),
 ("esc(BRAND.name) + ' · ' + esc(BRAND.address) + ' · ' + esc(BRAND.phone) + '<br>'", "esc(BRAND.name) + ' · ' + esc(BRAND.address) + ' · ' + esc(PN.SIGN) + '<br>'"),
 ("P('If water gets in, call us right away, day or night, at (901) 582-8255 — GrayCo does emergency water mitigation and the full repair, and we meet", "P(PN.EMERG + ' If water gets in, GrayCo does emergency water mitigation and the full repair, and we meet"),
 ("know where your main water shut-off is. Water in the house? We answer 24/7: (901) 582-8255' }", "know where your main water shut-off is. ' + PN.EMERG }"),
 ("Local, licensed and insured — call ' + BRAND.phone + ' for a free estimate.'", "Local, licensed and insured. Estimates are free. ' + jobPhone(k, true)"),
 ("Free estimates: ' + BRAND.phone + '\\n\\n' + BRAND.hashtags;", "Estimates are free. ' + jobPhone(k) + '\\n\\n' + BRAND.hashtags;"),
 ("\nfunction jobCaption(job, style){", "\nfunction jobPhone(k, short){ return k === 'Insurance' ? (short ? PN.EMERG_S : PN.EMERG) : (short ? PN.NORMAL_S : PN.NORMAL); }\nfunction jobCaption(job, style){"),
 # the caption writer: told the wording, and put right after it answers
 ("(phone (901) 585-0944, licensed TN #85034 BCB,", "(office (901) 585-0944 in business hours; texts and emergencies (901) 582-8255, day or night; licensed TN #85034 BCB,"),
 ("end with the phone (901) 585-0944 and 3–5 local hashtags.", "end with this phone line, word for word: \"" + NORM + "\" and 3–5 local hashtags."),
 ("f.caption = C.scrub(t.replace(/^[\"“]|[\"”]$/g, ''), f.jobAddresses);", "f.caption = C.scrub(window.__gcMktPhone.fixPost({ caption: t.replace(/^[\"“]|[\"”]$/g, '') }).caption, f.jobAddresses);"),
 ("free roof inspections with photos. Call ' + B.phone + ' or book: '", "free roof inspections with photos. ' + window.__gcMktPhone.EMERG + ' Or book: '"),
 # pictures, prints, video
 ("g.fillText(B.phone + ' · grayco-cs.com · Licensed TN · AR · MS', 180, 722);", "g.fillText(window.__gcMktPhone.SIGN + ' · grayco-cs.com', 180, 722);"),
 ("'<p class=\"s\">' + esc(B.name) + ' · ' + esc(B.phone) + '<br>'", "'<p class=\"s\">' + esc(B.name) + '<br>' + esc(window.__gcMktPhone.SIGN) + '<br>'"),
 ("esc(fc.phone) + '</div>' + (fc.name ? '<div style=\"font-size:13px\" data-fly=\"hanger-name\">", "esc(fc.phone) + '</div><div style=\"font-size:12px;font-weight:bold\">' + (fc.phone === B.phone ? 'Office, business hours<br>Text or emergency ' + window.__gcMktPhone.ANY : esc(window.__gcMktPhone.SIGN)) + '</div>' + (fc.name ? '<div style=\"font-size:13px\" data-fly=\"hanger-name\">"),
 ("esc(f.phone) + '</span><br>' + esc(f.pm) + ' · GrayCo<br>", "esc(f.phone) + '</span><br>' + esc(f.pm) + ' · GrayCo<br><b class=\"small\">" + SIGN + "</b><br>"),
 ("middle, phone (901) 585-0944 as big as it fits,", "middle, " + SIGN + " as big as it fits,"),
 ("esc(B.address) + ', ' + esc(B.phone) + ', ' + esc(B.licenses) + '.</div>", "esc(B.address) + ', ' + esc(window.__gcMktPhone.SIGN) + ', ' + esc(B.licenses) + '.</div>"),
 ("on projects over $1,000 · (901) 585-0944</text>", "on projects over $1,000</text><text x=\"' + tx + '\" y=\"' + H2 * 0.9 + '\" font-size=\"' + small * 0.8 + '\" font-weight=\"700\" fill=\"#0F1D2F\" text-anchor=\"' + anchor + '\">" + SIGN + "</text>"),
 ("' + (qy + S + H2 * 0.14) + '\" font-size=\"' + small + '\" font-weight=\"700\" fill=\"#0F1D2F\" text-anchor=\"middle\">GrayCo Construction · (901) 585-0944</text>'", "' + (qy + S + H2 * 0.14) + '\" font-size=\"' + small * 0.8 + '\" font-weight=\"700\" fill=\"#0F1D2F\" text-anchor=\"middle\">" + SIGN + "</text>'"),
 ("g.fillText('(901) 585-0944', 360, 670); g.fillStyle = '#c9d4e3'; g.font = '28px Arial'; g.fillText('grayco-cs.com', 360, 720);", "g.fillText('Office ' + window.__gcMktPhone.OFFICE, 360, 670); g.fillText('Text or emergency ' + window.__gcMktPhone.ANY, 360, 724); g.fillStyle = '#c9d4e3'; g.font = '28px Arial'; g.fillText('grayco-cs.com', 360, 776);"),
 # the ready-made texts
 ("  var body = 'Hi,\\n\\n' + t.body + '\\n\\nThank you,\\n' + (me ? me + '\\n' : '') + 'GrayCo Construction Services, LLC · (901) 585-0944';", "  var body = 'Hi,\\n\\n' + t.body + '\\n\\nThank you,\\n' + (me ? me + '\\n' : '') + 'GrayCo Construction Services, LLC · " + SIGN + "';"),
 ("return { ADS: ADS, CATS: CATS, PLAN: PLAN, YEAR: YEAR, COACH: COACH, DECKS: DECKS, FAQ: FAQ };", "ADS = ADS.map(window.__gcMktPhone.fixCopy);   /* patch MKTNUMS: both numbers, the emergency line first for water, fire and storm */\nFAQ = FAQ.map(function(r){ return [r[0], r[1], window.__gcMktPhone.fix(r[2], { emerg: /^(water|mold|hail)/.test(r[0]) })]; });\nreturn { ADS: ADS, CATS: CATS, PLAN: PLAN, YEAR: YEAR, COACH: COACH, DECKS: DECKS, FAQ: FAQ };"),
 ("var CLOSE = ['Thank you', ['GrayCo Construction Services', ADDR, PH + ' · ' + WEB,", "var CLOSE = ['Thank you', ['GrayCo Construction Services', ADDR, window.__gcMktPhone.SIGN, WEB,"),
 ("' · RSVP: ' + link + ' · Questions: (901) 585-0944'", "' · RSVP: ' + link + '. Questions? " + NORM + "'") if False else ("RSVP: ' + link + ' · Questions: (901) 585-0944')", "RSVP: ' + link + '\\nQuestions? ' + window.__gcMktPhone.NORMAL)"),
 ("esc(B.name) + ' · ' + esc(B.address) + ' · (901) 585-0944</p>'); };", "esc(B.name) + ' · ' + esc(B.address) + ' · " + SIGN + "</p>'); };"),
 ("caption: y.e + '\\n\\nGrayCo Construction · (901) 585-0944\\n' + B.hashtags", "caption: y.e + '\\n\\n' + (window.__gcMktPhone.subjectOf(y.t + '. ' + y.e) ? window.__gcMktPhone.EMERG : window.__gcMktPhone.NORMAL) + '\\n' + B.hashtags"),
 ("'5-year warranty on roofing and insurance work. ' : '') + 'Free estimates: (901) 585-0944.';", "'5-year warranty on roofing and insurance work. ' : '') + 'Estimates are free. ' + (k === 'Insurance / storm' ? window.__gcMktPhone.EMERG : window.__gcMktPhone.NORMAL);"),
 ("<div class=\"ft\">GrayCo Construction Services · ' + window._gcCompanyAddress() + ' · (901) 585-0944</div></section>'", "<div class=\"ft\">GrayCo Construction Services · ' + window._gcCompanyAddress() + ' · " + SIGN + "</div></section>'"),
 ("{{me}}\\nGrayCo Construction Services · (901) 585-0944' },", "{{me}}\\nGrayCo Construction Services · " + SIGN + "' },"),
 ("Worth a quick call?\\n\\n{{me}} · (901) 585-0944' },", "Worth a quick call?\\n\\n{{me}} · " + SIGN + "' },"),
 ("Thank you,\\n{{me}} · (901) 585-0944' }", "Thank you,\\n{{me}} · " + SIGN + "' }"),
 ("' · (901) 585-0944 · Licensed TN general contractor #85034 BCB';", "' · " + SIGN + " · Licensed TN general contractor #85034 BCB';"),
 ("through [Date]. Call (901) 585-0944 to book. Reply STOP", "through [Date]. To book, call our office at (901) 585-0944 during business hours or reply to this text. Reply STOP"),
 ("placeholder=\"Questions? Call 901-585-0944\"", "placeholder=\"Questions? Text (901) 582-8255 any time\""),
 # texting photos goes to the text number (the phone script)
 ("text photos of the damage or the project to the GrayCo number, (901) 585-0944.'", "text photos of the damage or the project to (901) 582-8255.'"),
 ("Please text photos to the GrayCo number, (901) 585-0944. Thank you for calling", "Please text photos to (901) 582-8255. Thank you for calling"),
 # Approvals: a marketing card reads right from the first look (the server puts the stored card right too: _lib/mkt.js numbersSweep)
 ("  return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object' && x.id != null; }) : null;\n}\nvar RANK = {", "  return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object' && x.id != null; }).map(function(x){ try{ return window.__gcMktPhone ? window.__gcMktPhone.fixCard(x) : x; }catch(e){ return x; } }) : null;   /* patch MKTNUMS */\n}\nvar RANK = {"),
]
for a, b in EDITS:
    if t.count(b) == 1 and (a not in b): continue
    if a in b and b in t: continue
    if t.count(a) != 1: sys.exit('MKTNUMS: %d of %s' % (t.count(a), a[:110]))
    t = t.replace(a, b)
if t != t0: H.write_text(t, encoding='utf-8')
print('index.html ' + ('patched' if t != t0 else 'already patched'))
G = R / 'GrayCo_AdGenerator.html'; g0 = G.read_text(encoding='utf-8'); g = sync(g0, 'GrayCo_AdGenerator.html')
if g != g0: G.write_text(g, encoding='utf-8')
print('GrayCo_AdGenerator.html ' + ('patched' if g != g0 else 'already patched'))
