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
    sheet: [2438.4, 1219.2],
  },
  // Metric: 18 mm carcass, 6 mm back, 870 mm with a 100 mm plinth, 2440 x 1220 sheets.
  metric: {
    width: 600, height: 870, depth: 600, thickness: 18, backThickness: 6, dadoDepth: 6,
    toeKickHeight: 100, toeKickSetback: 75, railDepth: 100, shelfSetback: 6, shelfClearance: 1,
    frontThickness: 18, reveal: 3, topDrawerHeight: 150,
    boxThickness: 12, boxBottom: 6, boxGrooveUp: 6, slideClearance: 12.5, drawerGap: 12, boxStep: 1,
    slides: [250, 300, 350, 400, 450, 500, 550, 600, 650],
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
  topDrawerAcross: false, // one drawer across the top of every bay, on a fixed drawer shelf; the bays' fronts go under it
  fronts: [],            // one per bay: { type: none | doors | drawers | drawerDoors, doors: 0 (auto) | 1 | 2, drawers: 1..8 }
  x: 0, y: 0, z: 0, rotation: 0,
};
const WW_FRONT_TYPES = ["none", "doors", "drawers", "drawerDoors"];
const WW_TWO_DOORS_OVER = 620; // a bay's fronts wider than this get two doors (auto)

