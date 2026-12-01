/* __GC_PATCH_FIELDHELP__ — ❓ HOW DO I…? on GrayCo Field (owner 12/1: "let's just expand on it and that can be the ask a question to do
   something in CRM button for new people using it on field views").   tools/patch_FIELDHELP.py puts this file in index.html.
   • The red ❓ in the Field home's top bar opens a bottom sheet (not a blocking pop-up: the page stays as it is above it):
     a search box ("Ask how to do something…"), the role's common questions as chips, and each answer = 2–5 short steps + "Show me",
     which opens that Field screen or action through the screens' own functions (GrayCo Field, the role apps, PMFIELD's My Schedule /
     New appointment / Schedule work / Update job, TIMEOFF, FIELDDOCS, the receipt reader, Leads …) — a target that is not on this
     phone is not listed.
   • Role-aware by the person's role app (window._gcRA.app(): admin · pm · est · ins · mit · env · dual · crew · clean · office;
     Marketing: the general topics) — by role, never by name; 👁 View as… shows that role's list.
   • Matching is on this phone (no network): words + synonyms, plurals, and small typos ("scedule" → My Schedule).
   • Nothing found → "Didn't find it?" + "Send this question to the office": it goes into 🆘 Problem reports as a ❓ Question
     (patch REPORTPROB: gc_problem_reports, the admins and the office are told by the staff notice; the answer comes back in the CRM).
     Never to a customer; no e-mail or text to anyone outside the staff.
   • Light: nothing runs when the page opens (no timers, no listeners); the how-to list is built the first time ❓ is tapped.
   API: window._gcFieldHelp = { open(q), close(), search(q, app), topics(app), show(id), state() } */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_PATCH_FIELDHELP__) return; W.__GC_PATCH_FIELDHELP__ = true;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC FIELDHELP]', e && e.message || e); } catch (x) {} }
function RA(){ return W._gcRA || null; }
function F(){ return W._gcField || null; }
function PMF(){ return W._gcPmField || null; }
function TO(){ return W._gcTimeOff || null; }
function fn(f){ return typeof f === 'function'; }
function viewOk(v){ try { return !fn(W._gcViewAllowed) || !!W._gcViewAllowed(v); } catch (e) { return true; } }
function raHas(id){ try { return !!(RA() && RA().label && RA().label(id)); } catch (e) { return false; } }
function hourly(){ try { return !!(PMF() && PMF().hourly && PMF().hourly()); } catch (e) { return false; } }

/* ── the person's role app (role, never name) ── */
var APPOF = { admin: 'admin', pm: 'pm', roof: 'pm', est: 'est', ins: 'ins', mit: 'mit', super: 'crew', office: 'office', env: 'env', dual: 'dual', clean: 'clean', mkt: 'mkt' };
function appNow(){
  var a = ''; try { a = s(RA() && RA().app && RA().app()); } catch (e) {}
  if (a) return a;
  var k = ''; try { k = s(F() && F().state && F().state().rk); } catch (e) {}
  return APPOF[k] || 'mkt';
}

/* ── opening things (the screens' own functions) ── */
function ra(id){ if (!RA() || !RA().run) throw new Error('not on this phone'); if (RA().run(id) === false) throw new Error('not here for you'); }
function homeAway(){ try { var h = D.querySelector('#_gcJobPick.gc-fh'); if (h) h.remove(); } catch (e) {} }
function view(v){ homeAway(); if (fn(W._setView)) W._setView(v); else throw new Error('not on this phone'); }
function clickWhen(sel, tries){ var n = 0; (function t(){ var b = D.querySelector(sel); if (b && b.getClientRects().length) { b.click(); return; } if (++n < (tries || 25)) (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, t, 200); })(); }
function newLead(){ if (raHas('leads')) ra('leads'); else view('leads'); clickWhen('[data-gcl-new]'); }   /* as PMFIELD's ➕ New lead: Leads, then its ＋ New lead */
function curJob(){ try { if (D.getElementById('_gcJobDash') && W._gcCurrentJob && W._gcCurrentJob.id) return W._gcCurrentJob; } catch (e) {} return null; }
function myJobs(){
  var l = []; try { l = fn(W._gcFPJobs) ? arr(W._gcFPJobs()) : arr((W._crm || {}).projects); } catch (e) {}
  return l.filter(function(p){ return p && p.id && !p.deleted && !p.recordOnly && !/(complete|closed|lost|cancel|archiv|history|dead|void)/i.test(s(p.status)); });
}

/* ═════ the how-to list (built the first time ❓ is tapped) ═════
   r: the role apps that can do it · ok(): it is on this phone · go(): "Show me" · job: go() needs a job (picked here) */
