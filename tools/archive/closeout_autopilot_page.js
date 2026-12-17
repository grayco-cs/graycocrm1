/* ARCHIVED by patch CLOSEOUT2 (owner 12/17) — the page's "Closeout autopilot" closeout() as index.html carried it until r266, word for word
   (archive, never delete). It completed AND archived a job by itself once the final invoice was paid, and queued the customer thank-you.
   Now: the server sends the PM the closeout checklist notice (srvjobs closeout_autopilot) and only the PM's (or an admin's / the office's)
   ✅ Close out job completes the job (pmcloseout.js); the customer thank-you belongs to the customer portal. Not loaded by any page. */
function closeout(pid, paid){
  var p = A.proj(pid); if (!p || p.closeout) return Promise.resolve(null);
  if (!(window._gcAutoGate ? window._gcAutoGate('closeout_autopilot', 1, [s(p.name || pid)]) : false)) return Promise.resolve(null);   /* patch AUTOPANEL: no complete + archive by itself */
  var due = addMonths(paid, 11), year = s(paid).slice(0, 4) || today().slice(0, 4);
  return A.saveProject(pid, function(q){
    if (q.closeout) return false;
    q.closeout = { at: nowIso(), paid: paid, year: year, by: 'Automations' };
    q.checkup11Due = due;
    if (!s(q.checkupDue) || s(q.checkupDue) > due) q.checkupDue = due;   /* AUT3's checkup e-mail (approval) at 11 months */
    if (!DONE_RX.test(s(q.status))) { q.status = 'completed'; q.statusChangedAt = nowIso(); }
    q.completedAt = q.completedAt || q.completionDate || paid;
    q.closedAt = q.closedAt || nowIso(); q.archived = true; q.archivedAt = nowIso(); q.archiveYear = year;
    A.jobNote(q, '🏁 Final invoice paid (' + paid + ') — closeout: warranty certificate to the portal, thank-you + review request to ✅ Approvals, 11-month checkup on ' + due + ', job closed and archived for ' + year + '.');
  }).then(function(saved){
    if (!saved) return null;
    stats.closeouts++;
    try { if (W._gcAut3) { W._gcAut3.markLive(pid); ST(function(){ try { W._gcAut3.closeoutWarranty(pid); } catch (e) {} }, 1500); } } catch (e) {}
    try { if (W._gcQueueCustomerEmail && s(saved.clientEmail || saved.customerEmail)) W._gcQueueCustomerEmail({ kind: 'thank_you', projectId: pid }); } catch (e) {}
    A.emit('gc:closeout', { pid: pid, paid: paid, checkup: due });
    return saved;
  });
}
