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
    sheet: [2438.4, 1219.2],
  },
  // Metric: 18 mm carcass, 6 mm back, 870 mm with a 100 mm plinth, 2440 x 1220 sheets.
  metric: {
    width: 600, height: 870, depth: 600, thickness: 18, backThickness: 6, dadoDepth: 6,
    toeKickHeight: 100, toeKickSetback: 75, railDepth: 100, shelfSetback: 6, shelfClearance: 1,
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
  x: 0, y: 0, z: 0, rotation: 0,
};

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
    else if (typeof d[k] === "number") o[k] = Number.isFinite(Number(v)) ? Number(v) : d[k];
    else if (typeof d[k] === "boolean") o[k] = v === true || v === "true" || v === 1;
    else o[k] = String(v);
  }
  for (const k of Object.keys(WW_CHOICES)) if (!WW_CHOICES[k].includes(o[k])) o[k] = d[k];
  o.system = system;
  o.dividers = Math.max(0, Math.min(20, Math.round(o.dividers)));
  o.shelves = Math.max(0, Math.min(20, Math.round(o.shelves)));
  for (const k of ["toeKickHeight", "toeKickSetback", "shelfSetback", "shelfClearance"]) o[k] = Math.max(0, o[k]);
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
  const bottomPart = parts.find((q) => q.key === "bottom"), topPart = parts.find((q) => q.key === "top");
  for (let k = 1; k <= n; k++) {
    const x0 = xi0 + k * bw + (k - 1) * T;
    const za = zi0 - (dado ? dd : 0), zz = topPart && dado ? zi1 + dd : zi1;
    const dv = add({ key: "div_" + k, name: "Divider " + k, role: "divider", material: "carcass", box: [x0, 0, za, x0 + T, Dc, zz], thin: "x", grain: "z",
      notes: dado ? ["in dados {L:" + dd + "} deep in the bottom" + (topPart ? " and top" : "")] : [] });
    divs.push(dv);
    if (dado) {
      bottomPart.cuts.push({ box: [x0, -1, zi0 - dd, x0 + T, Dc + 1, zi0 + 1] });
      if (topPart) topPart.cuts.push({ box: [x0, -1, zi1 - 1, x0 + T, Dc + 1, zi1 + dd] });
    }
  }
  // the wall on each side of bay i: a side or a divider
  const wallLeftOf = (i) => (i === 0 ? left : divs[i - 1]);
  const wallRightOf = (i) => (i === n ? right : divs[i]);

  // shelves, evenly spaced in each bay
  const s = p.shelves, Hi = zi1 - zi0, gap = (Hi - s * T) / (s + 1);
  if (s > 0 && !(gap > T)) err("Too many shelves for this height");
  const fixed = p.shelfType === "fixed";
  for (let i = 0; i < bays.length; i++) {
    const [b0, b1] = bays[i];
    for (let j = 1; j <= s; j++) {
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
  if (s > 0 && fixed && dado) {
    for (const w of [left, right]) w.notes.push(s + " shelf dado" + (s > 1 ? "s" : "") + " {L:" + dd + "} deep");
    for (const dv of divs) dv.notes.push(s + " shelf dado" + (s > 1 ? "s" : "") + " {L:" + dd + "} deep on each face");
  }
  // shelf-pin holes for adjustable shelves: two rows on the walls facing each bay (dividers drilled through)
  if (s > 0 && !fixed && p.shelfPins) {
    const pd = Math.min(p.pinDepth, T - 3), r = p.pinDiameter / 2;
    const zs = []; for (let z = zi0 + p.pinMargin; z <= zi1 - p.pinMargin + 1e-6; z += p.pinSpacing) zs.push(z);
    const ys = [p.pinInset, Dc - p.pinInset].filter((y) => y > r + 1 && y < Dc - r - 1);
    const drill = (w, x0, len, depthText) => {
      for (const z of zs) for (const y of ys) w.cuts.push({ hole: { x0, y, z, len, d: p.pinDiameter } });
      w.notes.push(zs.length * ys.length + " shelf-pin holes {D:" + p.pinDiameter + "} " + depthText + ", every {L:" + p.pinSpacing + "}");
    };
    if (pd > 0 && zs.length && ys.length) {
      drill(left, T - pd, pd + 0.5, "x {L:" + pd + "} deep"); drill(right, W - T - 0.5, pd + 0.5, "x {L:" + pd + "} deep");
      for (const dv of divs) drill(dv, dv.box[0] - 0.5, T + 1, "through (both faces)");
    }
  }
  if (parts.length > 100) err("That makes " + parts.length + " boards; one cabinet can have 100 at most (fewer shelves or dividers)");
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
        const row = { cabinet: c.name, part: wwListName(q), role: q.role, qty: 1, material: q.material === "back" ? "Back" : "Carcass",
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
const WW_COLORS = { carcass: "#d8b58a", back: "#bf9a6c", shelf: "#e2c39b", kick: "#9c7b55" };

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
  return wwParts(p).map((q) => ({ id: q.key, name: q.name, color: WW_COLORS[q.role] || WW_COLORS[q.material], solid: wwSolid(q, place, move) }));
}

/** A part's name in the cut list: numbers and left/right dropped so like boards share a row. */
function wwListName(q) {
  if (q.role === "side") return "Side";
  return q.name.replace(/ [0-9.]+$/, "").trim();
}
