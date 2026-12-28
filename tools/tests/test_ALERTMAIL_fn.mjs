/* Bid alert e-mails to leads@ from every site on the sign-up list become leads (owner 12/27: "all the public bids around me ... I can sign
   up later"). Made-up letters; the reader's answer is made up too: this checks the path around it (kept, linked, gated, one lead per job).
   node tools/tests/test_ALERTMAIL_fn.mjs [root] */
import { world, quiet } from './mailsafe_world.mjs';
const root = process.argv[2] || process.cwd(), say = quiet(), w = world(root, { at: '2026-12-29T17:00:00Z' });
let bad = 0, n = 0; const ok = (c, t, x) => { n++; if (!c) bad++; say((c ? 'PASS ' : 'FAIL ') + t + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 600))); };
Object.assign(process.env, { ANTHROPIC_API_KEY: 'test', BID_ALERTS_OFF: '1', PLANS_FETCH: '0', PLANROOM_AUTO: '0', BID_PORTAL_DRAFTS: '0', LEAD_HOLD: '0' });
let answer = null, asked = ''; w.ai = b => { asked = JSON.stringify(b.messages); return { stop_reason: 'tool_use', content: [{ type: 'tool_use', name: 'record_bid_leads', input: answer }] }; };
const leads = () => w.get('gc_lead_inbox', 'gc_lead_inbox_kv') || w.get('gc_lead_inbox') || [];
const go = async (from, subject, text, html, a) => { answer = a; asked = ''; const r = await w.send(w.mail(from, 'leads@grayco-cs.com', subject, text, [], { html })); await w.idle(); return r; };
const L = (o) => Object.assign({ project_name: '', owner: '', city: 'Memphis', state: 'TN', bid_due_date: '2027-01-21', lead_type: 'government' }, o);
const K = [
  ['Beacon (Jackson, Memphis)', 'notifications@beaconbid.com', 'New solicitation: Sample Community Center Roof Replacement', 'https://www.beaconbid.com/solicitations/sample/1/roof', L({ project_name: 'Sample Community Center Roof Replacement', owner: 'City of Sample', city: 'Jackson' })],
  ['Bonfire', 'no-reply@bonfirehub.com', 'New opportunity: Sample Library Renovation', 'https://sample.bonfirehub.com/opportunities/11', L({ project_name: 'Sample Library Renovation', owner: 'Sample Library' })],
  ['OpenGov', 'notifications@procurement.opengov.com', 'New project posted: Sample Terminal Restroom Remodel', 'https://procurement.opengov.com/portal/sample/projects/12', L({ project_name: 'Sample Terminal Restroom Remodel', owner: 'Sample Airport' })],
  ['Vendor Registry', 'noreply@vendorregistry.com', 'Bid notification: Sample Fire Station 9 Addition', 'https://vrapp.vendorregistry.com/Bids/View/Bid/13', L({ project_name: 'Sample Fire Station 9 Addition', owner: 'City of Sample', city: 'Millington' })],
  ['public notice e-mail (Smart Search)', 'smartsearch@publicnoticeads.com', 'Smart Search results: invitation to bid', 'https://www.publicnoticeads.com/tn/search/view.asp?N=14', L({ project_name: 'Sample High School Gym Floor Replacement', owner: 'Sample County Schools', city: 'Somerville' })],
  ['SAM.gov', 'notifications@sam.gov', 'Contract opportunity: Repair Roof Building 100', 'https://sam.gov/opp/15/view', L({ project_name: 'Repair Roof Building 100', owner: 'Sample Navy base', city: 'Millington' })],
  ['Plan House (PH Bidding)', 'noreply@phbidding.co', 'New project: Sample Clinic Build-out', 'https://www.phbidding.co/projects/16', L({ project_name: 'Sample Clinic Build-out', owner: 'Sample Clinic' }), 'planroom_notice'],
  ['Allen & Hoshall plan room', 'plans@allenhoshallplanroom.com', 'New project: Sample Elementary HVAC Replacement', 'https://www.allenhoshallplanroom.com/projects/17', L({ project_name: 'Sample Elementary HVAC Replacement', owner: 'Sample County School District', city: 'Hernando', state: 'MS' }), 'planroom_notice'],
  ['MLGW', 'purchasing@mlgw.org', 'MLGW Bid Notification: Sample Building Painting', 'https://www.mlgw.com/bids/18', L({ project_name: 'Sample Operations Building Painting', owner: 'Sample utility' })],
  ['SAP Ariba (UT, schools)', 'noreply@ansmtp.ariba.com', 'Sample University invites you: Dormitory Bathroom Renovation', 'https://discovery.ariba.com/rfx/19', L({ project_name: 'Sample Hall Dormitory Bathroom Renovation', owner: 'Sample University', city: 'Martin' })],
  ['Central Bidding', 'support@centralbidding.com', 'New bid: Sample Middle School Cafeteria Addition', 'https://www.centralbidding.com/bid/20', L({ project_name: 'Sample Middle School Cafeteria Addition', owner: 'Sample Schools', city: 'Senatobia', state: 'MS' })],
  ['Arkansas DBA (mailing list)', 'dba@sampleagency.arkansas.gov', 'DBA construction bids this week', 'https://arkansas.us1.list-manage.com/track/click?u=a&id=21&e=b', L({ project_name: 'Sample Armory Roof Repair', owner: 'Sample State Agency', city: 'West Memphis', state: 'AR' })],
  ['OneConnect (Shelby County)', 'noreply@oneconnectsuppliers.com', 'New sourcing event: Sample Office Building Flooring', 'https://shelby.oneconnectsuppliers.com/event/22', L({ project_name: 'Sample Office Building Flooring Replacement', owner: 'Sample County' })]
];
for (const [name, from, subject, url, lead, kind] of K) {
  const html = `<p>${subject}</p><p>Closes January 21, 2027 2:00 PM</p><a href="${url}">View bid</a><p><a href="https://x.list-manage.com/unsubscribe?u=1">Unsubscribe</a></p>`;
  const r = await go(from, subject, subject + '\nCloses January 21, 2027 2:00 PM\nView: ' + (/list-manage/.test(url) ? '(link)' : url), html, { kind: kind || 'public_bid', leads: [lead] });
  const x = leads().find(i => i.title === lead.project_name);
  ok(x && String(x.bidDue).startsWith('2027-01-21') && x.status === 'new', name + ': the letter is a lead with its due date', [r, asked.length, leads().map(i => i.title)]);
  if (/list-manage/.test(url)) { ok(x && !(x.plansLinks || []).some(l => /list-manage/.test(l.url)) && x.rawRef, name + ': no click-tracker link on the lead (the letter itself is kept)', x && x.plansLinks); continue; }
  ok(x && (x.plansLinks || []).some(l => l.url === url) && !(x.plansLinks || []).some(l => /unsubscribe/.test(l.url)), name + ': its own link is on the lead', x && x.plansLinks);
}
{ const before = leads().length; const r = await go('notifications@beaconbid.com', '3 new solicitations match your profile', 'Lawn mowers, police vehicles, city hall roof', '<p>3 new</p>', { kind: 'public_bid', leads: [L({ project_name: 'Purchase of Lawn Mowers' }), L({ project_name: 'Police Patrol Vehicles' }), L({ project_name: 'Sample City Hall Roof Repair', city: 'Jackson' })] });
  ok(leads().length === before + 1 && leads().some(i => /City Hall Roof/.test(i.title)), 'a letter with three: only the building work comes in', [r, leads().length - before]); }
{ const before = leads().length; await go('noreply@vendorregistry.com', 'Bid notification: Sample Community Center Roof Replacement', 'again', '<a href="https://vrapp.vendorregistry.com/Bids/View/Bid/99">View bid</a>', { kind: 'public_bid', leads: [K[0][4]] });
  ok(leads().length === before && leads().filter(i => i.title === K[0][4].project_name).length === 1, 'the same job from a second site: still one lead', leads().length - before); }
{ const before = leads().length; await go('noreply@beaconbid.com', 'Confirm your e-mail address', 'Click to confirm your account', '<a href="https://www.beaconbid.com/confirm/1">Confirm</a>', { kind: 'not_a_lead', leads: [] }); ok(leads().length === before, 'a sign-up confirmation is no lead'); }
{ process.env.ANTHROPIC_API_KEY = ''; const before = leads().length; await go('notifications@beaconbid.com', 'New solicitation: Sample Jail Kitchen Remodel', 'Sample Jail Kitchen Remodel. Closes January 28, 2027', '<a href="https://www.beaconbid.com/solicitations/sample/2/jail">View bid</a>', null); ok(leads().length === before + 1, 'the reader is not answering: the letter still comes in, to be read by a person', leads().slice(-1)[0]); }
ok(!w.out.some(x => /resend\.com\/emails|twilio/i.test(x[1]) && !/confirm/i.test(x[2])), 'nobody was written to about these', w.out.map(x => x[1]));
say(bad ? 'FAILED ' + bad + '/' + n : 'ALL PASS ' + n + '/' + n); process.exit(bad ? 1 : 0);
