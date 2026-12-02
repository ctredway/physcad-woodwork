# Woodwork: notes for working on this project

A PhysCAD plugin (id `com.tredway.woodwork`, apiVersion 1) that adds a **cabinet** timeline feature: carcass, shelves, fronts, drawer boxes and a CSV cut list, in imperial or metric. Public repo: https://github.com/ctredway/physcad-woodwork (branch `main`). MIT.

## Layout

- `src/core.js`: all the maths, pure JS, no PhysCAD. `WW_SYSTEMS` (stock per unit system), `WW_COMMON` (defaults), `wwNormalize` (fills and clamps settings, one `fronts` entry per bay), `wwParts` (every board as a box with cuts; throws a plain message when a layout can't be made), cut list (`wwCutList`, `wwCutListCsv`, `wwFormat`), bodies (`wwSolid`, `wwBodies`: a drawer box's parts are unioned into one body).
- `src/build.js`: the feature's `build(params, api)`.
- `src/main.js`: commands (Worker): `addCabinet`, `updateCabinet`, `organize`, `listCabinets`, `cutList`, `exportDxf`, `setUnits`, `open` + toolbar button. `PARAMS_SCHEMA` is what the AI sees.
- `src/panel.js` + `panel.html`: the panel (PhysCAD UI kit: `pc-row`, `pc-number` in mm, `pc-segmented`). The front view (SVG) is drawn in `draw()`; clicking a bay calls `selectBay(i)`.
- Root `build-cabinet.js`, `main.js`, `panel.js` are **generated**: `node tools/bundle.js` prepends `src/core.js` to each (PhysCAD scripts can't import). Never edit them by hand.
- `tools/package.js` packs only the runtime files into `dist/woodwork-<version>.physcadplugin` (dist is git-ignored). `plugin.json` `devIgnore` keeps src/tools/test/dist/*.md out of dev loads.
- `physcad-plugin.d.ts`: the plugin API types (copied out of PhysCAD's app.asar; not published on the web).

## Workflow

1. Edit `src/`, then `node tools/bundle.js`.
2. `node test/test.js`: runs everything (864 setting combinations with overlap + layout rules, hand-checked exact sizes, cut-list rows, refusals, every DXF file read back by `test/dxf-read.js` with a volume check) and `test/panel.test.js` (the real panel.js on a stand-in DOM). Keep it passing; when changing sizes on purpose, re-check the numbers by hand and update the comments that explain them.
3. In PhysCAD the plugin is dev-loaded from this folder and reloads on file changes.
4. Release: bump `version` in plugin.json, `node tools/package.js`, then `gh release create vX.Y.Z dist/woodwork-X.Y.Z.physcadplugin --title "Woodwork X.Y.Z" --notes-file ...` (notes: Install / New / Fixed / Not yet, like v0.3.0).

## Rules Clint has set

- Commit or push only when asked. Ask before saving any PhysCAD document.
- Test in PhysCAD only in a scratch "Untitled" document, never in Clint's Echo loader documents (EchoAssembly_v4_Cup_Spindle, TopPlate_PhysCAD, FeedCup_PhysCAD). `plugins_run` acts on the **front tab**: check `tab_list` before every run; `tab_switch` takes `{id}`.
- Ask design questions before big features (he chose the options below).

## Gotchas

- git `autocrlf` is on: after a bundle with no real change the generated files show as modified (line endings only); `git checkout -- build-cabinet.js main.js panel.js` clears it.
- Dev reloads (and sometimes opening a panel) reload the PhysCAD window, which can switch off "Offer its commands to the AI" for the plugin; Clint turns it back on.
- Build body ids: the first body is `<feature>`, the others `<feature>.<key>`. At most 100 bodies per cabinet (drawer boxes count once).
- Components: a cabinet goes in a component of its own. Its feature tile is moved there with `timeline.edit {component}` (moving bodies alone doesn't stick: boards an edit adds land back in the old component). Inactive components show faded.
- `view_capture` shows only the viewport, not plugin panels. To see the panel's front view, render it outside PhysCAD (e.g. headless Edge `--screenshot` on a page with the SVG).
- Bash heredocs with lots of quotes sometimes fail ("unexpected EOF"); write a script file instead.

## Design decisions

- Front style per cabinet, `frontStyle` full|half|inset (chosen by Clint: whole cabinet; half = half the side less half a reveal at the outer sides, top/bottom and dividers as full; inset flush with the front, the Reveal all round). Inset: fronts at y 0..FT; drawer boxes, shelves, the front pin row and hinge plates move back by FT (`yIn`), so plates still merge with pin holes; the drawer shelf sits a reveal under the across drawer's front (`below`). Hinge kind: inset, half (half style or on a divider), else full.
- Fronts: slabs, chosen per bay (`fronts[i] = {type: none|doors|drawers|drawerDoors, doors: 0 auto|1|2, drawers: 1..8}`). Reveal between fronts, half a reveal at the cabinet edges; over a divider two bays' fronts meet at its centre. Auto doors: 2 when the bay's front is wider than 620 mm.
- Drawer boxes: simple box for side-mount slides (sides/front/back, bottom in a groove), as deep as the longest standard slide that fits; each box fills its opening less `drawerGap` above and below, so top and bottom boxes of a bank are shorter than the middle ones (on purpose).
- `topDrawerAcross`: one full-width drawer on a fixed **Drawer shelf** centred on the reveal under its front; dividers stop at the shelf (dadoed into it with dado joints); bays' fronts, shelves and boxes stay below.
- Panel: a clickable front view replaced the old Bay number field.
- New cabinets default to doors (`fronts` undefined); cabinets saved without fronts stay without.

- DXF: `wwFlat` lays a board flat (grain along X, the face with the most machining up, mirrored as needed so it's seen from that face); `wwTurn` turns it half a turn; files keep whichever way round sorts first, so mirror-image boards that are the same piece flipped share a file. `wwLoops` traces outlines on a grid of the cut edges; round coordinates to 1e-6 mm (not 1e-3: 1/16" sizes end in ...75), or slivers between grid lines a hair apart lose whole pockets (this happened, see the test).
- Left and right carcass sides are true mirror parts (notch at the front, rabbet at the back), so they get a file each.
- Hardware (`hardware: true`; chosen by Clint: Euro cup hinges, bar pulls with chosen spacing, door pulls near the top; output holes + DXF layers + hardware list + simple 3D). `wwHardware` runs after the fronts. Hinge cups snap to `zi0 + pinMargin + 16 + 32k` so the plate holes (±16 mm) land on the shelf-pin line at `pinInset`; plate holes on the same line and size as a pin hole merge into it (`addHole`). Hinge side per bay `fronts[i].hinge` auto|left|right (auto: left, right in the last of several bays); pairs hinge on their outer edges. Hinged on a divider = half overlay, on a side = full (separate rows in the hardware list). Pulls on the opening edge. On for new cabinets (addCabinet and the panel), off for saved ones (same pattern as fronts). 3D hardware is role `hardware` in two grouped bodies, Hinges and Pulls; it is left out of the cut list, DXF and board checks.
- Slides (chosen by Clint: hardware list only, fixed height up from the box bottom, full-extension ball-bearing): with `hardware`, each drawer box's left side carries `hw: "slide"` and `slide: L` (one row per pair in the list); box sides note `slideHeight`; walls note the slides' centre lines up from the inside of the bottom (`slideAt` in `drawer()`, by face on dividers). No 3D slides and no screw holes. Refused when a 45 mm slide (`slideBodyHeight`) doesn't fit the box side at that height.
- Holes are `{hole: {ax, a0, len, at: [x, y, z], d}}` (any axis); `wwFlat` and the tests use that form.

## History

- **2026-12-02, 0.2.0** (`059067f`, released): cabinet carcass feature (sides with toe-kick notch, bottom, top panel/rails/open, back inset/overlay/none, toe kick, dividers into equal bays, fixed or adjustable shelves with 5 mm pin holes), butt or dado joints, imperial/metric stock, CSV cut list with sheet estimate; each cabinet in its own component; renaming follows to the component and its tile; "Cabinets into components" command.
- **2026-12-02, 0.3.0** (`11b5be3`, released): doors and drawers per bay, drawer boxes, cut-list materials for fronts and boxes; drawer across the top on a drawer shelf; clickable front view in the panel; fix: a new cabinet made while a cabinet's component was active went inside it (faded), now beside it; tests grown to layout rules, exact sizes and a panel test.

- **2026-12-02, 0.4.0** (released): batch DXF export for CNC (`exportDxf`, panel button), chosen by Clint: CNC router layers with depths, one file per board, all sheet goods, grouped by material and thickness. PhysCAD doesn't let plugins create subfolders (tried 2026-12-02), so all files go in the picked folder with the material first in each name. Checked in PhysCAD: Kitchen base wrote 32 files, byte-identical to `wwDxfFiles`.

- **2026-12-02, 0.5.0** (`56f546d`, released): hinges and pulls (above). Tests: hardware variant of every case (1728), rules for hinge counts, cup and plate positions on the pin line, pull spacing and edges, no overlapping holes, hardware bodies clear of the carcass; exact hand-checked Kitchen base values; refusals; panel test for the Hardware switch, pull centres and hinge side; mutation-checked. Checked in PhysCAD: Kitchen base with hardware, door volume and a plate hole match by hand.

- **2026-12-02, 0.6.0** (released): inset and half-overlay fronts (`frontStyle`). Tests: every case in all three styles (5184), style-aware outline/reveal rules, hand-checked sizes, 9 mutants caught; the panel test caught inset hinges missing from the front view.

- **2026-12-02, 0.7.0** (released): side-mount slides in the hardware list, with install notes on box sides and walls; Slide height in the panel. Tests: slide rules on every case, hand-checked notes for Kitchen base, refusal, 6 mutants caught.

## Ideas not started

From the README's Planned list: undermount slides; knobs and other pulls; face frames.