var ALL = ['admin', 'pm', 'est', 'ins', 'mit', 'env', 'dual', 'crew', 'clean', 'office', 'mkt'];
var STAFF = ['admin', 'pm', 'est', 'ins', 'mit', 'env', 'dual', 'crew', 'clean', 'office'];
var RUNSJOBS = ['admin', 'pm', 'ins', 'mit', 'env', 'dual'];
var LIST = null;
function makeList(){
  return [
    { id: 'lead', ic: '➕', t: 'Add a new lead', q: 'How do I add a lead?', k: 'lead leads new add create enter prospect customer homeowner call caller inquiry referral contact client',
      r: ['admin', 'pm', 'est', 'ins', 'mit', 'env', 'dual', 'office'], ok: function(){ return viewOk('leads'); },
      st: ['On 🏠 Home tap ➕ New lead (or 📥 Leads → ＋ New lead).', 'Type the name, phone and address.', 'Pick the kind of work and where the lead came from.', 'Tap Save — it is in Leads for everyone who works it.'], go: newLead },
    { id: 'sched', ic: '📅', t: 'See my schedule', q: 'Where is my schedule?', k: 'schedule my calendar day week today tomorrow agenda appointments planner',
      r: ['admin', 'pm', 'est', 'ins', 'mit', 'env', 'dual', 'office'], ok: function(){ return !!(PMF() && PMF().open); },
      st: ['Tap 📅 My Schedule in the bottom bar.', 'Switch Day / Week; ‹ › moves the days.', 'Tap an item to change the time, move it or cancel it.'], go: function(){ PMF().open({ reset: true }); } },
    { id: 'appt', ic: '📅', t: 'Set an appointment', q: 'How do I set an appointment?', k: 'appointment appt estimate visit site inspection walkthrough meeting book set calendar schedule',
      r: ['admin', 'pm', 'est', 'ins', 'mit', 'env', 'dual', 'office'], ok: function(){ return !!(PMF() && PMF().appt); },
      st: ['Tap 📅 New appointment on 🏠 Home (or in 📅 My Schedule).', 'Pick what it is: estimate, site visit, inspection, walkthrough or meeting.', 'Pick the job, the lead or a new customer.', 'Set the day and time, then tap Save — it shows on the company schedule.'], go: function(){ PMF().appt({}); } },
    { id: 'work', ic: '🛠', t: 'Schedule work for a crew or sub', q: 'How do I schedule a crew or sub?', k: 'schedule work crew sub subcontractor book assign day days install',
      r: ['admin', 'pm', 'ins', 'mit', 'env', 'dual', 'office'], ok: function(){ return !!(PMF() && PMF().work); },
      st: ['Tap 🛠 Schedule work on 🏠 Home (or in 📅 My Schedule).', 'Pick the job and the sub or crew.', 'Write the task and pick the days (from – to).', 'Tap Save — a new sub on the job is asked to confirm by itself.'], go: function(){ PMF().work({}); } },
    { id: 'update', ic: '✏️', t: 'Update a job', q: 'How do I update a job?', k: 'update job stage progress percent done status note next step',
      r: RUNSJOBS, ok: function(){ return !!(PMF() && PMF().update); },
      st: ['Tap ✏️ Update job on 🏠 Home.', 'Pick the job.', 'Set the stage and % done, add a note or a photo.', 'Add the next step and its date, then tap Save.'], go: function(){ PMF().update(); } },
    { id: 'photo', ic: '📸', t: 'Add a photo to a job', q: 'How do I add photos to a job?', k: 'photo photos picture pictures pic pics camera image take snap upload',
      r: ALL, ok: function(){ return raHas('camera') || raHas('photos') || !!(W._gcPhotos && W._gcPhotos.open); },
      st: ['Tap 📸 Photo to a job on Home (or 📸 Photos).', 'Pick the job.', 'Take the photo or pick it from your phone.', 'Answer "Customer can see?" — it is saved on the job.'],
      go: function(){ if (raHas('camera')) ra('camera'); else if (raHas('photos')) ra('photos'); else W._gcPhotos.open(); } },
    { id: 'receipt', ic: '🧾', t: 'Snap a receipt', q: 'How do I turn in a receipt?', k: 'receipt receipts expense expenses purchase bought material materials cost reimburse gas fuel store supply',
      r: STAFF, ok: function(){ return fn(W._gcFieldLogExpense); },
      st: ['Tap 🧾 Snap a receipt (Home or ☰ More).', 'Take a photo of the receipt.', 'Check the amount and pick the job.', 'Tap Save — it goes on the job\'s costs.'], go: function(){ var j = curJob(); W._gcFieldLogExpense(j || undefined); } },
    { id: 'timeoff', ic: '🏖', t: 'Ask for time off', q: 'How do I ask for time off?', k: 'time off timeoff vacation pto holiday leave day off request days away',
      r: STAFF, ok: function(){ return !!(TO() && TO().openOff); },
      st: ['Open 📅 My Schedule → 🏖 Time off.', 'Pick the day(s) and write why (optional).', 'Tap Send — the answer shows in 🗂 My requests.'], go: function(){ TO().openOff(); } },
    { id: 'avail', ic: '🗓', t: 'Set my availability', q: 'How do I set when I can work?', k: 'availability available hours when work days week',
      r: STAFF, ok: function(){ return !!(TO() && TO().openAvail); },
      st: ['Open 📅 My Schedule → 📅 Availability.', 'Tick the days and hours you can work.', 'Tap Save.'], go: function(){ TO().openAvail(); } },
    { id: 'sick', ic: '🤒', t: 'Call in sick', q: 'How do I call in sick?', k: 'sick ill call in doctor not coming',
      r: STAFF, ok: function(){ return hourly() && !!(TO() && TO().openSick); },
      st: ['Open 📅 My Schedule → 🤒 Call in sick.', 'Pick today (or the days) and add a short note.', 'Tap Send.'], go: function(){ TO().openSick(); } },
    { id: 'late', ic: '⏰', t: 'Say I am running late', q: 'How do I say I am running late?', k: 'late running behind traffic delay delayed',
      r: STAFF, ok: function(){ return hourly() && !!(TO() && TO().openLate); },
      st: ['Open 📅 My Schedule → ⏰ Running late.', 'Pick about how late.', 'Tap Send.'], go: function(){ TO().openLate(); } },
    { id: 'appr', ic: '✅', t: 'Approve what is waiting on me', q: 'Where are my approvals?', k: 'approve approval approvals sign off okay ok pending waiting invoice invoices bills expense',
      r: ['admin', 'pm', 'est', 'ins', 'mit', 'env', 'dual', 'office'], ok: function(){ return raHas('appr'); },
      st: ['Tap ✅ Approvals (bottom-left, the red number is how many).', 'Open one to see the details and the paper.', 'Tap ✅ Approve or ✕ Deny (add a reason).'], go: function(){ ra('appr'); } },
    { id: 'bidportal', ic: '🏗', t: 'Open the bid portal', q: 'Where is the bid portal?', k: 'bid portal bids invite invites sub subs commercial plans project bidding',
      r: ['admin', 'pm'], ok: function(){ return raHas('bidportal') && viewOk('bidportal'); },
      st: ['Tap 🏗 Bid portal on 🏠 Home.', 'Open a bid job to see its plans and due date.', 'Invite subs and see their bids there.'], go: function(){ ra('bidportal'); } },
    { id: 'bids', ic: '⏰', t: 'See bids that are due', q: 'Which bids are due?', k: 'bid bids due deadline date soon',
      r: ['admin', 'pm', 'est'], ok: function(){ return raHas('bids'); },
      st: ['Tap ⏰ Bids due (Home or ⚡ Needs you).', 'The soonest are on top — red is due in a day.', 'Tap 📐 Estimate on one to work on it.'], go: function(){ ra('bids'); } },
    { id: 'msgs', ic: '💬', t: 'Message the team about a job', q: 'How do I message someone?', k: 'message messages text texts chat talk send reply team customer sub note',
      r: ALL, ok: function(){ return raHas('msgs') || fn(W._gcPickJobForMessages); },
      st: ['Tap 💬 Messages (or 💬 on a job page).', 'Pick the job.', 'Type your message — use @name to tag someone.', 'Tap Send — everyone on the job sees it.'], go: function(){ if (raHas('msgs')) ra('msgs'); else W._gcPickJobForMessages(); } },
    { id: 'docs', ic: '⬇', t: 'Get a job\'s documents', q: 'Where are the job documents?', k: 'documents document docs files file contract plans permit pdf download share paperwork papers',
      r: ['admin', 'pm', 'ins', 'mit', 'env', 'dual', 'office'], ok: function(){ return !!(W._gcFieldDocs && W._gcFieldDocs.open); }, job: function(p){ try { return !!W._gcFieldDocs.canDocs(p.id); } catch (e) { return false; } },
      st: ['Open the job (◫ Jobs → the job).', 'Tap ⬇ Job documents under the buttons.', 'Tick the ones you want (or Select all).', 'Tap Share or Download.'], go: function(p){ W._gcFieldDocs.open(p.id); } },
    { id: 'newest', ic: '📐', t: 'Start a new estimate', q: 'How do I start an estimate?', k: 'estimate estimates quote price pricing proposal new start build bid',
      r: ['admin', 'pm', 'est', 'ins'], ok: function(){ try { return !!(W._gcFieldDocs && W._gcFieldDocs.newEstimate && W._gcFieldDocs.canEstimate()); } catch (e) { return false; } },
      st: ['Tap 📐 New estimate on Home (or on the job page).', 'Pick the job or lead.', 'Add the lines — your template is picked for you.', 'Tap Save, then 📤 Send estimate when it is ready.'], go: function(){ W._gcFieldDocs.newEstimate(''); } },
    { id: 'sendest', ic: '📤', t: 'Send an estimate to the customer', q: 'How do I send an estimate?', k: 'send estimate proposal email customer pdf quote',
      r: ['admin', 'pm', 'est'], ok: function(){ return raHas('sendest') && !!(W._gcEstPdf && W._gcEstPdf.openSend); },
      st: ['Tap 📤 Send estimate.', 'Pick the estimate.', 'Check the PDF and the customer\'s e-mail.', 'Tap Send.'], go: function(){ ra('sendest'); } },
    { id: 'sendpm', ic: '📤', t: 'Send a lead to a PM or estimator', q: 'How do I send a lead to a PM?', k: 'send lead pm estimator assign hand give pass project manager',
      r: ['admin', 'office'], ok: function(){ try { return !!(W._gcSendPm && W._gcSendPm.canSend()) && viewOk('leads'); } catch (e) { return false; } },
      st: ['Open 📥 Leads and tap the lead.', 'Tap 📤 Send to PM / estimator.', 'Pick the person and add a note.', 'Tap Send — they get a text with the lead\'s link.'], go: function(){ if (raHas('leads')) ra('leads'); else view('leads'); } },
    { id: 'log', ic: '📒', t: 'Write the daily log', q: 'How do I fill in the daily log?', k: 'daily log logs notes report today journal diary',
      r: ['admin', 'pm', 'ins', 'crew'], ok: function(){ return raHas('log'); },
      st: ['Tap 📒 Daily log.', 'Pick the job (if you have more than one).', 'Write who was there and what got done; add photos.', 'Tap Save.'], go: function(){ ra('log'); } },
    { id: 'punch', ic: '☐', t: 'Work the punch list', q: 'Where is the punch list?', k: 'punch list final items fix touch up walkthrough',
      r: ['admin', 'pm', 'crew'], ok: function(){ return raHas('punch'); },
      st: ['Open the job and tap ☐ Punch list.', 'Add an item (a photo helps), or tick one done.'], go: function(){ ra('punch'); } },
    { id: 'clock', ic: '⏱', t: 'Clock in or out', q: 'How do I clock in?', k: 'clock in out punch time hours start end day timesheet timecard',
      r: ['crew', 'mit', 'env', 'dual', 'clean', 'pm', 'ins'], ok: function(){ return raHas('clock'); },
      st: ['Tap ⏱ Clock in on Home when you get to the job.', 'Pick the job if it asks.', 'Tap ⏱ Clock out at the end of the day.'], go: function(){ ra('clock'); } },
    { id: 'addjob', ic: '＋', t: 'Add a job', q: 'How do I add a new job?', k: 'add new job jobs project create start',
      r: ['admin', 'pm', 'est', 'ins', 'mit', 'env', 'dual'], ok: function(){ return !!(F() && F().addJob); },
      st: ['Tap ＋ Add job.', 'Type the customer and the address (or pick the lead).', 'Pick the kind of job.', 'Tap Save — it is in Jobs.'], go: function(){ F().addJob(); } },
    { id: 'todo', ic: '☑', t: 'See my to-dos', q: 'Where are my to-dos?', k: 'todo todos to-do task tasks list reminder reminders',
      r: ['admin', 'pm', 'est', 'ins', 'mit', 'env', 'dual', 'office', 'clean', 'mkt'], ok: function(){ return raHas('todo') && viewOk('todo'); },
      st: ['Tap ☑ To-dos.', 'Tick one when it is done.', 'Tap ＋ to add your own.'], go: function(){ ra('todo'); } },
    { id: 'search', ic: '🔍', t: 'Find a customer, job or lead', q: 'How do I find a customer?', k: 'find search look lookup customer job lead address phone name where',
      r: ['admin', 'pm', 'est', 'ins', 'mit', 'env', 'dual', 'office', 'clean'], ok: function(){ return fn(W._gcUniversalSearch); },
      st: ['Tap 🔍 Search (☰ More).', 'Type part of a name, address or phone number.', 'Tap the one you want to open it.'], go: function(){ W._gcUniversalSearch(); } },
    { id: 'jobs', ic: '◫', t: 'Open a job', q: 'How do I open a job?', k: 'job jobs open my project projects list',
      r: STAFF, ok: function(){ return fn(W._gcJobPicker); },
      st: ['Tap ◫ Jobs in the bottom bar (or All jobs › on Home).', 'Tap the job.', 'Its page has the buttons for that job.'], go: function(){ W.__gcFhAll = true; W._gcJobPicker(); } },
    { id: 'cust', ic: '👤', t: 'Share the customer portal', q: 'How do I give the customer their portal?', k: 'customer portal homeowner share link invite client',
      r: ['admin', 'pm'], ok: function(){ return raHas('cust'); },
      st: ['Open the job and tap 👤 Customer portal.', 'Check what the customer will see.', 'Send them the link.'], go: function(){ ra('cust'); } },
    { id: 'sub', ic: '🔧', t: 'Open the sub portal for a job', q: 'How do I give a sub the job?', k: 'sub subs subcontractor portal trade',
      r: ['admin', 'pm'], ok: function(){ return raHas('sub'); },
      st: ['Open the job and tap 🔧 Sub portal.', 'Pick the sub and share their link.'], go: function(){ ra('sub'); } },
    { id: 'co', ic: '🔁', t: 'Write a change order', q: 'How do I do a change order?', k: 'change order orders co extra additional work scope price change',
      r: ['admin', 'pm'], ok: function(){ return !!(W._gcFieldTools && W._gcFieldTools.run); }, job: function(){ return true; },
      st: ['Open the job and tap 🔁 Change order.', 'Write what changes and the amount.', 'Tap Save.'], go: function(p){ if (!W._gcFieldTools.run('co', p.id)) throw new Error('Change orders are not on this job for you'); } },
    { id: 'measure', ic: '📏', t: 'Measure a room or roof', q: 'How do I take measurements?', k: 'measure measurement measurements room roof square squares feet sqft size dimensions',
      r: ['admin', 'pm', 'est', 'ins', 'mit', 'env', 'dual'], ok: function(){ return !!(F() && F().measure); },
      st: ['Tap 📏 Measure (Home, or on the job / lead).', 'Add each room or roof face and its sizes.', 'Tap Save — the estimate reads them.'], go: function(){ F().measure({}); } },
    { id: 'visit', ic: '📍', t: 'Do a site visit', q: 'How do I log a site visit?', k: 'site visit visiting walk notes',
      r: ['est'], ok: function(){ return raHas('visit'); },
      st: ['Tap 📍 Site visit (or 📍 Visit on a lead).', 'Take photos and add measurements and notes.', 'They are saved with the lead.'], go: function(){ ra('visit'); } },
    { id: 'drying', ic: '💧', t: 'Log moisture / drying readings', q: 'How do I log drying readings?', k: 'drying dry moisture reading readings meter dehu log water',
      r: ['ins', 'mit', 'dual'], ok: function(){ return raHas('drying'); },
      st: ['Tap 💧 Drying logs.', 'Pick the job.', 'Enter each point\'s reading.', 'Tap Save.'], go: function(){ ra('drying'); } },
    { id: 'equip', ic: '🌀', t: 'Track equipment on a job', q: 'How do I log equipment?', k: 'equipment dehu dehumidifier air mover movers fan fans scrubber',
      r: ['ins', 'mit', 'dual'], ok: function(){ return raHas('equip'); },
      st: ['Tap 🌀 Equipment.', 'Pick the job.', 'Add what you set, or mark it picked up.'], go: function(){ ra('equip'); } },
    { id: 'claims', ic: '🛡', t: 'See a claim (adjuster, carrier)', q: 'Where is the claim info?', k: 'claim claims insurance adjuster carrier policy',
      r: ['admin', 'ins', 'mit', 'dual'], ok: function(){ return raHas('claims'); },
      st: ['Tap 🛡 Claim info (or on the job page).', 'Pick the claim.', 'The adjuster, carrier and dates are there — 📞 to call.'], go: function(){ ra('claims'); } },
    { id: 'oncall', ic: '📟', t: 'See who is on call', q: 'Who is on call?', k: 'on call oncall emergency after hours weekend night',
      r: ['admin', 'ins', 'mit', 'dual'], ok: function(){ return raHas('oncall'); },
      st: ['Tap 📟 On call.', 'This week\'s on-call person and the call order are there.'], go: function(){ ra('oncall'); } },
    { id: 'emerg', ic: '🚨', t: 'See emergency leads', q: 'Where are the emergency leads?', k: 'emergency leads urgent water fire trauma biohazard',
      r: ['ins', 'mit', 'env', 'dual'], ok: function(){ return raHas('emerg'); },
      st: ['Tap 🚨 Emergency leads.', 'Tap 📞 Call to call the customer.', 'Tap Open to see the lead.'], go: function(){ ra('emerg'); } },
    { id: 'match', ic: '🧾', t: 'Match invoices', q: 'How do I match invoices?', k: 'match invoice invoices bill bills payment unmatched',
      r: ['admin', 'office'], ok: function(){ return raHas('match'); },
      st: ['Tap 🧾 Invoices to match.', 'Pick the job for each one.', 'Tap Save.'], go: function(){ ra('match'); } },
    { id: 'calllead', ic: '📞', t: 'Log a phone-call lead', q: 'How do I log a call?', k: 'phone call lead log caller called',
      r: ['admin', 'office'], ok: function(){ return raHas('calllead'); },
      st: ['Tap 📞 Log a phone call lead (☰ More).', 'Type who called and what they need.', 'Tap Save — it is a lead.'], go: function(){ ra('calllead'); } },
    { id: 'forms', ic: '📄', t: 'Find a blank form or contract', q: 'Where are the forms?', k: 'forms form paperwork contract contracts template templates blank library',
      r: RUNSJOBS, ok: function(){ return viewOk('forms') && fn(W._setView); },
      st: ['Open ☰ More → 📄 Paperwork library.', 'Pick the form.', 'Fill it in or share it.'], go: function(){ view('forms'); } },
    { id: 'train', ic: '📘', t: 'Do my CRM training', q: 'Where is my training?', k: 'training train learn course courses certificate video videos how',
      r: ALL, ok: function(){ return !!(W._gcTrain && W._gcTrain.open); },
      st: ['Open ☰ More → 📘 Training.', 'Start with your role\'s first lesson.', 'Your certificates are saved there.'], go: function(){ homeAway(); W._gcTrain.open(); } },   /* it opens the Forms screen: the Field home steps aside */
    { id: 'notif', ic: '🔔', t: 'Turn on phone notifications', q: 'How do I get notifications?', k: 'notifications notification notify alerts alert push bell phone settings sound',
      r: ALL, ok: function(){ return !!(F() && F().settings); },
      st: ['Open ☰ More → ⚙ Settings.', 'Under 🔔 Notifications, turn on what you want.', 'On an iPhone, add GrayCo to your Home Screen first.'], go: function(){ F().settings(); } },
    { id: 'speak', ic: '🎤', t: 'Speak instead of typing', q: 'Can I talk instead of type?', k: 'speak voice talk dictate microphone mic say',
      r: ['admin', 'pm', 'est', 'ins', 'office'], ok: function(){ return raHas('speak') && !!(W._gcAUTAI && W._gcAUTAI.speak); },
      st: ['Tap 🎤 Speak on Home.', 'Say a note, a schedule item, a message or a lead.', 'Check what it wrote and tap Save.'], go: function(){ ra('speak'); } },
    { id: 'viewas', ic: '👁', t: 'See the app as another role', q: 'How do I see what a PM sees?', k: 'view as role preview see what',
      r: ['admin'], ok: function(){ return raHas('viewas') && fn(W._gcVASOpen); },
      st: ['Open 💎 or tap 👁 View as….', 'Pick the role.', 'Tap ✕ on the banner to go back.'], go: function(){ W._gcVASOpen(); } },
    { id: 'problem', ic: '🆘', t: 'Report a problem with the app', q: 'Something is broken — who do I tell?', k: 'problem broken bug error not working crash issue wrong stuck help support',
      r: ALL, ok: function(){ return !!(W._gcReportProb && W._gcReportProb.open); },
      st: ['Tap 🆘 Report a problem below.', 'Pick what it is and write a few words.', 'Add a screenshot if you can, then tap Send to the office.'], go: function(){ W._gcReportProb.open(); } }
  ];
}
function list(){ if (!LIST) LIST = makeList(); return LIST; }
function forApp(a){ return list().filter(function(x){ if (x.r.indexOf(a) < 0) return false; try { return !x.ok || !!x.ok(); } catch (e) { return false; } }); }
var CHIPS = ['lead', 'appt', 'photo', 'receipt', 'timeoff', 'sched', 'update', 'appr', 'docs', 'newest', 'msgs', 'clock', 'log', 'drying', 'sendpm', 'bidportal'];

