// ---- Woodwork core: the cabinet maths, shared by the feature's build script (the 3D boards) and the main
// script (cut list, checks). Pure functions only: no `physcad`, no DOM. Every size is mm, angles degrees.
//
// Cabinet frame: x = width (left to right, seen from the front), y = depth (front at 0, back at +depth),
// z = height (floor at 0). The cabinet is then turned by `rotation` about Z and moved to (x, y, z).

const WW_SYSTEMS = {
  // US shop sizes: 3/4" carcass, 1/4" back, 34-1/2" base box, 4" x 3" toe kick, 4x8 sheets.
  imperial: {
    width: 609.6, height: 876.3, depth: 609.6, thickness: 19.05, backThickness: 6.35, dadoDepth: 6.35,
    toeKickHeight: 101.6, toeKickSetback: 76.2, railDepth: 101.6, shelfSetback: 6.35, shelfClearance: 0.8,
    // fronts: 3/4" slab, 1/8" reveal, 6" top drawer; drawer boxes: 1/2" sides, 1/4" bottom, 1/2" side-mount slides
    frontThickness: 19.05, reveal: 3.175, topDrawerHeight: 152.4,
    boxThickness: 12.7, boxBottom: 6.35, boxGrooveUp: 6.35, slideClearance: 12.7, drawerGap: 12.7, boxStep: 1.5875,
    slides: [254, 304.8, 355.6, 406.4, 457.2, 508, 558.8, 609.6, 660.4, 711.2],
    // hardware: hinges 4" from the door's ends; 3 3/4" bar pulls, 1 1/2" from a door's edge, 2 1/2" down; two on fronts over 24"
    hingeEnd: 101.6, pullSpacing: 95.25, pullEdge: 38.1, pullTop: 63.5, twoPullsOver: 609.6, slideHeight: 25.4,
    sheet: [2438.4, 1219.2],
  },
  // Metric: 18 mm carcass, 6 mm back, 870 mm with a 100 mm plinth, 2440 x 1220 sheets.
  metric: {
    width: 600, height: 870, depth: 600, thickness: 18, backThickness: 6, dadoDepth: 6,
    toeKickHeight: 100, toeKickSetback: 75, railDepth: 100, shelfSetback: 6, shelfClearance: 1,
    frontThickness: 18, reveal: 3, topDrawerHeight: 150,
    boxThickness: 12, boxBottom: 6, boxGrooveUp: 6, slideClearance: 12.5, drawerGap: 12, boxStep: 1,
    slides: [250, 300, 350, 400, 450, 500, 550, 600, 650],
    hingeEnd: 100, pullSpacing: 128, pullEdge: 38, pullTop: 64, twoPullsOver: 600, slideHeight: 25,
    sheet: [2440, 1220],
  },
};

const WW_COMMON = {
  system: "imperial",
  back: "inset",          // inset (between the sides; in a rabbet with dado joinery) | overlay (on the back) | none
  joinery: "butt",        // butt | dado
  top: "full",            // full panel | rails (front and back stretchers) | none
  dividers: 0, shelves: 1,
  shelfType: "adjustable", // adjustable (loose, on pins) | fixed (joined like the bottom)
  shelfPins: true,
  pinDiameter: 5, pinDepth: 10, pinSpacing: 32, pinInset: 37, pinMargin: 64,
  frontStyle: "full",     // full overlay | half (covers half the sides; bays still meet at a divider's centre) | inset (in the openings, flush with the front)
  topDrawerAcross: false, // one drawer across the top of every bay, on a fixed drawer shelf; the bays' fronts go under it
  fronts: [],            // one per bay: { type: none | doors | drawers | drawerDoors, doors: 0 (auto) | 1 | 2, drawers: 1..8, hinge: auto | left | right }
  // hinges and pulls (new cabinets have them; older ones keep none until asked). Euro cup hinges: 35 mm cup 13 deep,
  // its edge 4 mm from the door's edge, two 8 mm dowels 45 apart 9.5 in from the cup; plates on the shelf-pin line.
  hardware: false,
  cupDiameter: 35, cupDepth: 13, cupEdge: 4, dowelDiameter: 8, dowelDepth: 11, dowelSpacing: 45, dowelOffset: 9.5,
  plateHoleDiameter: 5, plateHoleDepth: 12, pullHoleDiameter: 5, pullProjection: 28,
  // full-extension ball-bearing side-mount slides, 45 mm tall; slideHeight: their centre line up from the box's bottom edge
  slideBodyHeight: 45,
  x: 0, y: 0, z: 0, rotation: 0,
};
const WW_FRONT_TYPES = ["none", "doors", "drawers", "drawerDoors"];
const WW_TWO_DOORS_OVER = 620; // a bay's fronts wider than this get two doors (auto)

const WW_CHOICES = { system: ["imperial", "metric"], back: ["inset", "overlay", "none"], joinery: ["butt", "dado"],
  top: ["full", "rails", "none"], shelfType: ["adjustable", "fixed"], frontStyle: ["full", "half", "inset"] };

/** Fill in defaults for the unit system, coerce types and clamp counts. */
function wwNormalize(p) {
  p = p || {};
  const system = WW_CHOICES.system.includes(p.system) ? p.system : WW_COMMON.system;
  const d = Object.assign({}, WW_COMMON, WW_SYSTEMS[system]);
  const o = {};
  for (const k of Object.keys(d)) {
    const v = p[k] === undefined || p[k] === null || p[k] === "" ? d[k] : p[k];
    if (k === "sheet") o[k] = Array.isArray(v) && v.length === 2 ? [Number(v[0]), Number(v[1])] : d[k];
    else if (k === "slides") o[k] = Array.isArray(v) && v.length ? v.map(Number).filter((x) => x > 0).sort((a, b) => a - b) : d[k];
    else if (k === "fronts") o[k] = Array.isArray(v) ? v : [];
    else if (typeof d[k] === "number") o[k] = Number.isFinite(Number(v)) ? Number(v) : d[k];
    else if (typeof d[k] === "boolean") o[k] = v === true || v === "true" || v === 1;
    else o[k] = String(v);
  }
  for (const k of Object.keys(WW_CHOICES)) if (!WW_CHOICES[k].includes(o[k])) o[k] = d[k];
  o.system = system;
  o.dividers = Math.max(0, Math.min(20, Math.round(o.dividers)));
  o.shelves = Math.max(0, Math.min(20, Math.round(o.shelves)));
  for (const k of ["toeKickHeight", "toeKickSetback", "shelfSetback", "shelfClearance", "reveal", "drawerGap", "slideClearance"]) o[k] = Math.max(0, o[k]);
  // one front setting per bay (dividers + 1)
  const fr = [];
  for (let i = 0; i <= o.dividers; i++) {
    const given = i < o.fronts.length ? o.fronts[i] : o.fronts[o.fronts.length - 1]; // extra bays copy the last one given
    const f = given && typeof given === "object" ? given : {};
    fr.push({
      type: WW_FRONT_TYPES.includes(f.type) ? f.type : "none",
      doors: [0, 1, 2].includes(Number(f.doors)) ? Number(f.doors) : 0,
      drawers: Math.max(1, Math.min(8, Math.round(Number(f.drawers) || 3))),
      hinge: ["auto", "left", "right"].includes(f.hinge) ? f.hinge : "auto",
    });
  }
  o.fronts = fr;
  return o;
}

/**
 * The boards of one cabinet. Each part: key (stable body id), name, role, material ("carcass" | "back"),
 * box [x0, y0, z0, x1, y1, z1], cuts (boxes and pin holes taken out of it), thin axis, grain axis, notes.
 * Throws an Error with a plain message when the sizes don't fit together.
 */
