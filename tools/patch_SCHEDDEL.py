#!/usr/bin/env python3
"""Idempotent patch SCHEDDEL: Schedule -> "🗑 Delete This Job from Schedule" acts on the JOB, and archives (never purges).

The bug (through r269): the button's handler read `_p.id` / `_p.name`, but `_p` is not declared in that handler (it was copied from
"✅ Complete & Invoice", which declares its own). There it resolves to a regular expression of the spreadsheet library in the same
bundle, so `_p.id` was undefined: the button counted and removed every schedule row WITHOUT a job (lead visits, meetings,
personal items) and tomb-stoned them, which purged them from the cloud for everyone. The job's own rows were never touched.
Now:
  * the job is the one picked in the Schedule's job filter ("Showing: <job> only"), else the job of the open schedule item; with
    neither, it says "Pick the job first" and changes nothing;
  * it still asks first, naming the job and the count;
  * the job's rows are ARCHIVED like the rest of the CRM's schedule archive (deleted + archived, archivedBy / archivedAt /
    archiveWhy, updatedAt): kept, off the schedule, never tomb-stoned. Rows of other jobs and rows without a job are untouched;
  * the Schedule's list and its month counts leave archived rows out (they were still listed, also those the schedule import
    archives as "not in the newer schedule"); the rows stay in the data and the cloud.
Test: tools/tests/test_SCHEDDEL.mjs.  Usage: python3 tools/patch_SCHEDDEL.py [index.html]
"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
PATH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(HERE), 'index.html')
MARK = '/* patch SCHEDDEL */'
OLD = ('onClick:()=>{const _cnt=la.filter(X=>X.pid===_p.id).length;if(_cnt===0){se("No schedule entries for this job.");return;}'
       'if(!window.confirm("Delete ALL "+_cnt+" schedule entries for "+(_p.name||"this job")+"?  This cannot be undone."))return;'
       'const _dead=la.filter(X=>X.pid===_p.id);(_dead||[]).forEach(function(it){try{if(window._gcTombstone&&it&&it.id)window._gcTombstone("schedule",it.id);}catch(_te){}});'
       'rn(X=>X.filter(de=>de.pid!==_p.id));se("\U0001F5D1 Removed "+_cnt+" schedule items for "+(_p.name||"this job"));}')
NEW = ('onClick:()=>{' + MARK + 'const _jp=Wt.find(function(p){return p&&p.id===(_pidF||(H&&H.pid))});'
       'if(!_jp){se("Pick the job first (tap its name above), then \U0001F5D1 Delete This Job from Schedule.");return;}'
       'const _live=function(X){return !!X&&X.pid===_jp.id&&X.deleted!==true&&X.archived!==true};const _cnt=la.filter(_live).length;'
       'if(_cnt===0){se("No schedule entries for this job.");return;}'
       'if(!window.confirm("Delete ALL "+_cnt+" schedule entries for "+(_jp.name||"this job")+"?  They are archived: kept, off the schedule."))return;'
       'const _at=new Date().toISOString();let _by="";try{const _u=(typeof window._gcMeUser==="function"&&window._gcMeUser())||{};_by=_u.name||_u.email||""}catch(_e){}'
       'rn(X=>X.map(de=>_live(de)?Object.assign({},de,{deleted:!0,archived:!0,archivedBy:_by||"CRM",archivedAt:_at,archiveWhy:"\U0001F5D1 Delete This Job from Schedule",updatedAt:_at}):de));'
       'se("\U0001F5D1 Removed "+_cnt+" schedule items for "+(_jp.name||"this job")+" (archived)");}')

# the Schedule's list and its month counts leave archived rows out (kept in the data; they were still listed)
LIST = [('M=xt.filter(F=>{if(!F.date)return!1;if(_pidF&&F.pid!==_pidF)return!1;',
         'M=xt.filter(F=>{if(!F.date)return!1;if(F.deleted===true||F.archived===true)return!1;/*SCHEDDEL*/if(_pidF&&F.pid!==_pidF)return!1;'),
        ('var _fx=xt.filter(function(_r){if(!_r||!_r.date)return false;',
         'var _fx=xt.filter(function(_r){if(!_r||!_r.date)return false;if(_r.deleted===true||_r.archived===true)return false;/*SCHEDDEL*/')]

s = open(PATH, encoding='utf-8').read()
if s.count(MARK) == 1 and (NEW in s or 'patch NOPOPUPS' in s) and all(   # NOPOPUPS turned its question into the CRM's own sheet
   s.count(n) == 1 for o, n in LIST):
    print('SCHEDDEL: already patched'); sys.exit(0)
t = s
if not (t.count(MARK) == 1 and (NEW in t or 'patch NOPOPUPS' in t)):
    if t.count(MARK) or t.count(OLD) != 1:
        print('SCHEDDEL: anchor not found exactly once - nothing changed (found %d)' % t.count(OLD)); sys.exit(1)
    t = t.replace(OLD, NEW)
for o, n in LIST:
    if t.count(n) == 1: continue
    if t.count(o) != 1:
        print('SCHEDDEL: list anchor not found exactly once - nothing changed'); sys.exit(1)
    t = t.replace(o, n)
open(PATH, 'w', encoding='utf-8').write(t)
print('SCHEDDEL: patched')
