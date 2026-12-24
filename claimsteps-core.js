/* ============================================================================
   GrayCo CRM — THE STEPS OF A CLAIM (rules only, no page).   /claimsteps-core.js   (patch CLAIMSTEPS)
   In: the facts of one claim (claimsteps-ui.js collects them) and what a person decided by hand (claim.steps).
   Out: the twelve steps, each done / skipped / open with the proof or what is missing, and ONE next step with one button.
   A step is done only by proof on the claim, or because a person said so. Nothing here sends, saves or invents anything.
   ========================================================================== */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
var PH = ['New loss', 'Inspection', 'Estimate written', 'Submitted to carrier', 'Approved', 'Supplement', 'Work', 'Final invoice', 'Depreciation released', 'Closed'];
function ph(f, name){ return PH.indexOf(f.phase) >= PH.indexOf(name); }
function B(t, a, v){ return { t: t, a: a, v: v || '' }; }
function list(n, one, many){ return n + ' ' + (n === 1 ? one : many); }
function owes(f){ var o = f.owes || {}; return [o.carrier > 0 ? 'the insurance company' : '', o.dep > 0 ? 'the held-back depreciation' : '', o.owner > 0 ? 'the homeowner' : ''].filter(Boolean); }

/* each step: need(f) → is it part of this claim · done(f) → { why, at } or null · open(f) → { missing, hint, btn, alt, wait, due } */
var STEPS = [
  { k: 'loss', n: 'Claim details', t: 'Fill in the claim', l: 'New loss',
    done: function(f){ return !miss(f).length ? { why: 'Name, address, insurance company and claim number are on the claim', at: f.createdAt } : null; },
    open: function(f){ return { missing: miss(f), hint: 'The claim needs these before anything can be sent.', btn: B('Fill in the claim', 'csgo', 'form') }; } },
  { k: 'contact', n: 'First call to the customer', t: 'Call the customer', l: 'Customer contacted',
    done: function(f){ return f.contactedAt ? { why: 'Called', at: f.contactedAt } : ph(f, 'Inspection') ? { why: 'The claim is past this' } : null; },
    open: function(f){ return !f.phone ? { t: 'Needs a phone number', missing: ['The customer’s phone number'], hint: 'Nobody can call without it.' + (f.leadId ? ' Add it on the lead.' : f.projectId ? ' Add it on the job.' : ''), btn: f.leadId ? B('Open the lead', 'csappt', f.leadId) : f.projectId ? B('Open the job', 'project') : B('Open the claim details', 'csgo', 'form'), alt: B('I reached the customer', 'easycontacted'), due: f.sla && f.sla.contact } :
      { t: 'Call the customer and set the appointment', missing: ['The first call'], hint: 'Call ' + f.phone + ' and set the day and time.', tel: f.phone, btn: f.leadId ? B('Set the appointment', 'csappt', f.leadId) : B('I called the customer', 'easycontacted'), alt: f.leadId ? B('I called the customer', 'easycontacted') : null, due: f.sla && f.sla.contact }; } },
  { k: 'inspect', n: 'Inspection and photos', t: 'Inspect it and take the photos', l: 'Inspected',
    done: function(f){ return !f.photosMissing.length && f.photos > 0 ? { why: list(f.photos, 'photo', 'photos') } : ph(f, 'Estimate written') ? { why: f.photos ? list(f.photos, 'photo', 'photos') : 'The claim is past this' } : null; },
    open: function(f){ return !f.jobType ? { missing: ['The type of loss'], hint: 'It sets the photos, papers and checks this claim needs.', btn: B('Pick the type of loss', 'csgo', 'type'), due: f.sla && f.sla.onsite } : { missing: f.photosMissing.length ? f.photosMissing : ['Photos of the damage'], hint: 'Take them on the phone; they go on the job and this claim.', btn: B('Take the photos', 'csgo', 'photos'), due: f.sla && f.sla.onsite }; } },
  { k: 'auth', n: 'Signed authorization', t: 'Get the authorization signed', l: 'Authorization signed',
    done: function(f){ return f.authSigned ? { why: 'Signed', at: f.authSigned } : null; },
    open: function(f){ return f.authMade ? { missing: ['The customer’s signature'], hint: (s(f.authMadeOn) ? 'Made on ' + s(f.authMadeOn) + '. ' : '') + 'The signed copy comes back here by itself.', wait: true, btn: B('Open the paper', 'csgo', 'papers'), alt: B('Signed on paper', 'papersigned', f.authMade) } :
      f.projectId ? { missing: ['Signed work authorization'], hint: 'The customer signs in the portal. It goes out after the PM’s OK in Approvals.', btn: B('Send it for signature', 'paper', 'workauth') } : { missing: ['A job for this claim', 'Signed work authorization'], hint: 'The customer signs in the job’s portal, so the claim needs its job first.', btn: B('Open the papers', 'csgo', 'papers') }; } },
  { k: 'dry', n: 'Drying', t: 'Dry it out', l: 'Drying', need: function(f){ return !!f.wet && (!!f.dryStarted || !ph(f, 'Work')); }, off: 'No drying on this claim',
    done: function(f){ return f.dryDone ? { why: f.drySent ? 'Dry, the report went out' : 'Dry, report made', at: f.dryDoneAt } : null; },
    open: function(f){
      if (!f.rooms) return { missing: ['The wet rooms', 'Equipment', 'Readings'], hint: 'Length, width, height and the wet areas. The equipment is figured from them.', btn: B('Measure the rooms', 'csgo', 'rooms') };
      if (!f.equip) return { missing: ['Equipment', 'Readings'], hint: 'The rooms are measured.', btn: B('Place the equipment', 'csgo', 'drying') };
      if (f.allDry) return { missing: ['The drying report'], hint: 'Every point is at its dry goal.', btn: B('Drying complete, make the report', 'drycomplete') };
      return { missing: [f.readToday ? 'The dry goal' : 'Today’s readings'], hint: f.readToday ? 'Today’s readings are in. Next ones tomorrow.' : 'Each point, plus temperature and humidity.', wait: !!f.readToday, btn: B(f.readToday ? 'Open the drying log' : 'Enter today’s readings', 'csgo', 'drying'), due: f.readToday ? null : { today: true } }; } },
  { k: 'est', n: 'Our estimate', t: 'Get our estimate to the adjuster', l: 'Estimate sent',
    done: function(f){ return f.sentAt ? { why: 'Sent', at: f.sentAt } : ph(f, 'Submitted to carrier') ? { why: 'Sent' } : null; },
    open: function(f){
      if (!f.ours) return { missing: ['Our estimate'], hint: 'The PDF from the estimate program. It is read by itself.', btn: B('Add our estimate', 'csgo', 'est'), due: f.sla && f.sla.estimate };
      if (f.sentWait) return { missing: ['The OK to send it'], hint: 'It waits in Approvals.', wait: true, btn: B('Open Approvals', 'approvals') };
      if (!f.adjEmail) return { missing: ['The adjuster’s e-mail'], hint: 'Our estimate is here. Who gets it?', btn: B('Add the adjuster', 'csgo', 'people'), alt: B('It was sent another way', 'csphase', 'Submitted to carrier') };
      return { missing: ['Sending it to the adjuster'], hint: 'Goes to ' + f.adjEmail + ' after the OK in Approvals.', btn: B('Send it to the adjuster', 'cssend', f.oursId), alt: B('It was sent another way', 'csphase', 'Submitted to carrier'), due: f.sla && f.sla.estimate }; } },
  { k: 'appr', n: 'Agreement on the estimate', t: 'Agree with the adjuster', l: 'Approved',
    done: function(f){ return f.suppOpen ? null : ph(f, 'Approved') && f.phase !== 'Supplement' ? { why: 'Agreed with the insurance company', at: f.approvedAt } : null; },
    open: function(f){
      if (f.review || (f.theirs && f.ours && !f.compared)) return { missing: ['A look at the differences'], hint: f.diffText || 'The adjuster’s estimate is in.', btn: B('Compare the two', 'cmpopen') };
      if (f.suppOpen) return { missing: ['The answer on the supplement'], hint: s(f.suppOn) ? 'Sent on ' + s(f.suppOn) + '.' : 'It is with the adjuster.', wait: !(f.sla && f.sla.followup && f.sla.followup.late), btn: B('I asked the adjuster', 'easyfollow'), alt: B('It is agreed', 'csphase', 'Approved'), due: f.sla && f.sla.followup };
      if (!f.theirs) return { missing: ['The adjuster’s estimate or OK'], hint: 'When it comes to claims@ it is added here by itself.', wait: !(f.sla && f.sla.followup && f.sla.followup.late), btn: f.sla && f.sla.followup && f.sla.followup.late ? B('I asked the adjuster', 'easyfollow') : B('Add the adjuster’s estimate', 'csgo', 'est'), alt: B('It is agreed', 'csphase', 'Approved'), due: f.sla && f.sla.followup };
      if (/^The adjuster (left out|has)/.test(s(f.diffText))) return { t: 'Look at the supplement', missing: ['The supplement or the agreement'], hint: s(f.diffText) + ' The supplement is drafted; look at it before it goes out.', btn: B('Look at the supplement', 'cmpopen'), alt: B('It is agreed', 'csphase', 'Approved') };   /* patch INSEND */
      return { missing: ['The agreement'], hint: 'Something missing in theirs? Ask for it from the comparison first.', btn: B('It is agreed', 'csphase', 'Approved'), alt: B('Open the comparison', 'cmpopen') }; } },
  { k: 'build', n: 'Rebuild', t: 'Do the rebuild', l: 'Rebuild', need: function(f){ return !f.mitOnly; }, off: 'Mitigation only',
    done: function(f){ return f.workDoneAt ? { why: 'Work finished', at: f.workDoneAt } : ph(f, 'Final invoice') ? { why: 'Work finished' } : null; },
    open: function(f){ return !f.projectId ? { missing: ['The job'], hint: 'Crew, subs, materials and the schedule live on the job.', btn: B('Link the job', 'csgo', 'form') } : ph(f, 'Work') ? { missing: ['The end of the work'], hint: 'Crew, subs and schedule are on the job.', btn: B('The work is finished', 'csdone', 'build'), alt: B('Open the job', 'project') } : { missing: ['The start of the work'], hint: 'Put the crew or subs on the job, then start.', btn: B('Work has started', 'csphase', 'Work'), alt: B('Open the job', 'project') }; } },
  { k: 'coc', n: 'Signed completion', t: 'Get the completion signed', l: 'Completion signed',
    done: function(f){ return f.cocSigned ? { why: 'Signed', at: f.cocSigned } : null; },
    open: function(f){ return f.cocMade ? { missing: ['The customer’s signature'], hint: 'The signed copy comes back here by itself.', wait: true, btn: B('Open the paper', 'csgo', 'papers'), alt: B('Signed on paper', 'papersigned', f.cocMade) } : f.projectId ? { missing: ['Certificate of completion'], hint: 'The customer signs that the work is done.', btn: B('Send it for signature', 'paper', 'coc') } : { missing: ['Certificate of completion'], hint: 'Print it, or link the job so the customer can sign in the portal.', btn: B('Open the papers', 'csgo', 'papers') }; } },
  { k: 'final', n: 'Final invoice', t: 'Send the final invoice', l: 'Final invoice',
    done: function(f){ return f.finalAt ? { why: 'Sent', at: f.finalAt } : ph(f, 'Final invoice') && !f.finalWait && !f.suppCheck ? { why: 'Prepared' } : null; },
    open: function(f){ return f.finalWait ? { missing: ['The OK to send it'], hint: 'It waits in Approvals.', wait: true, btn: B('Open Approvals', 'approvals') } : f.suppCheck ? { missing: ['A last look for work the insurance company left out'], hint: 'The final invoice waits for it.', btn: B('Check what was left out', 'csgo', 'closeout') } : { missing: ['Final invoice and completion package'], hint: 'It is put together from the claim and waits in Approvals.', btn: B('Prepare the final invoice', 'csphase', 'Final invoice') }; } },
  { k: 'paid', n: 'Payment', t: 'Collect what is owed', l: 'Paid',
    done: function(f){ return f.hasMoney && !owes(f).length ? { why: 'Nothing is owed' } : null; },
    open: function(f){ var o = owes(f); return f.owes && f.owes.dep > 0 && !f.depReqAt ? { missing: ['The request for the held-back depreciation'], hint: 'The insurance company pays it after the work is done.', btn: B('I asked for the depreciation', 'depreq'), alt: B('Add a check', 'csgo', 'money') } : { missing: o.length ? o.map(function(x){ return 'A payment from ' + (x === 'the held-back depreciation' ? 'the insurance company (depreciation)' : x); }) : ['The payments'], hint: 'Add each check when it comes.', btn: B('Add a check', 'csgo', 'money') }; } },
  { k: 'closed', n: 'Closing the file', t: 'Close the claim', l: 'Closed',
    done: function(f){ return f.phase === 'Closed' ? { why: 'Closed', at: f.closedAt } : null; },
    open: function(f){   /* patch INSEND: never closed with a forgotten supplement */
      if (f.closeNeed === 'answer') return { t: 'Get the answer on the supplement', missing: ['The answer on the supplement'], hint: 'The claim stays open until it is there.', btn: B('Put the answer on it', 'csgo', 'est') };
      if (f.closeNeed === 'check') return { t: 'Check for a supplement', missing: ['A supplement, or that none is needed'], hint: 'One look for work the insurance company left out.', btn: B('Check what was left out', 'csgo', 'closeout') };
      return { missing: [], hint: 'Everything is done.', btn: B('Close the claim', 'csphase', 'Closed') }; } }
];
var KEYS = STEPS.map(function(x){ return x.k; });
function miss(f){ return [[f.insured, 'Customer’s name'], [f.address, 'Address'], [f.carrier, 'Insurance company'], [f.claimNumber, 'Claim number']].filter(function(x){ return !s(x[0]); }).map(function(x){ return x[1]; }); }