function wwParts(p) {
  const W = p.width, H = p.height, D = p.depth, T = p.thickness, BT = p.backThickness;
  const dado = p.joinery === "dado", dd = dado ? p.dadoDepth : 0;
  const kickH = p.toeKickHeight, kickS = p.toeKickSetback;
  const err = (m) => { throw new Error(m); };
  if (!(W > 0 && H > 0 && D > 0)) err("Width, height and depth must be more than 0");
  if (!(T > 0)) err("The board thickness must be more than 0");
  if (W <= 2 * T + 1) err("The cabinet is too narrow for two sides");
  if (dado && !(dd > 0 && dd < T * 0.75)) err("The dado depth must be more than 0 and under 3/4 of the board thickness");
  if (p.back !== "none" && !(BT > 0 && BT < D / 2)) err("The back thickness doesn't fit the depth");
  if (kickH > 0 && kickS + T >= D * 0.75) err("The toe kick setback is too deep for this cabinet");

  const backIn = p.back === "inset", backOver = p.back === "overlay";
  const Dside = backOver ? D - BT : D;              // sides' depth
  const Dc = p.back === "none" ? D : D - BT;        // depth of bottom, top, dividers, shelves (in front of the back)
  const zb = kickH;                                 // bottom panel's underside
  const zi0 = zb + T;                               // inside floor
  const zi1 = p.top === "none" ? H : H - T;         // inside ceiling
  const xi0 = T, xi1 = W - T;
  if (zi1 - zi0 < T) err("The cabinet is too short for its bottom and top (check the height and toe kick)");

  const parts = [];
  const add = (q) => { q.cuts = q.cuts || []; q.notes = q.notes || []; parts.push(q); return q; };
  // a hole in a part, drilled along axis ax from a0 for len, centred on at's other two coordinates. One already on
  // the same line and size that it overlaps grows to cover both (a pin hole that's also a plate hole; plates both sides)
  const addHole = (q, ax, a0, len, at, d) => {
    for (const c of q.cuts) {
      const h = c.hole;
      if (!h || h.ax !== ax || Math.abs(h.d - d) > 1e-9 || ![0, 1, 2].every((k) => k === ax || Math.abs(h.at[k] - at[k]) < 1e-6)) continue;
      if (Math.min(h.a0 + h.len, a0 + len) < Math.max(h.a0, a0) - 1e-6) continue;
      const lo = Math.min(h.a0, a0), hi = Math.max(h.a0 + h.len, a0 + len);
      h.a0 = lo; h.len = hi - lo; return;
    }
    q.cuts.push({ hole: { ax, a0, len, at: at.slice(), d } });
  };
  const left = add({ key: "side_l", name: "Left side", role: "side", material: "carcass", box: [0, 0, 0, T, Dside, H], thin: "x", grain: "z" });
  const right = add({ key: "side_r", name: "Right side", role: "side", material: "carcass", box: [W - T, 0, 0, W, Dside, H], thin: "x", grain: "z" });
  const walls = [left, right];
  if (kickH > 0) for (const s of walls) {
    s.cuts.push({ box: [s.box[0] - 1, -1, -1, s.box[3] + 1, kickS, kickH] });
    s.notes.push("toe-kick notch " + "{L:" + kickS + "} deep x {L:" + kickH + "} high at the front bottom");
  }
  // dado (or nothing, with butt joints) in both sides for a board between them over z0..z1, y0..y1
  const wallDado = (z0, z1, y0, y1) => {
    if (!dado) return;
    left.cuts.push({ box: [T - dd, y0, z0, T + 1, y1, z1] });
    right.cuts.push({ box: [W - T - 1, y0, z0, W - T + dd, y1, z1] });
  };
  const xa = xi0 - dd, xb = xi1 + dd;               // a board between the sides, into their dados

  add({ key: "bottom", name: "Bottom", role: "bottom", material: "carcass", box: [xa, 0, zb, xb, Dc, zb + T], thin: "z", grain: "x",
    notes: dado ? ["in dados {L:" + dd + "} deep in both sides"] : [] });
  wallDado(zb, zb + T, -1, Dc + 1);
  if (p.top === "full") {
    add({ key: "top", name: "Top", role: "top", material: "carcass", box: [xa, 0, H - T, xb, Dc, H], thin: "z", grain: "x",
      notes: dado ? ["in dados {L:" + dd + "} deep in both sides"] : [] });
    wallDado(H - T, H + 1, -1, Dc + 1);
  } else if (p.top === "rails") {
    const R = Math.min(p.railDepth, Dc / 2);
    add({ key: "rail_f", name: "Front rail", role: "rail", material: "carcass", box: [xa, 0, H - T, xb, R, H], thin: "z", grain: "x" });
    add({ key: "rail_b", name: "Back rail", role: "rail", material: "carcass", box: [xa, Dc - R, H - T, xb, Dc, H], thin: "z", grain: "x" });
    wallDado(H - T, H + 1, -1, R); wallDado(H - T, H + 1, Dc - R, Dc + 1);
  }
  if (backIn) {
    add({ key: "back", name: "Back", role: "back", material: "back", box: [xa, D - BT, zb, xb, D, H], thin: "y", grain: "z",
      notes: dado ? ["in rabbets {L:" + dd + "} deep in both sides"] : ["between the sides, behind the bottom and top"] });
    if (dado) { left.cuts.push({ box: [T - dd, D - BT, -1, T + 1, D + 1, H + 1] }); right.cuts.push({ box: [W - T - 1, D - BT, -1, W - T + dd, D + 1, H + 1] }); }
  } else if (backOver) {
    add({ key: "back", name: "Back", role: "back", material: "back", box: [0, D - BT, zb, W, D, H], thin: "y", grain: "z", notes: ["on the back of the cabinet"] });
  }
  if (kickH > 0) add({ key: "kick", name: "Toe kick", role: "kick", material: "carcass", box: [xi0, kickS, 0, xi1, kickS + T, kickH], thin: "y", grain: "x" });

  // dividers split the inside into equal bays
  const n = p.dividers, bw = (xi1 - xi0 - n * T) / (n + 1);
  if (!(bw > T)) err("Too many dividers for this width");
  const bays = []; const divs = [];
  for (let k = 0; k <= n; k++) {
    const b0 = xi0 + k * (bw + T);
    bays.push([b0, b0 + bw]);
  }
  const bottomPart = parts.find((q) => q.key === "bottom");
  const r = p.reveal, FT = p.frontThickness;
  // front style: overlay fronts sit on the cabinet's face (y -FT..0), half a reveal in from its outline (full) or
  // half a side in (half); inset fronts sit in the openings, flush with the front (y 0..FT), a reveal all round
  const inset = p.frontStyle === "inset", fy0 = inset ? 0 : -FT, yIn = inset ? FT : 0;
  const styleNote = { full: "full overlay", half: "half overlay", inset: "inset" }[p.frontStyle];
  const edge = p.frontStyle === "half" ? T / 2 + r / 2 : r / 2; // overlay fronts' outer edges in from the sides
  const fz0 = inset ? zi0 + r : zb + r / 2, fz1 = inset ? zi1 - r : H - r / 2; // fronts' outer edges, bottom and top
  // a drawer across every bay: a fixed drawer shelf under it (overlay: centred on the reveal; inset: a reveal
  // under the front), and the bays below that
  const across = !!p.topDrawerAcross;
  const th = across ? Math.min(p.topDrawerHeight, (fz1 - fz0) / 2) : 0;
  const below = inset ? r + T / 2 : r / 2;            // the drawer front's bottom edge to the shelf's centre
  const zr = fz1 - th - below;                         // the drawer shelf's centre
  const bayTop = across ? zr - below : fz1;            // bays' fronts reach up to here
  const ceil = across ? zr - T / 2 : zi1;              // bays' inside reaches up to here
  let rail = null;
  if (across) {
    if (!(ceil - zi0 > 100)) err("The cabinet is too short for a drawer across the top");
    rail = add({ key: "drawer_shelf", name: "Drawer shelf", role: "partition", material: "carcass",
      box: [xi0 - (dado ? dd : 0), 0, zr - T / 2, xi1 + (dado ? dd : 0), Dc, zr + T / 2], thin: "z", grain: "x",
      notes: [dado ? "in dados {L:" + dd + "} deep in both sides" : "between the sides", "under the top drawer"] });
    if (dado) {
      left.cuts.push({ box: [xi0 - dd, -1, zr - T / 2, xi0 + 1, Dc + 1, zr + T / 2] });
      right.cuts.push({ box: [xi1 - 1, -1, zr - T / 2, xi1 + dd, Dc + 1, zr + T / 2] });
    }
  }
  const upper = across ? rail : parts.find((q) => q.key === "top"), upperZ = across ? ceil : zi1;
  for (let k = 1; k <= n; k++) {
    const x0 = xi0 + k * bw + (k - 1) * T;
    const za = zi0 - (dado ? dd : 0), zz = upper && dado ? upperZ + dd : upperZ;
    const dv = add({ key: "div_" + k, name: "Divider " + k, role: "divider", material: "carcass", box: [x0, 0, za, x0 + T, Dc, zz], thin: "x", grain: "z",
      notes: dado ? ["in dados {L:" + dd + "} deep in the bottom" + (upper ? " and " + (across ? "drawer shelf" : "top") : "")] : [] });
    divs.push(dv);
    if (dado) {
      bottomPart.cuts.push({ box: [x0, -1, zi0 - dd, x0 + T, Dc + 1, zi0 + 1] });
      if (upper) upper.cuts.push({ box: [x0, -1, upperZ - 1, x0 + T, Dc + 1, upperZ + dd] });
    }
  }
  // the wall on each side of bay i: a side or a divider
  const wallLeftOf = (i) => (i === 0 ? left : divs[i - 1]);
  const wallRightOf = (i) => (i === n ? right : divs[i]);

  // ---- fronts and drawer boxes, bay by bay; they decide where each bay's shelves may go
  const midOf = (dv) => (dv.box[0] + dv.box[3]) / 2;
  const hinged = [], drawerFronts = [];                // for the hinges and pulls
  const shelfTop = [];                                // per bay: highest z a shelf may reach (null: no shelves)
  const bt = p.boxThickness, bb = p.boxBottom, gu = p.boxGrooveUp, gd = bt / 2;
  const slide = [...p.slides].reverse().find((L) => L <= Dc - yIn - 12);
  const floorTo = (v) => Math.floor(v / p.boxStep + 1e-9) * p.boxStep;
  if (FT <= 0 && (across || p.fronts.some((f) => f.type !== "none"))) err("The front thickness must be more than 0");
  // a drawer: its front [fx0, fx1] x [z0, z1], and a box on side-mount slides between x0 and x1, inside [lo, hi]
  const slideAt = [];                                // [wall, face, z] of each slide's centre line (with hardware)
  const drawer = (o) => {
    const { id, nm, fx0, fx1, z0, z1, x0, x1, lo, hi, where, walls } = o;
    drawerFronts.push(add({ key: "drawer_front_" + id, name: "Drawer front " + nm, role: "drawerFront", material: "front",
      box: [fx0, fy0, z0, fx1, fy0 + FT, z1], thin: "y", grain: "x", notes: [styleNote] }));
    const zb0 = Math.max(z0, lo) + p.drawerGap, h = floorTo(Math.min(z1, hi) - p.drawerGap - zb0);
    if (!slide) err("The cabinet is too shallow for drawer slides (shortest " + Math.round(p.slides[0]) + " mm)");
    if (!(h >= 50)) err("Drawer " + nm + " is too short for a drawer box (fewer drawers or a taller top drawer)");
    if (!(x1 - x0 > 2 * bt + 50)) err(where + " is too narrow for a drawer box");
    const sh = p.slideHeight, half = p.slideBodyHeight / 2;
    if (p.hardware && !(sh - half >= -1e-9 && sh + half <= h + 1e-9))
      err("Drawer " + nm + " is too short for a " + p.slideBodyHeight + " mm slide " + Math.round(sh * 10) / 10 + " mm up (check the slide height)");
    if (p.hardware) { slideAt.push([walls[0], "right", zb0 + sh]); slideAt.push([walls[1], "left", zb0 + sh]); }
    const snote = p.hardware ? ["slide centre {L:" + sh + "} up from the bottom edge"] : [];
    const L = slide, Y = yIn, grp = "drawer_" + id, gname = "Drawer box " + nm;
    const groove = [zb0 + gu, zb0 + gu + bb];
    const gnote = "groove {L:" + bb + "} x {L:" + gd + "} deep, {L:" + gu + "} up, for the bottom";
    add({ key: grp + "_side_l", group: grp, groupName: gname, name: "Drawer box side " + nm, role: "boxSide", material: "drawer",
      box: [x0, Y, zb0, x0 + bt, Y + L, zb0 + h], thin: "x", grain: "y", notes: [gnote, "for {L:" + L + "} slides"].concat(snote), hw: p.hardware ? "slide" : undefined, slide: L,
      cuts: [{ box: [x0 + bt - gd, Y - 1, groove[0], x0 + bt + 1, Y + L + 1, groove[1]] }] });
    add({ key: grp + "_side_r", group: grp, groupName: gname, name: "Drawer box side " + nm, role: "boxSide", material: "drawer",
      box: [x1 - bt, Y, zb0, x1, Y + L, zb0 + h], thin: "x", grain: "y", notes: [gnote, "for {L:" + L + "} slides"].concat(snote),
      cuts: [{ box: [x1 - bt - 1, Y - 1, groove[0], x1 - bt + gd, Y + L + 1, groove[1]] }] });
    add({ key: grp + "_front", group: grp, groupName: gname, name: "Drawer box front " + nm, role: "boxEnd", material: "drawer",
      box: [x0 + bt, Y, zb0, x1 - bt, Y + bt, zb0 + h], thin: "y", grain: "x", notes: [gnote],
      cuts: [{ box: [x0, Y + bt - gd, groove[0], x1, Y + bt + 1, groove[1]] }] });
    add({ key: grp + "_back", group: grp, groupName: gname, name: "Drawer box back " + nm, role: "boxEnd", material: "drawer",
      box: [x0 + bt, Y + L - bt, zb0, x1 - bt, Y + L, zb0 + h], thin: "y", grain: "x", notes: [gnote],
      cuts: [{ box: [x0, Y + L - bt - 1, groove[0], x1, Y + L - bt + gd, groove[1]] }] });
    add({ key: grp + "_bottom", group: grp, groupName: gname, name: "Drawer bottom " + nm, role: "boxBottom", material: "back",
      box: [x0 + bt - gd, Y + bt - gd, groove[0], x1 - bt + gd, Y + L - bt + gd, groove[1]], thin: "z", grain: "y", notes: ["in grooves"] });
    return zb0;
  };
  if (across) {
    drawer({ id: "top", nm: "(top)", fx0: inset ? xi0 + r : edge, fx1: inset ? xi1 - r : W - edge, z0: fz1 - th, z1: fz1,
      x0: xi0 + p.slideClearance, x1: xi1 - p.slideClearance, lo: zr + T / 2, hi: zi1, where: "The cabinet", walls: [left, right] });
  }
  for (let i = 0; i < bays.length; i++) {
    const f = p.fronts[i], [b0, b1] = bays[i], tag = bays.length > 1 ? (i + 1) + "." : "";
    const fx0 = inset ? b0 + r : i === 0 ? edge : midOf(divs[i - 1]) + r / 2, fx1 = inset ? b1 - r : i === n ? W - edge : midOf(divs[i]) - r / 2;
    shelfTop.push(ceil);
    if (f.type === "none") continue;
    const doorsIn = (z0, z1) => {
      const nd = f.doors || (fx1 - fx0 > WW_TWO_DOORS_OVER ? 2 : 1), dw = (fx1 - fx0 - (nd - 1) * r) / nd;
      if (!(dw > 50 && z1 - z0 > 50)) err("The doors in bay " + (i + 1) + " would be too small");
      for (let k = 0; k < nd; k++) {
        const x0 = fx0 + k * (dw + r);
        const door = add({ key: "door_" + (i + 1) + "_" + (k + 1), name: "Door " + tag + (k + 1), role: "door", material: "front",
          box: [x0, fy0, z0, x0 + dw, fy0 + FT, z1], thin: "y", grain: "z", notes: [styleNote] });
        // two doors: hinged at the outside; one: as set, else on the cabinet's outer side in the last bay
        const side = nd === 2 ? (k === 0 ? "left" : "right") : f.hinge !== "auto" ? f.hinge : (i === n && n > 0 ? "right" : "left");
        hinged.push({ door, bay: i, side });
      }
    };
    const bayDrawer = (j, z0, z1) => drawer({ id: (i + 1) + "_" + j, nm: tag + j, fx0, fx1, z0, z1,
      x0: b0 + p.slideClearance, x1: b1 - p.slideClearance, lo: zi0, hi: ceil, where: "Bay " + (i + 1), walls: [wallLeftOf(i), wallRightOf(i)] });
    if (f.type === "doors") doorsIn(fz0, bayTop);
    else if (f.type === "drawers") {
      const fh = (bayTop - fz0 - (f.drawers - 1) * r) / f.drawers;
      if (!(fh > 60)) err("Too many drawers for the height in bay " + (i + 1));
      for (let j = 1; j <= f.drawers; j++) { const z1 = bayTop - (j - 1) * (fh + r); bayDrawer(j, z1 - fh, z1); }
      shelfTop[i] = null;
    } else if (f.type === "drawerDoors") {
      const dh = Math.min(p.topDrawerHeight, (bayTop - fz0) / 2);
      const boxBottom = bayDrawer(1, bayTop - dh, bayTop);
      doorsIn(fz0, bayTop - dh - r);
      shelfTop[i] = boxBottom - p.drawerGap;          // shelves stay under the drawer box
    }
  }

  // shelves, evenly spaced in each bay's free space (fewer when they don't fit under a drawer)
  const s = p.shelves;
  const fixed = p.shelfType === "fixed";
  const dadoCount = new Map();
  const shelfCount = [];
  for (let i = 0; i < bays.length; i++) {
    const [b0, b1] = bays[i];
    const top = shelfTop[i] === null ? ceil : shelfTop[i];
    let si = shelfTop[i] === null ? 0 : s, gap = 0;
    while (si > 0 && !((gap = (top - zi0 - si * T) / (si + 1)) > T)) si--;
    if (si < s && shelfTop[i] === ceil) err("Too many shelves for this height");
    shelfCount.push(si);
    for (let j = 1; j <= si; j++) {
      const z0 = zi0 + j * gap + (j - 1) * T;
      const ys = Math.min(yIn + p.shelfSetback, Dc / 2);
      let box, notes = [];
      if (fixed) {
        box = [b0 - dd, ys, z0, b1 + dd, Dc, z0 + T];
        if (dado) {
          notes.push("in dados {L:" + dd + "} deep");
          for (const [w, sideOfWall] of [[wallLeftOf(i), "right"], [wallRightOf(i), "left"]]) {
            const wx0 = w.box[0], wx1 = w.box[3];
            w.cuts.push({ box: sideOfWall === "right" ? [wx1 - dd, -1, z0, wx1 + 1, Dc + 1, z0 + T] : [wx0 - 1, -1, z0, wx0 + dd, Dc + 1, z0 + T] });
            dadoCount.set(w, (dadoCount.get(w) || 0) + 1);
          }
        }
      } else {
        box = [b0 + p.shelfClearance, ys, z0, b1 - p.shelfClearance, Dc, z0 + T];
        notes.push("loose, on shelf pins");
      }
      add({ key: "shelf_" + (i + 1) + "_" + j, name: (bays.length > 1 ? "Shelf " + (i + 1) + "." + j : "Shelf " + j), role: "shelf", material: "carcass",
        box, thin: "z", grain: "x", notes });
    }
  }
  for (const [w, c] of dadoCount) w.notes.push(c + " shelf dado" + (c > 1 ? "s" : "") + " {L:" + dd + "} deep" + (w.role === "divider" ? " (both faces)" : ""));
  // shelf-pin holes for adjustable shelves: two rows on each wall facing a bay with shelves, up to that bay's free space
  if (s > 0 && !fixed && p.shelfPins) {
    const pd = Math.min(p.pinDepth, T - 3), pr = p.pinDiameter / 2;
    const ys = [yIn + p.pinInset, Dc - p.pinInset].filter((y) => y > pr + 1 && y < Dc - pr - 1);
    const drill = (w, x0, len, depthText, top) => {
      const zs = []; for (let z = zi0 + p.pinMargin; z <= top - p.pinMargin + 1e-6; z += p.pinSpacing) zs.push(z);
      if (!zs.length || !ys.length) return;
      for (const z of zs) for (const y of ys) addHole(w, 0, x0, len, [0, y, z], p.pinDiameter);
      w.notes.push(zs.length * ys.length + " shelf-pin holes {D:" + p.pinDiameter + "} " + depthText + ", every {L:" + p.pinSpacing + "}");
    };
    const topFor = (i) => (i >= 0 && i < bays.length && shelfCount[i] > 0 ? shelfTop[i] : -Infinity);
    if (pd > 0) {
      if (topFor(0) > zi0) drill(left, T - pd, pd + 0.5, "x {L:" + pd + "} deep", topFor(0));
      if (topFor(n) > zi0) drill(right, W - T - 0.5, pd + 0.5, "x {L:" + pd + "} deep", topFor(n));
      divs.forEach((dv, k) => { const top = Math.max(topFor(k), topFor(k + 1)); if (top > zi0) drill(dv, dv.box[0] - 0.5, T + 1, "through (both faces)", top); });
    }
  }
  // where to screw the slides' cabinet members: on each side and divider face, up from the inside of the bottom
  for (const w of [left, ...divs, right]) for (const face of ["right", "left"]) {
    const zs = slideAt.filter((s) => s[0] === w && s[1] === face).map((s) => s[2] - zi0).sort((a, b) => a - b);
    if (zs.length) w.notes.push("drawer slide centres " + zs.map((z) => "{L:" + z + "}").join(", ") + " up from the inside of the bottom" + (w.role === "divider" ? " (" + face + " face)" : ""));
  }
  if (p.hardware) wwHardware(p, { add, addHole, err, hinged, drawerFronts, wallLeftOf, wallRightOf, zi0, ceil, T, FT, fy0, yIn });
  const bodyCount = parts.filter((q) => !q.group).length + new Set(parts.filter((q) => q.group).map((q) => q.group)).size;
  if (bodyCount > 100) err("That makes " + bodyCount + " bodies; one cabinet can have 100 at most (fewer shelves, drawers or dividers)");
  return parts;
}

