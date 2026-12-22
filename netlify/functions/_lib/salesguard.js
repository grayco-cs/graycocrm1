/* ============================================================================
   GrayCo — 🧹 SALES & SPAM GUARD + 🚫 BLOCK LIST (patch SALESBLOCK).   netlify/functions/_lib/salesguard.js

   Owner 11/01 (a 2:25 AM "🚨 GrayCo EMERGENCY" text that was an AI-agent sales pitch sent through the website form):
   "This is an emergency line that late and I can't have any sales call and can't have just anyone wasting time in my
   phone that late. Don't let calls like this go through and block them."

   · isSales(text, sender) — one detector for every inbound path (website form, leads@ e-mail, texts, call transcripts,
     any new lead before it alerts). The rules block below is copied VERBATIM into index.html (tools/patch_SALESBLOCK.py).
     A sales message is never an emergency, whatever words it has (it overrides _lib/emergency.js, _lib/x10.js EMERG,
     _lib/smsroute.js EMERGENCY and _lib/smsmenu.js menu 5): no lead alert, page, on-call text, emergency call or
     automatic reply. It waits in Leads → 🧹 Sales & spam (admin + office) with "Not spam → make lead" and "🚫 Block".
   · The block list — gc_lead_inbox_kv "gc_sales_block" { phones: [10-digit], emails: [...], domains: [...],
     allowPhones / allowEmails (a "Not spam" sender is never filtered again) }. A blocked sender is dropped silently on
     every path (logged + counted): a text gets no reply / lead / alert, a call is rejected (busy), a website form or
     e-mail is ignored. Edited through netlify/functions/salesblock.js (admins and the office only).
   · The night rule (7 PM – 7 AM Central): a page / text / call to staff needs a REAL emergency — not sales, and emergency
     words in the customer's OWN message (never "24/7" or "urgent" alone, never a form's service drop-down), or the
     after-hours "press 1 for an emergency" choice.
   · Every decision is logged with its reason: gc_lead_inbox_kv "gc_sales_spam" { list (held), log, counts }.
   ========================================================================== */
'use strict';
const crypto = require('crypto');

