// Woodwork's main script (a Worker): commands for the palette, toolbar, panel and AI.
/// <reference path="../physcad-plugin.d.ts" />

async function wwSystem() {
  const s = await physcad.storage.get("system");
  if (s === "imperial" || s === "metric") return s;
  return ["in", "ft"].includes(physcad.units()) ? "imperial" : "metric";
}

const PARAMS_SCHEMA = {
  type: "object",
  description: "Cabinet settings. Lengths in mm. Anything left out takes the unit system's default.",
  properties: {
    system: { type: "string", enum: ["imperial", "metric"], description: "Stock sizes and cut-list units" },
    width: { type: "number" }, height: { type: "number" }, depth: { type: "number" },
    thickness: { type: "number", description: "Carcass board thickness" },
    backThickness: { type: "number" },
    joinery: { type: "string", enum: ["butt", "dado"] },
    dadoDepth: { type: "number" },
    back: { type: "string", enum: ["inset", "overlay", "none"] },
    top: { type: "string", enum: ["full", "rails", "none"] },
    toeKickHeight: { type: "number", description: "0 for no toe kick" },
    toeKickSetback: { type: "number" },
    dividers: { type: "integer", minimum: 0, maximum: 20 },
    shelves: { type: "integer", minimum: 0, maximum: 20, description: "Shelves in each bay" },
    shelfType: { type: "string", enum: ["adjustable", "fixed"] },
    shelfPins: { type: "boolean" },
    x: { type: "number" }, y: { type: "number" }, z: { type: "number" },
    rotation: { type: "number", description: "Degrees about Z" },
    fronts: {
      type: "array", description: "Fronts (slab doors and drawers), one entry per bay (left to right; bays = dividers + 1). New cabinets default to doors.",
      items: { type: "object", properties: {
        type: { type: "string", enum: ["none", "doors", "drawers", "drawerDoors"], description: "drawerDoors: one drawer over doors" },
        doors: { type: "integer", enum: [0, 1, 2], description: "0: auto (2 when the bay is wider than 620 mm)" },
        drawers: { type: "integer", minimum: 1, maximum: 8, description: "Equal drawers (type drawers)" },
        hinge: { type: "string", enum: ["auto", "left", "right"], description: "Hinge side of a single door (auto: left, right in the last of several bays)" } } },
    },
    frontStyle: { type: "string", enum: ["full", "half", "inset"], description: "full: overlay covering the cabinet's edges; half: overlay covering half the sides (bays still meet at a divider's centre); inset: in the openings, flush with the front, a reveal all round" },
    topDrawerAcross: { type: "boolean", description: "One drawer across the top of every bay (topDrawerHeight tall), on a fixed drawer shelf; the bays' fronts go under it" },
    hardware: { type: "boolean", description: "Euro cup hinges, bar pulls and side-mount drawer slides: cup, dowel, plate and pull holes in the boards, simple 3D hinges and pulls, slide notes, and a hardware list. New cabinets default to true." },
    slideHeight: { type: "number", description: "Drawer slides' centre line up from the drawer box's bottom edge (mm)" },
    pullSpacing: { type: "number", description: "Bar pull hole centres (mm): 96, 128, 160 ... or 76.2, 95.25 (3 3/4\"), 127 ..." },
    reveal: { type: "number", description: "Gap between fronts" },
    frontThickness: { type: "number" },
    topDrawerHeight: { type: "number", description: "Front height of the drawer in drawerDoors bays" },
    boxThickness: { type: "number", description: "Drawer box side, front and back thickness" },
    slideClearance: { type: "number", description: "Each side of a drawer box, for its slide" },
  },
};

async function wwFill(params) {
  const p = Object.assign({}, params || {});
  if (!p.system) p.system = await wwSystem();
  const n = wwNormalize(p);
  wwParts(n); // throws a plain message if the sizes don't fit
  return n;
}

// ---- Components: each cabinet lives in a component of its own (its tile there too, so boards an edit adds follow).
async function wwDoc() { return physcad.model.document(); }

/** A free name: the one asked for, else "Cabinet N" after the highest number used by cabinets or components. */
function wwFreeName(doc, wanted) {
  const used = new Set(doc.components.map((c) => c.name).concat(doc.timeline.map((t) => t.name)));
  if (wanted && String(wanted).trim()) {
    const w = String(wanted).trim();
    if (!used.has(w)) return w;
    for (let k = 2; ; k++) if (!used.has(w + " (" + k + ")")) return w + " (" + k + ")";
  }
  let n = 0;
  for (const s of used) { const m = /^Cabinet (\d+)$/.exec(s); if (m) n = Math.max(n, Number(m[1])); }
  return "Cabinet " + (n + 1);
}

/** Make a component (inside `parent`), and return its id; the active component is left as it was. */
async function wwNewComponent(name, parent) {
  const c = await physcad.commands.run("component.create", { name, parent, activate: false });
  return c.id;
}

