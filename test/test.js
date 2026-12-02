// node test/test.js : checks the cabinet core (no PhysCAD needed)
const fs = require("fs"), path = require("path"), vm = require("vm");
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "build-cabinet.js"), "utf8") + ";this.build=build;this.wwParts=wwParts;this.wwNormalize=wwNormalize;this.wwCutList=wwCutList;this.wwCutListCsv=wwCutListCsv;this.wwFormat=wwFormat;this.wwDxfFiles=wwDxfFiles;this.wwLoops=wwLoops;", ctx);
const r0 = (c) => ctx.build(c, {}).bodies;
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } };

const inside = (q, x, y, z) => {
  const b = q.box; if (!(x > b[0] && x < b[3] && y > b[1] && y < b[4] && z > b[2] && z < b[5])) return false;
  for (const c of q.cuts) {
    if (c.box) { const k = c.box; if (x > k[0] && x < k[3] && y > k[1] && y < k[4] && z > k[2] && z < k[5]) return false; }
    else {
      const h = c.hole, a = [x, y, z], [i, j] = [0, 1, 2].filter((k) => k !== h.ax);
      if (a[h.ax] > h.a0 && a[h.ax] < h.a0 + h.len && (a[i] - h.at[i]) ** 2 + (a[j] - h.at[j]) ** 2 < (h.d / 2) ** 2) return false;
    }
  }
  return true;
};
function overlaps(parts) {
  const bad = [];
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    const a = parts[i].box, b = parts[j].box;
    const lo = [0, 1, 2].map((k) => Math.max(a[k], b[k])), hi = [0, 1, 2].map((k) => Math.min(a[k + 3], b[k + 3]));
    if (!(hi[0] - lo[0] > 0.01 && hi[1] - lo[1] > 0.01 && hi[2] - lo[2] > 0.01)) continue;
    const N = 12; let n = 0;
    for (let u = 0; u < N; u++) for (let v = 0; v < N; v++) for (let w = 0; w < N; w++) {
      const x = lo[0] + (u + 0.5) / N * (hi[0] - lo[0]), y = lo[1] + (v + 0.5) / N * (hi[1] - lo[1]), z = lo[2] + (w + 0.5) / N * (hi[2] - lo[2]);
      if (inside(parts[i], x, y, z) && inside(parts[j], x, y, z)) n++;
    }
    if (n) bad.push(parts[i].key + " x " + parts[j].key + " (" + n + ")");
  }
  return bad;
}

// rules every layout must keep; returns what broke
function layoutRules(p, parts) {
  const bad = [], e = 1e-6, W = p.width, H = p.height, T = p.thickness, r = p.reveal;
  const zb = p.toeKickHeight, zi0 = zb + T, zi1 = p.top === "none" ? H : H - T, Dc = p.back === "none" ? p.depth : p.depth - p.backThickness;
  const fronts = parts.filter((q) => q.role === "door" || q.role === "drawerFront");
  const inset = p.frontStyle === "inset", FT = p.frontThickness, fy0 = inset ? 0 : -FT;
  // overlay: inside the cabinet's outline less half a reveal (full) or half a side and half a reveal (half) at the
  // sides, half a reveal top and bottom, on its face. Inset: in the openings, a reveal from the carcass, flush with the front
  const ex = inset ? T + r : p.frontStyle === "half" ? T / 2 + r / 2 : r / 2, z0 = inset ? zi0 + r : zb + r / 2, z1 = inset ? zi1 - r : H - r / 2;
  for (const q of fronts) {
    const b = q.box;
    if (b[0] < ex - e || b[3] > W - ex + e || b[2] < z0 - e || b[5] > z1 + e) bad.push(q.key + " outside the front outline");
    if (Math.abs(b[1] - fy0) > e || Math.abs(b[4] - fy0 - FT) > e) bad.push(q.key + " not on the cabinet's face");
  }
  // touching the outline where nothing else is: the fronts reach the outline's edges
  if (fronts.length) {
    const lo = [0, 2].map((k) => Math.min(...fronts.map((q) => q.box[k]))), hi = [3, 5].map((k) => Math.max(...fronts.map((q) => q.box[k])));
    if (Math.abs(lo[0] - ex) > e || Math.abs(hi[0] - (W - ex)) > e || Math.abs(hi[1] - z1) > e) bad.push("fronts don't reach the outline");
    if (parts.some((q) => q.role === "door" || (q.role === "drawerFront" && q.box[2] < (zi0 + zi1) / 2)) && Math.abs(lo[1] - z0) > e) bad.push("fronts don't reach the bottom");
  }
  if (inset) for (const q of fronts) for (const c of parts) { // a reveal to every carcass board in the front's depth
    if (!["side", "divider", "bottom", "top", "rail", "partition"].includes(c.role) || c.box[1] > FT - e) continue;
    const a = q.box, b = c.box, gx = Math.max(a[0] - b[3], b[0] - a[3]), gz = Math.max(a[2] - b[5], b[2] - a[5]);
    if (Math.max(gx, gz) < r - e) bad.push(q.key + " closer than the reveal to " + c.key);
  }
  for (let i = 0; i < fronts.length; i++) for (let j = i + 1; j < fronts.length; j++) { // a full reveal between any two fronts
    const a = fronts[i].box, b = fronts[j].box;
    const gx = Math.max(a[0] - b[3], b[0] - a[3]), gz = Math.max(a[2] - b[5], b[2] - a[5]);
    if (Math.max(gx, gz) < r - e) bad.push(fronts[i].key + " and " + fronts[j].key + " closer than the reveal");
  }
  const groups = new Map();
  for (const q of parts) if (q.group && q.role !== "hardware") { if (!groups.has(q.group)) groups.set(q.group, []); groups.get(q.group).push(q); }
  for (const [g, qs] of groups) {
    const lo = [0, 1, 2].map((k) => Math.min(...qs.map((q) => q.box[k]))), hi = [0, 1, 2].map((k) => Math.max(...qs.map((q) => q.box[k + 3])));
    if (qs.length !== 5) bad.push(g + " has " + qs.length + " parts");
    if (!parts.some((q) => q.key === "drawer_front_" + g.slice(7))) bad.push(g + " has no front");
    if (lo[0] < T - e || hi[0] > W - T + e || lo[2] < zi0 - e || hi[2] > zi1 + e) bad.push(g + " outside the carcass");
    if (!p.slides.some((L) => Math.abs(hi[1] - lo[1] - L) < e) || hi[1] > Dc + e) bad.push(g + " is not a slide length that fits");
    if (hi[2] - lo[2] < 50 - e) bad.push(g + " shorter than 50 mm");
  }
  for (const q of parts) if (q.role === "drawerFront" && !groups.has("drawer_" + q.key.slice(13))) bad.push(q.key + " has no box");
  // a drawer across the top: one shelf, centred on the reveal under its front; the bays' boards and fronts stay under it
  const sh = parts.filter((q) => q.key === "drawer_shelf");
  if (p.topDrawerAcross) {
    const tf = parts.find((q) => q.key === "drawer_front_top");
    if (sh.length !== 1 || !tf) bad.push("drawer across: missing its shelf or front");
    else {
      const zc = (sh[0].box[2] + sh[0].box[5]) / 2, under = sh[0].box[2];
      const below = inset ? r + T / 2 : r / 2; // overlay: centred on the reveal; inset: a reveal under the front
      if (Math.abs(zc - (tf.box[2] - below)) > e) bad.push("drawer shelf not where it belongs under the top drawer's front");
      for (const q of parts) {
        const intoShelf = q.role === "divider" && p.joinery === "dado" ? p.dadoDepth : 0;
        if ((q.role === "divider" || q.role === "shelf") && q.box[5] > under + intoShelf + e) bad.push(q.key + " above the drawer shelf");
        if ((q.role === "door" || q.role === "drawerFront") && q.key !== "drawer_front_top" && q.box[5] > zc - below + e) bad.push(q.key + " reaches above the drawer shelf");
        if (q.group && q.role !== "hardware" && q.group !== "drawer_top" && q.box[5] > under + e) bad.push(q.key + " above the drawer shelf");
      }
    }
  } else if (sh.length) bad.push("drawer shelf without a drawer across");
  bad.push(...hardwareRules(p, parts));
  return bad;
}

