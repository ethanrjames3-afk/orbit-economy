/* 3D globe of the bundled CelesTrak snapshot.
 * - OMM rows -> satellite.json2satrec -> SGP4 (satellite.js 6.0.1)
 * - All objects drawn as one THREE.InstancedMesh.
 * - SGP4 is time-sliced: CHUNK objects are re-propagated per frame; between updates each
 *   object is advanced linearly with its SGP4 velocity, so the frame cost stays flat.
 * Frames: SGP4 returns TEME (treated as ECI here). Three.js is y-up, so ECI (x,y,z) -> (x, z, -y).
 * The Earth group is rotated by GMST so coastlines sit under the right satellites.
 */
(function (root) {
  'use strict';
  const RE = 6371;               // km per scene unit
  const CHUNK = 1800;            // SGP4 calls per frame
  const DOT = 0.0075;            // instance scale (scene units)

  let renderer, scene, camera, controls, earthGroup, sunLight, mesh, trail;
  let N = 0, recs = [], meta = [], pos, vel, tk, ok;
  let simMs = Date.now(), speed = 1, lastReal = performance.now(), cursor = 0;
  const hidden = new Set();
  let focus = null;               // {type:'operator'|'segment', id}
  let opts = {};
  const tmpColor = new THREE.Color();
  let frameMs = 0;

  function toScene(x, y, z, out, o) { out[o] = x / RE; out[o + 1] = z / RE; out[o + 2] = -y / RE; }

  // fields: column names; rows: arrays in that order (bundled snapshot or parsed live CSV).
  function parseSnapshot(F, rows) {
    recs = []; meta = [];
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
      meta.push({ name: r[iName], intlId: r[iId], norad: r[iCat], epoch: omm.EPOCH, seg: c.seg, operator: c.operator, regime });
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
    for (let i = 0; i < N; i++) {
      const o = i * 16, j = i * 3;
      const show = ok[i] && !hidden.has(meta[i].seg.id);
      let s = show ? DOT : 0;
      if (show && meta[i].seg.station) s = DOT * 2.4;
      else if (show && focus && inFocus(i)) s = DOT * 1.6;
      m[o] = s; m[o + 5] = s; m[o + 10] = s;
      const dt = (simMs - tk[i]) / 1000;
      m[o + 12] = pos[j] + vel[j] * dt;
      m[o + 13] = pos[j + 1] + vel[j + 1] * dt;
      m[o + 14] = pos[j + 2] + vel[j + 2] * dt;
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

  function resize() {
    const el = renderer.domElement.parentElement;
    const w = el.clientWidth, h = el.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }

  function frame(now) {
    const dtReal = Math.min(250, now - lastReal); lastReal = now;
    simMs += dtReal * speed;
    const t0 = performance.now();
    const date = new Date(simMs);
    const end = Math.min(N, cursor + CHUNK);
    for (let i = cursor; i < end; i++) propagateOne(i, date);
    cursor = end >= N ? 0 : end;
    writeMatrices();
    earthGroup.rotation.y = satellite.gstime(date);
    sunLight.position.copy(sunDirScene(date)).multiplyScalar(20);
    frameMs = frameMs * 0.95 + (performance.now() - t0) * 0.05;
    stepZoom();
    controls.update();
    renderer.render(scene, camera);
    if (opts.onTick) opts.onTick(simMs);
    requestAnimationFrame(frame);
  }

  // On-screen zoom: ease the camera's distance to the orbit target towards zoomGoal.
  const HOME = [2.8, 1.9, 5.2];
  let zoomGoal = null;
  function distance() { return camera.position.distanceTo(controls.target); }
  function zoomBy(factor) {
    const from = zoomGoal != null ? zoomGoal : distance();
    zoomGoal = Math.min(controls.maxDistance, Math.max(controls.minDistance, from * factor));
  }
  function stepZoom() {
    if (zoomGoal == null) return;
    const off = camera.position.clone().sub(controls.target);
    const d = off.length();
    let nd = d + (zoomGoal - d) * 0.25;
    if (Math.abs(zoomGoal - nd) < zoomGoal * 0.002) { nd = zoomGoal; zoomGoal = null; }
    off.setLength(nd);
    camera.position.copy(controls.target).add(off);
  }
  function resetView() {
    zoomGoal = null;
    controls.target.set(0, 0, 0);
    camera.position.set(HOME[0], HOME[1], HOME[2]);
    controls.update();
  }

  function init(container, options) {
    opts = options || {};
    parseSnapshot(window.SNAPSHOT_META.fields, window.SNAPSHOT_ROWS);
    renderer = new THREE.WebGLRenderer({ antialias: true });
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
    writeMatrices();
    resize();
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
    zoomBy, resetView,
    distance: () => distance(),
  };
})(window);
