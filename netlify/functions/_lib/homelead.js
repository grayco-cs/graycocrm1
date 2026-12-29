/* netlify/functions/_lib/homelead.js — LEADVET (owner 12/28: "The lead text is only for website and lsa leads. Commercial leads never get that lead
   text" · "Missed calls from office too, just no commercial or multi family lead texts").

   ONE question for the lead's first text, its one answer and the "No reply" rule: is this lead a home?
     notHome(rec)          '' = a home · else why not, in plain words: 'commercial' | 'multi-family' (nothing goes to them by itself, people call them)
     inWords(text)         the same for words alone (what a caller said in the phone menu, what they wrote back)
     doorOf(rec)           'website' | 'google' | 'call' | '' (every other door: no first text, never Bad for not answering)
     claim(rec)            an insurance claim (it has its own way)
   On top of _lib/nocommtext.js (the absolute rule for commercial records and bid contacts). In doubt = not a home: no text, people call.
   How the words are read: first the harmless ones go ("home office", "near the church", "my condo", "123 Church St", "commercial-grade range"),
   then what is left is looked at. Pure: nothing is read or sent here. */
'use strict';
function s(v){ return v == null || typeof v === 'object' ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(x => x != null) : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }

const COMM = 'commercial', MULTI = 'multi-family';
const PLACE = '(?:church(?:es)?|schools?|high school|stores?|shops?|restaurants?|office(?: building| park)?s?|warehouses?|hospitals?|clinics?|hotels?|motels?|malls?|gas station|day ?cares?|apartments?|apartment (?:complex|building)|condos?|townhomes?|gym|bank|plaza|shopping center|library|fire station|police station|park|temple|mosque|synagogue|business(?:es)?|factory|plant|university|college|campus|clubhouse|nursing home|post office|stadium|arena|jail|fire hall|lodge|bar|funeral home|parking lot|parking garage|laundromat|pizza place|building|iglesia|escuela|tienda|restaurante|oficina|edificio|apartamentos)';
const STREET = '(?:st|str|street|ave|av|avenue|rd|road|dr|drive(?! ?-?(?:thru|through))|ln|lane|blvd|boulevard|cv|cove|cir|circle|ct|court|pkwy|parkway|pl|trl|trail|hwy|highway|loop|ter|terrace|pike|way|calle)';
/* words that only sound like it: taken out before we look */
const SAFE = [
  /https?:\/\/\S+|\S+@\S+/g,
  /* a street name with its number ("100 Apartment St", "45 N Old School Rd"); "12 apartments on Main St" is not one */
  new RegExp('\\b\\d{1,6}[a-z]?\\s+(?!(?:apartments?|apts?|units?|buildings?|duplexes|stores?|offices?|condos?|townhomes?|townhouses?|houses?|homes?)\\b)(?:(?!on\\b|at\\b|in\\b|near\\b|of\\b|and\\b|the\\b|for\\b|my\\b|our\\b)[a-z0-9.\']+\\s+){1,4}?' + STREET + '\\b\\.?', 'g'),
  new RegExp('\\b(?:church|chapel|school|school ?house|apartment|office park|plaza|market|store|restaurant|mill|college|university|hospital|commerce|business|hotel|warehouse|temple|factory|industrial)\\s+' + STREET + '\\b\\.?', 'g'),
  /* where it is, not what it is */
  new RegExp('\\b(?:near|nearby|by|next to|next door to|beside|behind|across from|across (?:the )?(?:street|road) from|close to|around the corner from|down (?:the )?(?:street|road) from|up (?:the )?(?:street|road) from|in front of|past|off of|a block from|(?:two|three|\\d+) (?:blocks|houses|doors|minutes|miles) (?:down |up |over |away )?from|(?:just )?down from|between|cerca de|al lado de|frente a|atr[aá]s de)\\s+(?:the |a |an |that |this |la |el |una? |los |las |old |new |big |st\\.? )*(?:(?!my\\b|our\\b|needs?\\b|has\\b|is\\b)[a-z\'.&-]+\\s+){0,4}?' + PLACE + '\\b', 'g'),
  /\b(?:from|to|after|before|in|at|of|a la) (?:church|school|work|college|escuela)\b/g,
  /\b(?:from|to|at|in) (?:the |a |any |your )(?:local )?(?:hardware |home improvement |grocery |big box )?stores?\b(?!,? we| that we| i)/g,
  /\b(?:work|works|worked|working|teach|teaches|teacher|nurse|pastor|retired) (?:at|for|from|in) (?:the |a |an |my |our |st\.? )?(?:[a-z'.&-]+ ){0,3}?(?:church|school|store|restaurant|office|warehouse|hospital|clinic|hotel|factory|business|company)\b/g,
  /* rooms and things of a home */
  /\b(?:home|house|upstairs|downstairs|small|basement|attic|garage|bonus room|study|library|den)\s*(?:\/|and|or|-)?\s*offices?\b/g,
  /\boffices?\s*(?:\/|and|or|-)\s*(?:den|study|guest|bed ?room|library|play ?room|craft|nursery)\b/g,
  /\b(?:my|our|the|an?|his|her)?\s*(?:own )?offices?(?: room| space)? (?:in|at|inside) (?:my|our|the) (?:own )?(?:home|house|basement|attic|garage|back ?yard|bonus room)\b/g,
  /\b(?:into|as|for|use as|make|making|add|adding|build|want) (?:an? |my |his |her |the )?(?:new |small |little )?(?:home )?office(?: room| space)?\b(?! (?:building|suite|park|complex|for (?:my|our) (?:business|company|staff|employees)))/g,
  /\b(?:oficina (?:en|de) (?:la |mi |nuestra )?casa)\b/g,
  /\bhome (?:gym|library|theat(?:er|re)|school(?:ing)?|store|business|bar|warehouse)\b|\bhomeschool\w*/g,
  /\bgym (?:in|at) (?:my|our|the) (?:home|house|garage|basement)\b/g,
  /\bcommercial[\s-]*(?:grade|style|size|sized|type|quality|looking|range|oven|stove|hood|fridge|refrigerator|sink|faucet|appliances?|dehumidifiers?)\b/g,
  /\b(?:tv|your|the|radio|a|saw (?:a|the|your)) commercial\b(?! (?:building|property|space|job|project|roof|kitchen|unit|lot|site|bid|work))|\b(?:not|non|isn'?t|no)[\s-]+(?:a )?commercial\b/g,
  /\bto store\b|\bstore[\s-]*bought\b|\bstore (?:my|our|the|some|things|stuff|tools|boxes)\b|\bapp store\b|\bplace to store\b/g,
  /\b(?:earn|win|have|get|appreciate|value|take|taking|give you|giving you|want) (?:our|my|your) business\b|\b(?:your|local|reputable|good|honest|small) business(?:es)?\b(?! (?:owner|location|needs|building|space))|\bbusiness (?:days?|hours|cards?)\b|\bhome[\s-]*based business\b|\bmy (?:own )?business (?:is )?(?:at|from) home\b/g,
  /\b(?:insurance|mortgage|title|your|roofing|another|other|previous|last|the|a|warranty|security|cable|water|gas|power|alarm|moving) company\b/g,
  /\bmy company (?:is )?(?:mov|relocat|transferr)\w*/g,
  /\bnot an? (?:apartment|duplex|business|rental)\b/g,
  /\bpreviously an? [a-z]+\b/g,
  /* one's own home inside a bigger place */
  /\b(?:garage|in-?law|mother[\s-]in[\s-]law|granny|basement|studio|guest|detached) apartment\b|\bapartments? (?:above|over|in|behind|on top of) (?:my|our|the) (?:garage|basement|house|home|back ?yard|barn|carport)\b/g,
  /\b(?:condo|condominium|town ?homes?|home ?owners?'?|property owners?'?)(?: owners?'?)? (?:association|assoc\.?|hoa)(?:'s)? (?:requires?|required|says|said|wants?|approv\w+|rules?|letter|needs? me|sent me|is making me|told|allows?|will not|won'?t|has to approve|guidelines?|violation|fees?|dues)\b/g,
  /\b(?:my|our|the|by|by my|by our|from|from the|per|with|with the|for)?\s*hoa(?:'s)? (?:requires?|required|says|said|wants? (?:me|us)|approv\w+|rules?|letter|needs? (?:me|us|to approve)|sent (?:me|us|a)|is making|told|allows?|will not|won'?t|has to approve|guidelines?|violation|fees?|dues|regulations?|colou?rs?|permission|compliant)\b/g,
  /\b(?:approved|approval|required|permission|letter|violation|notice|fined|ok'?d|okay)(?: from| by| with)? (?:my |our |the )?hoa\b|\b(?:no|have an|have a|there is an|there'?s an|in an|an) hoa\b(?! (?:board|president|manager|property|clubhouse|building|that needs))/g,
  /\b(?:live|living|lives) in (?:a |an |the |my |our |one side of (?:a |the |my )?|half of (?:a |the )?)*(?:[a-z0-9+-]+ ){0,3}?(?:condos?|town ?homes?|town ?houses?|duplex|retirement community|senior community|gated community|55\+? community|complex|apartment above)(?: (?:community|complex|development|association))?\b/g,
  /\b(?:my|our|mi|her|his|(?:my|our) (?:mom|mother|dad|father|parents|son|daughter|sister|brother|grandmother|aunt|uncle)(?:'?s)?|(?:mom|mother|dad|father|parent|son|daughter|sister|brother)'?s'?) (?:[a-z0-9-]+ )?(?:condo|condominium|town ?home|town ?house)\b(?! ?(?:association|assoc|board|community|complex|building|hoa))(?: unit)?(?: (?:in|at) (?:the |a |an )?(?:[a-z0-9'-]+ ){0,4}?(?:complex|condominiums?|condos|town ?homes|town ?houses|community|building))?\b/g,
  /\b(?:insurance|agents?|dentist'?s?|doctor'?s?|lawyer'?s?|county|city|post|leasing) office (?:said|told|called|says|sent)\b/g,
  /\b(?:in|into|within|outside|near|live in|city limits of) the city of [a-z]+\b/g
];
/* several homes in one, or somebody who runs them */
const M = [
  /\bmulti[\s-]*(?:family|unit|tenant|famil)\w*/, /\bapartments\b|\bapts\b/, /\b(?:apartment|apt)\.? (?:complex|building|community|homes?|units?|buildings|turn|turns|property|manager)\b/, /\b(?:an|this|the|our|my|one) apartment\b/,
  /\b(?:condo|condominium|town ?homes?|town ?houses?|home ?owners?'?|property owners?'?|neighborhood)(?: owners?'?)? (?:association|assoc|complex|board|community|development|building)\b/, /\bcondominiums\b|\bcondos\b|\btown ?homes\b|\btown ?houses\b/, /\b(?:hoa|h\.o\.a|poa)\b/,
  /\b(?:du|tri|quad|four|six)[\s-]?plex(?:es)?\b/, /\b(?:two|three|four|2|3|4|5|6|8|\d{2,3})[\s-](?:unit|family|plex)\b(?! (?:ac|a\/c|hvac|room|dinner|reunion|members?))/, /\b\d{1,4} (?:rental )?units\b(?= (?:in|at|on|total|that|and we|to)|[.,]|$)/, /\brental doors\b/,
  /\bproperty manag(?:er|ers|ement|ing)\b|\bproperty mgmt\b|\bmanage(?:s|ment)? (?:several|multiple|many|\d+|a few|a number of|the|these|this) (?:[a-z]+ )?(?:properties|property|units|buildings|rentals|building|complex)\b|\bmanagement (?:company|co|group|firm)\b/, /\brental (?:properties|portfolio|units|community|homes)\b|\brentals\b|\bmy tenants\b|\bour tenants\b|\binvestment (?:properties|group|company)\b|\binvestors?\b|\blandlord for\b|\bportfolio of\b/,
  /\b(?:senior|assisted|independent|student|military|affordable|public|low[\s-]income) (?:living|housing)\b|\bretirement (?:community|home|village)\b|\bnursing (?:home|facility)\b|\bmemory care\b|\bgroup home\b|\bdorm(?:s|itory|itories)?\b|\bfraternity\b|\bsorority\b|\bboarding house\b|\bshelter for\b/, /\bmobile home park\b|\btrailer park\b|\brv park\b|\bclub ?house\b|\bleasing office\b|\bhousing authority\b/,
  /\bapartamentos\b|\bedificio de\b|\bcondominios\b|\badministrador(?:a)? de propiedades\b/,
  /^[\s~.,!?-]*(?:(?:an?|my|our|the|for|un|el)\s+)*(?:apt|apartment|apartamento|complex)[\s~.,!?-]*$/m,
  /\bquadruplex(?:es)?\b|\b\d{1,3}[\s-]?plex\b|\btenants?\b|\b(?:rental|rent) houses\b|\bstudio apartments?\b|\bloft (?:building|apartments?)\b|\b(?:high|mid|low)[\s-]?rise\b|\bco-?op building\b|\bleasing (?:company|agent|agency)\b|\b(?:i am|i'm|we are|we're) (?:a |the )?landlords?\b/,
  /\bair ?bnbs?\b|\bbnb\b|\bb ?& ?b\b|\bbed (?:and|&) breakfast\b|\bvrbo\b|\bshort[\s-]term rentals?\b|\bflip(?:s|ping|ped)? (?:houses?|homes?|properties)\b|\bhouse flipp(?:er|ing)\b|\b(?:sober living|halfway|recovery|rooming|transitional) (?:house|home|housing|living)\b|\bsober living\b|\btrailer court\b|\b(?:military|base) housing\b|\bsubdivision (?:entrance|sign|wall|pool|gate)\b|\bcommunity (?:pool|building|hall|gate)\b/
];
/* a business, a public building, a builder, a bid */
const C = [
  /\bcommercial\b|\bindustrial\b|\bcomercial\b/, /\btenant (?:improvement|work|build|finish|fit|space|suite|up ?fit|remodel|refresh)\w*/, /\bbuild[\s-]?out\b(?! (?:my|our|the) (?:attic|basement|garage))/, /\bshell space\b|\bwhite ?box\b|\bstorefronts?\b|\bstore front\b/,
  /\boffices? (?:building|buildings|space|suite|suites|park|complex|tower|condo|remodel|renovation|refresh|manager|expansion|floor|restroom|bathroom|roof)\b/, /\b(?:our|the|my|a|an|two|three|new|law|dental|dentist'?s?|doctor'?s?|medical|real estate|insurance|corporate|main|branch|church|tax|vet|chiropractic|sales) offices?\b/, /\boffices\b/, /\boficinas?\b/,
  /\b(?:restaurants?|cafes?|caf\u00e9|cafeteria|diner|bistro|pizzeria|bakery|brewery|taproom|nightclub|sports bar|bar and grill|bar & grill|coffee ?shop|ice cream shop|food court|deli|restaurantes?|panader[ií]a)\b/,
  /\b(?:my|our|the|this|a|an|retail|grocery|convenience|liquor|clothing|furniture|department|dollar|shoe|jewelry|new|thrift|book|vape|corner) stores?\b/, /\bstores\b|\bretail(?:er|ers)?\b|\bshopping (?:center|plaza|mall)\b|\bstrip (?:mall|center)\b|\bsupermarket\b|\bshowroom\b|\btiendas?\b|\bnegocio\b/,
  /\b(?:barber|body|auto|nail|beauty|repair|tire|smoke|pawn|flower|gift|print|machine|pet|tattoo|vape|butcher)[\s-]?shops?\b|\bsalons?\b|\bday spa\b|\bbarbershop\b/,
  /\b(?:warehouses?|distribution center|factory|factories|manufacturing|processing plant|fulfillment|storage facility|self[\s-]storage|bodega|almac[eé]n)\b/, /\b(?:churches|church|chapel|sanctuary|fellowship hall|parish|mosque|synagogue|ministry|ministries|iglesia|worship center)\b/,
  /\b(?:schools?|preschool|pre-school|academy|university|campus|classrooms?|gymnasium|school district|day ?cares?|child ?care|learning center|head start|escuela)\b/,
  /\b(?:hotels?|motels?|hospitals?|clinics?|pharmacy|medical (?:building|center|suite)|surgery center|urgent care|dental practice|our practice|vet(?:erinary)? (?:clinic|hospital)|animal hospital|funeral home|mortuary|cemetery)\b/,
  /\b(?:gas station|car ?wash|truck stop|dealership|credit union|bank (?:branch|building|lobby)|fitness (?:center|studio)|gym|event (?:venue|space|center)|wedding venue|banquet hall|movie theater|bowling alley|country club|golf (?:club|course)|airport|museum|city hall|court ?house|community center|fire (?:station|house)|police station|public library|government|municipal\w*|county building|nonprofit|non-profit|franchise)\b/,
  /\b(?:my|our|the|a|this|his|her|their|family|new) business(?:es)?\b|\bbusiness (?:owner|building|location|space|property|office|park)\b|\bplace of business\b/, /\b(?:our|my) (?:company|firm|corporation|employees|staff|facility|facilities|franchise|building(?! project| permit)s?|locations?)\b|\bfacilit(?:y|ies)(?: manager| maintenance)?\b/,
  /\b(?:we are|we're|i am|i'm|this is|as) (?:an? |the )?(?:local |licensed |commercial |residential |custom |memphis )*(?:general contractors?|gc|builders?|home ?builders?|developers?|prime contractor|construction company|subcontractor|restoration company|architect\w*)\b/, /\bgc (?:on|for|in|here|bidding|looking)\b|\bas (?:the )?gc\b/,
  /\b(?:itb|rfp|rfq|rfi)\b|\binvitation to bid\b|\binvit(?:e|ed|ing) (?:you )?to bid\b|\brequest for (?:proposals?|quotations?|qualifications)\b|\bbid (?:due|date|package|documents?|invite|invitation|opportunity|request from|tab|bond|day|set)\b|\bpre-?bid\b|\bbidding (?:this|a|the|on (?:a|this|the)) (?:project|job)\b|\bplans and spec\w*|\bdavis[\s-]?bacon\b|\bprevailing wage\b|\baddend(?:um|a)\b|\bsub(?:contractor)? (?:bid|pricing|quote|scope)s?\b|\blooking for sub(?:contractor)?s\b|\bdivision (?:0?[1-9]|[1-4]\d)\b|\bscope of work attached\b/,
  /\b(?:llc|l\.l\.c|inc|incorporated|corp|corporation|llp|pllc)\b/,
  /* one word alone in the phone menu or the form ("office", "a store") says nothing about a home */
  /^[\s~.,!?-]*(?:(?:an?|my|our|the|for|es|una?)\s+)*(?:office|store|shop|bar|spa|bank|building|lobby|warehouse|studio|lodge|plaza|tienda|edificio)[\s~.,!?-]*$/m,
  /\b(?:the|this|a|an|our|my|that|whole|entire|brick|main|small|large|big|(?:one|two|three|\d+)[\s-]story) building\b(?! (?:permits?|codes?|inspect\w*|department|materials?|supply|a|an|my|our|out|on to|onto)\b)|\bbldgs?\b|\bcomm\.? (?:roof|roofing|property|project|job|kitchen|space)\b/,
  /\b(?:our|the|my|mechanic'?s?|welding|cabinet|wood|sandwich|donut|bike) shop\b(?! (?:lights?|vac|sink)\b)(?! (?:in|at|behind|beside|next to|out) (?:my|our|the|back))|\bbars?\b(?= on [a-z]+ st)|\b(?:our|dive|cocktail|wine) bar\b(?! (?:in|area|top|stools?|counter|sink|at)\b)|\bnight ?club\b|\bnight club\b|\b(?:our|med|medi) ?spa\b(?! (?:tub|deck|bath|shower)\b)|\bpizza (?:place|shop|kitchen|restaurant)\b|\bfood (?:truck|hall)\b|\bcommissary\b|\bconcession\b|\bwinery\b|\bdistillery\b/,
  /\blaundromats?\b|\blaundry ?mat\b|\bcar lot\b|\blobby\b|\blobbies\b|(?<!home )\belevators?\b(?! (?:in|for|at) (?:my|our) (?:house|home))|\bparking (?:garage|lot|deck|structure)\b|\bada (?:restrooms?|complian\w+|upgrades?)\b|\bkiosk\b|\bmall\b|\bdata center\b|\bserver room\b|\bplant floor\b|\bour crew\b/,
  /\b(?:union|event|town|fire|meeting|reception|vfw|legion|masonic|lodge|parish|bingo|music|concert) halls?\b|\bvfw\b|\bamerican legion\b|\b(?:our|the|masonic|elks|moose) lodge\b|\blodge (?:kitchen|roof|hall)\b|\bfuneral (?:home|parlor|chapel)\b|\bparsonage\b|\brectory\b|\bconvent\b|\bstadium\b|\barena\b|\bdugouts?\b|\bball ?fields?\b|\bjail\b|\bprison\b|\bpost office\b/,
  /\b(?:dance|yoga|karate|martial arts|pilates|recording|photo|photography|art|tattoo|fitness|music) studio\b(?! (?:in|at|for) (?:my|our) (?:house|home|garage|basement|back ?yard))|\b(?:insurance|travel|staffing|ad|marketing) agency\b(?! (?:said|told|sent|wants|will))|\blaw (?:firm|practice)\b|\bsurgical center\b|\bour (?:agency|practice|clinic|branch|headquarters)\b|\bheadquarters\b/,
  /\bneed(?:ed|ing|s)? (?:an? |some )?(?:subs?|subcontractors?)\b|\bsub(?:contractor)?s? (?:is |are )?(?:needed|wanted)\b|\bplease bid (?:this|our|the|on)\b|\bbid (?:this|our) (?:project|job)\b|\b(?:out (?:for|to)|for) bid\b|\bto bid (?:on )?(?:this|the|a) (?:project|job)\b/
];
function strip(t){ t = ' ' + low(t).replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, ' ') + ' '; SAFE.forEach(r => { r.lastIndex = 0; t = t.replace(r, ' ~ '); }); return t; }
/* the words alone */
function inWords(t){
  if (!s(t)) return ''; t = s(t).split(/\n/).map(strip).join('\n');
  /* one's own condo, with the word alone, is a home; the plural or a whole building is not (above) */
  if (M.some(r => r.test(t))) return MULTI; if (C.some(r => r.test(t))) return COMM; return '';
}
/* the company box: empty, "none", or the family's own name = a home; anything else is a company */
const NOCO = /^(?:-+|\.+|x+|n\/?a|na|no|none|nil|nope|null|self|me|myself|home|house|home ?owner|owner|private|personal|personal residence|residence|residential|individual|family|retired|not applicable|no company|ninguna?)\.?$|^gray ?co\b/i;
function companyIs(co, name){
  co = low(co).replace(/\s+/g, ' '); if (!co || NOCO.test(co)) return '';
  const w = inWords(co); if (w) return w;
  if (/\b(?:apartments?|properties|property|realty|rentals?|leasing|housing|management|mgmt|homes at)\b/.test(co)) return MULTI;
  const fam = co.replace(/\b(?:the|family|home|house|household|residence|and|mr|mrs|ms|dr|jr|sr)\b|&/g, ' ').replace(/[^a-z\u00c0-\u024f' -]/g, ' ').split(/[\s-]+/).filter(Boolean), nm = low(name).replace(/[^a-z\u00c0-\u024f' -]/g, ' ').split(/[\s-]+/).filter(x => x.length > 1);
  if (fam.length && nm.length && fam.every(x => nm.some(y => x === y || x === y + 's' || x === y + 'es' || x === y + "'s" || x === y + "s'"))) return '';
  if (nm.length && fam.length > 1 && fam.length < 4 && fam[fam.length - 1] === nm[nm.length - 1] && !CONAME.test(co)) return '';   /* somebody else of the family */
  return COMM;
}
/* a name that is a company's ("SAMPLE ROOFING LLC", "GRACE CHURCH"): the caller ID and the name box */
const CONAME = /\b(?:llc|inc|corp|co\.|company|construction|contract(?:ors?|ing)|builders|roofing|plumbing|electric(?:al)?|hvac|landscaping|services|solutions|systems|enterprises?|holdings|group|partners|associates|realty|motors|supply|logistics|trucking|transport|consulting|insurance|bank|foundation|mgmt|management|properties|investments?|development|developers?|architects?|engineering|bid desk|estimating|city of|county of|state of|school district)\b/i;
const CID = /\b(?:bapt(?:ist)?|meth(?:odist)?|luth(?:eran)?|cathol(?:ic)?|presby(?:terian)?|ame|cogic) ch\b/i;
function nameIs(n){ n = s(n); if (!n || /^(?:caller|texter|new caller|unknown|customer|google)\b/i.test(n)) return ''; const w = inWords(n); if (w) return w; if (/\b(?:propert(?:y|ies)|mgmt|management|realty|apts?)\b/i.test(n)) return MULTI; return CONAME.test(n) || CID.test(n) ? COMM : ''; }
/* the address: a suite is a business; "Apt 5" is somebody's apartment, unless it is their own condo */
function addrIs(a, words){
  a = s(a); if (!a) return ''; const w = inWords(a.split(',').map(s).join('\n')); if (w) return w;
  if (/(?:\bste\b|\bsuite\b)\.?\s*#?\s*[a-z]?-?\d+|\b(?:ste|suite) [a-z]\b/i.test(a)) return COMM; if (/\bbldg\.?\s*#?\s*\w+|\bbuilding\s+#?\d+/i.test(a)) return OWN(words) ? '' : MULTI; return /\b(?:apt|apartment)\b\.?\s*#?\s*(?:\d+[a-z]?|[a-z]\d*)\b/i.test(a) && !OWN(words) ? MULTI : '';
}
function OWN(t){ return /\b(?:condo|condominium|town ?home|town ?house)\b/i.test(s(t)); }
/* the boxes that say what kind of place or work it is */
function typeIs(t){
  t = low(t).replace(/[_/]+/g, ' '); if (!t) return ''; if (/multi[\s-]*(?:family|unit)|apartment|property manag|\bhoa\b|duplex|triplex|fourplex|quadplex|condos\b|association|senior living|student housing|rental propert/.test(t)) return MULTI;
  if (/commerc|industr|government|municipal|tenant (?:improv|work)|\bretail\b|^office|office (?:building|space)|warehouse|restaurant|church|school|\bstore\b|hospital|hotel|general contractor|\bgc\b|new construction bid|bid (?:invit|request|inquiry)/.test(t)) return COMM; return inWords(t);
}
/* everything they told us, in one text (never our own notes: those carry our words, not theirs) */
function saidOf(x){
  x = obj(x); const ex = obj(x.leadExtra), sd = Object.assign({}, obj(x.said), obj(ex.said)), call = !!(ex.missedCall || x.missedCall), tx = obj(ex.callTranscript);
  return [ex.callerSaid, x.callerSaid, sd.message, sd.message || call ? '' : (x.message || x.scope), sd.project, tx.summary, tx.text].concat(arr(ex.textLog).filter(e => e && (e.dir === 'in' || e.dir === 'call')).map(e => e.text)).map(s).filter(Boolean);
}
function notHome(x){
  x = obj(x); if (!Object.keys(x).length) return ''; const ex = obj(x.leadExtra), sd = Object.assign({}, obj(x.said), obj(ex.said)), c = obj(x.contact);
  try { if (require('./nocommtext.js').isCommercialRecord(x)) return COMM; } catch (e) {}
  if (x.isCommercial === true || ex.isCommercial === true || /commerc|industr|government/i.test([x.leadKind, x.type, x.jobType, x.projectType, ex.leadType].map(s).join(' '))) return COMM;
  if (x.multiFamily === true || ex.multiFamily === true || ex.propertyManager === true || x.propertyManager === true) return MULTI;
  const words = saidOf(x); let w = '';
  for (const t of [x.leadKind, x.type, x.jobType, x.projectType, x.propertyType, ex.propertyType, x.property, sd.property, x.service, ex.service, sd.service, ex.jobType, ex.lsaJobType, x.websiteForm, ex.workType].map(s)) { w = typeIs(t); if (w) return w; }
  const nm = s(c.name || ex.contactName) || (x.titleAuto || !s(x.title) ? '' : s(x.name)); w = companyIs(s(sd.company || x.company || ex.company || c.company), nm) || nameIs(nm) || (ex.missedCall || x.missedCall ? '' : nameIs(s(x.name)));
  if (w) return w; w = addrIs(s(x.address || ex.address), words.join(' ')); if (w) return w;
  for (const t of words) { w = inWords(t); if (w) return w; }
  /* leasing@ / office@ a company of their own (not a free mailbox) */
  const em = low(c.email || x.email); if (/^(?:office|info|leasing|manager|management|admin|accounting|accounts|ap|maintenance|estimating|bids?|purchasing|facilities|sales|contact|frontdesk)[.\w-]*@/.test(em) && !/@(?:gmail|yahoo|hotmail|outlook|icloud|aol|comcast|att|bellsouth|msn|live|me|proton\w*)\./.test(em)) return COMM;
  return '';
}
/* ── which door ── */
const SITE = 'Website (grayco-cs.com)';
function doorOf(x){
  x = obj(x); const ex = obj(x.leadExtra), src = s(x.source) || s(x.leadSource) || s(ex.leadSource);
  if (ex.missedCall || x.missedCall) return 'call';
  if (ex.textMessage || x.textMessage || ex.smsFrom || ex.referral || ex.partnerLead || ex.portalRequest || x.portalRequest || ex.softLead || x.softLead) return '';
  if (/google\s*lsa|local\s*services/i.test(src)) return 'google';
  /* our own forms only: not leads@ mail, referral, partner, coupon, event or ad-platform leads */
  return src === SITE && s(x.origin || 'website') === 'website' && !/^(?:careers|referral|partner|magnet|problem)$/.test(s(ex.websiteType)) ? 'website' : '';
}
function claim(x){
  x = obj(x); const ex = obj(x.leadExtra), sd = obj(ex.said); try { if (require('./insrule.js').verdict(x) === true) return true; } catch (e) {}
  if (x.isInsurance || ex.isInsurance || ex.insuranceClaim === true || /insur|claim/i.test([x.type, x.leadKind, ex.leadType].map(s).join(' ')) || sd.claim === 'yes') return true; return saidOf(x).some(claimWords);
}
/* "my insurance claim", "the adjuster came", "file a claim"; "are you insured" / "licensed and insured" is a question about us */
function claimWords(t){ t = low(t).replace(/\b(?:licensed|bonded)[ ,&and]*insured\b|\bare you (?:licensed|insured)[^.?!]*|\b(?:not|no|without|isn'?t|don'?t have|not using) (?:an? |my |any |going through )*(?:insurance|claim)\b/g, ' '); return /\badjusters?\b|\b(?:insurance|home ?owner'?s) (?:claim|company|adjuster|agent|estimate|check|paid|approved|is paying|will pay)\b|\b(?:file|filed|filing|open|opened|have|started|submitted) (?:an? |my |the |our )?(?:insurance )?claim\b|\bclaim (?:number|no\b|#)|\bdeductible\b|\breclamo\b|\baseguranza\b|\bseguro de (?:la )?casa\b/.test(t); }
module.exports = { notHome, inWords, companyIs, nameIs, addrIs, doorOf, claim, claimWords, saidOf, COMM, MULTI, SITE };