// hinges and pulls: what every cabinet with hardware must have
function hardwareRules(p, parts) {
  const bad = [], e = 1e-6, T = p.thickness, FT = p.frontThickness;
  const fy0 = p.frontStyle === "inset" ? 0 : -FT, pinY = p.pinInset + (p.frontStyle === "inset" ? FT : 0);
  const holes = (q) => q.cuts.filter((c) => c.hole).map((c) => c.hole);
  const hw = parts.filter((q) => q.role === "hardware");
  const boxSides = parts.filter((q) => q.role === "boxSide"), slides = boxSides.filter((q) => q.hw === "slide");
  if (!p.hardware) {
    if (hw.length || slides.length || parts.some((q) => (q.role === "door" || q.role === "drawerFront") && holes(q).length)) bad.push("hardware without hardware: true");
    return bad;
  }
  // a pair of slides for every drawer box (listed once, on its left side), each centred slideHeight up its sides and noted
  const boxes = new Set(boxSides.map((q) => q.group));
  if (slides.length !== boxes.size || new Set(slides.map((q) => q.group)).size !== boxes.size) bad.push("not one slide pair per drawer box");
  for (const q of boxSides) {
    const zc = q.box[2] + p.slideHeight;
    if (zc - p.slideBodyHeight / 2 < q.box[2] - e || zc + p.slideBodyHeight / 2 > q.box[5] + e) bad.push(q.key + ": the slide doesn't fit its side");
    if (!q.notes.some((n) => /^slide centre /.test(n))) bad.push(q.key + " has no slide note");
  }
  const walls = parts.filter((q) => (q.role === "side" || q.role === "divider") && q.notes.some((n) => /drawer slide centres/.test(n)));
  const marks = walls.reduce((a, q) => a + q.notes.filter((n) => /drawer slide centres/.test(n)).reduce((b, n) => b + (n.match(/\{L:/g) || []).length, 0), 0);
  if (marks !== 2 * boxes.size) bad.push("slide centres noted " + marks + " times for " + boxes.size + " boxes");
  // no two holes in one board overlap (a merged hole is one hole)
  for (const q of parts) {
    const hs = holes(q);
    for (let i = 0; i < hs.length; i++) for (let j = i + 1; j < hs.length; j++) {
      const a = hs[i], b = hs[j];
      if (a.ax !== b.ax) continue;
      const [u, v] = [0, 1, 2].filter((k) => k !== a.ax), dist = Math.hypot(a.at[u] - b.at[u], a.at[v] - b.at[v]);
      const along = Math.min(a.a0 + a.len, b.a0 + b.len) - Math.max(a.a0, b.a0);
      if (dist < (a.d + b.d) / 2 - e && along > e) bad.push(q.key + " has overlapping holes");
    }
  }
  const origin = p.toeKickHeight + T + p.pinMargin;
  for (const door of parts.filter((q) => q.role === "door")) {
    const b = door.box, h = b[5] - b[2], hs = holes(door);
    const cups = hs.filter((x) => x.d === p.cupDiameter), dowels = hs.filter((x) => x.d === p.dowelDiameter), pulls = hs.filter((x) => x.d === p.pullHoleDiameter);
    const want = h <= 900 ? 2 : h <= 1600 ? 3 : h <= 2000 ? 4 : 5;
    if (cups.length !== want) bad.push(door.key + " has " + cups.length + " hinges, wants " + want);
    if (dowels.length !== 2 * cups.length) bad.push(door.key + " dowel holes");
    if (pulls.length !== 2) bad.push(door.key + " has " + pulls.length + " pull holes");
    const left = door.hinges.side === "left", edge = left ? b[0] : b[3];
    for (const c of cups) {
      if (c.ax !== 1 || Math.abs(c.a0 + c.len - 0.5 - fy0 - FT) > e || Math.abs(c.len - 0.5 - p.cupDepth) > e) bad.push(door.key + " cup not " + p.cupDepth + " deep in the back face");
      if (Math.abs(Math.abs(c.at[0] - edge) - p.cupEdge - p.cupDiameter / 2) > e) bad.push(door.key + " cup not " + p.cupEdge + " from the hinge edge");
      if (c.at[2] - p.cupDiameter / 2 < b[2] + 10 - e || c.at[2] + p.cupDiameter / 2 > b[5] - 10 + e) bad.push(door.key + " cup too near the door's end");
      // its plate holes: in the wall on the hinge side, from the bay's face, on the shelf-pin line
      for (const dz of [-16, 16]) {
        const z = c.at[2] + dz, k = (z - origin) / 32;
        if (Math.abs(k - Math.round(k)) > 1e-6) bad.push(door.key + " plate hole off the 32 mm line");
        const walls = parts.filter((w) => (w.role === "side" || w.role === "divider") && Math.abs((left ? w.box[3] : w.box[0]) - (left ? Math.max(...parts.filter((x) => x.role === "side" || x.role === "divider").map((x) => x.box[3]).filter((x) => x <= c.at[0] + e)) : Math.min(...parts.filter((x) => x.role === "side" || x.role === "divider").map((x) => x.box[0]).filter((x) => x >= c.at[0] - e)))) < e);
        const face = walls.length === 1 && (left ? walls[0].box[3] : walls[0].box[0]);
        const ok2 = walls.length === 1 && holes(walls[0]).some((x) => x.ax === 0 && Math.abs(x.at[1] - pinY) < e && Math.abs(x.at[2] - z) < e && x.d === p.plateHoleDiameter
          && (left ? x.a0 <= face - Math.min(p.plateHoleDepth, T - 3) + e && x.a0 + x.len >= face : x.a0 <= face && x.a0 + x.len >= face + Math.min(p.plateHoleDepth, T - 3) - e));
        if (!ok2) bad.push(door.key + " no plate hole at z " + z.toFixed(2));
      }
    }
    for (const x of pulls) {
      if (!(x.a0 <= fy0 + e && x.a0 + x.len >= fy0 + FT - e)) bad.push(door.key + " pull hole not through");
      if (Math.abs(Math.abs(x.at[0] - (left ? b[3] : b[0])) - p.pullEdge) > e) bad.push(door.key + " pull not on the opening edge");
    }
    if (pulls.length === 2 && Math.abs(Math.abs(pulls[0].at[2] - pulls[1].at[2]) - p.pullSpacing) > e) bad.push(door.key + " pull spacing");
    if (pulls.length === 2 && Math.abs(Math.max(pulls[0].at[2], pulls[1].at[2]) - (b[5] - p.pullTop)) > e) bad.push(door.key + " pull not pullTop from the top");
  }
  for (const fr of parts.filter((q) => q.role === "drawerFront")) {
    const b = fr.box, ps = holes(fr), n = b[3] - b[0] > p.twoPullsOver ? 4 : 2;
    if (ps.length !== n || ps.some((x) => x.d !== p.pullHoleDiameter || Math.abs(x.at[2] - (b[2] + b[5]) / 2) > e)) bad.push(fr.key + " pull holes");
    if (Math.abs(ps.reduce((a, x) => a + x.at[0], 0) / ps.length - (b[0] + b[3]) / 2) > e) bad.push(fr.key + " pulls not centred");
  }
  // hardware: one Hinges body and one Pulls body; plates and pulls counted
  const groups = new Set(hw.map((q) => q.group));
  const doors = parts.filter((q) => q.role === "door").length, fronts = doors + parts.filter((q) => q.role === "drawerFront").length;
  if (doors && !groups.has("hinges")) bad.push("no Hinges body");
  if (fronts && !groups.has("pulls")) bad.push("no Pulls body");
  if (hw.some((q) => q.group !== "hinges" && q.group !== "pulls")) bad.push("hardware outside its two bodies");
  const cupsAll = parts.filter((q) => q.role === "door").reduce((a, q) => a + holes(q).filter((x) => x.d === p.cupDiameter).length, 0);
  const kinds = hw.filter((q) => /^hinge/.test(q.hw || ""));
  const want = (q) => p.frontStyle === "inset" ? "hingeInset" : p.frontStyle === "half" ? "hingeHalf" : null;
  if (want() && kinds.some((q) => q.hw !== want())) bad.push("hinges not " + want());
  if (kinds.length !== cupsAll || hw.filter((q) => q.hw === "plate").length !== cupsAll) bad.push("hinge count in the hardware list");
  const pullHoles = parts.reduce((a, q) => a + (q.role === "door" || q.role === "drawerFront" ? holes(q).filter((x) => x.d === p.pullHoleDiameter).length : 0), 0);
  if (hw.filter((q) => q.hw === "pull").length * 2 !== pullHoles) bad.push("pull count in the hardware list");
  // the 3D hardware doesn't run into drawer boxes or the carcass (it may meet adjustable shelves: they move)
  const solid = parts.filter((q) => q.role !== "hardware" && q.role !== "shelf");
  for (const q of hw.filter((x) => !x.cyl)) for (const s of solid) {
    const a = q.box, b = s.box, lo = [0, 1, 2].map((k) => Math.max(a[k], b[k])), hi = [0, 1, 2].map((k) => Math.min(a[k + 3], b[k + 3]));
    if (hi.every((v, k) => v - lo[k] > 0.01)) {
      const m = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2);
      if (inside(s, m[0], m[1], m[2])) bad.push(q.key + " runs into " + s.key);
    }
  }
  return bad;
}

