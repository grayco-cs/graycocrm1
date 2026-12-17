/* ============================================================================
   GrayCo bid site — Spanish for the fixed lists.   /bid-es.js
   patch BIDES (owner 12/8, the bid site's job cards with Español on: "When I do español shouldn't all wording be in español?").
   ONE file for the bid site (subportal-app imports it → window._gcBidEs) and the server (netlify/functions/_lib/bides.js requires it).

   trade(name)        → the Spanish name of a trade on GrayCo's list ('' when it is not on the list — free-typed trades go to the
                         content translator instead)
   projectType(v)     → Comercial / Multifamiliar / Residencial / Seguros ('' when unknown)
   date(v, lang)      → 16/12/2026 in Spanish (es-US), the browser's date in English; '' for a missing / bad date
   dateTime(v, lang)  → the same with the time
   ========================================================================== */
(function(root){
'use strict';
const s = v => (v == null ? '' : String(v)).trim();
const low = v => s(v).toLowerCase();

/* GrayCo's trade list (sign-up buttons, the server's BASE_TRADES) + the trades staff type on jobs most often */
const TRADES = {
  'drywall': 'Tablaroca', 'gypsum': 'Yeso', 'paint': 'Pintura', 'painting': 'Pintura', 'interior paint': 'Pintura interior', 'exterior paint': 'Pintura exterior',
  'framing': 'Armazón', 'metal framing': 'Estructura metálica', 'wood framing': 'Estructura de madera', 'flooring': 'Pisos', 'floors': 'Pisos', 'carpet': 'Alfombra', 'lvt': 'Piso vinílico LVT',
  'tile': 'Azulejo', 'roofing': 'Techos', 'roof': 'Techo', 'tpo roofing': 'Techos TPO', 'epdm roofing': 'Techos EPDM', 'metal roofing': 'Techos de metal', 'shingles': 'Tejas',
  'siding': 'Revestimiento exterior', 'gutters': 'Canaletas', 'gutter': 'Canaletas', 'electrical': 'Electricidad', 'electric': 'Electricidad', 'plumbing': 'Plomería', 'hvac': 'HVAC (climatización)', 'mechanical': 'Mecánica',
  'concrete': 'Concreto', 'masonry': 'Albañilería', 'brick': 'Ladrillo', 'insulation': 'Aislamiento', 'ceilings': 'Plafones', 'ceiling': 'Plafones', 'acoustical ceilings': 'Plafones acústicos', 'act': 'Plafones acústicos (ACT)',
  'cabinets': 'Gabinetes', 'cabinet': 'Gabinetes', 'casework': 'Gabinetes', 'millwork': 'Carpintería fina', 'countertops': 'Encimeras', 'windows & doors': 'Ventanas y puertas', 'windows and doors': 'Ventanas y puertas',
  'windows': 'Ventanas', 'doors': 'Puertas', 'doors, frames & hardware': 'Puertas, marcos y herrajes', 'hardware': 'Herrajes', 'glass': 'Vidrio', 'glazing': 'Vidrios', 'storefront': 'Fachada de vidrio',
  'demolition': 'Demolición', 'demo': 'Demolición', 'selective demolition': 'Demolición selectiva', 'landscaping': 'Jardinería', 'cleaning': 'Limpieza', 'final clean': 'Limpieza final', 'mitigation': 'Mitigación',
  'water mitigation': 'Mitigación de agua', 'abatement': 'Remoción de materiales peligrosos', 'asbestos abatement': 'Remoción de asbesto', 'mold remediation': 'Remediación de moho',
  'carpentry': 'Carpintería', 'finish carpentry': 'Carpintería de acabado', 'rough carpentry': 'Carpintería de obra', 'trim': 'Molduras', 'lockers': 'Casilleros', 'shelving': 'Estantería',
  'toilet partitions': 'Divisiones de baño', 'toilet accessories': 'Accesorios de baño', 'specialties': 'Especialidades', 'signage': 'Señalización', 'appliances': 'Electrodomésticos', 'blinds': 'Persianas',
  'window treatments': 'Cortinas y persianas', 'fire protection': 'Protección contra incendios', 'fire sprinkler': 'Rociadores contra incendios', 'sprinklers': 'Rociadores', 'fire alarm': 'Alarma contra incendios',
  'low voltage': 'Bajo voltaje', 'sitework': 'Obra exterior', 'site work': 'Obra exterior', 'excavation': 'Excavación', 'grading': 'Nivelación de terreno', 'paving': 'Pavimentación', 'asphalt': 'Asfalto',
  'fencing': 'Cercas', 'fence': 'Cerca', 'waterproofing': 'Impermeabilización', 'caulking': 'Sellado', 'sealants': 'Selladores', 'stucco': 'Estuco', 'eifs': 'EIFS', 'steel': 'Acero',
  'structural steel': 'Acero estructural', 'misc metals': 'Metales misceláneos', 'welding': 'Soldadura', 'railings': 'Barandales', 'metal stairs': 'Escaleras metálicas', 'stairs': 'Escaleras', 'handrails': 'Pasamanos', 'decking': 'Terrazas', 'wallcovering': 'Papel tapiz', 'wall covering': 'Papel tapiz',
  'epoxy': 'Epoxi', 'pressure washing': 'Lavado a presión', 'elevator': 'Elevador', 'elevators': 'Elevadores', 'general': 'General', 'general conditions': 'Condiciones generales', 'dumpster': 'Contenedor de basura',
  'equipment': 'Equipo', 'materials': 'Materiales', 'lumber': 'Madera', 'supplies': 'Suministros', 'labor': 'Mano de obra'
};
function trade(name){
  const k = low(name).replace(/\s+/g, ' ');
  if (!k) return '';
  if (TRADES[k]) return TRADES[k];
  if (k.endsWith('s') && TRADES[k.slice(0, -1)]) return TRADES[k.slice(0, -1)];
  if (TRADES[k + 's']) return TRADES[k + 's'];
  /* patch SUBTRADES: the master list (/trades-core.js) and its aliases ("Cmu" → "Albañilería (block / ladrillo)") */
  try { const TC = (root && root._gcTrades) || (typeof require === 'function' ? require('./trades-core.js') : null); const v = TC ? TC.es(name, root && root._gcTradesVocab) : ''; if (v) return v; } catch (e) {}
  return '';
}
const PTYPES = { commercial: 'Comercial', multifamily: 'Multifamiliar', residential: 'Residencial', insurance: 'Seguros' };
function projectType(v){ return PTYPES[low(v)] || ''; }
function toDate(v){
  if (!v) return null;
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s(v));
  const d = m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : new Date(v);
  return isNaN(d.getTime()) ? null : d;
}
function date(v, lang){
  const d = toDate(v); if (!d) return '';
  try { return lang === 'es' ? d.toLocaleDateString('es-US', { day: '2-digit', month: '2-digit', year: 'numeric' }) : d.toLocaleDateString(); } catch (e) { return d.toISOString().slice(0, 10); }
}
function dateTime(v, lang){
  const d = toDate(v); if (!d) return '';
  try { return lang === 'es' ? d.toLocaleString('es-US', { day: '2-digit', month: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : d.toLocaleString(); } catch (e) { return d.toISOString(); }
}
const API = { TRADES, trade, projectType, date, dateTime };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
if (root) root._gcBidEs = API;
})(typeof window !== 'undefined' ? window : null);