/* ═════ matching (on this phone) ═════ */
var STOP = { how: 1, do: 1, does: 1, did: 1, i: 1, can: 1, a: 1, an: 1, the: 1, to: 1, my: 1, me: 1, on: 1, in: 1, of: 1, for: 1, is: 1, it: 1, where: 1, what: 1, which: 1, who: 1, get: 1, want: 1, need: 1, please: 1, with: 1, at: 1, this: 1, that: 1, from: 1, would: 1, should: 1, you: 1, we: 1, im: 1, be: 1, am: 1, are: 1, there: 1, find: 0, some: 1, someone: 1, way: 1, go: 1, use: 1, using: 1, and: 1, or: 1, ask: 1, see: 0 };
var SYN = { pic: 'photo', pics: 'photo', picture: 'photo', image: 'photo', camera: 'photo', vacation: 'timeoff', pto: 'timeoff', holiday: 'timeoff', calendar: 'schedule', appt: 'appointment',
  quote: 'estimate', bid: 'bid', expense: 'receipt', text: 'message', sms: 'message', chat: 'message', docs: 'documents', files: 'documents', paperwork: 'documents', create: 'new', make: 'new', add: 'add', enter: 'add', ill: 'sick', co: 'change',
  job: 'job', jobsite: 'job', sub: 'sub', subcontractor: 'sub', todo: 'todo', 'to-do': 'todo', tasks: 'todo', task: 'todo', pw: 'password', login: 'password', signin: 'password', clockin: 'clock', timesheet: 'clock', dehu: 'equipment' };
