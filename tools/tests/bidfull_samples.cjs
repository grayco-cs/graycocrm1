/* bidfull_samples.cjs — patch BIDFULL: MADE-UP bid invitations (no live data; every company, person, address, e-mail,
   phone and link is invented; e-mail domains are .example / the platforms' own names) for the audit and test_BIDFULL.mjs.
   One per platform: BuildingConnected (three sizes), PlanHub, Bonfire, Ion Wave, OpenGov, Central Bidding, a GC's own e-mail with
   a PDF ITB, a city bid notice, and two later e-mails (a city addendum, a BuildingConnected "bid due extended"). */
'use strict';
const zlib = require('zlib');
/* a small real text PDF (Flate page contents, Helvetica) — one string per page */
function pdf(pages){
  const objs = [];
  const add = s => { objs.push(s); return objs.length; };
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const kids = [];
  const pagesId = objs.length + 1 + pages.length * 2;
  pages.forEach(txt => {
    const lines = String(txt).split('\n');
    const ops = 'BT /F1 10 Tf 50 760 Td 12 TL\n' + lines.map(l => '(' + l.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)') + ') Tj T*').join('\n') + '\nET';
    const z = zlib.deflateSync(Buffer.from(ops, 'latin1'));
    const c = add({ stream: z });
    kids.push(add('<< /Type /Page /Parent ' + pagesId + ' 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ' + font + ' 0 R >> >> /Contents ' + c + ' 0 R >>'));
  });
  add('<< /Type /Pages /Kids [' + kids.map(k => k + ' 0 R').join(' ') + '] /Count ' + kids.length + ' >>');
  const cat = add('<< /Type /Catalog /Pages ' + pagesId + ' 0 R >>');
  const parts = [Buffer.from('%PDF-1.4\n', 'latin1')]; const offs = []; let len = parts[0].length;
  objs.forEach((o, i) => {
    offs.push(len);
    const b = typeof o === 'string' ? Buffer.from((i + 1) + ' 0 obj\n' + o + '\nendobj\n', 'latin1')
      : Buffer.concat([Buffer.from((i + 1) + ' 0 obj\n<< /Length ' + o.stream.length + ' /Filter /FlateDecode >>\nstream\n', 'latin1'), o.stream, Buffer.from('\nendstream\nendobj\n', 'latin1')]);
    parts.push(b); len += b.length;
  });
  const xref = 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + offs.map(o => ('0000000000' + o).slice(-10) + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root ' + cat + ' 0 R >>\nstartxref\n' + len + '\n%%EOF\n';
  parts.push(Buffer.from(xref, 'latin1'));
  return Buffer.concat(parts);
}
const A = (from, name) => ({ email: from, name, domain: from.split('@')[1] });
const D = '2026-12-11T15:00:00.000Z';
function mail(id, from, name, subject, text, html, files){ return { id, from: A(from, name), to: [{ email: 'leads@grayco-cs.com' }], cc: [], subject, text, html: html || '', date: D, files: files || [], skipped: [], headers: { 'message-id': '<' + id + '@demo.example>' }, messageId: '<' + id + '@demo.example>' }; }

const BC_LINK = 'https://app.buildingconnected.com/opportunities/64f0c0ffee1234567890abcd/info';
const bc = mail('em-bc', 'team@buildingconnected.com', 'BuildingConnected', 'Invitation to Bid: Demo Riverside Medical Office Building - Roofing',
  'Demo Builders Inc. has invited you to bid on Demo Riverside Medical Office Building.\n'
  + 'Project Name: Demo Riverside Medical Office Building\n'
  + 'Location: 1200 Demo Ave, Memphis, TN 38103\n'
  + 'Bid Due: December 28, 2026 at 2:00 PM CST\n'
  + 'RFI Deadline: December 21, 2026 at 5:00 PM CST\n'
  + 'Pre-Bid Meeting: December 17, 2026 at 10:00 AM CST at the project site trailer (optional)\n'
  + 'Trade(s): 07 50 00 Membrane Roofing; 07 62 00 Sheet Metal Flashing\n'
  + 'Estimated Project Value: $1,250,000\n'
  + 'Description: New three-story medical office building, TPO roof over steel deck, about 32,000 SF.\n'
  + 'Project start: February 1, 2027; Substantial completion: June 30, 2027\n'
  + 'Contact: Jane Demo, Demo Builders Inc., jane.demo@demobuilders.example, (901) 555-0142\n'
  + 'Documents are in BuildingConnected: ' + BC_LINK + '\n',
  '<p>Demo Builders Inc. has invited you to bid.</p><a href="' + BC_LINK + '">View Opportunity</a> <a href="https://app.buildingconnected.com/unsubscribe?x=1">unsubscribe</a>');
