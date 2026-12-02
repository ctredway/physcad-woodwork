**Woodwork: a cabinet plugin for PhysCAD (beta, 0.7.0)**

I've been building a plugin that lays out frameless (32 mm system) cabinets and gives you a cut list and DXF files for CNC. It's free and open source. Looking for people to try it and tell me what's missing.

**What it does**
- Adds a Cabinet tile to the timeline, so you edit it like any other feature: width, height, depth, board thickness, toe kick, imperial or metric
- Bays with dividers; each bay gets doors, drawers, or a drawer over doors, plus an optional drawer across the top
- Full overlay, half overlay or inset fronts with a set reveal
- Drawer boxes sized to standard slide lengths
- Shelf-pin holes, butt or dado joints, inset or overlay back
- Hinge cups and plates on the pin line, bar pulls, and side-mount slides in a hardware list
- A CSV cut list with machining notes, and one DXF per board with layers for your CAM

**Please read before cutting**
- Nobody has cut a cabinet from these DXFs yet, me included. Cut a test cabinet in cheap material first, and check hinge and slide positions against your hardware maker's chart.
- The cut list gives finished sizes, with no edge banding allowance.
- There are no assembly holes (dowel, Confirmat, pocket screw) yet.
- Bays, drawers and shelves are split evenly.
- No nesting: the sheet count is an estimate, so lay out the parts in your CAM or nesting software.

**Install**
1. Preferences > Labs > turn on Third-party plugins
2. Download `woodwork-0.7.0.physcadplugin`: https://github.com/ctredway/physcad-woodwork/releases/latest
3. Preferences > Plugins > install it and approve its permissions (model, panels, files for the cut list and DXFs)

It isn't signed by PhysCAD, so you'll see a warning when you install it.

**Feedback wanted:** what would stop you using it on a real job? Next on my list are edge banding allowances, unequal drawer heights and bay widths, and assembly holes, but I'd rather build what people need. Reply here or open an issue on GitHub.
