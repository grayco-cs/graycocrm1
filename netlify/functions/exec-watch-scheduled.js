/* netlify/functions/exec-watch-scheduled.js — patch EXEC: the Owners hear about every change an Executive made that the
   database HELD (a bulk archive / delete — docs/executive-role.sql, trigger gc_exec_kv_watch). Every 10 minutes (netlify.toml):
   one read of gc_exec_holds for held rows nobody was told about yet → one text to the Owners (the normal owner alert, by role:
   active gc_staff admins that are not Executives) → alerted_at set. Before docs/executive-role.sql runs the table is missing and
   this does nothing. Holds the functions make themselves (mass e-mail / texts) text the Owners at once and are marked here too.
   Also: an Executive marked terminated in Employees is locked here (lock how 'terminated'; this part runs even with
   EXEC_WATCH_OFF=1, which stops only the hold texts). Scheduled only (body { next_run }). */
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
function isScheduled(event){ try { const b = JSON.parse((event && event.body) || '{}'); return !!(b && b.next_run); } catch (e) { return false; } }
async function tick(){
  const E = require('./_lib/exec.js');
  const term = await lockTerminated(E);
  const r0 = await holds(E);
  return term && term.locked && term.locked.length ? Object.assign({ terminated: term.locked }, r0) : r0;
}
/* an Executive marked terminated / offboarded in Employees → locked (the database turned their access off already; this bans the
   sign-in, turns off their API codes / portal / Google, and texts the Owners). Runs even with EXEC_WATCH_OFF. */
async function lockTerminated(E){ try { return await E.lockTerminated(); } catch (e) { return null; } }
async function holds(E){
  let rows = [];
  try { const r = await E._D.sb('gc_exec_holds?select=id,actor_email,actor_code,actor_title,kind,target,cnt&status=eq.held&alerted_at=is.null&order=at.asc&limit=50'); if (!r.ok) return { skipped: 'no table (' + r.status + ')' }; rows = await r.json(); } catch (e) { return { skipped: 'read failed' }; }
  if (!Array.isArray(rows) || !rows.length) return { held: 0 };
  const fresh = rows.filter(h => /^kv_/.test(String(h.kind || '')));
  if (fresh.length) {
    const by = {}; fresh.forEach(h => { const k = h.actor_email; (by[k] = by[k] || []).push(h); });
    for (const k of Object.keys(by)) {
      const l = by[k], t = { title: l[0].actor_title || '', code: l[0].actor_code || '' };
      const what = l.map(h => (h.kind === 'kv_delete' ? 'delete ' : 'archive / remove ') + (h.cnt || 0) + ' in ' + String(h.target || '').replace(/__(chunk\d+|manifest)$/, '')).join('; ');
      await E.alertOwners(E.label(t) + ' tried to ' + what.slice(0, 120) + '. NOT applied — held for an Owner: ⚙ Admin → 🧾 Executive activity. Text LOCK ' + (t.code || 'EXEC') + ' to lock them.');
    }
  }
  const ids = rows.map(h => Number(h.id)).filter(n => n > 0);
  try { await E._D.sb('gc_exec_holds?id=in.(' + ids.join(',') + ')', { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ alerted_at: new Date(E._D.now()).toISOString() }) }); } catch (e) {}
  return { held: rows.length, texted: fresh.length };
}
exports.handler = async function(event){
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  if (!isScheduled(event)) return { statusCode: 403, headers, body: JSON.stringify({ ok: false, error: 'Scheduled only.' }) };
  if (String(process.env.EXEC_WATCH_OFF || '') === '1') { const E = require('./_lib/exec.js'); const t = await lockTerminated(E); return { statusCode: 200, headers, body: JSON.stringify({ ok: true, off: true, terminated: t && t.locked || [] }) }; }
  try { return { statusCode: 200, headers, body: JSON.stringify(Object.assign({ ok: true }, await tick())) }; }
  catch (e) { return { statusCode: 200, headers, body: JSON.stringify({ ok: false, error: String(e && e.message || e) }) }; }
};
exports._tick = tick;
