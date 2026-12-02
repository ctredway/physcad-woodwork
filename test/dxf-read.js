// A small reader for the DXF files Woodwork writes (R12 ASCII): layers, closed polylines and circles.
// Independent of the writer, so the tests check the files as a CAM program would read them.
function readDxf(text) {
  const lines = text.split(/\r?\n/), pairs = [];
  for (let i = 0; i + 1 < lines.length; i += 2) pairs.push([Number(lines[i].trim()), lines[i + 1].trim()]);
  const out = { units: null, version: null, layers: [], polylines: [], circles: [], errors: [] };
  let i = 0, section = null;
  const val = (code, from, to) => { for (let k = from; k < to; k++) if (pairs[k][0] === code) return pairs[k][1]; return null; };
  while (i < pairs.length) {
    const [c, v] = pairs[i];
    if (c === 0 && v === "SECTION") { section = pairs[i + 1][1]; i += 2; continue; }
    if (c === 0 && v === "ENDSEC") { section = null; i++; continue; }
    if (c === 0 && v === "EOF") { out.eof = true; break; }
    if (section === "HEADER" && c === 9) {
      if (v === "$INSUNITS") out.units = Number(pairs[i + 1][1]);
      if (v === "$ACADVER") out.version = pairs[i + 1][1];
      i += 2; continue;
    }
    if (section === "TABLES" && c === 0 && v === "LAYER") { let j = i + 1; while (pairs[j][0] !== 0) j++; out.layers.push(val(2, i + 1, j)); i = j; continue; }
    if (section === "ENTITIES" && c === 0 && v === "POLYLINE") {
      let j = i + 1; while (pairs[j][0] !== 0) j++;
      const pl = { layer: val(8, i + 1, j), closed: (Number(val(70, i + 1, j)) & 1) === 1, pts: [] };
      while (pairs[j][1] === "VERTEX") {
        let k = j + 1; while (pairs[k][0] !== 0) k++;
        pl.pts.push([Number(val(10, j + 1, k)), Number(val(20, j + 1, k))]);
        if (val(8, j + 1, k) !== pl.layer) out.errors.push("vertex on another layer");
        j = k;
      }
      if (pairs[j][1] !== "SEQEND") out.errors.push("POLYLINE without SEQEND");
      out.polylines.push(pl); i = j + 1; continue;
    }
    if (section === "ENTITIES" && c === 0 && v === "CIRCLE") {
      let j = i + 1; while (pairs[j][0] !== 0) j++;
      out.circles.push({ layer: val(8, i + 1, j), x: Number(val(10, i + 1, j)), y: Number(val(20, i + 1, j)), r: Number(val(40, i + 1, j)) });
      i = j; continue;
    }
    i++;
  }
  for (const e of out.polylines.map((p) => p.layer).concat(out.circles.map((c) => c.layer))) if (!out.layers.includes(e)) out.errors.push("layer " + e + " not in the LAYER table");
  if (!out.eof) out.errors.push("no EOF");
  return out;
}
/** Signed area of a closed polygon (counter-clockwise positive). */
const polyArea = (pts) => pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
module.exports = { readDxf, polyArea };
