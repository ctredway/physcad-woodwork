# Woodwork for PhysCAD

Cabinet carcasses as editable timeline features, with a cut list.

![A 54" kitchen base with inset fronts: a drawer across the top, a drawer over a door, a bank of four drawers and a door, with bar pulls](docs/screenshots/kitchen-base.png)

![The same cabinet with the fronts hidden: drawer boxes, adjustable shelves, shelf-pin holes and hinge plates](docs/screenshots/kitchen-base-open.png)

## What it makes

One **Cabinet** tile on the timeline builds these boards as separate bodies:

- **Sides**, full height, with a toe-kick notch at the front bottom
- **Bottom**, sitting on the toe-kick height
- **Top**: full panel, front and back rails (stretchers), or open
- **Back**: inset between the sides (in a rabbet with dado joints), overlay on the back edges, or none
- **Toe kick** board at the setback
- **Dividers**: split the inside into equal bays
- **Shelves** in every bay, evenly spaced:
  - **Adjustable** shelves are loose, with clearance and a setback from the front. Shelf-pin holes are 5 mm at 32 mm spacing, in two rows on the sides; holes in the dividers go right through.
  - **Fixed** shelves are joined like the bottom.

**Fronts** (plain slabs), chosen bay by bay, in one of three styles for the whole cabinet:
- **Full overlay:** the fronts cover the cabinet's edges, half a reveal in from its outline.
- **Half overlay:** at the cabinet's sides the fronts cover half the side, less half a reveal, so cabinets side by side show their two half sides between them. Top and bottom, and over dividers, they're as full overlay.
- **Inset:** the fronts sit in the openings, flush with the front, with a reveal all round. Shelves, shelf-pin holes, hinge plates and drawer boxes move back by the front's thickness to make room; a drawer across the top sits a reveal above its drawer shelf, which shows as a rail.

The fronts in each bay:
- **Open**, **Doors** (1 or 2; auto gives 2 when the bay is wider than about 24"/620 mm), **Drawers** (1 to 8, equal fronts), or **Drawer + doors** (a top drawer, 6"/150 mm front, over doors).
- **Drawer across the top** (any layout): one drawer the full width of the cabinet, on a fixed drawer shelf; the dividers stop at the shelf and each bay's fronts go under it.
- In the panel, a drawing of the cabinet's front shows the layout as you change it: click a bay to set its fronts.
- Overlay fronts have a reveal between them (1/8" or 3 mm) and half a reveal at the cabinet's edges, so full-overlay cabinets side by side show a full reveal. Over a divider, the fronts of the two bays meet at its centre.

**Hinges, pulls and slides** (**Hardware: Hinges, pulls, slides**, on for new cabinets, off for older ones until you switch it on):
- **Euro cup hinges**: 35 mm cups 13 mm deep, 4 mm from the door's edge, each with two 8 mm dowel holes, and two 5 mm mounting-plate holes 12 mm deep in the side or divider, 37 mm from the front (37 mm + the door's thickness for inset doors). Hinges sit about 4" (100 mm) from each end of the door, moved to the 32 mm shelf-pin line so the plate holes line up with the pin holes. 2 hinges up to 900 mm of door, 3 to 1600 mm, 4 to 2000 mm, 5 above.
- **Hinge side** of a single door: **Auto** (left, or right in the last of several bays), **Left** or **Right**, set bay by bay. Pairs of doors hinge on their outer edges. Hinges match the style: full overlay on a side, half overlay on a divider or in a half-overlay cabinet, inset hinges for inset doors.
- **Bar pulls** with the hole centres you choose (3 3/4" / 128 mm to start): vertical on a door's opening edge, 1 1/2" (38 mm) in, the top hole 2 1/2" (64 mm) down; level and centred on a drawer front, or two at the quarters on fronts over 24" (600 mm). Pull holes are 5 mm, through.
- **Side-mount drawer slides**, full-extension ball-bearing, a pair for every drawer box, at the length the box was sized for. Their centre line sits a set height up the box (**Slide height**, 1" / 25 mm to start). The cut list notes it on the box sides, and lists on each side and divider where the slides' centre lines go, measured up from the inside of the bottom (by face, on a divider). No screw holes are drilled for them.
- The holes are cut in the boards (and so in the DXF files), plain 3D hinges and pulls show as two bodies, **Hinges** and **Pulls**, and the cut list ends with a hardware list.
- An adjustable shelf at a hinge's height may need moving past the hinge plate.

**Drawer boxes** for side-mount slides: sides, front and back of 1/2" (12 mm) stock with a 1/4" (6 mm) bottom in a groove 1/4" up. Each box is 1/2" (12.5 mm) narrower than its bay on each side for the slides, 1" (24 mm) shorter than its front's opening, and as deep as the longest standard slide that fits (2" steps to 28", or 50 mm steps to 650 mm). Each drawer box shows as one body; the cut list gives its parts. Shelves are left out of drawer bays, and kept under the drawer in drawer + doors bays.

**Joints:**
- **Butt:** boards meet flat.
- **Dado:** the bottom, top, rails, fixed shelves and dividers sit in dados, and the back sits in rabbets. The dado depth can be set.

**Stock:**
- **Imperial:** 3/4" carcass, 1/4" back, 1/4" dados, 4" × 3" toe kick, 4×8 sheets. Cut lists are in inches to 1/32".
- **Metric:** 18 mm carcass, 6 mm back, 6 mm dados, 100 × 75 mm toe kick, 2440 × 1220 sheets. Cut lists are in mm.

The number boxes in the panel always show the document's units, whatever stock you choose.

## Using it

Each cabinet lives in a **component of its own**, named after it ("Cabinet 1", "Pantry"…), inside the component you were working in, so you can group cabinets under a "Kitchen" component and hide, show or move each one on its own. Its timeline tile is in that component too, so boards an edit adds (another divider, more shelves) land there as well. Renaming a cabinet in its panel renames its component. **Cabinets into components** (command palette) gives older cabinets a component each.

- **Add a cabinet:** the toolbar button (cabinet icon) opens the panel. Set it up, then press **Add**.
- **Change a cabinet:** double-click its tile on the timeline. The model updates while you change values; **Apply** keeps the change.
- **Cut list:** the button in the panel, or the **Cabinet cut list** command, saves a CSV. It has one row per kind of board in each cabinet: quantity, length along the grain, width, thickness, material, and notes on joinery and holes. It ends with a rough sheet count (total area + 15%, not a nesting layout) and, for cabinets with hardware, a list of hinges, mounting plates, pulls and slide pairs.
- **DXF for CNC:** the **DXF** button in the panel, or the **Cabinet DXF files (CNC)** command, asks for a folder and writes a DXF file for every board of the document's cabinets into it, each name starting with its material and thickness so they sort together (`Carcass 3-4in - Kitchen base - Left side.dxf`). Identical boards share one file, with the count in its name (`Carcass 3-4in - Kitchen base - Shelf x2.dxf`); mirror-image boards that are the same piece flipped (drawer box sides) count as identical. Each board is drawn flat, grain along X, with its most-machined face up, in inches or mm (set in the file). Layers:
  - `OUTLINE`: the cut-through outline, toe-kick notch included
  - `POCKET_<depth>`: dados, rabbets and grooves, cut from the top face
  - `DRILL_D<diameter>_<depth>` or `_THRU`: shelf-pin, hinge-plate, hinge-cup, dowel and pull holes
  - the same names ending `_B`: machining on the other face (both faces of a divider with fixed shelves), drawn as seen from the top
  Pockets that run off the board's edge are drawn to that edge. Files are DXF R12 (lines in closed polylines and circles), which any CAM program reads.

**Commands** (palette, and AI when "Offer its commands to the AI" is on):
- `addCabinet {params, name?, ownComponent?}`
- `updateCabinet {id, params?, name?}`
- `organize`
- `listCabinets`
- `cutList {system?, save?, ids?}`
- `exportDxf {system?, ids?}`
- `setUnits {system}`
- `open`

Lengths in these commands are always in mm.

The cabinet frame:
- The front is at y = 0 and the back at +depth.
- x runs left to right and z is up.
- `x, y, z, rotation` place and turn the whole cabinet.

## Developing

- `src/core.js`: the cabinet maths, shared by everything
- `src/build.js`: the feature's build script
- `src/main.js`: the commands
- `src/panel.js`: the panel

PhysCAD scripts can't import, so `node tools/bundle.js` writes `build-cabinet.js`, `main.js` and `panel.js` with the core in each. Run it after every edit, then:

    node test/test.js        # everything below (it runs the panel test too)
    node tools/package.js    # dist/woodwork-<version>.physcadplugin

What `test/test.js` checks:
- **864 setting combinations** (units, joints, back, top, shelves, dividers, fronts, drawer across): no two boards overlap (sampled, with dados, rabbets and pin holes cut away); the boards fill the cabinet's size exactly; body ids are unique and drawer boxes are one body each.
- **Layout rules** on every combination: fronts stay inside the cabinet's outline with a full reveal between any two; every drawer front has a box of 5 parts inside the carcass, on a standard slide length that fits; with a drawer across, its shelf is centred under its front and nothing of the bays reaches above it.
- **Exact sizes**, worked out by hand: a 24" drawer-over-doors base, a 36" base with a drawer across (butt and dado) and a 600 mm drawer bank; plus cut-list rows and sheets.
- **Refusals:** layouts that can't be made (too narrow, too many dividers, shelves or drawers, too shallow for slides, too short for a drawer across) give a message.
- **DXF files** (read back with `test/dxf-read.js`, a reader of its own): on every combination each file reads as DXF R12 in the right units, has one closed outline the board's size, keeps its pockets and holes on the board and shallower than it, every board is in exactly one file, names don't clash; and each board's **volume worked out from its DXF alone** (outline x thickness, less every pocket and hole at its layer's depth) matches the board's real volume. A left side is checked against PhysCAD's own DXF export of that face.
- **The panel** (`test/panel.test.js`, on a stand-in page): the front view draws the bays and fronts; clicking a bay picks it and shows its settings; each bay keeps its own fronts; open bays show their shelves; bays can still be picked when the layout doesn't fit; "Same for every bay"; fewer dividers.

**Check by hand in PhysCAD** before a release (the tests can't reach PhysCAD):
1. Add a cabinet from the toolbar: it gets its own component and a "Cabinet N" name; the panel's front view matches the model.
2. Double-click its tile: click bays in the front view, change fronts; the model previews; **Apply** keeps it, Undo takes it back in one step.
3. Rename it in the panel: the tile, the component and the component's tile follow.
4. Change dividers or shelves: the new boards land in the cabinet's component.
5. **Cut list**: the saved CSV opens and its sizes match the model (measure a door and a drawer box).
6. With "Offer its commands to the AI" on, ask for a cabinet: it arrives through **Add cabinet**.

To load from the folder, use PhysCAD Preferences > Plugins > Developer > Load from folder… It reloads when files change.

## Planned

- Undermount slides, other pulls (knobs, edge pulls), face frames
- Edge banding in the cut list
- A sheet layout
