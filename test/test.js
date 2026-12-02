// node test/test.js : checks the cabinet core (no PhysCAD needed)
const fs = require("fs"), path = require("path"), vm = require("vm");
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "build-cabinet.js"), "utf8") + ";this.build=build;this.wwParts=wwParts;this.wwNormalize=wwNormalize;this.wwCutList=wwCutList;this.wwCutListCsv=wwCutListCsv;this.wwFormat=wwFormat;", ctx);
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

const cases = [];
for (const system of ["imperial", "metric"]) for (const joinery of ["butt", "dado"]) for (const back of ["inset", "overlay", "none"])
  for (const top of ["full", "rails", "none"]) for (const shelfType of ["adjustable", "fixed"]) for (const dividers of [0, 2])
    cases.push({ system, joinery, back, top, shelfType, dividers, shelves: 2, toeKickHeight: dividers ? 0 : undefined });
for (const c of cases) {
  const name = JSON.stringify(c);
  let parts; try { parts = ctx.wwParts(ctx.wwNormalize(c)); } catch (e) { ok(false, name + " threw " + e.message); continue; }
  const bad = overlaps(parts); ok(!bad.length, name + " overlaps: " + bad.join(", "));
  const p = ctx.wwNormalize(c);
  // bounding box = the cabinet's size
  const lo = [0, 1, 2].map((k) => Math.min(...parts.map((q) => q.box[k]))), hi = [0, 1, 2].map((k) => Math.max(...parts.map((q) => q.box[k + 3])));
  ok(Math.abs(lo[0]) < 1e-6 && Math.abs(hi[0] - p.width) < 1e-6 && Math.abs(lo[2]) < 1e-6 && Math.abs(hi[2] - p.height) < 1e-6 && Math.abs(hi[1] - p.depth) < 1e-6, name + " bbox " + lo + " " + hi);
  const r = ctx.build(c, {});
  ok(r.bodies.length === parts.length && new Set(r.bodies.map((b) => b.id)).size === parts.length, name + " body ids");
  ok(JSON.stringify(r).length < 2e6, name + " size");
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
console.log(cases.length, "cases,", fails ? fails + " FAILED" : "all passed");
process.exit(fails ? 1 : 0);
