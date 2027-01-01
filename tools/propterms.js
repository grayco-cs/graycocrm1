/* __GC_PATCH_PROPTERMS__ — patch ESTFLOW part 2: every proposal's notes, exclusions, contract clauses, payment terms and lines are the JOB's (owner 12/4).
   "all jobs have different things — all owners aren't doing dumpsters, GCs will, etc. — different rules for everyone" · "payment terms on the
   paperwork default to NET 15, and can be changed per job" · commercial Net 30 · insurance jobs are paid as the carrier pays.
   • The wording is only what the CRM already had: the GrayCo proposal's own Notes / Exclusions / LATE PAYMENT / payment sentence (patch
     ESTIN's _gcBuildGrayCoProposal), the restoration agreements' Direction to Pay and insurance PAYMENT paragraphs, the water / mold papers'
     sentences, the asbestos testing paper's sentence. No new legal text. A type with no wording of its own gets the standard clauses.
   • RULES (data, gc_kv "gc_prop_terms", admin-editable — ⚙ Rules in the builder's panel): each item says its section (note / exclusion /
     clause), which templates (job kinds — tools/portaltpl.js) start it ticked, which customer types it is for (homeowner / GC / property
     manager / commercial owner; none = all), and the words that contradict it (a priced line that matches → unticked, with why). Payment
     terms: the company default (Net 15) and per template (Commercial / GC Net 30). Only an admin edits them; everyone else reads.
   • Per estimate (📐 Estimate Builder → "📋 Terms on this proposal"): customer type, payment terms (Due on receipt / Net 10 / 15 / 30 / 45 /
     custom days), every item as a checkbox + "+ add" for its own text, and the customer's phone. What is ticked is exactly what prints. A
     person's tick / untick / pick is saved on the estimate (estimate.propTerms._fe / payTerms._fe) and never reset by the rules.
   • The paper: itemized lines (desc — qty unit @ $unit = $total), the customer's phone, the ticked notes / exclusions / clauses, the payment
     sentence with the estimate's terms ("Net 15"), LATE PAYMENT only when ticked (its days follow the terms). A proposal already sent (and
     never given terms here) is not re-drawn.
   • The job: made from the estimate → its type from the estimate, the estimate's own prices (no second markup), the PM = the person who made
     it when they are a PM, the customer's phone, the payment terms (payTerms / payTermsDays); an insurance job → drawMode "insurance" (no
     fixed percentages — billed as the carrier pays). Client invoices made for the job after that: due = invoice date + the days.
   API: window._gcPropTerms = { rules, load, saveRules, state, apply, frozen, onSave, mount, editor, jobHook, jobType, lineItems, CATALOG, PAY, TYPES } */