/**
 * Hinges and pulls for wwParts: cup bores and dowel holes in the doors, plate holes in the walls (on the shelf-pin
 * line: 37 mm from the front, the hinge centred between two 32 mm steps so both plate holes land on it), pull holes
 * through the doors and drawer fronts, and plain 3D hardware (one "Hinges" body, one "Pulls" body). Hardware parts
 * have role "hardware" and stay out of the cut list's boards and the DXF files; `hw` marks what the hardware list counts.
 */
function wwHardware(p, k) {
  const { add, addHole, err, hinged, drawerFronts, wallLeftOf, wallRightOf, zi0, ceil, T, FT, fy0, yIn } = k;
  const fy1 = fy0 + FT, pinY = yIn + p.pinInset; // the fronts' back face; the plates' line (inset: behind the doors)
  const hw = (q) => add(Object.assign({ role: "hardware", material: "hardware", thin: "x", grain: "z" }, q));
  const cyl = (key, group, groupName, ax, a0, len, at, d, extra) => {
    const box = [0, 1, 2].flatMap((i) => [i === ax ? a0 : at[i] - d / 2]).concat([0, 1, 2].map((i) => (i === ax ? a0 + len : at[i] + d / 2)));
    return hw(Object.assign({ key, group, groupName, name: groupName, box, cyl: { ax, a0, len, at: at.slice(), d } }, extra || {}));
  };
  const boxPart = (key, group, groupName, box, extra) => hw(Object.assign({ key, group, groupName, name: groupName, box }, extra || {}));
  if (FT < p.cupDepth + 3) err("The front board is too thin for hinge cups (" + p.cupDepth + " mm deep)");
  const cupR = p.cupDiameter / 2, step = 32, origin = zi0 + p.pinMargin; // the shelf-pin line's holes: origin + 32 k
  const plateDepth = Math.min(p.plateHoleDepth, T - 3), plateHalf = 28;
  const plates = new Map();
  hinged.forEach(({ door, bay, side }, di) => {
    const b = door.box, z0 = b[2], z1 = b[5], h = z1 - z0, left = side === "left";
    const wall = left ? wallLeftOf(bay) : wallRightOf(bay), faceX = left ? wall.box[3] : wall.box[0], inward = left ? 1 : -1;
    const cx = left ? b[0] + p.cupEdge + cupR : b[3] - p.cupEdge - cupR;
    // how many: by the door's height; where: hingeEnd from each end and evenly between, moved to the pin line
    const nh = h <= 900 ? 2 : h <= 1600 ? 3 : h <= 2000 ? 4 : 5;
    const lo = Math.max(z0 + cupR + 10, zi0 + plateHalf), hi = Math.min(z1 - cupR - 10, ceil - plateHalf);
    const zs = [];
    for (let j = 0; j < nh; j++) {
      const target = z0 + p.hingeEnd + j * (h - 2 * p.hingeEnd) / (nh - 1);
      let zc = origin + step / 2 + step * Math.round((target - origin - step / 2) / step);
      while (zc < lo - 1e-6) zc += step;
      while (zc > hi + 1e-6) zc -= step;
      if (zc < lo - 1e-6 || zs.some((z) => Math.abs(z - zc) < 2 * cupR + 10)) err("The doors in bay " + (bay + 1) + " are too short for " + nh + " hinges");
      zs.push(zc);
    }
    // the pull on the opening edge: vertical, its top hole pullTop down from the door's top
    const px = left ? b[3] - p.pullEdge : b[0] + p.pullEdge, pz1 = z1 - p.pullTop, pz0 = pz1 - p.pullSpacing;
    if (Math.abs(px - cx) < cupR + p.dowelOffset + p.dowelDiameter + 10) err("The doors in bay " + (bay + 1) + " are too narrow for hinges and a pull");
    if (pz0 < z0 + 20) err("The doors in bay " + (bay + 1) + " are too short for their pull");
    const kind = p.frontStyle === "inset" ? "inset" : p.frontStyle === "half" || wall.role === "divider" ? "half" : "full";
    const hk = "hinge_" + door.key.slice(5) + "_";
    zs.forEach((zc, j) => {
      addHole(door, 1, fy1 - p.cupDepth, p.cupDepth + 0.5, [cx, 0, zc], p.cupDiameter);
      for (const dz of [-p.dowelSpacing / 2, p.dowelSpacing / 2]) addHole(door, 1, fy1 - p.dowelDepth, p.dowelDepth + 0.5, [cx + inward * p.dowelOffset, 0, zc + dz], p.dowelDiameter);
      for (const dz of [-step / 2, step / 2]) addHole(wall, 0, left ? faceX - plateDepth : faceX - 0.5, plateDepth + 0.5, [0, pinY, zc + dz], p.plateHoleDiameter);
      plates.set(wall, (plates.get(wall) || 0) + 1);
      // plain 3D hinge: the cup in its bore, an arm back to the wall, the plate on the wall
      cyl(hk + j + "_cup", "hinges", "Hinges", 1, fy1 - p.cupDepth + 0.5, p.cupDepth - 0.5, [cx, 0, zc], p.cupDiameter - 1, { hw: { full: "hingeFull", half: "hingeHalf", inset: "hingeInset" }[kind] });
      const ax0 = Math.min(faceX + inward * 8, cx + inward * 12), ax1 = Math.max(faceX + inward * 8, cx + inward * 12);
      boxPart(hk + j + "_arm", "hinges", "Hinges", [ax0, fy1, zc - 8, ax1, pinY + 9, zc + 8]);
      boxPart(hk + j + "_plate", "hinges", "Hinges", [Math.min(faceX, faceX + inward * 8), pinY - 9, zc - plateHalf, Math.max(faceX, faceX + inward * 8), pinY + 9, zc + plateHalf], { hw: "plate" });
    });
    door.notes.push(zs.length + " hinge cups {D:" + p.cupDiameter + "} x {L:" + p.cupDepth + "} deep, " + (kind === "inset" ? "inset" : kind + " overlay") + ", on the " + side,
      "pull holes {D:" + p.pullHoleDiameter + "} through, {L:" + p.pullSpacing + "} apart");
    door.hinges = { side, zs, cx, kind };
    pull(door, "pull_" + door.key.slice(5), [[px, pz0], [px, pz1]]);
  });
  for (const [w, c] of plates) w.notes.push(2 * c + " hinge-plate holes {D:" + p.plateHoleDiameter + "} x {L:" + plateDepth + "} deep, {L:" + pinY + "} from the front");
  // drawer fronts: a horizontal pull in the middle; two, at the quarters, on fronts wider than twoPullsOver
  for (const fr of drawerFronts) {
    const b = fr.box, w = b[3] - b[0], zc = (b[2] + b[5]) / 2, xs = w > p.twoPullsOver ? [b[0] + w / 4, b[0] + 3 * w / 4] : [(b[0] + b[3]) / 2];
    if (p.pullSpacing + 40 > w / xs.length || b[5] - b[2] < 30) err(fr.name + " is too small for its pull");
    xs.forEach((x, j) => pull(fr, "pull_" + fr.key.slice(13) + (xs.length > 1 ? "_" + (j + 1) : ""), [[x - p.pullSpacing / 2, zc], [x + p.pullSpacing / 2, zc]]));
    fr.notes.push(xs.length * 2 + " pull holes {D:" + p.pullHoleDiameter + "} through, {L:" + p.pullSpacing + "} apart");
  }
  // a bar pull between two hole centres [x, z]: holes through the front, two posts and a bar
  function pull(front, key, ends) {
    const y0 = fy0 - p.pullProjection;
    for (const [x, z] of ends) addHole(front, 1, fy0 - 0.5, FT + 1, [x, 0, z], p.pullHoleDiameter);
    ends.forEach(([x, z], j) => cyl(key + "_post" + j, "pulls", "Pulls", 1, y0, p.pullProjection, [x, 0, z], 10));
    const vertical = Math.abs(ends[0][0] - ends[1][0]) < 1e-6, ax = vertical ? 2 : 0, a = vertical ? 1 : 0;
    const s0 = Math.min(ends[0][a], ends[1][a]) - 15, s1 = Math.max(ends[0][a], ends[1][a]) + 15;
    cyl(key + "_bar", "pulls", "Pulls", ax, s0, s1 - s0, vertical ? [ends[0][0], y0 - 4, 0] : [0, y0 - 4, ends[0][1]], 12, { hw: "pull", line: [ends[0][0], ends[0][1], ends[1][0], ends[1][1]] });
  }
}

