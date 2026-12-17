/* Shared finance engine. Pure functions, no DOM.
 *
 * Every operator model is expressed as one or more "fleet classes" (satellites, or
 * single-use capsules) plus a revenue function. The engine handles:
 *   - deployment ramp to a target fleet, retirement on a design lifetime, replacement
 *   - unit build cost with a Wright's-law learning curve (cost falls by (1-LR) per doubling)
 *   - launch cost either as $/kg or as rocket price / satellites per launch
 *   - operating cost: fixed $/yr + $/satellite/yr + % of revenue
 *   - NPV, payback year, and the revenue multiple needed for NPV = 0
 * The price cap ("customer's cheapest alternative") is applied inside each model's
 * revenue function via Finance.cap(), which can only lower a price.
 */
(function (root) {
  'use strict';

  // Cost of building units (n0, n0+k] where unit i costs c1 * (i / ref)^b and b = log2(LR).
  // `ref` is the cumulative unit count at which the unit cost equals c1 (the "current" unit cost).
  // Uses the midpoint-integral approximation of the sum, exact enough for k >= 1.
  function learningCost(c1, ref, n0, k, lr) {
    if (k <= 0) return 0;
    if (!(lr > 0 && lr < 1)) return c1 * k;
    const b = Math.log2(lr);
    const a = n0 + 0.5, z = n0 + k + 0.5;
    return c1 * (Math.pow(z, b + 1) - Math.pow(a, b + 1)) / ((b + 1) * Math.pow(ref, b));
  }

  function launchCost(cls, builds) {
    if (builds <= 0) return 0;
    if (cls.launchMode === 'perRocket') {
      return Math.ceil(builds / Math.max(1, cls.perLaunch)) * cls.rocketPrice;
    }
    return builds * cls.massKg * cls.pricePerKg;
  }

  function cap(price, alternative, on) {
    if (!on || !(alternative > 0)) return price;
    return Math.min(price, alternative);
  }

  /**
   * cfg = {
   *   years, discountRate,
   *   classes: [{ name, existing, target, deployYears, lifeYears, expendable, buildsPerYear(y),
   *               unitCost, priorUnits, learningRate, massKg, launchMode, pricePerKg,
   *               rocketPrice, perLaunch }],
   *   upfront (year-1 one-off $), opexFixed ($/yr), opexPerSat ($/active sat/yr), opexPctRevenue (0..1),
   *   revenue(ctx) -> { revenue, ...detail }   ctx = { y, active: {name: n}, activeTotal, builds: {name: n} }
   * }
   */
  function simulate(cfg) {
    const H = cfg.years;
    const rows = [];
    const state = cfg.classes.map(c => ({
      c,
      cohorts: [],                       // [{y, n}] built in model years
      legacy: Math.max(0, c.existing || 0), // fleet already on orbit at year 0, retiring evenly
      built: 0,
    }));
    let cum = 0, npv = 0, pvRev = 0, pvRevOpex = 0, pvPricedNet = 0, payback = null;

    for (let y = 1; y <= H; y++) {
      const active = {}, builds = {};
      let capexBuild = 0, capexLaunch = 0, activeTotal = 0;
      for (const s of state) {
        const c = s.c;
        let n;
        if (c.expendable) {
          n = Math.max(0, Math.round(c.buildsPerYear(y)));
          active[c.name] = n; // single-use: "active" = flights this year
        } else {
          const life = Math.max(1, c.lifeYears);
          // legacy fleet retires evenly over one lifetime
          const legacyNow = Math.max(0, (c.existing || 0) * (1 - y / life));
          const cohortAlive = s.cohorts.filter(k => y - k.y < life).reduce((a, k) => a + k.n, 0);
          const before = legacyNow + cohortAlive;
          const ramp = Math.max(1, c.deployYears || 1);
          const start = Math.min(c.existing || 0, c.target);
          const goal = c.target > start ? start + (c.target - start) * Math.min(1, y / ramp) : c.target;
          n = Math.max(0, Math.round(goal - before));
          s.cohorts.push({ y, n });
          active[c.name] = before + n;
        }
        builds[c.name] = n;
        capexBuild += learningCost(c.unitCost, Math.max(1, (c.priorUnits || 0) + 1), (c.priorUnits || 0) + s.built, n, c.learningRate);
        capexLaunch += launchCost(c, n);
        s.built += n;
        activeTotal += active[c.name];
      }
      const rv = cfg.revenue({ y, active, activeTotal, builds });
      const revenue = Math.max(0, rv.revenue || 0);
      const opexVar = revenue * (cfg.opexPctRevenue || 0);
      const opexFixed = (cfg.opexFixed || 0) + (cfg.opexPerSat || 0) * activeTotal;
      const upfront = y === 1 ? (cfg.upfront || 0) : 0;
      const capex = capexBuild + capexLaunch + upfront;
      const cf = revenue - opexVar - opexFixed - capex;
      const df = Math.pow(1 + cfg.discountRate, -y);
      const prevCum = cum;
      cum += cf;
      npv += cf * df;
      pvRev += revenue * df;
      pvRevOpex += (revenue - opexVar) * df;
      const priced = rv.priced != null ? Math.max(0, rv.priced) : revenue;   // part of revenue that scales with price
      pvPricedNet += priced * (1 - (cfg.opexPctRevenue || 0)) * df;
      if (payback === null && cum >= 0 && y > 1 && prevCum < 0) payback = y;
      if (payback === null && y === 1 && cf >= 0) payback = 1;
      rows.push({ y, builds, active, activeTotal, capexBuild, capexLaunch, upfront, capex,
        opexFixed, opexVar, opex: opexFixed + opexVar, revenue, cf, cum, df, detail: rv });
    }
    // Price multiple k such that NPV = 0 when the price-proportional revenue is scaled by k
    // (volumes held fixed; variable opex scales with revenue). k <= 0 means non-price revenue
    // alone covers all costs.
    const breakEvenScale = pvPricedNet > 0 ? 1 - npv / pvPricedNet : null;
    const sum = key => rows.reduce((a, r) => a + r[key], 0);
    return {
      rows, npv, payback, breakEvenScale,
      totals: { revenue: sum('revenue'), capex: sum('capex'), opex: sum('opex'), cf: sum('cf'),
        launch: sum('capexLaunch'), build: sum('capexBuild') },
    };
  }

  // Self-checks run by validate.js in the browser (and usable from a console).
  function selfTest() {
    const errs = [];
    const base = {
      years: 10, discountRate: 0, upfront: 1e8, opexFixed: 1e7, opexPerSat: 1e5, opexPctRevenue: 0.1,
      classes: [{ name: 'a', existing: 0, target: 100, deployYears: 3, lifeYears: 5, unitCost: 1e6,
        priorUnits: 0, learningRate: 0.9, massKg: 300, launchMode: 'perKg', pricePerKg: 3000 }],
      revenue: ({ active }) => ({ revenue: active.a * 2e6 }),
    };
    const r0 = simulate(base);
    if (Math.abs(r0.npv - r0.totals.cf) > 1) errs.push('NPV at 0% discount != sum of cash flows');
    const r1 = simulate(Object.assign({}, base, { revenue: ({ active }) => ({ revenue: active.a * 3e6 }) }));
    if (!(r1.npv > r0.npv)) errs.push('Higher price did not raise NPV');
    if (r1.payback !== null && r0.payback !== null && r1.payback > r0.payback) errs.push('Higher price delayed payback');
    const flat = learningCost(1e6, 1, 0, 100, 1);
    const lc = learningCost(1e6, 1, 0, 100, 0.9);
    if (!(lc < flat)) errs.push('Learning curve did not reduce cost');
    if (cap(100, 80, true) !== 80 || cap(100, 120, true) !== 100 || cap(100, 80, false) !== 100) errs.push('Price cap logic wrong');
    const k = r0.breakEvenScale;
    if (k !== null) {
      const rk = simulate(Object.assign({}, base, { revenue: ({ active }) => ({ revenue: active.a * 2e6 * k }) }));
      if (Math.abs(rk.npv) > 1e3) errs.push('Break-even scale does not zero NPV');
    }
    // Break-even with a fixed (non-price) revenue component
    const mixed = p => Object.assign({}, base, { revenue: ({ active }) => ({ revenue: active.a * p + 5e7, priced: active.a * p }) });
    const rm = simulate(mixed(2e6));
    if (rm.breakEvenScale > 0) {
      const rz = simulate(mixed(2e6 * rm.breakEvenScale));
      if (Math.abs(rz.npv) > 1e3) errs.push('Break-even scale wrong with fixed revenue');
    }
    // Retirement: after one lifetime with no ramp the fleet must be replaced, not grow
    const r2 = simulate(Object.assign({}, base, { years: 12 }));
    const last = r2.rows[r2.rows.length - 1];
    if (Math.abs(last.active.a - 100) > 1) errs.push('Fleet does not hold at target after replacement');
    return errs;
  }

  root.Finance = { simulate, learningCost, launchCost, cap, selfTest };
})(typeof window !== 'undefined' ? window : globalThis);