/* man = claim.steps: { key: { state: 'done' | 'skip' | 'open', why, by, at } } — a person's word; 'open' (work on it again) holds until newer proof comes */
function build(f, man){
  f = Object.assign({ photosMissing: [], photos: 0, owes: {}, sla: {} }, f || {}); man = man && typeof man === 'object' ? man : {};
  var first = true, out = STEPS.map(function(d){
    var m = man[d.k] || {}, need = d.need ? d.need(f) : true, p = need ? d.done(f) : null, o = { k: d.k, l: d.l, t: d.t, n: d.n, state: 'open', why: '', at: '', by: '', missing: [], hint: '' };
    if (m.state === 'open' && p && !(p.at && s(p.at) > s(m.at))) p = null;
    if (m.state === 'skip') { o.state = 'skip'; o.why = s(m.why); o.at = s(m.at); o.by = s(m.by); }
    else if (!need && m.state !== 'open') { o.state = 'none'; o.why = d.off || 'Not on this claim'; }
    else if (p) { o.state = 'done'; o.why = p.why; o.at = s(p.at); }
    else if (m.state === 'done') { o.state = 'done'; o.why = s(m.why) || 'Marked done'; o.at = s(m.at); o.by = s(m.by); o.hand = true; }
    else { Object.assign(o, d.open(f)); o.missing = arr(o.missing); }
    return o;
  });
  /* the next step: the first open one; one that only waits for somebody else lets the next one through, but stays in sight */
  var open = out.filter(function(o){ return o.state === 'open' && o.k !== 'closed'; }), closed = out[out.length - 1];
  if (f.phase === 'Closed') open = [];
  var late = open.filter(function(o){ return o.due && o.due.late && !o.wait; })[0], cur = late || open.filter(function(o){ return !o.wait && ready(o.k, out); })[0] || open[0] || (closed.state === 'open' ? closed : null);
  if (cur) cur.now = true;
  return { steps: out, cur: cur || null, done: out.filter(function(o){ return o.state === 'done'; }).length, total: out.filter(function(o){ return o.state !== 'none' && o.state !== 'skip'; }).length, waiting: open.filter(function(o){ return o.wait && o !== cur && ready(o.k, out); }) };
}
/* what must be finished before a step may be the next one, while the one in front only waits */
var AFTER = { dry: ['contact'], est: ['inspect'], appr: ['est'], build: ['appr', 'auth'], coc: ['build', 'dry'], final: ['coc', 'appr'], paid: ['final'] };
function ready(k, out){ return arr(AFTER[k]).every(function(q){ var x = out.filter(function(o){ return o.k === q; })[0]; return !x || x.state !== 'open'; }); }

