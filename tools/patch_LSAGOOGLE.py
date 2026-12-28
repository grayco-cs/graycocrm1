#!/usr/bin/env python3
"""patch LSAGOOGLE (owner 12/28: "google should be giving us these phones"; "recording needs to be available to hear too").
Marketing > Connect: the row "Google LSA phone numbers" (tools/mktconn_connect.js, word for word). A Google recording plays in the CRM when Google
hands it over, else it opens in Google. The Google Local Services file fills in the number on a lead that is already there.
The old words about a developer token are gone (Google ended those tokens on 9 Sept 2026)."""
import os, sys
F = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
t = open(F, encoding='utf-8', newline='').read()
if 'patch LSAGOOGLE' in t: print('LSAGOOGLE: already patched'); sys.exit(0)
def sub(a, b):
    global t
    n = t.count(a)
    if n != 1: print('LSAGOOGLE: expected 1, found', n, 'of', a[:90]); sys.exit(1)
    t = t.replace(a, b)
# 1. the Connect page block = tools/mktconn_connect.js
B = open(os.path.join(R, 'tools/mktconn_connect.js'), encoding='utf-8', newline='').read().rstrip('\n')
H = '<script id="gc-patch-mktlink">'
if t.count(H) != 1 or not B.startswith(H) or not B.endswith('</script>'): print('LSAGOOGLE: the Connect block is not as expected'); sys.exit(1)
i = t.index(H); j = t.index('</script>', i) + 9
t = t[:i] + B + t[j:]
# 2. the recording box on a lead
sub("esc(recTidy(i.phone)) + '</a>' + (i.phoneFrom ?", "esc(recTidy(i.phone)) + '</a>' + (i.phoneExt ? ' ext. ' + esc(i.phoneExt) : '') + (i.phoneFrom ?")
sub("  if (i.google && i.google.url) acts += '<a href=", "  if (i.google && i.google.play) acts += '<button type=\"button\" data-rec-play=\"google\" style=\"' + REC_BTN + 'border:1px solid #1d4ed8;background:#1d4ed8;color:#fff\">▶ Play Google’s recording</button>';   /* patch LSAGOOGLE: Google hands it to the CRM */\n  else if (i.google && i.google.url) acts += '<a href=")
sub("the Google Ads API is not connected (Marketing → 📈 Ads hub), so Google\\'s LSA recording is only in the LSA app", "Google LSA is not connected (Marketing, Connect, Google LSA phone numbers), so Google\\'s recording is only in Google")
sub("if (inp && !s(inp.value) && o.info && o.info.phone && D.activeElement", "if (inp && !s(inp.value) && o.info && o.info.phone && !o.info.phoneExt && D.activeElement")
sub("    var rid = t.getAttribute('data-rec-play');\n", "    var rid = t.getAttribute('data-rec-play'), rk = rid === 'google' ? srv + ':google' : rid;\n")
sub("    if (REC_URL[rid]) { show(REC_URL[rid]); return; }", "    if (REC_URL[rk]) { show(REC_URL[rk]); return; }")
sub("      if (!o || !o.ok || !o.b64) { if (msg) msg.textContent = s(o && o.error) || 'Could not load the recording.'; return; }\n", "      if (!o || !o.ok || !o.b64) { if (msg) msg.textContent = s(o && o.error) || 'Could not load the recording.'; if (o && /^https:\\/\\//.test(s(o.google))) { t.outerHTML = '<a href=\"' + esc(o.google) + '\" target=\"_blank\" rel=\"noopener noreferrer\" data-rec-google style=\"' + REC_BTN + 'border:1px solid #1d4ed8;background:#fff;color:#1d4ed8\">🔗 Listen in Google ↗</a>'; } return; }\n")
sub("REC_URL[rid] = URL.createObjectURL(new Blob([u8], { type: s(o.mime) || 'audio/mpeg' })); show(REC_URL[rid]);", "REC_URL[rk] = URL.createObjectURL(new Blob([u8], { type: s(o.mime) || 'audio/mpeg' })); show(REC_URL[rk]);")
# 3. the Google Local Services file: fill the number on a lead that is already there without one
sub("    var have = {}; DATA.leads.forEach(function(l){ var d = s(l.phone).replace(/\\D/g, '').slice(-10); if (d) have[d] = 1; });\n    var add = []; rows.slice(1).forEach(function(r){ var ph = s(r[iP]).replace(/\\D/g, '').slice(-10); if (!ph && !s(r[iN])) return; if (ph && have[ph]) return; have[ph] = 1;\n",
"""    var telIn = function(l){ return s(l.phone) || s(l.contact && l.contact.phone); }, tel = function(v){ v = s(v).replace(/\\D/g, ''); return v.length > 11 ? v : v.slice(-10); };   /* patch LSAGOOGLE */
    var have = {}; DATA.leads.forEach(function(l){ var d = tel(telIn(l)); if (d) have[d] = 1; });
    /* the same call = Google's call time within 3 minutes, or the same name on the same day; only when exactly one lead and one line fit */
    var mins = function(v){ v = s(v); return /\\d:\\d\\d/.test(v) ? Date.parse(v.replace(/(\\d)([ap]m)\\b/i, '$1 $2')) : NaN; }, dayOf = function(v){ var d = new Date(/^\\d{4}-\\d\\d-\\d\\d$/.test(s(v)) ? s(v) + 'T12:00' : s(v)); return isNaN(d) ? '' : d.toDateString(); }, exOf = function(l){ return (l && l.leadExtra) || {}; };
    var open0 = DATA.leads.filter(function(l){ return l && !l.deleted && !l.archived && tel(telIn(l)).length < 7 && /google\\s*lsa|local\\s*services/i.test([l.source, l.leadSource, exOf(l).leadSource].join(' ')); });
    var fits = function(l, r){ if (tel(r[iP]).length < 10) return false; var a = Date.parse(s(exOf(l).lsaCallAt || exOf(l).receivedAt || l.receivedAt)), b = iD < 0 ? NaN : mins(r[iD]); if (isFinite(a) && isFinite(b) && Math.abs(a - b) <= 180000) return true;
      var n = low(r[iN]), d = iD < 0 ? '' : dayOf(r[iD]); return !!n && !/^google|unknown|caller/.test(n) && (n === low(l.name) || n === low(l.contact && l.contact.name)) && !!d && d === dayOf(exOf(l).lsaCallAt || exOf(l).receivedAt || l.receivedAt || l.createdAt || l.date); };
    var body = rows.slice(1).filter(function(r){ return !(tel(r[iP]) && have[tel(r[iP])]); }), fill = [], unsure = 0, taken = [];
    body.forEach(function(r){ var L = open0.filter(function(l){ return fits(l, r); }); if (!L.length) return; taken.push(r); if (L.length === 1 && body.filter(function(q){ return fits(L[0], q); }).length === 1) { fill.push([L[0], s(r[iP])]); have[tel(r[iP])] = 1; } else unsure++; });
    var hub = W._gcLeadsHub, putPh = function(l, ph){ l.contact = Object.assign({}, l.contact || {}, { phone: ph }); l.phone = ph; l.leadExtra = Object.assign({}, exOf(l), { lsaPhoneFrom: 'google' }); };
    var said = function(n){ return [n ? n + ' LSA leads added to Leads (source Google LSA).' : '', fill.length ? fill.length + (fill.length === 1 ? ' lead that had no number has it now.' : ' leads that had no number have it now.') : '', unsure ? unsure + ' could be more than one lead: check those by hand.' : ''].filter(Boolean).join(' '); };
    if (fill.length) { fill.forEach(function(x){ putPh(x[0], x[1]); }); if (hub && typeof hub.patchLead === 'function') fill.reduce(function(p, x){ return p.then(function(){ return hub.patchLead(x[0].id, function(l){ if (tel(telIn(l)).length < 7) putPh(l, x[1]); }); }); }, Promise.resolve()).catch(function(){ toast('Not saved. Try the file again.', true); });
      else if (typeof W._setLeads === 'function') W._setLeads(function(prev){ var n = arr(prev).map(function(l){ var x = fill.filter(function(y){ return l && y[0].id === l.id; })[0]; if (!x) return l; l = Object.assign({}, l, { updatedAt: nowIso(), rev: (+l.rev || 1) + 1 }); putPh(l, x[1]); return l; }); nST(function(){ try { if (W.idbSet) W.idbSet('leads', n); if (W._supaUpsert) W._supaUpsert('leads', n); } catch (e) {} }, 0); return n; }); }
    var add = []; rows.slice(1).forEach(function(r){ if (taken.indexOf(r) >= 0) return; var ph = tel(r[iP]); if (!ph && !s(r[iN])) return; if (ph && have[ph]) return; have[ph] = 1;
""")
sub("    if (!add.length) { toast('Nothing new in that file.'); return; }\n", "    if (!add.length) { var o0 = UI.root.querySelector('[data-gmt=\"lsa-out\"]'); if (o0) o0.textContent = said(0); toast(said(0) || 'Nothing new in that file.'); return; }\n")
sub("if (o) o.textContent = add.length + ' LSA leads added to Leads (source Google LSA).';", "if (o) o.textContent = said(add.length);")
# 4. the old developer-token words
a = "    if (plat === 'google') return '<ol class=\"gmt-muted\"><li>Google Ads → Tools → API Center:"
i = t.index(a); j = t.index("<li>In each campaign: Final URL suffix", i)
if t.count(a) != 1 or j - i > 2500: print('LSAGOOGLE: the Ads hub steps are not as expected'); sys.exit(1)
t = t[:i] + "    if (plat === 'google') return '<ol class=\"gmt-muted\"><li>The steps are on one page: <button type=\"button\" class=\"gmt-btn o\" data-a=\"go\" data-sec=\"connect\">Marketing, Connect</button> “Google LSA phone numbers”. The same sign-in gives the ad numbers here.</li>" + t[j:]
sub(": every GrayCo Ads account in one list, and Admin → API center (the developer token)'", ": every GrayCo Ads account in one list'")
sub("'The developer token comes later, with Claude'", "'Then connect it: Marketing, Connect, Google LSA phone numbers'")
sub("'<div class=\"gmt-warn\">Not set up on Netlify yet — the steps:</div>' + setup(p))", "'<div class=\"gmt-warn\">' + (p === 'google' ? 'Not set up yet:' : 'Not set up on Netlify yet — the steps:') + '</div>' + setup(p))")
open(F, 'w', encoding='utf-8', newline='').write(t); print('LSAGOOGLE: patched')