/* RULES-BEGIN — patch SALESBLOCK: the same text runs in the CRM page (index.html); keep it ES5 */
/* patch PITCH2 (owner 11/26): form letters mass-sent to contractors — held even when they name a property or a renovation */
var SG_TEMPLATE = [
  ['form letter: "local real estate investor … foreclosure / before listing it"', /\b(i\x27m|i\u2019m|i\s+am)\s+(a|an)\s+(local\s+)?(real\s+estate\s+)?investor\b[\s\S]{0,400}\b(foreclos\w*|before\s+listing|list(ing)?\s+it\s+for\s+sale|flip(ping)?|wholesal\w*|bank[\s-]owned|reo\b)/i],
  ['cold-pitch opener: "not sure who reads these"', /\bnot\s+sure\s+(who|if\s+anyone)\s+(reads|checks|sees|monitors)\s+(these|this|this\s+inbox|this\s+form|the\s+messages)\b|\bmight\s+not\s+(even\s+)?be\s+a\s+priority\b|\bnot\s+sure\s+(if\s+)?(this\s+is|i\x27m\s+reaching)\s+the\s+right\s+(person|place)\b/i]
];
var SG_STRONG = [
  ['vendor intro: "we are a … firm / agency"', /\b(we\s+are|we\x27re|i\s+am|i\x27m)\s+(a|an)\s+[^.!?\n]{0,40}\b(firm|agency|consultancy|consulting\s+(firm|company)|outsourcing\s+company|service\s+provider)\b/i, 1],
  ['bookkeeping / accounting services', /\b(bookkeeping|book\s*keeping|accounting\s+(firm|services|team)|tax\s+(preparation|services)|payroll\s+services|fractional\s+cfo|virtual\s+cfo)\b/i],
  ['pitch: "we build / help businesses like…"', /\b(i|we)\s+(build|create|design|develop|make|do|help|provide|offer|specialize\s+in|work\s+with|serve)\b[^.!?\n]{0,80}\b(businesses|companies|contractors|roofers|business\s+owners|brands|agencies|home\s*service)/i, 1],
  ['pitch: "businesses like yours / GrayCo"', /\b(businesses|companies|contractors|roofers|brands|owners)\s+like\s+(yours|you|grayco|your\s+(company|business))\b/i, 1],
  ['AI agent / AI receptionist', /\bai[\s-]*(agents?|receptionists?|assistants?|chat\s*bots?|voice\s*(agents?|assistants?)|phone\s*(agents?|answering)|employees?|sales\s*reps?|powered)\b/i],
  ['chatbot', /\bchat\s*-?\s*bots?\b/i],
  ['SEO', /\bseo\b|search\s+engine\s+optimi[sz]/i],
  ['Google ranking / first page', /\b(google|search)\s+(rankings?|rank|placement|first\s+page|page\s+(one|1))\b|\bfirst\s+page\s+(of|on)\s+google\b|\brank\s+(higher|#?\s*1|first|on\s+google)\b|\btop\s+of\s+google\b/i],
  ['leads for your business', /\b(leads?|appointments|customers|clients|calls|jobs)\s+(for|to)\s+your\s+(business|company)\b|\blead[\s-]*gen(eration)?\b|\b(generate|deliver|send\s+you|get\s+you|drive|bring\s+you)\s+(more\s+)?(\w+\s+){0,2}(leads|appointments)\b|\b(get|generate|drive|win)\s+more\s+(customers|clients|leads|calls|reviews|jobs)\b/i],
  ['marketing agency', /\b(marketing|advertising|digital|growth|social\s+media|seo|web)\s+(agency|agencies|company|firm|services|partner|consultant|expert)s?\b|\bdigital\s+marketing\b|\bpay[\s-]per[\s-](click|lead)\b|\bppc\b/i],
  ['web design', /\bweb\s*(site)?\s*(design|designer|development|developer|redesign|makeover|audit)\b/i],
  ['partnership', /\bpartner(ship)?\s+(with\s+(you|grayco|your)|opportunit)|\bstrategic\s+partnership\b|\b(white[\s-]label|affiliate)\s+(program|partner)/i, 1],
  ['funding / working capital', /\bworking\s+capital\b|\bbusiness\s+(funding|loans?|line\s+of\s+credit|financing)\b|\bmerchant\s+cash\b|\bpre[\s-]?approved\s+for\b|\bfunding\s+(offer|for\s+your)\b|\bsba\s+loan\b/i],
  ['merchant / card processing', /\b(credit\s+card|card|merchant|payment)\s+processing\b|\bprocessing\s+fees\b|\bmerchant\s+services\b/i],
  ['virtual assistant / outsourcing', /\bvirtual\s+(assistants?|receptionists?|staff)\b|\boutsourc/i],
  ['book a call / demo', /\b(book|schedule|set\s+up|hop\s+on|jump\s+on|grab)\s+(a\s+|an\s+)?(quick\s+|short\s+|brief\s+|free\s+)?(\d+[\s-]*min(ute)?s?\s+)?(call|demo|meeting|chat|zoom)\b|\b\d{1,2}[\s-]*min(ute)?s?\s+(call|chat|meeting|demo|zoom|of\s+your\s+time)\b|\bfree\s+(demo|trial|audit|analysis)\b/i, 1],
  ['unsubscribe / reply STOP', /\bunsubscribe\b|\breply\s+["'“]?stop\b|\btext\s+["'“]?stop\b|\bstop\s+to\s+(opt|unsub|end|cancel)/i, 1],
  ['reviews / listing', /\breview\s+(management|generation)\b|\b(google|business)\s+(listing|profile)\b[^.]{0,60}\b(suspend|verif|update|optimi|claim)/i],
  /* patch PITCH3 (owner 12/4: "these should never reach us, anyone trying to sell us stuff") — the website / marketing audit pitch */
  ['pitch: "more traffic / conversions"', /\b(more|increase|boost|drive|grow|double|triple)\s+(your\s+)?(website\s+|online\s+|web\s+)?(traffic|conversions?|visibility|engagement|online\s+presence|sales|revenue)\b|\bconversion\s+rates?\b/i],
  ['pitch: "I reviewed your website"', /\b(reviewed|looked\s+(at|over|through)|came\s+across|visited|checked\s+out|audited|analy[sz]ed|went\s+through)\s+your\s+(website|web\s*site|site|online\s+presence|google\s+(listing|profile)|social\s+media|facebook|instagram|brand)\b/i],
  /* patch SUBPITCH (owner 11/19: "We shouldn't be getting texts like these") — the follow-up pitch ("interested in the offer? I could set it up for free, then you can test it out") */
  ['"interested in the offer"', /\binterested\s+in\s+(the|my|our|this)\s+(offer|deal|program|proposal)\b|\b(the|my|our)\s+offer\s+(i|we)\s+(sent|mentioned|made)\b/i],
  ['"set it up for free / test it out"', /\bset\s+(it|this|that|everything|you|it\s+all)\s+up\s+(for\s+)?(free|at\s+no\s+(cost|charge))\b|\b(test|try)\s+it\s+out\b|\bfree\s+(setup|set[\s-]up|onboarding|trial)\b/i],
  ['staffing / recruiting', /\b(staffing|recruiting|recruitment)\s+(agency|agencies|firm|company|services|solutions)\b|\btemp(orary)?\s+(labor|workers|staff)\s+(for|to)\s+your\b/i],
  ['customer financing program', /\b(offer|provide)\s+(your\s+)?(customers|clients|homeowners)\s+financing\b|\b(customer|consumer|homeowner|contractor)\s+financing\s+(program|platform|solution|partner)s?\b/i],
  /* patch SPAM2 (owner 12/8, a website "Free estimate" that was a $49.99-a-month website offer: "We shouldn't see these leads ever, you
     should be screening these leads so we don't see them") — someone offering a service TO GrayCo, not asking for work at a property */
  ['monthly price offer ("$49 a month")', /\$\s?\d[\d,]*(\.\d{1,2})?\s*(\/\s*(mo|mon|month)\b|(a|per|each|every|\/)\s*month\b|monthly\b|a\s+mo\b)|\b(just|only)\s+\$\s?\d[\d,]*(\.\d{1,2})?\s+(a|per)\s+(month|week)\b/i],
  ['website companies / packages', /\bwebsite\s+(compan(y|ies)|agenc(y|ies)|firms?|builders?|packages?|plans?|hosting|services|guys)\b|\bmost\s+[\w\s-]{0,30}\b(companies|agencies|firms|guys)\s+(will\s+|would\s+)?(charge|pitch|ask|want)\b/i],
  ['"reply YES"', /\b(reply|respond|text|answer)\s+(back\s+)?(with\s+)?["'“‘]\s*(yes|y|interested)\s*["'”’]|\b(reply|respond|text)\s+(back\s+)?yes\s+(to\s+(get|start|claim|this|me|us|[\w.+-]+@)|and\s+(we|i)\b|if\s+(you\x27re|you\s+are)\s+interested)/i],
  ['"we\x27ll build it" (a website / app for you)', /\btell\s+(us|me)\s+to\s+(build|start|set\s+it\s+up|go\s+ahead)\b|\b(build|design|launch|redo|rebuild|create|make)\s+(you\s+)?(a\s+|your\s+|the\s+)?(new\s+|custom\s+|modern\s+|professional\s+|mobile[\s-]friendly\s+)?(website|web\s*site|landing\s+page|mobile\s+app|online\s+store)\b/i],
  ['app / software / answering service pitch', /\b(our|my)\s+(app|software|platform|tool|crm|system|service)\s+(helps?|lets?|can\s+help|will\s+help|automatically|handles?)\b|\bcrm\s+(for|built\s+for|made\s+for)\s+(contractors|roofers|construction)\b|\banswering\s+service\b|\bnever\s+miss\s+(another\s+|a\s+)?(call|lead|customer|job)s?\b/i],
  ['loan / credit / card-rate offer', /\bequipment\s+(financing|loans?|leasing)\b|\bcash\s+advance\b|\bline\s+of\s+credit\s+(up\s+to|of)\b|\b(approved|qualify|qualified)\s+for\s+(up\s+to\s+)?\$\s?\d|\b(lower|cut|reduce|slash)\s+(your\s+)?(credit\s+card\s+|card\s+|processing\s+|merchant\s+)?(rates|fees|processing\s+costs)\b|\bcredit\s+card\s+(rates|fees)\b|\bloan\s+offer\b/i],
  ['staffing / offshore team', /\b(offshore|overseas|remote)\s+(team|staff|workers|assistants?|talent)\b|\bdedicated\s+(virtual\s+)?(assistants?|team\s+members?)\b|\bhire\s+(a|an|your\s+own)\s+(virtual|remote)\b/i],
  ['guest post / backlinks', /\bguest\s+posts?\b|\bback[\s-]?links?\b|\bsponsored\s+(posts?|articles?|content)\b|\blink\s+(building|insertion|exchange)\b|\bdomain\s+authority\b/i],
  ['domain / listing renewal notice', /\bdomain\s+(name\s+)?(registration|renewal|expir\w*|services?)\b|\bdomain\s+(is\s+)?(about\s+to\s+|going\s+to\s+)?expir\w*|\b(business\s+)?(directory|listing)\s+(renewal|registration|subscription|expir\w*)\b|\bfinal\s+notice\b[^.]{0,60}\b(domain|listing|directory)\b/i],
  ['leads for sale', /\b(exclusive|qualified|pre[\s-]?qualified|verified|shared|ready[\s-]to[\s-]buy)\s+(roofing\s+|construction\s+|contractor\s+|home\s*owner\s+|remodel(ing)?\s+|insurance\s+|storm\s+)?(leads|appointments)\b|\bsell(ing)?\s+(you\s+)?(roofing\s+|construction\s+)?leads\b/i],
  ['price per lead', /\$\s?\d[\d,]*(\.\d{1,2})?\s*(per|a|each|\/)\s*(lead|appointment)\b|\b(per|each)\s+(lead|appointment)\b/i],
  ['pitch opener: "I noticed your website / you\x27re not ranking"', /\bi\s+(noticed|saw|see)\s+(that\s+)?(you\s+(are|\x27re)\s+not|you\s+aren\x27t|your\s+(website|site|web\s*site|google|listing|online|business\s+(isn\x27t|is\s+not)))/i],
  ['ads / review management', /\b(manage|run|set\s+up|launch|handle)\s+(your\s+)?(google|facebook|meta|instagram|ppc|online|social(\s+media)?)\s+ads\b|\b(google|facebook|meta)\s+ads\s+(management|manager|campaigns?\s+for\s+you|expert)\b|\breputation\s+management\b|\bmore\s+(5|five)[\s-]star\s+reviews\b/i],
  /* patch APPRSMOOTH (owner 12/8: a website "lead" from a marketing / revenue company reached ✅ Approvals as a customer e-mail) —
     the growth / revenue pitch: someone selling GrayCo more revenue, booked jobs or a "system", not asking for work at a property */
  ['revenue / growth company or system', /\b(revenue|growth|client[\s-]+acquisition|customer[\s-]+acquisition|appointment[\s-]+setting|lead[\s-]+gen(eration)?|sales)\s+(growth\s+|operations\s+)?(compan(y|ies)|agenc(y|ies)|firms?|partners?|systems?|engines?|machines?|frameworks?|programs?|acceleration|accelerators?|consultants?|consulting|specialists?|experts?)\b|\brevenue\s+(growth|acceleration|operations|engine|team)\b|\b(outbound|inbound|cold[\s-]+e-?mail|cold[\s-]+calling)\s+(marketing|campaigns?|outreach|lead\s+gen\w*)\b|\bgrowth\s+(framework|system|engine|partner|marketing|hacking)\b/i],
  ['"add $50k in monthly revenue / 6 figures"', /\b(add(ed|ing)?|generat(e|ed|ing)|scal(e|ed|ing)|grow(n|ing)?|hit(ting)?|reach(ed|ing)?|make|making|clos(e|ed|ing))\b[^.!?\n]{0,40}(\$\s?\d[\d,.]*\s*(k|m|mm|million|thousand)?\+?(\s*[-–]\s*\$?\s?\d[\d,.]*\s*(k|m|mm|million|thousand)?)?\s*(\+\s*)?(in\s+|of\s+|per\s+|a\s+)?(new\s+|extra\s+|additional\s+)?(monthly\s+|annual\s+|yearly\s+|recurring\s+)?(revenue|sales|profits?)\b|\b(six|seven|eight|6|7|8)[\s-]figures?\b)/i],
  ['"scale / grow your … business"', /\b(scal(e|ing)|grow(ing)?|expand(ing)?)\s+(your|their)\s+([\w-]+\s+){0,2}(business|company|revenue|sales|pipeline|brand)\b|\b(increase|boost|grow|double|triple|maximi[sz]e)\s+(your|their)\s+(profits?|profit\s+margins?|margins|revenue|bookings|close\s+rates?|sales|average\s+ticket)\b/i],
  ['"fill your calendar / done for you / pay for results"', /\bfill\s+(up\s+)?(your|their)\s+(calendar|pipeline|schedule|funnel)\b|\bdone[\s-]+for[\s-]+you\b|\bpay\s+(only\s+)?(for|per)\s+(results|performance|booked|appointments?|closed\s+jobs?)\b|\bno\s+retainers?\b|\bperformance[\s-]+(based\s+)?(marketing|pricing|model)\b|\b(booked|qualified)\s+(estimates|appointments|jobs|calls|inspections)\s+(every|each|per|a)\s+(week|month)\b/i],
  /* patch LEADSPAM (owner 12/11, a website "lead" from Orlando on gmail that reached ✅ Approvals as "First e-mail to a new lead": "I reviewed
     your website and see some serious potential… generate more traffic… more conversions… share my findings") — the audit pitch's other words */
  ['pitch: "I see (serious) potential"', /\b(see|saw|noticed|found|spotted)\s+(some\s+|a\s+lot\s+of\s+|real\s+|huge\s+|great\s+|serious\s+|untapped\s+)+potential\b|\b(untapped|missed|huge)\s+(online\s+)?potential\b|\byour\s+(website|site|web\s*site)\s+(has|could|is\s+missing|isn\x27?t|is\s+not|needs?|lacks?)\b/i],
  ['rank on Google / search', /\b(rank|ranking|show\s+up|appear)\s+(higher\s+|better\s+|first\s+)?(on|in)\s+(the\s+)?(google|search|maps|search\s+results)\b|\b(google|search)\s+(visibility|maps\s+ranking)\b/i],
  ['app development', /\b(mobile\s+|web\s+|custom\s+)?app(lication)?\s+development\b|\b(develop|build|create|design)\s+(a|an|your)\s+(own\s+)?(custom\s+)?(mobile\s+|ios\s+|android\s+)?app\b|\bapp\s+(developer|development\s+(company|agency|team))s?\b/i],
  ['funding / loan offer', /\b(get|getting)\s+(you\s+)?funded\b|\bfunding\s+(options?|solutions?|approval|up\s+to)\b|\b(approved|qualify|qualified|eligible)\s+for\s+(a\s+)?(business\s+)?(funding|loan|grant)\b|\b(business|small[\s-]business)\s+grants?\b|\b(low|lower)[\s-]interest\s+(loan|financing)\b/i],
  ['"N more leads / jobs a month"', /\b(get|getting|bring|send|deliver)\s+(you|contractors|roofers|businesses|companies|clients|owners)\s+(\d+\+?\s+)?(more|new|extra|additional)\s+(leads|jobs|appointments|customers|calls|clients)\b|\b\d+\+?\s+(more|new|extra|additional)\s+(leads|jobs|appointments|customers|calls|clients)\s+(a|per|each|every)\s+(month|week)\b/i],
  ['"business owner" pitch', /\bas\s+a\s+(busy\s+|fellow\s+|small\s+)?business\s+owner\b|\b(fellow|busy|smart|savvy)\s+business\s+owners?\b|\bbusiness\s+owners?\s+(like\s+you|such\s+as\s+yourself|in\s+your\s+(area|industry))\b/i, 1]
];
var SG_WEAK = [
  ['"can we connect"', /\b(can|could|may)\s+we\s+connect\b|\blet\x27?s\s+connect\b|\bhappy\s+to\s+connect\b/i],
  ['project far outside TN / MS / AR', /\b(los\s+angeles|san\s+diego|san\s+francisco|new\s+york|chicago|houston|dallas|phoenix|las\s+vegas|seattle|miami|denver|boston|atlanta|california|florida|orlando|tampa|jacksonville|austin|san\s+antonio|charlotte|detroit|philadelphia|toronto|dubai|bangladesh|nigeria|ukraine|vietnam|new\s+jersey|ontario|london|india|pakistan|philippines)\b/i],
  ['mentions "your website / business"', /\byour\s+(website|site|online\s+presence|google\s+(listing|profile)|business|company|brand)\b/i],
  ['introduces a company ("I\'m X from Y")', /\b(I'?m|I\s+am|[Tt]his\s+is|[Mm]y\s+name\s+is)\s+[A-Z][a-z]+(\s+[A-Z][a-z]+)?\s*,?\s*(from|with|at|of|here\s+from)\s+[A-Z][\w&.'-]*/],
  ['demo / quick call', /\bdemo\b|\bquick\s+(call|chat|question\s+for\s+the\s+owner)\b|\bowner\s+or\s+manager\b|\bdecision\s+maker\b/i],
  ['offer / pricing', /\bper\s+month\b|\/mo\b|\bmonthly\s+fee\b|\bno\s+contract\b|\blimited\s+time\b|\bspecial\s+offer\b|\brisk[\s-]free\b|\bguaranteed?\s+results\b/i],
  ['"send details / interested?"', /\bwant\s+me\s+to\s+send\b|\bcan\s+i\s+send\b|\bwould\s+you\s+be\s+(open|interested)\b|\binterested\s*\?|\bworth\s+a\s+(chat|call|look)\b|\bopen\s+to\s+(a|learning)\b/i],
  ['software / automation', /\b(software|platform|automat(e|ion|ed)|saas)\b/i],
  ['uses the business name', /\bgrayco\s+construction(\s+services)?\b/i],
  /* patch PITCH3 */
  ['"share my findings / show you how I can help"', /\bshare\s+(my|our|the)\s+(findings|ideas|thoughts|audit|report|analysis)\b|\bshow\s+you\s+how\s+(i|we)\s+(can|could)\s+help\b|\bget\s+you\s+(results|more)\b|\bturn\s+things\s+around\b|\bpresent\s+your\s+brand\b/i],
  /* patch SUBPITCH */
  ['chaser: "checking in one more time"', /\bjust\s+(checking|following)\s+(in|up)\s+(one\s+(more|last|final)\s+time|again\s+to\s+see\s+if\s+you)\b|\bone\s+(more|last|final)\s+(time|follow[\s-]?up)\b[^.]{0,40}\b(interested|offer)\b/i],
  ['"close more projects / decide if you…"', /\bclose\s+(a\s+few|more|some)\s+(projects|deals|jobs|sales)\b|\bdecide\s+if\s+(you|it)\b/i],
  /* patch SPAM2 */
  ['"no obligation / cancel anytime"', /\bno[\s-]+obligation\b|\bno\s+strings\s+attached\b|\bcancel\s+any\s*time\b|\bno\s+(setup|set[\s-]up|upfront)\s+fees?\b/i],
  ['"are you the owner?"', /\b(are\s+you|is\s+this)\s+the\s+(business\s+)?owner\b|\b(speak|talk)\s+(with|to)\s+the\s+(business\s+)?owner\b|\bwho\s+(handles|is\s+in\s+charge\s+of)\s+(your\s+)?(marketing|website|advertising|payroll|hiring)\b/i],
  ['offers us a service ("we offer / we sell")', /\b(we|i)\s+(offer|provide|sell|specialize\s+in)\b|\b(we|i)\s+can\s+get\s+you\s+(to|on|ranked|more|results|listed)\b/i],
  ['"prices start at / renew now"', /\bprices?\s+start(ing)?\s+at\b|\bstarting\s+at\s+(just\s+|only\s+)?\$|\brenew\s+(now|today)\b|\bact\s+now\b|\bfraction\s+of\s+the\s+cost\b/i],
  /* patch APPRSMOOTH */
  ['"case studies / see if it\x27s a fit"', /\bcase\s+stud(y|ies)\b|\b(see|find\s+out)\s+if\s+(it\x27?s|it\s+is|we\x27?re|we\s+are|this\s+is|we\x27d\s+be|we\s+would\s+be)\s+a\s+(good\s+)?fit\b|\b(do\s+you\s+have|got)\s+(\d{1,2}|a\s+few|five|ten|fifteen)\s+min(ute)?s\b|\b(are\s+you|you\s+guys)\s+(currently\s+)?(taking\s+on|looking\s+(for|to\s+take\s+on)|open\s+to)\s+(more|new)\s+(projects|jobs|clients|customers|work)\b/i],
  ['"I can help you get / grow…"', /\b(i|we)\s+(can|could|will|\x27ll)\s+help\s+(you|your\s+(business|company|team))\s+(get|grow|scale|win|land|book|save|increase|stand\s+out)\b|\bhelp\s+(you\s+)?(grow|scale)\s+your\s+(business|company)\b/i],
  /* patch LEADSPAM */
  ['"share / send you my findings / a free report"', /\b(send|share|show)\s+(you\s+)?(a\s+|my\s+|our\s+|the\s+)?(free\s+)?(findings|report|audit|analysis|proposal|video\s+audit|mock[\s-]?up)\b|\bfree\s+(website\s+|seo\s+|marketing\s+)?(report|audit|analysis|consultation|mock[\s-]?up)\b/i]
];
/* patch SPAM2: a job seeker (not a customer; never a lead) — "are you hiring", "looking for a job", "my résumé" */
var SG_JOB = /\b(are\s+you|you\s+guys|y\x27?all)\s+(currently\s+|still\s+)?hiring\b|\b(any|have\s+any)\s+(job\s+)?(openings|positions\s+(open|available))\b|\blooking\s+for\s+(a\s+)?(job|employment|full[\s-]time\s+work|part[\s-]time\s+work)\b|\b(my|attached\s+(is\s+)?my)\s+(resume|résumé|cv)\b|\bapply\s+for\s+(a|the|any)\s+(job|position|opening)\b|\bbuscando\s+trabajo\b|\b(need|want)\s+(a\s+)?job\b/i;
/* a property of their own, in their own words: never a job seeker */
var SG_MINE = /\bmy\s+(house|home|roof|property|ceiling|basement|kitchen|bathroom|attic|garage|building|business\s+roof)\b|\b(mi\s+casa|mi\s+techo)\b/i;
/* a customer's own need (water, a leak, the roof, a claim, an estimate, my house …): a pitch must be much clearer then */
var SG_NEED = /\b(water|leak(s|ing|ed)?|roof(s|ing)?|storm|hail|wind\s+damage|tree|fire|smoke|flood(ed|ing)?|pipe|burst|mou?ld|insurance|claim|adjuster|estimate|inspection|repair|damage|ceiling|gutters?|siding|shingles?|project|bids?|renovat\w*|remodel\w*|building|sq\s*ft|square\s+feet)\b|\bmy\s+(house|home|roof|property|ceiling|basement|kitchen|bathroom|attic|garage)\b/i;
/* an adjuster / a carrier / a claim: never a pitch on its own */
var SG_TRUST = /\b(adjuster|adjustor|claim\s*(#|no\.?|number)|policy\s*(#|holder|number)|insured|state\s*farm|allstate|usaa|farmers|nationwide|liberty\s+mutual|progressive|travelers|geico|erie|auto[\s-]?owners|shelter\s+insurance|homesite|safeco)\b/i;
/* patch LEADBOTH (owner 11/12: "in the automatic leads I want to see asbestos and mold leads"): a message about asbestos / lead paint /
   mold / abatement work is never held as a sales pitch (the same words as _lib/envwords.js; mosquito / tax / weed abatement and
   injection molds do not count) */
var SG_ENV = /\basbestos\b|\bACMs?\b|\blead[\s-]*(based\s+)?paint\b|\bLBP\b|\blead\s+(abatement|hazard|remediation|inspection|testing|removal)\b|\bRRP\b|\bmou?ld\b|\bmicrobial\b|\bhaz[\s-]?mat\b|\bhazardous\s+materials?\b|\benvironmental\s+remediation\b|\babatement\b/i;
var SG_ENV_NOT = /\b(mosquito|pest|weed|noise|tax|nuisance|odou?r|dust|rodent|vector|graffiti)\s+abatement\b|\b(injection|plastic|blow|die|casting|concrete|silicone|rubber)\s+mou?lds?\b|\bmou?lds?\s+(injection|making|maker|press)\b/ig;
/* patch LEADSPAM: free / personal mail providers — never a "business domain" (a domain block is never suggested for these) */
var SG_FREE = /^(gmail|googlemail|yahoo|ymail|rocketmail|hotmail|outlook|live|msn|aol|icloud|me|mac|comcast|att|sbcglobal|bellsouth|verizon|charter|cox|protonmail|proton|gmx|mail|zoho|yandex)\.(com|net|me|co\.uk|de|ru)$/i;
var SG_DOMAIN = /(seo|market|leads?|digital|media|growth|agency|funding|capital|ventures|outreach|automation|revenue|funnel)[\w-]*\.[a-z]{2,}$/i;
function sgStr(v){ return v == null ? '' : String(v); }
/* → '' (not sales) or the reasons, e.g. "AI agent / AI receptionist; SEO (score 9)" */
/* patch SPAM2: the score itself → { hit, unsure, score, strong, need, why } — unsure: not a pitch by the rules, but close enough that the AI
   helper is asked (server only; the page just shows the rules' answer) */
function sgScore(text, sender){
  var t = sgStr(text), snd = sender && typeof sender === 'object' ? sender : { email: sgStr(sender) }, none = { hit: false, unsure: false, score: 0, strong: 0, need: false, why: '' };
  if (!t.replace(/\s+/g, '')) return none;
  if (SG_ENV.test(t.replace(SG_ENV_NOT, ' '))) return none;   /* patch LEADBOTH: abatement / mold work is kept */
  for (var tq = 0; tq < SG_TEMPLATE.length; tq++) if (SG_TEMPLATE[tq][1].test(t)) return { hit: true, unsure: false, score: 9, strong: 3, need: false, why: SG_TEMPLATE[tq][0] + ' (score 9)' };   /* patch PITCH2 */
  var why = [], score = 0, strong = 0, i;
  for (i = 0; i < SG_STRONG.length; i++) if (SG_STRONG[i][1].test(t)) { why.push(SG_STRONG[i][0]); score += 3; strong++; }
  for (i = 0; i < SG_WEAK.length; i++) if (SG_WEAK[i][1].test(t)) { why.push(SG_WEAK[i][0]); score += 1; }
  var em = sgStr(snd.email).toLowerCase(), dom = em.indexOf('@') > 0 ? em.slice(em.indexOf('@') + 1) : '';
  if (dom && SG_DOMAIN.test(dom)) { why.push('sales-sounding e-mail domain'); score += 1; }
  if (sgStr(snd.company) && SG_WEAK[1][1].test(t)) score += 1;   /* a company typed on a homeowner form + "I'm X from Y" */
  /* patch SPAM2: "reply to <another address>" — the message asks for answers at an e-mail that is not the sender's own */
  var mails = t.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || [], other = false;
  for (i = 0; i < mails.length; i++) { var md = mails[i].toLowerCase().slice(mails[i].indexOf('@') + 1); if (md !== dom && !/(^|\.)grayco-cs\.com$/.test(md)) other = true; }
  if (other && /\b(reply|respond|write|e-?mail|contact|reach)\b/i.test(t)) { why.push('asks for replies at another e-mail'); score += 1; }
  if (SG_TRUST.test(t)) score -= 3;
  var need = SG_NEED.test(t.replace(/grayco\s+construction(\s+services)?/ig, ' '));
  /* patch SPAM2: no property address and no work of their own named (a form with an address field left empty) */
  if (snd.address === '' && !need && score > 0) { why.push('no property address or work named'); score += 1; }
  /* patch LEADSPAM: a free e-mail (gmail, yahoo …) with no property / work named and already pitch-like: one more point */
  if (SG_FREE.test(dom) && !need && strong >= 1 && snd.address !== '') { why.push('free e-mail, no project or property named'); score += 1; }
  var hit = need ? (strong >= 1 && score >= 6) : (score >= 4 && (strong >= 1 || score >= 5));
  var unsure = !hit && (need ? (strong >= 1 && score >= 3) : (strong >= 1 || score >= 2));
  return { hit: hit, unsure: unsure, score: score, strong: strong, need: need, why: why.length ? why.join('; ') + ' (score ' + score + ')' : '' };
}
function sgWhy(text, sender){ var r = sgScore(text, sender); return r.hit ? r.why : ''; }
/* patch SPAM2: '' or why it is someone looking for a job (never when they name a property of their own) */
function sgJobWhy(text){ var t = sgStr(text); if (!t || SG_MINE.test(t) || SG_TRUST.test(t) || SG_BIDINV_J.test(t)) return ''; var m = t.match(SG_JOB); return m ? 'job seeker ("' + m[0].replace(/\s+/g, ' ').slice(0, 40) + '")' : ''; }
var SG_BIDINV_J = /\binvit\w*\s+(you\s+)?(to\s+)?bid\b|\bbid\s+invit\w*|\brequest\s+for\s+(proposals?|quotes?|bids?)\b/i;
function sgIsSales(text, sender){ return !!sgWhy(text, sender); }
/* patch SUBPITCH (owner 11/19: a steel sub's "if you have any steel jobs coming up, we'd be glad to help" came as a NEW LEAD text):
   a sub / supplier looking for work is WANTED but is no customer lead — it goes to Leads → 🤝 Subs & suppliers (CRM only:
   no text, approval or lead-watch). Scored: [label, rule, points]; a sub at 4+ points, never a bid invitation / an adjuster,
   and never when the message also sells a product (SEO, software, funding … — that stays a sales pitch). */
var SG_SUB = [
  ['"if you have any … jobs coming up"', /\bif\s+you\s+(ever\s+)?(have|get|need|are\s+bidding|got)\s+(any(thing)?\s+)?([\w\/&-]+\s+){0,3}(jobs?|projects?|work|bids?|scopes?)\s+(coming\s+up|in\s+the\s+(works|pipeline)|on\s+the\s+horizon|that\s+(need|require))/i, 3],
  ['"we\x27d be glad to help / bid"', /\bwe(\x27d|\s+would|\x27re|\s+are|\x27ll|\s+will)\s+be\s+(glad|happy|eager|pleased)\s+to\s+(help|bid|quote|price|support|assist|work\s+(with|for)\s+you|partner)\b/i, 3],
  ['"add us to your bid / vendor list"', /\b(add|put|include|keep)\s+(us|me|our\s+(company|firm|team))\s+(to|on|in)\s+(your\s+)?(bid(ders?)?|bidding|vendor|sub(contractor)?s?|supplier|approved)\s*(list|database|pool)\b/i, 4],
  ['introduces a trade sub / supplier', /\b(we\s+are|we\x27re|i\s+am|i\x27m|our\s+company\s+is)\s+(a|an)\s+([\w,&\/-]+\s+){0,5}(sub[\s-]?contractors?|suppliers?|distributors?|fabricators?|erectors?)\b/i, 4],
  ['looking for sub work', /\blooking\s+(for|to\s+(get|do|pick\s+up|take\s+on))\s+(more\s+)?(sub(contract(ing|or))?\s+)?(work|jobs|projects|opportunities)\s+(with|from|for)\s+(you|your|grayco)\b|\b(subcontract(ing|or)?|vendor)\s+(work|opportunit\w*|relationship)\b|\bwork\s+(with|for)\s+you\s+as\s+(a|your)\s+(sub|supplier|vendor)\b/i, 3],
  ['the "Becoming a GrayCo subcontractor" form', /\bSUBCONTRACTOR INQUIRY\./, 4],
  ['"following up on the note we sent"', /\bfollow(ing)?\s+up\s+on\s+(the|my|our)\s+(note|e-?mail|message|letter|intro(duction)?|info(rmation)?)\s+(we|i)\s+sent\b/i, 1],
  ['licensed / insured crew', /\b(licensed|bonded)\s+(and|&)\s+(insured|bonded)\b|\bour\s+(crews?|shop)\b|\bcapabilit(y|ies)\s+statement\b/i, 1]
];
var SG_BIDINV = /\binvit\w*\s+(you\s+|grayco\s+)?(to\s+)?(submit\s+a\s+)?bid\b|\bbid\s+invit\w*|\brequest\s+for\s+(proposals?|quotes?|bids?)\b|\bRFP\b|\bITB\b|\bbids?\s+(are\s+)?due\b|\bplans\s+(and|&)\s+specs\b/i;
/* → '' or the reasons, e.g. '"if you have any … jobs coming up"; … (score 7)' */
function sgSubWhy(text){
  var t = sgStr(text), why = [], score = 0, i;
  if (!t.replace(/\s+/g, '') || SG_BIDINV.test(t) || SG_TRUST.test(t.replace(/\b(licensed|bonded)\s+(and|&)\s+(bonded\s+(and|&)\s+)?insured\b|\binsured\s+(and|&)\s+(licensed|bonded)\b/ig, ' '))) return '';   /* "licensed and insured" is no insurance claim */
  for (i = 0; i < SG_SUB.length; i++) if (SG_SUB[i][1].test(t)) { why.push(SG_SUB[i][0]); score += SG_SUB[i][2]; }
  return score >= 4 ? why.join('; ') + ' (score ' + score + ')' : '';
}
/* → { kind: 'sub' | 'sales' | '', why } — a sub / supplier wins unless the message also sells a product */
function sgClass(text, sender){
  var t = sgStr(text), sub = sgSubWhy(t), i;
  if (sub) {
    for (i = 0; i < SG_STRONG.length; i++) if (!SG_STRONG[i][2] && SG_STRONG[i][1].test(t)) { sub = ''; break; }
    if (sub) return { kind: 'sub', why: sub };
  }
  var w = sgWhy(t, sender);
  if (!w) { var jw = sgJobWhy(t); if (jw) return { kind: 'job', why: jw }; }   /* patch SPAM2 */
  return { kind: w ? 'sales' : '', why: w };
}
/* patch SPAMGIB — a bot's random-letter form (owner 11/02, a 10:45 AM "NEW LEAD: IOwirBRUMGvsiaemuM … aElwvnTekCEguDEsBXoSmdl
   Project location: Peuhzbszn": "Seems like a lead that should've never reached me"). Each field (name, message, location,
   company) is cut into letter words (links, e-mails and anything with a digit are left out):
   · "mixed-up case" — a word of 6+ letters whose upper / lower case flips 5+ times (4+ in 10+ letters) and is no normal
     shape (McDonald, DeShawn, iPhone, HVACRepair, GrayCo, LLCs) — or flips 8+ times in under 2 letters a run (MkLoPnBhUy);
   · "random letters" — a word of 6+ letters with no vowel, 6+ consonants in a row, or (8+ letters) under 15% vowels (a field counts
     only when EVERY word in it is like that, so "Jon Hirschfeld" or "123 Knightsbridge Dr" never count);
   · a Gmail address cut up by 4+ dots (y.ic.e.sax.i.t.o.v.6.4@gmail.com) counts as one more random field.
   A bot: a mixed-up-case word and no real word anywhere, or 2+ random fields with no real word (or under 3 real words
   with a mixed-up-case word). Real words (SG_BOT_WORDS) are everyday English and the trade's words; a customer who writes
   any sentence is never a bot. → '' or SG_BOT_WHY. */
var SG_BOT_WHY = 'looks like a bot (random text)';
var SG_BOT_WORDS = /^(a|an|the|i|im|ive|id|me|my|we|us|our|you|your|he|she|his|her|it|its|they|them|their|is|am|are|was|were|be|been|being|have|has|had|do|does|did|dont|can|cant|could|would|will|wont|should|need|needs|needed|want|wants|wanted|looking|look|like|please|pls|thanks|thank|thx|hi|hello|hey|good|morning|afternoon|yes|yeah|no|not|ok|okay|and|or|but|so|if|for|to|of|in|on|at|by|with|from|about|into|over|after|before|this|that|these|those|there|here|what|when|where|how|who|why|which|get|got|getting|out|up|down|new|old|some|any|all|just|also|very|more|much|many|one|two|three|few|soon|today|tomorrow|week|next|last|time|day|call|calling|text|email|mail|reach|contact|asap|quote|quotes|estimate|estimates|bid|bids|bidding|price|pricing|cost|costs|free|roof|roofs|roofing|roofer|shingle|shingles|metal|leak|leaks|leaking|leaked|water|damage|damaged|repair|repairs|fix|replace|replaced|replacement|storm|hail|wind|tree|fell|fire|smoke|flood|mold|insurance|claim|adjuster|house|home|property|building|commercial|residential|project|projects|job|jobs|work|remodel|renovation|kitchen|bath|bathroom|basement|attic|garage|floor|floors|flooring|siding|gutter|gutters|window|windows|door|doors|paint|painting|drywall|ceiling|wall|walls|deck|fence|addition|construction|contractor|general|sub|plans|drawings|scope|office|store|church|school|unit|apartment|apartments|tenant|owner|street|st|road|rd|drive|dr|lane|ln|avenue|ave|cove|cv|court|ct|circle|cir|place|pl|way|blvd|parkway|pkwy|hwy|highway|north|south|east|west|memphis|bartlett|cordova|germantown|collierville|arlington|lakeland|millington|olive|branch|southaven|horn|lake|tennessee|mississippi|arkansas)$/;
var SG_BOT_SHAPE = /^(?:[a-z]+|[A-Z]+s?|(?:[A-Z]{1,5}|[a-z]{1,3})?(?:[A-Z][a-z]+)+(?:[A-Z]{1,3}s?)?)$/;
function sgBotCaseRuns(w){ var n = 1, i; for (i = 1; i < w.length; i++) if ((w.charAt(i) < 'a') !== (w.charAt(i - 1) < 'a')) n++; return n; }
function sgBotMixed(w){ var r; if (w.length < 6) return false; r = sgBotCaseRuns(w); if (r >= 8 && w.length < 2 * r) return true; if (SG_BOT_SHAPE.test(w)) return false; return r >= 5 || (r >= 4 && w.length >= 10); }
function sgBotRandom(w){
  var t = w.toLowerCase(), v = (t.match(/[aeiouy]/g) || []).length;
  if (t.length < 6) return false;
  return v === 0 || /[^aeiouy]{6,}/.test(t) || (t.length >= 8 && v / t.length < 0.15);
}
function sgBotWords(v){
  v = sgStr(v).replace(/https?:\/\/\S+|www\.\S+|\S+@\S+/gi, ' ').replace(/\S*\d\S*/g, ' ');
  return v.match(/[A-Za-z]+/g) || [];
}
function sgBotWhy(f){
  f = f && typeof f === 'object' ? f : {};
  var msg = sgStr(f.message).replace(/\b(SUBCONTRACTOR INQUIRY|DIVISION 9 \/ EIFS BID)\.\s*/g, ' ').replace(/(^|\n)[ \t]*(project\s+location|location|company)[ \t]*:/gi, '$1 ');
  var fields = [f.name, msg, f.location, f.company], real = 0, mixed = 0, rnd = 0, i, j, w, all, any;
  for (i = 0; i < fields.length; i++) {
    w = sgBotWords(fields[i]); if (!w.length) continue;
    all = true; any = false;
    for (j = 0; j < w.length; j++) {
      if (SG_BOT_WORDS.test(w[j].toLowerCase())) real++;
      if (sgBotMixed(w[j])) any = true;
      else if (!sgBotRandom(w[j])) all = false;
    }
    if (any) mixed++; else if (all) rnd++;
  }
  var em = sgStr(f.email).toLowerCase(), at = em.lastIndexOf('@');
  if (at > 0 && /^(gmail|googlemail)\.com$/.test(em.slice(at + 1)) && (em.slice(0, at).match(/\./g) || []).length >= 4) rnd++;
  var hit = (mixed >= 1 && real === 0) || (mixed + rnd >= 2 && (real === 0 || (mixed >= 1 && real < 3)));
  return hit ? SG_BOT_WHY : '';
}
/* RULES-END */

const BKEY = 'gc_sales_block', SKEY = 'gc_sales_spam', TZ = 'America/Chicago';
const MAX_HELD = 500, MAX_LOG = 1000, MAX_LIST = 2000;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ v = s(v); return v.length > n ? v.slice(0, n - 1) + '…' : v; }
function phone10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function okEmail(e){ return /^[^@\s<>"]+@[^@\s<>"]+\.[a-z]{2,}$/i.test(s(e)); }
function domainOf(e){ e = low(e); const i = e.lastIndexOf('@'); return i >= 0 ? e.slice(i + 1) : /^[a-z0-9.-]+\.[a-z]{2,}$/.test(e) ? e : ''; }
function tidy(v){ const d = phone10(v); return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : s(v); }

/* ── the clock (tests set exports._now) and the night (7 PM – 7 AM Central) ── */
function nowMs(){ return typeof module.exports._now === 'function' ? module.exports._now() : Date.now(); }
function centralHour(ms){
  try { return parseInt(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', hour12: false }).format(new Date(ms)), 10) % 24; }
  catch (e) { return (new Date(ms).getUTCHours() + 18) % 24; }
}
function isNight(ms){ const h = centralHour(ms == null ? nowMs() : ms); return h >= 19 || h < 7; }

/* ── what the customer wrote themselves (never our titles, the form's service drop-down or our notes) ── */
function ownText(it){
  if (!it || typeof it !== 'object') return s(it);
  const le = obj(it.leadExtra), c = obj(it.contact), said = obj(it.said), lsaid = obj(le.said);
  const own = [said.message, lsaid.message, it.textBody, le.textBody, it.callerSaid, le.callerSaid, it.spokenReason, le.spokenReason, it.scope, it.message, c.message, it.body]
    .map(s).filter(Boolean);
  if (own.length) return Array.from(new Set(own)).join('\n');
  return [it.title, it.detail].map(s).filter(Boolean).join('\n');   /* a bare { title } (a text body / what a caller said) */
}
function senderOf(it){
  if (!it || typeof it !== 'object') return {};
  const le = obj(it.leadExtra), c = obj(it.contact), said = obj(it.said), lsaid = obj(le.said);
  return { phone: phone10(le.smsFrom || it.smsFrom || c.phone || it.phone), email: low(c.email || it.email), company: s(said.company || lsaid.company || it.company), name: s(c.name || it.name || le.contactName) };
}
function pressed1(it){ const le = obj(it && it.leadExtra); if (it && it.emergPortal && it.emergPortal.at) return true;   /* patch PMCARE: a signed-in property manager tapped 🚨 — as deliberate as pressing 1 */
  return !!(it && (it.pressed1 === true || le.pressed1 === true)); }
/* the night rule's "emergency words": the customer's own words, without "24/7" / "24 hours" / "urgent" */
function realWords(t){
  t = s(t).replace(/\b24\s*\/\s*7\b|\b24\s*(hours?|hrs?)\b|\baround\s+the\s+clock\b|\burgent(ly)?\b/ig, ' ');
  if (!t.trim()) return false;
  try { return require('./emergency.js').wordsOnly(t); } catch (e) { return false; }
}
/* the gate every emergency path asks before a page / 🚨 text / call: { ok, why } */
function emergencyGate(it, o){
  o = o || {};
  const why = sgWhy(ownText(it), senderOf(it));   /* even after "not spam": it becomes a lead, never an emergency */
  if (why) return { ok: false, why: 'sales: ' + why };
  const night = o.night != null ? !!o.night : isNight(o.now);
  if (night && !pressed1(it) && !realWords(ownText(it))) return { ok: false, why: 'night (7 PM–7 AM): no emergency words in the customer\'s own message and no "press 1"' };
  return { ok: true, why: '' };
}

/* ── the signed block link in an emergency alert text (admins / the office open it in the CRM, which asks first) ── */
function secret(){ return s(process.env.SALESBLOCK_SECRET) || crypto.createHash('sha256').update('gc-salesblock|' + (s(process.env.SUPABASE_SERVICE_KEY) || s(process.env.SUPABASE_SERVICE_ROLE_KEY) || 'x')).digest('hex'); }
function sig(phone){ return crypto.createHmac('sha256', secret()).update('block|' + phone10(phone)).digest('base64url').replace(/[^A-Za-z0-9]/g, '').slice(0, 10); }
function sigOk(phone, sg){ const a = Buffer.from(sig(phone)), b = Buffer.from(s(sg)); return a.length === b.length && crypto.timingSafeEqual(a, b); }
function blockLink(site, phone){ const d = phone10(phone); return d.length === 10 ? s(site).replace(/\/$/, '') + '/?sgb=' + d + '.' + sig(d) : ''; }

/* ── the block list ── */
function cleanBlock(v){
  v = obj(v);
  const ph = l => { const out = []; (Array.isArray(l) ? l : s(l).split(/[\s,;]+/)).forEach(x => { const d = phone10(x); if (d.length === 10 && out.indexOf(d) < 0 && out.length < MAX_LIST) out.push(d); }); return out; };
  const em = l => { const out = []; (Array.isArray(l) ? l : s(l).split(/[\s,;]+/)).forEach(x => { x = low(x); if (okEmail(x) && out.indexOf(x) < 0 && out.length < MAX_LIST) out.push(x); }); return out; };
  const dm = l => { const out = []; (Array.isArray(l) ? l : s(l).split(/[\s,;]+/)).forEach(x => { x = low(x).replace(/^@/, ''); if (/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(x) && !/(^|\.)grayco-cs\.com$/.test(x) && out.indexOf(x) < 0 && out.length < MAX_LIST) out.push(x); }); return out; };
  return { phones: ph(v.phones), emails: em(v.emails), domains: dm(v.domains), allowPhones: ph(v.allowPhones), allowEmails: em(v.allowEmails), by: low(v.by), at: s(v.at) };
}
/* 'phone' | 'email' | 'domain' | '' */
function blockedBy(cfg, who){
  cfg = cleanBlock(cfg); who = obj(who);
  const ph = phone10(who.phone), em = low(who.email), dom = domainOf(em);
  if (ph.length === 10 && cfg.allowPhones.indexOf(ph) < 0 && cfg.phones.indexOf(ph) >= 0) return 'phone';
  if (em && cfg.allowEmails.indexOf(em) < 0) {
    if (cfg.emails.indexOf(em) >= 0) return 'email';
    if (dom && cfg.domains.some(d => dom === d || dom.slice(-(d.length + 1)) === '.' + d)) return 'domain';
  }
  return '';
}
function allowed(cfg, who){ cfg = cleanBlock(cfg); who = obj(who); const ph = phone10(who.phone), em = low(who.email); return (ph.length === 10 && cfg.allowPhones.indexOf(ph) >= 0) || (!!em && cfg.allowEmails.indexOf(em) >= 0); }

function cleanStore(v){
  v = obj(v);
  const c = obj(v.counts);
  return { list: arr(v.list).filter(x => x && x.id).slice(-MAX_HELD), log: arr(v.log).slice(-MAX_LOG), counts: { sales: +c.sales || 0, blocked: +c.blocked || 0, night: +c.night || 0, subs: +c.subs || 0, days: obj(c.days) } };
}
const BID_KIND = /commercial|government|bid/i;

/* ── patch SPAM2: the uncertain middle band → the AI helper (_lib/ai.js ask), one short question:
   a customer asking for construction / restoration / environmental work, someone SELLING to GrayCo, a job seeker, or a sub / supplier?
   Only "selling" (or "job seeker" / "sub / supplier") with HIGH confidence takes it off the leads; anything else stays a normal lead —
   a real customer is never dropped. No ANTHROPIC_API_KEY (or SPAM2_AI_OFF=1) → the rules alone. Answers are remembered per text
   (one call per message, even when two paths ask). ── */
const AI_TOOL = { name: 'lead_screen', description: 'How to treat one inbound message sent to a construction company.',
  input_schema: { type: 'object', properties: {
    kind: { type: 'string', enum: ['customer', 'selling', 'job_seeker', 'sub_supplier', 'other'], description: 'customer = asks GrayCo for construction / roofing / restoration / environmental work or a bid; selling = offers GrayCo a product or service (marketing, website, software, leads, financing, staffing …); job_seeker = wants a job at GrayCo; sub_supplier = a trade sub / supplier asking to bid on or work on GrayCo projects' },
    confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
    reason: { type: 'string', description: 'One short sentence.' } }, required: ['kind', 'confidence', 'reason'] } };
const AI_SYS = 'You screen messages that arrive through the website form, e-mail, texts and calls of a construction, roofing, restoration and environmental company. Decide who wrote it. When in doubt, answer customer with low confidence: a real customer must never be screened out. Call the lead_screen tool.';
const AI_MEMO = new Map();
function aiOn(){ if (s(process.env.SPAM2_AI_OFF) === '1') return false; if (typeof module.exports._ai === 'function') return true; try { return require('./ai.js').ready(); } catch (e) { return false; } }
async function aiJudge(text, sender){
  const t = clip(text, 2500); if (!t || !aiOn()) return null;
  const k = crypto.createHash('sha256').update(t).digest('hex').slice(0, 24);
  if (AI_MEMO.has(k)) { const m = AI_MEMO.get(k); if (!m.none) return m; if (Date.now() - m.at < 600000) return null; }   /* no answer (slow / down): not asked again for 10 minutes — one wait per message */
  const ask = typeof module.exports._ai === 'function' ? module.exports._ai : require('./ai.js').ask;
  let r = null;
  /* a hard 6-second limit of its own (a website form must answer in time): no answer → no verdict → a normal lead */
  const lim = Math.max(500, parseInt(s(process.env.SPAM2_AI_MS) || '6000', 10) || 6000); let tm = null;
  try { r = await Promise.race([ask({ system: AI_SYS, tool: AI_TOOL, maxTokens: 400, timeoutMs: lim, effort: 'low',
    content: [{ type: 'text', text: 'Sender e-mail domain: ' + (domainOf(obj(sender).email) || 'none') + '\nThe message (between the lines):\n-----\n' + t + '\n-----\nWho wrote it? Use the lead_screen tool.' }] }),
    new Promise(res => { tm = setTimeout(() => res(null), lim); })]); } catch (e) { r = null; } finally { if (tm) clearTimeout(tm); }
  const o = r && r.ok ? obj(r.out) : null;
  const v = o && /^(customer|selling|job_seeker|sub_supplier|other)$/.test(s(o.kind)) ? { kind: s(o.kind), confidence: low(o.confidence), reason: clip(o.reason, 200) } : null;
  AI_MEMO.set(k, v || { none: true, at: Date.now() }); if (AI_MEMO.size > 500) AI_MEMO.delete(AI_MEMO.keys().next().value);
  return v;
}
/* the rules, then (only when unsure) the AI helper → { kind: 'sales' | 'sub' | 'job' | '', why, ai? } */
async function judge(text, sender, o){
  const c = sgClass(text, sender); if (c.kind) return c;
  const sc = sgScore(text, sender); if (!sc.unsure || (o && o.ai === false)) return c;   /* ai: false — a live call (no waiting on the AI) */
  const v = await aiJudge(text, sender); if (!v || v.confidence !== 'high') return c;
  const tail = ' — ' + (v.reason || 'no reason given') + (sc.why ? ' [rules: ' + sc.why + ']' : '');
  if (v.kind === 'selling') return { kind: 'sales', why: 'AI check: selling to us' + tail, ai: v };
  if (v.kind === 'job_seeker') return { kind: 'job', why: 'job seeker (AI check)' + tail, ai: v };
  if (v.kind === 'sub_supplier') return { kind: 'sub', why: 'AI check: a sub / supplier' + tail, ai: v };
  return c;
}

/* the storage side: d = { kvGet, kvCas, now } (defaults: the lead inbox table through bid-inbox.js) */
function make(d){
  d = d || {};
  const L = () => require('../bid-inbox.js')._lib;
  const kvGet = d.kvGet || (k => L().kvGet(k));
  const kvCas = d.kvCas || ((k, f) => L().kvCas(k, f));
  const now = () => (typeof d.now === 'function' ? d.now() : nowMs());
  const iso = () => new Date(now()).toISOString();
  let cache = null, cacheAt = 0;
  async function blockList(fresh){
    if (!fresh && cache && now() - cacheAt < 30000) return cache;
    let v = null; try { v = await kvGet(BKEY); } catch (e) { v = null; }
    cache = cleanBlock(v); cacheAt = now(); return cache;
  }
  /* one decision → the log (+ the counts); never throws */
  async function record(entry, held, out){   /* patch SUBSIGNUP: out.added = true when `held` was new */
    const at = iso(), day = at.slice(0, 10);
    const e = Object.assign({ at }, entry); ['text', 'why'].forEach(k => { if (e[k]) e[k] = clip(e[k], k === 'text' ? 160 : 300); });
    try { console.log('[salesblock] ' + e.decision + ' · ' + (e.via || '') + ' · ' + (e.phone ? tidy(e.phone) : e.email || '') + ' · ' + (e.why || '')); } catch (x) {}
    try {
      await kvCas(SKEY, v => {
        const st = cleanStore(v);
        if (out) out.added = false;
        if (held) { if (st.list.some(x => x.id === held.id)) { if (!entry.force) return undefined; } else { st.list = st.list.concat([held]).slice(-MAX_HELD); if (out) out.added = true; } }
        st.log = st.log.concat([e]).slice(-MAX_LOG);
        const k = e.decision === 'blocked' ? 'blocked' : e.decision === 'sales' ? 'sales' : e.decision === 'night' ? 'night' : e.decision === 'sub' ? 'subs' : '';
        if (k) { st.counts[k]++; const dd = obj(st.counts.days[day]); dd[k] = (+dd[k] || 0) + 1; st.counts.days[day] = dd; const keys = Object.keys(st.counts.days).sort(); while (keys.length > 31) delete st.counts.days[keys.shift()]; }
        return st;
      });
    } catch (x) {}
    return e;
  }
  /* a blocked sender: '' or the reason (logged + counted unless o.log === false) */
  async function blocked(who, o){
    o = o || {};
    const by = blockedBy(await blockList(), who); if (!by) return '';
    /* patch APPRFAST: a blocked sender's message is kept quietly in 🧹 Sales & spam → 🚫 Spam / solicitations ("blocked …"), never a lead */
    let held = null; const ph0 = phone10(who && who.phone), em0 = low(who && who.email);
    if (s(o.text) && o.log !== false) held = { id: 'SG-' + crypto.createHash('sha256').update(['blocked', s(o.via), ph0, em0, s(o.text).slice(0, 400)].join('|')).digest('hex').slice(0, 16), at: iso(), via: s(o.via) || 'lead', kind: 'sales',
      why: 'blocked ' + by, phone: ph0, email: em0, name: '', company: '', text: clip(o.text, 3000), page: '', leadId: '', refile: null, status: 'held', hidden: true, blocked: true };
    if (o.log !== false) await record({ decision: 'blocked', via: s(o.via), phone: ph0, email: em0, why: 'blocked ' + by, text: s(o.text) }, held);
    return 'blocked ' + by;
  }
  /* a sales pitch / a bot / a sub looking for work → kept in the store (never a lead, alert, approval or reply): '' (none) or the reason.
     patch SUBPITCH: kind 'sales' is hidden (the audit log only — never in the CRM's lists), 'bot' waits in 🧹 Sales & spam,
     'sub' (status 'sub') shows in Leads → 🤝 Subs & suppliers. Nothing is ever purged by a kind. */
  async function hold(x){
    x = obj(x);
    const who = { phone: phone10(x.phone), email: low(x.email) };
    if (allowed(await blockList(), who)) return '';
    let why = s(x.why), kind = s(x.kind);
    if (!why && x.bot !== false) { why = sgBotWhy({ name: x.name, message: x.text, email: who.email }); if (why) kind = 'bot'; }   /* patch SPAMGIB: a bot's random letters */
    if (!why) { const c = await judge(x.text, { email: who.email, company: x.company, address: x.address }, { ai: x.ai }); why = c.why; kind = c.kind; }   /* patch SPAM2: + the AI helper when unsure */
    if (!why) return '';
    if (!kind) kind = why === SG_BOT_WHY ? 'bot' : 'sales';
    if (kind === 'job' && !/^job seeker/.test(why)) why = 'job seeker: ' + why;   /* patch SPAM2 */
    const id = 'SG-' + crypto.createHash('sha256').update([x.via, who.phone, who.email, s(x.id), s(x.text).slice(0, 400)].join('|')).digest('hex').slice(0, 16);
    const item = { id, at: iso(), via: s(x.via) || 'lead', kind, why: clip(why, 300), phone: who.phone, email: who.email, name: clip(x.name, 80), company: clip(x.company, 80), text: clip(x.text, 3000),
      page: clip(x.page, 200), leadId: s(x.leadId), refile: x.refile || null, status: kind === 'sub' ? 'sub' : 'held' };
    if (kind === 'sales' || kind === 'job') item.hidden = true;   /* patch SPAM2: a job seeker is kept the same way (the count + the 🔒 list) */
    if (x.later) item.later = s(x.later);
    const rec = { added: false };
    await record({ decision: kind === 'sub' ? 'sub' : 'sales', via: item.via, phone: item.phone, email: item.email, why, id, text: x.text }, item, rec);
    /* patch SUBSIGNUP (owner 12/15: "need to auto email no approval for that"): a NEW sub / supplier with an e-mail gets the portal
       sign-up invite at once (once per address ever — _lib/subsignup.js); never throws into the intake */
    if (kind === 'sub' && rec.added && okEmail(item.email) && s(process.env.SUBSIGNUP_AUTO_OFF) !== '1') {
      try { await require('./subsignup.js').send(item, 'auto', { guard: API }); } catch (e) {}
    }
    return kind === 'sub' ? 'sub / supplier: ' + why : why;
  }
  /* ── the inbound paths ── */
  /* website form / leads@ e-mail (f = website-intake readForm). → '' (go on) or why it was dropped / held */
  async function screenForm(f, o){
    f = obj(f); o = obj(o);
    const who = { phone: f.phone, email: f.email || o.from };
    const b = await blocked(who, { via: o.via, text: f.message }); if (b) return b;
    if (/^(careers|referral|partner|magnet)$/.test(s(f.type))) return '';   /* applications / sign-ups are not leads */
    const text = [f.message, f.company && f.type !== 'commercial' ? 'Company: ' + f.company : ''].filter(Boolean).join('\n');
    /* patch SPAMGIB: random letters in the name / message / location / company → held as a bot, never a lead */
    const bot = sgBotWhy({ name: f.name, message: f.message, location: [f.address, f.city, f.state].filter(Boolean).join(', '), company: f.company, email: f.email || o.from });
    return hold({ via: o.via, phone: f.phone, email: f.email || o.from, name: f.name, company: f.company, text, page: f.page, refile: o.refile || null, why: bot, bot: false,
      address: /^(estimate|storm|roofprice)$/.test(s(f.type)) ? [f.address, f.city, f.zip].map(s).join('') : undefined });   /* patch SPAM2: a homeowner form with no address */
  }
  /* a text, or what a caller said: → '' or the reason */
  async function screenText(x){
    x = obj(x);
    const b = await blocked({ phone: x.phone, email: x.email }, { via: x.via, text: x.text, log: x.logBlocked }); if (b) return b;
    return hold(x);
  }
  /* bid-alerts notifyNew: the new leads → { drop: [ids], why: { id: reason } } (a sales lead is also taken off the Lead Inbox) */
  async function screenLeads(items, o){
    o = obj(o);
    const drop = [], why = {};
    for (const it of arr(items)) {
      if (!it || !it.id) continue;
      const le = obj(it.leadExtra);
      if (le.notSpam === true || it.notSpam === true) continue;
      const who = senderOf(it);
      const b = await blocked(who, { via: 'lead', text: ownText(it) });
      if (b) { drop.push(s(it.id)); why[s(it.id)] = b; continue; }
      if (allowed(await blockList(), who)) continue;
      /* patch SPAMGIB: a bot's random letters (any kind of lead, a "Commercial bid inquiry" too) */
      const bot = sgBotWhy({ name: who.name, message: ownText(it), location: [it.address, it.city, it.state].map(s).filter(Boolean).join(', '), company: who.company, email: who.email });
      const le2 = obj(it.leadExtra), board = /bids@|bid\s*board|planhub|buildingconnected|isqft/i.test(s(it.source)) || !!(s(it.gc) || s(it.bidRole || le2.bidRole) || s(it.bidDue) || s(it.origin) === 'watch');
      if (!bot && board) continue;   /* a bid invitation is never a pitch */
      const c = bot ? { kind: 'bot', why: bot } : await judge(ownText(it), who), w = c.why;   /* patch SUBPITCH: a sub / supplier → 🤝 Subs & suppliers; patch SPAM2: + the AI helper when unsure */
      /* patch SUBSEEK (owner 11/19: a drafting sub's "if you have any steel jobs coming up, we'd be glad to help" sent as the website's
         "Commercial bid inquiry" went to the estimator and his speed-to-lead texts): a commercial / government inquiry is no sales pitch,
         but a sub / supplier looking for work is still one, whichever form or source it came through */
      if (!bot && BID_KIND.test(s(it.type || it.leadKind)) && c.kind !== 'sub') continue;
      if (!w) continue;
      const tag = bot ? bot : (c.kind === 'sub' ? 'sub / supplier: ' : c.kind === 'job' ? '' : 'sales: ') + w;
      await hold({ via: 'lead', phone: who.phone, email: who.email, name: who.name, company: who.company, text: ownText(it), leadId: s(it.id), why: w, kind: c.kind });
      drop.push(s(it.id)); why[s(it.id)] = tag;
      if (o.inboxKey) { try { await kvCas(o.inboxKey, v => { const l = arr(v), x = l.find(y => y && s(y.id) === s(it.id)); if (!x || x.status === 'dismissed') return undefined; x.status = 'dismissed'; x.dismissedBy = 'Sales & spam filter'; x.dismissReason = clip(tag, 200); x.updatedAt = iso(); return l; }); } catch (e) {} }
    }
    return { drop, why };
  }
  /* patch SPAM2: website-intake fileLead asks this BEFORE a Lead Inbox item is written (every source that files a lead: Google LSA,
     CallRail, the marketing forms, claims@ …): '' (file it) or why it was kept in 🧹 Sales & spam instead */
  async function screenLead(f, o){
    f = obj(f); o = obj(o);
    const who = { phone: f.phone, email: f.email };
    const b = await blocked(who, { via: o.via || 'lead', text: f.message }); if (b) return b;
    const text = [f.message, f.company && f.type !== 'commercial' ? 'Company: ' + f.company : ''].filter(Boolean).join('\n');
    if (!s(text)) return '';
    const bot = sgBotWhy({ name: f.name, message: f.message, location: [f.address, f.city, f.state].filter(Boolean).join(', '), company: f.company, email: f.email });
    const c = bot ? { kind: 'bot', why: bot } : await judge(text, { email: low(f.email), company: f.company });
    if (!c.kind) return '';
    return hold({ via: o.via || 'lead', phone: f.phone, email: f.email, name: f.name, company: f.company, text, page: f.page, refile: o.refile || null, why: c.why, kind: c.kind, bot: false });
  }
  /* ── the admin side (salesblock.js) ── */
  async function store(){ let v = null; try { v = await kvGet(SKEY); } catch (e) {} return cleanStore(v); }
  async function editBlock(fn, by){
    let out = null;
    await kvCas(BKEY, v => { const c = cleanBlock(v); fn(c); c.by = low(by); c.at = iso(); out = cleanBlock(c); return out; });
    cache = out; cacheAt = now(); return out;
  }
  async function block(who, by){
    who = obj(who); const ph = phone10(who.phone), em = low(who.email), dm = low(who.domain).replace(/^@/, '');
    const c = await editBlock(c => {
      if (ph.length === 10) { if (c.phones.indexOf(ph) < 0) c.phones.push(ph); c.allowPhones = c.allowPhones.filter(x => x !== ph); }
      if (okEmail(em)) { if (c.emails.indexOf(em) < 0) c.emails.push(em); c.allowEmails = c.allowEmails.filter(x => x !== em); }
      if (dm) c.domains.push(dm);
    }, by);
    await record({ decision: 'block', via: 'crm', phone: ph, email: em || dm, why: 'blocked by ' + low(by) });
    return c;
  }
  async function unblock(who, by){
    who = obj(who); const ph = phone10(who.phone), em = low(who.email), dm = low(who.domain).replace(/^@/, '');
    const c = await editBlock(c => { c.phones = c.phones.filter(x => x !== ph); c.emails = c.emails.filter(x => x !== em); c.domains = c.domains.filter(x => x !== dm); }, by);
    await record({ decision: 'unblock', via: 'crm', phone: ph, email: em || dm, why: 'unblocked by ' + low(by) });
    return c;
  }
  async function allow(who, by){
    who = obj(who); const ph = phone10(who.phone), em = low(who.email);
    return editBlock(c => { if (ph.length === 10 && c.allowPhones.indexOf(ph) < 0) c.allowPhones.push(ph); if (okEmail(em) && c.allowEmails.indexOf(em) < 0) c.allowEmails.push(em); }, by);
  }
  async function setStatus(id, status, by, extra){
    let item = null;
    await kvCas(SKEY, v => { const st = cleanStore(v), x = st.list.find(y => y.id === s(id)); if (!x) return undefined; x.status = status; x.by = low(by); x.doneAt = iso(); Object.assign(x, obj(extra)); item = x; return st; });
    if (item) await record({ decision: status === 'lead' ? 'not-spam' : status, via: 'crm', phone: item.phone, email: item.email, id: item.id, why: status + ' by ' + low(by) });
    return item;
  }
  /* patch SUBSIGNUP: the portal sign-up invite went out → the held item shows "📨 Invited <date>" */
  async function setInvited(id, by, at){
    let item = null;
    await kvCas(SKEY, v => { const st = cleanStore(v), x = st.list.find(y => y.id === s(id)); if (!x) return undefined; x.invitedAt = s(at) || iso(); x.invitedBy = low(by); item = x; return st; });
    if (item) await record({ decision: 'invited', via: low(by) === 'auto' ? 'auto' : 'crm', phone: item.phone, email: item.email, id: item.id, why: 'portal sign-up invite e-mailed by ' + low(by) });
    return item;
  }
  const API = { blockList, blocked, hold, record, screenForm, screenText, screenLeads, screenLead, judge, store, block, unblock, allow, setStatus, setInvited };
  return API;
}
let DEF = null;
function def(){ return DEF || (DEF = make()); }
function _reset(){ DEF = null; }   /* tests: a fresh block-list cache */

module.exports = {
  isSales: sgIsSales, why: sgWhy, ownText, senderOf, realWords, emergencyGate, isNight, centralHour, pressed1,
  cleanBlock, blockedBy, allowed, cleanStore, blockLink, sig, sigOk, make, def, BKEY, SKEY, _reset,
  RULES: { SG_STRONG, SG_WEAK, SG_NEED, SG_TRUST, SG_DOMAIN, SG_SUB, SG_BIDINV },
  classify: sgClass, subWhy: sgSubWhy,   /* patch SUBPITCH */
  botWhy: sgBotWhy, BOT_WHY: SG_BOT_WHY,   /* patch SPAMGIB */
  score: sgScore, jobWhy: sgJobWhy, judge, aiJudge, _aiMemo: AI_MEMO,
  FREE: SG_FREE   /* patch LEADSPAM */   /* patch SPAM2 (tests set exports._ai to a fake ask()) */
};
