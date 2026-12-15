#!/usr/bin/env python3
"""patch DRIVEOPEN (owner 12/15): Drive links subs may see on the bid portal are opened to "anyone with the link → Viewer"
automatically when a job is posted or a plan link is added (netlify/functions/_lib/driveopen.js). Idempotent."""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def sub(path, old, new, tag):
    p = os.path.join(ROOT, path); t = open(p, encoding='utf-8').read()
    if tag in t: return 0
    if t.count(old) != 1: sys.exit('anchor not found once in %s: %r' % (path, old[:80]))
    open(p, 'w', encoding='utf-8').write(t.replace(old, new)); return 1
n = 0
BH = 'netlify/functions/bid-hub.js'
n += sub(BH, "  if (copied.length || arr(job.plansLinks).length) { try { await SP.notifyPlanRequests(job.id); } catch (e) {} }   /* patch PLANREQ */\n",
  "  if (copied.length || arr(job.plansLinks).length) { try { await SP.notifyPlanRequests(job.id); } catch (e) {} }   /* patch PLANREQ */\n"
  "  const drive = await driveOpen(job, who);   /* patch DRIVEOPEN */\n", 'const drive = await driveOpen(job, who)')
n += sub(BH, "files: copied.length, notCopied: failed, role, trades: isBI ? trades : undefined },",
  "files: copied.length, notCopied: failed, role, trades: isBI ? trades : undefined, drive: drive.length ? drive : undefined },", 'drive: drive.length ? drive : undefined')
n += sub(BH, "    let told = 0; try { told = await SP.notifyPlanRequests(job.id); } catch (e) {}   /* patch PLANREQ: whoever asked for plans hears */\n    return { ok: true, told };",
  "    let told = 0; try { told = await SP.notifyPlanRequests(job.id); } catch (e) {}   /* patch PLANREQ: whoever asked for plans hears */\n"
  "    const drive = await driveOpen(job, who);   /* patch DRIVEOPEN */\n    return { ok: true, told, drive: drive.length ? drive : undefined };", 'return { ok: true, told, drive:')
n += sub(BH, "function cleanLinks(v){",
  "/* patch DRIVEOPEN: the job's Drive links subs may see → \"anyone with the link can view\" (logged in the job's staff history) */\n"
  "async function driveOpen(job, who){\n"
  "  let res = []; try { res = await require('./_lib/driveopen.js').openJob(job, who); } catch (e) { res = []; }\n"
  "  const did = res.filter(r => r.opened), bad = res.filter(r => !r.ok);\n"
  "  if (did.length || bad.length) { try { did.forEach(r => logTo(job, who, '🔓 Drive link opened to anyone with the link (view only): ' + (r.label || 'Plans')));\n"
  "    bad.forEach(r => logTo(job, who, '⚠ Drive link still restricted (' + r.why + '): ' + (r.label || 'Plans') + ' — Share → Anyone with the link → Viewer'));\n"
  "    if (did.length || bad.length) await SP.upsertRows([SP.rowFor('jobs', job)], who.email); } catch (e) {} }\n"
  "  return res.filter(r => r.opened || !r.ok).map(r => ({ label: r.label, opened: !!r.opened, why: r.ok ? '' : s(r.why) }));\n"
  "}\nfunction cleanLinks(v){", 'async function driveOpen(job, who)')
IX = 'index.html'
n += sub(IX, "el.textContent = '⚠ Restricted in Google Drive — subs will get \"Request access\". In Drive: Share → General access → Anyone with the link → Viewer.';",
  "el.textContent = '🔓 Restricted in Google Drive now — the CRM opens it to anyone with the link (view only) when you post.';   /* patch DRIVEOPEN */", 'patch DRIVEOPEN */')
for old in ["(arr(r.notCopied).length ? ' · not copied: ' + r.notCopied.map(function(x){ return x.name; }).join(', ') : ''));",
            "(arr(r.notCopied).length ? ' · not copied: ' + r.notCopied.map(function(x){ return x.name; }).join(', ') : '') + (W._gcBidInvite ? W._gcBidInvite.said(r) : '') + (r.inv ? '' : ' — invite subs in 📂 Manage'));"]:
    p = os.path.join(ROOT, IX); t = open(p, encoding='utf-8').read()
    new = old.replace("(arr(r.notCopied).length", "(W._gcDriveSaid ? W._gcDriveSaid(r) : '') + (arr(r.notCopied).length", 1)
    if new in t: continue
    if t.count(old) != 1: sys.exit('toast anchor not found once: %r' % old[:60])
    open(p, 'w', encoding='utf-8').write(t.replace(old, new)); n += 1
n += sub(IX, "var DCK = {};",
  "var DCK = {};\n/* patch DRIVEOPEN: what the post did to the Drive links (toast) */\n"
  "W._gcDriveSaid = function(r){ var d = (r && r.drive) || []; if (!d.length) return ''; var ok = d.filter(function(x){ return x.opened; }).length, no = d.filter(function(x){ return !x.opened; });\n"
  "  return (ok ? ' · 🔓 ' + ok + ' Drive link(s) opened for subs' : '') + (no.length ? ' · ⚠ still restricted in Drive: ' + no.map(function(x){ return x.label; }).join(', ') + ' (Share → Anyone with the link → Viewer)' : ''); };", 'W._gcDriveSaid = function')
SP_ = 'netlify/functions/subportal.js'
n += sub(SP_, "      const pi = await planItemsFor(Object.keys(sc.jobs));   /* patch BIDFORM: the plan list's own 🔒 marks */\n",
  "      const pi = await planItemsFor(Object.keys(sc.jobs));   /* patch BIDFORM: the plan list's own 🔒 marks */\n"
  "      try { await require('./_lib/driveopen.js').sweep(Object.keys(sc.jobs).map(function(id){ return sc.jobs[id].data; }), 4000); } catch (e) {}   /* patch DRIVEOPEN2: their jobs' Drive links open for anyone with the link */\n", 'patch DRIVEOPEN2')
print('patched %d' % n)
