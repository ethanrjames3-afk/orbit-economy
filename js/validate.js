/* Structural checks: every number has a source or an explicit assumption note, every source
 * has a URL and a valid confidence, slider ranges contain the sourced value, the finance
 * engine passes its tests, and the price cap never raises revenue in any operator model. */
(function (root) {
  'use strict';
  function run() {
    const errors = [];
    let checked = 0;
    const counts = { inputs: 0, byConf: {} };
    const ok = (cond, msg) => { checked++; if (!cond) errors.push(msg); };

    for (const [id, s] of Object.entries(SOURCES)) {
      ok(Sources.CONFS.includes(s.conf) && s.conf !== 'assumption', 'Source ' + id + ' has invalid confidence "' + s.conf + '"');
      ok(/^https?:\/\//.test(s.url || ''), 'Source ' + id + ' has no URL');
      ok(!!s.title, 'Source ' + id + ' has no title');
    }
    const checkItem = (where, it) => {
      const r = Sources.resolve(it);
      ok(!r.missing.length, where + ': unknown source id(s) ' + r.missing.join(', '));
      ok(Sources.CONFS.includes(r.conf), where + ': no confidence');
      if (r.conf === 'assumption') ok(!!(it.note && it.note.length > 8), where + ': assumption without an explanatory note');
      else ok(r.sources.length > 0, where + ': non-assumption value without a source');
      return r;
    };

    for (const op of OPERATORS) {
      ok(!!Models[op.model], op.id + ': unknown model ' + op.model);
      op.facts.forEach(f => checkItem(op.id + ' fact "' + f.label + '"', f));
      op.inputs.forEach(i => {
        const r = checkItem(op.id + ' input "' + i.label + '"', i);
        counts.inputs++;
        counts.byConf[r.conf] = (counts.byConf[r.conf] || 0) + 1;
        ok(i.value >= i.min && i.value <= i.max, op.id + ' input "' + i.label + '": sourced value outside slider range');
        // Private companies: no input may be labelled "filing" unless it is a third-party filing (e.g. FCC).
        if (op.privateCo && r.conf === 'filing') ok(!!i.thirdPartyFiling, op.id + ' input "' + i.label + '": private company figure labelled as filing');
      });
      ok(op.inputs.some(i => i.key === op.priceKey) && op.inputs.some(i => i.key === op.altKey), op.id + ': price or alternative input missing');
      // model runs, finite, and the cap never raises revenue
      const vals = {}; op.inputs.forEach(i => { vals[i.key] = i.value; });
      const M = Models[op.model];
      if (M) {
        const off = Finance.simulate(M.build(vals, false).cfg);
        const on = Finance.simulate(M.build(vals, true).cfg);
        ok(isFinite(off.npv) && off.rows.every(r => isFinite(r.cf)), op.id + ': model produced non-finite numbers');
        ok(on.rows.every((r, k) => r.revenue <= off.rows[k].revenue + 1e-6), op.id + ': price cap raised revenue');
        // and with the alternative set far below the price
        const low = Object.assign({}, vals); low[op.altKey] = vals[op.priceKey] * 0.5;
        const onLow = Finance.simulate(M.build(low, true).cfg);
        ok(onLow.rows.every((r, k) => r.revenue <= off.rows[k].revenue + 1e-6), op.id + ': price cap raised revenue (low alternative)');
        ok(onLow.npv <= off.npv + 1e-6, op.id + ': binding price cap did not lower NPV');
        // break-even price round trip: setting the price to the displayed break-even gives NPV = 0
        const bOff = M.build(vals, false);
        if (off.breakEvenScale > 0) {
          const atBE = Object.assign({}, vals); atBE[op.priceKey] = bOff.price * off.breakEvenScale;
          const z = Finance.simulate(M.build(atBE, false).cfg);
          const scale = Math.max(1, off.totals.revenue);
          ok(Math.abs(z.npv) < scale * 1e-6, op.id + ': NPV at the break-even price is ' + Math.round(z.npv) + ', not 0');
        }
      }
    }
    for (const st of STATIONS.stations) st.facts.forEach(f => checkItem('station ' + st.id + ' "' + f.label + '"', f));
    STATIONS.context.facts.forEach(f => checkItem('stations context "' + f.label + '"', f));
    for (const rep of TOTALS.reports) {
      checkItem('totals ' + rep.title, { src: rep.src });
      rep.headline.forEach(h => checkItem('totals "' + h.label + '"', h));
      (rep.breakdown || []).forEach(h => checkItem('totals "' + h.label + '"', h));
    }
    Finance.selfTest().forEach(e => { errors.push('Finance engine: ' + e); });
    checked += 7;
    if (errors.length) console.error('Self-checks failed:\n' + errors.join('\n'));
    else console.info('Self-checks: all ' + checked + ' passed');
    return { errors, checked, counts };
  }
  root.Validate = { run };
})(window);