/** Length (along the grain), width and thickness of a part's board, mm. */
function wwBoardSize(q) {
  const b = q.box, size = { x: b[3] - b[0], y: b[4] - b[1], z: b[5] - b[2] };
  const other = ["x", "y", "z"].find((a) => a !== q.thin && a !== q.grain);
  const r = (v) => Math.round(v * 1000) / 1000; // 19.049999 and 19.05 are the same board
  return { length: r(size[q.grain]), width: r(size[other]), thickness: r(size[q.thin]) };
}

/** A length as text: inches with fractions to 1/32 (imperial) or mm. */
function wwFormat(mm, system) {
  if (system !== "imperial") return (Math.round(mm * 10) / 10).toString() + " mm";
  let n32 = Math.round(mm / 25.4 * 32);
  const neg = n32 < 0; n32 = Math.abs(n32);
  const whole = Math.floor(n32 / 32); let num = n32 % 32, den = 32;
  while (num && num % 2 === 0) { num /= 2; den /= 2; }
  const t = (whole ? String(whole) : (num ? "" : "0")) + (num ? (whole ? " " : "") + num + "/" + den : "") + '"';
  return (neg ? "-" : "") + t;
}

/** Notes carry {L:mm} / {D:mm} placeholders: fill them in the cut list's units. */
function wwNoteText(note, system) {
  return note.replace(/\{[LD]:([-0-9.e]+)\}/g, (_, v) => wwFormat(Number(v), system));
}

