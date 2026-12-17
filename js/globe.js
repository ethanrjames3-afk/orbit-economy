/* 3D globe of the bundled CelesTrak snapshot.
 * - OMM rows -> satellite.json2satrec -> SGP4 (satellite.js 6.0.1)
 * - All objects drawn as one THREE.InstancedMesh.
 * - SGP4 is time-sliced: CHUNK objects are re-propagated per frame; between updates each
 *   object is advanced linearly with its SGP4 velocity, so the frame cost stays flat.
 * Frames: SGP4 returns TEME (treated as ECI here). Three.js is y-up, so ECI (x,y,z) -> (x, z, -y).
 * The Earth group is rotated by GMST so coastlines sit under the right satellites.
 * Tracking: selecting a small group (or "Fly to" on a picked object) flies the camera to it and follows it.
 * The followed object is drawn as a true-scale model (craft.js); a logarithmic depth buffer and a
 * near plane tied to the camera distance let the view go from the whole Earth down to a few metres.
 */
(function (root) {
  'use strict';
  const RE = 6371;               // km per scene unit
  const CHUNK = 1800;            // SGP4 calls per frame
  const DOT = 0.0075;            // instance scale (scene units)
  const K_DOT = DOT / 4;         // dots nearer than 4 units shrink, keeping a constant on-screen size
  const FLY_MAX = 12;            // selections with at most this many objects fly the camera to them
  const PREFERRED = { iss: '25544', tiangong: '48274' };  // anchor entries (ISS Zarya, CSS Tianhe)

  let renderer, scene, camera, controls, earthGroup, sunLight, mesh, trail;
  let N = 0, recs = [], meta = [], pos, vel, tk, ok, byNorad = new Map();
  let simMs = Date.now(), speed = 1, lastReal = performance.now(), cursor = 0;
  const hidden = new Set();
  let focus = null;               // {type:'operator'|'segment', id}
  let opts = {};
  const tmpColor = new THREE.Color();
  let frameMs = 0;

  function toScene(x, y, z, out, o) { out[o] = x / RE; out[o + 1] = z / RE; out[o + 2] = -y / RE; }

  // fields: column names; rows: arrays in that order (bundled snapshot or parsed live CSV).
  function parseSnapshot(F, rows) {
    recs = []; meta = []; byNorad = new Map();
    const ix = k => F.indexOf(k);
    const iName = ix('OBJECT_NAME'), iId = ix('OBJECT_ID'), iCat = ix('NORAD_CAT_ID');
    for (const r of rows) {
      const omm = {};
      F.forEach((k, j) => { omm[k] = r[j]; });
      let rec;
      try { rec = satellite.json2satrec(omm); } catch (e) { continue; }
      if (!rec || rec.error) continue;
      const c = Segments.classify(r[iName], r[iId]);
      const mm = omm.MEAN_MOTION;
      const regime = mm > 11.25 ? 'LEO' : (mm > 0.9 && mm < 1.1 && omm.ECCENTRICITY < 0.05 ? 'GEO' : (mm >= 1.8 ? 'MEO' : 'HEO/other'));
      recs.push(rec);
      byNorad.set(String(r[iCat]), meta.length);
      meta.push({ name: r[iName], intlId: r[iId], norad: String(r[iCat]), epoch: omm.EPOCH, seg: c.seg, operator: c.operator, regime });
    }
    N = recs.length;
    pos = new Float32Array(N * 3); vel = new Float32Array(N * 3);
    tk = new Float64Array(N); ok = new Uint8Array(N);
  }

  function propagateOne(i, date) {
    let pv;
    try { pv = satellite.propagate(recs[i], date); } catch (e) { pv = null; }
    const p = pv && pv.position, v = pv && pv.velocity;
    if (!p || !v || !isFinite(p.x) || !isFinite(p.y) || !isFinite(p.z) || recs[i].error) { ok[i] = 0; return; }
    toScene(p.x, p.y, p.z, pos, i * 3);
    toScene(v.x, v.y, v.z, vel, i * 3);    // scene units per second
    tk[i] = date.getTime();
    ok[i] = 1;
  }

  function sunDirScene(date) {
    const jd = date.getTime() / 864e5 + 2440587.5, n = jd - 2451545.0, d = Math.PI / 180;
    const L = (280.46 + 0.9856474 * n) * d, g = (357.528 + 0.9856003 * n) * d;
    const lam = L + (1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * d, eps = 23.439 * d;
    const x = Math.cos(lam), y = Math.cos(eps) * Math.sin(lam), z = Math.sin(eps) * Math.sin(lam);
    return new THREE.Vector3(x, z, -y);
  }

  function buildEarth() {
    earthGroup = new THREE.Group();
    scene.add(earthGroup);
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.995, 64, 48),
      new THREE.MeshPhongMaterial({ color: 0x123049, emissive: 0x050d16, shininess: 8 }));
    earthGroup.add(sphere);
    const lv = (lon, lat, r) => {
      const a = lon * Math.PI / 180, b = lat * Math.PI / 180;
      const x = Math.cos(b) * Math.cos(a), y = Math.cos(b) * Math.sin(a), z = Math.sin(b);
      return [x * r, z * r, -y * r];
    };
    const seg = [];
    for (const line of (window.LAND || [])) {
      for (let k = 0; k + 3 < line.length; k += 2) {
        seg.push(...lv(line[k] / 10, line[k + 1] / 10, 1.0015), ...lv(line[k + 2] / 10, line[k + 3] / 10, 1.0015));
      }
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
    earthGroup.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x5f88a6, transparent: true, opacity: 0.75 })));
    // faint graticule every 30 degrees
    const gr = [];
    for (let lat = -60; lat <= 60; lat += 30) for (let lon = 0; lon < 360; lon += 4) gr.push(...lv(lon, lat, 1.001), ...lv(lon + 4, lat, 1.001));
    for (let lon = 0; lon < 360; lon += 30) for (let lat = -88; lat < 88; lat += 4) gr.push(...lv(lon, lat, 1.001), ...lv(lon, lat + 4, 1.001));
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(gr, 3));
    earthGroup.add(new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: 0x1d3a52, transparent: true, opacity: 0.5 })));
  }

  function buildSats() {
    if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); mesh.dispose && mesh.dispose(); }
    const geo = new THREE.OctahedronGeometry(1, 0);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    mesh = new THREE.InstancedMesh(geo, mat, N);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    const m = mesh.instanceMatrix.array;
    for (let i = 0; i < N; i++) { m[i * 16 + 15] = 1; mesh.setColorAt(i, tmpColor.set(meta[i].seg.color)); }
    scene.add(mesh);
    if (trail) return;
    trail = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
    trail.frustumCulled = false;
    scene.add(trail);
  }

  function inFocus(i) {
    if (!focus) return true;
    const mi = meta[i];
    return focus.type === 'operator' ? mi.operator === focus.id : mi.seg.id === focus.id;
  }

  function recolor() {
    for (let i = 0; i < N; i++) {
      tmpColor.set(meta[i].seg.color);
      if (!inFocus(i)) tmpColor.multiplyScalar(0.18);
      mesh.setColorAt(i, tmpColor);
    }
    mesh.instanceColor.needsUpdate = true;
  }

  function writeMatrices() {
    const m = mesh.instanceMatrix.array;
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    const hideNear = track ? track.sizeU / K_DOT : 0;   // inside this range the model outsizes the dot
    for (let i = 0; i < N; i++) {
      const o = i * 16, j = i * 3;
      const show = ok[i] && !hidden.has(meta[i].seg.id);
      let s = show ? DOT : 0;
      if (show && meta[i].seg.station) s = DOT * 2.4;
      else if (show && focus && inFocus(i)) s = DOT * 1.6;
      const dt = (simMs - tk[i]) / 1000;
      const x = pos[j] + vel[j] * dt, y = pos[j + 1] + vel[j + 1] * dt, z = pos[j + 2] + vel[j + 2] * dt;
      if (s) {
        const d = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2);
        if (d * K_DOT < s) s = d * K_DOT;
        if (track && d < hideNear && track.idxSet.has(i)) s = 0;
      }
      m[o] = s; m[o + 5] = s; m[o + 10] = s;
      m[o + 12] = x; m[o + 13] = y; m[o + 14] = z;
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  function currentPos(i, out) {
    const j = i * 3, dt = (simMs - tk[i]) / 1000;
    out.set(pos[j] + vel[j] * dt, pos[j + 1] + vel[j + 1] * dt, pos[j + 2] + vel[j + 2] * dt);
    return out;
  }

  function showTrail(i) {
    if (i == null) { trail.visible = false; return; }
    const rec = recs[i], pts = [], periodMin = (2 * Math.PI) / rec.no;
    for (let k = 0; k <= 180; k++) {
      const pv = satellite.propagate(rec, new Date(simMs + (k / 180) * periodMin * 60000));
      if (!pv.position) continue;
      pts.push(pv.position.x / RE, pv.position.z / RE, -pv.position.y / RE);
    }
    trail.geometry.dispose();
    trail.geometry = new THREE.BufferGeometry();
    trail.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    trail.visible = true;
  }

  // Screen-space nearest pick (more reliable than raycasting tiny instances).
  const v3 = new THREE.Vector3(), camDir = new THREE.Vector3();
  function pickAt(clientX, clientY, maxPx) {
    const rect = renderer.domElement.getBoundingClientRect();
    const mx = clientX - rect.left, my = clientY - rect.top;
    let best = -1, bestD = (maxPx || 9) ** 2;
    const cam = camera.position;
    for (let i = 0; i < N; i++) {
      if (!ok[i] || hidden.has(meta[i].seg.id)) continue;
      currentPos(i, v3);
      // occluded by the Earth? (segment camera->point hits the unit sphere first)
      camDir.copy(v3).sub(cam);
      const L = camDir.length(); camDir.divideScalar(L);
      const b = cam.dot(camDir), c = cam.lengthSq() - 1, disc = b * b - c;
      if (disc > 0) { const t = -b - Math.sqrt(disc); if (t > 0 && t < L) continue; }
      v3.project(camera);
      if (v3.z > 1) continue;
      const sx = (v3.x + 1) / 2 * rect.width, sy = (1 - v3.y) / 2 * rect.height;
      const d = (sx - mx) ** 2 + (sy - my) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }

  function info(i) {
    const p = currentPos(i, new THREE.Vector3());
    const m = meta[i];
    return Object.assign({ index: i, altKm: p.length() * RE - RE }, m);
  }

  // Panels cover the left (and, with a card open, the right) of the canvas: shift the projection so the
  // camera's look-at point appears in the middle of the uncovered area.
  let insetL = 0, insetR = 0;
  function resize() {
    const el = renderer.domElement.parentElement;
    const w = el.clientWidth, h = el.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const shift = Math.round((insetR - insetL) / 2);
    if (shift && w - insetL - insetR > 200) camera.setViewOffset(w, h, shift, 0, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  function setInsets(l, r) { insetL = l || 0; insetR = r || 0; if (renderer) resize(); }

  function frame(now) {
    const dtReal = Math.min(250, now - lastReal); lastReal = now;
    simMs += dtReal * speed;
    const t0 = performance.now();
    const date = new Date(simMs);
    const end = Math.min(N, cursor + CHUNK);
    for (let i = cursor; i < end; i++) propagateOne(i, date);
    cursor = end >= N ? 0 : end;
    earthGroup.rotation.y = satellite.gstime(date);
    sunLight.position.copy(sunDirScene(date)).multiplyScalar(20);
    updateTrack(date);
    stepFly(now);
    stepZoom();
    controls.update();
    const nearWant = Math.min(0.01, Math.max(1e-10, distance() * 0.01));
    if (Math.abs(camera.near - nearWant) > nearWant * 0.1) { camera.near = nearWant; camera.updateProjectionMatrix(); }
    writeMatrices();
    frameMs = frameMs * 0.95 + (performance.now() - t0) * 0.05;
    renderer.render(scene, camera);
    if (opts.onTick) opts.onTick(simMs);
    requestAnimationFrame(frame);
  }

  // On-screen zoom: ease the camera's distance to the orbit target towards zoomGoal.
  const HOME = [2.8, 1.9, 5.2];
  let zoomGoal = null;
  function distance() { return camera.position.distanceTo(controls.target); }
  function zoomBy(factor) {
    if (fly) return;
    const from = zoomGoal != null ? zoomGoal : distance();
    zoomGoal = Math.min(controls.maxDistance, Math.max(controls.minDistance, from * factor));
  }
  function stepZoom() {
    if (zoomGoal == null || fly) return;
    const off = camera.position.clone().sub(controls.target);
    const d = off.length();
    let nd = d + (zoomGoal - d) * 0.25;
    if (Math.abs(zoomGoal - nd) < zoomGoal * 0.002) { nd = zoomGoal; zoomGoal = null; }
    off.setLength(nd);
    camera.position.copy(controls.target).add(off);
  }
  function resetView() {
    zoomGoal = null;
    if (track) { stopTrack(); return; }
    const C = new THREE.Vector3(HOME[0], HOME[1], HOME[2]), T = new THREE.Vector3();
    startFly(() => ({ T, C }), 1200);
  }

  /* ---------- fly-to and tracking ---------- */
  let track = null;      // {key, kind, name, anchor, idx, idxSet, model, sizeU, P, offDir, goalDist}
  let groups = [], groupPos = 0;
  let fly = null;        // {t0, dur, c0, T0, goal()}

  function familyKey(m) { const k = Craft.kindFor(m); return (k === 'iss' || k === 'tiangong') ? k : 'n' + m.norad; }
  function displayName(kind, m) {
    return kind === 'iss' ? 'International Space Station (ISS)' : kind === 'tiangong' ? 'Tiangong (China Space Station)' : m.name;
  }
  // Group indices into one entry per physical object (the ISS and Tiangong have several catalogue entries).
  function groupIndices(list) {
    const out = [], at = new Map();
    for (const i of list) {
      const key = familyKey(meta[i]);
      if (!at.has(key)) { at.set(key, out.length); out.push({ key, norads: [] }); }
      out[at.get(key)].norads.push(meta[i].norad);
    }
    return out;
  }
  function exactState(i, date) {
    let pv;
    try { pv = satellite.propagate(recs[i], date); } catch (e) { return null; }
    if (!pv || !pv.position || !isFinite(pv.position.x)) return null;
    const p = pv.position, v = pv.velocity;
    return { p: new THREE.Vector3(p.x / RE, p.z / RE, -p.y / RE), v: new THREE.Vector3(v.x / RE, v.z / RE, -v.y / RE) };
  }
  function lvlh(st) {
    const y = st.p.clone().normalize();
    const x = st.v.clone().sub(y.clone().multiplyScalar(st.v.dot(y))).normalize();
    const z = new THREE.Vector3().crossVectors(x, y);
    return { x, y, z };
  }
  function notifyTrack() {
    if (!opts.onTrack) return;
    if (!track) { opts.onTrack(null); return; }
    const n = Craft.NOTES[track.kind];
    opts.onTrack({ name: track.name, kind: track.kind, label: n.label, note: n.note, src: n.src || null,
      k: groupPos + 1, n: groups.length, index: track.anchor });
  }
  function removeModel() {
    if (!track || !track.model) return;
    scene.remove(track.model);
    track.model.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }
  function startTrack(group) {
    const idx = group.norads.map(n => byNorad.get(n)).filter(i => i != null && ok[i]);
    if (!idx.length) return false;
    const kind = Craft.kindFor(meta[idx[0]]);
    const pref = PREFERRED[kind] && byNorad.get(PREFERRED[kind]);
    const anchor = pref != null && ok[pref] ? pref : idx[0];
    const st = exactState(anchor, new Date(simMs));
    if (!st) return false;
    removeModel();
    const model = Craft.build(kind);
    model.scale.setScalar(1 / (RE * 1000));
    scene.add(model);
    const sizeU = Craft.NOTES[kind].sizeM / 1000 / RE;
    track = { key: group.key, kind, name: displayName(kind, meta[anchor]), anchor, idx, idxSet: new Set(idx), model, sizeU, P: st.p.clone() };
    // Start above, behind and to one side of the object, so the Earth's limb is in view.
    const B = lvlh(st);
    track.offDir = B.x.clone().multiplyScalar(-0.62).add(B.y.clone().multiplyScalar(0.42)).add(B.z.clone().multiplyScalar(0.66)).normalize();
    track.goalDist = sizeU * 2.3;
    controls.minDistance = sizeU * 0.35;
    controls.enablePan = false;
    zoomGoal = null;
    placeModel(new Date(simMs));
    startFly(() => ({ T: track.P.clone(), C: track.P.clone().add(track.offDir.clone().multiplyScalar(track.goalDist)) }), 2400);
    notifyTrack();
    return true;
  }
  function stopTrack() {
    removeModel();
    track = null; groups = []; groupPos = 0;
    controls.minDistance = 1.3; controls.enablePan = true;
    const C = camera.position.clone().normalize().multiplyScalar(new THREE.Vector3(HOME[0], HOME[1], HOME[2]).length());
    const T = new THREE.Vector3();
    startFly(() => ({ T, C }), 1800);
    notifyTrack();
  }
  function placeModel(date) {
    const st = exactState(track.anchor, date);
    if (!st) return false;
    track.P.copy(st.p);
    const B = lvlh(st), m = track.model;
    m.position.copy(st.p);
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(B.x, B.y, B.z));
    const sun = sunDirScene(date);
    Craft.trackSun(m, { x: sun.dot(B.x), y: sun.dot(B.y), z: sun.dot(B.z) });
    m.visible = !hidden.has(meta[track.anchor].seg.id);
    return true;
  }
  // Called every frame: exact SGP4 for the tracked object, then carry the camera along with it.
  function updateTrack(date) {
    if (!track) return;
    for (const i of track.idx) propagateOne(i, date);
    const prev = track.P.clone();
    if (!placeModel(date)) { stopTrack(); return; }
    if (!fly) {
      const d = track.P.clone().sub(prev);
      camera.position.add(d);
      controls.target.copy(track.P);
    }
  }
  function startFly(goal, dur) {
    fly = { t0: performance.now(), dur, c0: camera.position.clone(), T0: controls.target.clone(), goal };
    controls.enabled = false;
  }
  const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  function stepFly(now) {
    if (!fly) return;
    const e = Math.min(1, (now - fly.t0) / fly.dur), s = ease(e), sT = 1 - Math.pow(1 - s, 3);
    const g = fly.goal();
    // Swing around the Earth's centre (so the path never cuts through the planet) while the radius
    // shrinks or grows geometrically, and slide the look-at point to the goal.
    const c0n = fly.c0.clone().normalize(), gn = g.C.clone().normalize();
    const q = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(c0n, gn), s);
    const r = Math.exp(Math.log(fly.c0.length()) * (1 - s) + Math.log(g.C.length()) * s);
    camera.position.copy(c0n.applyQuaternion(q).multiplyScalar(r));
    controls.target.copy(fly.T0).lerp(g.T, sT);
    if (e >= 1) { camera.position.copy(g.C); controls.target.copy(g.T); fly = null; controls.enabled = true; }
  }
  function flyToFocus() {
    if (!focus) { if (track) stopTrack(); return 0; }
    const list = [];
    for (let i = 0; i < N; i++) if (ok[i] && inFocus(i) && !hidden.has(meta[i].seg.id)) list.push(i);
    const gs = groupIndices(list);
    if (!gs.length || gs.length > FLY_MAX) { if (track) stopTrack(); return 0; }
    groups = gs; groupPos = 0;
    return startTrack(groups[0]) ? gs.length : 0;
  }
  function trackObject(i) {
    const key = familyKey(meta[i]), list = [];
    for (let k = 0; k < N; k++) if (familyKey(meta[k]) === key) list.push(k);
    groups = groupIndices(list); groupPos = 0;
    return startTrack(groups[0]);
  }
  function trackStep(dir) {
    if (groups.length < 2) return;
    groupPos = (groupPos + dir + groups.length) % groups.length;
    startTrack(groups[groupPos]);
  }

  function init(container, options) {
    opts = options || {};
    parseSnapshot(window.SNAPSHOT_META.fields, window.SNAPSHOT_ROWS);
    renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    container.appendChild(renderer.domElement);
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(40, 1, 0.01, 200);
    camera.position.set(2.8, 1.9, 5.2);
    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.minDistance = 1.3; controls.maxDistance = 30;
    scene.add(new THREE.AmbientLight(0x6f8aa3, 0.55));
    sunLight = new THREE.DirectionalLight(0xffffff, 1.1);
    scene.add(sunLight);
    buildEarth();
    buildSats();
    const d0 = new Date(simMs);
    const t0 = performance.now();
    for (let i = 0; i < N; i++) propagateOne(i, d0);
    const initMs = performance.now() - t0;
    resize();
    writeMatrices();
    window.addEventListener('resize', resize);
    renderer.domElement.addEventListener('wheel', () => { zoomGoal = null; }, { passive: true });
    let downAt = null;
    renderer.domElement.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; });
    renderer.domElement.addEventListener('pointerup', e => {
      if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 4) return;
      const i = pickAt(e.clientX, e.clientY, 10);
      showTrail(i >= 0 ? i : null);
      if (opts.onPick) opts.onPick(i >= 0 ? info(i) : null);
    });
    let hoverPending = false;
    renderer.domElement.addEventListener('pointermove', e => {
      if (hoverPending || e.buttons) return;
      hoverPending = true;
      requestAnimationFrame(() => {
        hoverPending = false;
        const i = pickAt(e.clientX, e.clientY, 8);
        if (opts.onHover) opts.onHover(i >= 0 ? info(i) : null, e.clientX, e.clientY);
      });
    });
    renderer.domElement.addEventListener('pointerleave', () => opts.onHover && opts.onHover(null));
    requestAnimationFrame(t => { lastReal = t; frame(t); });
    return { count: N, initMs };
  }

  function counts() {
    const bySeg = {}, byOp = {}, byRegime = {};
    for (let i = 0; i < N; i++) {
      const m = meta[i];
      bySeg[m.seg.id] = (bySeg[m.seg.id] || 0) + 1;
      if (m.operator) byOp[m.operator] = (byOp[m.operator] || 0) + 1;
      byRegime[m.regime] = (byRegime[m.regime] || 0) + 1;
    }
    return { total: N, bySeg, byOp, byRegime, failed: N - ok.reduce((a, b) => a + b, 0) };
  }

  // Swap in a new element set (e.g. a live CelesTrak download) without rebuilding the scene.
  function loadData(fields, rows) {
    parseSnapshot(fields, rows);
    buildSats();
    const d = new Date(simMs);
    for (let i = 0; i < N; i++) propagateOne(i, d);
    cursor = 0;
    if (focus) recolor();
    showTrail(null);
    if (track) {
      // Rebind the followed object by NORAD id: indices change with a new element set.
      const g = groups[groupPos];
      const idx = g ? g.norads.map(n => byNorad.get(n)).filter(i => i != null && ok[i]) : [];
      if (!idx.length) { stopTrack(); }
      else {
        const pref = PREFERRED[track.kind] && byNorad.get(PREFERRED[track.kind]);
        track.idx = idx; track.idxSet = new Set(idx);
        track.anchor = pref != null && ok[pref] ? pref : idx[0];
      }
    }
    writeMatrices();
    return N;
  }

  root.Globe = {
    init, counts, loadData,
    setHidden(id, h) { if (h) hidden.add(id); else hidden.delete(id); },
    isHidden: id => hidden.has(id),
    setFocus(f) { focus = f; recolor(); },
    setSpeed(s) { speed = s; },
    setTime(ms) { simMs = ms; for (let i = 0; i < N; i++) propagateOne(i, new Date(ms)); },
    getTime: () => simMs,
    stats: () => ({ frameMs, n: N }),
    find(pred) { const out = []; for (let i = 0; i < N; i++) if (pred(meta[i])) out.push(i); return out; },
    info, showTrail,
    zoomBy, resetView, setInsets,
    flyToFocus, trackObject, trackStep, stopTracking: () => { if (track) stopTrack(); },
    tracking: () => (track ? { name: track.name, kind: track.kind, anchor: track.anchor, flying: !!fly } : null),
    distance: () => distance(),
  };
})(window);
