/* UI: tabs, globe side panels, operator cards, stations, totals, sources. */
(function () {
  'use strict';
  const $ = (s, el) => (el || document).querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const CONF_CLASS = { 'filing': 'filing', 'company stated': 'stated', 'press estimate': 'press', 'assumption': 'assume' };

  /* ---------- formatting ---------- */
  function fmtVal(v, kind) {
    switch (kind) {
      case '$': return '$' + fmtN(v);
      case '$/kg': return '$' + fmtN(v) + '/kg';
      case '$/mo': return '$' + fmtN(v) + '/mo';
      case '$/Mbps': return '$' + fmtN(v) + '/Mbps/mo';
      case '%': return (v * 100).toFixed(Math.abs(v) < 0.1 ? 1 : 0) + '%';
      case 'yr': return v + ' yr';
      case 'kg': return fmtN(v) + ' kg';
      case 'Gbps': return fmtN(v) + ' Gbps';
      case 'Mbps': return fmtN(v) + ' Mbps';
      case 'x': return v.toFixed(2) + '×';
      default: return fmtN(v);
    }
  }
  function money(x) { return (x < 0 ? '−$' : '$') + fmtN(Math.abs(x)); }

  /* ---------- source badges ---------- */
  function badge(item) {
    const r = Sources.resolve(item);
    const cls = CONF_CLASS[r.conf] || 'assume';
    const tip = r.sources.length ? r.sources.map(s => s.title + (s.date ? ' (' + s.date + ')' : '')).join('; ') : (item.note || 'Model assumption');
    const href = r.sources.length && r.sources[0].url ? ' href="' + esc(r.sources[0].url) + '" target="_blank" rel="noopener"' : '';
    return '<a class="badge ' + cls + '"' + href + ' title="' + esc(tip) + '">' + esc(r.conf) + '</a>';
  }
  function srcLine(item) {
    const r = Sources.resolve(item);
    const parts = r.sources.map(s => (s.url ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.title) + '</a>' : esc(s.title)) + (s.date ? ' · ' + esc(s.date) : ''));
    if (item.note) parts.push(esc(item.note));
    return badge(item) + ' ' + parts.join(' — ');
  }

  /* ---------- tabs ---------- */
  function route() {
    const t = (location.hash || '#globe').slice(1).split('/')[0];
    document.querySelectorAll('.tab').forEach(el => { el.hidden = el.id !== 'tab-' + t; });
    document.querySelectorAll('.tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === t));
    if (!document.getElementById('tab-' + t)) { location.hash = '#globe'; return; }
    if (t === 'globe') window.dispatchEvent(new Event('resize'));
    const op = (location.hash.split('/')[1]);
    if (t === 'globe' && op && OPERATORS.find(o => o.id === op)) openCard(op);
  }

  /* ---------- globe side ---------- */
  let picked = null, tracked = null;
  // "Following" bar: shown while the camera tracks an object, or offering "Fly to" for a clicked one.
  function renderTrackBar() {
    const bar = $('#trackBar');
    let html = '';
    if (tracked) {
      html += '<div class="row"><span>Following <b>' + esc(tracked.name) + '</b></span>' +
        (tracked.n > 1 ? '<button data-tb="prev" aria-label="Previous">◀</button><span class="small muted">' + tracked.k + ' of ' + tracked.n + '</span><button data-tb="next" aria-label="Next">▶</button>' : '') +
        '<button data-tb="stop">Back to Earth view</button></div>' +
        '<div class="note">' + (tracked.src ? badge({ src: tracked.src }) + ' ' : '') + esc(tracked.note) + '</div>';
    }
    if (picked && (!tracked || picked.index !== tracked.index)) {
      html += '<div class="row"><span>Selected <b>' + esc(picked.name) + '</b></span><button data-tb="fly">Fly to it</button></div>';
    }
    bar.hidden = !html;
    bar.innerHTML = html;
    bar.querySelectorAll('[data-tb]').forEach(b => b.addEventListener('click', () => {
      const a = b.dataset.tb;
      if (a === 'prev') Globe.trackStep(-1);
      else if (a === 'next') Globe.trackStep(1);
      else if (a === 'stop') Globe.stopTracking();
      else if (a === 'fly' && picked) { const i = picked.index; picked = null; Globe.trackObject(i); renderTrackBar(); }
    }));
  }
  // Keep the followed object, and the "Following" bar, in the part of the globe no panel covers.
  function layoutGlobe() {
    const wrap = $('#globeWrap'); if (!wrap || !wrap.clientWidth) return;
    const W = wrap.clientWidth, lp = $('#leftPanel'), card = $('#card');
    const L = lp.offsetLeft + lp.offsetWidth;
    const cardSide = !card.hidden && card.offsetTop < wrap.clientHeight / 3;   // side card (wide) vs bottom sheet (narrow)
    const R = cardSide ? W - card.offsetLeft : 0;
    Globe.setInsets(L, R);
    const bar = $('#trackBar');
    bar.style.left = (L + 12) + 'px';
    bar.style.maxWidth = Math.max(240, W - L - R - 24) + 'px';
  }
  window.addEventListener('resize', () => requestAnimationFrame(layoutGlobe));
  let counts = null, focusKey = null, dataMeta = null, liveStatus = { text: '', kind: 'info' }, openOp = null;
  function initGlobe() {
    const tip = $('#tooltip');
    const r = Globe.init($('#globe'), {
      onHover(info, x, y) {
        if (!info) { tip.hidden = true; return; }
        tip.hidden = false;
        tip.style.left = (x + 14) + 'px'; tip.style.top = (y + 10) + 'px';
        tip.innerHTML = '<b>' + esc(info.name) + '</b><br>' + esc(info.seg.label) + '<br>' +
          'NORAD ' + info.norad + ' · ' + info.intlId + '<br>' + info.regime + ', ' + fmtN(info.altKm) + ' km';
      },
      onPick(info) {
        picked = info; renderTrackBar();
        if (info && info.operator && OPERATORS.find(o => o.id === info.operator)) { location.hash = '#globe/' + info.operator; openCard(info.operator, info); }
      },
      onTrack(t) { tracked = t; renderTrackBar(); },
      onTick(ms) { $('#simClock').textContent = new Date(ms).toISOString().replace('T', ' ').slice(0, 19) + ' UTC'; },
    });
    counts = Globe.counts();
    new MutationObserver(layoutGlobe).observe($('#card'), { attributes: true, attributeFilter: ['hidden'] });
    requestAnimationFrame(layoutGlobe);
    dataMeta = Object.assign({ origin: 'bundled' }, SNAPSHOT_META);
    console.info('Globe: %d objects, initial SGP4 pass %d ms, failed %d', r.count, Math.round(r.initMs), counts.failed);
    renderSnapInfo();
    renderLegend();
    renderOpButtons();
    document.querySelectorAll('#timeBar [data-speed]').forEach(b => b.addEventListener('click', () => {
      document.querySelectorAll('#timeBar [data-speed]').forEach(x => x.classList.remove('on'));
      b.classList.add('on'); Globe.setSpeed(+b.dataset.speed);
    }));
    $('#btnNow').addEventListener('click', () => Globe.setTime(Date.now()));
    $('#btnSnap').addEventListener('click', () => Globe.setTime(Date.parse(SNAPSHOT_META.fetchedUtc)));
    // Zoom buttons: one step per press, repeating while held (for trackpad users).
    [['#btnZoomIn', 0.8], ['#btnZoomOut', 1.25]].forEach(([sel, f]) => {
      const b = $(sel); let hold = null, rep = null;
      const stop = () => { clearTimeout(hold); clearInterval(rep); hold = rep = null; };
      b.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        Globe.zoomBy(f);
        hold = setTimeout(() => { rep = setInterval(() => Globe.zoomBy(f), 110); }, 350);
      });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, stop));
      b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); Globe.zoomBy(f); } });
    });
    $('#btnHome').addEventListener('click', () => Globe.resetView());
    document.addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if ($('#tab-globe').hidden || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (e.key === '+' || e.key === '=') Globe.zoomBy(0.8);
      else if (e.key === '-' || e.key === '_') Globe.zoomBy(1.25);
    });
  }

  function renderSnapInfo() {
    const m = dataMeta;
    const ageDays = (Date.now() - Date.parse(m.fetchedUtc)) / 864e5;
    const warn = ageDays > 14 && m.origin === 'bundled'
      ? '<div class="warn small">⚠ Snapshot is ' + Math.round(ageDays) + ' days old. LEO positions drift by hundreds of km within weeks; run tools/refresh_snapshot.py.</div>' : '';
    $('#snapInfo').innerHTML =
      '<div class="snap"><div class="big">' + counts.total.toLocaleString('en-US') + '</div>' +
      '<div>active objects in the <a href="' + esc(m.sourceUrl) + '" target="_blank" rel="noopener">CelesTrak</a> ' + ({ bundled: 'bundled snapshot', live: 'live download', cached: 'live download (cached in this browser)' }[m.origin]) + '</div>' +
      '<div class="muted">As of <b>' + m.fetchedUtc.replace('T', ' ').replace('Z', ' UTC') + '</b> (fetched). Element-set epochs ' +
      m.epochMin.slice(0, 10) + ' to ' + m.epochMax.slice(0, 10) + '. Propagated with SGP4.' +
      (counts.failed ? ' ' + counts.failed + ' objects failed to propagate and are hidden.' : '') + '</div>' + warn +
      (liveStatus.text ? '<div class="small ' + (liveStatus.kind === 'warn' ? 'warn' : 'muted') + '">' + esc(liveStatus.text) + '</div>' : '') + '</div>';
    const rg = counts.byRegime;
    $('#regimes').innerHTML = 'By orbit (mean motion): ' + Object.keys(rg).sort().map(k => k + ' ' + rg[k].toLocaleString('en-US')).join(' · ');
  }

  function renderLegend() {
    const ul = $('#legend');
    ul.innerHTML = Segments.ALL.map(s =>
      '<li data-seg="' + s.id + '"><input type="checkbox" checked title="Show or hide">' +
      '<span class="sw" style="background:' + s.color + '"></span><span class="lbl">' + esc(s.label) + '</span>' +
      '<span class="n">' + (counts.bySeg[s.id] || 0).toLocaleString('en-US') + '</span></li>').join('');
    ul.querySelectorAll('li').forEach(li => {
      const id = li.dataset.seg, cb = li.querySelector('input');
      cb.addEventListener('click', e => { e.stopPropagation(); Globe.setHidden(id, !cb.checked); li.classList.toggle('off', !cb.checked); });
      li.addEventListener('click', () => { setFocus(focusKey === 'seg:' + id ? null : { type: 'segment', id }); Globe.flyToFocus(); });
    });
  }

  function setFocus(f) {
    focusKey = f ? (f.type === 'segment' ? 'seg:' : 'op:') + f.id : null;
    Globe.setFocus(f);
    document.querySelectorAll('#legend li').forEach(li => li.classList.toggle('focus', focusKey === 'seg:' + li.dataset.seg));
    document.querySelectorAll('#opButtons button').forEach(b => b.classList.toggle('on', focusKey === 'op:' + b.dataset.op));
  }

  function renderOpButtons() {
    const el = $('#opButtons');
    el.innerHTML = OPERATORS.map(o => '<button data-op="' + o.id + '"><span>' + esc(o.short || o.name) + '</span><span class="n">' + (counts.byOp[o.id] || 0).toLocaleString('en-US') + '</span></button>').join('');
    el.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { location.hash = '#globe/' + b.dataset.op; openCard(b.dataset.op); Globe.flyToFocus(); }));
  }

  /* ---------- operator card ---------- */
  const state = {}; // per operator: {values, capOn}
  function opState(op) {
    if (!state[op.id]) {
      const values = {};
      op.inputs.forEach(i => { values[i.key] = i.value; });
      state[op.id] = { values, capOn: false };
    }
    return state[op.id];
  }

  function openCard(id, picked) {
    const op = OPERATORS.find(o => o.id === id);
    if (!op) return;
    setFocus({ type: 'operator', id });
    const card = $('#card');
    card.hidden = false;
    openOp = id;
    const st = opState(op);
    const inSnap = counts.byOp[id] || 0;
    const pickedLine = picked ? '<div class="note">Selected: <b>' + esc(picked.name) + '</b> (NORAD ' + picked.norad + '), ' + picked.regime + ', ' + fmtN(picked.altKm) + ' km</div>' : '';
    const groups = [];
    op.inputs.forEach(i => { const g = i.group || 'Inputs'; let G = groups.find(x => x.name === g); if (!G) groups.push(G = { name: g, items: [] }); G.items.push(i); });
    card.innerHTML =
      '<button class="close" id="cardClose" aria-label="Close">✕</button>' +
      '<h2>' + esc(op.name) + '<span class="status">' + esc(op.status) + '</span></h2>' +
      '<div class="sub">' + esc(Models[op.model].label) + '</div>' + pickedLine +
      '<p class="small">' + esc(op.summary) + '</p>' +
      (op.privateCo ? '<div class="note">Private company: its costs and revenues are not public. Every economic input below is a press estimate or an assumption, not a fact.</div>' : '') +
      '<h3>Public facts</h3><table class="facts"><tbody>' +
      '<tr><td>Objects in this snapshot</td><td><b>' + inSnap.toLocaleString('en-US') + '</b> <span class="badge snap" title="Counted from the bundled CelesTrak snapshot by the name/designator rule in js/segments.js">snapshot</span>' +
      (op.snapshotNote ? '<div class="small muted">' + esc(op.snapshotNote) + '</div>' : '') + '</td></tr>' +
      op.facts.map(f => '<tr><td>' + esc(f.label) + '</td><td>' + esc(f.value) + ' ' + badge(f) + (f.note ? '<div class="small muted">' + esc(f.note) + '</div>' : '') + '</td></tr>').join('') +
      '</tbody></table>' +
      '<h3>Model outputs</h3><div id="kpis" class="kpis"></div><div id="headline"></div>' +
      '<div id="chart"></div>' +
      '<label class="toggle"><input type="checkbox" id="capToggle"' + (st.capOn ? ' checked' : '') + '> Cap prices at the customer’s cheapest alternative <span id="capInfo" class="muted"></span></label>' +
      '<h3>Inputs <button id="resetInputs" style="float:right">Reset to sourced values</button></h3>' +
      groups.map(G => '<div class="group-title">' + esc(G.name) + '</div><div class="inputs">' + G.items.map(inputHtml).join('') + '</div>').join('') +
      '<details><summary>Annual cash-flow table</summary><div id="cfTable"></div></details>' +
      (op.caveats && op.caveats.length ? '<h3>Caveats</h3><ul class="small">' + op.caveats.map(c => '<li>' + esc(c) + '</li>').join('') + '</ul>' : '');

    $('#cardClose').onclick = () => { openOp = null; card.hidden = true; setFocus(null); Globe.showTrail(null); Globe.stopTracking(); history.replaceState(null, '', '#globe'); };
    $('#capToggle').onchange = e => { st.capOn = e.target.checked; recompute(op); };
    $('#resetInputs').onclick = () => { delete state[op.id]; openCard(op.id); };
    card.querySelectorAll('input[type=range]').forEach(r => r.addEventListener('input', () => {
      const inp = op.inputs.find(i => i.key === r.dataset.key);
      st.values[inp.key] = +r.value;
      r.closest('.inp').querySelector('.val').textContent = fmtVal(+r.value, inp.kind);
      r.closest('.inp').classList.toggle('changed', +r.value !== inp.value);
      recompute(op);
    }));
    recompute(op);
  }

  function inputHtml(i) {
    const v = opState(OPERATORS.find(o => o.inputs.includes(i))).values[i.key];
    return '<div class="inp' + (v !== i.value ? ' changed' : '') + '"><label for="in-' + i.key + '">' + esc(i.label) + '</label><span class="val">' + fmtVal(v, i.kind) + '</span>' +
      '<input type="range" id="in-' + i.key + '" data-key="' + i.key + '" min="' + i.min + '" max="' + i.max + '" step="' + i.step + '" value="' + v + '">' +
      '<div class="src">' + srcLine(i) + ' · sourced value ' + fmtVal(i.value, i.kind) + '</div></div>';
  }

  function runModel(op, capOn, values) {
    const M = Models[op.model];
    const built = M.build(values || opState(op).values, capOn);
    return { res: Finance.simulate(built.cfg), built, M };
  }

  function recompute(op) {
    const st = opState(op);
    const { res, built, M } = runModel(op, st.capOn);
    const v = st.values;
    const be = res.breakEvenScale;
    const priceKey = op.priceKey;
    const pinp = op.inputs.find(i => i.key === priceKey);
    const bePrice = be != null ? Math.max(0, built.price * be) : null;
    $('#kpis').innerHTML =
      kpi('NPV over ' + v.years + ' yr at ' + (v.discount * 100).toFixed(0) + '%', money(res.npv), res.npv >= 0 ? 'pos' : 'neg') +
      kpi('Payback (cumulative cash ≥ 0)', res.payback ? 'Year ' + res.payback : 'Not within ' + v.years + ' yr', res.payback ? 'pos' : 'neg') +
      kpi('Break-even: ' + (pinp ? pinp.label : 'price'), bePrice != null ? fmtVal(bePrice, pinp ? pinp.kind : '$') : '—', '',
        be != null ? (be <= 0 ? 'Other revenue alone covers all costs' : 'Price must be ' + be.toFixed(2) + '× the price used, volumes held fixed') +
          (st.capOn && op.altKey && be > 1 && bePrice > v[op.altKey] ? '. That is above the alternative’s price, so the cap makes it unreachable.' : '') : '');
    $('#headline').innerHTML = '<table><tbody>' + M.headline(res, v, op).map(h => '<tr><td>' + esc(h[0]) + '</td><td class="num">' + esc(h[1]) + '</td><td class="small muted">' + esc(h[2]) + '</td></tr>').join('') +
      '<tr><td>Revenue, year 1 → final year</td><td class="num">' + money(res.rows[0].revenue) + ' → ' + money(res.rows[res.rows.length - 1].revenue) + '</td><td></td></tr>' +
      '<tr><td>Capex over horizon (build + launch)</td><td class="num">' + money(res.totals.capex) + '</td><td class="small muted">launch ' + money(res.totals.launch) + '</td></tr>' +
      '</tbody></table>';
    const altKey = op.altKey;
    const capInfo = $('#capInfo');
    if (pinp && altKey) {
      const altV = v[altKey], p = v[priceKey];
      capInfo.textContent = '(' + fmtVal(p, pinp.kind) + ' vs alternative ' + fmtVal(altV, pinp.kind) + (st.capOn && altV < p ? ': capped' : st.capOn ? ': no cap needed' : '') + ')';
    }
    drawChart($('#chart'), res);
    $('#cfTable').innerHTML = '<table><thead><tr><th>Yr</th><th class="num">Revenue</th><th class="num">Capex</th><th class="num">Opex</th><th class="num">Cash flow</th><th class="num">Cumulative</th></tr></thead><tbody>' +
      res.rows.map(r => '<tr><td>' + r.y + '</td><td class="num">' + money(r.revenue) + '</td><td class="num">' + money(r.capex) + '</td><td class="num">' + money(r.opex) + '</td><td class="num">' + money(r.cf) + '</td><td class="num">' + money(r.cum) + '</td></tr>').join('') + '</tbody></table>';
  }
  function kpi(l, v, cls, sub) { return '<div class="kpi ' + (cls || '') + '"><div class="l">' + esc(l) + '</div><div class="v">' + esc(v) + '</div>' + (sub ? '<div class="l">' + esc(sub) + '</div>' : '') + '</div>'; }

  /* ---------- cash-flow chart: annual net cash flow bars + cumulative line, one $ axis ---------- */
  function drawChart(el, res) {
    const W = 480, H = 210, L = 52, R = 10, T = 12, B = 24;
    const rows = res.rows;
    const vals = rows.flatMap(r => [r.cf, r.cum, 0]);
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (lo === hi) { lo -= 1; hi += 1; }
    const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
    const y = v => T + (hi - v) / (hi - lo) * (H - T - B);
    const bw = (W - L - R) / rows.length;
    const x = i => L + i * bw;
    const ticks = niceTicks(lo, hi, 4);
    let s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Annual and cumulative cash flow">';
    ticks.forEach(t => { s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(t) + '" y2="' + y(t) + '" stroke="#1c3044" stroke-width="1"/><text x="' + (L - 6) + '" y="' + (y(t) + 3) + '" text-anchor="end">' + money(t) + '</text>'; });
    s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(0) + '" y2="' + y(0) + '" stroke="#6d8396" stroke-width="1"/>';
    rows.forEach((r, i) => {
      const y0 = y(0), y1 = y(r.cf), top = Math.min(y0, y1), h = Math.max(1, Math.abs(y1 - y0));
      const col = r.cf >= 0 ? 'var(--pos)' : 'var(--neg)';
      s += '<rect x="' + (x(i) + 2) + '" y="' + top + '" width="' + (bw - 4) + '" height="' + h + '" rx="3" fill="' + col + '"/>';
      s += '<text x="' + (x(i) + bw / 2) + '" y="' + (H - 8) + '" text-anchor="middle">' + r.y + '</text>';
    });
    const pts = rows.map((r, i) => (x(i) + bw / 2) + ',' + y(r.cum)).join(' ');
    s += '<polyline points="' + pts + '" fill="none" stroke="#e3ecf3" stroke-width="2"/>';
    rows.forEach((r, i) => { s += '<circle cx="' + (x(i) + bw / 2) + '" cy="' + y(r.cum) + '" r="3.5" fill="#e3ecf3" stroke="#0a131d" stroke-width="2"/>'; });
    rows.forEach((r, i) => { s += '<rect class="hit" data-i="' + i + '" x="' + x(i) + '" y="' + T + '" width="' + bw + '" height="' + (H - T - B) + '" fill="transparent"/>'; });
    s += '</svg><div class="legendline"><span><i style="background:var(--pos)"></i>Annual net cash flow ≥ 0</span><span><i style="background:var(--neg)"></i>&lt; 0</span><span><i style="background:#e3ecf3;height:2px;vertical-align:3px"></i>Cumulative</span><span>Year →</span></div>';
    el.innerHTML = s;
    const tip = $('#chartTip');
    el.querySelectorAll('.hit').forEach(h => {
      h.addEventListener('mousemove', e => {
        const r = rows[+h.dataset.i];
        tip.hidden = false; tip.style.left = (e.clientX + 12) + 'px'; tip.style.top = (e.clientY + 12) + 'px';
        tip.innerHTML = '<b>Year ' + r.y + '</b><br>Revenue ' + money(r.revenue) + '<br>Capex ' + money(r.capex) + ' (launch ' + money(r.capexLaunch) + ')<br>Opex ' + money(r.opex) + '<br>Net ' + money(r.cf) + '<br>Cumulative ' + money(r.cum) + '<br>Active/flights ' + fmtN(r.activeTotal);
      });
      h.addEventListener('mouseleave', () => { tip.hidden = true; });
    });
  }
  function niceTicks(lo, hi, n) {
    const span = hi - lo, step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const step = [1, 2, 5, 10].map(k => k * mag).find(s => s >= step0) || 10 * mag;
    const out = [];
    for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) out.push(Math.abs(t) < step / 1e6 ? 0 : t);
    return out;
  }

  /* ---------- stations page ---------- */
  function renderStations() {
    const S = STATIONS;
    const factRows = fs => '<table class="facts"><tbody>' + fs.map(f => '<tr><td>' + esc(f.label) + '</td><td>' + esc(f.value) + ' ' + badge(f) + (f.note ? '<div class="small muted">' + esc(f.note) + '</div>' : '') + '</td></tr>').join('') + '</tbody></table>';
    $('#tab-stations').innerHTML =
      '<h2>Commercial space stations</h2>' +
      '<div class="banner"><b>Early-stage.</b> ' + esc(S.banner) + '</div>' +
      '<p class="muted">' + esc(S.intro) + '</p>' +
      '<div class="box" style="margin-bottom:14px"><h2>' + esc(S.context.title) + '</h2>' + factRows(S.context.facts) + '</div>' +
      '<div class="grid2">' + S.stations.map(st => '<div class="box"><h2>' + esc(st.name) + '<span class="status">' + esc(st.status) + '</span></h2><div class="muted small">' + esc(st.who) + '</div>' +
        '<p class="small">' + esc(st.summary) + '</p>' + factRows(st.facts) + '</div>').join('') + '</div>' +
      '<p class="small muted" style="margin-top:14px">No revenue model is shown for stations: none of these is operating yet, and their price lists, costs and customer contracts are mostly unpublished. ' + esc(S.footer || '') + '</p>';
  }

  /* ---------- space economy totals ---------- */
  function renderEconomy() {
    const T = TOTALS;
    const bars = (rows, total) => {
      const max = Math.max(...rows.map(r => r.value));
      return rows.map(r => '<div class="hbar"><span>' + esc(r.label) + ' ' + badge(r) + '</span><span class="track"><span class="fill" style="width:' + (r.value / max * 100).toFixed(1) + '%"></span></span><span class="v">$' + fmtN(r.value) + (total ? ' · ' + (r.value / total * 100).toFixed(0) + '%' : '') + '</span></div>').join('');
    };
    $('#tab-economy').innerHTML =
      '<h2>Global space economy</h2><p class="muted">' + esc(T.intro) + '</p>' +
      T.reports.map(rep => '<div class="box" style="margin-bottom:14px"><h2>' + esc(rep.title) + '</h2>' +
        '<div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr))">' + rep.headline.map(h => '<div class="kpi"><div class="l">' + esc(h.label) + '</div><div class="v">$' + fmtN(h.value) + '</div><div class="l">' + badge(h) + ' ' + esc(h.note || '') + '</div></div>').join('') + '</div>' +
        (rep.breakdown && rep.breakdown.length ? '<h3>' + esc(rep.breakdownTitle) + '</h3>' + bars(rep.breakdown, rep.breakdownTotal) : '') +
        '<p class="small muted">' + srcLine({ src: rep.src }) + '</p>' + (rep.note ? '<div class="note">' + esc(rep.note) + '</div>' : '') + '</div>').join('') +
      '<div class="note">' + esc(T.footer) + '<div class="small">' + srcLine({ src: T.footerSrc }) + '</div></div>';
  }

  /* ---------- sources & method ---------- */
  function renderSources(report) {
    const used = Sources.usage();
    const groups = ['filing', 'company stated', 'press estimate'];
    $('#tab-sources').innerHTML =
      '<h2>Sources &amp; method</h2>' +
      '<div class="legendkey">' + ['filing', 'company stated', 'press estimate', 'assumption'].map(c => '<span>' + badge({ conf: c, note: c }) + ' ' + esc(Sources.CONF_TEXT[c]) + '</span>').join('') + '</div>' +
      '<div class="box"><h2>Self-checks</h2>' + (report.errors.length ? '<ul>' + report.errors.map(e => '<li class="warn">' + esc(e) + '</li>').join('') + '</ul>' : '<p>All ' + report.checked + ' checks passed: every input and fact has a source or an explicit assumption note; the finance engine passes its tests; the price cap never raises revenue in any model.</p>') +
      '<p class="small muted">Inputs: ' + report.counts.inputs + ' (' + Object.entries(report.counts.byConf).map(([k, v]) => v + ' ' + k).join(', ') + ').</p></div>' +
      '<div class="box" style="margin-top:14px"><h2>How the model works</h2>' + METHOD_HTML + '</div>' +
      groups.map(g => '<h3>' + esc(g) + '</h3><ul class="srclist">' + Object.entries(SOURCES).filter(([, s]) => s.conf === g).map(([id, s]) =>
        '<li>' + badge({ src: id }) + ' <a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.title) + '</a> <span class="muted">' + esc(s.publisher || '') + (s.date ? ', ' + esc(s.date) : '') + (used[id] ? ' · used ' + used[id] + '×' : '') + '</span>' + (s.note ? '<div class="small muted">' + esc(s.note) + '</div>' : '') + '</li>').join('') + '</ul>').join('') +
      '<h3>Orbital data</h3><p class="small">' + esc(DATA_NOTE) + '</p>';
  }

  const METHOD_HTML =
    '<ol class="small">' +
    '<li><b>Fleet.</b> Each operator has one or more fleet classes. The fleet ramps linearly from today\'s count to a target over the deployment period; satellites retire at their design life and are replaced. Today\'s fleet is assumed to be evenly spread in age, so it retires evenly over one lifetime.</li>' +
    '<li><b>Build cost.</b> The current unit cost falls along a Wright\'s-law learning curve: each doubling of cumulative units multiplies unit cost by the learning rate (0.90 = 10% cheaper per doubling), continuing from the units already built.</li>' +
    '<li><b>Launch.</b> Either price per kg × mass, or rocket price ÷ satellites per launch (rounded up to whole launches each year).</li>' +
    '<li><b>Operating cost.</b> Fixed $/yr + $/active satellite/yr + a share of revenue (ground, terminals subsidy, support).</li>' +
    '<li><b>Revenue.</b> Segment-specific: broadband = min(capacity-limited, demand-limited subscribers) × ARPU; micro-GEO = leased Mbps × $/Mbps/month; Earth observation = revenue growth × coverage; capsules = flights × revenue per flight.</li>' +
    '<li><b>Price cap.</b> When on, the price is replaced by min(price, customer\'s cheapest alternative). It can only lower revenue; the self-check verifies that for every model.</li>' +
    '<li><b>Outputs.</b> NPV (end-of-year discounting), payback year (first year cumulative cash ≥ 0), and the break-even price: the price at which NPV = 0, holding volume fixed.</li>' +
    '</ol><p class="small muted">This is a scenario tool, not a valuation. The starting values reproduce public figures where they exist; everything else is labelled as an assumption and is meant to be moved.</p>';
  const DATA_NOTE = 'Satellite positions come from a bundled snapshot of CelesTrak GP data (GROUP=active, OMM JSON). CelesTrak redistributes data originating from the US Space Force via Space-Track.org; Space-Track\'s user agreement grants blanket approval to redistribute basic SSA data with appropriate citation. Orbital data: CelesTrak (celestrak.org), originating from USSPACECOM / 18th & 19th Space Defense Squadrons via Space-Track.org. Positions are propagated in the browser with SGP4 (satellite.js 6.0.1); accuracy degrades by kilometres per day from each element set\'s epoch. Snapshot counts are objects in the catalogue, not company-reported fleet sizes.';

  /* ---------- boot ---------- */
  function boot() {
    const report = Validate.run();
    const cb = $('#checkBadge');
    cb.className = 'check ' + (report.errors.length ? 'bad' : 'ok');
    cb.textContent = report.errors.length ? '⚠ ' + report.errors.length + ' check(s) failed' : '✓ ' + report.checked + ' checks passed';
    cb.onclick = () => { location.hash = '#sources'; };
    renderStations(); renderEconomy(); renderSources(report);
    let globeOk = false;
    try { initGlobe(); globeOk = true; } catch (e) { console.error(e); $('#snapInfo').innerHTML = '<div class="warn">Globe failed to start: ' + esc(e.message) + '</div>'; }
    const liveOpts = {
      apply(snap) {
        Globe.loadData(snap.fields, snap.rows);
        counts = Globe.counts();
        dataMeta = Object.assign({ origin: /cached/.test(snap.meta.source) ? 'cached' : 'live' }, snap.meta);
        renderSnapInfo(); renderLegend(); renderOpButtons();
        if (focusKey) { const c = focusKey.indexOf(':'); setFocus({ type: focusKey.startsWith('seg:') ? 'segment' : 'operator', id: focusKey.slice(c + 1) }); }
        document.querySelectorAll('#legend li').forEach(li => { if (Globe.isHidden(li.dataset.seg)) { li.querySelector('input').checked = false; li.classList.add('off'); } });
        if (openOp && !$('#card').hidden) openCard(openOp);
      },
      status(text, kind) { liveStatus = { text, kind }; console.info('Live data: ' + text); if (dataMeta) renderSnapInfo(); },
    };
    App.liveOpts = liveOpts;
    if (globeOk && window.Live) Live.start(liveOpts);
    window.addEventListener('hashchange', route);
    route();
  }
  window.App = { runModel };
  boot();
})();