const WW_MATERIALS = { carcass: "Carcass", back: "Back", front: "Fronts", drawer: "Drawer box" };

/**
 * Cut list of several cabinets: rows grouped by material, thickness, length, width and part name.
 * cabinets: [{ name, params }]. system: how sizes are written.
 */
const WW_HARDWARE = { hingeFull: "Hinge, full overlay, 35 mm cup", hingeHalf: "Hinge, half overlay, 35 mm cup", hingeInset: "Hinge, inset, 35 mm cup", plate: "Hinge mounting plate" };
function wwCutList(cabinets, system) {
  const rows = [], groups = new Map(), hardware = [], hwMap = new Map();
  for (const c of cabinets) {
    const p = wwNormalize(c.params);
    const parts = wwParts(p);
    for (const q of parts) if (q.hw) {
      const item = q.hw === "pull" ? "Bar pull, {L:" + p.pullSpacing + "} centres" : q.hw === "slide" ? "Side-mount slide, full extension, {L:" + q.slide + "} (pair)" : WW_HARDWARE[q.hw];
      const k = c.name + "|" + item, h = hwMap.get(k);
      if (h) h.qty++; else { const row = { cabinet: c.name, item, qty: 1 }; hwMap.set(k, row); hardware.push(row); }
    }
    for (const q of parts) {
      if (q.role === "hardware") continue;
      const s = wwBoardSize(q);
      const notes = q.notes.map((t) => wwNoteText(t, system)).join("; ");
      const key = [c.name, wwListName(q), q.material, s.thickness.toFixed(2), s.length.toFixed(2), s.width.toFixed(2), notes].join("|");
      const g = groups.get(key);
      if (g) g.qty += 1;
      else {
        const row = { cabinet: c.name, part: wwListName(q), role: q.role, qty: 1, material: WW_MATERIALS[q.material] || "Carcass",
          length: s.length, width: s.width, thickness: s.thickness, notes };
        groups.set(key, row); rows.push(row);
      }
    }
  }
  // sheet estimate per material and thickness (area + 15 %, not a nesting)
  const sheet = WW_SYSTEMS[system === "metric" ? "metric" : "imperial"].sheet;
  const totals = new Map();
  for (const r of rows) {
    const k = r.material + " " + wwFormat(r.thickness, system);
    totals.set(k, (totals.get(k) || 0) + r.qty * r.length * r.width);
  }
  const sheets = [...totals].map(([k, a]) => ({ stock: k, area: a, sheets: Math.max(1, Math.ceil(a * 1.15 / (sheet[0] * sheet[1]))) }));
  for (const h of hardware) h.item = wwNoteText(h.item, system);
  return { rows, sheets, sheetSize: sheet, hardware };
}

