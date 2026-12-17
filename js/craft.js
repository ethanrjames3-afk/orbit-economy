/* Procedural 3D spacecraft models, built at TRUE SCALE from primitives (1 unit = 1 metre;
 * globe.js scales them by 1/6,371,000 into scene units).
 * They are approximate shapes, not engineering models:
 *  - ISS and Tiangong follow published overall dimensions (see NOTES below).
 *  - Every other object gets a clearly labelled generic shape; we do not invent per-satellite detail.
 * Model frame: +x = along-track (velocity), +y = zenith (away from Earth), +z = orbit normal.
 * Solar arrays sit on pivots that globe.js turns towards the Sun each frame.
 */
(function (root) {
  'use strict';

  function cellTexture(base, line) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = base; g.fillRect(0, 0, 64, 64);
    g.strokeStyle = line; g.lineWidth = 2;
    for (let k = 0; k <= 64; k += 16) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 64); g.stroke(); g.beginPath(); g.moveTo(0, k); g.lineTo(64, k); g.stroke(); }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  let TEX = null;
  function tex() {
    if (!TEX) TEX = { amber: cellTexture('#6b4a1c', '#a8823f'), blue: cellTexture('#13284f', '#3a5f9c') };
    return TEX;
  }
  const mats = {};
  function mat(key) {
    if (mats[key]) return mats[key];
    const P = THREE.MeshPhongMaterial;
    const m = {
      white: () => new P({ color: 0xe4e6e8, emissive: 0x23272c, shininess: 30 }),
      grey: () => new P({ color: 0x9aa3ad, emissive: 0x15191d, shininess: 40 }),
      dark: () => new P({ color: 0x4a5058, emissive: 0x101316, shininess: 20 }),
      gold: () => new P({ color: 0xc9a24a, emissive: 0x2a2110, shininess: 80 }),
      radiator: () => new P({ color: 0xf4f4f2, emissive: 0x2c2c2c, shininess: 10, side: THREE.DoubleSide }),
    }[key]();
    return (mats[key] = m);
  }
  function arrayMat(kind, lenM, widM) {
    const t = tex()[kind].clone(); t.needsUpdate = true;
    t.repeat.set(Math.max(1, Math.round(lenM / 2)), Math.max(1, Math.round(widM / 2)));
    return new THREE.MeshPhongMaterial({ map: t, color: 0xcfcfcf, emissive: 0x0d0f14, specular: 0x1a1a1a, shininess: 25, side: THREE.DoubleSide });
  }

  // Cylinder along an axis ('x' | 'y' | 'z'), from a to b along that axis, centred at (u, v) on the other two.
  function cyl(group, axis, a, b, r, at, material, r2) {
    const len = Math.abs(b - a), mid = (a + b) / 2;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r2 != null ? r2 : r, r, len, 24), material);
    if (axis === 'x') { m.rotation.z = -Math.PI / 2; m.position.set(mid, at[0], at[1]); }
    else if (axis === 'z') { m.rotation.x = Math.PI / 2; m.position.set(at[0], at[1], mid); }
    else m.position.set(at[0], mid, at[1]);
    group.add(m); return m;
  }
  function box(group, sx, sy, sz, x, y, z, material) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
    m.position.set(x, y, z); group.add(m); return m;
  }

  /* An array pivot rotates about the model's z axis (and optionally about its own long axis)
   * so the panel normal (pivot +y) faces the Sun. lengthAxis says which pivot axis the wing runs along. */
  function arrayPivot(group, x, y, z, lengthAxis, tilt) {
    const p = new THREE.Object3D(); p.position.set(x, y, z);
    p.userData = { sunTrack: true, lengthAxis, tilt: !!tilt };
    group.add(p); return p;
  }
  // Two wings either side of the pivot along its x axis, with a gap for the mast.
  function wingPair(pivot, wingLen, wingWid, gap, kind, along) {
    const material = arrayMat(kind, wingLen, wingWid);
    for (const s of [-1, 1]) {
      const g = along === 'z' ? new THREE.BoxGeometry(wingWid, 0.06, wingLen) : new THREE.BoxGeometry(wingLen, 0.06, wingWid);
      const m = new THREE.Mesh(g, material);
      if (along === 'z') m.position.z = s * (gap / 2 + wingLen / 2); else m.position.x = s * (gap / 2 + wingLen / 2);
      pivot.add(m);
    }
    const mast = along === 'z' ? new THREE.BoxGeometry(0.25, 0.25, gap + 2 * wingLen) : new THREE.BoxGeometry(gap + 2 * wingLen, 0.25, 0.25);
    pivot.add(new THREE.Mesh(mast, mat('dark')));
  }

  /* ---------- ISS ----------
   * NASA facts page: 109 m end to end, 94 m truss, 73 m across each pair of longitudinally aligned arrays,
   * eight main solar arrays. Wing width (about 12 m) and module placement are approximate. Attitude modelled as the usual XVV/LVLH flight attitude:
   * modules along the velocity vector, truss perpendicular to the orbit plane. */
  function buildISS() {
    const g = new THREE.Group(), W = mat('white'), G = mat('grey');
    // US segment (forward, +x) and Russian segment (aft, -x), all on the x axis.
    cyl(g, 'x', 19.7, 21.6, 1.0, [0, 0], G, 0.7);        // PMA-2 docking adapter
    cyl(g, 'x', 12.5, 19.7, 2.2, [0, 0], W);             // Harmony (Node 2)
    cyl(g, 'x', 4.0, 12.5, 2.15, [0, 0], W);             // Destiny
    cyl(g, 'x', -1.0, 4.0, 2.25, [0, 0], W);             // Unity (Node 1)
    cyl(g, 'x', -3.0, -1.0, 1.0, [0, 0], G);             // PMA-1
    cyl(g, 'x', -15.6, -3.0, 2.05, [0, 0], G);           // Zarya
    cyl(g, 'x', -28.7, -15.6, 2.1, [0, 0], G, 1.4);      // Zvezda
    cyl(g, 'z', -13.4, -2.2, 2.2, [16, 0], W);           // Kibo (port of Harmony)
    cyl(g, 'z', 2.2, 9.1, 2.25, [16, 0], W);             // Columbus (starboard of Harmony)
    cyl(g, 'z', -9.0, -2.25, 2.2, [1.5, 0], W);          // Tranquility (Node 3)
    cyl(g, 'y', -3.6, -2.2, 1.5, [1.5, -5.6], W);        // Cupola, nadir of Tranquility
    cyl(g, 'y', -15.0, -2.0, 2.1, [-17.5, 0], G);        // Nauka, nadir
    const zvezdaArr = arrayPivot(g, -24, 0, 0, 'z', false); // Zvezda's own small arrays
    wingPair(zvezdaArr, 10.6, 3.3, 4.4, 'blue', 'z');
    // Integrated truss, 94 m along z, above Destiny.
    box(g, 4.2, 3.6, 94, 8, 5.0, 0, G);
    // Main radiators (three panels each side), white, hanging aft of the truss.
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) box(g, 23, 0.12, 3.2, 8 - 13, 5.0 - 1.6 - k * 0.9, s * (12 + k * 3.5), mat('radiator'));
    // Four solar array assemblies (P6, P4, S4, S6), two wings each, turned to the Sun.
    // Outer edges at +/-54.5 m give NASA's 109 m end to end; 2 x 34.5 m + 4 m mast gap gives 73 m.
    for (const zc of [-48.7, -36.5, 36.5, 48.7]) {
      const p = arrayPivot(g, 8, 5.0, zc, 'x', true);
      wingPair(p, 34.5, 11.6, 4.0, 'amber', 'x');
    }
    return g;
  }

  /* ---------- Tiangong ----------
   * Wikipedia (citing CMSA): Tianhe 16.6 m long, Wentian and Mengtian 17.9 m, all 4.2 m in diameter; the
   * station is about 55.6 m long and 39 m across. Modelled as the T shape: Tianhe along the velocity vector,
   * the labs either side of its forward node (about 39 m tip to tip), and the labs' large arrays spanning
   * about 55.6 m parallel to Tianhe. Array placement and Tianhe's own arrays are approximate. */
  function buildTiangong() {
    const g = new THREE.Group(), W = mat('white'), G = mat('grey');
    cyl(g, 'x', -6.9, 2.0, 2.1, [0, 0], W);              // Tianhe large section
    cyl(g, 'x', 2.0, 7.0, 1.4, [0, 0], W);               // Tianhe small section (node ends at 9.7: 16.6 m)
    const node = new THREE.Mesh(new THREE.SphereGeometry(1.4, 20, 14), G); node.position.set(8.3, 0, 0); g.add(node);
    cyl(g, 'z', 1.4, 19.3, 2.1, [8.3, 0], W);            // Wentian (starboard)
    cyl(g, 'z', -19.3, -1.4, 2.1, [8.3, 0], W);          // Mengtian (port)
    // Tianhe's arrays, mid-body, wings along z.
    const th = arrayPivot(g, -3, 0, 0, 'z', false);
    wingPair(th, 12.5, 3.0, 4.6, 'blue', 'z');
    // Lab arrays near the outer ends, wings along x (about 55 m span each).
    for (const s of [-1, 1]) {
      const p = arrayPivot(g, 8.3, 0, s * 15.5, 'x', true);
      wingPair(p, 26.3, 4.2, 3.0, 'blue', 'x');
    }
    return g;
  }

  /* ---------- generic shapes (explicitly not the real spacecraft) ---------- */
  function buildGeneric(bus, span, dish) {
    const g = new THREE.Group();
    box(g, bus[0], bus[1], bus[2], 0, 0, 0, mat('gold'));
    const p = arrayPivot(g, 0, 0, 0, 'z', false);
    const wing = (span - bus[2]) / 2 - 0.4;
    wingPair(p, wing, Math.min(bus[0] * 1.4, wing / 2.2), bus[2] + 0.8, 'blue', 'z');
    if (dish) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(dish, 20, 10, 0, Math.PI * 2, 0, Math.PI / 4), mat('white'));
      d.material = d.material.clone(); d.material.side = THREE.DoubleSide;
      d.rotation.x = Math.PI; d.position.set(bus[0] / 2 + 0.2, -bus[1] / 2, 0);
      g.add(d);
    }
    return g;
  }
  function buildCubesat() {
    const g = new THREE.Group();
    box(g, 0.34, 0.1, 0.1, 0, 0, 0, mat('dark'));
    const p = arrayPivot(g, 0, 0, 0, 'z', false);
    wingPair(p, 0.34, 0.3, 0.12, 'blue', 'z');
    return g;
  }

  const NOTES = {
    iss: { label: 'International Space Station', sizeM: 109,
      note: 'Approximate model at true scale: 109 m end to end, 94 m truss, eight main arrays at 73 m across each pair (NASA). Modules simplified; docked vehicles not drawn.',
      src: 'nasa_iss_facts' },
    tiangong: { label: 'Tiangong (China Space Station)', sizeM: 56,
      note: 'Approximate model at true scale: Tianhe 16.6 m, Wentian and Mengtian 17.9 m, about 56 × 39 m overall (Wikipedia, citing CMSA). Array layout approximate; docked vehicles not drawn.',
      src: 'wiki_tiangong' },
    geo: { label: 'Generic GEO satellite', sizeM: 30,
      note: 'Generic shape at a typical size for its orbit, not this spacecraft. Only the position is real.' },
    leo: { label: 'Generic satellite', sizeM: 10,
      note: 'Generic shape at a typical size for its orbit, not this spacecraft. Only the position is real.' },
    cubesat: { label: 'Generic 3U CubeSat', sizeM: 1,
      note: 'Generic 3U CubeSat shape (Planet Doves are 3U), not an exact model. Only the position is real.' },
  };

  function kindFor(m) {
    if (/^ISS \(/.test(m.name)) return 'iss';
    if (/^(CSS \(|TIANGONG)/.test(m.name)) return 'tiangong';
    if (/^(FLOCK|DOVE)/.test(m.name)) return 'cubesat';
    if (m.regime === 'GEO' || m.regime === 'MEO' || m.regime === 'HEO/other') return 'geo';
    return 'leo';
  }

  function build(kind) {
    const g = kind === 'iss' ? buildISS() : kind === 'tiangong' ? buildTiangong() : kind === 'cubesat' ? buildCubesat()
      : kind === 'geo' ? buildGeneric([2.6, 2.6, 3.2], 30, 1.3) : buildGeneric([1.6, 0.4, 2.8], 10, 0);
    const pivots = [];
    g.traverse(o => { if (o.userData && o.userData.sunTrack) pivots.push(o); });
    g.userData.pivots = pivots;
    return g;
  }

  // Turn every array pivot towards the Sun. sun: unit vector in the model frame.
  function trackSun(g, sun) {
    const thetaN = Math.atan2(sun.y, sun.x);
    const phi = thetaN - Math.PI / 2;
    const beta = Math.asin(Math.max(-1, Math.min(1, sun.z)));
    for (const p of g.userData.pivots) {
      if (p.userData.lengthAxis === 'x') p.rotation.set(p.userData.tilt ? beta : 0, 0, phi, 'ZXY');
      else p.rotation.set(0, 0, phi, 'ZXY');
    }
  }

  root.Craft = { build, kindFor, trackSun, NOTES };
})(window);
