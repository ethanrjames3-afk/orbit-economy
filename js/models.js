/* Segment models. Each takes a flat value map v (from the operator's inputs) and the
 * price-cap toggle, and returns a Finance.simulate() config plus headline outputs.
 * Inputs shared by all: years, discount, opexFixed, opexPerSat, opexPct, upfront.
 */
(function (root) {
  'use strict';
  const F = root.Finance;

  function fleetClass(v, name, extra) {
    return Object.assign({
      name,
      existing: v.existing, target: v.target, deployYears: v.deployYears, lifeYears: v.lifeYears,
      unitCost: v.unitCost, priorUnits: v.priorUnits || 0, learningRate: v.learningRate,
      massKg: v.massKg,
      launchMode: v.launchMode || (v.rocketPrice != null ? 'perRocket' : 'perKg'),
      pricePerKg: v.pricePerKg, rocketPrice: v.rocketPrice, perLaunch: v.perLaunch,
    }, extra || {});
  }
  function common(v) {
    return { years: v.years, discountRate: v.discount, upfront: v.upfront || 0,
      opexFixed: v.opexFixed || 0, opexPerSat: v.opexPerSat || 0, opexPct: v.opexPct || 0,
      opexPctRevenue: v.opexPct || 0 };
  }

  const MODELS = {
    /* Broadband LEO: capacity per satellite x sellable share / busy-hour demand per subscriber
     * gives the subscribers the fleet can carry; demand grows from today's subscriber count.
     * Subscribers = min(capacity-limited, demand); revenue = subscribers x ARPU x 12. */
    broadband: {
      label: 'Broadband: capacity → subscribers × ARPU',
      build(v, capOn) {
        const price = F.cap(v.arpu, v.altArpu, capOn);
        const cfg = Object.assign(common(v), {
          classes: [fleetClass(v, 'sats')],
          revenue({ y, active }) {
            const capSubs = active.sats * v.capGbps * 1000 * v.sellable / v.perSubMbps;
            // demand ramps linearly from today's count to the addressable target
            const demand = v.subsNow + (v.subsTarget - v.subsNow) * Math.min(1, (y - 1) / Math.max(1, v.rampYears));
            const subs = Math.max(0, Math.min(capSubs, demand));
            return { revenue: subs * price * 12 + (v.otherRev || 0), priced: subs * price * 12, subs, capSubs, demand, limited: capSubs < demand ? 'capacity' : 'demand', price };
          },
        });
        return { cfg, price };
      },
      headline(res, v, op) {
        const u = (op && op.unitName) || 'Subscribers';
        const r1 = res.rows[0], r5 = res.rows[Math.min(4, res.rows.length - 1)];
        return [
          [u + ', year 1', fmtN(r1.detail.subs), r1.detail.limited + '-limited'],
          [u + ', year 5', fmtN(r5.detail.subs), r5.detail.limited + '-limited'],
          ['Fleet could carry, year 1', fmtN(r1.detail.capSubs), 'at ' + v.perSubMbps + ' Mbps busy-hour each'],
        ];
      },
    },

    /* Micro-GEO: each satellite's throughput is leased out. Revenue = active x Gbps x 1000 x fill x $/Mbps/month x 12. */
    microgeo: {
      label: 'Micro-GEO: capacity leases',
      build(v, capOn) {
        const price = F.cap(v.leasePrice, v.altLeasePrice, capOn);
        const cfg = Object.assign(common(v), {
          classes: [fleetClass(v, 'sats')],
          revenue({ active }) {
            const mbps = active.sats * v.capGbps * 1000 * v.fill;
            return { revenue: mbps * price * 12, mbps, price };
          },
        });
        return { cfg, price };
      },
      headline(res) {
        const r1 = res.rows[0], rL = res.rows[res.rows.length - 1];
        return [
          ['Leased capacity, year 1', fmtN(r1.detail.mbps / 1000) + ' Gbps', ''],
          ['Leased capacity, final year', fmtN(rL.detail.mbps / 1000) + ' Gbps', ''],
          ['Lease price used', '$' + fmtN(r1.detail.price) + ' /Mbps/mo', ''],
        ];
      },
    },

    /* Earth observation: two fleets (medium-res daily coverage + high-res). Revenue starts at
     * today's run-rate and grows; it is scaled down if the medium-res fleet falls below the size
     * needed for daily coverage. Price is an index (1.0 = today's pricing); the cap compares it with
     * the cheapest alternative's price relative to today's. The cost side is fleet replacement. */
    eo: {
      label: 'Earth observation: imagery revenue vs fleet replacement',
      build(v, capOn) {
        const idx = F.cap(v.priceIndex, v.altPriceIndex, capOn);
        const cfg = Object.assign(common(v), {
          classes: [
            fleetClass(v, 'doves'),
            { name: 'hires', existing: v.hrExisting, target: v.hrTarget, deployYears: v.hrDeployYears,
              lifeYears: v.hrLifeYears, unitCost: v.hrUnitCost, priorUnits: v.hrPriorUnits || 0,
              learningRate: v.learningRate, massKg: v.hrMassKg, launchMode: 'perKg', pricePerKg: v.pricePerKg },
          ],
          revenue({ y, active }) {
            const coverage = Math.min(1, active.doves / Math.max(1, v.coverageFleet));
            const volume = v.revenueNow * Math.pow(1 + v.revenueGrowth, y - 1);
            return { revenue: volume * idx * coverage, coverage, idx, volume };
          },
        });
        return { cfg, price: idx };
      },
      headline(res) {
        const r1 = res.rows[0], rL = res.rows[res.rows.length - 1];
        return [
          ['Price index used', r1.detail.idx.toFixed(2) + '×', '1.00 = today’s pricing'],
          ['Revenue at today’s prices, final year', '$' + fmtN(rL.detail.volume), ''],
          ['Daily-coverage fleet, final year', Math.round(rL.detail.coverage * 100) + '%', ''],
        ];
      },
    },

    /* In-space manufacturing: each flight is a single-use capsule + bus. Revenue per return
     * flight = commercial payload revenue + government (e.g. reentry test) revenue. */
    capsule: {
      label: 'In-space manufacturing: revenue per return flight',
      build(v, capOn) {
        const payload = F.cap(v.payloadRev, v.altPayloadRev, capOn);
        const flights = y => Math.min(v.maxFlights, v.flightsNow + v.flightGrowth * (y - 1));
        const cfg = Object.assign(common(v), {
          classes: [{ name: 'flights', expendable: true, buildsPerYear: flights, unitCost: v.unitCost,
            priorUnits: v.priorUnits || 0, learningRate: v.learningRate, massKg: v.massKg,
            launchMode: 'perKg', pricePerKg: v.pricePerKg }],
          revenue({ active }) {
            const perFlight = payload + v.govRev;
            return { revenue: active.flights * perFlight, priced: active.flights * payload, flights: active.flights, perFlight };
          },
        });
        return { cfg, price: payload };
      },
      headline(res) {
        const r1 = res.rows[0], rL = res.rows[res.rows.length - 1];
        return [
          ['Flights, year 1', fmtN(r1.detail.flights), ''],
          ['Flights, final year', fmtN(rL.detail.flights), ''],
          ['Revenue per flight', '$' + fmtN(r1.detail.perFlight), ''],
        ];
      },
    },
  };

  function fmtN(x) {
    if (x == null || !isFinite(x)) return '—';
    const a = Math.abs(x);
    if (a >= 1e9) return (x / 1e9).toFixed(a >= 1e10 ? 1 : 2) + 'B';
    if (a >= 1e6) return (x / 1e6).toFixed(a >= 1e7 ? 1 : 2) + 'M';
    if (a >= 1e4) return (x / 1e3).toFixed(0) + 'k';
    if (a >= 100) return Math.round(x).toLocaleString('en-US');
    return (+x.toPrecision(3)).toString();
  }

  root.Models = MODELS;
  root.fmtN = fmtN;
})(window);