const WW_CHOICES = { system: ["imperial", "metric"], back: ["inset", "overlay", "none"], joinery: ["butt", "dado"],
  top: ["full", "rails", "none"], shelfType: ["adjustable", "fixed"] };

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
  const fz0 = zb + r / 2, fz1 = H - r / 2;            // fronts' outer edges, bottom and top
  // a drawer across every bay: a fixed drawer shelf under it (centred on the reveal), and the bays below that
  const across = !!p.topDrawerAcross;
  const th = across ? Math.min(p.topDrawerHeight, (fz1 - fz0) / 2) : 0;
  const zr = fz1 - th - r / 2;                         // the drawer shelf's centre
  const bayTop = across ? zr - r / 2 : fz1;            // bays' fronts reach up to here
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

  // ---- fronts (full overlay) and drawer boxes, bay by bay; they decide where each bay's shelves may go
  const midOf = (dv) => (dv.box[0] + dv.box[3]) / 2;
  const shelfTop = [];                                // per bay: highest z a shelf may reach (null: no shelves)
  const bt = p.boxThickness, bb = p.boxBottom, gu = p.boxGrooveUp, gd = bt / 2;
  const slide = [...p.slides].reverse().find((L) => L <= Dc - 12);
  const floorTo = (v) => Math.floor(v / p.boxStep + 1e-9) * p.boxStep;
  if (FT <= 0 && (across || p.fronts.some((f) => f.type !== "none"))) err("The front thickness must be more than 0");
  // a drawer: its front [fx0, fx1] x [z0, z1], and a box on side-mount slides between x0 and x1, inside [lo, hi]
  const drawer = (o) => {
    const { id, nm, fx0, fx1, z0, z1, x0, x1, lo, hi, where } = o;
    add({ key: "drawer_front_" + id, name: "Drawer front " + nm, role: "drawerFront", material: "front",
      box: [fx0, -FT, z0, fx1, 0, z1], thin: "y", grain: "x", notes: ["full overlay"] });
    const zb0 = Math.max(z0, lo) + p.drawerGap, h = floorTo(Math.min(z1, hi) - p.drawerGap - zb0);
    if (!slide) err("The cabinet is too shallow for drawer slides (shortest " + Math.round(p.slides[0]) + " mm)");
    if (!(h >= 50)) err("Drawer " + nm + " is too short for a drawer box (fewer drawers or a taller top drawer)");
    if (!(x1 - x0 > 2 * bt + 50)) err(where + " is too narrow for a drawer box");
    const L = slide, grp = "drawer_" + id, gname = "Drawer box " + nm;
    const groove = [zb0 + gu, zb0 + gu + bb];
    const gnote = "groove {L:" + bb + "} x {L:" + gd + "} deep, {L:" + gu + "} up, for the bottom";
    add({ key: grp + "_side_l", group: grp, groupName: gname, name: "Drawer box side " + nm, role: "boxSide", material: "drawer",
      box: [x0, 0, zb0, x0 + bt, L, zb0 + h], thin: "x", grain: "y", notes: [gnote, "for {L:" + L + "} slides"],
      cuts: [{ box: [x0 + bt - gd, -1, groove[0], x0 + bt + 1, L + 1, groove[1]] }] });
    add({ key: grp + "_side_r", group: grp, groupName: gname, name: "Drawer box side " + nm, role: "boxSide", material: "drawer",
      box: [x1 - bt, 0, zb0, x1, L, zb0 + h], thin: "x", grain: "y", notes: [gnote, "for {L:" + L + "} slides"],
      cuts: [{ box: [x1 - bt - 1, -1, groove[0], x1 - bt + gd, L + 1, groove[1]] }] });
    add({ key: grp + "_front", group: grp, groupName: gname, name: "Drawer box front " + nm, role: "boxEnd", material: "drawer",
      box: [x0 + bt, 0, zb0, x1 - bt, bt, zb0 + h], thin: "y", grain: "x", notes: [gnote],
      cuts: [{ box: [x0, bt - gd, groove[0], x1, bt + 1, groove[1]] }] });
    add({ key: grp + "_back", group: grp, groupName: gname, name: "Drawer box back " + nm, role: "boxEnd", material: "drawer",
      box: [x0 + bt, L - bt, zb0, x1 - bt, L, zb0 + h], thin: "y", grain: "x", notes: [gnote],
      cuts: [{ box: [x0, L - bt - 1, groove[0], x1, L - bt + gd, groove[1]] }] });
    add({ key: grp + "_bottom", group: grp, groupName: gname, name: "Drawer bottom " + nm, role: "boxBottom", material: "back",
      box: [x0 + bt - gd, bt - gd, groove[0], x1 - bt + gd, L - bt + gd, groove[1]], thin: "z", grain: "y", notes: ["in grooves"] });
    return zb0;
  };
  if (across) {
    drawer({ id: "top", nm: "(top)", fx0: r / 2, fx1: W - r / 2, z0: fz1 - th, z1: fz1,
      x0: xi0 + p.slideClearance, x1: xi1 - p.slideClearance, lo: zr + T / 2, hi: zi1, where: "The cabinet" });
  }
  for (let i = 0; i < bays.length; i++) {
    const f = p.fronts[i], [b0, b1] = bays[i], tag = bays.length > 1 ? (i + 1) + "." : "";
    const fx0 = (i === 0 ? 0 : midOf(divs[i - 1])) + r / 2, fx1 = (i === n ? W : midOf(divs[i])) - r / 2;
    shelfTop.push(ceil);
    if (f.type === "none") continue;
    const doorsIn = (z0, z1) => {
      const nd = f.doors || (fx1 - fx0 > WW_TWO_DOORS_OVER ? 2 : 1), dw = (fx1 - fx0 - (nd - 1) * r) / nd;
      if (!(dw > 50 && z1 - z0 > 50)) err("The doors in bay " + (i + 1) + " would be too small");
      for (let k = 0; k < nd; k++) {
        const x0 = fx0 + k * (dw + r);
        add({ key: "door_" + (i + 1) + "_" + (k + 1), name: "Door " + tag + (k + 1), role: "door", material: "front",
          box: [x0, -FT, z0, x0 + dw, 0, z1], thin: "y", grain: "z", notes: ["full overlay"] });
      }
    };
    const bayDrawer = (j, z0, z1) => drawer({ id: (i + 1) + "_" + j, nm: tag + j, fx0, fx1, z0, z1,
      x0: b0 + p.slideClearance, x1: b1 - p.slideClearance, lo: zi0, hi: ceil, where: "Bay " + (i + 1) });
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
      const ys = Math.min(p.shelfSetback, Dc / 2);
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
    const ys = [p.pinInset, Dc - p.pinInset].filter((y) => y > pr + 1 && y < Dc - pr - 1);
    const drill = (w, x0, len, depthText, top) => {
      const zs = []; for (let z = zi0 + p.pinMargin; z <= top - p.pinMargin + 1e-6; z += p.pinSpacing) zs.push(z);
      if (!zs.length || !ys.length) return;
      for (const z of zs) for (const y of ys) w.cuts.push({ hole: { x0, y, z, len, d: p.pinDiameter } });
      w.notes.push(zs.length * ys.length + " shelf-pin holes {D:" + p.pinDiameter + "} " + depthText + ", every {L:" + p.pinSpacing + "}");
    };
    const topFor = (i) => (i >= 0 && i < bays.length && shelfCount[i] > 0 ? shelfTop[i] : -Infinity);
    if (pd > 0) {
      if (topFor(0) > zi0) drill(left, T - pd, pd + 0.5, "x {L:" + pd + "} deep", topFor(0));
      if (topFor(n) > zi0) drill(right, W - T - 0.5, pd + 0.5, "x {L:" + pd + "} deep", topFor(n));
      divs.forEach((dv, k) => { const top = Math.max(topFor(k), topFor(k + 1)); if (top > zi0) drill(dv, dv.box[0] - 0.5, T + 1, "through (both faces)", top); });
    }
  }
  const bodyCount = parts.filter((q) => !q.group).length + new Set(parts.filter((q) => q.group).map((q) => q.group)).size;
  if (bodyCount > 100) err("That makes " + bodyCount + " bodies; one cabinet can have 100 at most (fewer shelves, drawers or dividers)");
  return parts;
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
function wwCutList(cabinets, system) {
  const rows = [], groups = new Map();
  for (const c of cabinets) {
    const p = wwNormalize(c.params);
    for (const q of wwParts(p)) {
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
  return { rows, sheets, sheetSize: sheet };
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
const WW_COLORS = { carcass: "#d8b58a", back: "#bf9a6c", shelf: "#e2c39b", kick: "#9c7b55", front: "#ead2ab", drawer: "#c9a571" };

function wwSolid(q, place, move) {
  const leafBox = (b) => ({ op: "box", size: [b[3] - b[0], b[4] - b[1], b[5] - b[2]], matrix: wwMul(place, wwTranslate(b[0], b[1], b[2])), move });
  const base = leafBox(q.box);
  if (!q.cuts.length) return base;
  const tools = q.cuts.map((c) => {
    if (c.box) return leafBox(c.box);
    const h = c.hole; // a cylinder along +x: local z -> world x, local x -> y, local y -> z
    const m = [0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, h.x0, h.y, h.z, 1];
    return { op: "cylinder", r: h.d / 2, h: h.len, matrix: wwMul(place, m), move };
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
    if (!g) { g = { id: q.group, name: q.groupName, color: WW_COLORS.drawer, solid: { op: "union", solids: [] } }; groups.set(q.group, g); out.push(g); }
    g.solid.solids.push(solid);
  }
  return out;
}

/** A part's name in the cut list: numbers and left/right dropped so like boards share a row. */
function wwListName(q) {
  if (q.role === "side") return "Side";
  return q.name.replace(/ [0-9.]+$/, "").trim();
}
