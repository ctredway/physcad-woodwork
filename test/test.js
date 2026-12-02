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
    else { const h = c.hole; if (x > h.x0 && x < h.x0 + h.len && (y - h.y) ** 2 + (z - h.z) ** 2 < (h.d / 2) ** 2) return false; }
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
  for (const q of fronts) { // inside the cabinet's outline less half a reveal all round, and on its face
    const b = q.box;
    if (b[0] < r / 2 - e || b[3] > W - r / 2 + e || b[2] < zb + r / 2 - e || b[5] > H - r / 2 + e) bad.push(q.key + " outside the front outline");
    if (Math.abs(b[1] + p.frontThickness) > e || Math.abs(b[4]) > e) bad.push(q.key + " not on the cabinet's face");
  }
  for (let i = 0; i < fronts.length; i++) for (let j = i + 1; j < fronts.length; j++) { // a full reveal between any two fronts
    const a = fronts[i].box, b = fronts[j].box;
    const gx = Math.max(a[0] - b[3], b[0] - a[3]), gz = Math.max(a[2] - b[5], b[2] - a[5]);
    if (Math.max(gx, gz) < r - e) bad.push(fronts[i].key + " and " + fronts[j].key + " closer than the reveal");
  }
  const groups = new Map();
  for (const q of parts) if (q.group) { if (!groups.has(q.group)) groups.set(q.group, []); groups.get(q.group).push(q); }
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
      if (Math.abs(zc - (tf.box[2] - r / 2)) > e) bad.push("drawer shelf not centred under the top drawer's front");
      for (const q of parts) {
        const intoShelf = q.role === "divider" && p.joinery === "dado" ? p.dadoDepth : 0;
        if ((q.role === "divider" || q.role === "shelf") && q.box[5] > under + intoShelf + e) bad.push(q.key + " above the drawer shelf");
        if ((q.role === "door" || q.role === "drawerFront") && q.key !== "drawer_front_top" && q.box[5] > zc - r / 2 + e) bad.push(q.key + " reaches above the drawer shelf");
        if (q.group && q.group !== "drawer_top" && q.box[5] > under + e) bad.push(q.key + " above the drawer shelf");
      }
    }
  } else if (sh.length) bad.push("drawer shelf without a drawer across");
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
    for (const fronts of FRONT_SETS) for (const topDrawerAcross of [false, true]) cases.push({ system, joinery, back, top, shelfType, dividers, shelves: 2, toeKickHeight: dividers ? 0 : undefined,
      fronts: fronts.slice(0, dividers + 1), topDrawerAcross });
for (const c of cases) {
  const name = JSON.stringify(c);
  let parts; try { parts = ctx.wwParts(ctx.wwNormalize(c)); } catch (e) { ok(false, name + " threw " + e.message); continue; }
  const bad = overlaps(parts); ok(!bad.length, name + " overlaps: " + bad.join(", "));
  const p = ctx.wwNormalize(c);
  // bounding box = the cabinet's size
  const lo = [0, 1, 2].map((k) => Math.min(...parts.map((q) => q.box[k]))), hi = [0, 1, 2].map((k) => Math.max(...parts.map((q) => q.box[k + 3])));
  const hasFronts = p.topDrawerAcross || p.fronts.some((f) => f.type !== "none"), yMin = hasFronts ? -p.frontThickness : 0;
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
// layouts that can't be made are refused with a message
for (const [bad, msg] of [
  [{ fronts: [{ type: "drawers", drawers: 8 }], height: 500 }, "too many drawers"],
  [{ depth: 200, fronts: [{ type: "drawers" }] }, "too shallow for slides"],
  [{ topDrawerAcross: true, height: 250, toeKickHeight: 0 }, "too short for a drawer across"],
  [{ width: 150, dividers: 1, fronts: [{ type: "drawers" }, { type: "drawers" }] }, "bay too narrow for a drawer box"],
]) { let t = null; try { ctx.wwParts(ctx.wwNormalize(bad)); } catch (e) { t = e.message; } ok(t, msg + " should be refused"); }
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
    for (const c of q.cuts) if (c.hole) { const h = c.hole, len = Math.min(h.x0 + h.len, b[3]) - Math.max(h.x0, b[0]); if (len > 0) v -= Math.PI * h.d * h.d / 4 * len; }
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
    const name = JSON.stringify(c), p = ctx.wwNormalize(c), parts = ctx.wwParts(p);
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