/** Add a cabinet in a new component of its own. Returns { id, name, component }. */
async function wwAddCabinet(params, name, own = true) {
  params = Object.assign({}, params || {});
  if (params.fronts === undefined) params.fronts = [{ type: "doors" }]; // doors unless told otherwise
  if (params.hardware === undefined) params.hardware = true; // and hinges and pulls (older cabinets keep none)
  const p = await wwFill(params);
  const doc = await wwDoc();
  const active = doc.activeComponent || "root";
  // a new cabinet's component goes in the active one, unless that belongs to a cabinet: then beside it
  let parent = active;
  if (doc.timeline.some((x) => x.type === "plugin" && x.kind === "cabinet" && x.component === active)) {
    const c = doc.components.find((x) => x.id === active);
    parent = (c && c.parent) || "root";
  }
  name = wwFreeName(doc, name);
  let comp = active;
  if (own) {
    comp = await wwNewComponent(name, parent);
    await physcad.commands.run("component.activate", { id: comp });
  }
  let id;
  try { id = await physcad.features.add("cabinet", p); }
  finally { if (own) await physcad.commands.run("component.activate", { id: active }); }
  await physcad.commands.run("feature.rename", { id, name });
  return { id, name, component: comp, params: p };
}

/** Rename a cabinet's tile, and its component when that component is its own. */
async function wwRename(id, name) {
  const doc = await wwDoc();
  const t = doc.timeline.find((x) => x.id === id);
  if (!t) throw new Error("No feature " + id);
  if (!name || name === t.name) return t.name;
  name = wwFreeName(doc, name);
  await physcad.commands.run("feature.rename", { id, name });
  const comp = doc.components.find((c) => c.id === t.component);
  const sharers = doc.timeline.filter((x) => x.component === t.component && x.type === "plugin" && x.kind === "cabinet");
  if (comp && comp.id !== "root" && sharers.length === 1 && comp.name === t.name) {
    await physcad.commands.run("component.update", { id: comp.id, patch: { name } });
    // the component's own tile on the timeline (the one that created it) gets the name too
    const made = doc.timeline.find((x) => x.type === "component" && x.created === comp.id);
    if (made) await physcad.commands.run("feature.rename", { id: made.id, name });
  }
  return name;
}

physcad.commands.register({
  id: "addCabinet",
  title: "Add cabinet",
  description: "Add a cabinet carcass (sides, bottom, top, back, toe kick, dividers, shelves) as one editable timeline feature, in a new component of its own (inside the active component). name: its name (default Cabinet N). ownComponent false: put it in the active component instead. Returns its feature id, name and component.",
  params: { type: "object", properties: { params: PARAMS_SCHEMA, name: { type: "string" }, ownComponent: { type: "boolean" } }, additionalProperties: false },
  async run({ params, name, ownComponent = true }) {
    return wwAddCabinet(params, name, ownComponent);
  },
});

physcad.commands.register({
  id: "updateCabinet",
  title: "Change cabinet",
  description: "Change some settings of a cabinet feature (the rest stay as they are). name: rename it (and its own component).",
  params: { type: "object", required: ["id"], properties: { id: { type: "string" }, params: PARAMS_SCHEMA, name: { type: "string" } }, additionalProperties: false },
  async run({ id, params, name }) {
    const f = await physcad.features.get(id);
    const p = await wwFill(Object.assign({}, f.params, params || {}));
    await physcad.features.update(id, p);
    const n = name ? await wwRename(id, name) : f.name;
    return { id, name: n, params: p };
  },
});

physcad.commands.register({
  id: "organize",
  title: "Cabinets into components",
  description: "Put every cabinet that doesn't have a component of its own into a new one named after it (inside the component it was in). Its boards move with it, and stay there when it changes.",
  async run() {
    const doc = await wwDoc();
    const cabs = doc.timeline.filter((t) => t.type === "plugin" && t.kind === "cabinet");
    const moved = [];
    for (const t of cabs) {
      const comp = doc.components.find((c) => c.id === t.component);
      const sharers = cabs.filter((x) => x.component === t.component);
      const ownAlready = comp && comp.id !== "root" && sharers.length === 1 && !doc.timeline.some((x) => x.component === t.component && x.type !== "component" && x.id !== t.id);
      if (ownAlready) continue;
      const id = await wwNewComponent(t.name, t.component || "root");
      await physcad.commands.run("timeline.edit", { id: t.id, patch: { component: id } });
      moved.push({ id: t.id, name: t.name, component: id });
    }
    await physcad.ui.toast(moved.length ? physcad.tx("{0} cabinets put in components of their own", moved.length) : physcad.tx("Every cabinet already has its own component"), "success");
    return { moved };
  },
});

physcad.commands.register({
  id: "listCabinets",
  title: "List cabinets",
  description: "The cabinet features in the open document with their settings and boards.",
  async run() {
    const fs = (await physcad.features.list()).filter((f) => f.kind === "cabinet");
    return fs.map((f) => {
      let parts = null, error = f.error || null;
      try { parts = wwParts(wwNormalize(f.params)).filter((q) => q.role !== "hardware").map((q) => Object.assign({ name: q.name }, wwBoardSize(q))); } catch (e) { error = e.message; }
      return { id: f.id, name: f.name, suppressed: !!f.suppressed, params: f.params, boards: parts, error };
    });
  },
});

