#!/usr/bin/env python3
"""patch AWARDLIC (12/22) — a won job never puts an Electrical / HVAC / new-construction Plumbing sub on "Awarded" without the license, and says so.

  python3 tools/patch_AWARDLIC.py

LICAWARD (owner 12/15: "do not block people from accessing. Block them from awarding bid without license") stops the award on the server. Two gaps
on the CRM page (tools/awardsub_tail.js, the block that awards the picked subs when a job is won):
  1. a selected BID: the server refused, the page kept quiet — the PM saw a won job and never heard its electrician was not awarded;
  2. a sub picked in the ESTIMATE never went through the server's check: it was awarded without a license.
Now both wait: the job's PM is told once per job and sub (in the CRM), and the award goes through by itself on the first look after the
license is on file.
  3. a sub picked in the estimate of a job ALREADY won is awarded (or held, see 2) right away: the look ran before the page had drawn the new
pick, saw nothing and left it until the next status change.
A second run prints "already patched"."""
import os
H = os.path.dirname(os.path.abspath(__file__)); MARK = '/* patch AWARDLIC */'
EDITS = [
 ("function onceNote(p, k, title, body){\n", "function onceNote(p, k, title, body, kind){   " + MARK + "\n"),
 ("q.awardSubNotes[k] = nowIso(); }).then(function(ok){ if (ok) notifyPm(p, title, body); return ok; });\n}\n",
  "q.awardSubNotes[k] = nowIso(); }).then(function(ok){ if (ok) notifyPm(p, title, body, kind); return ok; });\n}\n"
  "/* patch AWARDLIC: a licensed trade with no license on file is not awarded — the PM is told once; the next look after the license is on file awards it */\n"
  "function licGap(rs, trade){   /* '' = fine · else the trade's name (the CRM's own license list; one of the sub's records holding it is enough) */\n"
  "  try { var T = W._gcTrades, V = W._gcTradesVocab || undefined; if (!T || !T.licMissing) return ''; var t = T.split([s(trade)]), m = [];\n"
  "    for (var i = 0; i < rs.length; i++) { m = T.licMissing(t, rs[i] || {}, undefined, V); if (!m.length) return ''; } return m.length ? T.licLabel(m, 'en', V) : ''; } catch (e) { return ''; }\n"
  "}\n"
  "function licNote(pid, key, who, what){ var p = proj(pid); return onceNote(p, 'lic:' + key, s(p && p.name) + ' won — ' + who + ' is NOT awarded: no license on file for ' + what, 'Get their state license (number + file) on their Subs record. The award goes through by itself once it is on file.', 'jobstatus').then(function(){ return null; }); }\n"),
 ("q.tradeSubs = T; } }).then(function(){ return x; });\n  }, function(e){ warn(e); return null; });\n",
  "q.tradeSubs = T; } }).then(function(){ return x; });\n  }, function(e){ warn(e); var lm = /No license on file for ([^.]+)\\./.exec(s(e && e.message)); return lm ? licNote(pid, a.source + ':' + a.id, s(a.company) || s(a.name) || 'the selected sub', lm[1]) : null; });   " + MARK + "\n"),
 ("      var sb = recById(c.subId); if (!sb) return;\n      steps.push(function(){\n",
  "      var sb = recById(c.subId); if (!sb) return;\n      var lg = licGap([sb, preferCrm(sb)], c.trade); if (lg) { steps.push(function(){ return licNote(pid, 'est:' + k + ':' + s(c.subId), s(sb.company) || s(sb.name) || 'the picked sub', lg); }); return; }   " + MARK + "\n      steps.push(function(){\n"),
]
MARK2 = '/* patch AWARDLIC-3 */'
EDITS2 = [
 ("    if (ok && isWon(proj(pid))) return sweep(pid);   /* picked after the win → awarded now */\n",
  "    if (ok && isWon(proj(pid))) return (function look(n){   /* picked after the win → awarded now, once the page has the pick */   " + MARK2 + "\n"
  "      var c = tradeSubs(proj(pid))[k]; if (n > 20 || s(c && c.subId) === s(sb && sb.id)) return sweep(pid);\n"
  "      return new Promise(function(r){ later(r, 300); }).then(function(){ return look(n + 1); }); })(0);\n"),
]
for f in ('../index.html', 'awardsub_tail.js'):
    f = os.path.join(H, f); t = open(f, encoding='utf-8', newline='').read(); n = os.path.basename(f)
    did = 0
    for mark, edits in ((MARK, EDITS), (MARK2, EDITS2)):
        if mark in t: continue
        for a, b in edits:
            assert t.count(a) == 1, (n, t.count(a), a[:90])
            t = t.replace(a, b)
        did = 1
    if not did: print('AWARDLIC already patched', n); continue
    open(f, 'w', encoding='utf-8', newline='').write(t); print('AWARDLIC patched', n)
