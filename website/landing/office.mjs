// patch ADDRDATE (owner 12/9: "we do NOT move until the END OF JANUARY 2027"): GrayCo's office on the website.
// 4007 Broadway Road until the move day (Central time), then 5792 Ferguson Road. The same rule as index.html
// (GC_OFFICE / gcOfficeText) and the CRM (gc-address.js). The landing pages are built with the address of the build day.
export const MOVE_DAY = '2027-02-01';
export const OFFICES = { now: { street: '4007 Broadway Road', road: 'Broadway Road', zip: '38135' }, next: { street: '5792 Ferguson Road', road: 'Ferguson Road', zip: '38134' } };
export function centralDay(d = new Date()){
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); }
  catch (e) { return new Date(d.getTime() - 6 * 3600e3).toISOString().slice(0, 10); }
}
export function office(d){ return centralDay(d) >= MOVE_DAY ? OFFICES.next : OFFICES.now; }
export function officeText(s, d){
  const o = office(d);
  return String(s).replace(/\b(?:40(?:07|14)\s+Broadway|579[26]\s+Ferguson)\s+R(?:oa)?d\b\.?,?\s+Bartlett,?\s+TN\s+3813[45]\b/g, o.street + ', Bartlett, TN ' + o.zip)
    .replace(/\b(?:40(?:07|14)\s+Broadway|579[26]\s+Ferguson)\s+R(?:oa)?d\b/g, o.street)
    .replace(/\bon (?:Broadway|Ferguson) Road in Bartlett\b/g, 'on ' + o.road + ' in Bartlett')
    .replace(/\bheadquartered on (?:Broadway|Ferguson) Road\b/g, 'headquartered on ' + o.road);
}
