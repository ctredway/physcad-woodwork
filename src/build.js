// The "cabinet" feature's build script: PhysCAD runs it in its engine whenever the feature's settings change.
function build(params, api) {
  return { bodies: wwBodies(params) };
}
