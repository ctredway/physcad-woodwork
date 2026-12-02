# Woodwork for PhysCAD

Cabinet carcasses as editable timeline features, with a cut list.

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
- **Cut list:** the button in the panel, or the **Cabinet cut list** command, saves a CSV. It has one row per kind of board in each cabinet: quantity, length along the grain, width, thickness, material, and notes on joinery and pin holes. It ends with a rough sheet count: total area + 15%, not a nesting layout.

**Commands** (palette, and AI when "Offer its commands to the AI" is on):
- `addCabinet {params, name?, ownComponent?}`
- `updateCabinet {id, params?, name?}`
- `organize`
- `listCabinets`
- `cutList {system?, save?, ids?}`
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

    node test/test.js        # 144 setting combinations: no boards overlap, sizes, ids
    node tools/package.js    # dist/woodwork-<version>.physcadplugin

To load from the folder, use PhysCAD Preferences > Plugins > Developer > Load from folder… It reloads when files change.

## Planned

- Doors and drawers (overlay or inset fronts, reveals, drawer boxes)
- Edge banding in the cut list
- A sheet layout
