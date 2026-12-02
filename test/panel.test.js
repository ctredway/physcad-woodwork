// node test/panel.test.js : the cabinet panel (panel.js) on a stand-in page, no PhysCAD or browser needed.
// It checks the front view and picking bays: what's drawn, which bay is edited, and that each bay keeps its own fronts.
const fs = require("fs"), path = require("path"), vm = require("vm");
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL panel:", m); } };

// ---- a minimal page: elements keep attributes, children, listeners and a value
function El(tag) { this.tag = tag; this.attrs = {}; this.children = []; this.listeners = {}; this.value = ""; this.hidden = false; this.disabled = false; this._t = ""; }
El.prototype.setAttribute = function (k, v) { this.attrs[k] = v; };
El.prototype.appendChild = function (c) { this.children.push(c); return c; };
El.prototype.addEventListener = function (ev, f) { (this.listeners[ev] = this.listeners[ev] || []).push(f); };
El.prototype.fire = function (ev) { for (const f of this.listeners[ev] || []) f(); };
Object.defineProperty(El.prototype, "textContent", { get() { return this._t; }, set(v) { this._t = v; if (v === "") this.children = []; } });
const els = {};
const document = { getElementById: (id) => (els[id] = els[id] || new El(id)), createElementNS: (ns, tag) => new El(tag) };
const physcad = {
  panel: null, units: () => "in", tx: (s, ...a) => s.replace(/\{(\d)\}/g, (m, i) => a[i]),
  storage: { get: async () => null, set: async () => {} }, features: {}, commands: {}, ui: {},
};
const ctx = { document, physcad, console }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "panel.js"), "utf8") + ";this.read=read;", ctx);

// ---- helpers
const svg = () => els.elev.children[0];
const ofClass = (c) => (svg() ? svg().children.filter((e) => e.attrs.class === c) : []);
const hits = () => (svg() ? svg().children.filter((e) => /^hit/.test(e.attrs.class || "")) : []);
const selected = () => hits().findIndex((h) => / sel$/.test(h.attrs.class));
const setNum = (id, v) => { els[id].value = v; els[id].fire("change"); };
const setSeg = (id, v) => { els[id].value = String(v); els[id].fire("change"); };
const click = (i) => hits()[i].fire("click");