const bcSmall = mail('em-bc2', 'team@buildingconnected.com', 'BuildingConnected', 'Invitation to Bid: Demo Corner Store Canopy',
  'Demo Small Builders LLC has invited you to bid on Demo Corner Store Canopy.\nProject Name: Demo Corner Store Canopy\nLocation: 45 Demo Market St, Collierville, TN 38017\nBid Due: January 6, 2027 at 2:00 PM CST\nTrade(s): 07 41 13 Metal Roof Panels\nEstimated Project Value: $45,000\n'
  + 'View: https://app.buildingconnected.com/opportunities/aaaabbbbccccdddd11112222/info\n');
const bcNoVal = mail('em-bc3', 'team@buildingconnected.com', 'BuildingConnected', 'Invitation to Bid: Demo Logistics Warehouse Reroof',
  'Demo Industrial Builders Inc. has invited you to bid on Demo Logistics Warehouse Reroof.\nProject Name: Demo Logistics Warehouse Reroof\nLocation: 900 Demo Freight Rd, Memphis, TN 38118\nBid Due: January 12, 2027 at 2:00 PM CST\nTrade(s): 07 54 00 Thermoplastic Membrane Roofing\n'
  + 'View: https://app.buildingconnected.com/opportunities/eeeeffff0000111122223333/info\n');
const PH_LINK = 'https://app.planhub.com/subcontractor/project/7f3e2a91-1111-4bbb-9ccc-123456789abc/details';
const planhub = mail('em-ph', 'noreply@planhub.com', 'PlanHub', "You've been invited to bid on Demo Elementary School Addition",
  "You've been invited to bid on Demo Elementary School Addition.\nGeneral Contractor: Demo General Contractors LLC\nContact: Bob Example, bob@demogc.example, 662-555-0199\n"
  + 'Bid Date: 01/08/2027 11:00 AM EST\nLocation: 455 Demo School Rd, Olive Branch, MS 38654\nTrades: Division 07 - Thermal and Moisture Protection, Division 09 - Finishes\n'
  + 'Scope: Classroom wing addition, 8 classrooms, standing seam metal roof and interior finishes.\nProject ID: 7f3e2a91-1111-4bbb-9ccc-123456789abc\nView project: ' + PH_LINK + '\n');
const BF_LINK = 'https://democounty.bonfirehub.com/opportunities/123456';
const bonfire = mail('em-bf', 'noreply@bonfirehub.com', 'Bonfire', 'New Opportunity: RFP 2026-114 Demo County Fire Station Roof Replacement',
  'Organization: Demo County Government\nProject: Demo County Fire Station 4 Roof Replacement\nReference #: RFP 2026-114\nClosing Date: Jan 12, 2027 2:00 PM CST\nQuestions Due: Jan 5, 2027 12:00 PM CST\n'
  + 'Project Location: 310 Demo Station Rd, Millington, TN 38053\nDescription: Remove and replace the modified bitumen roof at Fire Station 4 (about 9,500 SF), new insulation and flashing.\n'
  + 'A bid bond of 5% of the bid amount is required. Performance and payment bonds of 100% are required of the successful bidder.\n'
  + 'Submissions must be uploaded through the Bonfire portal; paper copies are not accepted.\nView the opportunity: ' + BF_LINK + '\n');
const IW_LINK = 'https://democity.ionwave.net/SourcingEvents.aspx?SourceType=1&eventid=2731';
const ionwave = mail('em-iw', 'notifications@ionwave.net', 'Ion Wave', 'Bid Event: IFB 27-0031 Demo City Public Works Facility Re-roof',
  'Bid Event: IFB 27-0031 Demo City Public Works Facility Re-roof\nOwner: City of Demo Southaven\nBid Close: 1/15/2027 at 10:00 AM Central\n'
  + 'Pre-Bid Conference: 1/6/2027 at 9:00 AM Central, Demo City Public Works, 900 Demo Yard Rd, Southaven, MS 38671 — attendance is MANDATORY.\n'
  + 'Project Address: 900 Demo Yard Rd, Southaven, MS 38671\nScope of Work: Re-roof of the 22,000 SF maintenance building with a 60 mil TPO system.\n'
  + 'This project is federally funded; Davis-Bacon prevailing wage rates apply.\nContractors must hold a Mississippi Certificate of Responsibility (MS contractor license) at the time of bid.\n'
  + 'Respond electronically through the Ion Wave e-bid portal: ' + IW_LINK + '\n');
