/* Optional live refresh of the satellite data from CelesTrak, with the bundled snapshot as the
 * fallback. The globe always starts from the bundled data/snapshot.js, so the page works offline
 * and when CelesTrak refuses a request.
 *
 * CelesTrak's usage policy: GP data updates every 2 hours, and since March 2026 it enforces one
 * download per update per IP address (repeat requests get HTTP 403; too many errors get the IP
 * blocked). So each browser:
 *   - fetches at most once every 2 hours (last attempt is kept in localStorage, success or not),
 *   - skips the fetch if the data it already has is less than 2 hours old,
 *   - keeps the last successful download in IndexedDB and reuses it on later visits,
 *   - asks for CSV, which CelesTrak prefers over JSON (about 3x smaller).
 * Turn it off by setting LIVE_ENABLED = false below, or per visit with ?live=0 in the URL.
 * CelesTrak sends Access-Control-Allow-Origin: *, so a static host such as GitHub Pages can fetch it.
 */
(function (root) {
  'use strict';
  const LIVE_ENABLED = true;
  const URL_CSV = 'https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=csv';
  const GAP_MS = 2 * 3600 * 1000;
  const LS_KEY = 'orbitEconomy.celestrakLastAttempt';
  const REQUIRED = ['OBJECT_NAME', 'OBJECT_ID', 'NORAD_CAT_ID', 'EPOCH', 'MEAN_MOTION', 'ECCENTRICITY', 'INCLINATION',
    'RA_OF_ASC_NODE', 'ARG_OF_PERICENTER', 'MEAN_ANOMALY', 'BSTAR', 'MEAN_MOTION_DOT', 'MEAN_MOTION_DDOT'];
  const TEXT_FIELDS = new Set(['OBJECT_NAME', 'OBJECT_ID', 'EPOCH', 'CLASSIFICATION_TYPE']);

  /* ---------- CSV (RFC 4180: quoted fields may contain commas and doubled quotes) ---------- */
  function parseCsv(text) {
    const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
        else f += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(f); f = ''; }
      else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
      else if (c !== '\r') f += c;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    return rows;
  }

  // Returns { fields, rows, meta } in the same shape as the bundled snapshot, or throws.
  function toSnapshot(text, fetchedUtc, sourceLabel) {
    const table = parseCsv(text.trim());
    const header = table.shift() || [];
    const idx = REQUIRED.map(k => header.indexOf(k));
    const missing = REQUIRED.filter((k, j) => idx[j] < 0);
    if (missing.length) throw new Error('unexpected CSV format (missing ' + missing.join(', ') + ')');
    const rows = [];
    for (const r of table) {
      if (r.length < header.length) continue;
      rows.push(REQUIRED.map((k, j) => TEXT_FIELDS.has(k) ? r[idx[j]] : Number(r[idx[j]])));
    }
    if (rows.length < 1000) throw new Error('only ' + rows.length + ' objects in the response');
    const epochs = rows.map(r => r[3]).sort();
    return {
      fields: REQUIRED, rows,
      meta: { fetchedUtc, source: sourceLabel, sourceUrl: URL_CSV, count: rows.length, epochMin: epochs[0], epochMax: epochs[epochs.length - 1], fields: REQUIRED },
    };
  }

  /* ---------- IndexedDB cache of the last successful download ---------- */
  function idb() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('orbitEconomy', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  async function cacheGet(key) {
    try { const db = await idb(); return await new Promise(res => { const q = db.transaction('kv').objectStore('kv').get(key); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); }
    catch (e) { return null; }
  }
  async function cachePut(key, val) {
    try { const db = await idb(); await new Promise(res => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(val, key); t.oncomplete = res; t.onerror = res; }); }
    catch (e) { /* cache is optional */ }
  }

  /**
   * opts.apply(snapshot)  swap the data into the page
   * opts.status(text, kind)  kind: 'ok' | 'info' | 'warn'
   */
  async function start(opts) {
    const off = !LIVE_ENABLED || new URLSearchParams(location.search).get('live') === '0';
    if (off) { opts.status('Live refresh is off; showing the bundled snapshot.', 'info'); return; }
    if (!('fetch' in root) || location.protocol === 'file:') { opts.status('Live refresh needs http(s); showing the bundled snapshot.', 'info'); return; }

    let haveMs = Date.parse(root.SNAPSHOT_META.fetchedUtc);
    const cached = await cacheGet('active');
    if (cached && Date.parse(cached.fetchedUtc) > haveMs) {
      try {
        opts.apply(toSnapshot(cached.text, cached.fetchedUtc, 'CelesTrak GP data, GROUP=active (cached live download)'));
        haveMs = Date.parse(cached.fetchedUtc);
      } catch (e) { /* ignore a bad cache entry */ }
    }
    const now = Date.now();
    if (now - haveMs < GAP_MS) { opts.status('Data is under 2 hours old; no live fetch needed.', 'ok'); return; }
    const last = +localStorage.getItem(LS_KEY) || 0;
    if (now - last < GAP_MS) {
      opts.status('Last live check was ' + Math.round((now - last) / 60000) + ' min ago; next one after 2 hours (CelesTrak limit).', 'info');
      return;
    }
    localStorage.setItem(LS_KEY, String(now));
    opts.status('Fetching live data from CelesTrak…', 'info');
    try {
      const res = await fetch(URL_CSV, { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status + (res.status === 403 ? ' (CelesTrak allows one download per update)' : ''));
      const text = await res.text();
      const fetchedUtc = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
      const snap = toSnapshot(text, fetchedUtc, 'CelesTrak GP data, GROUP=active (live download)');
      opts.apply(snap);
      cachePut('active', { fetchedUtc, text });
      opts.status('Live data loaded from CelesTrak.', 'ok');
    } catch (e) {
      opts.status('Live fetch failed (' + e.message + '); showing the ' + (haveMs > Date.parse(root.SNAPSHOT_META.fetchedUtc) ? 'cached' : 'bundled') + ' data.', 'warn');
    }
  }

  root.Live = { start, toSnapshot, parseCsv, URL_CSV };
})(window);
