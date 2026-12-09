  /* patch SUBSCOPE (owner 12/9: "Sometimes subs send invoices and I didn't mark them on the job yet for their portal … If that's the case
     that's a real invoice — mark them on the job and put in portal and receive the invoice, match by address or PO"): a sub's invoice whose
     job is EXACT — the job's PO (the PO rule above) or ONE job with the very same street address (house number + street, never GrayCo's
     own address, the ZIP agreeing) — while that sub is NOT on the job: it is booked on that job as usual (pending approval) and the CRM
     puts the sub on the job (assignSub: 'po' | 'address'; scope "Their trades", else "Entire job"). Not exact → as before (🧾 Match). */
  let assignSub = '';
  try {
    if (payKind === 'sub' && sub && sub.conf >= 80 && read.total > 0 && read.isInvoice && read.weOwe && !dup && (route === 'book' || route === 'match')) {
      const ex = exactJob(data, read, how, job, jm);
      const xp = ex ? arr(data.projects).find(function(p){ return s(p.id) === ex.pid; }) : null;
      const onIt = xp ? arr(xp.subs).some(function(x){ return !/^removed|reject|declin/i.test(s(x.status)) && !s(x.removedAt) && x.deleted !== true && ((s(x.subId) && s(x.subId) === s(sub.id)) || (!s(x.subId) && sameSub(x.name || x.company, sub.name))); })
        || arr(xp.subAgreements).some(function(x){ return !/void|cancel|reject|declin/i.test(s(x && x.status)) && ((s(x.subId) && s(x.subId) === s(sub.id)) || (!s(x.subId) && sameSub(x.sub || x.name, sub.name))); }) : true;   /* a subcontract on the job = on it */
      if (xp && !onIt) {
        if (route === 'match' && ex.by === 'address' && !jm.twoJobs) {
          const sc = scoreJob(xp, { jobAddress: read.jobAddress, po: read.po, customer: read.customer, hay: '' });
          job = Object.assign(sc, { conf: Math.max(96, sc.conf), why: 'the job address ' + jobAddr(xp) + ' (exact) — ' + s(sub.name) + ' was not on the job yet: added from this invoice' });
          jm.top = [job].concat(arr(jm.top).filter(function(x){ return x.pid !== job.pid; })).slice(0, 3); jm.certain = true; how = 'address'; route = 'book'; why = '';
        }
        if (route === 'book' && job && s(job.pid) === ex.pid) assignSub = ex.by;
      }
    }
  } catch (e) { assignSub = ''; }
