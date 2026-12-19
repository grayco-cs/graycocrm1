#!/usr/bin/env python3
"""patch PAYBIWEEKLY — the last weekly spots after payroll went every 2 weeks (owner 12/14), and the W-2 rule (owner 12/18):
W-2 employees are ALWAYS paid every 2 weeks (ADP); weekly pay is for 1099 contractors only (by worker type, never a name).
  · payroll profiles: "How often paid" offers weekly only to a 1099; an old W-2 record set to weekly is saved as every 2 weeks and the
    admins get a one-time notice with the count (payreview-ui.js); the Employees list shows the real frequency
  · Pay structures screen + the Team editor: weekly is 1099-only; the company default is every 2 weeks
  · ADP hand-off: no "every week" choice (the ADP file is W-2 only, every 2 weeks)
  · the contract salary (the page copy of netlify/functions/_lib/payplan.js): a 14-day check is 1/26 of the year even when the contract
    says weekly (it paid half); the PM pay check expects salary by the run's own length; the 8-week money view steps every 2 weeks
  · words: Run Payroll / Enter by hand / the PM commission card / the handbook pay schedule say every 2 weeks
Also edits tools/pmpaycheck_tail.js and tools/adppay_block.js (their word-for-word copies).
Idempotent: asserts each anchor once, marker __GC_PAYBIWEEKLY__, prints "already patched" on a rerun (the payplan copy is refreshed).
Usage: python3 tools/patch_PAYBIWEEKLY.py [index.html]"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(path, encoding='utf-8').read()
orig = src

# 0 · the page copy of the pay-plan rules = netlify/functions/_lib/payplan.js word for word (refreshed on every run)
LIB = open(os.path.join(ROOT, 'netlify', 'functions', '_lib', 'payplan.js'), encoding='utf-8').read().rstrip('\n')
OPEN = '<script id="gc-patch-payplan">\n'
assert src.count(OPEN) == 1, 'payplan block not found once'
a = src.index(OPEN) + len(OPEN); b = src.index('\n</script>', a)
src = src[:a] + LIB + src[b:]

MARK = '__GC_PAYBIWEEKLY__'
if MARK in src:
    if src != orig: open(path, 'w', encoding='utf-8').write(src)
    print('already patched'); sys.exit(0)

def once(a, b, text=None):
    global src
    t = src if text is None else text
    n = t.count(a)
    assert n == 1, 'anchor found %d times: %r' % (n, a[:100])
    t = t.replace(a, b)
    if text is None: src = t
    return t
def every(a, b, want):
    global src
    n = src.count(a)
    assert n == want, 'anchor found %d times (want %d): %r' % (n, want, a[:100])
    src = src.replace(a, b)

# 1 · payroll profiles: W-2 records set to weekly → every 2 weeks, counted for the admins' one-time notice
once("""      /* patch PMG: no salary is forced by a person's name""",
     """      /* __GC_PAYBIWEEKLY__ (owner 12/18): W-2 employees are ALWAYS every 2 weeks — weekly is for 1099 contractors only (worker type) */
      try{ var _pbC=window._gcPayReviewCore, _pbWas=String(p.period||p.frequency||'').toLowerCase();
        if(_pbC && _pbWas==='weekly' && !_pbC.is1099(p)){ window.__gcPbwFixed=(window.__gcPbwFixed||0)+1; } }catch(_pbE){}   /* counted only: every screen reads a W-2 as every 2 weeks (payFreqOf); the next payroll-profile save stores it that way (no extra write) */
      /* patch PMG: no salary is forced by a person's name""")
once("""  if(_migChanged || _pdRemoved || _tfIds || _w4changed){ try{ await put(K_PROF, list); }catch(_pe){} }""",
     """  try{ if(window.__gcPbwFixed && window._gcPayReview) window._gcPayReview.noteFixed(window.__gcPbwFixed); window.__gcPbwFixed=0; }catch(_pbN){}   /* PAYBIWEEKLY: the admins' one-time notice */
  if(_migChanged || _pdRemoved || _tfIds || _w4changed){ try{ await put(K_PROF, list); }catch(_pe){} }""")

# 2 · the profile card: weekly only for a 1099; the choices follow the pay type; a save never keeps a W-2 weekly
once("""+Object.keys(P.PERIODS).map(function(v){ return '<option value="'+v+'"'+(p.period===v?' selected':'')+'>'+P.PERIOD_LABEL[v]+'</option>'; }).join('')+'</select>')""",
     """+((window._gcPayReview&&window._gcPayReview.freqOptionsHtml)?window._gcPayReview.freqOptionsHtml(p):Object.keys(P.PERIODS).map(function(v){ return '<option value="'+v+'"'+(p.period===v?' selected':'')+'>'+P.PERIOD_LABEL[v]+'</option>'; }).join(''))+'</select>')   /* PAYBIWEEKLY: weekly = 1099 only */""")
once("""  wireDed(body,p);
  if(window.__GC_W4UPLOAD__) window.__GC_W4UPLOAD__.wire(body,p);""",
     """  wireDed(body,p);
  try{ if(window._gcPayReview && window._gcPayReview.wireFreq) window._gcPayReview.wireFreq(body); }catch(_pbW){}   /* PAYBIWEEKLY */
  if(window.__GC_W4UPLOAD__) window.__GC_W4UPLOAD__.wire(body,p);""")
once("""    p.otherDeductions=readDed(body);""",
     """    p.otherDeductions=readDed(body);
    try{ if(window._gcPayReview) window._gcPayReview.fixFreq(p); }catch(_pbF){}   /* PAYBIWEEKLY: a W-2 is paid every 2 weeks */""")
once("""esc(P.PERIOD_LABEL[p.period]||p.period||'—')""",
     """esc((window._gcPayReview&&window._gcPayReview.freqLabel)?window._gcPayReview.freqLabel(p):(P.PERIOD_LABEL[p.period]||p.period||'—'))""")
once("""  body.innerHTML='<div style="'+CSS.card+'padding:0;overflow:hidden;">'""",
     """  body.innerHTML=((window._gcPayReview&&window._gcPayReview.w2NoticeHtml)?window._gcPayReview.w2NoticeHtml():'')   /* PAYBIWEEKLY: the one-time notice (admins) */
    +'<div style="'+CSS.card+'padding:0;overflow:hidden;">'""")

# 3 · Pay structures screen: weekly is 1099-only; the default is every 2 weeks
once("""        +'<option value="weekly"'+(f.frequency==='weekly'?' selected':'')+'>Every week</option>'""",
     """        +'<option value="weekly"'+(f.frequency==='weekly'?' selected':'')+(f.w2?' disabled':'')+'>Every week'+(f.w2?' — 1099 only':'')+'</option>'   /* PAYBIWEEKLY */""")
once("""  if(!PERIODS[f]) f='weekly';""", """  if(!PERIODS[f]) f='biweekly';   /* PAYBIWEEKLY: the company pays every 2 weeks */""")
once("""      await window._gcSetPayFrequency(nm, this.value);
      ov.querySelector('#_prMsg').textContent=nm+' is now '+window._gcPayFrequency(nm).words+'.';""",
     """      var _pbOk=await window._gcSetPayFrequency(nm, this.value);
      ov.querySelector('#_prMsg').textContent=(_pbOk===false && this.value==='weekly') ? (nm+' is a W-2 employee — paid every 2 weeks. Weekly is for 1099 contractors only.') : (nm+' is now '+window._gcPayFrequency(nm).words+'.');   /* PAYBIWEEKLY */""")

# 4 · the Team editor (built screen): weekly is 1099-only — set on the payroll profile
every('''e.jsx("option",{value:"weekly",children:"Weekly"})''', '''e.jsx("option",{value:"weekly",disabled:!0,children:"Weekly — 1099 only (set on the payroll profile)"})''', 3)
once('''ye.payFreq==="weekly"?"Weekly"''', '''ye.payFreq==="weekly"?"Weekly (1099 only — W-2 is every 2 weeks)"''')

# 5 · ADP hand-off: every 2 weeks only (the file is W-2 only)
ADP = [("""<option value="weekly"' + (cfg.freq === 'weekly' ? ' selected' : '') + '>Every week</option>""", ""),
       ("""  c.freq = a.freq === 'weekly' ? 'weekly' : 'biweekly';""", """  c.freq = 'biweekly';   /* PAYBIWEEKLY (owner 12/18): W-2 payroll is every 2 weeks — no weekly ADP file */"""),
       ("""      cfg.freq = body.querySelector('#_adpFreq').value === 'weekly' ? 'weekly' : 'biweekly';""", """      cfg.freq = 'biweekly';   /* PAYBIWEEKLY */""")]
for x, y in ADP: once(x, y)

# 6 · the PM pay check: the expected salary follows the run's own length (14 days = 1/26)
PMP = ("""      var per = PERIODS[low((lines[0] && lines[0].period) || p.period) || 'weekly'] || 52;""",
       """      var _rp = 0; runs.forEach(function(x){ if(x.d !== d || _rp) return; var a = ymd(x.r.from), b = ymd(x.r.to); if(a && b && b >= a){ var n = Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1; _rp = n >= 6 && n <= 8 ? 52 : n >= 13 && n <= 15 ? 26 : 0; } });   /* PAYBIWEEKLY: the run's own length first */
      var per = _rp || PERIODS[low((lines[0] && lines[0].period) || p.period) || 'biweekly'] || 26;""")
once(*PMP)

# 7 · Next 8 weeks (money view): payroll estimate every 2 weeks for W-2; weekly only for a 1099
once("""    var pt=low(p.payType); var per=low(p.period)||'weekly';
    var ppy = per==='weekly'?52 : per==='semimonthly'?24 : per==='monthly'?12 : 26;""",
     """    var pt=low(p.payType); var per=(window._gcPayReviewCore?window._gcPayReviewCore.payFreqOf(p):'biweekly');   /* PAYBIWEEKLY: W-2 every 2 weeks; weekly only for a 1099 */
    var ppy = per==='weekly'?52 : 26;""")

# 8 · words
once("""salary follows the run’s length (a week = 1/52)""", """salary follows the run’s length (every 2 weeks = 1/26)""")
once("""||'Payroll is every week, paid Friday')""", """||'Payroll is every 2 weeks')""")
once("""Payroll is every week, paid Friday.</div>'""", """Payroll is every 2 weeks (W-2).</div>'""")
once("""Pick the week, add a line for each person paid and type what was paid. Payroll is every week, paid Friday. '""",
     """Pick the period, add a line for each person paid and type what was paid. Payroll is every 2 weeks (W-2). '""")