const OG_LINK = 'https://procurement.opengov.com/portal/demo-sd/projects/98765';
const DRIVE = 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/view?usp=sharing';
const opengov = mail('em-og', 'procurement@opengov.com', 'OpenGov Procurement', 'Demo School District: Project Release — ITB 2027-02 Head Start Center Renovation',
  'Demo School District has released ITB 2027-02 Head Start Center Renovation.\nProject: Demo Head Start Center Renovation\nProposal due date: February 3, 2027, 2:00 PM CST\nQuestion submission deadline: January 20, 2027, 5:00 PM CST\n'
  + 'Project Location: 77 Demo Learning Ln, Memphis, TN 38127\nDescription: Interior renovation of the Head Start center, new roof, restrooms and finishes.\n'
  + 'DBE participation goal: 12%\nEstimated budget: $850,000\nAnticipated award: February 18, 2027\nSubmit responses through the OpenGov procurement portal.\n'
  + 'Portal: ' + OG_LINK + '\nDownload Plans: ' + DRIVE + '\n',
  '<a href="' + OG_LINK + '">View project</a> <a href="' + DRIVE + '">Download Plans</a>');
const CB_LINK = 'https://www.centralbidding.com/bids/889';
const DBX = 'https://www.dropbox.com/s/abc123xyz/Demo_Library_Specs.pdf?dl=0';
const central = mail('em-cb', 'info@centralbidding.com', 'Central Bidding', 'Bid Notification: Demo County Library Roof Repairs - Bid #CB-2026-889',
  'Bid Notification\nOwner: Demo Crittenden County Library Board\nProject: Demo County Library Roof Repairs\nBid #: CB-2026-889\nBid Opening: 12/30/2026 10:00 AM CST\n'
  + 'Site Visit: 12/18/2026 1:00 PM at 210 Demo Library Ln, West Memphis, AR 72301 (non-mandatory)\nProject Address: 210 Demo Library Ln, West Memphis, AR 72301\n'
  + 'Description: Repair of the built-up roof, replace roof drains and coping.\nSpecifications: ' + DBX + '\nElectronic bids accepted at ' + CB_LINK + '\n');
const ITB_PAGES = [
  'INVITATION TO BID\nDemo Credit Union Branch\nProject Address: 7700 Demo Pkwy, Germantown, TN 38138\nBid Due: January 20, 2027 at 2:00 PM CST\nGeneral Contractor: Demo Construct Co.\nContact: Mark Sample, Demo Construct Co., msample@democonstruct.example, 901-555-0177',
  'BID REQUIREMENTS\nBid Bond: 5% of the bid amount.\nInsurance: General Liability $1,000,000 per occurrence / $2,000,000 aggregate; Umbrella $5,000,000.\nA Tennessee contractor license is required for bids over $25,000.\nScope: Division 07 roofing and Division 08 storefront for the new branch.\nAward: February 15, 2027\nConstruction start: March 1, 2027; completion: August 31, 2027'
];
const itbPdf = pdf(ITB_PAGES);
const PLANS_URL = 'https://files.democonstruct.example/share/plans/DemoCU_Plans.pdf';
const BOX = 'https://app.box.com/s/abcd1234efgh5678';
const gcmail = mail('em-gc', 'msample@democonstruct.example', 'Mark Sample', 'ITB - Demo Credit Union Branch - Bids Due 1/20',
  'Hi all,\nPlease see the attached ITB for the Demo Credit Union Branch. Pricing for roofing and storefront please.\nPlans: ' + PLANS_URL + '\nSpecs on Box: ' + BOX + '\nThanks,\nMark Sample\nDemo Construct Co.\n901-555-0177\n', '',
  [{ name: 'ITB_Demo_CU.pdf', type: 'application/pdf', size: itbPdf.length, buf: itbPdf }]);