const FRONT_SETS = [
  [],
  [{ type: "doors" }, { type: "drawers", drawers: 4 }, { type: "drawerDoors" }],
  [{ type: "drawerDoors", doors: 2 }, { type: "doors", doors: 1 }, { type: "drawers", drawers: 2 }],
];
const cases = [];
for (const system of ["imperial", "metric"]) for (const joinery of ["butt", "dado"]) for (const back of ["inset", "overlay", "none"])
  for (const top of ["full", "rails", "none"]) for (const shelfType of ["adjustable", "fixed"]) for (const dividers of [0, 2])
    for (const fronts of FRONT_SETS) for (const topDrawerAcross of [false, true]) for (const hardware of [false, true]) for (const frontStyle of ["full", "half", "inset"]) cases.push({ system, frontStyle, joinery, back, top, shelfType, dividers, shelves: 2, toeKickHeight: dividers ? 0 : undefined, hardware, width: hardware && dividers ? 1200 : undefined,
      fronts: fronts.slice(0, dividers + 1), topDrawerAcross });
for (const c of cases) {
  const name = JSON.stringify(c);
  let parts; try { parts = ctx.wwParts(ctx.wwNormalize(c)); } catch (e) { ok(false, name + " threw " + e.message); continue; }
  const boards = parts.filter((q) => q.role !== "hardware");
  const bad = overlaps(boards); ok(!bad.length, name + " overlaps: " + bad.join(", "));
  const p = ctx.wwNormalize(c);
  // bounding box = the cabinet's size
  const lo = [0, 1, 2].map((k) => Math.min(...boards.map((q) => q.box[k]))), hi = [0, 1, 2].map((k) => Math.max(...boards.map((q) => q.box[k + 3])));
  const hasFronts = p.topDrawerAcross || p.fronts.some((f) => f.type !== "none"), yMin = hasFronts && p.frontStyle !== "inset" ? -p.frontThickness : 0;
  ok(Math.abs(lo[0]) < 1e-6 && Math.abs(hi[0] - p.width) < 1e-6 && Math.abs(lo[2]) < 1e-6 && Math.abs(hi[2] - p.height) < 1e-6 && Math.abs(hi[1] - p.depth) < 1e-6 && Math.abs(lo[1] - yMin) < 1e-6, name + " bbox " + lo + " " + hi);
  ok(new Set(r0(c).map((b) => b.id)).size === r0(c).length, name + " unique body ids");
  const r = ctx.build(c, {});
  ok(r.bodies.length === parts.filter((q) => !q.group).length + new Set(parts.filter((q) => q.group).map((q) => q.group)).size, name + " body count");
  ok(JSON.stringify(r).length < 2e6, name + " size");
  for (const m of layoutRules(p, parts)) ok(false, name + " " + m);
}
// numbers a cabinet maker would check: 24" x 34-1/2" x 24" base, butt, 3/4"
{
  const p = ctx.wwNormalize({ system: "imperial", width: 609.6, joinery: "butt", back: "inset", shelves: 1, dividers: 0 });
  const parts = ctx.wwParts(p), get = (k) => parts.find((q) => q.key === k);
  const sz = (k) => { const b = get(k).box; return [b[3] - b[0], b[4] - b[1], b[5] - b[2]].map((v) => ctx.wwFormat(v, "imperial")).join(" x "); };
  console.log("side", sz("side_l"), "| bottom", sz("bottom"), "| back", sz("back"), "| kick", sz("kick"), "| shelf", sz("shelf_1_1"));
  ok(sz("bottom") === '22 1/2" x 23 3/4" x 3/4"', "bottom size " + sz("bottom"));
}
{
  const p = ctx.wwNormalize({ system: "imperial", joinery: "dado", shelfType: "fixed", dividers: 1, shelves: 1 });
  const cl = ctx.wwCutList([{ name: "Base 1", params: p }], "imperial");
  console.log(ctx.wwCutListCsv(cl, "imperial"));
  const m = ctx.wwCutList([{ name: "Base 1", params: { system: "metric" } }], "metric");
  console.log(ctx.wwCutListCsv(m, "metric"));
}
for (const [bad, msg] of [[{ width: 30 }, "narrow"], [{ dividers: 20, width: 400 }, "dividers"], [{ shelves: 20, height: 300 }, "shelves"]])
  { let t = null; try { ctx.wwParts(ctx.wwNormalize(bad)); } catch (e) { t = e.message; } ok(t, msg + " should be refused"); }
{ // a base with a drawer over doors, and a drawer bank, imperial
  const show = (c) => { const parts = ctx.wwParts(ctx.wwNormalize(c)); console.log(c.name); for (const q of parts) if (/door|drawer|shelf/i.test(q.role)) { const b = q.box; console.log("  " + q.name.padEnd(22), [b[3]-b[0], b[4]-b[1], b[5]-b[2]].map((v) => ctx.wwFormat(v, "imperial")).join(" x ")); } };
  show({ name: "24in base, drawer over doors", system: "imperial", fronts: [{ type: "drawerDoors" }] });
  show({ name: "36in base, drawer across, doors | drawers", system: "imperial", width: 914.4, dividers: 1, topDrawerAcross: true, fronts: [{ type: "doors" }, { type: "drawers", drawers: 3 }] });
  show({ name: "18in drawer bank, 4 drawers", system: "imperial", width: 457.2, fronts: [{ type: "drawers", drawers: 4 }] });
}
// exact sizes, checked by hand (see the comments), so a change that moves them fails
{
  const sizes = (c, sys) => {
    const parts = ctx.wwParts(ctx.wwNormalize(c)), g = new Map();
    for (const q of parts) { const k = q.group || q.key, b = g.get(k); g.set(k, b ? [0, 1, 2].map((i) => Math.min(b[i], q.box[i])).concat([3, 4, 5].map((i) => Math.max(b[i], q.box[i]))) : q.box.slice()); }
    const out = {};
    for (const [k, b] of g) out[k] = [b[3] - b[0], b[4] - b[1], b[5] - b[2]].map((v) => ctx.wwFormat(v, sys)).join(" x ") + " @z " + ctx.wwFormat(b[2], sys);
    return out;
  };
  const expect = (label, c, sys, want) => {
    const got = sizes(c, sys);
    for (const k in want) ok(got[k] === want[k], label + ": " + k + " is " + got[k] + ", expected " + want[k]);
  };
  // 24" base, drawer over doors. Fronts 24 - 1/8 wide; the drawer 6"; the doors from 4 1/16" up to the drawer's reveal.
  // Box: 1/2" above its front's bottom, to 1/2" under the top (33 3/4"), floored to 1/16 = 4 5/16"; 24 - 2(3/4 + 1/2) wide; 22" slides.
  expect("24in drawer + doors", { system: "imperial", fronts: [{ type: "drawerDoors" }] }, "imperial", {
    drawer_front_1_1: '23 7/8" x 3/4" x 6" @z 28 7/16"',
    door_1_1: '23 7/8" x 3/4" x 24 1/4" @z 4 1/16"',
    drawer_1_1: '21 1/2" x 22" x 4 5/16" @z 28 15/16"',
    shelf_1_1: '22 7/16" x 23 1/2" x 3/4" @z 16 7/32"', // halfway between the floor and 1/2" under the box
  });
  // 36", one divider, drawer across, doors | 3 drawers. The shelf is centred at 34 7/16 - 6 - 1/16 = 28 3/8; the bays' fronts
  // reach 28 5/16; drawers (28 5/16 - 4 1/16 - 2 x 1/8) / 3 = 8"; the divider stops under the shelf.
  const B = { system: "imperial", width: 914.4, dividers: 1, topDrawerAcross: true, fronts: [{ type: "doors" }, { type: "drawers", drawers: 3 }] };
  expect("36in drawer across, butt", B, "imperial", {
    drawer_shelf: '34 1/2" x 23 3/4" x 3/4" @z 28"',
    div_1: '3/4" x 23 3/4" x 23 1/4" @z 4 3/4"',
    drawer_front_top: '35 7/8" x 3/4" x 6" @z 28 7/16"',
    drawer_top: '33 1/2" x 22" x 4" @z 29 1/4"',
    door_1_1: '17 7/8" x 3/4" x 24 1/4" @z 4 1/16"',
    drawer_front_2_1: '17 7/8" x 3/4" x 8" @z 20 5/16"',
    drawer_front_2_3: '17 7/8" x 3/4" x 8" @z 4 1/16"',
    drawer_2_1: '15 7/8" x 22" x 6 11/16" @z 20 13/16"', // its opening ends at the drawer shelf
    drawer_2_2: '15 7/8" x 22" x 7" @z 12 11/16"',
    drawer_2_3: '15 7/8" x 22" x 6 5/16" @z 5 1/4"',      // its opening starts at the floor
    shelf_1_1: '16 13/16" x 23 1/2" x 3/4" @z 16"',
  });
  // with dados the shelf goes 1/4" into each side, and the divider 1/4" into the shelf and the bottom
  expect("36in drawer across, dado", Object.assign({}, B, { joinery: "dado" }), "imperial", {
    drawer_shelf: '35" x 23 3/4" x 3/4" @z 28"',
    div_1: '3/4" x 23 3/4" x 23 3/4" @z 4 1/2"',
  });
  // 600 mm metric drawer bank: fronts (868.5 - 101.5 - 3 x 3) / 4 = 189.5; boxes 600 - 2(18 + 12.5) = 539 wide on 550 slides
  expect("600 mm 4 drawers", { system: "metric", fronts: [{ type: "drawers", drawers: 4 }] }, "metric", {
    drawer_front_1_1: "597 mm x 18 mm x 189.5 mm @z 679 mm",
    drawer_front_1_4: "597 mm x 18 mm x 189.5 mm @z 101.5 mm",
    drawer_1_1: "539 mm x 550 mm x 149 mm @z 691 mm",
    drawer_1_2: "539 mm x 550 mm x 165 mm @z 498.5 mm",
  });
  // the cut list: equal drawer fronts share a row; the wide drawer's parts get rows of their own
  const cl = ctx.wwCutList([{ name: "B", params: ctx.wwNormalize(B) }], "imperial");
  const row = (part) => cl.rows.filter((x) => x.part === part);
  ok(row("Drawer front").length === 1 && row("Drawer front")[0].qty === 3, "cut list: 3 equal drawer fronts in one row");
  ok(row("Drawer front (top)").length === 1 && row("Drawer front (top)")[0].material === "Fronts", "cut list: the wide drawer's front");
  ok(row("Drawer shelf").length === 1 && row("Drawer shelf")[0].material === "Carcass", "cut list: the drawer shelf");
  ok(row("Drawer bottom").reduce((a, x) => a + x.qty, 0) === 3 && row("Drawer bottom (top)").length === 1, "cut list: drawer bottoms");
  ok(cl.sheets.some((s) => /Fronts/.test(s.stock)) && cl.sheets.some((s) => /Drawer box/.test(s.stock)), "cut list: front and drawer-box sheets");
}
// front styles, worked by hand on a 24" x 34 1/2" x 24" base (3/4" stock and fronts, 4" toe kick, 1/8" reveal), one door:
//   full:  1/16" in at the sides, 4 1/16" up to 34 7/16"                     -> 23 7/8" x 30 3/8"
//   half:  3/8" + 1/16" = 7/16" in at the sides (half the side, half a reveal) -> 23 1/8" x 30 3/8"
//   inset: 3/4" + 1/8" in at the sides, 4 3/4" + 1/8" up, 33 3/4" - 1/8" down, y 0..3/4" -> 22 1/4" x 28 3/4"
// Inset: shelves start 3/4" + 1/4" back (22 3/4" deep, not 23 1/2"); the front pin row and the hinge plates 37 mm + 3/4" back.
{
  const base = { system: "imperial", fronts: [{ type: "doors" }], hardware: true };
  const door = (frontStyle) => ctx.wwParts(ctx.wwNormalize(Object.assign({}, base, { frontStyle }))).find((q) => q.key === "door_1_1");
  const near = (a, b, m) => ok(Math.abs(a - b) < 1e-6, m + ": " + a + " not " + b);
  const [f, h, i] = ["full", "half", "inset"].map(door);
  near(f.box[0], 1.5875, "full: left edge"); near(f.box[3] - f.box[0], 606.425, "full: 23 7/8\" wide"); near(f.box[5] - f.box[2], 771.525, "full: 30 3/8\" high");
  near(h.box[0], 11.1125, "half: left edge"); near(h.box[3] - h.box[0], 587.375, "half: 23 1/8\" wide"); near(h.box[5] - h.box[2], 771.525, "half: 30 3/8\" high");
  near(i.box[0], 22.225, "inset: left edge"); near(i.box[3] - i.box[0], 565.15, "inset: 22 1/4\" wide");
  near(i.box[2], 123.825, "inset: bottom edge"); near(i.box[5] - i.box[2], 730.25, "inset: 28 3/4\" high");
  ok(i.box[1] === 0 && Math.abs(i.box[4] - 19.05) < 1e-9, "inset: flush with the front");
  ok(i.notes[0] === "inset" && h.notes[0] === "half overlay" && f.notes[0] === "full overlay", "fronts say their style");
  const ip = ctx.wwParts(ctx.wwNormalize(Object.assign({}, base, { frontStyle: "inset" })));
  const shelf = ip.find((q) => q.role === "shelf");
  near(shelf.box[1], 25.4, "inset: shelf 1\" back"); near(shelf.box[4] - shelf.box[1], 577.85, "inset: shelf 22 3/4\" deep");
  const cup = i.cuts.find((c) => c.hole && c.hole.d === 35).hole;
  near(cup.a0, 19.05 - 13, "inset: cup 13 mm into the back face"); near(cup.len, 13.5, "inset: cup bore");
  const sideHoles = ip.find((q) => q.key === "side_l").cuts.filter((c) => c.hole).map((c) => c.hole.at[1]);
  ok(sideHoles.every((y) => Math.abs(y - 56.05) < 1e-6 || Math.abs(y - (603.25 - 37)) < 1e-6) && sideHoles.some((y) => Math.abs(y - 56.05) < 1e-6), "inset: pin and plate holes 37 mm + 3/4\" back");
  const hwi = ctx.wwCutList([{ name: "I", params: ctx.wwNormalize(Object.assign({}, base, { frontStyle: "inset" })) }], "imperial").hardware.map((r) => r.item + " x" + r.qty).join("; ");
  ok(hwi === "Hinge, inset, 35 mm cup x2; Hinge mounting plate x2; Bar pull, 3 3/4\" centres x1", "inset hardware: " + hwi);
  const hwh = ctx.wwCutList([{ name: "H", params: ctx.wwNormalize(Object.assign({}, base, { frontStyle: "half" })) }], "imperial").hardware.map((r) => r.item + " x" + r.qty).join("; ");
  ok(hwh.startsWith("Hinge, half overlay, 35 mm cup x2;"), "half overlay hinges on a side: " + hwh);
  // inset drawer across, 36" with a divider: front 33 3/4" - 1/8" down to 6" tall; the shelf a reveal under it (top at
  // 27 1/2", centre 27 1/8"); the bays' fronts a reveal under the shelf (26 5/8"); drawer boxes start 3/4" back
  const ap = ctx.wwParts(ctx.wwNormalize({ system: "imperial", width: 914.4, dividers: 1, topDrawerAcross: true, frontStyle: "inset", fronts: [{ type: "doors" }, { type: "drawers", drawers: 2 }] }));
  const top = ap.find((q) => q.key === "drawer_front_top"), sh = ap.find((q) => q.key === "drawer_shelf");
  near(top.box[2], 701.675, "inset across: front bottom"); near(top.box[0], 22.225, "inset across: front left edge");
  near(sh.box[5], 698.5, "inset across: shelf top 27 1/2\""); near(ap.find((q) => q.key === "door_1_1").box[5], 676.275, "inset across: door top 26 5/8\"");
  ok(ap.filter((q) => q.group && q.role !== "hardware").every((q) => q.box[1] >= 19.05 - 1e-9), "inset: drawer boxes behind the fronts");
}
// layouts that can't be made are refused with a message
for (const [bad, msg] of [
  [{ fronts: [{ type: "drawers", drawers: 8 }], height: 500 }, "too many drawers"],
  [{ depth: 200, fronts: [{ type: "drawers" }] }, "too shallow for slides"],
  [{ topDrawerAcross: true, height: 250, toeKickHeight: 0 }, "too short for a drawer across"],
  [{ width: 150, dividers: 1, fronts: [{ type: "drawers" }, { type: "drawers" }] }, "bay too narrow for a drawer box"],
  [{ hardware: true, frontThickness: 12, fronts: [{ type: "doors" }] }, "too thin for hinge cups"],
  [{ hardware: true, width: 600, dividers: 2, toeKickHeight: 0, fronts: [{ type: "doors", doors: 2 }] }, "too narrow for hinges and a pull"],
  [{ hardware: true, pullSpacing: 700, fronts: [{ type: "doors" }] }, "too short for their pull"],
  [{ hardware: true, pullSpacing: 600, fronts: [{ type: "drawers" }] }, "too small for its pull"],
  [{ hardware: true, slideHeight: 400, fronts: [{ type: "drawers", drawers: 3 }] }, "too short for a 45 mm slide"],
]) { let t = null; try { ctx.wwParts(ctx.wwNormalize(bad)); } catch (e) { t = e.message; } ok(t && (!/hinge|pull|45 mm slide/.test(msg) || t.includes(msg)), msg + " should be refused, got " + t); }
// hinges and pulls, worked by hand. 54" base (toe kick 4", 3/4" stock), drawer across, bays: drawer over door | 4 drawers | door.
// The shelf-pin line starts 4 3/4" + 64 mm = 184.65 mm up, so hinge cups sit at 200.65 + 32k mm (plate holes 16 mm either side).
// Door 1.1 runs 4 1/16"..22 3/16": 4" in from each end is 8 1/16" and 18 3/16", nearest on the line 200.65 (7.8996") and 456.65 mm (17.9783").
// Door 3.1 (right, the last bay) runs to 28 5/16": 24 5/16" -> 616.65 mm (24.2776"). Cups 4 mm + 17.5 mm in from the hinge edge.
// Pulls 1 1/2" in from the opening edge, top hole 2 1/2" down, 3 3/4" centres; the 53 7/8" drawer gets two, centred on its quarters.
{
  const kb = { system: "imperial", width: 1371.6, dividers: 2, joinery: "dado", shelves: 1, topDrawerAcross: true, hardware: true, fronts: [{ type: "drawerDoors" }, { type: "drawers", drawers: 4 }, { type: "doors" }] };
  const p = ctx.wwNormalize(kb), parts = ctx.wwParts(p), get = (k) => parts.find((q) => q.key === k);
  const near = (a, b, m) => ok(Math.abs(a - b) < 1e-3, m + ": " + a + " not " + b);
  const holes = (q, d) => q.cuts.filter((c) => c.hole && c.hole.d === d).map((c) => c.hole);
  const d1 = get("door_1_1"), d3 = get("door_3_1");
  ok(d1.hinges.side === "left" && d3.hinges.side === "right", "Auto hinges: left, right in the last bay");
  near(d1.hinges.zs[0], 200.65, "door 1.1 lower hinge"); near(d1.hinges.zs[1], 456.65, "door 1.1 upper hinge");
  near(d3.hinges.zs[0], 200.65, "door 3.1 lower hinge"); near(d3.hinges.zs[1], 616.65, "door 3.1 upper hinge");
  near(d1.hinges.cx, 1.5875 + 21.5, "door 1.1 cup centre"); near(d3.hinges.cx, 1370.0125 - 21.5, "door 3.1 cup centre");
  const pz = holes(d1, 5).map((h) => h.at[2]).sort((a, b) => a - b);
  near(pz[1], 563.5625 - 63.5, "door 1.1 top pull hole"); near(pz[0], 563.5625 - 63.5 - 95.25, "door 1.1 lower pull hole");
  near(holes(d1, 5)[0].at[0], 458.7875 - 38.1, "door 1.1 pull on the right edge"); near(holes(d3, 5)[0].at[0], 912.8125 + 38.1, "door 3.1 pull on the left edge");
  const tx = holes(get("drawer_front_top"), 5).map((h) => h.at[0]).sort((a, b) => a - b);
  near(tx[0] + tx[1], 2 * (1.5875 + 1368.425 / 4), "drawer across: left pull on its quarter"); near(tx[3] - tx[2], 95.25, "drawer across: right pull 3 3/4\"");
  // plate holes 12 mm deep into the left side (cut 0.5 mm proud of its face), 37 mm from the front (merged with the pin holes there)
  const plate = holes(get("side_l"), 5).filter((h) => Math.abs(h.at[1] - 37) < 1e-6 && Math.abs(h.at[2] - (200.65 - 16)) < 1e-6);
  ok(plate.length === 1 && Math.abs(plate[0].a0 - (19.05 - 12)) < 1e-6 && Math.abs(plate[0].len - 12.5) < 1e-6, "door 1.1 plate hole in the left side");
  const hw = ctx.wwCutList([{ name: "KB", params: p }], "imperial").hardware.map((r) => r.item + " x" + r.qty).join("; ");
  ok(hw === "Side-mount slide, full extension, 22\" (pair) x6; Hinge, full overlay, 35 mm cup x4; Hinge mounting plate x4; Bar pull, 3 3/4\" centres x9", "hardware list: " + hw);
  // slide centres, up from the inside of the bottom (120.65 mm); boxes start 1/2" over their front (or the shelf)
  // front 1.1: bay top 719.1375 - 152.4 = 566.7375; box 579.4375; slide 604.8375 -> 484.1875 = 19 1/16" up.
  // top drawer: shelf top 730.25 + 12.7 = 742.95; slide 768.35 -> 647.7 = 25 1/2" up. Bottom drawer of bay 2: 1 1/2" up.
  const rowsKB = ctx.wwCutList([{ name: "KB", params: p }], "imperial").rows;
  const notesOf = (part) => rowsKB.filter((r) => r.part === part).map((r) => r.notes).join(" / ");
  ok(/drawer slide centres 19 1\/16", 25 1\/2" up from the inside of the bottom/.test(notesOf("Side")), "left side's slide centres: " + notesOf("Side"));
  ok(/drawer slide centres 1 1\/2", 6 29\/32", 13", 19 3\/32" up from the inside of the bottom \(right face\)/.test(notesOf("Divider")), "divider 1's slide centres: " + notesOf("Divider"));
  ok(/slide centre 1" up from the bottom edge/.test(notesOf("Drawer box side")), "box sides: slide 1\" up");
  const csv = ctx.wwCutListCsv(ctx.wwCutList([{ name: "KB", params: p }], "imperial"), "imperial");
  ok(/"Cabinet","Hardware","Qty"/.test(csv) && /"KB","Hinge mounting plate","4"/.test(csv), "hardware table in the CSV");
  ok(!ctx.wwCutList([{ name: "KB", params: p }], "imperial").rows.some((r) => r.role === "hardware"), "hardware isn't in the cut list");
  // a door hinged on a divider takes half-overlay hinges; Left/Right override Auto
  const two = ctx.wwNormalize({ system: "imperial", width: 914.4, dividers: 1, hardware: true, fronts: [{ type: "doors", hinge: "right" }, { type: "doors", hinge: "left" }] });
  const hw2 = ctx.wwCutList([{ name: "T", params: two }], "imperial").hardware.map((r) => r.item + " x" + r.qty).join("; ");
  ok(hw2 === "Hinge, half overlay, 35 mm cup x4; Hinge mounting plate x4; Bar pull, 3 3/4\" centres x2", "half-overlay hinges on the divider: " + hw2);
  // hinges per door by its height: up to 900 mm 2, 1600 mm 3, 2000 mm 4, then 5 (tall doors, pantry doors)
  for (const [height, n] of [[900, 2], [1000, 3], [1700, 4], [2200, 5]]) {
    const d = ctx.wwParts(ctx.wwNormalize({ system: "metric", height, toeKickHeight: 0, hardware: true, fronts: [{ type: "doors" }] })).find((q) => q.role === "door");
    ok(d.hinges.zs.length === n, height + " mm cabinet: " + d.hinges.zs.length + " hinges on a " + (d.box[5] - d.box[2]).toFixed(1) + " mm door, wants " + n);
  }
  // hardware off: no holes in the fronts, no hardware bodies, and no plate holes (pins only)
  const off = ctx.wwParts(ctx.wwNormalize(Object.assign({}, kb, { hardware: false })));
  ok(!off.some((q) => q.role === "hardware") && !off.some((q) => /door|drawerFront/.test(q.role) && q.cuts.some((c) => c.hole)), "hardware off leaves nothing behind");
}
// ---- DXF files for CNC, read back with test/dxf-read.js (not the writer's own code)
{
  const { readDxf, polyArea } = require("./dxf-read.js");
  // a board's true volume: its box less its box cuts (exact, on a grid of the cut edges), less its holes
  const volume = (q) => {
    const b = q.box, boxes = q.cuts.filter((c) => c.box).map((c) => c.box);
    const ax = [0, 1, 2].map((k) => [...new Set([b[k], b[k + 3]].concat(boxes.flatMap((c) => [c[k], c[k + 3]])).filter((v) => v >= b[k] && v <= b[k + 3]))].sort((x, y) => x - y));
    let v = 0;
    for (let i = 0; i + 1 < ax[0].length; i++) for (let j = 0; j + 1 < ax[1].length; j++) for (let k = 0; k + 1 < ax[2].length; k++) {
      const m = [(ax[0][i] + ax[0][i + 1]) / 2, (ax[1][j] + ax[1][j + 1]) / 2, (ax[2][k] + ax[2][k + 1]) / 2];
      if (!boxes.some((c) => m[0] > c[0] && m[0] < c[3] && m[1] > c[1] && m[1] < c[4] && m[2] > c[2] && m[2] < c[5]))
        v += (ax[0][i + 1] - ax[0][i]) * (ax[1][j + 1] - ax[1][j]) * (ax[2][k + 1] - ax[2][k]);
    }
    for (const c of q.cuts) if (c.hole) { const h = c.hole, len = Math.min(h.a0 + h.len, b[h.ax + 3]) - Math.max(h.a0, b[h.ax]); if (len > 0) v -= Math.PI * h.d * h.d / 4 * len; }
    return v;
  };
  // the same volume from a DXF alone: outline area x thickness, less each pocket and hole by its layer's depth
  const layerDepth = (name, T, s) => { const m = /_(THRU|[0-9.]+(?:in|mm))(?:_B)?$/.exec(name); return m[1] === "THRU" ? T : parseFloat(m[1]) * s; };
  const dxfVolume = (d, T, s) => {
    let v = 0;
    for (const p of d.polylines) {
      const a = Math.abs(polyArea(p.pts)) * s * s;
      v += p.layer === "OUTLINE" ? a * T : -a * layerDepth(p.layer, T, s);
    }
    for (const c of d.circles) v -= Math.PI * (c.r * s) ** 2 * layerDepth(c.layer, T, s);
    return v;
  };
  let files = 0;
  for (const c of cases) {
    const name = JSON.stringify(c), p = ctx.wwNormalize(c), parts = ctx.wwParts(p).filter((q) => q.role !== "hardware");
    for (const system of [p.system]) {
      const fl = ctx.wwDxfFiles([{ name: "Cab", params: c }], system), s = system === "imperial" ? 25.4 : 1;
      files += fl.length;
      ok(fl.reduce((a, f) => a + f.qty, 0) === parts.length, name + " DXF: every board in a file once");
      ok(new Set(fl.map((f) => f.folder + "/" + f.name)).size === fl.length, name + " DXF: file names unique");
      // each part's volume, to match against the files (a file's boards are identical, so any of them)
      const vols = parts.map(volume);
      for (const f of fl) {
        const d = readDxf(f.text), tag = name + " DXF " + f.folder + "/" + f.name;
        ok(!d.errors.length && d.version === "AC1009" && d.units === (system === "imperial" ? 1 : 4), tag + " reads: " + d.errors.join("; "));
        const out = d.polylines.filter((q) => q.layer === "OUTLINE");
        ok(out.length === 1 && d.polylines.every((q) => q.closed && q.pts.length >= 3), tag + " one closed outline");
        if (out.length !== 1) continue;
        const xs = out[0].pts.map((q) => q[0] * s), ys = out[0].pts.map((q) => q[1] * s);
        ok(Math.abs(Math.min(...xs)) < 1e-3 && Math.abs(Math.min(...ys)) < 1e-3 && Math.abs(Math.max(...xs) - f.length) < 1e-3 && Math.abs(Math.max(...ys) - f.width) < 1e-3, tag + " outline is the board's size");
        for (const q of d.polylines.concat(d.circles.map((c) => ({ layer: c.layer, pts: [[c.x, c.y]] })))) {
          if (q.layer === "OUTLINE") continue;
          const dep = layerDepth(q.layer, f.thickness, s);
          ok(dep > 0 && (dep < f.thickness - 1e-6 || /THRU/.test(q.layer)), tag + " " + q.layer + " depth less than the board");
          ok(q.pts.every((pt) => pt[0] * s > -1e-3 && pt[0] * s < f.length + 1e-3 && pt[1] * s > -1e-3 && pt[1] * s < f.width + 1e-3), tag + " " + q.layer + " on the board");
        }
        const v = dxfVolume(d, f.thickness, s);
        ok(vols.some((pv) => Math.abs(pv - v) < Math.max(1, pv * 1e-6)), tag + " volume from the DXF " + Math.round(v) + " matches no board");
      }
    }
  }
  // the left side of a 54" butt base with a drawer across: PhysCAD's own export of its inside face
  // (notch 0-101.6 x 533.4-609.6; holes at 37 and 566.25 from the front, 184.65..472.65 up), turned half a turn
  {
    const p = { system: "imperial", dividers: 2, shelves: 1, topDrawerAcross: true, width: 1371.6, fronts: [{ type: "drawerDoors" }, { type: "drawers", drawers: 4 }, { type: "doors" }] };
    const f = ctx.wwDxfFiles([{ name: "K", params: p }], "metric").find((x) => x.name === "K - Left side.dxf");
    const d = f && readDxf(f.text);
    ok(d && JSON.stringify(d.polylines[0].pts.map((q) => q.map((v) => +v.toFixed(2)))) === "[[0,0],[774.7,0],[774.7,76.2],[876.3,76.2],[876.3,609.6],[0,609.6]]", "left side outline as PhysCAD's, turned");
    const hx = d ? [...new Set(d.circles.map((c) => +c.x.toFixed(2)))].sort((a, b) => a - b) : [];
    ok(d && d.circles.length === 20 && d.circles.every((c) => c.r === 2.5 && c.layer === "DRILL_D5mm_10mm") && hx[0] === 403.65 && hx[9] === 691.65
      && [...new Set(d.circles.map((c) => +c.y.toFixed(2)))].sort((a, b) => a - b).join() === "37,566.25", "left side pin holes as PhysCAD's, turned");
  }
  // names: like boards share a file and say how many; mirror-image drawer box sides are one file
  {
    const kb = { system: "imperial", width: 1371.6, dividers: 2, joinery: "dado", shelves: 1, topDrawerAcross: true, fronts: [{ type: "drawerDoors" }, { type: "drawers", drawers: 4 }, { type: "doors" }] };
    const names = ctx.wwDxfFiles([{ name: "Kitchen base", params: kb }], "imperial").map((f) => f.folder + "/" + f.name);
    for (const n of ["Carcass 3-4in/Kitchen base - Left side.dxf", "Carcass 3-4in/Kitchen base - Right side.dxf", "Fronts 3-4in/Kitchen base - Drawer front 2.1+2.2+2.3+2.4 x4.dxf",
      "Drawer box 1-2in/Kitchen base - Drawer box side (top) x2.dxf", "Drawer box 1-2in/Kitchen base - Drawer box side 2.2+2.3 x4.dxf", "Back 1-4in/Kitchen base - Drawer bottom x5.dxf", "Carcass 3-4in/Kitchen base - Shelf x2.dxf"])
      ok(names.includes(n), "DXF file " + n + " (have: " + names.filter((x) => x.startsWith(n.split(" - ")[0])).length + " in that folder)");
    // a divider with fixed shelves has dados on both faces: one face's on _B layers
    const div = ctx.wwDxfFiles([{ name: "B", params: { system: "metric", joinery: "dado", shelfType: "fixed", shelves: 2, dividers: 1 } }], "metric").find((f) => /Divider/.test(f.name));
    const dl = readDxf(div.text).layers;
    ok(dl.includes("POCKET_6mm") && dl.includes("POCKET_6mm_B"), "divider dados on both faces: " + dl.join(","));
    // two cabinets with the same name don't overwrite each other
    const two = ctx.wwDxfFiles([{ name: "X", params: {} }, { name: "X", params: {} }], "metric");
    ok(new Set(two.map((f) => f.folder + "/" + f.name)).size === two.length, "same-named cabinets get distinct files");
  }
  // grid lines a hair apart (0 and -7e-14, left by arithmetic) are one line: the groove of this board was once lost
  {
    const r = [-7.105427357601002e-14, 6.350000000000023, 127, 12.700000000000045];
    const loops = ctx.wwLoops([-7.105427357601002e-14, 0, 127], [0, 6.350000000000023, 12.700000000000045, 109.5375], (x, y) => x > r[0] && x < r[2] && y > r[1] && y < r[3]);
    ok(loops.length === 1 && loops[0].length === 4, "a groove's outline survives a sliver of grid: " + JSON.stringify(loops));
  }
  console.log("DXF:", files, "files checked");
}
// the panel, on a stand-in page
{
  const res = require("child_process").spawnSync(process.execPath, [path.join(__dirname, "panel.test.js")], { encoding: "utf8" });
  process.stdout.write(res.stdout + res.stderr);
  ok(res.status === 0, "panel tests");
}
console.log(cases.length, "cases,", fails ? fails + " FAILED" : "all passed");
process.exit(fails ? 1 : 0);
