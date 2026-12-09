/* patch SUBSCOPE: the EXACT job of a sub's invoice — the PO rule (how 'po', certain), or the one open job with the same street address
   (house number + street name + suffix, the ZIP agreeing when both have one); GrayCo's own address never counts */
function ownKeys(){ try { return require('./shipto.js').ours(); } catch (e) { return {}; } }
function zipIn(t){ const m = /\b(\d{5})(?:-\d{4})?\s*$/.exec(s(t)) || /\b[A-Z]{2}\s+(\d{5})\b/i.exec(s(t)); return m ? m[1] : ''; }
function sameStreet(a, b){ return !!(a && b && a.num && a.num === b.num && a.name === b.name && (!a.suffix || !b.suffix || a.suffix === b.suffix)); }
function exactJob(data, read, how, job, jm){
  if (how === 'po' && jm && jm.certain && job && s(job.pid)) return { by: 'po', pid: s(job.pid) };
  const a = addrParts(read && read.jobAddress); if (!a || !a.num) return null;
  if (ownKeys()[a.key]) return null;
  const z = zipIn(read.jobAddress), dead = {};
  arr(data && data.gc_deleted_projects).forEach(function(x){ dead[s(x && typeof x === 'object' ? x.id : x)] = 1; });
  const hits = arr(data && data.projects).filter(function(p){
    if (p.id == null || dead[s(p.id)] || p.deleted === true || !openJob(p)) return false;
    const pa = addrParts(jobAddr(p)); if (!sameStreet(a, pa)) return false;
    const pz = zipIn(jobAddr(p)); return !(z && pz && z !== pz);
  });
  return hits.length === 1 ? { by: 'address', pid: s(hits[0].id) } : null;
}
