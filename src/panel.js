// The cabinet panel: a new cabinet (toolbar button) or the one being edited (double-click on its tile).
/// <reference path="../physcad-plugin.d.ts" />
const $ = (id) => document.getElementById(id);
const NUMS = ["width", "height", "depth", "thickness", "dadoDepth", "backThickness", "toeKickHeight", "toeKickSetback", "dividers", "shelves",
  "reveal", "frontThickness", "topDrawerHeight", "boxThickness", "slideClearance", "pullSpacing", "slideHeight", "x", "y", "z", "rotation"];
const SEGS = ["system", "joinery", "top", "back", "shelfType", "shelfPins", "frontStyle", "topDrawerAcross", "hardware"];
const STOCK = ["thickness", "backThickness", "dadoDepth", "toeKickHeight", "toeKickSetback", "reveal", "frontThickness", "topDrawerHeight", "boxThickness", "slideClearance", "pullSpacing", "slideHeight"];
const HIDDEN_STOCK = ["sheet", "shelfSetback", "shelfClearance", "railDepth", "boxBottom", "boxGrooveUp", "drawerGap", "boxStep", "slides", "hingeEnd", "pullEdge", "pullTop", "twoPullsOver"];
const NO_FRONT = { type: "none", doors: 0, drawers: 3, hinge: "auto" };
const feature = physcad.panel && physcad.panel.feature;
let editId = feature ? feature.id : null;
let current = {}; // everything the feature keeps (hidden settings too)
let busy = false, again = false;