setTimeout(() => {
  // a new cabinet: one bay of doors, nothing to pick
  ok(svg() && svg().tag === "svg", "the front view is drawn");
  ok(hits().length === 1 && selected() === -1, "one bay, not highlighted");
  ok(ofClass("front").length === 1 && ofClass("pull").length === 1, "one door with a pull");
  ok(els.bayLabel.textContent === "", "no bay line for one bay");
  ok(els.rowAllBays.hidden, "no 'same for every bay' for one bay");

  // hardware: on for a new cabinet; the real pull and the hinge cups are drawn
  ok(ctx.read().hardware === true, "a new cabinet has hinges and pulls");
  const circles = () => svg().children.filter((e) => e.tag === "circle");
  const W0 = Number(els.width.value);
  ok(circles().length === 2 && circles().every((c) => Number(c.attrs.cx) < W0 / 2), "two hinge cups, on the left (Auto)");
  ok(!els.rowHinge.hidden && !els.rowPull.hidden, "hinge side and pull centres shown");
  let pl = ofClass("pull")[0];
  ok(Math.abs(Number(pl.attrs.y2) - Number(pl.attrs.y1) + 95.25) < 1e-6 && Number(pl.attrs.x1) > W0 / 2, "the pull: 3 3/4\" centres, on the right edge");
  setSeg("hinge", "right");
  ok(ctx.read().fronts[0].hinge === "right" && circles().every((c) => Number(c.attrs.cx) > W0 / 2), "hinges moved to the right");
  ok(Number(ofClass("pull")[0].attrs.x1) < W0 / 2, "and the pull to the left");
  setNum("pullSpacing", 128);
  pl = ofClass("pull")[0];
  ok(Math.abs(Number(pl.attrs.y2) - Number(pl.attrs.y1) + 128) < 1e-6, "pull centres follow the setting");
  ok(els.rowSlideH.hidden, "no slide height without drawers");
  setSeg("frontType", "drawers"); setNum("drawers", 2); els.drawers.fire("input");
  ok(!els.rowSlideH.hidden && Math.abs(Number(els.slideHeight.value) - 25.4) < 1e-9, "slide height shown for drawers, 1\"");
  setNum("slideHeight", 40);
  ok(ctx.read().slideHeight === 40, "slide height read back");
  setNum("slideHeight", 25.4); setSeg("frontType", "doors");
  setSeg("hinge", "auto"); setNum("pullSpacing", 95.25);
  setSeg("hardware", "false");
  ok(circles().length === 0 && ofClass("pull").length === 1 && els.rowPull.hidden && els.rowHinge.hidden, "hardware off: no hinges, a sketched pull, rows hidden");
  setSeg("hardware", "true");
  setSeg("doors", "2");
  ok(els.rowHinge.hidden && circles().length === 4, "two doors: hinges on both outer edges, no hinge-side row");
  setSeg("doors", "0");

  // front style: inset doors sit inside the carcass, half overlay leaves half of each side showing
  const doorX = () => Number(ofClass("front")[0].attrs.x);
  ok(Math.abs(doorX() - 1.5875) < 1e-6, "full overlay door at 1/16\"");
  setSeg("frontStyle", "half");
  ok(ctx.read().frontStyle === "half" && Math.abs(doorX() - 11.1125) < 1e-6, "half overlay door at 7/16\"");
  setSeg("frontStyle", "inset");
  ok(Math.abs(doorX() - 22.225) < 1e-6 && circles().length === 2, "inset door at 7/8\", hinges drawn: " + doorX() + " " + circles().length + " " + els.err.textContent);
  setSeg("frontStyle", "full");
  setSeg("frontType", "none");
  ok(els.rowStyle.hidden, "no style row without fronts");
  setSeg("frontType", "doors");

  // three bays: bay 1 picked, each a door
  setNum("dividers", 2); setNum("width", 1371.6);
  ok(hits().length === 3 && selected() === 0, "three bays, the first picked");
  ok(els.bayLabel.textContent.startsWith("Bay 1 of 3"), "bay line: " + els.bayLabel.textContent);
  ok(ofClass("front").length === 3, "a door in each bay");
  const xs = hits().map((h) => Number(h.attrs.x));
  ok(xs[0] === 0 && xs[1] > xs[0] && xs[2] > xs[1], "bays left to right");

  // pick bay 3 and make it 3 drawers; bays 1 and 2 keep their doors
  click(2);
  ok(selected() === 2 && els.bayLabel.textContent.startsWith("Bay 3 of 3"), "bay 3 picked");
  setSeg("frontType", "drawers"); setNum("drawers", 3); els.drawers.fire("input");
  let f = ctx.read().fronts.map((x) => x.type);
  ok(f.join() === "doors,doors,drawers", "only bay 3 changed: " + f);
  ok(ofClass("front").length === 5, "2 doors + 3 drawer fronts drawn, got " + ofClass("front").length);
  ok(!els.rowDrawers.hidden && els.rowDoors.hidden, "drawer rows shown for a drawer bay");

  // back to bay 1: its own settings show, bay 3 keeps drawers
  click(0);
  ok(els.frontType.value === "doors", "bay 1 shows doors");
  ok(els.rowDrawers.hidden && !els.rowDoors.hidden, "door rows shown for a door bay");
  ok(ctx.read().fronts[2].type === "drawers" && ctx.read().fronts[2].drawers === 3, "bay 3 still 3 drawers");

  // shelves show only in open bays
  setNum("shelves", 1);
  const boardsShut = ofClass("board").length;
  setSeg("frontType", "none");
  ok(ofClass("board").length === boardsShut + 1, "an open bay's shelf is drawn");

  // the drawer across the top: one more front, and the bays to pick stop under it
  setSeg("frontType", "doors");
  const H = Number(els.height.value), before = ofClass("front").length;
  setSeg("topDrawerAcross", "true");
  ok(ofClass("front").length === before + 1, "the drawer across is drawn");
  const top = Math.min(...hits().map((h) => Number(h.attrs.y)));
  ok(top > 100, "bays stop under the drawer across (top at " + top + " of " + H + ")");
  ok(!els.rowTopDrawer.hidden && !els.hDrawers.hidden, "drawer rows shown for the drawer across");

  // a layout that doesn't fit: the error shows, and the bays can still be picked
  click(2); setNum("drawers", 8); els.drawers.fire("input"); setNum("height", 500);
  ok(els.err.textContent !== "", "error shown for 8 drawers in a short cabinet");
  ok(hits().length === 3, "bays still drawn when the layout doesn't fit");
  click(1);
  ok(selected() === 1, "a bay can be picked while the layout doesn't fit");
  setNum("height", 876.3); setNum("drawers", 3);

  // same for every bay
  click(2); els.allBays.fire("click");
  f = ctx.read().fronts.map((x) => x.type);
  ok(f.every((x) => x === "drawers"), "same for every bay: " + f);

  // fewer bays: the pick moves to a bay that still exists
  setNum("dividers", 0);
  ok(hits().length === 1 && els.bayLabel.textContent === "", "back to one bay");
  ok(ctx.read().fronts.length === 1, "one front setting for one bay");

  console.log("panel:", fails ? fails + " FAILED" : "all passed");
  process.exit(fails ? 1 : 0);
}, 50);
