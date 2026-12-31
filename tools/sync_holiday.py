#!/usr/bin/env python3
"""The customer portal's holiday look comes from the website. Usage: python3 tools/sync_holiday.py <grayco-website folder>
Copies the calendar + colors (landing/holiday-head.mjs), holiday.js and holiday/*.js; leaves out what is only for the website: reading the
website's own settings, and the New Year sign-up greeting. A second run changes nothing."""
import re, sys
S = sys.argv[1].rstrip('/') + '/'
rd = lambda p: open(p, encoding='utf-8').read()
def wr(p, t): open(p, 'w', encoding='utf-8').write(t); print('wrote', p)
h = rd(S + 'landing/holiday-head.mjs'); a = h.index('String.raw`') + 11; head = h[a:h.rindex('`;')]
k = head.index("/* the home page reads the CRM's switches"); head = head[:k] + head[head.index('})(window,document);', k):]
assert 'fetch(' not in head
own = rd('portal-holiday.js'); own = own[:own.index('(function(w,d){if(w.GCHoliday)return;')]      # the portal's own first lines stay
wr('portal-holiday.js', own + head + '\n')
def one(t, a, b): assert t.count(a) == 1, (t.count(a), a[:70]); return t.replace(a, b)
# owner 12/31: "Don't over do the portal animations but I do want them for the themes": one short show a DAY, nothing again on the next opening,
# no sparks under buttons; a tap on an empty spot sends up one firework (portal-holiday.js, tap)
t = rd(S + 'holiday.js')
t = one(t, "try { was = sessionStorage.getItem('gc_hol_open') === key; } catch (e) {}", "try { was = localStorage.getItem('gc_hol_day') === key + G.ymd(new Date()) || sessionStorage.getItem('gc_hol_open') === 'quiet'; } catch (e) {}   /* portal: once a day; not over a paper to sign or a payment */")
t = one(t, "if (was) { played = true; if (!quiet && def.again) def.again(api); return; }", "if (was) { played = true; return; }")
t = one(t, "played = true; try { sessionStorage.setItem('gc_hol_open', key); } catch (e) {}", "played = true; try { localStorage.setItem('gc_hol_day', key + G.ymd(new Date())); } catch (e) {}")
t = one(t, "if (!def || !def.press || calm) return;", "if (true) return;   /* portal: no sparks under buttons */")
wr('holiday.js', t)
n = rd(S + 'holiday/newyear.js'); n, c = re.subn(r"  /\* December 31 and January 1: the New Year greeting.*?\n.*?gift\.js.*?\n", '', n); assert c == 1
n = one(n, "    banner: function(b, api){ if (", """    banner: function(b, api){
      /* portal: no big photo here, so the countdown and midnight start with the banner */
      if (!wired) { wired = true; calm = api.calm; G.nyTap = function(x, y){ if (!calm && !h.classList.contains('ny-show')) need(function(f){ f.tap(x, y); }); };
        d.addEventListener('focusin', function(e){ if (!typing(e.target)) return; used = true; count(0); if (FW) FW.back(true); if (endFall) endFall(); });
        d.addEventListener('pointerdown', function(e){ if (e.target && e.target.closest && e.target.closest(CTL)) used = true; }, true);
        d.addEventListener('visibilitychange', function(){ if (!d.hidden && !tmr) second(api); }); second(api); }
      if (""")
n = one(n, "if (!(s > 0 && s <= 30)) play(which(), mine, function(){ if (mine()) confetti(api); });", "if (!(s > 0 && s <= 30)) play(which() === 'jan1' ? 'jan1' : 'again', mine);   /* portal: two big shells; January 1 the year */")
wr('holiday/newyear.js', n)
t = rd(S + 'holiday/classic.js')
t = one(t, "n: 26, badge", "n: 14, badge"); t = one(t, "n: 22, badge", "n: 12, badge")   # half as many pieces
wr('holiday/classic.js', t)
wr('holiday/fireworks.js', rd(S + 'holiday/fireworks.js'))
