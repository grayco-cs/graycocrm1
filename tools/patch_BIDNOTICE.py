#!/usr/bin/env python3
"""patch BIDNOTICE (owner 12/14: "a notice to bidders e-mail for each job and for the entire portal … and mass e-mail at once";
"BCC all portal subs — couldn't get the list"). Idempotent: a second run prints "already patched".

  index.html            loads /bidnotice-ui.js (📣 Notice to bidders in 🏗 Bid portal → 📂 Manage, 📣 Notice to all bidders on the
                        bid portal bar — Admins only, the server decides)
  subportal/index.html  loads /bidnotice-ui.js before the app (a plain script — the bid app is NOT rebuilt): staff job page button,
                        the subs' 📣 Notices on a job, the news banner on the jobs list
  netlify.toml          bids.grayco-cs.com/bidnotice-ui.js → the site root file; the hourly bid-notice-scheduled run
  subportal-app/src/App.jsx  a <div data-bn-job> mark on the job page (SOURCE only — it is in the bundle the next time the bid app is
                        built; until then bidnotice-ui.js finds the job from the page's own calls)
"""
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
changed = []

def edit(rel, fn):
    p = os.path.join(ROOT, rel)
    src = open(p, encoding='utf-8').read()
    out = fn(src)
    if out != src:
        open(p, 'w', encoding='utf-8').write(out)
        changed.append(rel)

def after_line(src, anchor, add, mark):
    if mark in src:
        return src
    assert src.count(anchor) == 1, 'BIDNOTICE anchor %r: %d' % (anchor[:60], src.count(anchor))
    i = src.index(anchor)
    j = src.index('\n', i)
    return src[:j + 1] + add + '\n' + src[j + 1:]

# 1. the CRM
edit('index.html', lambda s: after_line(s, '<script src="leadnudge.js" defer></script>',
     '<script src="bidnotice-ui.js" defer></script>   <!-- patch BIDNOTICE: 📣 Notice to bidders (a job) / to all bidders (Admins) — netlify/functions/bid-notice.js -->',
     'src="bidnotice-ui.js"'))

# 2. the bid site (before the app's module script, so it sees the page's own calls)
def bids(s):
    mark = 'src="/bidnotice-ui.js"'
    if mark in s:
        return s
    anchor = '<!-- LEGAL2-patch -->'
    assert s.count(anchor) == 1, 'BIDNOTICE subportal anchor: %d' % s.count(anchor)
    return s.replace(anchor, anchor + '\n    <script src="/bidnotice-ui.js"></script><!-- patch BIDNOTICE: 📣 notices to bidders (staff send · subs see theirs · news banner) -->', 1)
edit('subportal/index.html', bids)

# 3. netlify.toml
def toml(s):
    if 'bids.grayco-cs.com/bidnotice-ui.js' not in s:
        anchor = '[[redirects]]\n  from = "https://bids.grayco-cs.com/planmeasure-core.js"'
        assert s.count(anchor) == 1, 'BIDNOTICE toml redirect anchor: %d' % s.count(anchor)
        s = s.replace(anchor, '# patch BIDNOTICE: the 📣 notice-to-bidders page script, served from the site root on the bid site too\n[[redirects]]\n  from = "https://bids.grayco-cs.com/bidnotice-ui.js"\n  to = "/bidnotice-ui.js"\n  status = 200\n  force = true\n\n' + anchor, 1)
    if '[functions."bid-notice-scheduled"]' not in s:
        anchor = '[functions."sub-notify-scheduled"]\n  schedule = "2 * * * *"\n'
        assert s.count(anchor) == 1, 'BIDNOTICE toml schedule anchor: %d' % s.count(anchor)
        s = s.replace(anchor, anchor + '\n# patch BIDNOTICE: 📣 notices to bidders — finishes a send whose page was closed, and sends quiet-hours notices at 7 AM (only notices a person pressed Send on)\n[functions."bid-notice-scheduled"]\n  schedule = "9 * * * *"\n', 1)
    return s
edit('netlify.toml', toml)

# 4. the bid app's source: the job page mark (built into the bundle next time the bid app is built)
def app(s):
    mark = 'data-bn-job={job.id}'
    if mark in s:
        return s
    anchor = "      {user.role === 'sub' && <BnSubBanner job={job} lang={t === T.es ? 'es' : 'en'} showToast={showToast} />}"
    assert s.count(anchor) == 1, 'BIDNOTICE App.jsx anchor: %d' % s.count(anchor)
    return s.replace(anchor, "      <div data-bn-job={job.id} />   {/* patch BIDNOTICE: 📣 notices / Notice to bidders mount (bidnotice-ui.js) */}\n" + anchor, 1)
edit('subportal-app/src/App.jsx', app)

print('patched: ' + ', '.join(changed) if changed else 'already patched')