function stem(w){ if (w.length > 4 && /ies$/.test(w)) return w.slice(0, -3) + 'y'; if (w.length > 4 && /(ches|shes|sses|xes)$/.test(w)) return w.slice(0, -2); if (w.length > 3 && /[^s]s$/.test(w)) return w.slice(0, -1); if (w.length > 5 && /ing$/.test(w)) return w.slice(0, -3); if (w.length > 4 && /ed$/.test(w)) return w.slice(0, -2); return w; }
function words(t){ return s(t).toLowerCase().replace(/[’']/g, '').replace(/time[\s-]*off/g, 'timeoff').replace(/to[\s-]*dos?\b/g, 'todo').replace(/[^a-z0-9]+/g, ' ').split(' ').filter(Boolean); }
function qWords(t){ var o = []; words(t).forEach(function(w){ if (STOP[w] === 1) return; var x = stem(w); o.push(x); if (SYN[w] && SYN[w] !== x) o.push('~' + SYN[w]); }); return o; }
/* optimal string alignment distance, stopped early past `max` */
function dist(a, b, max){
  if (Math.abs(a.length - b.length) > max) return max + 1;
  var d = [], i, j; for (i = 0; i <= a.length; i++) { d[i] = [i]; } for (j = 0; j <= b.length; j++) d[0][j] = j;
  for (i = 1; i <= a.length; i++) { var lo = 99; for (j = 1; j <= b.length; j++) { var c = a[i - 1] === b[j - 1] ? 0 : 1; d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); if (d[i][j] < lo) lo = d[i][j]; } if (lo > max) return max + 1; }
  return d[a.length][b.length];
}
function idx(x){ if (x.__w) return x.__w; var tw = {}, kw = {}; words(x.t + ' ' + x.q).forEach(function(w){ if (STOP[w] !== 1) tw[stem(w)] = 1; }); words(x.k).forEach(function(w){ kw[stem(w)] = 1; }); x.__w = { t: Object.keys(tw), k: Object.keys(kw) }; return x.__w; }
function wordScore(q, list){
  var best = 0; for (var i = 0; i < list.length; i++) { var w = list[i];
    if (w === q) return 1;
    if (q.length >= 3 && w.length > q.length && w.indexOf(q) === 0) best = Math.max(best, 0.8);
    else if (q.length >= 4) { var m = q.length >= 7 ? 2 : 1; var dd = dist(q, w, m); if (dd <= m) best = Math.max(best, dd === 1 ? 0.75 : 0.6); }
  }
  return best;
}
function score(x, Q){
  var I = idx(x), tot = 0, hit = 0, n = 0, sure = false;
  Q.forEach(function(q){ var syn = q.charAt(0) === '~'; if (syn) q = q.slice(1); else n++;
    var wt = wordScore(q, I.t), wk = wordScore(q, I.k), a = wt * 3, b = wk * 2, v = Math.max(a, b) * (syn ? 0.6 : 1);
    if (v > 0) { tot += v; if (!syn) hit++; if (wt >= 0.8 || wk >= 0.8) sure = true; } });
  if (!tot) return 0;
  if (!sure && hit * 2 < n) return 0;   /* only a near-spelling of one word in several ("drone" ~ "done"): not an answer */
  return tot + (n && hit === n ? 1.5 : 0);   /* every word found: ahead of a half match */
}
function search(text, a){
  var Q = qWords(text); if (!Q.length) return [];
  return forApp(a || appNow()).map(function(x, i){ return { x: x, sc: score(x, Q), i: i }; }).filter(function(r){ return r.sc >= 1.4; })
    .sort(function(p, q){ return q.sc - p.sc || p.i - q.i; }).slice(0, 5).map(function(r){ return r.x; });
}

/* ═════ the sheet ═════ */
var CSS_ON = false, EL = null, ST = { app: '', q: '', picked: '', jobFor: '', sent: '' };
function css(){
  if (CSS_ON) return; CSS_ON = true;
  var st = D.createElement('style'); st.id = 'gc-fhelp-css';
  st.textContent = '#gc-fhelp{position:fixed;left:0;right:0;bottom:0;z-index:2147482600;background:#fff;color:#0f172a;border-radius:18px 18px 0 0;box-shadow:0 -10px 40px rgba(15,23,42,.28);max-height:80vh;max-height:80dvh;display:flex;flex-direction:column;font:14px Inter,-apple-system,Segoe UI,Arial,sans-serif;box-sizing:border-box;padding-bottom:env(safe-area-inset-bottom,0px);max-width:640px;margin:0 auto}' +
    '#gc-fhelp *{box-sizing:border-box}#gc-fhelp .fhh-hd{display:flex;align-items:center;gap:8px;padding:12px 14px 6px}#gc-fhelp .fhh-hd b{flex:1;font-size:17px}' +
    '#gc-fhelp .fhh-x{border:none;background:#f1f5f9;border-radius:10px;min-width:38px;height:36px;font-size:16px;font-weight:800;cursor:pointer;color:#0f172a}' +
    '#gc-fhelp .fhh-sr{padding:4px 14px 8px}#gc-fhelp .fhh-in{width:100%;border:1.5px solid #cbd5e1;border-radius:12px;padding:11px 12px;font:16px inherit;font-family:inherit;background:#f8fafc;color:#0f172a;-webkit-appearance:none}#gc-fhelp .fhh-in:focus{outline:none;border-color:#2563eb;background:#fff}' +
    '#gc-fhelp .fhh-bd{overflow-y:auto;-webkit-overflow-scrolling:touch;padding:2px 14px 10px;flex:1;min-height:0;overscroll-behavior:contain}' +
    '#gc-fhelp .fhh-k{font-size:11px;font-weight:800;color:#64748b;text-transform:uppercase;letter-spacing:.05em;margin:8px 0 6px}' +
    '#gc-fhelp .fhh-chips{display:flex;flex-wrap:wrap;gap:6px}#gc-fhelp .fhh-chip{border:1px solid #bfdbfe;background:#eff6ff;color:#1d4ed8;border-radius:999px;padding:8px 12px;font:700 13px inherit;font-family:inherit;cursor:pointer;max-width:100%;text-align:left}' +
    '#gc-fhelp .fhh-a{border:1px solid #e2e8f0;border-radius:14px;padding:11px 12px;margin-bottom:8px;background:#fff}#gc-fhelp .fhh-a.top{border-color:#93c5fd;box-shadow:0 1px 0 #dbeafe}' +
    '#gc-fhelp .fhh-at{display:flex;align-items:center;gap:8px;font-weight:800;font-size:15px;width:100%;border:none;background:none;padding:0;text-align:left;font-family:inherit;color:#0f172a;cursor:pointer}#gc-fhelp .fhh-at .e{font-size:20px;width:26px;text-align:center;flex:0 0 auto}' +
    '#gc-fhelp ol{margin:8px 0 8px 2px;padding-left:22px;line-height:1.45;font-size:14px;color:#1e293b}#gc-fhelp ol li{margin:2px 0}' +
    '#gc-fhelp .fhh-go{border:none;border-radius:11px;padding:11px 16px;font:800 14px inherit;font-family:inherit;cursor:pointer;background:#2563eb;color:#fff;width:100%}' +
    '#gc-fhelp .fhh-none{background:#fff7ed;border:1px solid #fed7aa;border-radius:14px;padding:12px;margin:6px 0}#gc-fhelp .fhh-none b{display:block;font-size:15px;margin-bottom:4px}' +
    '#gc-fhelp .fhh-none p{margin:0 0 10px;color:#7c2d12;font-size:13px}#gc-fhelp .fhh-ask{border:none;border-radius:11px;padding:11px 14px;font:800 14px inherit;font-family:inherit;cursor:pointer;background:#ea580c;color:#fff;width:100%}#gc-fhelp .fhh-ask[disabled]{opacity:.55}' +
    '#gc-fhelp .fhh-msg{font-size:13px;margin-top:8px}#gc-fhelp .fhh-msg.good{color:#166534}#gc-fhelp .fhh-msg.bad{color:#b91c1c}' +
    '#gc-fhelp .fhh-more{font-size:12.5px;color:#475569;margin:8px 0 2px}#gc-fhelp .fhh-more button{border:none;background:none;color:#1d4ed8;font:700 12.5px inherit;font-family:inherit;padding:0;cursor:pointer;text-decoration:underline}' +
    '#gc-fhelp .fhh-job{display:block;width:100%;text-align:left;border:1px solid #e2e8f0;border-radius:12px;background:#fff;padding:10px 12px;margin-bottom:6px;font:700 14px inherit;font-family:inherit;color:#0f172a;cursor:pointer}#gc-fhelp .fhh-job small{display:block;font-weight:500;color:#64748b;font-size:12px}' +
    '#gc-fhelp .fhh-ft{display:flex;gap:8px;padding:8px 14px 10px;border-top:1px solid #f1f5f9}#gc-fhelp .fhh-ft button{flex:1;border:1px solid #e2e8f0;background:#fff;border-radius:10px;padding:9px 6px;font:700 12.5px inherit;font-family:inherit;color:#334155;cursor:pointer}';
  (D.head || D.documentElement).appendChild(st);
}
function steps(x){ return '<ol>' + x.st.slice(0, 5).map(function(t){ return '<li>' + esc(t) + '</li>'; }).join('') + '</ol>'; }
function answer(x, top){
  return '<div class="fhh-a' + (top ? ' top' : '') + '" data-fh-topic="' + esc(x.id) + '"><button type="button" class="fhh-at" data-fh-open="' + esc(x.id) + '"><span class="e">' + esc(x.ic) + '</span><span>' + esc(x.t) + '</span></button>' +
    (top ? steps(x) + '<button type="button" class="fhh-go" data-fh-go="' + esc(x.id) + '">Show me ›</button>' : '') + '</div>';
}
function noneBox(q){
  return '<div class="fhh-none" data-fh-none><b>Didn\'t find it?</b><p>Send your question to the office — they answer you here in the CRM (🆘 My reports).</p>' +
    '<button type="button" class="fhh-ask" data-fh-ask>📨 Send this question to the office</button><div class="fhh-msg" data-fh-askmsg>' + (ST.sent === q && q ? '✅ Sent — the office has it.' : '') + '</div></div>';
}
function paint(){
  if (!EL) return;
  var bd = EL.querySelector('.fhh-bd'), a = ST.app, h = '';
  if (ST.jobFor) {
    var x = byId(ST.jobFor), L = myJobs().filter(function(p){ try { return !x.job || x.job(p); } catch (e) { return false; } });
    h = '<div class="fhh-k">' + esc(x.ic + ' ' + x.t) + ' — which job?</div>' + (L.length ? L.slice(0, 40).map(function(p){ return '<button type="button" class="fhh-job" data-fh-job="' + esc(p.id) + '">' + esc(p.name || p.address || 'Job') + '<small>' + esc([p.address, p.client, p.status].filter(Boolean).join(' · ')) + '</small></button>'; }).join('')
      : '<div class="fhh-more">No open job for that here. Open the job first (◫ Jobs), then try again.</div>') + '<div class="fhh-more"><button type="button" data-fh-back>‹ Back</button></div>';
    bd.innerHTML = h; return;
  }
  var q = s(ST.q);
  if (ST.picked) { var px = byId(ST.picked); if (px) h = answer(px, true); h += '<div class="fhh-more"><button type="button" data-fh-back>‹ All questions</button></div>'; bd.innerHTML = h; return; }
  if (!q) {
    var mine = forApp(a), chips = CHIPS.map(byIdIn(mine)).filter(Boolean);
    mine.forEach(function(x){ if (chips.length < 8 && chips.indexOf(x) < 0 && CHIPS.indexOf(x.id) < 0 && x.id !== 'problem') chips.push(x); });
    h = '<div class="fhh-k">Common questions</div><div class="fhh-chips">' + chips.slice(0, 10).map(function(x){ return '<button type="button" class="fhh-chip" data-fh-pick="' + esc(x.id) + '">' + esc(x.q) + '</button>'; }).join('') + '</div>' +
      '<div class="fhh-k">Everything I can do here (' + mine.length + ')</div>' + mine.map(function(x){ return answer(x, false); }).join('');
    bd.innerHTML = h; return;
  }
  var R = search(q, a);
  h = R.length ? R.map(function(x, i){ return answer(x, i === 0); }).join('') + '<div class="fhh-more">Not it? <button type="button" data-fh-showask>Send this question to the office</button></div>' : noneBox(q);
  if (R.length && ST.ask) h += noneBox(q);
  bd.innerHTML = h;
}
function byId(id){ return list().filter(function(x){ return x.id === id; })[0] || null; }
function byIdIn(L){ return function(id){ return L.filter(function(x){ return x.id === id; })[0] || null; }; }
function onKey(e){ if (e.key === 'Escape' && EL) { e.stopPropagation(); close(); } }
function close(){ if (EL) { EL.remove(); EL = null; } D.removeEventListener('keydown', onKey, true); }
function open(q){
  css(); list();
  ST.app = appNow(); ST.q = s(q); ST.picked = ''; ST.jobFor = ''; ST.ask = false;
  if (EL) EL.remove();
  EL = D.createElement('div'); EL.id = 'gc-fhelp'; EL.setAttribute('role', 'dialog'); EL.setAttribute('aria-label', 'How do I…?'); EL.setAttribute('data-gc-keep', '1'); EL.setAttribute('data-gcnav-ignore', '1'); EL.setAttribute('data-gc-pu-own', '1');   /* a bottom sheet, not a page: the Field's page maker leaves it as it is */
  EL.innerHTML = '<div class="fhh-hd"><b>❓ How do I…?</b><button type="button" class="fhh-x" data-fh-close aria-label="Close">✕</button></div>' +
    '<div class="fhh-sr"><input class="fhh-in" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="300" placeholder="Ask how to do something…" aria-label="Ask how to do something"></div>' +
    '<div class="fhh-bd"></div><div class="fhh-ft"><button type="button" data-fh-report>🆘 Report a problem</button>' + (W._gcReportProb && W._gcReportProb.mine ? '<button type="button" data-fh-mine>📨 My questions & answers</button>' : '') + '</div>';
  var inp = EL.querySelector('.fhh-in'); inp.value = ST.q;
  inp.addEventListener('input', function(){ ST.q = inp.value; ST.picked = ''; ST.jobFor = ''; ST.ask = false; paint(); });
  inp.addEventListener('keydown', function(e){ if (e.key === 'Enter') { e.preventDefault(); try { inp.blur(); } catch (x) {} } });
  EL.addEventListener('click', tap);
  D.body.appendChild(EL);
  D.addEventListener('keydown', onKey, true);
  paint();
  return EL;
}
function say(t, cls){ var m = EL && EL.querySelector('[data-fh-askmsg]'); if (m) { m.textContent = t; m.className = 'fhh-msg ' + (cls || ''); } }
function show(id, pid){
  var x = byId(id); if (!x) return false;
  if (x.job && !pid) { var cj = curJob(); if (cj && x.job(cj)) pid = cj.id; }
  if (x.job && !pid) { if (!EL) open(); ST.jobFor = id; paint(); return true; }
  var p = null; if (pid) { p = myJobs().filter(function(j){ return s(j.id) === s(pid); })[0] || (curJob() && s(curJob().id) === s(pid) ? curJob() : null); if (!p) return false; }
  close();
  try { Array.prototype.forEach.call(D.querySelectorAll('.gc-ra-sheet,.gc-fh-sheet'), function(o){ o.remove(); }); } catch (e) {}
  try { x.go(p); return true; }
  catch (e) { warn(e); open(); ST.picked = id; paint(); var g = EL.querySelector('[data-fh-go]'); if (g) g.insertAdjacentHTML('afterend', '<div class="fhh-msg bad">' + esc('That did not open here: ' + s(e && e.message || e)) + '</div>'); return false; }
}
function ask(){
  var q = s(ST.q), b = EL && EL.querySelector('[data-fh-ask]');
  if (q.length < 3) { say('Type your question in the box above first.', 'bad'); return; }
  var R = W._gcReportProb; if (!R || !R.ask) { say('Sending questions is not on this phone — use 🆘 Report a problem.', 'bad'); return; }
  if (b) b.disabled = true; say('Sending…');
  Promise.resolve(R.ask(q)).then(function(r){
    if (b) b.disabled = false;
    if (r && r.ok) { ST.sent = q; say(r.queued ? '✅ Saved — no signal right now, it goes to the office by itself when you are back online.' : '✅ Sent — the office has it' + (r.told ? ' and was told' : '') + '. Their answer shows up here in the CRM.', 'good'); }
    else say(s(r && r.error) || 'Could not send — try again.', 'bad');
  }, function(){ if (b) b.disabled = false; say('Could not send — try again.', 'bad'); });
}
function tap(e){
  var t = e.target; if (!t || !t.closest) return;
  var b = t.closest('[data-fh-close],[data-fh-pick],[data-fh-open],[data-fh-go],[data-fh-job],[data-fh-back],[data-fh-ask],[data-fh-showask],[data-fh-report],[data-fh-mine]'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  if (b.hasAttribute('data-fh-close')) return close();
  if (b.hasAttribute('data-fh-pick')) { ST.picked = b.getAttribute('data-fh-pick'); return paint(); }
  if (b.hasAttribute('data-fh-open')) { ST.picked = b.getAttribute('data-fh-open'); return paint(); }
  if (b.hasAttribute('data-fh-go')) return show(b.getAttribute('data-fh-go'));
  if (b.hasAttribute('data-fh-job')) { var id = ST.jobFor; ST.jobFor = ''; return show(id, b.getAttribute('data-fh-job')); }
  if (b.hasAttribute('data-fh-back')) { ST.picked = ''; ST.jobFor = ''; return paint(); }
  if (b.hasAttribute('data-fh-showask')) { ST.ask = true; paint(); var n = EL.querySelector('[data-fh-none]'); if (n && n.scrollIntoView) n.scrollIntoView({ block: 'nearest' }); return; }
  if (b.hasAttribute('data-fh-ask')) return ask();
  if (b.hasAttribute('data-fh-report')) { close(); try { W._gcReportProb.open(); } catch (x) { warn(x); } return; }
  if (b.hasAttribute('data-fh-mine')) { close(); try { W._gcReportProb.mine(); } catch (x) { warn(x); } return; }
}

W._gcFieldHelp = {
  open: open, close: close, show: show,
  search: function(q, a){ return search(q, a).map(function(x){ return x.id; }); },
  topics: function(a){ return forApp(a || appNow()).map(function(x){ return { id: x.id, t: x.t, q: x.q, steps: x.st.length, job: !!x.job }; }); },
  all: function(){ return list().map(function(x){ return { id: x.id, t: x.t, r: x.r.slice() }; }); },
  state: function(){ return { built: !!LIST, open: !!(EL && EL.isConnected), app: ST.app, q: ST.q, n: LIST ? LIST.length : 0 }; }
};
})();
