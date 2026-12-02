// The cabinet panel: a new cabinet (toolbar button) or the one being edited (double-click on its tile).
/// <reference path="../physcad-plugin.d.ts" />
const $ = (id) => document.getElementById(id);
const NUMS = ["width", "height", "depth", "thickness", "dadoDepth", "backThickness", "toeKickHeight", "toeKickSetback", "dividers", "shelves", "x", "y", "z", "rotation"];
const SEGS = ["system", "joinery", "top", "back", "shelfType", "shelfPins"];
const STOCK = ["thickness", "backThickness", "dadoDepth", "toeKickHeight", "toeKickSetback"];
const feature = physcad.panel && physcad.panel.feature;
let editId = feature ? feature.id : null;
let current = {}; // everything the feature keeps (hidden settings too)
let busy = false, again = false;

function show(p) {
  for (const k of NUMS) $(k).value = p[k];
  for (const k of SEGS) $(k).value = String(p[k]);
  current = p; rows();
}
function read() {
  const p = Object.assign({}, current);
  for (const k of NUMS) p[k] = Number($(k).value);
  for (const k of SEGS) p[k] = $(k).value;
  p.shelfPins = p.shelfPins === "true";
  return p;
}
function rows() {
  const p = read();
  $("rowDado").hidden = p.joinery !== "dado";
  $("rowBack").hidden = p.back === "none";
  $("rowKick").hidden = !(p.toeKickHeight > 0);
  $("rowShelfType").hidden = !(p.shelves > 0);
  $("rowPins").hidden = !(p.shelves > 0) || p.shelfType !== "adjustable";
  $("apply").textContent = physcad.tx(editId ? "Apply" : "Add");
  $("mode").textContent = editId ? physcad.tx("Editing {0}", (feature && feature.name) || physcad.tx("cabinet"))
    : physcad.tx("New cabinet: set it up, then Add.");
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
    p = wwNormalize(Object.assign({}, last && last.system === system ? last : {}, { system, x: 0, y: 0, z: 0, rotation: 0 }));
  }
  show(p);
  for (const k of NUMS) { $(k).addEventListener("input", preview); $(k).addEventListener("change", preview); }
  for (const k of SEGS) $(k).addEventListener("change", () => {
    if (k === "system") { // that system's stock sizes; the cabinet's size stays
      const d = wwNormalize({ system: $("system").value });
      for (const s of STOCK) $(s).value = d[s];
      current = Object.assign({}, current, { system: d.system, sheet: d.sheet, shelfSetback: d.shelfSetback, shelfClearance: d.shelfClearance, railDepth: d.railDepth });
      physcad.storage.set("system", d.system);
    }
    preview();
  });
  $("apply").addEventListener("click", apply);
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