const CITY_IFB = 'https://www.cityofdemo.example/bids/2027-007/IFB_2027-007.pdf';
const city = mail('em-city', 'purchasing@cityofdemo.example', 'City of Demo Purchasing', 'Invitation for Bids – City of Demo Senior Center Roof Replacement – Bid No. 2027-007',
  'INVITATION FOR BIDS\nCity of Demo Senior Center Roof Replacement, Bid No. 2027-007\n'
  + 'Sealed bids will be received by the City of Demo, Purchasing Division, 100 Demo Main St, Room 2, Bartlett, TN 38134 until 2:00 PM local time on Thursday, January 28, 2027, and then publicly opened.\n'
  + 'Project location: 3000 Demo Senior Way, Bartlett, TN 38135.\nThe work consists of removing the existing shingle roof and installing a new architectural shingle roof, underlayment and gutters.\n'
  + 'A non-mandatory pre-bid conference will be held January 14, 2027 at 10:00 AM at the Senior Center, 3000 Demo Senior Way.\n'
  + 'Questions must be received in writing no later than January 19, 2027 at 5:00 PM.\nThe last addendum will be issued January 22, 2027.\n'
  + 'Bid security in the amount of 5% of the bid is required. Performance and payment bonds of 100% are required.\nTennessee prevailing wage rates apply.\n'
  + 'Bidders must hold a Tennessee contractor license with a BC-b classification.\nThe City has an MBE/WBE participation goal of 10%.\nEngineer\'s estimate: $420,000\n'
  + 'Award anticipated February 9, 2027. Completion within 120 calendar days of the notice to proceed.\nBid documents: ' + CITY_IFB + '\nContact: Pat Demo, Purchasing Agent, pdemo@cityofdemo.example, (901) 555-0110\n');
const cityAdd = mail('em-city-a1', 'purchasing@cityofdemo.example', 'City of Demo Purchasing', 'Addendum No. 1 – Bid No. 2027-007 – Senior Center Roof Replacement',
  'ADDENDUM NO. 1\nBid No. 2027-007, City of Demo Senior Center Roof Replacement\nThe bid due date is extended. Sealed bids will be received until 2:00 PM on Thursday, February 4, 2027.\n'
  + 'Questions must be received in writing no later than January 26, 2027 at 5:00 PM.\nQ&A: Gutters are 6 inch seamless aluminum.\n');
const bcExt = mail('em-bc-ext', 'team@buildingconnected.com', 'BuildingConnected', 'Bid due extended: Demo Riverside Medical Office Building',
  'The bid due date for Demo Riverside Medical Office Building has changed.\nBid Due: January 5, 2027 at 2:00 PM CST\nView Opportunity: ' + BC_LINK + '\n');

/* what each public link answers (the test's fake web) */
function filesFor(){
  return {
    [PLANS_URL]: { type: 'application/pdf', buf: pdf(['DEMO CREDIT UNION BRANCH\nSheet A1.01 Roof Plan', 'Sheet A2.01 Elevations']) },
    'https://app.box.com/shared/static/abcd1234efgh5678': { type: 'application/pdf', buf: pdf(['PROJECT MANUAL\nSection 07 54 00 TPO roofing\nSection 08 41 13 Storefront']), name: 'DemoCU_Specs.pdf' },
    'https://drive.google.com/uc?export=download&id=1AbCdEfGhIjKlMnOpQrStUvWxYz012345': { type: 'application/pdf', buf: pdf(['DEMO HEAD START CENTER\nPLANS\nSite visit: January 13, 2027 at 9:00 AM at 77 Demo Learning Ln']), name: 'HeadStart_Plans.pdf' },
    'https://www.dropbox.com/s/abc123xyz/Demo_Library_Specs.pdf?dl=1': { type: 'application/pdf', buf: pdf(['SPECIFICATIONS\nInsurance: General Liability $1,000,000 each occurrence; Automobile Liability $1,000,000 combined single limit.']) },
    [CITY_IFB]: { type: 'application/pdf', big: 64 * 1024 * 1024 }
  };
}
module.exports = { pdf, bc, bcSmall, bcNoVal, planhub, bonfire, ionwave, opengov, central, gcmail, city, cityAdd, bcExt, filesFor, ITB_PAGES, LINKS: { BC_LINK, PH_LINK, BF_LINK, IW_LINK, OG_LINK, CB_LINK, DRIVE, DBX, PLANS_URL, BOX, CITY_IFB } };