(function(){
'use strict';
if (window.__GC_PATCH_PROPTERMS__) return; window.__GC_PATCH_PROPTERMS__ = true;
var W = window, D = document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function num(v){ var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function r2(v){ return Math.round(num(v) * 100) / 100; }
function money(n){ return '$' + r2(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC PROPTERMS]', e && e.message || e); } catch (x) {} }
function C(){ return W._crm || {}; }
function nowIso(){ return new Date().toISOString(); }
function T(){ return W._gcEstTpl || null; }
var KEY = 'gc_prop_terms', LS = 'gc_prop_terms_v1';
/* every customer portal link as the customer sees it: https://portal.grayco-cs.com/#t=… (a stored crm…/portal.html#t= link still works;
   only what is printed / sent changes). Staff links (crm.grayco-cs.com/#…) are never touched. */
W._gcCustLink = function(u){ u = s(u); return u.replace(/^https:\/\/[^\/\s#?]+\/(?:portal\.html|index\.html)?(#[tg]=)/i, 'https://portal.grayco-cs.com/$1'); };
var SB = 'https://ieeonhpfahmwwecizdut.supabase.co';

/* ── the words (copied from the CRM; see the header) ── */
var RES = 'grayco-resi-portal', COM = 'grayco-commercial', COMGC = 'grayco-commercial-gc', MIT = 'grayco-mitigation', INS = 'grayco-insurance', ENV = 'grayco-environmental', NEW = 'grayco-newcon', ROOFT = 'grayco-roofing';   /* ROOFTPL */
var ALL = ['std', RES, ROOFT, COM, COMGC, MIT, INS, ENV, NEW];
var TPL_LABEL = { std: 'GrayCo standard' }; TPL_LABEL[RES] = 'Residential'; TPL_LABEL[COM] = 'Commercial — GrayCo as subcontractor'; TPL_LABEL[COMGC] = 'Commercial — GrayCo as GC'; TPL_LABEL[MIT] = 'Mitigation'; TPL_LABEL[INS] = 'Insurance'; TPL_LABEL[ENV] = 'Environmental'; TPL_LABEL[NEW] = 'New construction'; TPL_LABEL[ROOFT] = 'Roofing';   /* ROOFTPL */
var TYPES = [['homeowner', 'Homeowner'], ['gc', 'General contractor (GC)'], ['propmgr', 'Property manager'], ['commercial', 'Commercial owner']];
var LATE_TEXT = 'Accounts not paid within the specified 30-day period accrue a late charge of 1.5% per month (18% annual percentage rate) on the past-due balance, or the maximum rate allowed by law, whichever is less, from the original due date until payment is received in full. In any action or proceeding arising out of or relating to this contract, including collection of amounts due, the prevailing party shall be entitled to recover its reasonable attorney fees, collection costs and court costs from the other party.';
var ROOF = 'roof|shingle|reroof|tear-off|tear off|underlayment|ridge vent';   /* a roofing line on the estimate (words; the Roofing add-on set needs one) */
var CATALOG = [
  { id: 'n_hours', sect: 'note', text: 'This proposal is for working hours 8am-5pm', tpls: ['std', COMGC] },
  { id: 'n_warranty', sect: 'note', text: 'Warranty: one (1) year on workmanship from date of Substantial Completion (roofing work: five (5) years), plus full pass-through of manufacturer warranties on materials supplied. Material warranty registration in the Owner\'s name will be performed at closeout.', tpls: ['std'] },
  { id: 'n_insurance', sect: 'clause', text: 'We carry General Liability ($2M aggregate / $1M per occurrence), Auto Liability ($1M), Umbrella Liability ($5M aggregate/$5M per occurrence) and Workers Compensation per state requirements. Certificates of insurance will be furnished prior to mobilization. Increased limits are available at additional cost.', tpls: ['std', COMGC] },
  { id: 'n_sched', sect: 'note', text: 'Scheduling is pending proposal acceptance.', tpls: ['std'] },
  { id: 'n_co', sect: 'note', text: 'All Change orders will be signed and the signed copy will be presented to both parties. Any and all change orders signed and returned by a representative of GC/Ownership will be expected to be paid unless an agreement between both parties (GrayCo Construction Services, LLC & GC/Ownership) is made.', tpls: ['std', COM, COMGC] },
  { id: 'n_drying', sect: 'note', text: 'Drying usually takes 3 to 5 days; GrayCo checks moisture and moves equipment until materials reach the dry standard.', tpls: [] },
  { id: 'n_equip', sect: 'note', text: 'Do not turn off, unplug or move the equipment unless GrayCo tells you to — drying stops when it is off.', tpls: [MIT] },
  { id: 'n_equip_prop', sect: 'note', text: 'Equipment is GrayCo property; loss or damage beyond normal wear while it is in your care may be billed.', tpls: [] },
  { id: 'n_rebuild', sect: 'note', text: 'Repairs (rebuild) of removed materials are a separate scope unless included in your agreement.', tpls: [] },
  { id: 'n_mold', sect: 'note', text: 'Mold can return if moisture returns. Keep humidity under 60 % and fix leaks promptly. GrayCo does not warrant against new moisture problems.', tpls: [] },
  { id: 'n_asbestos', sect: 'note', text: 'Buildings built before 1981 may contain asbestos in drywall joint compound, textured ceilings, flooring and mastic, pipe insulation, siding or roofing. Materials are tested before they are disturbed.', tpls: [] },
  { id: 'x_scope', sect: 'excl', text: 'Anything not included in the above specifications is not included in this proposal. If anything else needs to be included, please specify and we will update the proposal accordingly.', tpls: ['std'] },
  { id: 'x_waste', sect: 'excl', text: 'We will not be responsible for any waste outside of our own.', tpls: ['std'] },
  { id: 'x_dumpster', sect: 'excl', text: 'Dumpsters are excluded from our pricing and should be provided by the GC/owner.', tpls: ['std'], cust: ['gc'], conflict: 'dumpster|roll-off|roll off|haul|dump|debris|disposal|trash|tear-off disposal' },
  { id: 'x_sub_equip', sect: 'excl', text: 'GrayCo does not supply dumpsters or equipment unless specified in this proposal.', tpls: [COM], conflict: 'dumpster|roll-off|roll off|equipment|lift|rental', owner: '12/4' },   /* the owner's own wording (12/4) — GrayCo as a subcontractor */
  { id: 'x_permits', sect: 'excl', text: 'Specialty insurance is not included in this proposal.', tpls: ['std'] },   /* permits: n_permits (owner 12/4) */
  { id: 'n_permits', sect: 'note', text: 'Permits are at cost, paid directly by the homeowner, with no markup.', tpls: ['std', RES, ENV, NEW], conflict: 'permit', owner: '12/4' },
  { id: 'n_permits_ins', sect: 'note', text: 'Permit fees are included in the insurance claim (billed at cost).', tpls: [MIT, INS], conflict: 'permit', drafted: true },   /* the owner 12/4: "insurance permits arent owner paid" */   /* the owner 12/4: "permits at cost, paid directly by the homeowner, no markup — proposals should say exactly that" */
  { id: 'x_bonds', sect: 'excl', text: 'Any bonds are EXCLUDED from the pricing; if required add 4% to the total contract for performance bond. Add 1% for bid bond.', tpls: ['std', COMGC], cust: ['gc', 'commercial'], conflict: 'bond' },
  { id: 'c_late', sect: 'clause', head: 'LATE PAYMENT:', text: LATE_TEXT, tpls: ['std', COM, COMGC, NEW], special: 'late' },
  { id: 'c_draw_due', sect: 'clause', head: 'DRAW PAYMENTS:', text: 'Each draw invoice is due within the payment terms above. If payment is not made when due, GrayCo may suspend or stop work without penalty.', tpls: ['std', RES, COM, COMGC, ENV, NEW], review: 'first sentence new (for owner review); second from the CRM\'s prompt-payment clause' },
  { id: 'c_other_gc', sect: 'note', text: 'Other contractors may not work at the jobsite during GrayCo\'s work unless the Owner requests it in writing and GrayCo agrees in writing.', tpls: [RES], owner: '12/4' },   /* the owner's own wording (12/4: "we do not permit other contractors to work at our jobsite unless agreed upon by GrayCo in written request from owner") */
  { id: 'c_ins_pay', sect: 'clause', head: 'PAYMENT:', text: 'Insurance proceeds shall be endorsed and delivered to Contractor upon receipt. Owner shall pay the deductible amount at the start of the project. Any recoverable depreciation shall be collected by Owner from the insurance company and paid to Contractor upon receipt.', tpls: [INS] },
  { id: 'c_ins_dtp', sect: 'clause', head: 'DIRECTION TO PAY (NOT AN ASSIGNMENT OF BENEFITS)', text: 'Owner directs their insurance company to include GrayCo Construction Services, LLC as a co-payee on claim payments for the covered work Contractor performs under this Agreement. This is a direction to pay only. It is NOT an assignment of Owner\'s policy, claim or benefits, and Owner keeps all rights under the policy. Owner authorizes Contractor to communicate with the insurance company about the scope and price of Contractor\'s work and to submit estimates, photographs, invoices and supplements. Contractor does not adjust, negotiate or settle Owner\'s claim, is not a public adjuster, and will not pay, waive or rebate Owner\'s deductible. If Owner chooses to assign the right to receive payment, Owner may sign the separate, optional Assignment of Benefits form; signing it is not required to hire Contractor. Owner may revoke this direction in writing at any time; revocation does not change what Owner owes for work already performed.', tpls: [INS, MIT] },
  /* patch ESTFLOW (owner 12/4, second pass: "dont talk about prices for things in exclusions and roofs arent in all residential jobs … lean more on
     prompt payment … not included isnt included"): short generic residential lines, payment-centered notes, NO $ in notes / exclusions
     ({due} = the job's own payment terms), and a Roofing add-on set ticked only when the estimate has roofing lines (need: words). */
  { id: 'r_x_scope', sect: 'excl', text: 'Anything not listed in the scope above is not included.', tpls: [RES], drafted: true },
  { id: 'p_n_due', sect: 'note', text: 'Payment is due {due} of each invoice.', tpls: [RES, COM, COMGC, MIT, INS, ENV, NEW], drafted: true },
  { id: 'p_n_draws', sect: 'note', text: 'Draws are billed as the work reaches each stage.', tpls: [RES, COM, COMGC, ENV], drafted: true },
  { id: 'p_n_pause', sect: 'note', text: 'Work may pause if a draw is past due.', tpls: [RES, COM, COMGC, ENV, NEW], drafted: true },
  { id: 'p_n_methods', sect: 'note', text: 'We accept check, cash or card.', tpls: [RES, MIT, INS, ENV, NEW], drafted: true },
  /* patch ESTFLOW (owner 12/4): each job type's own exclusions and notes — scope wording DRAFTED for the owner to review (the CRM's own wording kept where it already covers an item: n_hours, n_co, n_equip, x_bonds, x_sub_equip, c_other_gc) */
  { id: 'r_x_deck', sect: 'excl', text: 'Rotted decking/sheathing beyond what\'s listed is replaced at {osb} per sheet of OSB installed (labor and material), only with the Owner\'s OK.', tpls: [], conflict: 'decking|sheathing|osb|plywood', drafted: true },
  { id: 'r_x_interior', sect: 'excl', text: 'Interior repairs (drywall, paint, ceilings) unless listed.', tpls: [], conflict: 'drywall|paint|ceiling', drafted: true },
  { id: 'r_x_gutters', sect: 'excl', text: 'Gutters, skylights, chimneys and satellite dishes unless listed.', tpls: [], conflict: 'gutter|skylight|chimney|satellite', drafted: true },
  { id: 'r_x_permits', sect: 'excl', text: 'HOA approvals unless listed.', tpls: [], conflict: 'hoa', drafted: true },
  { id: 'r_x_moving', sect: 'excl', text: 'Moving furniture and personal items.', tpls: [RES], conflict: 'furniture|move out|pack-out|packout', drafted: true },
  { id: 'r_x_landscape', sect: 'excl', text: 'Landscaping damage from normal debris fall (we use tarps and a magnet sweep).', tpls: [], conflict: 'landscap', drafted: true },
  { id: 'r_x_hidden', sect: 'excl', text: 'Hidden or unforeseen conditions found after work starts are extra, and only with the Owner\'s written OK.', tpls: [RES], drafted: true },
  { id: 'r_n_weather', sect: 'note', text: 'Work days are weather-dependent.', tpls: [], drafted: true },
  { id: 'r_n_pets', sect: 'note', text: 'Please keep pets and children away from the work area.', tpls: [], drafted: true },
  { id: 'r_n_power', sect: 'note', text: 'Owner to provide access to power and water.', tpls: [], drafted: true },
  { id: 'r_n_colors', sect: 'note', text: 'Colors and materials are chosen at signing; changes after ordering may add cost.', tpls: [], drafted: true },
  { id: 'cs_x_permits', sect: 'excl', text: 'Permits, bonds and fees unless specified.', tpls: [COM], conflict: 'permit|bond', drafted: true },
  { id: 'cs_x_eng', sect: 'excl', text: 'Engineering, design and stamped drawings.', tpls: [COM], conflict: 'engineer|design|stamped|drawings', drafted: true },
  { id: 'cs_x_trades', sect: 'excl', text: 'Work by other trades.', tpls: [COM], drafted: true },
  { id: 'cs_x_overtime', sect: 'excl', text: 'Overtime/after-hours or phased work unless specified.', tpls: [], conflict: 'overtime|after-hours|after hours|phased', drafted: true },
  { id: 'cs_x_testing', sect: 'excl', text: 'Testing and special inspections.', tpls: [], conflict: 'testing|special inspection', drafted: true },
  { id: 'cs_x_temp', sect: 'excl', text: 'Temporary utilities and site security.', tpls: [], conflict: 'temporary|temp power|site security', drafted: true },
  { id: 'cs_x_risk', sect: 'excl', text: 'Builder\'s risk insurance.', tpls: [], conflict: 'builder\'s risk|builders risk', drafted: true },
  { id: 'cs_x_damage', sect: 'excl', text: 'Repairs to damage caused by others.', tpls: [], drafted: true },
  { id: 'cs_n_plans', sect: 'note', text: 'Price is based on the plans/specs and addenda listed.', tpls: [COM], drafted: true },
  { id: 'cs_n_sched', sect: 'note', text: 'Schedule to be coordinated with the GC.', tpls: [], drafted: true },
  { id: 'cs_n_ret', sect: 'note', text: 'Retainage per the payment schedule.', tpls: [COM], drafted: true },
  { id: 'cg_x_ofe', sect: 'excl', text: 'Owner-furnished equipment and items.', tpls: [COMGC], drafted: true },
  { id: 'cg_x_haz', sect: 'excl', text: 'Hazardous material testing and abatement unless listed.', tpls: [COMGC], conflict: 'abatement|asbestos|lead test|hazardous', drafted: true },
  { id: 'cg_x_util', sect: 'excl', text: 'Utility company fees and impact/tap fees.', tpls: [COMGC], conflict: 'tap fee|impact fee|utility fee', drafted: true },
  { id: 'cg_x_design', sect: 'excl', text: 'Design changes after signing.', tpls: [], drafted: true },
  { id: 'cg_x_ffe', sect: 'excl', text: 'Furniture, fixtures and equipment (FF&E) unless listed.', tpls: [], conflict: 'ff&e|furniture|fixtures and equipment', drafted: true },
  { id: 'cg_x_lowv', sect: 'excl', text: 'Low-voltage, data and security unless listed.', tpls: [], conflict: 'low-voltage|low voltage|data|security', drafted: true },
  { id: 'cg_x_under', sect: 'excl', text: 'Unforeseen underground conditions.', tpls: [], drafted: true },
  { id: 'cg_x_risk', sect: 'excl', text: 'Builder\'s risk unless listed.', tpls: [], conflict: 'builder\'s risk|builders risk', drafted: true },
  { id: 'cg_n_site', sect: 'note', text: 'GrayCo provides site supervision, dumpsters and site cleanup.', tpls: [COMGC], drafted: true },
  { id: 'cg_n_owner', sect: 'note', text: 'Owner to provide timely decisions and approvals.', tpls: [COMGC], drafted: true },
  { id: 'm_x_rebuild', sect: 'excl', text: 'Rebuild and repair work: separate estimate after drying.', tpls: [MIT], conflict: 'rebuild|drywall install|reconstruction', drafted: true },
  { id: 'm_x_contents', sect: 'excl', text: 'Contents pack-out and cleaning unless listed.', tpls: [MIT], conflict: 'pack-out|packout|contents', drafted: true },
  { id: 'm_x_mold', sect: 'excl', text: 'Mold remediation unless listed.', tpls: [MIT], conflict: 'mold remediation|mold', drafted: true },
  { id: 'm_x_haz', sect: 'excl', text: 'Hazardous material testing and abatement (lead/asbestos) if found.', tpls: [], conflict: 'asbestos|lead', drafted: true },
  { id: 'm_x_source', sect: 'excl', text: 'Plumbing or roof repairs to stop the source unless listed.', tpls: [MIT], conflict: 'plumb|roof repair|leak repair', drafted: true },
  { id: 'm_x_pre', sect: 'excl', text: 'Damage from pre-existing conditions.', tpls: [], drafted: true },
  { id: 'm_n_emerg', sect: 'note', text: 'Emergency service; work begins on arrival.', tpls: [], drafted: true },
  { id: 'm_n_docs', sect: 'note', text: 'Moisture readings and photos are documented for your insurance.', tpls: [MIT], drafted: true },
  { id: 'm_n_bill', sect: 'note', text: 'Billed a small amount at the start and the insurance-approved balance when mitigation is complete.', tpls: [MIT], drafted: true },
  { id: 'm_n_ded', sect: 'note', text: 'The Owner remains responsible for the deductible and any amount insurance doesn\'t pay.', tpls: [MIT], drafted: true },
  { id: 'i_x_notappr', sect: 'excl', text: 'Items not approved by the insurance carrier unless the Owner agrees in writing to pay for them.', tpls: [INS], drafted: true },
  { id: 'i_x_upgr', sect: 'excl', text: 'Upgrades beyond like-kind-and-quality (billed separately).', tpls: [INS], conflict: 'upgrade', drafted: true },
  { id: 'i_x_code', sect: 'excl', text: 'Code upgrades unless approved by the carrier.', tpls: [INS], conflict: 'code upgrade', drafted: true },
  { id: 'i_x_contents', sect: 'excl', text: 'Contents unless listed.', tpls: [], conflict: 'contents', drafted: true },
  { id: 'i_x_mortgage', sect: 'excl', text: 'Mortgage company endorsement delays.', tpls: [], drafted: true },
  { id: 'i_n_scope', sect: 'note', text: 'Scope and price follow the carrier\'s approved estimate; supplements are submitted as needed.', tpls: [INS], drafted: true },
  { id: 'i_n_ded', sect: 'note', text: 'The Owner pays the deductible.', tpls: [INS], drafted: true },
  { id: 'i_n_pay', sect: 'note', text: 'Payments follow the carrier\'s releases.', tpls: [INS], drafted: true },
  { id: 'i_n_adj', sect: 'note', text: 'GrayCo will work with your adjuster.', tpls: [], drafted: true },
  { id: 'i_n_dtp', sect: 'note', text: 'Direction to pay applies where signed.', tpls: [], drafted: true },
  { id: 'e_x_rebuild', sect: 'excl', text: 'Rebuild and restoration after abatement unless listed.', tpls: [ENV], conflict: 'rebuild|restoration|drywall|paint', drafted: true },
  { id: 'e_x_testing', sect: 'excl', text: 'Testing beyond the listed samples.', tpls: [ENV], drafted: true },
  { id: 'e_x_disposal', sect: 'excl', text: 'Disposal fees above the listed quantities.', tpls: [], drafted: true },
  { id: 'e_x_areas', sect: 'excl', text: 'Work in areas not listed in the survey.', tpls: [ENV], drafted: true },
  { id: 'e_x_struct', sect: 'excl', text: 'Structural repairs.', tpls: [], conflict: 'structural', drafted: true },
  { id: 'e_n_rules', sect: 'note', text: 'Work follows federal/state lead and asbestos rules.', tpls: [ENV], drafted: true },
  { id: 'e_n_forms', sect: 'note', text: 'Required forms must be signed before work starts.', tpls: [ENV], drafted: true },
  { id: 'e_n_area', sect: 'note', text: 'The area is restricted during work; occupants must stay out until clearance.', tpls: [ENV], drafted: true },
  { id: 'e_n_clear', sect: 'note', text: 'Clearance testing per scope.', tpls: [], drafted: true },
  { id: 'e_n_waste', sect: 'note', text: 'Waste is disposed of at licensed facilities with manifests.', tpls: [], drafted: true },
  { id: 'nc_x_land', sect: 'excl', text: 'Land, survey, soil testing and engineering unless listed.', tpls: [NEW], conflict: 'survey|soil test|engineer', drafted: true },
  { id: 'nc_x_tap', sect: 'excl', text: 'Utility tap/impact fees.', tpls: [NEW], conflict: 'tap fee|impact fee', drafted: true },
  { id: 'nc_x_site', sect: 'excl', text: 'Driveways, landscaping, fencing and irrigation unless listed.', tpls: [NEW], conflict: 'driveway|landscap|fenc|irrigation', drafted: true },
  { id: 'nc_x_appl', sect: 'excl', text: 'Appliances and window treatments unless listed.', tpls: [], conflict: 'appliance|window treatment|blinds', drafted: true },
  { id: 'nc_x_changes', sect: 'excl', text: 'Owner changes after selections.', tpls: [NEW], drafted: true },
  { id: 'nc_x_rock', sect: 'excl', text: 'Rock excavation and unsuitable soils.', tpls: [], conflict: 'rock excavation|rock', drafted: true },
  { id: 'nc_n_dep', sect: 'note', text: '20% deposit before work begins.', tpls: [NEW], drafted: true },
  { id: 'nc_n_insp', sect: 'note', text: 'Draws are tied to passed inspections.', tpls: [NEW], drafted: true },
  { id: 'nc_n_sel', sect: 'note', text: 'Selections are due by the dates in the schedule.', tpls: [], drafted: true },
  { id: 'nc_n_allow', sect: 'note', text: 'Allowances are listed; overages are billed as change orders.', tpls: [NEW], drafted: true },
  { id: 'nc_n_sched', sect: 'note', text: 'Schedule depends on inspections and weather.', tpls: [], drafted: true },
  /* the Roofing add-on set (after each template's own lines) */
  { id: 'rf_x_deck', sect: 'excl', addon: 'Roofing', text: 'Rotted decking or sheathing beyond what is listed is replaced only with the Owner\'s OK, as a change order.', tpls: ['std', RES, COM, COMGC, INS, NEW], need: ROOF, conflict: 'decking|sheathing|osb|plywood', drafted: true },
  { id: 'rf_x_drip', sect: 'excl', addon: 'Roofing', text: 'Drip edge and flashing replacement unless listed.', tpls: ['std', RES, COM, COMGC, INS, NEW], need: ROOF, conflict: 'drip|flashing', drafted: true },
  { id: 'rf_x_gutters', sect: 'excl', addon: 'Roofing', text: 'Gutters, skylights and satellite dishes unless listed.', tpls: ['std', RES, COM, COMGC, INS, NEW], need: ROOF, conflict: 'gutter|skylight|satellite', drafted: true },
  { id: 'rf_x_layers', sect: 'excl', addon: 'Roofing', text: 'Extra layers of old roofing beyond what is listed.', tpls: ['std', RES, COM, COMGC, INS, NEW], need: ROOF, conflict: 'layer', drafted: true },
  { id: 'rf_n_yard', sect: 'note', addon: 'Roofing', text: 'We protect landscaping with tarps and run a magnet sweep for nails.', tpls: ['std', RES, COM, COMGC, INS, NEW], need: ROOF, drafted: true },
];
/* ROOFTPL (owner 12/7: "a template for roofing specifically not just residential"): GrayCo — Roofing's lines. The payment lines, the scope and
   hidden-conditions lines, the roofing notes / exclusions above (the warranty's roofing years; decking without a price — r_x_deck prints one —
   and one gutters / landscaping line each) and two drafted roof lines for the owner to review. No $ in notes or exclusions. */
CATALOG.push({ id: 'rf_x_struct', sect: 'excl', text: 'Structural repairs to rafters, trusses or roof framing unless listed.', tpls: [ROOFT], conflict: 'rafter|truss|framing|structural', drafted: true },
  { id: 'rf_n_attic', sect: 'note', text: 'Dust and nails can fall into the attic during tear-off; please cover or move items stored there.', tpls: [ROOFT], drafted: true });
var ROOF_SET = ['n_warranty', 'n_permits', 'c_draw_due', 'c_other_gc', 'r_x_scope', 'r_x_hidden', 'p_n_due', 'p_n_draws', 'p_n_pause', 'p_n_methods', 'r_x_interior', 'r_x_gutters', 'r_x_permits',
  'r_x_landscape', 'r_n_weather', 'r_n_pets', 'r_n_power', 'r_n_colors', 'rf_x_deck', 'rf_x_drip', 'rf_x_layers'];
CATALOG.forEach(function(c){ if (ROOF_SET.indexOf(c.id) >= 0 && c.tpls.indexOf(ROOFT) < 0) c.tpls.push(ROOFT); });
var PAY = [['receipt', 'Due on receipt', 0], ['net10', 'Net 10', 10], ['net15', 'Net 15', 15], ['net30', 'Net 30', 30], ['net45', 'Net 45', 45], ['custom', 'Custom (days)', null]];
var PAY_TPL = {}; PAY_TPL[COM] = 'net30'; PAY_TPL[COMGC] = 'net30';   /* the owner 12/4: Commercial / GC Net 30, every other type Net 15 */
var PAY_SENTENCE = 'If Project is accepted our payment terms are a net 30 Payment schedule.';

/* ── the rules (built in + an admin's saved record, which always wins) ── */
var S = { saved: null, loaded: false };
function lsGet(k){ try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
function lsSet(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function creds(){ try { return { u: (localStorage.getItem('grayco_sb_url') || SB).replace(/\/$/, ''), k: localStorage.getItem('grayco_sb_key') || '' }; } catch (e) { return { u: SB, k: '' }; } }
function kvRead(key){
  var c = creds(), h = c.k ? { apikey: c.k, Authorization: 'Bearer ' + c.k } : {};
  return W.fetch(c.u + '/rest/v1/gc_kv?select=value&key=eq.' + encodeURIComponent(key), { headers: h, cache: 'no-store' })
    .then(function(r){ return r.ok ? r.json() : null; }, function(){ return null; })
    .then(function(rows){ if (!Array.isArray(rows)) return undefined; var v = rows[0] ? rows[0].value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v; });
}
function kvWrite(key, value){
  var c = creds(), h = { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }; if (c.k) { h.apikey = c.k; h.Authorization = 'Bearer ' + c.k; }
  try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow('proposal rules'); } catch (e) {}
  later(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500);
  return W.fetch(c.u + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: h, body: JSON.stringify({ key: key, value: value, updated_at: nowIso() }) }).then(function(r){ return !!(r && r.ok); }, function(){ return false; });
}
function load(){ return kvRead(KEY).then(function(v){ if (v && typeof v === 'object' && Array.isArray(v.items)) { S.saved = v; lsSet(LS, v); } S.loaded = true; return rules(); }, function(){ return rules(); }); }
function rules(){
  var sv = S.saved || lsGet(LS) || {}, by = {}, items = [];
  arr(sv.items).forEach(function(x){ if (x && x.id) by[x.id] = x; });
  CATALOG.forEach(function(c){ var x = by[c.id] ? Object.assign({}, c, by[c.id]) : Object.assign({}, c); delete by[c.id]; items.push(x); });
  Object.keys(by).forEach(function(k){ items.push(Object.assign({ sect: 'note', tpls: [], cust: [] }, by[k])); });
  var payTpl = Object.assign({}, PAY_TPL, sv.payTpl && typeof sv.payTpl === 'object' ? sv.payTpl : {});
  return { items: items.filter(function(x){ return !x.deleted && s(x.text); }), all: items, payDefault: payKey(sv.payDefault) ? s(sv.payDefault) : 'net30', payTpl: payTpl,   /* patch PROPFIX (owner 12/4): the GrayCo default starts at Net 30 — an admin sets it (⚙ Rules) */ updatedAt: s(sv.updatedAt), by: s(sv.by) };
}
function payKey(k){ return PAY.filter(function(p){ return p[0] === s(k) && p[0] !== 'custom'; })[0] || null; }
/* patch PROPFIX (owner 12/4): each person who writes proposals keeps their OWN payment terms default (e.g. draws Net 15, the final payment
   due on completion) — one record per person, by their sign-in e-mail; by role, never by name. Their new proposals start with it. */
var PREF = 'gc_pay_pref:', SP = { who: '', v: null, loaded: false };
function meEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meUser(){ var m = meEmail(); return m ? arr(C().users).filter(function(x){ return x && low(x.email) === m; })[0] || null : null; }
function canOnComp(){ if (isAdmin()) return true; var r = ''; try { r = T() && T().roleOf ? T().roleOf(meUser() || {}) : ''; } catch (x) {} var r2 = ''; try { r2 = String((meUser() || {}).role || ''); } catch (x) {} return ['owner', 'admin', 'estimator', 'pm', 'apm'].indexOf(r) >= 0 || /project manager|\bapm\b|assistant p|estimat/i.test(r2); }   /* patch GCDOCS-PAYC: PMs / APMs / estimators / admins (by role) */
function canPref(){ if (!meEmail()) return false; if (isAdmin()) return true; var r = ''; try { r = T() && T().roleOf ? T().roleOf(meUser() || {}) : ''; } catch (x) {} return ['owner', 'admin', 'estimator', 'office', 'pm', 'apm'].indexOf(r) >= 0 || /project manager|\bapm\b|assistant p|estimat/i.test(s((meUser() || {}).role)); }   /* patch PAYTERMS2: + APMs */
/* patch PAYTERMS2 (owner 12/17): the record also keeps the person's terms (draw | oncomp = pay on completion) and due days (15 | 30, default 15) */
function prefOk(v){ if (!v || typeof v !== 'object') return null; var k = s(v.pay), tm = v.terms === 'oncomp' ? 'oncomp' : (v.terms === 'draw' ? 'draw' : ''), du = num(v.due) === 30 ? 30 : 15; if (tm === 'oncomp') k = 'net' + du;
  var okP = !!(payKey(k) || (k === 'custom' && num(v.days) >= 0)); if (!okP && !tm) return null;
  return { pay: okP ? k : '', days: !okP ? 0 : k === 'custom' ? Math.max(0, Math.round(num(v.days))) : payKey(k)[2], final: tm === 'oncomp' || v.final === 'completion' ? 'completion' : '', terms: tm, due: du, at: s(v.at), by: s(v.by) }; }
function prefFor(email){ email = low(email); if (!email) return Promise.resolve(null); return kvRead(PREF + email).then(function(v){ return prefOk(v); }, function(){ return null; }); }   /* patch PAYTERMS2 */
function savePrefFor(email, v){ email = low(email); if (!email) return Promise.resolve(false); if (email === meEmail()) return savePref(v); var p = prefOk(v); if (!p || !isAdmin()) return Promise.resolve(false); p.at = nowIso(); p.by = meEmail(); return kvWrite(PREF + email, p); }   /* patch PAYTERMS2: an admin sets any staff member's default */
function myPref(){ var m = meEmail(); if (!m) return null; if (SP.who !== m) { SP.who = m; SP.loaded = false; var c = lsGet('gc_pay_pref_me'); SP.v = c && c.who === m ? prefOk(c.v) : null; loadPref(); } return SP.v; }
function loadPref(){ var m = meEmail(); if (!m) return Promise.resolve(null); return kvRead(PREF + m).then(function(v){ if (v !== undefined && meEmail() === m) { SP.v = prefOk(v); SP.loaded = true; lsSet('gc_pay_pref_me', { who: m, v: SP.v }); try { paint(); } catch (x) {} } return SP.v; }, function(){ return SP.v; }); }
function savePref(v){
  var m = meEmail(), p = prefOk(v); if (!m || !p || !canPref()) return Promise.resolve(false);
  p.at = nowIso(); p.by = m; SP.who = m; SP.v = p; lsSet('gc_pay_pref_me', { who: m, v: p });
  return kvWrite(PREF + m, p);
}
function prefLabel(p){ if (!p) return ''; if (p.terms === 'oncomp') return '✅ Pay on completion — due in ' + (num(p.due) === 30 ? 30 : 15) + ' days'; return p.pay ? payLabel(p.pay, p.days) + (p.final === 'completion' ? ' · final payment on completion' : '') : '📅 Draw schedule (GrayCo terms)'; }   /* patch PAYTERMS2 */
function prefPay(p){ return p && p.pay ? { key: p.pay, days: p.days, final: p.final, mode: p.terms === 'oncomp' ? 'oncomp' : '', _fe: true, by: 'mine', at: nowIso() } : null; }   /* patch PAYTERMS2: a terms-only record keeps GrayCo's payment terms */
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }

/* ── the job, the customer, the lines ── */
function proj(pid){ pid = s(pid); return pid ? arr(C().projects).filter(function(p){ return p && s(p.id) === pid; })[0] || null : null; }
function jobOf(e){ try { if (T() && T().jobOfEst) return T().jobOfEst(e); } catch (x) {} return proj(e && (e.pid || e.projectId || e.jobId)); }
function custRec(name){ var n = low(name); return n ? arr(C().customers).filter(function(c){ return c && (low(c.name) === n || low(c.company) === n); })[0] || null : null; }
function typeWord(t){
  t = low(t); if (!t) return '';
  if (/general contractor|\bgc\b|builder|contractor/.test(t)) return 'gc';
  if (/property|manag|landlord|realty|hoa/.test(t)) return 'propmgr';
  if (/home|resid|individual|owner-occupant/.test(t)) return 'homeowner';
  if (/commercial|business|company|church|school|government|retail|owner/.test(t)) return 'commercial';
  return '';
}
function kindOf(p, e){ try { return T() && T().kindOf ? T().kindOf(p, e) : 'residential'; } catch (x) { return 'residential'; } }
function comJob(p, e){ try { return !!(T() && T().comJob && T().comJob(p, e)); } catch (x) { return false; } }   /* ROOFTPL */
/* the customer type the rules start from (a person's pick on the estimate wins) */
function custAuto(e, p){
  var name = s(e.client || e.gc || (p && p.client)), c = custRec(name);
  var t = typeWord(p && (p.customerType || p.clientType)) || typeWord(e.customerType) || typeWord(c && (c.type || c.customerType || c.category));
  if (t) return t;
  var k = kindOf(p, e);
  if (k === 'commercial' || k === 'newcon' || (k === 'roofing' && comJob(p, e))) return /construct|builders?\b|contract|general/i.test(name) ? 'gc' : 'commercial';   /* ROOFTPL: a commercial roof job */
  if (/propert|management|realty|apartments|rentals?\b/i.test(name)) return 'propmgr';
  return 'homeowner';
}
function tplKey(e, id){
  if (id) return s(id);
  var pt = s(e && e.proposalTemplate); if (pt) return pt;
  try { var t = T() && T().forEst(e); return t ? t.id : 'std'; } catch (x) { return 'std'; }
}
function lineCharge(l){
  if (l.charge != null && s(l.charge) !== '') return num(l.charge);
  if (l.sell != null) return num(l.sell);
  try { if (typeof W.lineCharge === 'function' && l.cost != null) return num(W.lineCharge(l)); } catch (x) {}
  return num(l.cost) * (num(l.qty) || 1);
}
/* the customer's lines at the estimate's own prices (scaled to its total when the CRM's total says otherwise — never a second markup) */
function lineItems(e){
  var L = arr(e && e.lines).filter(function(l){ return l && typeof l === 'object' && !l.hidden && !l.internal; }).map(function(l){ return { l: l, c: lineCharge(l), q: num(l.qty) || 1 }; });
  var sum = L.reduce(function(a, x){ return a + x.c; }, 0), tot = num(e && (e.totalCharge || e.quoteTotal || e.total));
  if (tot > 0 && sum > 0 && Math.abs(sum - tot) > 1) { var f = tot / sum; L.forEach(function(x){ x.c = r2(x.c * f); }); }
  return L.map(function(x){
    var l = x.l, unit = s(l.unit).replace(/^per\s+/i, ''), up = num(l.unitPrice);
    if (!(up > 0) || Math.abs(up * x.q - x.c) > 0.02) up = x.q ? r2(x.c / x.q) : x.c;
    var d = s(l.desc).replace(/^❓\s*/, '').replace(/\s*@\s*\$[\d.,]+(\/\w+)?/g, '').replace(/\s+-{1,2}\s+[\d,.]+\s*[A-Za-z][\w ./]*$/, '').replace(/\s+/g, ' ').trim() || s(l.cat) || 'Work item';
    return { desc: d, cat: s(l.cat), qty: x.q, lump: l.src === 'bring' && Math.abs(r2(up) * x.q - x.c) > 0.02 /* patch ESTPASTE: never a unit price that does not multiply to its total */, unit: unit, unitPrice: up, charge: r2(x.c), unpriced: l.unpriced === true || /^❓/.test(s(l.desc)), incl: l.incl === true };
  });
}
function lineText(x){
  if (x.unpriced || x.incl) return x.desc;
  var u = x.unit && !/^(ls|lump\s*sum|ea|each)$/i.test(x.unit) ? x.unit : '';
  if (x.lump) return x.desc + ' — ' + (+x.qty.toFixed(2)) + ' ' + (u || 'EA') + ' = ' + money(x.charge);   /* patch ESTPASTE */
  if (x.qty !== 1 || u) return x.desc + ' — ' + (+x.qty.toFixed(2)) + (u ? ' ' + u : '') + ' @ ' + money(x.unitPrice) + (u ? '/' + u : ' each') + ' = ' + money(x.charge);
  return x.desc + ' — ' + money(x.charge);
}
function wordsRe(w){ var a = s(w).split(/[|,]/).map(s).filter(Boolean).map(function(x){ return x.replace(/[.*+?^${}()[\]\\]/g, '\\$&'); }); return a.length ? new RegExp('(^|[^a-z])(' + a.join('|') + ')', 'i') : null; }
function priced(e){ return lineItems(e).filter(function(x){ return !x.unpriced && x.charge > 0; }); }

/* ── what this estimate prints ── */
function payOf(e, key){
  var pt = e && e.payTerms && typeof e.payTerms === 'object' ? e.payTerms : null, R = rules();
  if (pt && (pt._fe || pt.by === 'person')) { var d = pt.key === 'custom' ? Math.max(0, Math.round(num(pt.days))) : (payKey(pt.key) || [0, 0, 15])[2]; return { key: pt.key, days: d, label: payLabel(pt.key, d), person: true, final: pt.final === 'completion' ? 'completion' : '', by: s(pt.by) }; }
  var k = R.payTpl[key] || R.payDefault, P = payKey(k) || payKey('net30');
  return { key: P[0], days: P[2], label: P[1], person: false, final: '' };
}
function payLabel(k, d){ if (k === 'receipt' || (k === 'custom' && !d)) return 'Due on receipt'; var P = payKey(k); return P ? P[1] : 'Net ' + d; }
function frozen(e){
  if (!e || e.propTerms || (e.payTerms && e.payTerms._fe)) return false;
  if (/upload|email/i.test(s(e.source)) && /^sent/i.test(s(e.status)) && !(s(e.sentAt) || s(e._sentAt) || s(e.pdfAt) || s(e.pdfDocId))) return false;   /* patch PROPFIX: the reader's "sent" is the paper's, not a CRM proposal */
  return !!(s(e.sentAt) || s(e._sentAt) || s(e.pdfAt) || s(e.pdfDocId) || /^(sent|won|signed|accepted|contract)/i.test(s(e.status)));
}
/* patch ESTKEEP: which job types an item belongs to (its templates; the never-ticked ones by their family), and this job's own types */
var FAM = { r_: [RES, ROOFT], cs: [COM], cg: [COMGC], m_: [MIT], i_: [INS], e_: [ENV], nc: [NEW] },
  FAMX = { n_drying: [MIT], n_equip_prop: [MIT], n_rebuild: [MIT], n_mold: [MIT], n_asbestos: [MIT, ENV], x_dumpster: [COM, COMGC], x_bonds: [COM, COMGC], n_permits: [RES, ROOFT, ENV, NEW] },
  ROOFX = { r_x_deck: 1, r_x_gutters: 1, r_x_landscape: 1 }, TWIN = { r_x_scope: 'x_scope', x_dumpster: 'x_sub_equip', nc_n_dep: '*', cs_x_permits: 'x_bonds' },
  KWORD = {}; KWORD[RES] = 'residential'; KWORD[ROOFT] = 'roofing'; KWORD[COM] = 'commercial'; KWORD[COMGC] = 'commercial'; KWORD[MIT] = 'mitigation'; KWORD[INS] = 'insurance'; KWORD[ENV] = 'environmental'; KWORD[NEW] = 'new construction';
function jobFams(key, e, p){
  var com = function(){ var r = null; try { r = T() && T().comRole ? T().comRole(p, e) : null; } catch (x) {} return r && r.role === 'gc' ? COMGC : COM; }, k = kindOf(p, e), F;
  if (key === ROOFT) F = [ROOFT, comJob(p, e) ? com() : RES]; else if (key !== 'std' && KWORD[key]) F = [key];
  else F = k === 'roofing' ? [ROOFT, comJob(p, e) ? com() : RES] : [{ commercial: com(), mitigation: MIT, insurance: INS, environmental: ENV, newcon: NEW }[k] || RES];
  if (F.indexOf(INS) < 0 && insKindPT(e, p, { kind: k })) F.push(INS);
  return F;
}
function famsOf(it){ var id = s(it.id); if (FAMX[id]) return FAMX[id]; if (arr(it.tpls).indexOf('std') >= 0) return null; var L = arr(it.tpls); return L.length ? L : FAM[id.slice(0, 2)] || null; }   /* null = any job */
function state(e, id){
  e = e || {}; var p = jobOf(e), key = tplKey(e, id), R = rules(), pt = e.propTerms && typeof e.propTerms === 'object' ? e.propTerms : {};
  var fe = pt._fe && typeof pt._fe === 'object' ? pt._fe : {};
  var cust = pt.custBy === 'person' && s(pt.cust) ? s(pt.cust) : custAuto(e, p);
  var pl = priced(e), items = [];
  var PY = payOf(e, key), dueWords = PY.days ? 'within ' + PY.label : 'on receipt';
  var base = R.items.slice(), JF = jobFams(key, e, p), mine = function(it){ var F = famsOf(it); return !F || F.some(function(f){ return JF.indexOf(f) >= 0; }); }, roofOn = null, isRoof = function(){ if (roofOn == null) { var re = wordsRe(ROOF); roofOn = JF.indexOf(ROOFT) >= 0 || lineItems(e).some(function(x){ return re.test(x.desc + ' ' + x.cat); }) || re.test(s(e.name) + ' ' + s(e.jobType)); } return roofOn; };
  /* an admin's saved company template lists (⚙ Proposal template) and the template's own Notes / Exclusions — items of that template, ticked */
  try { var et = W._gcEstin && W._gcEstin.template ? W._gcEstin.template() : {}; arr(et.notes).map(s).filter(Boolean).forEach(function(t, i){ base.push({ id: 'co_n' + i, sect: 'note', text: t, tpls: ALL.slice() }); }); arr(et.exclusions).map(s).filter(Boolean).forEach(function(t, i){ base.push({ id: 'co_x' + i, sect: 'excl', text: t, tpls: ALL.slice() }); }); } catch (x) {}
  try { var tt = T() && key !== 'std' ? T().get(key) : null; if (tt && !tt.builtin) { arr(tt.notes).map(s).filter(Boolean).forEach(function(t, i){ base.push({ id: 'tp_n' + i, sect: 'note', text: t, tpls: [key] }); }); arr(tt.exclusions).map(s).filter(Boolean).forEach(function(t, i){ base.push({ id: 'tp_x' + i, sect: 'excl', text: t, tpls: [key] }); }); } } catch (x) {}
  base.forEach(function(it){
    var why = '', on = arr(it.tpls).indexOf(key) >= 0 && (!arr(it.cust).length || arr(it.cust).indexOf(cust) >= 0);
    if (key === 'std') {   /* the GrayCo standard paper on this type of job: its type's own notes and exclusions too, never another type's */
      if (on && it.id === 'n_permits' && !mine(it)) on = false;
      if (!on && it.sect !== 'clause' && !arr(it.cust).length && !TWIN[it.id] && arr(it.tpls).some(function(k){ return JF.indexOf(k) >= 0; })) on = true;
    }
    var re = wordsRe(it.conflict), hit = re ? pl.filter(function(x){ return re.test(x.desc + ' ' + x.cat); })[0] : null;
    var nre = wordsRe(it.need); if (on && nre && !lineItems(e).some(function(x){ return nre.test(x.desc + ' ' + x.cat); })) on = false;   /* an add-on set (Roofing): only with that trade on the estimate */
    if (on && hit) { on = false; why = 'unticked: the estimate charges for "' + hit.desc + '"'; }
    var person = Object.prototype.hasOwnProperty.call(fe, it.id);
    items.push({ id: it.id, sect: it.sect, head: s(it.head), addon: s(it.addon), text: fillText(it.text).replace(/\{due\}/g, dueWords), special: s(it.special), on: person ? fe[it.id] === true : on, auto: on, why: person ? '' : why, person: person, fits: mine(it) && (!(it.need || ROOFX[it.id]) || isRoof()) });
  });
  /* two items that say the same thing: only the one that prints is listed */
  items.forEach(function(x){ var w = TWIN[x.id]; if (!w || x.on) return; var y = items.filter(function(z){ return z.id === w; })[0]; if (w === '*' || (y && y.on)) x.fits = false; });
  items.forEach(function(x){ if (x.id === 'x_scope' && !x.on && items.some(function(z){ return z.id === 'r_x_scope' && z.on; })) x.fits = false; });
  arr(pt.add).forEach(function(a){ if (a && s(a.text)) items.push({ id: s(a.id), sect: a.sect === 'excl' ? 'excl' : (a.sect === 'clause' ? 'clause' : 'note'), text: s(a.text), on: fe[a.id] !== false, auto: true, person: true, added: true }); });
  var out = { key: key, kind: kindOf(p, e), cust: cust, custBy: pt.custBy === 'person' ? 'person' : 'rules', items: items, pay: payOf(e, key), job: p, fams: JF, famWord: JF.map(function(f){ return KWORD[f]; }).filter(function(w, i, L){ return w && L.indexOf(w) === i; }).join(' + ') };
  out.plan = planOf(e, out); return out;
}
function phoneOf(e, p){
  var c = custRec(s(e.client || e.gc || (p && p.client)));
  var d = [e.clientPhone, p && p.clientPhone, p && p.phone, c && (c.phone || c.cell || c.mobile)].map(function(x){ return s(x).replace(/\D/g, ''); }).filter(function(x){ return x.length >= 10; })[0] || '';
  d = d.slice(-10); return d ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : '';
}
function ul(items){ return items.map(function(x){ return '<li data-pt-item="' + esc(x.id) + '">' + esc(x.text) + '</li>'; }).join(''); }
function apply(html, e, id){
  html = String(html || ''); if (!html || frozen(e) || html.indexOf('data-gc-pt="1"') >= 0) return html;
  var st = state(e, id), on = st.items.filter(function(x){ return x.on; });
  var notes = on.filter(function(x){ return x.sect === 'note'; }), excl = on.filter(function(x){ return x.sect === 'excl'; }), cls = on.filter(function(x){ return x.sect === 'clause' && !x.special; });
  var late = on.filter(function(x){ return x.special === 'late'; })[0];
  /* the lines: each with its quantity and unit price (a template; the GrayCo standard keeps its trade summary) */
  if (st.key !== 'std') {
    var L = lineItems(e);
    if (L.length) html = html.replace(/<ol class="scope">[\s\S]*?<\/ol>(?=\s*(<h2|<div class="total"))/, function(){ return '<ol class="scope" data-gc-pt-lines="1">' + L.map(function(x){ return '<li class="trade"><div class="th"><span>' + esc(lineText(x)) + '</span></div></li>'; }).join('') + '</ol>'; });   /* patch AMTCENTER: a function — in a plain string the "$1" of "$14,400.00" was read as a code and the line lost its price */
  }
  /* the customer's phone */
  var ph = phoneOf(e, st.job);
  if (ph && html.indexOf('data-gc-pt-phone') < 0) {
    var m = /<div><b>Submitted To:<\/b>[^<]*<\/div>/.exec(html);
    var row = '<div data-gc-pt-phone="1"><b>Phone:</b> ' + esc(ph) + '</div>';
    if (m) html = html.replace(m[0], m[0] + row); else html = html.replace(/(<div class="proj">)/, '$1' + row);
  }
  /* notes / exclusions: exactly what is ticked */
  html = html.replace(/<h2>Notes:<\/h2>\s*<ul class="notes small">[\s\S]*?<\/ul>/, notes.length ? '<h2>Notes:</h2><ul class="notes small" data-gc-pt-notes="1">' + ul(notes) + '</ul>' : '');
  /* one list of exclusions, under the amount: the job's own first, then the ticked ones that do not say the same thing */
  var up = /<h2>Project Exclusions<\/h2><ul class="notes small">([\s\S]*?)<\/ul>/.exec(html);
  if (up) {
    var flat = function(x){ return low(s(x).replace(/<[^>]*>/g, ' ').replace(/&#39;|&rsquo;|’/g, "'").replace(/&amp;/g, '&')).replace(/[^a-z0-9]+/g, ' ').trim(); }, have = {};
    up[1].split(/<\/li>/).forEach(function(x){ var k = flat(x); if (k) have[k] = 1; });
    var more = excl.filter(function(x){ return !have[flat(x.text)]; });
    html = html.replace(up[0], function(){ return '<h2>Project Exclusions</h2><ul class="notes small" data-gc-pt-excl="1">' + up[1] + ul(more) + '</ul>'; }); excl = [];
  }
  html = html.replace(/<h2>Exclusions:<\/h2>\s*<ul class="notes small">[\s\S]*?<\/ul>/, excl.length ? '<h2>Exclusions:</h2><ul class="notes small" data-gc-pt-excl="1">' + ul(excl) + '</ul>' : '');
  /* payment terms */
  var P = st.pay, d = P.days;
  var sentence = d ? 'If Project is accepted our payment terms are a ' + P.label + ' Payment schedule.' : 'If Project is accepted our payment terms are: due on receipt.';
  if (P.final === 'completion') sentence += ' Final payment is due on completion.';   /* patch PROPFIX: a person's terms — the words only */
  if (st.plan && st.plan.key === 'oncomp') sentence = 'Payment due in full upon completion' + (d ? ' — due within ' + d + ' days of the completion invoice (' + P.label + ').' : '.');   /* patch GCDOCS-PAYC */   /* patch PAYTERMS2: 15 / 30 days */
  var lateDiv = /<div class="small" style="margin-top:8px"><b>LATE PAYMENT:<\/b>[\s\S]*?<\/div>/;
  var lateHtml = late ? '<div class="small" style="margin-top:8px" data-pt-item="c_late"><b>LATE PAYMENT:</b> ' + esc(late.text.replace('within the specified 30-day period', d ? 'within the specified ' + d + '-day period' : 'by the due date')) + '</div>' : '';
  html = lateDiv.test(html) ? html.replace(lateDiv, lateHtml) : html;
  var cHtml = cls.map(function(x){ return '<div class="small" style="margin-top:8px" data-pt-item="' + esc(x.id) + '">' + (x.head ? '<b>' + esc(x.head) + '</b> ' : '') + esc(x.text) + '</div>'; }).join('');
  var payDiv = scheduleHtml(st.plan) + '<div class="small" style="margin-top:8px" data-gc-pt-pay="' + esc(P.key) + '">' + esc(sentence) + '</div>';
  var i = html.indexOf(PAY_SENTENCE);
  if (i >= 0) html = html.replace('<div class="small" style="margin-top:8px">' + PAY_SENTENCE + '</div>', payDiv + cHtml);
  else { var at = html.indexOf('<div class="sig">'); if (at < 0) at = html.search(/<\/body>/i); var add = (html.indexOf('payment terms are') < 0 ? payDiv : '') + cHtml + (lateDiv.test(html) ? '' : lateHtml); if (at >= 0) html = html.slice(0, at) + add + html.slice(at); }
  /* "don't say the project twice" (owner 12/4): the job's name is in the header block only — the page footer keeps the company */
  html = html.replace(/<div class="pfoot">([^<|]*?)\s*\|[^<]*<\/div>/, '<div class="pfoot">$1</div>');
  html = licenseOnto(html, st.job || (W._gcStateLic ? W._gcStateLic.jobOfEst(e) : null));   /* patch STATELIC */
  /* the four signature lines stay together on one page (a print break split them) */
  if (html.indexOf('data-gc-pt-sigkeep') < 0) html = html.replace(/<\/head>/i, '<style data-gc-pt-sigkeep="1">.sig{page-break-inside:avoid;break-inside:avoid}</style></head>');   /* the license of the job's state (admin list), when entered */
  html = html.replace(/<body([^>]*)>/i, '<body$1 data-gc-pt="1" data-gc-pt-cust="' + esc(st.cust) + '" data-gc-pt-tpl="' + esc(st.key) + '">');
  return html;
}

/* ── the job made / updated from the estimate (patch ESTFLOW hooks in _gcAutoSaveToCRM) ── */
function jobType(est){
  var t = s(est && est.jobType);
  if (low(t) === 'commercial (government / school)') return 'Commercial (Government / School)';   /* patch DAVISPUBLIC */
  if (/^commercial/i.test(t)) return 'Commercial TI';
  if (/^insurance/i.test(t)) return 'Insurance Claim';
  if (/^resid/i.test(t)) return 'Residential Reno';
  return t || 'Residential Reno';
}
function userOf(n){ n = low(n); return n ? arr(C().users).filter(function(u){ return u && (low(u.name) === n || low(u.email) === n); })[0] || null : null; }
/* patch SIGNPLAN: may the signed estimate's payment schedule go on this job? not over a person's own schedule, a billing setup or an invoiced draw */
function planFree(p, est){ var dp = p.drawPlan, sch = s(p.drawSchedule); return (!dp || (s(dp.from) !== s(est.id) && !dp._jobFe)) && (!sch || sch === '50/50' || sch === s(W._gcDefaultDraws)) && !(p.billing && p.billing.setAt) && !arr(p.drawPayments).length && !contractWinsPT(p) && !invsOf(p.id).some(function(iv){ return s(iv.id) !== 'INV_DEP_' + s(p.id); }); }
function contractWinsPT(p){ try { return !!(W._gcPayTerms && W._gcPayTerms.contractWins && W._gcPayTerms.contractWins(p)); } catch (x) { return false; } }
function jobHook(p, est, isNew, signed){
  try {
    if (!p || !est) return p;
    var now = nowIso(), fresh = isNew || (!!signed && planFree(p, est));
    if (isNew) {
      p.type = jobType(est);
      if (!/^commercial/i.test(s(est.jobType))) { p.isCommercial = false; }
      var u = userOf(est.estimator || est.by); if (u && T() && T().roleOf(u) === 'pm' && !s(p.pm)) { p.pm = s(u.name); p.pmEmail = low(u.email); p.pmBy = 'estimate'; }
    }
    if (s(est.clientPhone) && !s(p.clientPhone)) p.clientPhone = s(est.clientPhone);
    var key = tplKey(Object.assign({}, est, { pid: p.id })), P = payOf(est, key);
    if (isNew || !p.payTerms || p.payTermsFrom) { p.payTerms = P.key === 'custom' ? 'net' + P.days : P.key; p.payTermsDays = P.days; p.payTermsLabel = P.label; p.payTermsFrom = s(est.id); p.payTermsAt = p.payTermsAt && p.payTermsFrom === s(est.id) ? p.payTermsAt : now; p.payTermsFinal = P.final || ''; }   /* patch PROPFIX */
    if (fresh) { var stJ = state(Object.assign({}, est, { pid: p.id }, signed && est.drawPlan ? { drawPlan: Object.assign({}, est.drawPlan, { auto: false }) } : {})), pl = stJ.plan;   /* patch SIGNPLAN: signed = the rows exactly as on the paper */
      p.drawPlan = { key: pl.key, label: pl.label, total: pl.total, draws: pl.draws, _fe: pl.person, from: s(est.id), at: now }; p.drawMode = pl.key === 'ins' ? 'insurance' : 'plan';
      if (pl.rows) { p.drawPlan.rows = JSON.parse(JSON.stringify(pl.rows)); p.drawPlan.v = 2; }   /* patch PAYTERMS: the proposal's rows are the job's billing milestones */
      p.drawSchedule = pl.key === 'nc' ? 'inspections' : pl.key === 'c1040' ? '10/40/40/10' : pl.key === 'g25254010' ? '25/25/40/10' : pl.key === 'r203050' ? '20/30/50' : ''; }
    else if (p.drawPlan && s(p.drawPlan.from) === s(est.id) && !p.drawPlan._jobFe && !Object.keys(invoicedIds(p.id)).length) { var pl2 = state(Object.assign({}, est, { pid: p.id })).plan; if (pl2.key !== p.drawPlan.key || pl2.total !== p.drawPlan.total || JSON.stringify(pl2.rows || null) !== JSON.stringify(p.drawPlan.rows || null)) { p.drawPlan = Object.assign({}, p.drawPlan, { key: pl2.key, label: pl2.label, total: pl2.total, draws: pl2.draws, _fe: pl2.person, at: now, rows: pl2.rows ? JSON.parse(JSON.stringify(pl2.rows)) : undefined });   /* patch PAYTERMS: an invoiced plan is never re-drawn */ p.drawSchedule = pl2.key === 'c1040' ? '10/40/40/10' : pl2.key === 'r203050' ? '20/30/50' : ''; } }
    if (p.drawPlan && p.drawPlan.key === 'oncomp' && W._gcBillCore && (!p.billing || !p.billing.setAt || (p.billing.source && p.billing.source.oncomp))) {   /* patch GCDOCS-PAYC: one final invoice at completion; a billing setup from the contract wins */
      var bO = W._gcBillCore.clean({ method: 'lump', retainage: { work: 0 }, terms: { kind: P.days ? 'net' : 'receipt', days: P.days } }); bO.source = { oncomp: true, file: 'estimate ' + s(est.num || est.name || est.id), at: now, by: 'Pay on completion (estimate)' }; bO.setAt = now; bO.setBy = 'Pay on completion (estimate)';
      p.billing = bO; p.retainagePct = 0; p.drawSchedule = ''; p.payOnCompletion = true; }
    if (fresh && kindOf(p, est) === 'insurance' && p.drawPlan && p.drawPlan.key === 'ins') { /* patch PAYTERMS: only when the proposal's plan is "as the carrier pays" */ p.drawMode = 'insurance'; p.drawSchedule = ''; p.drawNote = 'Draws follow the insurance claim: the carrier\'s payments as they are released (ACV, supplements, recoverable depreciation) plus the deductible — no fixed percentages.'; }
    if (signed && fresh && p.drawPlan && !(typeof W._gcAutoOn === 'function' && !W._gcAutoOn('sign_kickoff_cards'))) { p.drawPlan.depAt = now; p.drawPlan.depBy = 'the deposit card made by the signature'; }   /* patch SIGNPLAN: one deposit draft, not two */
  } catch (x) { warn(x); }
  return p;
}
/* an insurance job has no fixed percentages (the CRM's draw billing skips it; its money is the claim's payments) */
function wrapDraws(){
  var f = W._gcEffectiveDraws; if (typeof f !== 'function' || f.__gcPT) return;
  var w = function(p){ if (p && (p.drawMode === 'insurance' || (p.drawMode === 'plan' && p.drawPlan))) return ''; return f.apply(this, arguments); };   /* their draws: the plan (below) */ w.__gcPT = true; W._gcEffectiveDraws = w;
}
/* client invoices made for the job after its terms were set: due = invoice date + the days (an invoice already there keeps its own) */
function ymd(d){ return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function plus(day, n){ var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s(day)); var d = m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : new Date(); d.setDate(d.getDate() + n); return ymd(d); }
function stampInvoices(){
  if (typeof W._setInvoices !== 'function') return 0;
  var ch = {}, PX = null;   /*PORTLAG*/ /* the jobs indexed once per pass (the first job with the id, as proj()) */
  arr(C().invoices).forEach(function(iv){
    if (!iv || iv.termsStamp || iv.dueBy || low(iv.type) !== 'client' || /paid|void/i.test(s(iv.status))) return;
    if (!PX) { PX = Object.create(null); arr(C().projects).forEach(function(q){ if (q) { var k = s(q.id); if (!(k in PX)) PX[k] = q; } }); }
    var pk = s(iv.pid), p = pk && pk in PX ? PX[pk] : null; if (!p || p.payTermsDays == null || !s(p.payTermsAt)) return;
    var day = s(iv.date || iv.recvDate || iv.invDate || iv.createdAt).slice(0, 10); if (!day || day < s(p.payTermsAt).slice(0, 10)) return;
    var n = Math.max(0, Math.round(num(p.payTermsDays)));
    ch[iv.id] = { due: plus(day, n), dueDate: plus(day, n), payTerms: s(p.payTerms), payTermsLabel: s(p.payTermsLabel), termsStamp: 'job:' + s(p.payTerms) };
  });
  var ids = Object.keys(ch); if (!ids.length) return 0;
  W._setInvoices(function(l){ return (Array.isArray(l) ? l : []).map(function(x){ return x && ch[x.id] && !x.termsStamp ? Object.assign({}, x, ch[x.id]) : x; }); });
  return ids.length;
}


/* ── the draw schedule (owner 12/4): picked from the job's kind and total; a person's pick stays; printed with $ and milestones ── */
var MS = { mitstart: 'due at the start of work', mitdone: 'due when mitigation is complete', signing: 'due at signing / first day on site', pct50: 'at 50% complete', complete: 'at 100% / substantial completion', finished: 'when finished', punch: 'due Net 30 after final completion and the punch list are finished', carrier: 'as your insurance company releases each payment (initial / ACV, supplements, final / recoverable depreciation)' };
var PLANS = { oncomp: '💵 Pay on completion — 100% when the job is complete', /* patch GCDOCS-PAYC */ c1040: 'Commercial 10 / 40 / 40 / 10', g25254010: 'Commercial (GrayCo as GC) 25 / 25 / 40 / 10', r203050: '20 / 30 / 50', mit: 'Mitigation — $100 at the start, the balance when mitigation is complete', nc: 'New construction — 20% deposit, then a draw at each passed inspection', dep5050: '$100 deposit + 50 / 50', ins: 'Insurance — deductible, then as the carrier pays', custom: '✏ Custom — type your own %' };
function drawCfg(){ var sv = S.saved || lsGet(LS) || {}, d = sv.draws && typeof sv.draws === 'object' ? sv.draws : {}; return { threshold: num(d.threshold) > 0 ? num(d.threshold) : 50000, deposit: num(d.deposit) > 0 ? num(d.deposit) : 100, mitDeposit: num(d.mitDeposit) > 0 ? num(d.mitDeposit) : 100 }; }
/* unit prices (owner 12/4) — what GrayCo CHARGES; admin ⚙ Rules edits them. `cost` is staff-only (never printed on customer paper);
   only decking has a known cost. A null charge = no fixed rate (the PM enters it on the job). The wording reads them ({osb} …); sent proposals don't change. */
var UNIT = [
  { id: 'r_tearoff', g: 'Roofing', label: 'Extra layer tear-off', unit: 'square', charge: 15, note: 'base / minimum (owner wrote "15 min")' },
  { id: 'r_steep', g: 'Roofing', label: 'Steep pitch', unit: 'square', charge: 30, note: 'minimum — varies; the PM enters the amount per job', perJob: true },
  { id: 'r_drip', g: 'Roofing', label: 'Drip edge', unit: 'LF', charge: 8 },
  { id: 'r_iws', g: 'Roofing', label: 'Ice & water shield', unit: 'square', charge: 200, confirm: 'confirm unit — the owner wrote "200 a sf"' },
  { id: 'r_ridge', g: 'Roofing', label: 'Ridge vent (labor + material)', unit: 'LF', charge: 15 },
  { id: 'r_boot', g: 'Roofing', label: 'Pipe boots', unit: 'each', charge: 20 },
  { id: 'r_flash', g: 'Roofing', label: 'Step / chimney flashing', unit: 'each', charge: 100 },
  { id: 'r_fascia', g: 'Roofing', label: 'Fascia', unit: 'LF', charge: 20 },
  { id: 'r_gut5', g: 'Roofing', label: 'Gutters 5"', unit: 'LF', charge: 11 },
  { id: 'r_gut6', g: 'Roofing', label: 'Gutters 6"', unit: 'LF', charge: 14 },
  { id: 'r_down', g: 'Roofing', label: 'Downspouts', unit: 'story', charge: 150 },
  { id: 'osbSheet', g: 'Roofing', label: 'Decking — OSB sheet installed (labor + material)', unit: 'sheet', charge: 100, cost: 75, note: 'cost: labor $50 + material about $25 (moves with the market)' },
  { id: 'g_labor', g: 'General', label: 'Labor, per worker', unit: 'hour', charge: 90, note: '$75 is the low end' },
  { id: 'g_trip', g: 'General', label: 'Trip charge', unit: 'trip', charge: 250 },
  { id: 'g_after', g: 'General', label: 'After-hours', unit: 'hour', charge: null, note: 'no fixed rate — the PM enters it; on insurance jobs the carrier\'s rate applies', perJob: true },
  { id: 'g_haul', g: 'General', label: 'Haul-off', unit: 'dump-trailer load', charge: 350 },
  { id: 'g_permit', g: 'General', label: 'Permits', unit: 'at cost', charge: null, note: 'at cost, paid directly by the homeowner, no markup (the proposal says so)' },
  { id: 'g_comark', g: 'General', label: 'Change-order markup', unit: '%', charge: 20, note: 'default; editable per job' },
  { id: 'g_ncres', g: 'General', label: 'New construction — homes (cost plus)', unit: '%', charge: 15, note: 'over cost (owner 12/4)' },
  { id: 'g_nccom', g: 'General', label: 'New construction — commercial (cost plus, + general conditions)', unit: '%', charge: 10, note: 'over cost, plus a general conditions line (owner 12/4)' },
  { id: 'g_dry', g: 'General', label: 'Drywall', unit: 'sheet', charge: 100 },
  { id: 'g_dry_sub', g: 'General', label: 'Drywall — Commercial, GrayCo as subcontractor', unit: 'sheet', charge: 65 },
  { id: 'g_paint_sub', g: 'General', label: 'Paint labor — GrayCo as subcontractor', unit: 'sf', charge: 0.5 },
  { id: 'g_paint_gc', g: 'General', label: 'Paint labor — GrayCo as GC', unit: 'sf', charge: 1 },
  { id: 'g_paint_mat', g: 'General', label: 'Paint with material', unit: 'sf', charge: 2, confirm: 'confirm — the owner is not sure' }
];
/* mitigation is priced from the insurance carrier's Xactimate price list; GrayCo has no own list yet. Future: set
   window._gcPropTerms.mitPriceList = { source, items:[{code, desc, unit, charge}] } and the builder can read it. */
var MIT_PRICING = 'Insurance Xactimate price list';
function priceSaved(){ var sv = S.saved || lsGet(LS) || {}; return { pr: sv.prices && typeof sv.prices === 'object' ? sv.prices : {}, co: sv.costs && typeof sv.costs === 'object' ? sv.costs : {} }; }
function unitPrices(){ var P = priceSaved(); return UNIT.map(function(u){ var c = Object.prototype.hasOwnProperty.call(P.pr, u.id) && num(P.pr[u.id]) > 0 ? num(P.pr[u.id]) : u.charge, k = Object.prototype.hasOwnProperty.call(P.co, u.id) && num(P.co[u.id]) > 0 ? num(P.co[u.id]) : (u.cost == null ? null : u.cost); return Object.assign({}, u, { charge: c, cost: k }); }); }
function unitPrice(id){ return unitPrices().filter(function(u){ return u.id === id; })[0] || null; }
function prices(){ var o = {}; unitPrices().forEach(function(u){ o[u.id] = u.charge; }); return o; }
/* the change-order markup: the job's own (a PM's edit) or the company default */
function coMarkup(p){ return p && p.coMarkup != null && s(p.coMarkup) !== '' && num(p.coMarkup) >= 0 ? num(p.coMarkup) : num(prices().g_comark); }
function setCoMarkup(pid, pct){ if (!(num(pct) >= 0) || s(pct) === '') return false; var ok = false; setProj(pid, function(p){ p.coMarkup = num(pct); p.coMarkupBy = myName(); ok = true; }); return ok; }
/* licenses by state (admin list; owner 12/4: the paperwork shows the license for the state the project is in). The list starts EMPTY —
   GrayCo enters its own numbers; until a state has one, the paperwork keeps the license line it prints today. */
var STATES = { tennessee: 'TN', arkansas: 'AR', mississippi: 'MS', alabama: 'AL', kentucky: 'KY', missouri: 'MO', georgia: 'GA', louisiana: 'LA', texas: 'TX' };
/* patch ESTFIX (owner 12/4: "license numbers are already in here many times"): the company setup's license line (GC_BRAND.licenses,
   e.g. "TN License #… · AR License #… · MS License #…") fills every state it names; an admin entry here overrides it. */
function coLic(){ var o = {}, t = ''; try { t = s((W.GC_BRAND || {}).licenses) || s(W.GC_LICENSE); } catch (e) {} var re = /\b(TN|AR|MS|AL|KY|MO|GA|LA|TX|FL|OK|SC|NC|VA|IL|IN|OH)\s+(?:License\s*)?(?:No\.?|#)\s*([^·|;\n]+)/g, m; while ((m = re.exec(t))) { var v = s(m[2]).replace(/[\s,]+$/, ''); if (v && !o[m[1]]) o[m[1]] = v; } return o; }
function licList(){ var sv = S.saved || lsGet(LS) || {}, L = sv.licenses && typeof sv.licenses === 'object' ? sv.licenses : {}, o = W._gcStateLic ? W._gcStateLic.mapFor('construction') : coLic(); Object.keys(L).forEach(function(k){ if (/^[A-Z]{2}$/.test(k) && s(L[k]) && (!W._gcStateLic || !o[k])) o[k] = s(L[k]); }); return o; }   /* patch STATELIC */
function stateOf(p){
  if (!p) return ''; var st = s(p.state || p.jobState).toUpperCase(); if (/^[A-Z]{2}$/.test(st)) return st;
  var a = s(p.address || p.jobAddress || p.siteAddress || p.location), m = /\b([A-Z]{2})\b[\s,.]*\d{5}(?:-\d{4})?\s*$/.exec(a) || /,\s*([A-Z]{2})\s*$/.exec(a) || /\b(TN|AR|MS|AL|KY|MO|GA|LA|TX)\b/.exec(a);
  if (m) return m[1]; var w = low(a); for (var k in STATES) if (w.indexOf(k) >= 0) return STATES[k]; return '';
}
function licenseFor(p){ if (W._gcStateLic && p) { var _L = W._gcStateLic.lineFor(p); return _L.hasLicense ? _L.text : ''; } var st = stateOf(p), L = licList(); return st && L[st] ? st + ' License #' + L[st] : ''; }
/* new construction is cost plus (owner 12/4): homes 15%, commercial 10% + a general conditions line — admin-editable above */
function ncMarkup(p){ var t = low([p && p.type, p && p.jobType, p && p.category, p && p.custType].join(' ')), com = /commercial|retail|office|warehouse|church|school/.test(t), P = prices(); return { commercial: com, pct: num(com ? P.g_nccom : P.g_ncres), generalConditions: com }; }
function licReminder(){ return Object.keys(licList()).length ? '' : 'License numbers by state are not entered yet — add them in ⚙ Proposal rules; until then the paperwork prints the license line it prints today.'; }
/* swap the CRM's license line on a proposal for the one license of the job's state (when the admin list has it) */
var LIC_RE = /TN(?: License)? #85034 BCB · AR(?: License)? #0486990627 · MS(?: License)? #27769/g;
function licenseOnto(html, p){ if (W._gcStateLic && p) return W._gcStateLic.rewrite(String(html || ''), p, { html: true }); var l = licenseFor(p); return l ? String(html || '').replace(LIC_RE, esc(l)) : html; }
function dollars(n){ n = r2(n); return n === Math.round(n) ? '$' + n.toLocaleString('en-US') : money(n); }
function fillText(x){ var P = prices(); return s(x).replace(/\{osb\}/g, dollars(P.osbSheet)).replace(/\{price:([A-Za-z0-9_]+)\}/g, function(m, k){ return P[k] != null ? dollars(P[k]) : m; }); }
/* new construction (owner 12/4: "draws based off inspections, 20% initial deposit due before work commences"): the inspections the CRM tracks
   (📋 Inspections — patch INSPECT2's types) with a percent each that adds to 80. The split is an EVEN placeholder — NEEDS THE OWNER'S PERCENTAGES. */
var NC_INSP = [['building', 'Building / foundation'], ['framing', 'Framing'], ['electrical', 'Electrical rough-in'], ['plumbing', 'Plumbing rough-in'], ['mechanical', 'Mechanical rough-in'], ['final', 'Final']];
function evenSplit(L, total){ var n = L.length, out = [], run = 0; L.forEach(function(x, i){ var pc = i === n - 1 ? r2(total - run) : r2(Math.floor(total / n * 100) / 100); run = r2(run + pc); out.push({ type: x[0], label: x[1], pct: pc }); }); return out; }
function ncDefault(){ var sv = S.saved || lsGet(LS) || {}, L = sv.ncSplit && Array.isArray(sv.ncSplit.rows) ? sv.ncSplit.rows : null; return L && L.length ? { rows: L.map(function(x){ return { type: s(x.type), label: s(x.label), pct: r2(x.pct) }; }), owner: !!sv.ncSplit.owner } : { rows: evenSplit(NC_INSP, 80), owner: false, placeholder: true }; }
function ncSplitOk(rows){ var sum = r2(arr(rows).reduce(function(a, x){ return a + num(x.pct); }, 0)); return { ok: Math.abs(sum - 80) < 0.005, sum: sum, total: r2(sum + 20) }; }
function ncRows(p){ var o = p && p.drawPlan && p.drawPlan.ncSplit; return o && Array.isArray(o.rows) && ncSplitOk(o.rows).ok ? o.rows : ncDefault().rows; }
function inspPassed(p, type){
  try { var L = W._gcInsp2 && W._gcInsp2.list ? arr(W._gcInsp2.list(p.id, true)) : []; return L.some(function(r){ return r && !r.archived && (low(r.type) === type || low(r.kind) === type) && (low(r.status) === 'passed' || low(r.result) === 'passed'); }); } catch (e) { return false; }
}
/* patch PAYTERMS (owner 12/9): "Proposal template all require 100 deposit / 50/50 as default pay" — residential (homes, roofing for a home,
   insurance, paint / drywall, service): $100 deposit at signing, 50% at the agreed halfway mark (less the $100), 50% at final; commercial
   (owner-direct, GC, a GC's sub, new construction / build-out): 10% deposit / 40% at 50% complete / 40% at substantial completion / 10% Net
   30 after completion. Mitigation keeps its $100 + the approved balance. Every other plan stays a PM's pick. The 12/4 version: planAutoV1. */
function planAuto(kind, cust, total, key){
  if (kind === 'mitigation') return 'mit';
  if (key === COMGC || key === COM || kind === 'commercial' || kind === 'newcon' || cust === 'gc' || (kind === 'roofing' && cust === 'commercial')) return 'c1040';
  return 'dep5050';
}
function planAutoV1(kind, cust, total, key){   /* archived (owner 12/4) — not used since patch PAYTERMS */
  if (kind === 'insurance') return 'ins';
  if (key === COMGC) return 'g25254010';
  if (kind === 'mitigation') return 'mit';
  if (kind === 'newcon') return 'nc';   /* owner 12/4: $100 at the start, the insurance-approved balance at the end — no percentages */   /* owner 12/4: GrayCo as the GC */
  if (kind === 'commercial' || cust === 'gc') return 'c1040';
  if (kind === 'roofing' && cust === 'commercial') return 'c1040';   /* ROOFTPL: a commercial roof job (a GC customer already gets it above) */
  if ((kind === 'residential' || kind === 'roofing') && total > drawCfg().threshold) return 'r203050';   /* ROOFTPL: a home's roof → the residential plans */
  return 'dep5050';
}
function deductibleOf(p){ var d = num(p && (p.deductible || (p.claim && p.claim.deductible) || (p.insurance && p.insurance.deductible))); return d > 0 ? d : 0; }
/* the draws with their amounts (to the cent; the last one takes the rounding) */
/* the insurance-approved amount recorded on the job (mitigation's final draw) */
function approvedOf(p){ var a = num(p && (p.insApproved || p.insuranceApproved || p.approvedAmount || (p.claim && (p.claim.approved || p.claim.approvedAmount)))); return a > 0 ? a : 0; }
function drawsOf(key, total, p, rowsIn){
  total = r2(total); var out = [];
  var RW = null; try { if (W._gcPayTerms && W._gcPayTerms.familyOf(key)) RW = rowsIn && rowsIn.length ? rowsIn : (p && p.drawPlan && p.drawPlan.key === key && Array.isArray(p.drawPlan.rows) && p.drawPlan.rows.length ? p.drawPlan.rows : null); } catch (x) {}   /* patch PAYTERMS: the schedule's rows (a job made before keeps its old draws) */
  if (RW) out = W._gcPayTerms.draws(RW, total, rowsIn ? null : p);
  var pcts = function(L){ var run = 0; L.forEach(function(d, i){ var a = i === L.length - 1 ? r2(total - run) : r2(total * d[0] / 100); run = r2(run + a); out.push({ id: 'd' + (i + 1), pct: d[0], amount: a, ms: d[1], label: d[2] }); }); };
  if (RW) { /* patch PAYTERMS */ }
  else if (key === 'oncomp') pcts([[100, 'finished', 'Payment in full on completion']]);   /* patch GCDOCS-PAYC: one final invoice, no draws */
  else if (key === 'c1040') pcts([[10, 'signing', '10% deposit'], [40, 'pct50', '40%'], [40, 'complete', '40%'], [10, 'punch', '10% retainage']]);
  else if (key === 'mit') { var md = Math.min(drawCfg().mitDeposit, total), ap = approvedOf(p), bal = r2((ap > 0 ? ap : total) - md);
    out.push({ id: 'd1', amount: r2(md), ms: 'mitstart', label: 'Deposit' }); out.push({ id: 'd2', amount: Math.max(0, bal), ms: 'mitdone', label: 'Balance', pending: !(ap > 0) }); }
  else if (key === 'nc') { var dep20 = r2(total * 0.2), run2 = dep20, rows = ncRows(p); out.push({ id: 'd1', pct: 20, amount: dep20, ms: 'ncdep', label: '20% deposit' });
    rows.forEach(function(x, i){ var a = i === rows.length - 1 ? r2(total - run2) : r2(total * x.pct / 100); run2 = r2(run2 + a); out.push({ id: 'i_' + x.type, pct: x.pct, amount: a, ms: 'insp:' + x.type, label: 'Draw at ' + x.label + ' inspection passed' }); }); }
  else if (key === 'g25254010') pcts([[25, 'signing', '25% deposit'], [25, 'pct50', '25%'], [40, 'complete', '40%'], [10, 'punch', '10% retainage']]);
  else if (key === 'r203050') pcts([[20, 'signing', '20% deposit'], [30, 'pct50', '30%'], [50, 'finished', '50%']]);
  else if (key === 'ins') { var dd = deductibleOf(p); out.push({ id: 'ded', amount: dd || null, ms: 'signing', label: 'Deductible' + (dd ? '' : ' — amount from your claim') }); out.push({ id: 'ins', amount: null, ms: 'carrier', label: 'Insurance payments' }); }
  else { var dep = Math.min(drawCfg().deposit, total), rest = r2(total - dep), a2 = r2(rest / 2); out.push({ id: 'd1', amount: r2(dep), ms: 'signing', label: 'Deposit' }); out.push({ id: 'd2', pct: 50, amount: a2, ms: 'pct50', label: '50% of the balance' }); out.push({ id: 'd3', pct: 50, amount: r2(total - dep - a2), ms: 'finished', label: '50% of the balance' }); }
  var ov = p && p.drawPlan && p.drawPlan.override && typeof p.drawPlan.override === 'object' ? p.drawPlan.override : null;
  if (ov) out.forEach(function(d){ if (ov[d.id] != null && s(ov[d.id]) !== '') { d.amount = r2(ov[d.id]); d.person = true; d.pending = false; } });   /* a PM's amount on this job stays */
  return out;
}
/* patch ESTPAYFIX: a new estimate (never saved, or first seen unsaved in this session — an autosave must not turn it into an old one) */
var NEWEST = {}; function isNewEstPT(e){ var id = s(e && e.id), un = !(s(e && e.firstSavedAt) || s(e && e.savedAt)); if (un && id) NEWEST[id] = 1; return un || !!(id && NEWEST[id]); }
/* patch ESTPAYFIX: the CRM's own insurance-job check (FIELDMORE's kind 'ins' / _gcIsInsuranceJob), and the deductible on file (never guessed) */
function insKindPT(e, p, st){ if (st && st.kind === 'insurance') return true; try { if (p && W._gcFieldMore && W._gcFieldMore.kind && W._gcFieldMore.kind(p) === 'ins') return true; } catch (x) {} try { if (p && typeof W._gcIsInsuranceJob === 'function' && W._gcIsInsuranceJob(p)) return true; } catch (x) {} return false; }
function dedOfPT(e, p){ var d = num(e && e.deductible) || num(p && p.deductible) || num(p && p.claim && p.claim.deductible); if (!d && p) { try { var A = W._gcClaims, c = A && A.forProject ? A.forProject(p.id) : null; d = num(c && (c.deductible || (c.claim && c.claim.deductible))); } catch (x) {} } return d > 0 ? d : 0; }
function planOf(e, st){
  var dp = e && e.drawPlan && typeof e.drawPlan === 'object' ? e.drawPlan : null, p = st.job, total = num(e && e.totalCharge) || lineItems(e).reduce(function(a, x){ return a + x.charge; }, 0);
  var key = dp && dp._fe && PLANS[dp.key] ? dp.key : planAuto(st.kind, st.cust, total, st.key);
  var rows = null, own = false, start = null, auto = false, kP = '';
  try { if (W._gcPayTerms && W._gcPayTerms.familyOf(key)) {
    own = !!(dp && dp._fe && dp.key === key && Array.isArray(dp.rows) && dp.rows.length);
    kP = key === 'custom' ? 'cus' : insKindPT(e, p, st) ? 'ins' : W._gcPayTerms.familyOf(key) === 'com' ? 'com' : 'res';   /* patch ESTPAYFIX: an insurance job counts as residential, with its own schedule */
    start = W._gcPayTerms.startRows ? W._gcPayTerms.startRows(key, st.key, { total: total, kind: kP, ded: dedOfPT(e, p) }) : null;
    var kept = !own && dp && dp.key === key && Array.isArray(dp.rows) && dp.rows.length && dp.auto !== true;   /* a saved estimate keeps its schedule */
    if (own || kept) rows = W._gcPayTerms.clean(dp.rows);
    else if (start && ((dp && dp.auto === true) || isNewEstPT(e))) { rows = start; auto = true; }   /* new / never changed: follows the total */
    else rows = W._gcPayTerms.defaultRows(key, st.key); } } catch (x) {}
  try { if (rows && W._gcPayTerms && W._gcPayTerms.finalOnDone) rows = W._gcPayTerms.finalOnDone(rows, kP !== 'com' && kP !== 'cus' && !!(st.pay && st.pay.final === 'completion'), key, st.key); } catch (x) {}   /* patch ESTPAYFIX: final payment due on completion */   /* patch PAYTERMS: the template's default, or the PM's own rows */
  return { key: key, label: key === 'custom' ? 'Custom draw schedule' : own ? 'Custom — ' + PLANS[key] : PLANS[key], person: !!(dp && dp._fe && PLANS[dp.key]), total: r2(total), draws: drawsOf(key, total, p, rows), rows: rows, start: start, auto: auto, kindP: kP };
}
function drawLine(d){
  if (d.row && W._gcPayTerms) return W._gcPayTerms.line(d) + '.';   /* patch PAYTERMS */
  if (d.ms === 'ncdep') return '20% deposit — ' + money(d.amount) + ', due before work begins.';
  if (/^insp:/.test(s(d.ms))) return d.label + ' — ' + (+num(d.pct).toFixed(2)) + '% — ' + money(d.amount) + '.';
  if (d.ms === 'mitstart') return money(d.amount) + ' ' + MS.mitstart + '.';
  if (d.ms === 'mitdone') return 'The balance (the full amount approved by your insurance, less the ' + money(drawCfg().mitDeposit) + ') is ' + MS.mitdone + (d.pending ? ' — estimated ' + money(d.amount) + '; the final amount follows the insurance approval.' : ': ' + money(d.amount) + '.');
  if (d.ms === 'carrier') return 'Then: ' + MS.carrier + '.';
  var amt = d.amount != null ? money(d.amount) : '';
  if (d.id === 'ded') return 'Deductible' + (amt ? ' — ' + amt : ' — amount from your claim') + ', ' + MS.signing + '.';
  return d.label + (amt ? ' — ' + amt : '') + ', ' + MS[d.ms] + '.';
}
function scheduleHtml(plan){
  if (plan.rows && W._gcPayTerms) return '<h2 data-gc-pt-draws="' + esc(plan.key) + '">Payment schedule</h2><div class="small" data-gc-pt-paysched="1">' + esc(W._gcPayTerms.text(W._gcPayTerms.calc(plan.rows, plan.total))) + '</div>';   /* patch PAYTERMS: the schedule, plainly */
  if (plan.key === 'nc') return '<h2 data-gc-pt-draws="nc">Payment schedule</h2><div class="small" data-gc-pt-ncintro="1">20% deposit due before work begins. Remaining payments are due as each inspection is passed:</div><ul class="notes small" data-gc-pt-drawlist="1">' + plan.draws.map(function(d){ return '<li data-pt-draw="' + esc(d.id) + '">' + esc(drawLine(d)) + '</li>'; }).join('') + '</ul>';
  return '<h2 data-gc-pt-draws="' + esc(plan.key) + '">Payment schedule</h2><ul class="notes small" data-gc-pt-drawlist="1">' + plan.draws.map(function(d){ return '<li data-pt-draw="' + esc(d.id) + '">' + esc(drawLine(d)) + '</li>'; }).join('') + '</ul>';
}
/* the job's draws: reached milestones not invoiced yet → ONE draft invoice (never sent here — ✅ Approvals / Send as always) */
function invsOf(pid){ var dead = []; try { dead = W._gcInvTombstones ? W._gcInvTombstones() : []; } catch (e) {} return arr(C().invoices).filter(function(iv){ return iv && s(iv.pid) === s(pid) && low(iv.type) === 'client' && dead.indexOf(iv.id) < 0 && !iv.deleted && !/void|cancel|deleted/i.test(s(iv.status)); }); }
function invoicedIds(pid){ var o = {}; invsOf(pid).forEach(function(iv){ arr(iv.drawIds).forEach(function(id){ o[id] = s(iv.id); }); }); return o; }
function punchDone(p){
  if (p._punchCleared || p._noPunchNeeded) return true;
  var L = arr(C().punchlist).filter(function(x){ return x && s(x.pid) === s(p.id); });
  return L.length > 0 && L.every(function(x){ return x.done === true || /^(done|complete)/i.test(s(x.status)); });
}
function reached(d, p, pct){
  var rcd = p && p.drawPlan && p.drawPlan.reached; if (rcd && rcd[d.id]) return true;   /* patch PAYTERMS: staff marked it reached */
  if (d.row && d.ms === 'mark') return d.atPct > 0 && pct >= d.atPct;
  if (d.ms === 'signing' || d.ms === 'mitstart' || d.ms === 'ncdep') return true;
  if (/^insp:/.test(s(d.ms))) return inspPassed(p, s(d.ms).slice(5));
  if (d.ms === 'mitdone') return pct >= 100 || /complete|done/i.test(s(p.status)) || p.mitigationComplete === true;
  if (d.ms === 'pct50') return pct >= 50;
  if (d.ms === 'complete' || d.ms === 'finished') return pct >= 100;
  if (d.ms === 'punch') return pct >= 100 && punchDone(p);
  return false;
}
function baseOf(p){ return num(p.contract) || num(p.contractAmt) || num(p.bidAmount) || num(p.drawPlan && p.drawPlan.total); }
function drawsDue(p, pct){
  var dp = p && p.drawPlan; if (!dp || !PLANS[dp.key]) return [];
  try { if (W._gcPayTerms && W._gcPayTerms.contractWins(p)) return []; } catch (x) {}   /* patch PAYTERMS: pay applications / retainage — the contract wins */
  var done = invoicedIds(p.id), ds = drawsOf(dp.key, baseOf(p), p);
  return ds.filter(function(d){ return d.amount > 0 && !done[d.id] && reached(d, p, pct); });
}
/* patch FINALLEFT: no draw is more than what is left; the plan's last one also closes the job: + its approved change orders (a deduct comes off). An amount a PM typed for a draw stays */
function lastLines(p, due, amt){
  var dp = p.drawPlan, ds = drawsOf(dp.key, baseOf(p), p), last = ds[ds.length - 1], TB = W._gcMoneyStrip && W._gcMoneyStrip.toBill;
  if (!TB || !last || !(num(p.contract) > 0) || /^(mit|ins)$/.test(dp.key)) return null;
  var tb = TB(p), co = due.some(function(d){ return d.id === last.id; }) ? r2(tb.base - num(p.contract)) : 0, out = [], to = r2(amt + co), typed = dp.override && Object.keys(dp.override).some(function(k){ return s(dp.override[k]) !== ''; });
  if (Math.abs(co) > 0.01) out.push({ id: 'left:co', desc: co > 0 ? 'Approved change orders' : 'Approved change orders (less work)', amt: co });
  if (!typed && to > tb.left + 0.01) out.push({ id: 'left:billed', desc: 'Not more than what is left on the contract', amt: r2(tb.left - to) });
  return out.length ? out : null;
}
function makeDrawInvoice(p, pct, why){
  var due = drawsDue(p, pct); if (!due.length) return null;
  if (p.drawPlan.key !== 'mit' && pastDue(p) && !p.stopWorkOverride && due.some(function(d){ return d.ms !== 'punch'; })) return null;   /* ⛔ a draw is past due: the next one waits until it is paid (or an admin overrides) */
  if (why !== 'milestone' && !(W._gcAutoGate ? W._gcAutoGate('progress_autodraw', 1, [s(p.name || p.id)]) : true)) return null;   /* the owner's 🤖 switch: OFF → held, no draft (patch PAYTERMS: a person's ✓ Mark reached is not automation) */
  var today = ymd(new Date()), amt = r2(due.reduce(function(a, d){ return a + d.amount; }, 0)), ret = due.filter(function(d){ return d.ms === 'punch'; })[0];
  var parts = due.map(function(d){ return d.row && W._gcPayTerms ? W._gcPayTerms.short(d) : /^insp:/.test(s(d.ms)) ? d.label.replace(/^Draw at /, '') : d.ms === 'ncdep' ? '20% deposit' : d.ms === 'mitstart' ? money(d.amount) + ' at the start' : d.ms === 'mitdone' ? 'balance at completion' + (d.pending ? ' (final amount follows the insurance approval)' : '') : d.pct ? d.pct + '%' + (d.ms === 'signing' ? ' deposit' : d.ms === 'punch' ? ' retainage' : '') : d.label; });
  var extra = lastLines(p, due, amt), n = Math.max(0, Math.round(num(p.payTermsDays != null ? p.payTermsDays : 15)));
  if (extra) { amt = r2(extra.reduce(function(a, x){ return a + x.amt; }, amt)); extra.forEach(function(x){ parts.push((x.amt < 0 ? 'minus ' : 'plus ') + money(Math.abs(x.amt)) + ' ' + x.desc.charAt(0).toLowerCase() + x.desc.slice(1)); }); if (!(amt > 0.01)) return null; }
  var inv = { id: 'INV' + Date.now() + Math.random().toString(36).slice(2, 5), pid: p.id, type: 'client', drawType: 'Draw plan', drawIds: due.map(function(d){ return d.id; }), drawLines: due.map(function(d){ return { id: d.id, desc: drawLine(d), amt: d.amount }; }).concat(extra || []),
    client: p.client || '', customer: p.client || '', po: p.autoPO || p.po || '', autoPO: p.autoPO || p.po || '', project: p.name || '',
    desc: 'Draw ready — job at ' + Math.round(pct) + '%: ' + money(amt) + ' (' + parts.join(' + ') + ')', amt: amt, date: today,
    due: (function(){ if (p.drawPlan.key === 'oncomp') return plus(s(p.completionDate || p.completedAt || p.completedDate || today).slice(0, 10), n);   /* patch PAYTERMS2: pay on completion — completion + the job's 15 / 30 days */
      var ds = drawsOf(p.drawPlan.key, baseOf(p), p), last = ds[ds.length - 1], fin = p.payTermsFinal === 'completion' && last && due.some(function(d){ return d.id === last.id; });   /* patch PROPFIX: final payment due on completion */
      var ir = due.filter(function(d){ return d.row && d.inv > 0; })[0]; if (ir) return plus(today, ir.inv);   /* patch ESTPAYFIX: a home's payment #2 — Net 15 from its milestone invoice */
      var nr = due.filter(function(d){ return d.row && d.net > 0; })[0]; if (nr) return plus(s(p.completionDate || p.completedAt || p.completedDate || today).slice(0, 10), nr.net);   /* patch PAYTERMS: commercial's final 10% — Net 30 after completion */
      if (fin) return ret ? s(p._punchClearedAt || today).slice(0, 10) : today;
      return ret ? plus(s(p._punchClearedAt || today).slice(0, 10), 30) : plus(today, n); })(), payTerms: ret ? 'net30' : s(p.payTerms), termsStamp: 'draw-plan', status: 'draft', createdBy: 'draw-plan', why: why || 'pct' };
  if (p.drawPlan.key === 'oncomp') { inv.drawType = 'Final (100%)'; inv.isFinal = true; inv.desc = 'Final invoice — payment in full on completion — ' + s(p.name); inv.terms = 'Net ' + n; }   /* patch PAYTERMS2: no "Draw" wording on a pay-on-completion invoice */
  var open = invsOf(p.id).filter(function(iv){ return iv && iv.createdBy === 'draw-plan' && arr(iv.drawIds).length && /^draft$/i.test(s(iv.status)) && !s(iv.sentAt) && !s(iv.emailedAt) && !s(iv.sent) && !s(iv.qboId) && iv.deleted !== true; })[0];   /* patch ESTPAYFIX: one invoice */
  if (open) {
    var ids0 = arr(open.drawIds), addL = inv.drawLines.filter(function(l){ return ids0.indexOf(l.id) < 0; }); if (!addL.length) return open;
    var lines = arr(open.drawLines).concat(addL), tot = r2(lines.reduce(function(a, l){ return a + num(l.amt); }, 0));
    var mg = Object.assign({}, open, { drawIds: ids0.concat(addL.map(function(l){ return l.id; }).filter(function(id){ return !/^left:/.test(id); })), drawLines: lines, amt: tot, desc: 'Draw ready — job at ' + Math.round(pct) + '%: ' + money(tot) + ' (' + lines.map(function(l){ return s(l.desc); }).join(' + ') + ')', due: inv.due, why: inv.why, updatedAt: new Date().toISOString() });
    var swap = function(l){ return (Array.isArray(l) ? l : []).map(function(x){ return x && s(x.id) === s(open.id) ? mg : x; }); };
    if (typeof W._setInvoices === 'function') W._setInvoices(swap); else if (W._gcApplySync) W._gcApplySync('invoices', swap(C().invoices));
    try { if (W._crm && Array.isArray(W._crm.invoices)) W._crm.invoices = swap(W._crm.invoices); } catch (x) {}
    try { var aq = JSON.parse(localStorage.getItem('gc_invoice_approvals') || '[]'), ch = false; aq.forEach(function(a){ if (a && a.invId === mg.id && a.status === 'pending') { a.amt = mg.amt; a.desc = mg.desc; ch = true; } }); if (ch) localStorage.setItem('gc_invoice_approvals', JSON.stringify(aq)); } catch (x) {}   /* the ✅ Approvals card shows the new total */
    return mg;
  }
  if (typeof W._setInvoices === 'function') W._setInvoices(function(l){ return (Array.isArray(l) ? l : []).concat([inv]); });
  else if (W._gcApplySync) W._gcApplySync('invoices', arr(C().invoices).concat([inv]));
  try { if (W._crm && Array.isArray(W._crm.invoices) && W._crm.invoices.indexOf(inv) < 0) W._crm.invoices = W._crm.invoices.concat([inv]); } catch (x) {}
  return inv;
}
/* a PM sets one draw's amount on one job (kept over the automatic amounts) */
function setDrawAmount(pid, drawId, amount){
  var p = proj(pid); if (!p || !p.drawPlan) return false;
  setProj(pid, function(x){ x.drawPlan = Object.assign({}, x.drawPlan, { override: Object.assign({}, x.drawPlan.override || {}, (function(o){ o[drawId] = amount == null || s(amount) === '' ? null : r2(amount); return o; })({})), overrideBy: myName(), overrideAt: nowIso() }); return x; });
  return true;
}
/* a PM's per-job inspection split (blocked unless it adds to 100% with the deposit) */
function setNcSplit(pid, rows){
  var ck = ncSplitOk(rows); if (!ck.ok) return { ok: false, why: 'The inspection draws add to ' + ck.sum + '% — with the 20% deposit that is ' + ck.total + '%. They must add to 100%.' };
  setProj(pid, function(x){ x.drawPlan = Object.assign({}, x.drawPlan, { ncSplit: { rows: rows.map(function(r){ return { type: s(r.type), label: s(r.label), pct: r2(r.pct) }; }), by: myName(), at: nowIso() } }); return x; });
  return { ok: true };
}
/* the 20% deposit (draw d1 of a new-construction plan) is paid */
function depositPaid(p){
  return arr(C().invoices).some(function(iv){ return iv && s(iv.pid) === s(p.id) && arr(iv.drawIds).indexOf('d1') >= 0 && !/void|cancel|deleted/i.test(s(iv.status)) && (/paid/i.test(s(iv.status)) || balOf(iv) <= 0.01); });
}
/* an inspection recorded as passed → the draws it reaches (one draft, never sent — ✅ Approvals as always) */
function wrapInsp(){
  var I = W._gcInsp2; if (!I || typeof I.result !== 'function' || I.result.__gcPT) return;
  var f = I.result, w = function(pid, id, fo){ var r = f.apply(this, arguments); Promise.resolve(r).then(function(x){ try { var p = proj(pid); if (x && x.ok && p && p.drawPlan && p.drawPlan.key === 'nc') makeDrawInvoice(p, num(p.pct), 'inspection'); } catch (e) { warn(e); } }); return r; };
  w.__gcPT = true; I.result = w;
}
function wrapPct(){
  var f = W._gcSetProjectPct; if (typeof f !== 'function' || f.__gcPT) return;
  var w = function(pid, v){
    var p = proj(pid); var r = f.apply(this, arguments);
    try { if (p && (p.drawMode === 'plan' || p.drawMode === 'insurance') && p.drawPlan && !(W._gcPayTerms2 && W._gcPayTerms2.owns(p))) { var pct = Math.max(0, Math.min(100, Math.round(num(v))));   /* patch PAYTERMS2: a person's drag is billed once, by the drag rule */ makeDrawInvoice(Object.assign({}, p, { pct: pct }), pct, 'pct'); } } catch (x) { warn(x); }
    return r;
  };
  w.__gcPT = true; W._gcSetProjectPct = w;
}
/* retainage: the punch list closed after the job reached 100% */
function scanRetainage(){
  arr(C().projects).forEach(function(p){ if (p && p.drawMode === 'plan' && p.drawPlan && (p.drawPlan.key === 'c1040' || p.drawPlan.key === 'g25254010') && num(p.pct) >= 100 && punchDone(p) && drawsDue(p, 100).some(function(d){ return d.ms === 'punch'; })) makeDrawInvoice(p, 100, 'punch'); });
}

/* ── ⛔ stop work: a draw invoice past its due date on a job still in progress (staff only — nothing goes to the customer) ── */
function todayStr(){ return s(W.__GC_PT_TODAY__) || ymd(new Date()); }
function balOf(iv){ var _mf = (window.GCOneSrc&&window.GCOneSrc.inv&&window.GCOneSrc.inv.got?window.GCOneSrc.inv:null); if (_mf) return _mf.balance(iv);   /* patch MONEYFLOW */ var paid = 0; try { if (W._gcLumpSum && W._gcLumpSum.core && W._gcLumpSum.core.paidOf) paid = num(W._gcLumpSum.core.paidOf(iv)); } catch (e) {} paid = Math.max(paid, num(iv.paid) || num(iv.amtPaid) || num(iv.paidAmt) || arr(iv.payments).reduce(function(a, x){ return a + num(x && x.amt != null ? x.amt : x && x.amount); }, 0)); return /^paid$/i.test(s(iv.status)) ? 0 : r2(num(iv.amt) - paid); }
function inProgress(p){ return !/complete|closed|done|cancel|lost|dead|archiv/i.test(s(p.status)) && num(p.pct) < 100; }
function pastDue(p){
  var td = todayStr();
  return invsOf(p.id).filter(function(iv){
    var ids = arr(iv.drawIds); if (!ids.length) return false;
    if (arr(iv.drawLines).length && arr(iv.drawLines).every(function(l){ return /retainage/i.test(s(l.desc)); })) return false;   /* retainage: the job is finished */
    if (/^(draft|pm_review|pending|held)$/i.test(s(iv.status))) return false;
    return s(iv.due) && s(iv.due) < td && balOf(iv) > 0.01;
  })[0] || null;
}
function drawName(p, iv){ var ds = p.drawPlan ? drawsOf(p.drawPlan.key, baseOf(p), p) : [], n = ds.map(function(d){ return d.id; }).indexOf(arr(iv.drawIds).slice(-1)[0]); return 'Draw ' + (n >= 0 ? n + 1 : arr(iv.drawIds).join('+')); }
function setProj(pid, fn){
  var L = arr(C().projects).map(function(p){ return p && s(p.id) === s(pid) ? fn(Object.assign({}, p)) : p; });
  if (typeof W._setProjects === 'function') W._setProjects(function(l){ return (Array.isArray(l) ? l : []).map(function(p){ return p && s(p.id) === s(pid) ? fn(Object.assign({}, p)) : p; }); });
  try { if (W._gcApplySync) W._gcApplySync('projects', L); } catch (e) {}
  try { if (W._crm) W._crm.projects = L; } catch (e) {}
}
function roleKeyOf(u){ try { return T() ? T().roleOf(u) : ''; } catch (e) { return ''; } }
function admins(){ return arr(C().users).filter(function(u){ return u && u.active !== false && /@/.test(s(u.email)) && ['admin', 'owner'].indexOf(roleKeyOf(u)) >= 0; }).map(function(u){ return low(u.email); }); }
function offices(){ return arr(C().users).filter(function(u){ return u && u.active !== false && /@/.test(s(u.email)) && roleKeyOf(u) === 'office'; }).map(function(u){ return low(u.email); }); }
function weekend(day){ var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(day); var d = m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : new Date(); return d.getDay() === 0 || d.getDay() === 6; }
function emergency(p){ return p.emergency === true || /emergency/i.test(s(p.priority) + ' ' + s(p.tags)); }
var NOTE = []; /* what was sent to staff phones (tests read it) */
function notify(to, title, body, p){
  if (!to.length) return;
  NOTE.push({ to: to.slice(), title: title, at: nowIso(), pid: s(p.id) });
  try { if (typeof W._gcNotify === 'function') W._gcNotify(to, { to: to, kind: 'approval', title: title, body: body, link: '#job=' + encodeURIComponent(s(p.id)) }); } catch (e) {}
}
function daysLate(sw){ var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s(sw.due)), n = /^(\d{4})-(\d\d)-(\d\d)/.exec(todayStr()); return m && n ? Math.round((new Date(+n[1], +n[2] - 1, +n[3]) - new Date(+m[1], +m[2] - 1, +m[3])) / 864e5) : 0; }
function log(x, what, extra){ x.stopWorkLog = arr(x.stopWorkLog).concat([Object.assign({ at: nowIso(), what: what, by: myName() || 'System' }, extra || {})]).slice(-50); return x; }
function scanStopWork(){
  var td = todayStr();
  arr(C().projects).forEach(function(p){
    if (!p || !p.drawPlan || p.drawPlan.key === 'mit') return;   /* owner 12/4: no stop-work on mitigation (no mid-job draw) */
    var iv = inProgress(p) || (p.stopWork && p.stopWork.decision) ? pastDue(p) : null, sw = p.stopWork && typeof p.stopWork === 'object' ? p.stopWork : null;
    if (iv && (!sw || sw.inv !== iv.id)) {
      var rec = { inv: s(iv.id), draw: drawName(p, iv), amount: r2(iv.amt), due: s(iv.due), balance: balOf(iv), paid: r2(num(iv.amt) - balOf(iv)), at: nowIso(), state: 'admin' };
      setProj(p.id, function(x){ x.stopWork = rec; return log(x, 'flagged for admin', { inv: rec.inv }); });
      sw = rec;
    } else if (iv && sw && !sw.cleared && Math.abs(num(sw.balance) - balOf(iv)) > 0.01) setProj(p.id, function(x){ x.stopWork = Object.assign({}, sw, { balance: balOf(iv), paid: r2(num(iv.amt) - balOf(iv)) }); return log(x, 'payment recorded', { balance: balOf(iv) }); });
    else if (!iv && sw && !sw.cleared) { setProj(p.id, function(x){ x.stopWork = Object.assign({}, sw, { cleared: { what: 'paid', at: nowIso() } }); return log(x, 'cleared — paid', { inv: sw.inv }); }); return; }
    /* the admins' phones (once; not on a weekend unless the job is an emergency) */
    if (iv && sw && !sw.cleared && !sw.notified && (!weekend(td) || emergency(p))) {
      notify(admins(), sw.draw + ' past due — stop work?', s(p.name) + ': ' + sw.draw + ' ' + money(sw.amount) + ' was due ' + sw.due + ' (' + daysLate(sw) + ' days late). Paid so far ' + money(sw.paid) + '.', p);
      setProj(p.id, function(x){ x.stopWork = Object.assign({}, x.stopWork, { notified: { admin: nowIso() } }); return log(x, 'admin notified'); });
    }
  });
}
function stopped(p){ var sw = p && p.stopWork; return !!(sw && !sw.cleared && sw.decision && sw.decision.what === 'stop'); }
function openFlag(p){ var sw = p && p.stopWork; return !!(sw && !sw.cleared); }
function myRole(){ try { if (isAdmin()) return 'admin'; } catch (e) {} var m = ''; try { m = low(W.__GC_AUTH__.email()); } catch (e) {} var u = arr(C().users).filter(function(x){ return x && low(x.email) === m; })[0]; var r = u ? roleKeyOf(u) : ''; if (r === 'other' || !r) { try { if (W._gcIsOfficeFull && W._gcIsOfficeFull()) return 'office'; } catch (e) {} } return r === 'owner' ? 'admin' : r; }
function swHtml(p){
  var sw = p.stopWork, r = myRole(), snoozed = sw.keep && s(sw.keep.until) > todayStr(), info = esc(s(p.name)) + ' · ' + esc(sw.draw) + ' ' + esc(money(sw.amount)) + ' · due ' + esc(sw.due) + ' · ' + daysLate(sw) + ' days late · paid so far ' + esc(money(sw.paid));
  if (stopped(p)) return '<b data-sw-flag>⛔ Stop work — ' + esc(sw.draw) + ' unpaid (due ' + esc(sw.due) + ')</b><div class="m">Balance ' + esc(money(sw.balance)) + '. Stopped by ' + esc(sw.decision.by) + ' ' + esc(s(sw.decision.at).slice(0, 10)) + '. Do not continue work until the office says so.</div>' +
    (r === 'admin' ? '<div class="a"><input type="text" data-sw-why placeholder="Reason (e.g. paid by check)" aria-label="Reason"> <button type="button" class="gcsw-b" data-sw="clear" data-sw-pid="' + esc(p.id) + '">✓ Clear</button></div>' : '');
  if (r === 'admin') {
    if (snoozed) return '<b>⚠ ' + esc(sw.draw) + ' past due</b> — keep working (' + esc(sw.keep.by) + (sw.keep.why ? ': ' + esc(sw.keep.why) : '') + '); asks again ' + esc(sw.keep.until) + '.';
    return '<b data-sw-card="admin">' + esc(sw.draw) + ' past due — stop work?</b><div class="m">' + info + '</div>' + (sw.office ? '<div class="m">📨 With the office (' + esc(sw.office.by) + ')' + (sw.office.state && sw.office.state !== 'open' ? ' — ' + esc(sw.office.state === 'resolved' ? 'resolved' : 'needs admin') + (sw.office.note ? ': ' + esc(sw.office.note) : '') : '') + '</div>' : '') +
      '<div class="a"><input type="text" data-sw-why placeholder="Reason / note (optional)" aria-label="Reason"><br><button type="button" class="gcsw-b stop" data-sw="stop" data-sw-pid="' + esc(p.id) + '">⛔ Stop work</button> <button type="button" class="gcsw-b" data-sw="clear" data-sw-pid="' + esc(p.id) + '">✓ Clear</button> <button type="button" class="gcsw-b" data-sw="office" data-sw-pid="' + esc(p.id) + '">📨 Send to Office</button> <button type="button" class="gcsw-b" data-sw="keep" data-sw-pid="' + esc(p.id) + '">Keep working</button></div>' +
      '<div class="m">Nothing is sent to the customer from here — a reminder goes through the usual reminders / ✅ Approvals.</div>';
  }
  if (r === 'office' && sw.office && sw.office.state === 'open') return '<b data-sw-card="office">📨 ' + esc(sw.draw) + ' past due — call the customer / chase payment</b><div class="m">' + info + '</div><div class="a"><input type="text" data-sw-why placeholder="Note" aria-label="Note"> <button type="button" class="gcsw-b" data-sw="resolved" data-sw-pid="' + esc(p.id) + '">Resolved</button> <button type="button" class="gcsw-b" data-sw="needsadmin" data-sw-pid="' + esc(p.id) + '">Needs admin</button></div>';
  if (r === 'pm') return '<span data-sw-light>⚠ ' + esc(sw.draw) + ' past due — admin reviewing</span>';
  return '';
}
function swCss(){ if (D.getElementById('gcsw-css')) return; var x = D.createElement('style'); x.id = 'gcsw-css'; x.textContent = '.gcsw{box-sizing:border-box;max-width:100%;margin:8px 0;padding:10px 12px;border:1px solid #fecaca;border-left:4px solid #b91c1c;border-radius:10px;background:#fef2f2;color:#7f1d1d;font:13px Inter,-apple-system,Arial,sans-serif;overflow-wrap:anywhere}.gcsw .m{font-size:12px;color:#7f1d1d;margin-top:4px}.gcsw .a{margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;align-items:center}.gcsw input{min-height:36px;border:1px solid #fca5a5;border-radius:8px;padding:4px 8px;max-width:100%;flex:1 1 200px}.gcsw-b{min-height:40px;border:1px solid #b91c1c;border-radius:8px;background:#fff;color:#7f1d1d;font:700 12.5px Inter,Arial,sans-serif;padding:4px 10px;cursor:pointer}.gcsw-b.stop{background:#b91c1c;color:#fff}.gcsw-tag{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:9px;background:#b91c1c;color:#fff;font:700 11px Inter,Arial,sans-serif}'; (D.head || D.documentElement).appendChild(x); }
function placeStop(){
  try {
    swCss();
    var op = W._gcOpenProject, dash = D.getElementById('_gcJobDash'), pid = dash && dash.getAttribute('data-gcef-pid') ? dash.getAttribute('data-gcef-pid') : (op && op.id ? s(op.id) : '');
    var p = proj(pid), html = p && openFlag(p) ? swHtml(p) : '', old = D.querySelector('.gcsw[data-sw-for]');
    if (old && (!html || old.getAttribute('data-sw-for') !== pid)) old.remove();
    if (html) {
      var h = D.querySelector('.gcsw[data-sw-for="' + pid + '"]'); if (!h) { h = D.createElement('div'); h.className = 'gcsw'; h.setAttribute('data-sw-for', pid); h.setAttribute('data-gc-keep', '1'); h.setAttribute('role', 'status'); }
      if (h.__h !== html && !h.contains(D.activeElement)) { h.innerHTML = html; h.__h = html; }
      if (dash && D.body.contains(dash)) { if (h.parentNode !== dash) dash.insertBefore(h, dash.firstChild); }
      else { var a = D.querySelector('main .gc-jobhead') || D.querySelector('.gc-jobhead'); if (a && a.parentNode && a.nextSibling !== h) a.parentNode.insertBefore(h, a.nextSibling); }
    }
    /* the lists (Projects, Field): a tag on each STOPPED job's row (only once an admin pressed Stop work) */
    var RW = Object.create(null); Array.prototype.forEach.call(D.querySelectorAll('[data-pid]'), function(r){ var k = r.getAttribute('data-pid'); (RW[k] = RW[k] || []).push(r); });   /*PORTLAG*/ /* one scan of the page, grouped by job */
    arr(C().projects).forEach(function(q){ if (!q) return; var on = stopped(q), qk = String(q.id).replace(/"/g, '');
      (qk in RW ? RW[qk] : []).forEach(function(r){ var tg = r.querySelector('.gcsw-tag'); if (on && !tg) { tg = D.createElement('span'); tg.className = 'gcsw-tag'; tg.textContent = '⛔ Stop work'; tg.title = q.stopWork.draw + ' unpaid (due ' + q.stopWork.due + ')'; (r.querySelector('td,div,span') || r).appendChild(tg); } else if (!on && tg) tg.remove(); }); });
  } catch (x) { warn(x); }
}
function swAct(pid, act, why){
  var p = proj(pid); if (!p || !p.stopWork) return false;
  var r = myRole(), who = myName(), at = nowIso();
  if (['stop', 'clear', 'office', 'keep'].indexOf(act) >= 0 && r !== 'admin') return false;
  if (['resolved', 'needsadmin'].indexOf(act) >= 0 && r !== 'office' && r !== 'admin') return false;
  if (act === 'stop') setProj(pid, function(x){ x.statusBeforeHold = x.status; x.status = 'on_hold'; x.holdReason = '⛔ Stop work — ' + x.stopWork.draw + ' unpaid (due ' + x.stopWork.due + ')' + (why ? ' — ' + why : ''); x.stopWork = Object.assign({}, x.stopWork, { decision: { what: 'stop', by: who, at: at, why: why } }); return log(x, 'stop work', { why: why }); });
  else if (act === 'clear') setProj(pid, function(x){ x.stopWork = Object.assign({}, x.stopWork, { cleared: { what: 'admin', by: who, at: at, why: why } }); return log(x, 'cleared by admin', { why: why }); });
  else if (act === 'keep') setProj(pid, function(x){ x.stopWork = Object.assign({}, x.stopWork, { keep: { by: who, at: at, why: why, until: plus(todayStr(), 3) } }); return log(x, 'keep working', { why: why }); });
  else if (act === 'office') { setProj(pid, function(x){ x.stopWork = Object.assign({}, x.stopWork, { office: { by: who, at: at, state: 'open', note: why } }); return log(x, 'sent to office', { why: why }); });
    notify(offices(), p.stopWork.draw + ' past due — please chase payment', s(p.name) + ': ' + p.stopWork.draw + ' ' + money(p.stopWork.amount) + ' due ' + p.stopWork.due + '. Call the customer / chase payment.', p); }
  else if (act === 'resolved' || act === 'needsadmin') { setProj(pid, function(x){ x.stopWork = Object.assign({}, x.stopWork, { office: Object.assign({}, x.stopWork.office || {}, { state: act === 'resolved' ? 'resolved' : 'needs_admin', note: why, doneBy: who, doneAt: at }) }); return log(x, act === 'resolved' ? 'office: resolved' : 'office: needs admin', { why: why }); });
    notify(admins(), p.stopWork.draw + (act === 'resolved' ? ' — office resolved' : ' — office says it needs admin'), s(p.name) + (why ? ': ' + why : ''), p); }
  later(placeStop, 50); return true;
}
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-sw]') : null; if (!b) return;
  ev.preventDefault(); var box = b.closest('.gcsw'), w = box && box.querySelector('[data-sw-why]');
  swAct(b.getAttribute('data-sw-pid'), b.getAttribute('data-sw'), s(w && w.value).slice(0, 300));
}, true);

/* ── 📐 the Estimate Builder: "📋 Terms on this proposal" + the customer's phone ── */
function slot(){ try { return (typeof openSlots !== 'undefined' && typeof activeSlot !== 'undefined') ? openSlots[activeSlot] : null; } catch (e) { return null; } }   // eslint-disable-line no-undef
function bLines(){ try { return typeof lines !== 'undefined' && Array.isArray(lines) ? lines : []; } catch (e) { return []; } }   // eslint-disable-line no-undef
function bEsts(){ try { return typeof estimates !== 'undefined' && Array.isArray(estimates) ? estimates : []; } catch (e) { return []; } }   // eslint-disable-line no-undef
function val(id){ var el = D.getElementById(id); return el ? s(el.value) : ''; }
function savedEst(sl){ var id = s(sl && sl._savedEstId); if (!id) return null; return bEsts().filter(function(x){ return x && x.id === id; })[0] || arr(W._gcEstimatesState).filter(function(x){ return x && x.id === id; })[0] || null; }
function slotState(){
  var sl = slot(); if (!sl) return null;
  var se = savedEst(sl), sid = s(sl._savedEstId);
  if (!sl.__pt || sl.__pt.estId !== sid) {
    var pt = se && se.propTerms && typeof se.propTerms === 'object' ? se.propTerms : {};
    sl.__pt = { estId: sid, cust: s(pt.cust), custBy: pt.custBy === 'person' ? 'person' : '', _fe: Object.assign({}, pt._fe || {}), add: arr(pt.add).map(function(a){ return Object.assign({}, a); }),
      fresh: !(se && se.payTerms), pay: se && se.payTerms && se.payTerms._fe ? Object.assign({}, se.payTerms) : null, draw: se && se.drawPlan && se.drawPlan._fe ? Object.assign({}, se.drawPlan) : null, phone: s(se && se.clientPhone), pid: s(se && (se.pid || se.projectId)) };
  }
  return sl.__pt;
}
function builderEst(){
  var sl = slot(), st = slotState() || {}, se = savedEst(sl) || {};
  var pid = st.pid || s(se.pid);
  if (!pid) { var nm = low(val('ej-name')), ad = low(val('ej-address')).split(',')[0]; var p = arr(C().projects).filter(function(x){ return x && ((nm && low(x.name) === nm) || (ad && low(x.address).split(',')[0] === ad)); })[0]; if (p) pid = s(p.id); }
  return { id: s(se.id) || 'builder', pid: pid, name: val('ej-name'), client: val('ej-gc'), gc: val('ej-gc'), estimator: val('ej-est'), address: val('ej-address'), jobType: val('ej-type') || s(se.jobType),
    lines: bLines(), totalCharge: (function(){ try { return bLines().reduce(function(a, l){ return a + num(typeof W.lineCharge === 'function' ? W.lineCharge(l) : lineCharge(l)); }, 0); } catch (x) { return 0; } })(), drawPlan: (slotState() || {}).draw || null, proposalTemplate: val('ej-ptpl') || '', firstSavedAt: s(se.firstSavedAt) || nowIso(), clientPhone: st.phone || '',
    propTerms: { cust: st.cust, custBy: st.custBy, _fe: st._fe, add: st.add }, payTerms: st.pay };
}
function css(){
  if (D.getElementById('gcpr-css')) return;
  var x = D.createElement('style'); x.id = 'gcpr-css';
  x.textContent = '.gcpr{box-sizing:border-box;max-width:100%;margin:8px 0;padding:10px 12px;border:1px solid #e5e7eb;border-left:4px solid #b45309;border-radius:10px;background:#fff;color:#111827;font:13px Inter,-apple-system,Arial,sans-serif}' +
    '#ej-pt.gcpr{grid-column:1/-1;flex:1 1 100%;width:100%;padding:0;margin:6px 0}#ej-pt.gcpr #ej-pt-body{padding:2px 14px 14px}#ej-pt.gcpr .gcpr-dd{display:flex;align-items:center;gap:10px;width:100%;min-height:50px;padding:8px 12px;border:0;border-radius:8px;background:transparent;color:#111827;font:14px Inter,-apple-system,Arial,sans-serif;text-align:left;cursor:pointer}#ej-pt.gcpr .gcpr-dd:hover{background:#fffbeb}#ej-pt.gcpr .gcpr-dd .t{flex:1;min-width:0}#ej-pt.gcpr .gcpr-dd small{display:block;margin-top:3px;font-size:12px;color:#4b5563;line-height:1.35}#ej-pt.gcpr .gcpr-dd small.w{color:#b42318;font-weight:700}#ej-pt.gcpr .gcpr-dd .o{flex:0 0 auto;border:1px solid #d1d5db;border-radius:8px;background:#fff;padding:8px 12px;font-weight:700;font-size:12.5px;white-space:nowrap}' +
    '#ej-pt.gcpr label.l{margin:12px 0 4px}#ej-pt.gcpr select,#ej-pt.gcpr input[type=text],#ej-pt.gcpr input[type=number]{padding:7px 9px}#ej-pt.gcpr .sec{margin:16px 0 4px}#ej-pt.gcpr .it{padding:6px 0}#ej-pt.gcpr .add{margin:6px 0 8px}#ej-pt.gcpr .b{padding:5px 12px}#ej-pt.gcpr .gcpt2-terms{margin:4px 0 8px}#ej-pt.gcpr .gcps{padding:10px 12px;margin:10px 0}' +
    '.gcpr h4{margin:0 0 6px;font-size:14px}.gcpr label.l{display:block;font-size:11px;font-weight:700;color:#4b5563;margin:8px 0 3px}.gcpr select,.gcpr input[type=text],.gcpr input[type=number],.gcpr input[type=tel]{box-sizing:border-box;max-width:100%;min-height:38px;padding:6px 8px;border:1px solid #d1d5db;border-radius:8px;background:#fff;color:#111827;font-size:14px}' +
    '.gcpr .it{display:flex;gap:8px;align-items:flex-start;padding:4px 0;border-top:1px solid #f3f4f6;font-size:12.5px;line-height:1.35}.gcpr .it input{margin-top:2px;min-width:18px;min-height:18px}.gcpr .why{display:block;color:#92400e;font-size:11.5px}' +
    '.gcpr .add{display:flex;gap:6px;margin:4px 0 8px}.gcpr .add input{flex:1;min-width:0}.gcpr .b{min-height:36px;border:1px solid #d1d5db;border-radius:8px;background:#fff;color:#111827;font:700 12.5px Inter,Arial,sans-serif;padding:4px 10px;cursor:pointer}' +
    '.gcpr .note{font-size:11.5px;color:#92400e;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:5px 8px;margin:6px 0}.gcpr .sec{font-weight:700;margin:8px 0 2px;font-size:12.5px}';
  (D.head || D.documentElement).appendChild(x);
}
function paint(){
  var box = D.getElementById('ej-pt'); if (!box) return;
  var st = slotState(); if (!st) return;
  var mp = myPref(); if (st.fresh && !st.pay && !st.payPicked && mp) st.pay = prefPay(mp);   /* patch PROPFIX: their own default on a new proposal */
  if (st.fresh && !st.payPicked && !st.draw && mp && mp.terms === 'oncomp' && canOnComp()) { var du0 = num(mp.due) === 30 ? 30 : 15; st.draw = { key: 'oncomp', _fe: true, by: 'mine', at: nowIso() }; st.pay = { key: 'net' + du0, days: du0, final: 'completion', mode: 'oncomp', _fe: true, by: 'mine', at: nowIso() }; }   /* patch PAYTERMS2: the PM's default is pay on completion */
  var e = builderEst(), S2 = state(e), P = S2.pay, k = st.pay ? st.pay.key : P.key;
  var coP = payOf(Object.assign({}, e, { payTerms: null }), S2.key), src = !st.pay ? 'co' : (st.pay.by === 'mine' ? 'mine' : 'custom'), fin = !!(st.pay && st.pay.final === 'completion');
  var rev = ''; try { rev = T() && T().reviewFor ? T().reviewFor(S2.job || { companyId: '' }) : 'x'; } catch (x) { rev = 'x'; }
  var sec = function(sc, title){ var L = S2.items.filter(function(x){ return x.sect === sc && (x.on || x.added || x.why || x.fits !== false); });   /* patch ESTKEEP: only what this type of job can use */
    var addRow = '<div class="add"><input type="text" data-pt-addtext="' + sc + '" placeholder="+ add your own ' + (sc === 'excl' ? 'exclusion' : sc === 'note' ? 'note' : 'clause') + '" aria-label="Add ' + sc + '"><button type="button" class="b" data-pt-add="' + sc + '">+ add</button></div>';
    return '<div class="sec">' + title + (S2.famWord && sc !== 'clause' ? ' <span style="font-weight:500;color:#57534e" data-pt-fam>— for a ' + esc(S2.famWord) + ' job</span>' : '') + '</div>' + addRow + L.map(function(x){ return '<label class="it"><input type="checkbox" data-pt-ck="' + esc(x.id) + '"' + (x.on ? ' checked' : '') + '><span>' + (x.head ? '<b>' + esc(x.head) + '</b> ' : '') + esc(x.text.length > 220 ? x.text.slice(0, 217) + '…' : x.text) + (x.why ? '<span class="why">' + esc(x.why) + '</span>' : '') + '</span></label>'; }).join(''); };
  var cr = S2.kind === 'commercial' && T() && T().comRole ? T().comRole(S2.job, e) : null, crk = S2.key === COMGC ? 'gc' : 'sub';
  /* patch TERMSDROP: one line, closed until it is tapped (per proposal); the defaults print either way */
  var cnt = function(sc, one, many){ var n = S2.items.filter(function(x){ return x.sect === sc && x.on; }).length; return n + ' ' + (n === 1 ? one : many); }, own = st.add.filter(function(a){ return a && st._fe[a.id] !== false; }).length, off = '';
  try { if (S2.plan.rows && W._gcPayTerms && W._gcPayTerms.calc && num(S2.plan.total) > 0 && !W._gcPayTerms.calc(S2.plan.rows, S2.plan.total).ok) off = 'the payment schedule does not add up'; } catch (x) {}
  if (cr && !cr.sure && !val('ej-ptpl')) off = off || 'pick GC or subcontractor';
  var h = '<button type="button" class="gcpr-dd" data-pt-dd aria-expanded="' + !!st.open + '" aria-controls="ej-pt-body"><span class="t"><b>📋 Terms on this proposal</b><small data-pt-sum>' + esc((S2.plan.key === 'oncomp' ? 'Pay on completion' : 'Draw schedule') + ' · ' + P.label + ' · ' + cnt('note', 'note', 'notes') + ' · ' + cnt('excl', 'exclusion', 'exclusions') + (function(){ var n = val('scope-exc').split('\n').filter(function(x){ return s(x); }).length; return n ? ' + ' + n + ' of this job' : ''; })() /* patch ESTPASTE */ + (own ? ' · ' + own + ' of your own' : '')) + '</small>' + (off ? '<small class="w" data-pt-warn>⚠ ' + esc(off) + '</small>' : '') + '</span><span class="o">' + (st.open ? 'Close ▴' : 'Change or add ▾') + '</span></button><div id="ej-pt-body"' + (st.open ? '' : ' hidden') + '>' +
    (cr ? '<label class="l" for="ej-pt-crole">Commercial — GrayCo is</label><select id="ej-pt-crole"><option value="sub"' + (crk === 'sub' ? ' selected' : '') + '>the subcontractor (to another GC)</option><option value="gc"' + (crk === 'gc' ? ' selected' : '') + '>the GC (direct to the owner / client)</option></select>' + (!cr.sure && !val('ej-ptpl') ? '<div class="note" data-pt-crole-guess>Not sure from the job — picked "subcontractor". Switch it here if GrayCo is the GC.</div>' : '') : '') +
    '<label class="l" for="ej-pt-cust">Customer type</label><select id="ej-pt-cust">' + TYPES.map(function(t){ return '<option value="' + t[0] + '"' + (t[0] === S2.cust ? ' selected' : '') + '>' + esc(t[1]) + '</option>'; }).join('') + '</select>' +
    (canOnComp() ? '<div class="add" data-pt-oncomp-row style="display:block">' + (function(){ var oc = S2.plan.key === 'oncomp', du = num(P.days) === 30 ? 30 : 15;   /* patch PAYTERMS2 (owner 12/17): Draw schedule | Pay on completion, due in 15 | 30 days */
      return '<div class="gcpt2-terms" role="group" aria-label="Payment terms"><button type="button" data-pt-terms="draw" aria-pressed="' + !oc + '">📅 Draw schedule</button><button type="button" data-pt-terms="oncomp" aria-pressed="' + oc + '">✅ Pay on completion</button></div>' +
        (oc ? '<div class="gcpt2-due" role="group" aria-label="Due in"><span>Due in:</span><button type="button" data-pt-due="15" aria-pressed="' + (du === 15) + '">15 days</button><button type="button" data-pt-due="30" aria-pressed="' + (du === 30) + '">30 days</button></div><div class="gcpt2-note" data-pt2-ocnote>Payment in full when the job is complete — one final invoice, due ' + du + ' days after completion. No draws, no retainage.</div>' : '') +
        '<button type="button" class="gcpt2-my" data-pt2-open>⚙ My default payment terms</button>'; })() + '</div>' : '') +   /* patch GCDOCS-PAYC */
    '<label class="l" for="ej-pt-psrc">Payment terms</label><select id="ej-pt-psrc"><option value="co"' + (src === 'co' ? ' selected' : '') + '>GrayCo default (' + esc(coP.label) + ')</option>' +
      '<option value="mine"' + (src === 'mine' ? ' selected' : '') + (mp ? '' : ' disabled') + '>My default' + (mp ? ' (' + esc(prefLabel(mp)) + ')' : ' (not saved yet)') + '</option><option value="custom"' + (src === 'custom' ? ' selected' : '') + '>Custom (this document only)</option></select>' +
    '<label class="l" for="ej-pt-pay">Terms on this document</label><select id="ej-pt-pay">' + PAY.map(function(p){ return '<option value="' + p[0] + '"' + (p[0] === k ? ' selected' : '') + '>' + esc(p[1]) + (p[0] === P.key && !st.pay ? ' (default)' : '') + '</option>'; }).join('') + '</select>' +
    '<label class="it" style="border:0"><input type="checkbox" id="ej-pt-final"' + (fin ? ' checked' : '') + '><span>Final payment due on completion</span></label>' +
    (canPref() ? '<div class="add"><button type="button" class="b" data-pt-mydef>⭐ Save as my default</button><span data-pt-mydef-msg style="font-size:12px;color:#166534;align-self:center">' + esc(st.prefMsg || '') + '</span></div>' : '') +
    (k === 'custom' ? ' <input type="number" id="ej-pt-days" min="0" max="365" style="width:90px" aria-label="Days" value="' + esc(st.pay ? st.pay.days : '') + '"> days' : '') +
    '<label class="l" for="ej-pt-draw">Draw schedule</label><select id="ej-pt-draw">' + Object.keys(PLANS).map(function(k2){ return '<option value="' + k2 + '"' + (k2 === S2.plan.key ? ' selected' : '') + '>' + esc(PLANS[k2]) + (k2 === S2.plan.key && !S2.plan.person ? ' (default)' : '') + '</option>'; }).join('') + '</select>' +
    (S2.plan.rows && W._gcPayTerms ? W._gcPayTerms.editorHtml('builder', { key: S2.plan.key, rows: S2.plan.rows, total: S2.plan.total, tplKey: S2.key, kind: S2.plan.kindP }) : '<div class="sec" style="font-weight:500">' + S2.plan.draws.map(function(d){ return esc(drawLine(d)); }).join('<br>') + '</div>') +   /* patch PAYTERMS: the schedule editor */
    (rev ? '' : '<div class="note" data-pt-norev>⭐ No Google review link for this company — add your Google review link in settings (📣 Marketing / the company\'s Marketing accounts) and it prints with its QR.</div>') +
    sec('note', 'Notes') + sec('excl', 'Exclusions') + sec('clause', 'Contract clauses') +
    (isAdmin() ? '<button type="button" class="b" data-pt-rules>⚙ Rules (admin)</button>' : '') + '</div>';
  if (box.__h !== h) { box.innerHTML = h; box.__h = h; }
}
function mount(){
  var est = D.getElementById('ej-est'); if (!est) return false;
  css();
  if (!D.getElementById('ej-cphone')) {
    var g = D.getElementById('ej-gc'), host = g && g.parentNode;
    if (host && host.parentNode) { var f = D.createElement('div'); f.className = 'f gcpr-ph'; f.setAttribute('data-gc-keep', '1');
      f.innerHTML = '<label for="ej-cphone">📞 Customer phone</label><input type="tel" id="ej-cphone" autocomplete="off" placeholder="(901) 555-0100" style="width:100%;box-sizing:border-box">'; host.parentNode.insertBefore(f, host.nextSibling); }
  }
  if (!D.getElementById('ej-pt')) {
    var anchor = D.querySelector('.gc-ptpl-f') || est.parentNode; if (!anchor || !anchor.parentNode) return false;
    var b = D.createElement('div'); b.id = 'ej-pt'; b.className = 'gcpr'; b.setAttribute('data-gc-keep', '1'); anchor.parentNode.insertBefore(b, anchor.nextSibling);
  }
  var st = slotState(), ph = D.getElementById('ej-cphone');
  if (st && ph && D.activeElement !== ph) { if (!st.phone) { var e = builderEst(), p = proj(e.pid); st.phone = s(p && p.clientPhone); } if (ph.value !== st.phone) ph.value = st.phone; }
  paint(); return true;
}
var PQ = 0; function soon(){ if (PQ) return; PQ = later(function(){ PQ = 0; try { if (D.getElementById('ej-est')) mount(); } catch (x) { warn(x); } }, 250); }
D.addEventListener('change', function(ev){
  var t = ev.target; if (!t) return; var st = slotState();
  if (t.id === 'ej-pt-crole') { var tp = D.getElementById('ej-ptpl'); if (tp) { tp.value = t.value === 'gc' ? COMGC : COM; tp.dispatchEvent(new Event('change', { bubbles: true })); } paint(); return; }
  if (st && t.id === 'ej-pt-cust') { st.cust = s(t.value); st.custBy = 'person'; paint(); return; }
  if (st && t.id === 'ej-pt-pay') { st.pay = { key: s(t.value), days: s(t.value) === 'custom' ? num((st.pay || {}).days) : (payKey(t.value) || [0, 0, 0])[2], final: (st.pay || {}).final || '', _fe: true, by: 'person', at: nowIso() }; st.payPicked = true; st.prefMsg = ''; paint(); return; }
  if (st && t.id === 'ej-pt-psrc') { var sv0 = s(t.value), cur = state(builderEst()).pay; st.payPicked = true; st.prefMsg = '';   /* patch PROPFIX */
    st.pay = sv0 === 'co' ? null : sv0 === 'mine' ? prefPay(myPref()) : { key: cur.key, days: cur.days, final: cur.final || '', _fe: true, by: 'person', at: nowIso() }; paint(); return; }
  if (st && t.id === 'ej-pt-final') { var cu = state(builderEst()).pay; st.pay = { key: cu.key, days: cu.days, final: t.checked ? 'completion' : '', _fe: true, by: 'person', at: nowIso() }; st.payPicked = true; st.prefMsg = ''; paint(); return; }
  if (st && t.id === 'ej-pt-draw') { var was = state(builderEst()).plan; st.draw = { key: s(t.value), _fe: true, by: 'person', at: nowIso() }; if (st.draw.key === 'custom' && W._gcPayTerms) st.draw.rows = W._gcPayTerms.customRows(was); paint(); return; }
  if (st && t.id === 'ej-pt-days') { st.pay = { key: 'custom', days: Math.max(0, Math.round(num(t.value))), _fe: true, by: 'person', at: nowIso() }; paint(); return; }
  if (st && t.hasAttribute && t.hasAttribute('data-pt-ck')) { st._fe[t.getAttribute('data-pt-ck')] = !!t.checked; paint(); return; }
  if (st && t.id === 'ej-cphone') { st.phone = s(t.value); return; }
  if (t.closest && (t.closest('#ej-pt') || t.id === 'ej-ptpl' || t.id === 'ej-type' || t.id === 'ej-gc' || /^ej-|line/.test(t.id || '') || t.closest('table'))) soon();
}, true);
D.addEventListener('keydown', function(ev){ var t = ev.target; if (ev.key !== 'Enter' || !t || !t.getAttribute || !t.getAttribute('data-pt-addtext')) return; ev.preventDefault(); var sc = t.getAttribute('data-pt-addtext'), b = D.querySelector('[data-pt-add="' + sc + '"]'); if (b) b.click(); var n = D.querySelector('[data-pt-addtext="' + sc + '"]'); if (n) n.focus(); }, true);   /* patch TERMSDROP: Enter adds it */
D.addEventListener('input', function(ev){ var t = ev.target; if (t && t.id === 'ej-cphone') { var st = slotState(); if (st) st.phone = s(t.value); } }, true);
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-pt-dd],[data-pt-add],[data-pt-rules],[data-pt-mydef],[data-pt-oncomp],[data-pt-terms],[data-pt-due]') : null; if (!b) return;
  if (b.hasAttribute('data-pt-dd')) { ev.preventDefault(); var sd = slotState(); if (!sd) return; sd.open = !sd.open; paint(); var bd = D.querySelector('#ej-pt [data-pt-dd]'); if (bd) bd.focus(); return; }   /* patch TERMSDROP */
  if (b.hasAttribute('data-pt-terms') || b.hasAttribute('data-pt-due')) { ev.preventDefault(); var s9 = slotState(); if (!s9 || !canOnComp()) return; var cur9 = state(builderEst()), oc9 = b.hasAttribute('data-pt-due') || b.getAttribute('data-pt-terms') === 'oncomp', mp9 = myPref();   /* patch PAYTERMS2 */
    if (!oc9) { s9.draw = null; s9.pay = mp9 && mp9.pay && mp9.terms !== 'oncomp' ? prefPay(mp9) : null; s9.payPicked = true; }
    else { var du9 = b.hasAttribute('data-pt-due') ? (+b.getAttribute('data-pt-due') === 30 ? 30 : 15) : (cur9.plan.key === 'oncomp' ? (num(cur9.pay.days) === 30 ? 30 : 15) : (mp9 && num(mp9.due) === 30 ? 30 : 15));
      s9.draw = { key: 'oncomp', _fe: true, by: 'person', at: nowIso() }; s9.pay = { key: 'net' + du9, days: du9, final: 'completion', mode: 'oncomp', _fe: true, by: 'person', at: nowIso() }; s9.payPicked = true; }
    box0(); return; }
  if (b.hasAttribute('data-pt-oncomp')) { ev.preventDefault(); var so = slotState(); if (!so || !canOnComp()) return; var on0 = state(builderEst()).plan.key === 'oncomp', cpo = state(builderEst()).pay;   /* patch GCDOCS-PAYC: 💵 Pay on completion */
    if (on0) { so.draw = null; so.pay = so.pay ? Object.assign({}, so.pay, { final: '', mode: '' }) : null; }
    else { so.draw = { key: 'oncomp', _fe: true, by: 'person', at: nowIso() }; so.pay = { key: cpo.key, days: cpo.days, final: 'completion', mode: 'oncomp', _fe: true, by: 'person', at: nowIso() }; so.payPicked = true; }
    box0(); return; }
  if (b.hasAttribute('data-pt-rules')) { ev.preventDefault(); editor(); return; }
  if (b.hasAttribute('data-pt-mydef')) { ev.preventDefault(); var sm = slotState(); if (!sm) return; var cp = state(builderEst()).pay;   /* patch PROPFIX: ⭐ Save as my default */
    b.disabled = true; savePref({ pay: cp.key, days: cp.days, final: cp.final, terms: state(builderEst()).plan.key === 'oncomp' ? 'oncomp' : 'draw', due: num(cp.days) === 30 ? 30 : 15 /* patch PAYTERMS2 */ }).then(function(ok){ b.disabled = false; sm.prefMsg = ok ? '✓ Saved — your new proposals start with ' + prefLabel(myPref()) + '.' : 'Not saved — check the connection and tap again.'; if (ok && sm.pay) sm.pay.by = 'mine'; box0(); }); return; }
  var sc = b.getAttribute('data-pt-add'), inp = D.querySelector('[data-pt-addtext="' + sc + '"]'), st = slotState(); if (!inp || !st || !s(inp.value)) return;
  var id = 'a_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  st.add.push({ id: id, sect: sc, text: s(inp.value).slice(0, 600), by: myName(), at: nowIso() }); st._fe[id] = true; inp.value = ''; paint();
}, true);
function box0(){ var x = D.getElementById('ej-pt'); if (x) x.__h = ''; paint(); }
function myName(){ var m = ''; try { m = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) {} var u = arr(C().users).filter(function(x){ return x && low(x.email) === m; })[0]; return u ? s(u.name) : m; }
/* the builder's Save (patch ESTFLOW hook in doSave, right after the template hook) */
function onSave(est){
  try {
    var st = slotState(); if (!st || !est) return;
    var ph = D.getElementById('ej-cphone'); if (ph) st.phone = s(ph.value);
    est.propTerms = { v: 1, cust: st.custBy === 'person' ? st.cust : '', custBy: st.custBy === 'person' ? 'person' : 'rules', _fe: Object.assign({}, st._fe), add: st.add.slice(), at: nowIso(), by: myName() };
    if (st.pay && st.pay._fe) est.payTerms = Object.assign({}, st.pay, { label: payLabel(st.pay.key, st.pay.days) });
    else { var P = payOf(Object.assign({}, est, { payTerms: null }), tplKey(est)); est.payTerms = { key: P.key, days: P.days, label: P.label, _fe: false, by: 'default' }; }
    if (st.phone) est.clientPhone = st.phone;
    if (st.draw && st.draw._fe) est.drawPlan = Object.assign({}, st.draw);
    else { var plD = state(est).plan; est.drawPlan = { key: plD.key, _fe: false, by: 'default', auto: !!plD.auto };   /* patch ESTPAYFIX */ if (plD.rows) est.drawPlan.rows = JSON.parse(JSON.stringify(plD.rows)); }   /* patch PAYTERMS: the template's rows travel with the estimate */
    st.estId = s(est.id);
  } catch (x) { warn(x); }
}

/* ── ⚙ the rules (admins edit; everyone else reads) ── */
function overlay(html){
  var old = D.querySelector('.gcpr-ov'); if (old) old.remove();
  var o = D.createElement('div'); o.className = 'gcpt-ov gcpr-ov'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('data-gcnav-ignore', '1'); o.setAttribute('data-gc-pu-own', '1');
  o.innerHTML = '<div class="gcpt-in" role="dialog" aria-label="Proposal rules">' + html + '</div>';
  o.addEventListener('click', function(e){ if (e.target === o || (e.target.closest && e.target.closest('[data-pr-x]'))) o.remove(); });
  try { if (T() && T().editor && !D.getElementById('gcpt-css')) { var t0 = T().editor(); if (t0) t0.remove(); } } catch (x) {}
  D.body.appendChild(o); return o;
}
function editor(){
  var R = rules(), ad = isAdmin(), dis = ad ? '' : ' disabled';
  var tpls = ALL.map(function(k){ return [k, TPL_LABEL[k]]; });
  var row = function(it, i){
    return '<div class="gcpt-card" data-pr-item="' + esc(it.id) + '"><label>Text' + (it.head ? ' (heading: ' + esc(it.head) + ')' : '') + (it.addon ? ' — ' + esc(it.addon) + ' add-on: ticked only when the estimate has ' + esc(it.addon.toLowerCase()) + ' lines' : '') + (it.drafted ? ' — drafted, owner to review' : '') + '</label><textarea rows="2" data-pr-f="text"' + dis + '>' + esc(it.text) + '</textarea>' +
      '<label>Section</label><select data-pr-f="sect"' + dis + '>' + [['note', 'Note'], ['excl', 'Exclusion'], ['clause', 'Contract clause']].map(function(o){ return '<option value="' + o[0] + '"' + (o[0] === it.sect ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>' +
      '<label>Ticked by default on these templates</label><div class="gcpt-users">' + tpls.map(function(t){ return '<label><input type="checkbox" data-pr-tpl="' + t[0] + '"' + (arr(it.tpls).indexOf(t[0]) >= 0 ? ' checked' : '') + dis + '> ' + esc(t[1]) + '</label>'; }).join('') + '</div>' +
      '<label>Only for these customer types (none = every customer)</label><div class="gcpt-users">' + TYPES.map(function(t){ return '<label><input type="checkbox" data-pr-cust="' + t[0] + '"' + (arr(it.cust).indexOf(t[0]) >= 0 ? ' checked' : '') + dis + '> ' + esc(t[1]) + '</label>'; }).join('') + '</div>' +
      '<label>Unticked when a priced line says (words, separated by |)</label><input type="text" data-pr-f="conflict" value="' + esc(it.conflict || '') + '"' + dis + '>' +
      (ad ? '<label class="gcpt-ck"><input type="checkbox" data-pr-f="deleted"' + (it.deleted ? ' checked' : '') + '> Archived (kept, never printed)</label>' : '') + '</div>';
  };
  var payRow = function(k, cur){ return '<select data-pr-pay="' + esc(k) + '"' + dis + '>' + (k === '_company' ? '' : '<option value="">Company default</option>') + PAY.filter(function(p){ return p[0] !== 'custom'; }).map(function(p){ return '<option value="' + p[0] + '"' + (p[0] === cur ? ' selected' : '') + '>' + p[1] + '</option>'; }).join('') + '</select>'; };
  var sv = S.saved || lsGet(LS) || {}, svTpl = Object.assign({}, PAY_TPL, sv.payTpl || {});
  return overlay('<h3>⚙ Proposal rules — notes, exclusions, clauses, payment terms</h3>' +
    '<div class="gcpt-note">' + (ad ? 'What each new estimate starts with. A PM can still tick / untick anything on their estimate; their choice stays. Proposals already sent do not change.' : 'Only an admin can change these. You can still tick / untick anything on your own estimate.') + '</div>' +
    '<label>Payment terms — company default</label>' + payRow('_company', R.payDefault) +
    tpls.filter(function(t){ return t[0] !== 'std'; }).map(function(t){ return '<label>' + esc(t[1]) + ' template</label>' + payRow(t[0], svTpl[t[0]] || ''); }).join('') +
    '<label>Draws: homeowner jobs over this total get 20 / 30 / 50</label><input type="number" data-pr-draw="threshold" value="' + esc(drawCfg().threshold) + '"' + dis + '>' +
    '<label>Draws: the deposit on the other jobs ($)</label><input type="number" data-pr-draw="deposit" value="' + esc(drawCfg().deposit) + '"' + dis + '>' +
    (function(){ var g = ''; return '<label>Unit prices — what GrayCo charges (cost = staff only, never on customer paper)</label><div data-pr-prices>' + unitPrices().map(function(u){ var h = (u.g !== g ? '<div style="font-weight:700;margin:6px 0 2px">' + esc(u.g) + '</div>' : ''); g = u.g;
      return h + '<div data-pr-unit="' + esc(u.id) + '" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:2px 0"><span style="flex:1 1 180px">' + esc(u.label) + ' <span style="color:#57534e">/ ' + esc(u.unit) + '</span>' + (u.confirm ? ' <b style="color:#b45309" data-pr-confirm>' + esc(u.confirm) + '</b>' : '') + (u.note ? '<br><span style="font-size:11px;color:#57534e">' + esc(u.note) + '</span>' : '') + '</span>' +
        (u.charge == null && u.id !== 'g_after' && u.id !== 'g_permit' ? '' : (u.id === 'g_after' || u.id === 'g_permit' ? '<span style="font-size:12px;color:#57534e">' + (u.id === 'g_permit' ? 'at cost' : 'per job') + '</span>' : '<label style="font-size:12px">charge <input type="number" step="0.01" style="width:80px" data-pr-price="' + esc(u.id) + '" value="' + esc(u.charge) + '"' + dis + '></label>')) +
        (u.id === 'g_after' || u.id === 'g_permit' || u.unit === '%' ? '' : '<label style="font-size:12px">cost <input type="number" step="0.01" style="width:70px" data-pr-cost="' + esc(u.id) + '" value="' + esc(u.cost == null ? '' : u.cost) + '" placeholder="—"' + dis + '></label>') + '</div>'; }).join('') +
      '<div style="font-size:12px;color:#57534e;margin-top:4px">Mitigation is priced from the ' + esc(MIT_PRICING) + ' (no GrayCo list yet).</div></div>'; })() +
    (function(){ if (W._gcStateLic) { var _m = W._gcStateLic.mapFor('construction'); return '<label>Licenses by state</label><div data-pr-lics-moved="1" style="font-size:12px">' + Object.keys(_m).map(function(k){ return esc(k) + ' #' + esc(_m[k]); }).join(' · ') + ' — edited in <a href="#" onclick="window._gcStateLic.openSettings();return false">🪪 Licenses by state</a> (⚙ Admin settings). Every job paper prints the job\u2019s state first.</div>'; }   /* patch STATELIC */ var L = licList(), rm = licReminder(), sts = ['TN', 'AR', 'MS'].concat(Object.keys(L).filter(function(k){ return ['TN', 'AR', 'MS'].indexOf(k) < 0; })); return '<label>Licenses by state — the paperwork prints the license of the state the job is in</label>' + (rm && ad ? '<div data-pr-lic-remind style="font-size:12px;color:#b45309">⚠ ' + esc(rm) + '</div>' : '') + '<div data-pr-lics>' + sts.map(function(k){ return '<div style="display:flex;gap:6px;align-items:center;margin:2px 0"><span style="width:34px">' + k + '</span><input type="text" data-pr-lic="' + k + '" value="' + esc(L[k] || '') + '" placeholder="license number"' + dis + '></div>'; }).join('') + (ad ? '<div style="display:flex;gap:6px;align-items:center;margin:2px 0"><input type="text" maxlength="2" style="width:34px" data-pr-lic-newst placeholder="ST"><input type="text" data-pr-lic-newnum placeholder="license number"></div>' : '') + '</div>'; })() +
    (function(){ var nd = ncDefault(), ck = ncSplitOk(nd.rows); return '<label>New construction — % of the contract at each passed inspection (20% deposit first; the rows must add to 80%)' + (nd.owner ? '' : ' <b style="color:#b45309" data-pr-nc-owner>needs owner\'s percentages (even split for now)</b>') + '</label><div data-pr-nc>' + nd.rows.map(function(x){ return '<div style="display:flex;gap:6px;align-items:center;margin:2px 0"><span style="flex:1">' + esc(x.label) + '</span><input type="number" step="0.01" style="width:90px" data-pr-nc-row="' + esc(x.type) + '" data-pr-nc-label="' + esc(x.label) + '" value="' + esc(x.pct) + '"' + dis + '>%</div>'; }).join('') + '<div data-pr-nc-msg style="font-size:12px;color:' + (ck.ok ? '#166534' : '#b42318') + '">' + (ck.ok ? 'Total with the deposit: 100%' : 'Total with the deposit: ' + ck.total + '% — must be 100%') + '</div></div>'; })() +
    '<label>Draws: mitigation — billed at the start of work ($)</label><input type="number" data-pr-draw="mitDeposit" value="' + esc(drawCfg().mitDeposit) + '"' + dis + '>' +
    R.all.map(row).join('') +
    (ad ? '<div class="gcpt-card" data-pr-new><b>+ New item</b><textarea rows="2" data-pr-newtext placeholder="The words, exactly as they should print"></textarea></div>' : '') +
    '<div class="gcpt-row">' + (ad ? '<button type="button" class="gcpt-b pri" data-pr-save>Save rules</button>' : '') + '<button type="button" class="gcpt-b" data-pr-x>Close</button></div><div class="gcpt-msg" data-pr-msg></div>');
}
function saveRules(o){
  if (!isAdmin()) return Promise.resolve(false);
  var items = Array.prototype.map.call(o.querySelectorAll('[data-pr-item]'), function(c){
    var g = function(f){ var e = c.querySelector('[data-pr-f="' + f + '"]'); return e ? (e.type === 'checkbox' ? e.checked : e.value) : ''; };
    var base = CATALOG.filter(function(x){ return x.id === c.getAttribute('data-pr-item'); })[0] || {};
    return Object.assign({}, base, { id: c.getAttribute('data-pr-item'), text: s(g('text')), sect: s(g('sect')) || 'note', conflict: s(g('conflict')), deleted: !!g('deleted'),
      tpls: Array.prototype.filter.call(c.querySelectorAll('[data-pr-tpl]'), function(x){ return x.checked; }).map(function(x){ return x.getAttribute('data-pr-tpl'); }),
      cust: Array.prototype.filter.call(c.querySelectorAll('[data-pr-cust]'), function(x){ return x.checked; }).map(function(x){ return x.getAttribute('data-pr-cust'); }) });
  });
  var nt = o.querySelector('[data-pr-newtext]'); if (nt && s(nt.value)) items.push({ id: 'r_' + Date.now().toString(36), sect: 'note', text: s(nt.value), tpls: [], cust: [] });
  var payTpl = {}; Array.prototype.forEach.call(o.querySelectorAll('[data-pr-pay]'), function(x){ var k = x.getAttribute('data-pr-pay'); if (k !== '_company' && s(x.value)) payTpl[k] = s(x.value); });
  var pc = o.querySelector('[data-pr-pay="_company"]');
  var dr = {}; Array.prototype.forEach.call(o.querySelectorAll('[data-pr-draw]'), function(x){ if (num(x.value) > 0) dr[x.getAttribute('data-pr-draw')] = num(x.value); });
  var pr = {}; Array.prototype.forEach.call(o.querySelectorAll('[data-pr-price]'), function(x){ if (num(x.value) > 0) pr[x.getAttribute('data-pr-price')] = num(x.value); });
  var cs = {}; Array.prototype.forEach.call(o.querySelectorAll('[data-pr-cost]'), function(x){ if (num(x.value) > 0) cs[x.getAttribute('data-pr-cost')] = num(x.value); });
  var lic = {}; Array.prototype.forEach.call(o.querySelectorAll('[data-pr-lic]'), function(x){ if (s(x.value)) lic[x.getAttribute('data-pr-lic')] = s(x.value); });
  var nst = o.querySelector('[data-pr-lic-newst]'), nnu = o.querySelector('[data-pr-lic-newnum]'); if (nst && nnu && /^[A-Za-z]{2}$/.test(s(nst.value)) && s(nnu.value)) lic[s(nst.value).toUpperCase()] = s(nnu.value);
  var ncr = Array.prototype.map.call(o.querySelectorAll('[data-pr-nc-row]'), function(x){ return { type: x.getAttribute('data-pr-nc-row'), label: x.getAttribute('data-pr-nc-label'), pct: num(x.value) }; });
  if (ncr.length && !ncSplitOk(ncr).ok) return Promise.resolve(false);
  var sv0 = S.saved || lsGet(LS) || {}, ncs = ncr.length ? { rows: ncr, owner: !!(sv0.ncSplit && sv0.ncSplit.owner) || JSON.stringify(ncr.map(function(x){ return x.pct; })) !== JSON.stringify(ncDefault().rows.map(function(x){ return x.pct; })) } : sv0.ncSplit;
  var rec = { ncSplit: ncs, items: items, payDefault: pc ? s(pc.value) : 'net15', payTpl: payTpl, draws: dr, prices: pr, costs: cs, licenses: (Object.keys(lic).length ? lic : ((S.saved && S.saved.licenses) || {})), v: 1, updatedAt: nowIso(), by: myName(), _fe: nowIso() };
  S.saved = rec; lsSet(LS, rec);
  return kvWrite(KEY, rec);
}
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest ? e.target.closest('[data-pr-save]') : null; if (!b) return;
  var o = b.closest('.gcpr-ov'), m = o && o.querySelector('[data-pr-msg]');
  var ncr = Array.prototype.map.call(o.querySelectorAll('[data-pr-nc-row]'), function(x){ return { pct: num(x.value) }; });
  if (ncr.length && !ncSplitOk(ncr).ok) { if (m) { m.textContent = 'Not saved — the new-construction inspection draws must add to 80% (100% with the deposit).'; m.style.color = '#b42318'; } return; }
  b.disabled = true; if (m) m.textContent = 'Saving…';
  saveRules(o).then(function(ok){ b.disabled = false; if (m) { m.textContent = ok ? '✓ Saved — new estimates start with these.' : 'Not saved to the cloud — press Save again with a signal.'; m.style.color = ok ? '#166534' : '#b42318'; } try { paint(); } catch (x) {} });
}, true);

D.addEventListener('input', function(e){
  var t = e.target; if (!t || !t.hasAttribute || !t.hasAttribute('data-pr-nc-row')) return;
  var o = t.closest('[data-pr-nc]'), ck = ncSplitOk(Array.prototype.map.call(o.querySelectorAll('[data-pr-nc-row]'), function(x){ return { pct: num(x.value) }; })), m = o.querySelector('[data-pr-nc-msg]'), sv = t.closest('.gcpr-ov') && t.closest('.gcpr-ov').querySelector('[data-pr-save]');
  if (m) { m.textContent = ck.ok ? 'Total with the deposit: 100%' : 'Total with the deposit: ' + ck.total + '% — must be 100%'; m.style.color = ck.ok ? '#166534' : '#b42318'; }
  if (sv) sv.disabled = !ck.ok;   /* blocked inline until it adds to 100% */
}, true);
/* ── start: ride the CRM's render (no timers of our own that reach the cloud) ── */
function wrapGlobal(name){
  var f = W[name]; if (typeof f !== 'function' || f.__gcPR) return;
  var w = function(){ var r = f.apply(this, arguments); soon(); return r; }; w.__gcPR = true; try { W[name] = w; } catch (e) {}
}
var SI = 0;
(function(){ var prev = W.__gcCrmBox; W.__gcCrmBox = function(o){ var r = typeof prev === 'function' ? prev(o) : o; try { wrapDraws(); wrapPct(); wrapInsp(); if (!SI) SI = later(function(){ SI = 0; try { stampInvoices(); scanRetainage(); scanStopWork(); } catch (x) { warn(x); } try { placeStop(); } catch (x) {} }, 600); } catch (e) {} return r; }; })();
later(function(){ ['renderSlotTabs', 'addNewSlot', 'switchSlot', 'loadEst', 'newEst'].forEach(wrapGlobal); wrapDraws(); wrapPct(); soon(); load().then(function(){ soon(); }, function(){}); }, 1300);
W._gcPropTerms = { planFree: planFree, sig: function(){ var x = slotState(); return x ? JSON.stringify([x.custBy === 'person' ? x.cust : '', x._fe, x.add, x.pay, x.draw]) : ''; }, myPref: myPref, loadPref: loadPref, savePref: savePref, canPref: canPref, payOf: payOf, rules: rules, load: load, saveRules: saveRules, state: state,   /* patch PROPFIX: payment terms defaults */ apply: apply, frozen: frozen, onSave: onSave, mount: mount, paint: paint, editor: editor, jobHook: jobHook, jobType: jobType,
  lineItems: lineItems, lineText: lineText, prices: prices, unitPrices: unitPrices, unitPrice: unitPrice, coMarkup: coMarkup, setCoMarkup: setCoMarkup, ncMarkup: ncMarkup, coLic: coLic, licenseFor: licenseFor, licList: licList, licReminder: licReminder, stateOf: stateOf, licenseOnto: licenseOnto, mitPricing: MIT_PRICING, mitPriceList: null, ncDefault: ncDefault, ncSplitOk: ncSplitOk, setNcSplit: setNcSplit, inspPassed: inspPassed, depositPaid: depositPaid, drawsOf: drawsOf, approvedOf: approvedOf, setDrawAmount: setDrawAmount, planAuto: planAuto, makeDrawInvoice: makeDrawInvoice, drawsDue: drawsDue, scanRetainage: scanRetainage, drawLine: drawLine, PLANS: PLANS, drawCfg: drawCfg, canOnComp: canOnComp, prefFor: prefFor, savePrefFor: savePrefFor, prefOk: prefOk, prefLabel: prefLabel, /* patch PAYTERMS2 */ scanStopWork: scanStopWork, pastDue: pastDue, placeStop: placeStop, stopped: stopped, swAct: swAct, notes: function(){ return NOTE.slice(); }, stampInvoices: stampInvoices, payOf: payOf, custAuto: custAuto, builderEst: builderEst, slotState: slotState, CATALOG: CATALOG, PAY: PAY, TYPES: TYPES, KEY: KEY };
try { console.log('[GC] 📋 Proposal terms per job — notes / exclusions / clauses / payment terms (patch ESTFLOW) — _gcPropTerms'); } catch (e) {}
})();
