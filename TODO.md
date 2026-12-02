# To do

Future work for the Woodwork plugin. On hold until there's feedback from the PhysCAD Discord (posted with 0.7.0): reorder this list by what users actually ask for.

## Before using it on a real job
- [ ] **Test cut:** cut and assemble one cabinet from the DXFs through real CAM. Check part sizes, hole positions, dado and rabbet depths, and that the CAM picks up every layer.
  - 2026-12-02 virtual check in PhysCAD: the inset door's DXF, rebuilt as a solid at its layers' depths, matched the plugin's 3D door (same volume and faces). Toolpaths and simulation not done: adding any CAM operation closed PhysCAD (three times, with a router library that had two hand-added drills; library since removed).
- [ ] **Check against real hardware:** compare hinge cup, plate and slide positions with one maker's install charts (e.g. Blum, Salice, Accuride).

## Cut list and CNC
- [ ] **Edge banding:** say which edges are banded and how thick the banding is. Cut sizes come down by that much, and the cut list shows the banded edges.
- [ ] **Assembly holes** for butt joints: dowel, Confirmat or pocket-screw holes in the DXFs and the 3D model.
- [ ] **Slide screw holes:** pilot holes for the slides' cabinet members, on the 32 mm line.
- [ ] **Nesting:** lay the rectangular parts out on sheets, with grain direction and a kerf, and write one DXF per sheet. That would replace the rough sheet estimate. (PhysCAD has no nesting of its own.) Let the piece size on the machine differ from the sheet size: Clint's Shapeoko 5 Pro 4×4 takes 4×4 pieces, so full sheets get broken down first.
- [ ] **Part labels:** a label or ID on each part, matching the cut list, for sorting parts after cutting.
- [ ] **Cut list as a PDF or sheet,** besides the CSV.

## Layout
- [ ] **Unequal drawer heights**, e.g. graduated drawers (shallow on top, deeper below).
- [ ] **Unequal bay widths:** set each bay's width rather than splitting evenly.
- [ ] **Shelf positions:** set fixed shelf heights rather than spacing them evenly.
- [ ] **Open bays with no shelves,** e.g. for an appliance.

## Cabinet types
- [ ] **Wall cabinets:** no toe kick, light rail and scribe options.
- [ ] **Tall and pantry cabinets** with a fixed middle shelf.
- [ ] **Sink base:** false drawer front, no drawer shelf, open back.
- [ ] **Corner cabinets:** blind corner and L-shaped corner.
- [ ] **End panels and fillers.**
- [ ] **Face frames:** rails and stiles, with the openings sized from the frame.

## Hardware
- [ ] **Undermount slides:** drawer boxes sized for them, with notches and hook holes in the box back.
- [ ] **Knobs and other pulls:** knob position, edge pulls, or no pulls (push to open).
- [ ] **Hardware presets** from a maker: overlay, boring distance and slide lengths.
- [ ] **3D slides** in the model.

## Working across a kitchen
- [ ] **Shared settings across a run:** change the material, toe kick or reveal once for every cabinet.
- [ ] **One cut list and one DXF batch** for every cabinet in the document.
- [ ] **Place cabinets side by side,** snapping each to the next.

## Platform
- [ ] **Signed plugin:** ask PhysCAD how to get it signed, so there's no warning on install.