/* what the approved lines need as material: the same item of all rooms together, quantities exactly as in the estimate; labor, cleaning, tear-out and equipment lines are no material. No prices leave here */
var NOMAT = /^(LBR|LAB|CLN|DMO|WTR|HMR|FEE|PRM|EQU|EQP|MLD|TMP|CON|USR)$/, NOLINE = /\b(labou?r|hourly|per hour|minimum charge|clean(ing)?|deodori[sz]e|tear[\s-]?out|demolition|haul|debris|dumpster|permit|inspection|supervis\w*|monitor\w*|equipment|air mover|dehumidifier|content manipulation|detach (&|and) reset|mask|protect)\b/i;
function materials(lines){
  var by = {}, out = [];
  (Array.isArray(lines) ? lines : []).forEach(function(l){
    if (!l || l.deleted) return; var d = s(l.desc), a = s(l.act).toUpperCase(), cat = s(l.cat).toUpperCase(), u = s(l.unit).toUpperCase(), q = parseFloat(l.qty);
    if (!d || !(q > 0) || NOMAT.test(cat) || /^(HR|DA|MO|WK|LS)$/.test(u) || /^[-MI]$/.test(a) || NOLINE.test(d) || /^(remove|demo|refinish)\b/i.test(d)) return;
    d = d.replace(/^(R\s*&\s*R|remove (and|&) replace|replace|install)\s*:?\s+/i, '').replace(/\$\s?[\d,.]+/g, '').trim(); var k = [cat, s(l.sel).toUpperCase(), d.toLowerCase(), u].join('|'), x = by[k], room = s(l.room) || 'General';
    if (!x) { x = by[k] = { cat: cat || 'Other', code: [cat, s(l.sel)].filter(Boolean).join(' '), desc: d.charAt(0).toUpperCase() + d.slice(1), unit: u, qty: 0, rooms: [] }; out.push(x); }
    x.qty = Math.round((x.qty + q) * 100) / 100; if (x.rooms.indexOf(room) < 0) x.rooms.push(room);
  });
  return out.sort(function(a, b){ return a.cat < b.cat ? -1 : a.cat > b.cat ? 1 : 0; });
}
/* the claim's status follows the proof, forward only. The final invoice, the released depreciation and closing stay a person's tap. */
function follow(f){
  var j = PH.indexOf(f.phase), to = '';
  [['Inspection', f.contactedAt && (f.photos > 0 || f.onsiteAt) ? s(f.photoAt) || s(f.onsiteAt) : ''], ['Estimate written', f.ours ? f.oursAt : ''], ['Submitted to carrier', f.sentAt]].forEach(function(x){ if (s(x[1]) && s(x[1]) > s(f.phaseAt) && PH.indexOf(x[0]) > j && j >= 0) to = x[0]; });
  return to;
}
/* the note for a program's own system, from the finished steps only: dates and facts, no amounts */
function note(f, r, since, day){
  var l = r.steps.filter(function(o){ return o.state === 'done' && o.at && (!since || s(o.at) > s(since)); }).map(function(o){ return day(o.at) + ': ' + o.l + (o.why && !/^(Called|Signed|Sent|Closed)$|on the claim$/.test(o.why) ? ' (' + o.why + ')' : '') + '.'; });
  if (!l.length) return ''; if (r.cur) l.push('Next: ' + s(r.cur.n || r.cur.l).toLowerCase() + '.'); return l.join('\n');
}
var API = { materials: materials, STEPS: STEPS.map(function(x){ return { k: x.k, l: x.l }; }), KEYS: KEYS, PHASES: PH, build: build, follow: follow, note: note };
if (typeof module !== 'undefined' && module.exports) module.exports = API; root._gcClaimStepsCore = API;
})(typeof window !== 'undefined' ? window : globalThis);