/** CSV text of a cut list (sizes in the system's units). */
function wwCutListCsv(cl, system) {
  const q = (s) => '"' + String(s).replace(/"/g, '""') + '"';
  const out = [["Cabinet", "Part", "Qty", "Length (grain)", "Width", "Thickness", "Material", "Notes"].map(q).join(",")];
  for (const r of cl.rows) out.push([r.cabinet, r.part, r.qty, wwFormat(r.length, system), wwFormat(r.width, system), wwFormat(r.thickness, system), r.material, r.notes].map(q).join(","));
  out.push("");
  out.push([q("Stock"), q("Area"), q("Sheets (estimate, +15%)")].join(","));
  for (const s of cl.sheets) {
    const area = system === "imperial" ? (s.area / 92903.04).toFixed(1) + " sq ft" : (s.area / 1e6).toFixed(2) + " m2";
    out.push([q(s.stock), q(area), q(s.sheets + " x " + wwFormat(cl.sheetSize[0], system) + " x " + wwFormat(cl.sheetSize[1], system))].join(","));
  }
  if (cl.hardware && cl.hardware.length) {
    out.push("");
    out.push([q("Cabinet"), q("Hardware"), q("Qty")].join(","));
    for (const h of cl.hardware) out.push([q(h.cabinet), q(h.item), q(h.qty)].join(","));
  }
  return out.join("\r\n") + "\r\n";
}

// ---- 3D: a part as a PhysCAD build solid (a box less its cuts), placed by the cabinet's rotation and move.
function wwMul(a, b) { // 4x4, column order
  const r = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let rr = 0; rr < 4; rr++) for (let k = 0; k < 4; k++) r[c * 4 + rr] += a[k * 4 + rr] * b[c * 4 + k];
  return r;
}
function wwTranslate(x, y, z) { return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]; }
function wwPlacement(p) {
  const a = p.rotation * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}
const WW_COLORS = { carcass: "#d8b58a", back: "#bf9a6c", shelf: "#e2c39b", kick: "#9c7b55", front: "#ead2ab", drawer: "#c9a571", hardware: "#8f969c" };

/** A cylinder's placement: its local z along world axis ax, starting at a0, centred on at's other coordinates. */
function wwAlong(ax, a0, at) {
  if (ax === 0) return [0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, a0, at[1], at[2], 1];
  if (ax === 1) return [0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, at[0], a0, at[2], 1];
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, at[0], at[1], a0, 1];
}
function wwSolid(q, place, move) {
  if (q.cyl) return { op: "cylinder", r: q.cyl.d / 2, h: q.cyl.len, matrix: wwMul(place, wwAlong(q.cyl.ax, q.cyl.a0, q.cyl.at)), move };
  const leafBox = (b) => ({ op: "box", size: [b[3] - b[0], b[4] - b[1], b[5] - b[2]], matrix: wwMul(place, wwTranslate(b[0], b[1], b[2])), move });
  const base = leafBox(q.box);
  if (!q.cuts.length) return base;
  const tools = q.cuts.map((c) => {
    if (c.box) return leafBox(c.box);
    const h = c.hole;
    return { op: "cylinder", r: h.d / 2, h: h.len, matrix: wwMul(place, wwAlong(h.ax, h.a0, h.at)), move };
  });
  return { op: "cut", solids: [base].concat(tools) };
}