function show(p) {
  for (const k of NUMS) $(k).value = p[k];
  for (const k of SEGS) $(k).value = String(p[k]);
  current = p; showBay(); rows();
}
// ---- fronts, one bay at a time
let fronts = [];                       // the settings of every bay (kept while dividers change)
let selBay = 0;                        // the bay being edited (0-based), picked in the front view
const bayIndex = () => selBay;
function selectBay(i) { readBay(); current.fronts = fronts; selBay = i; showBay(); rows(); }
function showBay() {
  fronts = (current.fronts || []).map((f) => Object.assign({}, f));
  const f = fronts[bayIndex()] || NO_FRONT;
  $("frontType").value = f.type; $("doors").value = String(f.doors); $("drawers").value = f.drawers; $("hinge").value = f.hinge || "auto";
}
function readBay() {
  const i = bayIndex();
  while (fronts.length <= i) fronts.push(Object.assign({}, NO_FRONT));
  fronts[i] = { type: $("frontType").value, doors: Number($("doors").value), drawers: Number($("drawers").value), hinge: $("hinge").value || "auto" };
}
function read() {
  const p = Object.assign({}, current);
  for (const k of NUMS) p[k] = Number($(k).value);
  for (const k of SEGS) p[k] = $(k).value;
  p.shelfPins = p.shelfPins === "true";
  p.topDrawerAcross = p.topDrawerAcross === "true";
  p.hardware = p.hardware === "true";
  const nb = p.dividers + 1;
  while (fronts.length < nb) fronts.push(Object.assign({}, fronts[fronts.length - 1] || NO_FRONT));
  p.fronts = fronts.slice(0, nb);
  return p;
}
function rows() {
  const p = read();
  $("rowDado").hidden = p.joinery !== "dado";
  $("rowBack").hidden = p.back === "none";
  $("rowKick").hidden = !(p.toeKickHeight > 0);
  $("rowShelfType").hidden = !(p.shelves > 0);
  $("rowPins").hidden = !(p.shelves > 0) || p.shelfType !== "adjustable";
  const nb = p.dividers + 1, f = p.fronts[bayIndex()] || { type: "none" };
  if (selBay > nb - 1) { selBay = nb - 1; current.fronts = fronts; showBay(); }
  $("rowAllBays").hidden = nb < 2;
  $("bayLabel").textContent = nb < 2 ? "" : physcad.tx("Bay {0} of {1}: click a bay to set its fronts", selBay + 1, nb);
  const shown = draw(p);
  $("rowDoors").hidden = !(f.type === "doors" || f.type === "drawerDoors");
  // hinge side: for a bay with one door, when there's hardware
  $("rowHinge").hidden = !(p.hardware && shown && shown.doorsIn(selBay) === 1);
  $("rowDrawers").hidden = f.type !== "drawers";
  const any = (t) => (t === "drawer" && p.topDrawerAcross) || p.fronts.some((x) => x.type === t || (t === "drawer" && (x.type === "drawers" || x.type === "drawerDoors")));
  const anyFront = p.topDrawerAcross || p.fronts.some((x) => x.type !== "none");
  $("rowReveal").hidden = !anyFront; $("rowFrontT").hidden = !anyFront; $("rowStyle").hidden = !anyFront;
  $("hHardware").hidden = !anyFront; $("rowHardware").hidden = !anyFront; $("rowPull").hidden = !(anyFront && p.hardware); $("rowSlideH").hidden = !(p.hardware && any("drawer"));
  $("rowTopDrawer").hidden = !(p.topDrawerAcross || any("drawerDoors"));
  $("hDrawers").hidden = !any("drawer"); $("rowBoxT").hidden = !any("drawer"); $("rowSlide").hidden = !any("drawer");
  $("apply").textContent = physcad.tx(editId ? "Apply" : "Add");
  $("mode").textContent = editId ? physcad.tx("Editing {0}", (feature && feature.name) || physcad.tx("cabinet"))
    : physcad.tx("New cabinet: set it up, then Add.");
}
// ---- the front view: the cabinet as seen from the front, its fronts drawn; click a bay to edit it
const SVGNS = "http://www.w3.org/2000/svg";
function svgEl(tag, attrs, parent) {
  const e = document.createElementNS(SVGNS, tag);
  for (const k in attrs) e.setAttribute(k, String(attrs[k]));
  parent.appendChild(e); return e;
}
function draw(p) {
  const box = $("elev"); box.textContent = "";
  let n; try { n = wwNormalize(p); } catch (e) { return null; }
  // the parts; if this layout doesn't fit, the bare carcass (so bays can still be picked)
  let parts = null;
  for (const q of [n, Object.assign({}, n, { topDrawerAcross: false, fronts: n.fronts.map(() => ({ type: "none", doors: 0, drawers: 1 })) })]) {
    try { parts = wwParts(q); break; } catch (e) { /* try the next */ }
  }
  const W = n.width, H = n.height, pad = Math.max(W, H) * 0.02;
  const svg = svgEl("svg", { viewBox: [-pad, -pad, W + 2 * pad, H + 2 * pad].join(" "), preserveAspectRatio: "xMidYMid meet" }, box);
  const rect = (x0, z0, x1, z1, cls) => svgEl("rect", { x: x0, y: H - z1, width: Math.max(0, x1 - x0), height: Math.max(0, z1 - z0), class: cls }, svg);
  const line = (x0, z0, x1, z1, cls) => svgEl("line", { x1: x0, y1: H - z0, x2: x1, y2: H - z1, class: cls }, svg);
  rect(0, 0, W, H, "carcass");
  if (!parts) return null;
  // carcass boards seen from the front (back and drawer boxes left out), then the fronts over them
  const FRONTS = ["door", "drawerFront"];
  const divs = parts.filter((q) => q.role === "divider").map((q) => (q.box[0] + q.box[3]) / 2).sort((a, b) => a - b);
  const xs = [0].concat(divs, [W]);
  const bayOf = (x) => Math.max(0, xs.findIndex((v, j) => j < xs.length - 1 && x < xs[j + 1]));
  for (const q of parts) {
    if (q.group || q.role === "back" || FRONTS.includes(q.role)) continue;
    if (q.role === "shelf" && n.fronts[bayOf((q.box[0] + q.box[3]) / 2)].type !== "none") continue; // behind doors
    rect(q.box[0], q.box[2], q.box[3], q.box[5], "board");
  }
  const hw = parts.filter((q) => q.role === "hardware");
  for (const q of parts) if (FRONTS.includes(q.role)) {
    const [x0, , z0, x1, , z1] = q.box, w = x1 - x0, h = z1 - z0;
    rect(x0, z0, x1, z1, "front");
    if (hw.length) continue; // the real pulls and hinges are drawn below
    if (q.role === "drawerFront") { const l = Math.min(w / 3, 120); line((x0 + x1 - l) / 2, (z0 + z1) / 2, (x0 + x1 + l) / 2, (z0 + z1) / 2, "pull"); }
    else { // a door's pull on the edge toward the middle of its bay (right edge for a single door)
      const k = bayOf((x0 + x1) / 2);
      const mid = (xs[k] + xs[k + 1]) / 2, right = (x0 + x1) / 2 <= mid + 1;
      const px = right ? x1 - Math.min(40, w / 6) : x0 + Math.min(40, w / 6), l = Math.min(h / 4, 120), pz = z1 - Math.min(h / 4, 150);
      line(px, pz - l / 2, px, pz + l / 2, "pull");
    }
  }
  // hardware: each bar pull as a line between its holes, each hinge cup as a small circle
  for (const q of hw) {
    if (q.hw === "pull") line(q.line[0], q.line[1], q.line[2], q.line[3], "pull");
    else if (q.cyl && /^hinge/.test(q.hw)) svgEl("circle", { cx: q.cyl.at[0], cy: H - q.cyl.at[2], r: q.cyl.d / 2, class: "hinge" }, svg);
  }
  // the bays to click: between the dividers' centres, from the bottom to the drawer shelf (or the top)
  const shelf = parts.find((q) => q.key === "drawer_shelf");
  const z0 = n.toeKickHeight > 0 ? n.toeKickHeight : 0, z1 = shelf ? (shelf.box[2] + shelf.box[5]) / 2 : H;
  const nb = xs.length - 1, fs = Math.min(W / nb, z1 - z0) / 7;
  for (let i = 0; i < nb; i++) {
    const r = rect(xs[i], z0, xs[i + 1], z1, "hit" + (i === selBay && nb > 1 ? " sel" : ""));
    svgEl("title", {}, r).textContent = physcad.tx("Bay {0}", i + 1);
    r.addEventListener("click", () => selectBay(i));
    if (nb > 1) { const t = svgEl("text", { x: xs[i] + fs * 0.9, y: H - z1 + fs * 1.3, "font-size": fs }, svg); t.textContent = String(i + 1); }
  }
  const doors = parts.filter((q) => q.role === "door");
  return { doorsIn: (i) => doors.filter((q) => bayOf((q.box[0] + q.box[3]) / 2) === i).length };
}
function check(p) {
  try { wwParts(wwNormalize(p)); $("err").textContent = ""; return true; }
  catch (e) { $("err").textContent = e.message; return false; }
}