once("""= paid weekly</span><span>'+money(seg.salary/52)+'/wk</span></div>';""", """= paid every 2 weeks</span><span>'+money(seg.salary/26)+' a check</span></div>';   /* PAYBIWEEKLY */""")
once("""Payroll runs <b>every week</b>. Hours, mileage and expenses for the week are reviewed and <b>approved on Thursday</b>, and pay is deposited <b>on Friday</b>""",
     """Payroll runs <b>every 2 weeks</b> (ADP direct deposit). Hours, mileage and expenses for the two work weeks are reviewed and <b>approved on Thursday</b>, and pay is deposited <b>on Friday</b>""")
once("""  var end = runWeekEnd(r), from = ymd(r && r.from) || (end ? addDays(end,-6) : '');""",
     """  var end = runWeekEnd(r), from = ymd(r && r.from) || (end ? addDays(end,-13) : '');   /* PAYBIWEEKLY: a period is 14 days */""")

open(path, 'w', encoding='utf-8').write(src)

# the word-for-word copies
def patch_copy(name, pairs):
    p = os.path.join(HERE, name)
    t = open(p, encoding='utf-8').read()
    for x, y in pairs:
        if y and y in t: continue
        if x not in t and not y: continue
        t = once(x, y, t)
    open(p, 'w', encoding='utf-8').write(t)
patch_copy('pmpaycheck_tail.js', [PMP])
patch_copy('adppay_block.js', ADP)
print('patched PAYBIWEEKLY')