function wwBodies(params) {
  const p = wwNormalize(params);
  const place = wwPlacement(p), move = [p.x, p.y, p.z];
  const out = [], groups = new Map();
  for (const q of wwParts(p)) {
    const solid = wwSolid(q, place, move);
    if (!q.group) { out.push({ id: q.key, name: q.name, color: WW_COLORS[q.role] || WW_COLORS[q.material], solid }); continue; }
    let g = groups.get(q.group);
    if (!g) { g = { id: q.group, name: q.groupName, color: WW_COLORS[q.role] || WW_COLORS.drawer, solid: { op: "union", solids: [] } }; groups.set(q.group, g); out.push(g); }
    g.solid.solids.push(solid);
  }
  return out;
}

/** A part's name in the cut list: numbers and left/right dropped so like boards share a row. */
function wwListName(q) {
  if (q.role === "side") return "Side";
  return q.name.replace(/ [0-9.]+$/, "").trim();
}

// ---- DXF for CNC: each board flat, grain along X, its most-machined face up.
// Layers: OUTLINE (cut through), POCKET_<depth> (dados, rabbets, grooves), DRILL_<dia>_<depth> or _THRU (holes);
// machining on the other face goes on the same layers ending _B, drawn as seen from the top face.

/** Closed outlines (each a list of [x, y]) of the cells of a grid where inside(cx, cy) is true. */
function wwLoops(xs, ys, inside) {
  // grid lines closer than 1e-6 mm are one line (else a sliver cell's corners look straight and its loop is lost)
  const one = (a) => [...new Set(a.map((v) => Math.round(v * 1e6) / 1e6 + 0))].sort((p, q) => p - q);
  xs = one(xs); ys = one(ys);
  const k6 = (v) => (Math.abs(v) < 5e-7 ? 0 : v).toFixed(6);   // -0.0000001 is 0
  const key = (x, y) => k6(x) + "," + k6(y);
  const next = new Map();               // boundary edges, counter-clockwise around the filled cells
  const edge = (a, b) => { const k = key(a[0], a[1]); if (!next.has(k)) next.set(k, []); next.get(k).push(b); };
  const nx = xs.length - 1, ny = ys.length - 1;
  const fill = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && inside((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    if (!fill(i, j)) continue;
    const x0 = xs[i], x1 = xs[i + 1], y0 = ys[j], y1 = ys[j + 1];
    if (!fill(i, j - 1)) edge([x0, y0], [x1, y0]);
    if (!fill(i + 1, j)) edge([x1, y0], [x1, y1]);
    if (!fill(i, j + 1)) edge([x1, y1], [x0, y1]);
    if (!fill(i - 1, j)) edge([x0, y1], [x0, y0]);
  }
  const loops = [];
  for (const [k0, outs] of next) {
    while (outs.length) {
      const start = k0.split(",").map(Number), pts = [start];
      let p = outs.pop();
      while (key(p[0], p[1]) !== k0) {
        pts.push(p);
        const o = next.get(key(p[0], p[1]));
        if (!o || !o.length) break;
        p = o.pop();
      }
      // drop the points in the middle of straight runs
      const out = pts.filter((q, i) => {
        const a = pts[(i + pts.length - 1) % pts.length], c = pts[(i + 1) % pts.length];
        return Math.abs((q[0] - a[0]) * (c[1] - q[1]) - (q[1] - a[1]) * (c[0] - q[0])) > 1e-9;
      });
      if (out.length >= 3) loops.push(out);
    }
  }
  return loops;
}

/**
 * A board laid flat for machining: its size (u along the grain, v across), the outline, pockets and holes,
 * each pocket and hole with its depth and the face it's cut from ("A" up, "B" the other).
 */
function wwFlat(q) {
  const A = { x: 0, y: 1, z: 2 }, t = A[q.thin], g = A[q.grain] !== t ? A[q.grain] : [0, 1, 2].find((k) => k !== t);
  const o = [0, 1, 2].find((k) => k !== t && k !== g), b = q.box, e = 1e-6;
  const r3 = (v) => Math.round(v * 1e6) / 1e6; // 19.049999999999955 and 19.05 are the same board
  const T = r3(b[t + 3] - b[t]), Lu = r3(b[g + 3] - b[g]), Lv = r3(b[o + 3] - b[o]);
  const through = [], cuts = []; // cuts: { rect:[u0,v0,u1,v1] | hole:{u,v,d}, depth, side: "lo"|"hi" }
  for (const c of q.cuts) {
    if (c.box) {
      const k = c.box;
      const u0 = Math.max(k[g], b[g]) - b[g], u1 = Math.min(k[g + 3], b[g + 3]) - b[g];
      const v0 = Math.max(k[o], b[o]) - b[o], v1 = Math.min(k[o + 3], b[o + 3]) - b[o];
      const t0 = Math.max(k[t], b[t]), t1 = Math.min(k[t + 3], b[t + 3]);
      if (!(u1 - u0 > e && v1 - v0 > e && t1 - t0 > e)) continue;
      const rect = [r3(u0), r3(v0), r3(u1), r3(v1)];
      if (t0 <= b[t] + e && t1 >= b[t + 3] - e) through.push(rect);
      else if (t0 <= b[t] + e) cuts.push({ rect, depth: r3(t1 - b[t]), side: "lo" });
      else if (t1 >= b[t + 3] - e) cuts.push({ rect, depth: r3(b[t + 3] - t0), side: "hi" });
    } else if (c.hole) { // holes into a face (along the thin axis)
      const h = c.hole;
      if (h.ax !== t) continue;
      const t0 = Math.max(h.a0, b[t]), t1 = Math.min(h.a0 + h.len, b[t + 3]);
      if (!(t1 - t0 > e)) continue;
      const hole = { u: r3(h.at[g] - b[g]), v: r3(h.at[o] - b[o]), d: h.d };
      if (t0 <= b[t] + e && t1 >= b[t + 3] - e) cuts.push({ hole, depth: T, side: "lo", thru: true });
      else cuts.push({ hole, depth: r3(t0 <= b[t] + e ? t1 - b[t] : b[t + 3] - t0), side: t0 <= b[t] + e ? "lo" : "hi" });
    }
  }
  // face A: the side with the most machining (by area); through holes count for neither
  const area = (s) => cuts.filter((c) => c.side === s && !c.thru).reduce((a, c) => a + (c.rect ? (c.rect[2] - c.rect[0]) * (c.rect[3] - c.rect[1]) : Math.PI * c.hole.d * c.hole.d / 4), 0);
  const top = area("lo") > area("hi") + e ? "lo" : "hi";
  // seen from face A: mirror v when (grain, across) don't turn toward A by the right-hand rule
  const cyc = (g + 1) % 3 === o ? 1 : -1, mirror = (top === "hi" ? cyc : -cyc) < 0;
  const V = (v) => r3(mirror ? Lv - v : v);
  const flipRect = (r) => [r[0], Math.min(V(r[1]), V(r[3])), r[2], Math.max(V(r[1]), V(r[3]))];
  return {
    length: Lu, width: Lv, thickness: T, through: through.map(flipRect),
    cuts: cuts.map((c) => Object.assign({}, c, { face: c.thru || c.side === top ? "A" : "B", rect: c.rect && flipRect(c.rect), hole: c.hole && Object.assign({}, c.hole, { v: V(c.hole.v) }) })),
  };
}

/** A number for a layer name or a file: mm to 2 places, or inches to 4. */
function wwDxfNum(mm, system) {
  const v = system === "imperial" ? mm / 25.4 : mm;
  return String(Math.round(v * (system === "imperial" ? 10000 : 100)) / (system === "imperial" ? 10000 : 100)) + (system === "imperial" ? "in" : "mm");
}

/** The layers of a flat board, { name: { loops: [[x, y]...] , circles: [{x, y, r}] } }, in mm. */
function wwDxfLayers(f, system) {
  const layers = {};
  const layer = (n) => (layers[n] = layers[n] || { loops: [], circles: [] });
  const grid = (rects, extra) => {
    const xs = new Set([0, f.length]), ys = new Set([0, f.width]);
    for (const r of rects.concat(extra || [])) { xs.add(r[0]); xs.add(r[2]); ys.add(r[1]); ys.add(r[3]); }
    return [[...xs].sort((a, b) => a - b), [...ys].sort((a, b) => a - b)];
  };
  const inR = (r, x, y) => x > r[0] && x < r[2] && y > r[1] && y < r[3];
  {
    const [xs, ys] = grid(f.through);
    layer("OUTLINE").loops.push(...wwLoops(xs, ys, (x, y) => !f.through.some((r) => inR(r, x, y))));
  }
  const pockets = new Map();
  for (const c of f.cuts) {
    if (c.rect) {
      const n = "POCKET_" + wwDxfNum(c.depth, system) + (c.face === "B" ? "_B" : "");
      if (!pockets.has(n)) pockets.set(n, []);
      pockets.get(n).push(c.rect);
    } else {
      const n = "DRILL_D" + wwDxfNum(c.hole.d, system) + "_" + (c.thru ? "THRU" : wwDxfNum(c.depth, system)) + (c.face === "B" ? "_B" : "");
      layer(n).circles.push({ x: c.hole.u, y: c.hole.v, r: c.hole.d / 2 });
    }
  }
  for (const [n, rects] of pockets) {
    const [xs, ys] = grid(rects);
    // only the board's own area: a pocket runs off the board's edge where the outline is
    layer(n).loops.push(...wwLoops(xs, ys, (x, y) => rects.some((r) => inR(r, x, y)) && !f.through.some((r) => inR(r, x, y))));
  }
  return layers;
}

/** DXF (R12, the widest read) text of a board's layers, in the system's units. */
function wwDxfText(layers, system) {
  const s = system === "imperial" ? 1 / 25.4 : 1, n = (v) => String(Math.round(v * s * 1e6) / 1e6);
  const out = [];
  const w = (code, v) => out.push(String(code), String(v));
  const names = Object.keys(layers).sort((a, b) => (a === "OUTLINE" ? -1 : b === "OUTLINE" ? 1 : a < b ? -1 : 1));
  w(0, "SECTION"); w(2, "HEADER"); w(9, "$ACADVER"); w(1, "AC1009"); w(9, "$INSUNITS"); w(70, system === "imperial" ? 1 : 4); w(0, "ENDSEC");
  w(0, "SECTION"); w(2, "TABLES"); w(0, "TABLE"); w(2, "LAYER"); w(70, names.length);
  names.forEach((nm, i) => { w(0, "LAYER"); w(2, nm); w(70, 0); w(62, nm === "OUTLINE" ? 7 : nm.startsWith("POCKET") ? 1 + (i % 5) : 5); w(6, "CONTINUOUS"); });
  w(0, "ENDTAB"); w(0, "ENDSEC");
  w(0, "SECTION"); w(2, "ENTITIES");
  for (const nm of names) {
    for (const loop of layers[nm].loops) {
      w(0, "POLYLINE"); w(8, nm); w(66, 1); w(10, 0); w(20, 0); w(30, 0); w(70, 1);
      for (const p of loop) { w(0, "VERTEX"); w(8, nm); w(10, n(p[0])); w(20, n(p[1])); w(30, 0); }
      w(0, "SEQEND"); w(8, nm);
    }
    for (const c of layers[nm].circles) { w(0, "CIRCLE"); w(8, nm); w(10, n(c.x)); w(20, n(c.y)); w(30, 0); w(40, n(c.r)); }
  }
  w(0, "ENDSEC"); w(0, "EOF");
  return out.join("\r\n") + "\r\n";
}

/** The same board turned half a turn on the bench (same face up, grain still along X). */
function wwTurn(f) {
  const n = (v) => Math.round(v * 1e6) / 1e6;
  const R = (r) => [n(f.length - r[2]), n(f.width - r[3]), n(f.length - r[0]), n(f.width - r[1])];
  return Object.assign({}, f, {
    through: f.through.map(R),
    cuts: f.cuts.map((c) => Object.assign({}, c, { rect: c.rect && R(c.rect), hole: c.hole && Object.assign({}, c.hole, { u: n(f.length - c.hole.u), v: n(f.width - c.hole.v) }) })),
  });
}

/** A name safe for a file or folder. */
function wwFileName(s) { return String(s).replace(/[<>:"/\\|?*\x00-\x1f]/g, "-").replace(/\s+/g, " ").trim(); }

/**
 * The DXF files of several cabinets ([{ name, params }]): one per distinct board (identical boards share
 * one, its count in the name), in a folder per material and thickness. Returns [{ folder, name, qty, text, boards }].
 */
function wwDxfFiles(cabinets, system) {
  const files = [], used = new Set(); // names taken, across all the cabinets
  for (const c of cabinets) {
    const groups = new Map();
    for (const q of wwParts(wwNormalize(c.params))) {
      if (q.role === "hardware") continue;
      // of the two ways round, the one whose file sorts first: mirror-image boards (left and right) then match
      const f0 = wwFlat(q), t0 = wwDxfText(wwDxfLayers(f0, system), system), f1 = wwTurn(f0), t1 = wwDxfText(wwDxfLayers(f1, system), system);
      const [f, text] = t1 < t0 ? [f1, t1] : [f0, t0];
      const folder = wwFileName((WW_MATERIALS[q.material] || "Carcass") + " " + wwFormat(f.thickness, system).replace(/"/g, "in").replace(/\//g, "-").replace(/ mm$/, "mm"));
      const k = folder + "|" + wwListName(q) + "|" + text;
      if (!groups.has(k)) groups.set(k, { folder, list: wwListName(q), names: [], qty: 0, text, size: f });
      groups.get(k).qty++; groups.get(k).names.push(q.name);
    }
    const byList = new Map();
    for (const gr of groups.values()) byList.set(gr.folder + "|" + gr.list, (byList.get(gr.folder + "|" + gr.list) || 0) + 1);
    for (const gr of groups.values()) {
      // the list name when it's the only file of that name; else the boards' own numbers ("Drawer front 2.1+2.2")
      let label = gr.list;
      if (byList.get(gr.folder + "|" + gr.list) > 1) {
        const names = [...new Set(gr.names)];
        const tails = names.every((s) => s.startsWith(gr.list + " ")) ? names.map((s) => s.slice(gr.list.length + 1)) : null;
        label = tails ? gr.list + " " + (tails.length <= 4 ? tails.join("+") : tails[0] + "-" + tails[tails.length - 1])
          : names.length <= 2 ? names.join(" + ") : names[0];
      }
      let base = wwFileName(c.name + " - " + label + (gr.qty > 1 ? " x" + gr.qty : ""));
      let name = base + ".dxf";
      for (let k = 2; used.has(gr.folder + "/" + name); k++) name = base + " (" + k + ").dxf";
      used.add(gr.folder + "/" + name);
      files.push({ folder: gr.folder, name, qty: gr.qty, text: gr.text, length: gr.size.length, width: gr.size.width, thickness: gr.size.thickness });
    }
  }
  return files;
}