physcad.commands.register({
  id: "cutList",
  title: "Cabinet cut list",
  description: "Make a cut list (CSV) of the cabinets in the document, with their hinges and pulls, and offer to save it. system: imperial (inches, fractions) or metric (mm); default the saved choice. save false: only return the rows.",
  params: { type: "object", properties: { system: { type: "string", enum: ["imperial", "metric"] }, save: { type: "boolean" }, ids: { type: "array", items: { type: "string" } } }, additionalProperties: false },
  async run({ system, save = true, ids } = {}) {
    let fs = (await physcad.features.list()).filter((f) => f.kind === "cabinet" && !f.suppressed);
    if (ids && ids.length) fs = fs.filter((f) => ids.includes(f.id));
    if (!fs.length) throw new Error(physcad.tx("There are no cabinets in this document"));
    if (!system) { // the cabinets' own system when they all agree, else the saved choice
      const own = [...new Set(fs.map((f) => wwNormalize(f.params).system))];
      system = own.length === 1 ? own[0] : await wwSystem();
    }
    const cl = wwCutList(fs.map((f) => ({ name: f.name, params: f.params })), system);
    const csv = wwCutListCsv(cl, system);
    let saved = null;
    if (save) {
      const doc = await physcad.document.current().catch(() => null);
      const base = (doc && doc.name ? doc.name.replace(/\.[^.]+$/, "") + " " : "") + "cut list.csv";
      saved = await physcad.files.save(base, csv);
      if (saved.saved) await physcad.ui.toast(physcad.tx("Cut list saved: {0} boards", cl.rows.reduce((a, r) => a + r.qty, 0)), "success");
    }
    return {
      system, saved,
      rows: cl.rows.map((r) => ({ cabinet: r.cabinet, part: r.part, qty: r.qty, length: wwFormat(r.length, system), width: wwFormat(r.width, system), thickness: wwFormat(r.thickness, system), material: r.material, notes: r.notes })),
      sheets: cl.sheets.map((s) => ({ stock: s.stock, sheets: s.sheets })),
      hardware: cl.hardware,
    };
  },
});

physcad.commands.register({
  id: "exportDxf",
  title: "Cabinet DXF files (CNC)",
  description: "Write a DXF file for every board of the cabinets into a folder the person picks, for CNC: each board flat, grain along X, its most-machined face up. Layers: OUTLINE (cut through), POCKET_<depth> (dados, rabbets, grooves), DRILL_D<dia>_<depth|THRU> (shelf-pin holes); machining on the other face on the same layers ending _B. Identical boards share one file, its count in the name (x2); every file goes in the picked folder, named for its material and thickness first (\"Carcass 3-4in - Kitchen base - Left side.dxf\"). system: imperial (inches) or metric (mm); default the cabinets' own. ids: only these cabinets.",
  params: { type: "object", properties: { system: { type: "string", enum: ["imperial", "metric"] }, ids: { type: "array", items: { type: "string" } } }, additionalProperties: false },
  async run({ system, ids } = {}) {
    let fs = (await physcad.features.list()).filter((f) => f.kind === "cabinet" && !f.suppressed);
    if (ids && ids.length) fs = fs.filter((f) => ids.includes(f.id));
    if (!fs.length) throw new Error(physcad.tx("There are no cabinets in this document"));
    if (!system) {
      const own = [...new Set(fs.map((f) => wwNormalize(f.params).system))];
      system = own.length === 1 ? own[0] : await wwSystem();
    }
    const files = wwDxfFiles(fs.map((f) => ({ name: f.name, params: f.params })), system);
    const folder = await physcad.files.pickFolder();
    if (!folder) return { cancelled: true };
    // all in the picked folder, the material first in each name (plugins can't make subfolders)
    const sep = folder.includes("\\") ? "\\" : "/", written = [];
    for (const f of files) {
      const path = folder + sep + f.folder + " - " + f.name;
      await physcad.files.write(path, f.text);
      written.push({ path, qty: f.qty });
    }
    const boards = files.reduce((a, f) => a + f.qty, 0);
    await physcad.ui.toast(physcad.tx("{0} DXF files written ({1} boards)", files.length, boards), "success");
    return { folder, system, files: written, boards };
  },
});

physcad.commands.register({
  id: "setUnits",
  title: "Woodwork units",
  description: "Choose imperial (3/4\" stock, inch cut lists) or metric (18 mm stock, mm cut lists) for new cabinets and cut lists.",
  params: { type: "object", required: ["system"], properties: { system: { type: "string", enum: ["imperial", "metric"] } }, additionalProperties: false },
  async run({ system }) {
    if (system !== "imperial" && system !== "metric") throw new Error("system: imperial or metric");
    await physcad.storage.set("system", system);
    return { system };
  },
});

physcad.commands.register({ id: "open", title: "Cabinet", description: "Open the cabinet panel.", run: () => physcad.ui.openPanel("cabinet") });
physcad.ui.addToolbarButton({ command: "open", tip: physcad.tx("Cabinet") });