// live preview while editing an existing cabinet (one at a time; the latest values win)
async function preview() {
  rows();
  const p = read();
  if (!check(p) || !editId) return;
  if (busy) { again = true; return; }
  busy = true;
  try { await physcad.features.update(editId, wwNormalize(p), { preview: true }); }
  catch (e) { $("err").textContent = e.message; }
  finally { busy = false; if (again) { again = false; preview(); } }
}

async function init() {
  let p;
  if (editId) { const f = await physcad.features.get(editId); p = wwNormalize(f.params); $("name").value = f.name; }
  else {
    let system = await physcad.storage.get("system");
    if (system !== "imperial" && system !== "metric") system = ["in", "ft"].includes(physcad.units()) ? "imperial" : "metric";
    const last = await physcad.storage.get("last");
    p = Object.assign({}, last && last.system === system ? last : {}, { system, x: 0, y: 0, z: 0, rotation: 0 });
    if (!Array.isArray(p.fronts) || !p.fronts.length) p.fronts = [{ type: "doors" }];
    if (p.hardware === undefined) p.hardware = true; // new cabinets get hinges and pulls
    p = wwNormalize(p);
  }
  show(p);
  for (const k of NUMS) { $(k).addEventListener("input", preview); $(k).addEventListener("change", preview); }
  for (const k of SEGS) $(k).addEventListener("change", () => {
    if (k === "system") { // that system's stock sizes; the cabinet's size stays
      const d = wwNormalize({ system: $("system").value });
      for (const s of STOCK) $(s).value = d[s];
      current = Object.assign({}, current, { system: d.system });
      for (const k of HIDDEN_STOCK) current[k] = d[k];
      physcad.storage.set("system", d.system);
    }
    preview();
  });
  for (const k of ["frontType", "doors", "hinge"]) $(k).addEventListener("change", () => { readBay(); preview(); });
  for (const ev of ["input", "change"]) $("drawers").addEventListener(ev, () => { readBay(); preview(); });
  $("allBays").addEventListener("click", () => { readBay(); const f = fronts[bayIndex()]; fronts = fronts.map(() => Object.assign({}, f)); preview(); });
  $("apply").addEventListener("click", apply);
  $("dxf").addEventListener("click", async () => {
    try { await physcad.commands.run("exportDxf", { system: $("system").value }); }
    catch (e) { physcad.ui.toast(e.message, "error"); }
  });
  $("cutlist").addEventListener("click", async () => {
    try { await physcad.commands.run("cutList", { system: $("system").value }); }
    catch (e) { physcad.ui.toast(e.message, "error"); }
  });
}

async function apply() {
  const p = read();
  if (!check(p)) return;
  const n = wwNormalize(p), name = $("name").value.trim();
  $("apply").disabled = true;
  try {
    if (editId) await physcad.commands.run("updateCabinet", { id: editId, params: n, name: name || undefined });
    else {
      const r = await physcad.commands.run("addCabinet", { params: n, name: name || undefined });
      editId = r.id;
      await physcad.ui.toast(physcad.tx("{0} added in its own component: double-click its tile to change it", r.name), "success");
    }
    await physcad.storage.set("last", n);
    await physcad.panel.close();
  } catch (e) { $("err").textContent = e.message; }
  finally { $("apply").disabled = false; }
}

init().catch((e) => { $("err").textContent = e.message; });
