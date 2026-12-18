// patch PASCAL3D: About — what this is, what it never does, and Pascal Editor's MIT licence notice (kept with the app as the licence asks).
import LICENSE from '../LICENSE-PASCAL.txt?raw';

export function About({ onClose }) {
  return (
    <div className="p3d-sheet" role="dialog" aria-modal="true" aria-label="About the 3D model" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="p3d-card" data-p3d-aboutbox>
        <h1>About the 3D model</h1>
        <p>An editable 3D model of this lead or job: walls, rooms, doors and windows, roofs, slabs, stairs and kitchen cabinets. It starts from the job's PlanBuilder drawing when there is one (only measured walls, openings and rooms are brought over) and is saved on GrayCo's site for this job, with the last 10 versions kept.</p>
        <p>It runs on GrayCo's own site only: no Pascal account, no AI or "Architect" runs, no credits, nothing sent to Pascal or anyone else. Pascal's online furniture catalog is not included (its models are not licensed for us to copy). There are no prices in the 3D model.</p>
        <p data-p3d-elecabout>⚡ Electrical: panels (main and sub, 100–400 A, 120/240 V or 208Y/120 / 480Y/277 V three-phase), devices on the walls and ceilings, circuits with suggested wire and measured runs, an auto-numbered panel schedule, an NEC 220 load calculation and quantities for the estimate (no prices). Estimate to guide planning — final design and permit by a licensed electrician; local code may differ.</p>
        <p data-p3d-layersabout>🗂 Plan layers: upload a plan set (every PDF page becomes a sheet, drawn in this browser with pdf.js) or a picture; put any sheet on any level and stack as many as you like; show / hide, opacity, lock, rename, reorder, archive (kept, never deleted) and a discipline tag. Line a sheet up with another by two matching points, and set its scale from two points and the real length you type — the scale is never guessed. The files are kept in GrayCo's private storage for this job.</p>
        <p data-p3d-specsabout>🎨 Specs: multi-storey buildings with exact floor-to-floor heights and elevations in feet and inches, a column grid (A, B, C × 1, 2, 3) with columns, storefront and curtain wall, steel stud and CMU wall types and flat or low-slope roofs. A finish library per model (PT-1 defined once, used on many surfaces) and a spec on any wall side, room floor / base / wall / ceiling, door or window: tag, manufacturer, product, colour name and code, an optional hex (it sets the 3D colour; without it the surface is a neutral swatch marked "color not set"), sheen, CSI section and notes. Room finish, door and window schedules (print, PDF, CSV) and quantities for the estimate (never a price). 📖 Read specs proposes finishes from the plan sets, the bid job's spec book and the trade scopes, with their source, for staff to apply or skip. GrayCo ships no paint-brand colour data.</p>
        <p data-p3d-grayco>GrayCo's own version: measurements in feet and inches; wall types 2×4 + ½" drywall each side (4½"), 2×6 (6½") and 8" CMU; ceilings 8, 9 and 10 ft; standard US door and window sizes; roof pitch as rise over 12.</p>
        <p>Built from GrayCo's own copy of Pascal Editor's source (open source, MIT licence):</p>
        <div className="p3d-lic">{LICENSE}</div>
        <p style={{ marginTop: 12 }}><button type="button" className="p3d-btn pri" onClick={onClose}>Close</button></p>
      </div>
    </div>
  );
}
