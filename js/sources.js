/* Source registry. Every number on the site points to one of these ids, or is marked
 * conf:'assumption' with a note explaining where it came from.
 *
 * Confidence levels (weakest wins when an item cites several sources):
 *   filing          regulatory or statutory document: SEC, FCC, NASA contract awards, regulated
 *                   financial results (Eutelsat)
 *   company stated  the company's own release, website, executive statement, or an industry
 *                   association's own report (Space Foundation, SIA)
 *   press estimate  journalists, analysts, reference sites, trackers, resellers
 *   assumption      a modelling choice; not a fact. Always carries a note.
 * Collected 2026-12-16. Quotes were checked against the page where noted in README.md.
 */
(function (root) {
  'use strict';
  const S = {
    /* ---------- orbital data ---------- */
    celestrak: { title: 'CelesTrak GP data, active satellites (bundled snapshot)', publisher: 'CelesTrak / USSPACECOM via Space-Track.org', url: 'https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=json', date: '2026-12-17', conf: 'press estimate',
      note: 'Catalogue count from tracking data, on the same footing as other trackers. Counts catalogued objects by name, not operational status.' },

    /* ---------- SpaceX / Starlink ---------- */
    nasa_iss_facts: { title: 'International Space Station Facts and Figures', publisher: 'NASA', url: 'https://www.nasa.gov/international-space-station/space-station-facts-and-figures/', date: 'accessed 2026-12-16', conf: 'company stated',
      note: 'Used only for the shape of the 3D ISS model: 109 m end to end, 94 m truss, 73 m array length, eight main arrays.' },
    wiki_tiangong: { title: 'Tiangong space station (module table and infobox)', publisher: 'Wikipedia, citing CMSA', url: 'https://en.wikipedia.org/wiki/Tiangong_space_station', date: 'accessed 2026-12-16', conf: 'press estimate',
      note: 'Used only for the shape of the 3D Tiangong model: module lengths and diameters, overall about 55.6 x 39 m.' },
    spacex_s1: { title: 'SpaceX Form S-1/A (Amendment No. 2)', publisher: 'SEC EDGAR', url: 'https://www.sec.gov/Archives/edgar/data/1181412/000162828026040364/spaceexplorationtechnologib.htm', date: '2026-06-03', conf: 'filing' },
    starlink_q3: { title: 'Starlink reaches 13.6 million subscribers as SpaceX revenue jumps (Q3 2026 results, as reported)', publisher: 'Broadband Breakfast', url: 'https://broadbandbreakfast.com/starlink-reaches-13-6-million-subscribers-globally-as-spacex-revenue-jumps-161/', date: '2026-10', conf: 'company stated',
      note: 'Company-reported quarterly figure relayed by the press; the 10-Q itself was not checked.' },
    mcdowell_starlink: { title: 'Starlink statistics (launched, in orbit, working)', publisher: 'Jonathan McDowell, planet4589.org', url: 'https://planet4589.org/space/con/star/stats.html', date: '2026-12-14', conf: 'press estimate' },
    fcc_gen2_2026: { title: 'FCC grants SpaceX an additional 7,500 Gen2 Starlink satellites (DA 26-36)', publisher: 'FCC', url: 'https://docs.fcc.gov/public/attachments/DA-26-36A1.txt', date: '2026-01-09', conf: 'filing' },
    fcc_gen1: { title: 'FCC approves SpaceX request to lower Starlink altitude (4,408 satellites)', publisher: 'Via Satellite', url: 'https://www.satellitetoday.com/government-military/2021/04/27/fcc-approves-spacex-request-to-lower-starlinks-altitude/', date: '2021-04-27', conf: 'press estimate' },
    sfn_v2mini: { title: 'SpaceX unveils first batch of larger, upgraded Starlink satellites', publisher: 'Spaceflight Now', url: 'https://spaceflightnow.com/2023/02/26/spacex-unveils-first-batch-of-larger-upgraded-starlink-satellites/', date: '2023-02-26', conf: 'press estimate' },
    sfn_29: { title: 'SpaceX to launch 29 Starlink satellites on Falcon 9', publisher: 'Spaceflight Now', url: 'https://spaceflightnow.com/2026/05/20/live-coverage-spacex-to-launch-29-starlink-satellites-on-falcon-9-rocket-from-cape-canaveral-13/', date: '2026-05-20', conf: 'press estimate' },
    sfn_f9price: { title: 'Falcon 9 list price $74 million, up from $70 million', publisher: 'Spaceflight Now', url: 'https://spaceflightnow.com/2026/02/24/live-coverage-spacex-to-launch-29-starlink-satellites-on-falcon-9-rocket-from-cape-canaveral-8/', date: '2026-02-24', conf: 'press estimate' },
    tnw_starlink_price: { title: 'Starlink raises residential prices ($55 / $85 / $130)', publisher: 'The Next Web', url: 'https://thenextweb.com/news/starlink-price-increase-standby-mode-roam-residential', date: '2026-05-18', conf: 'press estimate' },
    spacex_rideshare: { title: 'SpaceX Rideshare price estimator (100 kg to SSO, Apr 2027 = $0.7M)', publisher: 'SpaceX', url: 'https://rideshare.spacex.com/search?orbitClassification=2&launchDate=2027-04-16&payloadMass=100', date: '2026-12-16', conf: 'company stated' },

    /* ---------- Amazon Leo (Project Kuiper) ---------- */
    fcc_leo_2026: { title: 'FCC order on Amazon Leo milestone (DA 26-553)', publisher: 'FCC', url: 'https://docs.fcc.gov/public/attachments/DA-26-553A1.txt', date: '2026-06-05', conf: 'filing' },
    amazon_launches: { title: 'Amazon Leo launch progress updates', publisher: 'Amazon', url: 'https://www.aboutamazon.com/news/innovation-at-amazon/project-kuiper-satellite-rocket-launch-progress-updates', date: '2026-12-09', conf: 'company stated' },
    amazon_20missions: { title: 'Amazon Leo plans to double launch rate (20 missions; >100 launches contracted)', publisher: 'Amazon', url: 'https://aboutamazon.com/news/amazon-leo/amazon-leo-plans-double-launch-rate-20-missions', date: '2026-03-23', conf: 'company stated' },
    amazon_terminals: { title: 'First look at Project Kuiper’s low-cost customer terminals (<$400 to produce)', publisher: 'Amazon', url: 'https://www.aboutamazon.com/news/innovation-at-amazon/heres-your-first-look-at-project-kuipers-low-cost-customer-terminals', date: '2023-03-14', conf: 'company stated' },
    amazon_altitude: { title: 'Project Kuiper first launch (630 km operating orbit)', publisher: 'Amazon', url: 'https://www.aboutamazon.com/md/news/innovation-at-amazon/project-kuiper-satellite-internet-first-launch', date: '2025', conf: 'company stated' },
    lightreading_leo: { title: 'Amazon Leo still tracking for 2026 service launch as production ramps', publisher: 'Light Reading', url: 'https://lightreading.com/satellite/amazon-leo-still-tracking-for-2026-service-launch-as-satellite-production-ramps', date: '2026-10-12', conf: 'press estimate' },
    ula_atlas_2016: { title: 'ULA releases commercial pricing for Atlas launches (Atlas V 401 $109M)', publisher: 'Defense Daily', url: 'https://www.defensedaily.com/ula-releases-commercial-pricing-for-atlas-launches', date: '2016-11', conf: 'press estimate' },

    /* ---------- Eutelsat OneWeb ---------- */
    eutelsat_fy26: { title: 'Eutelsat full-year 2025-26 results', publisher: 'Eutelsat (regulated release)', url: 'https://www.mynewsdesk.com/eutelsat/pressreleases/full-year-2025-26-results-3460129', date: '2026-08-06', conf: 'filing' },
    eoportal_oneweb: { title: 'OneWeb mission description', publisher: 'ESA eoPortal', url: 'https://eoportal.org/satellite-missions/oneweb', date: 'reference', conf: 'press estimate' },
    airbus_oneweb_brochure: { title: 'OneWeb services brochure (>7 Gbps per satellite)', publisher: 'Airbus', url: 'https://www.criticalcommunications.airbus.com/sites/default/files/2025-05/OneWeb%20Services%20Brochure.pdf', date: '2025-05', conf: 'company stated' },
    airbus_340: { title: 'Airbus awarded Eutelsat contract for a further 340 LEO satellites', publisher: 'Airbus', url: 'https://www.airbus.com/en/newsroom/press-releases/2026-01-airbus-awarded-eutelsat-contract-for-further-340-low-earth-orbit', date: '2026-01-12', conf: 'company stated' },
    airbus_229: { title: 'Eutelsat orders 229 additional OneWeb satellites from Airbus (669 in total)', publisher: 'Airbus', url: 'https://www.airbus.com/en/newsroom/press-releases/2026-09-eutelsat-orders-229-additional-oneweb-satellites-from-airbus', date: '2026-09-10', conf: 'company stated' },
    viasat_today_229: { title: 'Eutelsat taps Airbus and Aerospacelab (≈€1B / $1.16B for 229 satellites)', publisher: 'Via Satellite', url: 'https://www.satellitetoday.com/manufacturing/2026/09/10/eutelsat-taps-airbus-and-aerospacelab-for-oneweb-and-iris%C2%B2-satellites/', date: '2026-09-10', conf: 'press estimate' },
    space_oneweb_dec26: { title: 'Falcon 9 launches first 32 new-build OneWeb satellites', publisher: 'Space.com', url: 'https://www.space.com/space-exploration/launches-spacecraft/spacex-falcon-9-launch-eutelsat-oneweb-internet-satellites-vandenberg', date: '2026-12-07', conf: 'press estimate' },

    /* ---------- Astranis ---------- */
    astranis_series_e: { title: 'Astranis Series E (> $1.2B raised; five satellites on orbit; > $1B backlog)', publisher: 'Astranis', url: 'https://www.astranis.com/blog/series-e-raise-advanced-high-orbit-spacecraft', date: '2026-05', conf: 'company stated' },
    astranis_f9: { title: 'Astranis secures another Falcon 9 launch (four MicroGEOs on a dedicated Falcon 9)', publisher: 'Astranis', url: 'https://astranis.com/blog/astranis-secures-another-falcon-9-launch-set-to-launch-more-geo-satellites-than-rest-of-industry-combined', date: '2025', conf: 'company stated' },
    astranis_arcturus: { title: 'Arcturus satellite anomaly and Alaska service update', publisher: 'Astranis', url: 'https://astranis.com/blog/arcturus-satellite-anomaly-alaska-service-update', date: '2023', conf: 'company stated' },
    sfn_astranis: { title: 'SpaceX to launch 4 Astranis satellites (customers, 8–10 yr design life)', publisher: 'Spaceflight Now', url: 'https://spaceflightnow.com/2024/12/29/live-coverage-spacex-to-launch-4-astranis-satellites-on-falcon-9-rocket-from-cape-canaveral/', date: '2024-12-29', conf: 'press estimate' },
    wiki_astranis: { title: 'Astranis (Arcturus: 350 kg, 7.5 Gbps design)', publisher: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Astranis', date: '2026', conf: 'press estimate' },
    wiki_agila: { title: 'Agila (satellite): 400 kg', publisher: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Agila_(satellite)', date: '2026', conf: 'press estimate' },
    viasat_today_astranis: { title: 'Astranis plans dedicated Falcon 9 to launch 6 MicroGEO satellites (Block 3 Q1 2027, Block 4 2028)', publisher: 'Via Satellite', url: 'https://www.satellitetoday.com/launch/2026/10/26/astranis-plans-dedicated-falcon-9-to-launch-6-microgeo-satellites/', date: '2026-10-26', conf: 'press estimate' },
    euroconsult_prices: { title: 'Satellite bandwidth prices are tumbling (data capacity −77% in five years, Euroconsult)', publisher: 'SatNews', url: 'https://satnews.com/2024/02/13/forresters-digest-satellite-bandwidth-prices-are-tumbling/', date: '2024-02-13', conf: 'press estimate' },

    /* ---------- Planet ---------- */
    planet_10k: { title: 'Planet Labs PBC Form 10-K, fiscal year ended 31 Jan 2026', publisher: 'SEC EDGAR', url: 'https://www.sec.gov/Archives/edgar/data/1836833/000119312526119957/pl-20260131.htm', date: '2026-03-23', conf: 'filing' },
    planet_10q: { title: 'Planet Labs PBC Form 10-Q, quarter ended 31 Oct 2026', publisher: 'SEC EDGAR', url: 'https://www.sec.gov/Archives/edgar/data/1836833/000119312526493236/pl-20261031.htm', date: '2026-12-10', conf: 'filing' },
    planet_q3_release: { title: 'Planet reports Q3 FY2027 results (guidance: revenue $430–435M, capex $100–115M)', publisher: 'Planet (press release, syndicated copy)', url: 'https://greenstocknews.com/news/nyse/pl/planet-reports-financial-results-for-third-quarter-of-fiscal-year-2027', date: '2026-12', conf: 'company stated' },
    planet_q1_release: { title: 'Planet reports Q1 FY2027 results (nine Pelicans on orbit)', publisher: 'Planet', url: 'https://investors.planet.com/news/news-details/2026/Planet-Reports-Financial-Results-for-First-Quarter-of-Fiscal-Year-2027/default.aspx', date: '2026-06', conf: 'company stated' },
    planet_nov25_launch: { title: 'Planet launches Pelican-5, Pelican-6 and 36 SuperDoves', publisher: 'Planet', url: 'https://investors.planet.com/news/news-details/2025/Planet-Launches-High-Resolution-Pelican-5-Pelican-6-Satellites-and-36-SuperDoves/default.aspx', date: '2025-11-28', conf: 'company stated' },
    eosda_prices: { title: 'EOSDA high-resolution imagery price list (KOMPSAT-3 0.5 m archive $11/km²)', publisher: 'EOS Data Analytics (reseller)', url: 'https://eos.com/wp-content/docs/high-resolution-imagery/EOSDA-High-Resolution-Imagery-Price-List-%5BEN%5D.pdf', date: '2026', conf: 'company stated' },

    /* ---------- Varda ---------- */
    varda_gov: { title: 'Varda for government (tens of kg payload, >100 W, monthly cadence by 2026)', publisher: 'Varda', url: 'https://varda.com/government', date: '2026', conf: 'company stated' },
    varda_w5: { title: 'Varda W-5 mission page', publisher: 'Varda', url: 'https://www.varda.com/mission/w-5', date: '2026-01', conf: 'company stated' },
    varda_w4: { title: 'Varda W-4 mission page', publisher: 'Varda', url: 'https://www.varda.com/mission/w-4', date: '2026-05', conf: 'company stated' },
    varda_w7: { title: 'Varda W-7 capsule lands at Koonibba ("fifth mission to return this year")', publisher: 'Webull news (company release)', url: 'https://www.webull.com/news/16038410440016896', date: '2026-12-04', conf: 'company stated' },
    varda_afrl: { title: 'Varda wins $48M contract for reentry payload testing (AFRL)', publisher: 'Aviation Week', url: 'https://aviationweek.com/space/commercial-space/varda-space-wins-48m-contract-reentry-payload-testing', date: '2024-11-26', conf: 'press estimate' },
    varda_series_d: { title: 'Varda announces $251M Series D ($598M raised in total)', publisher: 'Cooley', url: 'https://www.cooley.com/news/coverage/2026/2026-09-30-varda-announces-$251-million-series-d', date: '2026-09-30', conf: 'press estimate' },
    varda_w3: { title: 'Varda lands third capsule (W-3) carrying hypersonic flight data', publisher: 'Defense News', url: 'https://www.defensenews.com/space/2025/05/14/varda-lands-third-space-capsule-carrying-key-hypersonic-flight-data', date: '2025-05-14', conf: 'press estimate' },
    wiki_varda: { title: 'Varda Space Industries (mission list)', publisher: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Varda_Space_Industries', date: '2026', conf: 'press estimate' },
    spacereview_iss: { title: 'NASA raises ISS commercial prices (crew time $130,000/hr, upmass $20,000/kg)', publisher: 'The Space Review', url: 'https://thespacereview.com/article/4152/1', date: '2021-02', conf: 'press estimate' },

    /* ---------- broadband alternatives ---------- */
    broadbandnow: { title: 'Home internet costs by state (US average $81.16/month)', publisher: 'BroadbandNow', url: 'https://broadbandnow.com/research/home-internet-costs-by-state', date: '2026-03-25', conf: 'press estimate' },
    viasat_plans: { title: 'Viasat residential plans (Unleashed $99.99/mo after promotion)', publisher: 'Viasat', url: 'https://www.viasat.com/isg', date: '2026-12', conf: 'company stated' },

    /* ---------- stations ---------- */
    nasa_axiom_2020: { title: 'NASA selects first commercial destination module for the ISS ($140M max)', publisher: 'NASA', url: 'https://www.nasa.gov/news-release/nasa-selects-first-commercial-destination-module-for-international-space-station', date: '2020-01', conf: 'filing' },
    aiaa_whitson: { title: 'Q&A: Axiom’s Peggy Whitson on space station assembly', publisher: 'Aerospace America (AIAA)', url: 'https://aerospaceamerica.aiaa.org/qa-axioms-peggy-whitson-on-space-station-assembly/', date: '2026', conf: 'company stated' },
    axiom_525: { title: 'Axiom Space closes oversubscribed financing at $525M', publisher: 'Axiom Space', url: 'https://axiomspace.com/release/axiom-space-closes-oversubscribed-financing-at-525m', date: '2026-06', conf: 'company stated' },
    axiom_seat: { title: 'Axiom’s CEO explains the ~$70 million ticket', publisher: 'AOL (syndicated)', url: 'https://www.aol.com/axioms-ceo-explains-us-70-093201590.html', date: 'undated', conf: 'press estimate' },
    nasa_ax4: { title: 'Fourth NASA-enabled private flight to the space station completes safely', publisher: 'NASA', url: 'https://www.nasa.gov/humans-in-space/fourth-nasa-enabled-private-flight-to-space-station-completes-safely/', date: '2025-07', conf: 'company stated' },
    nasa_ax5: { title: 'NASA selects Axiom Space for fifth private mission (NET Jan 2027)', publisher: 'NASA', url: 'https://www.nasa.gov/news-release/nasa-selects-axiom-space-for-fifth-private-mission-to-space-station', date: '2026-01', conf: 'filing' },
    payload_haven1: { title: 'Vast delays Haven-1 launch to 2027', publisher: 'Payload', url: 'https://payloadspace.com/vast-delays-haven-1-launch-to-2027/', date: '2026', conf: 'press estimate' },
    wiki_haven1: { title: 'Haven-1 (≈14,000 kg)', publisher: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Haven-1', date: '2026', conf: 'press estimate' },
    vast_demo: { title: 'Haven Demo mission complete: successful deorbit validates path to Haven-1', publisher: 'Vast', url: 'https://www.vastspace.com/updates/haven-demo-mission-complete-successful-deorbit-validates-path-to-haven-1', date: '2026-02', conf: 'company stated' },
    satnews_vast: { title: 'Vast secures $500M in Series A and debt financing', publisher: 'SatNews', url: 'https://satnews.com/2026/03/09/vast-secures-500m-in-series-a-and-debt-financing-to-accelerate-commercial-space-station-production/', date: '2026-03-09', conf: 'press estimate' },
    viasat_today_vast: { title: 'Vast and Sierra Space post new funding rounds (Vast > $1B total)', publisher: 'Via Satellite', url: 'https://www.satellitetoday.com/finance/2026/03/05/vast-and-sierra-space-post-new-funding-rounds/', date: '2026-03-05', conf: 'press estimate' },
    nasa_cld_adjust: { title: 'NASA adjusts agreements to benefit commercial station development', publisher: 'NASA', url: 'https://www.nasa.gov/humans-in-space/commercial-space/leo-economy/nasa-adjusts-agreements-to-benefit-commercial-station-development', date: '2024', conf: 'filing' },
    nasa_cld_2021: { title: 'NASA selects companies to develop commercial destinations in space', publisher: 'NASA', url: 'https://www.nasa.gov/news-release/nasa-selects-companies-to-develop-commercial-destinations-in-space/', date: '2021-12', conf: 'filing' },
    airbus_starlab: { title: 'Future space stations: Starlab (launch 2029)', publisher: 'Airbus', url: 'https://www.airbus.com/en/products-services/space/in-space-infrastructure/future-space-stations', date: '2026', conf: 'company stated' },
    spaceq_voyager: { title: 'Voyager Technologies Q3 2026 results (Starlab reservations ≈ $700M)', publisher: 'SpaceQ', url: 'https://spaceq.ca/voyager-technologies-q3-2026-results/', date: '2026-11', conf: 'press estimate' },
    voyager_ipo: { title: 'Voyager announces pricing of IPO (12,348,387 shares at $31)', publisher: 'Voyager (press release)', url: 'https://www.silicon.co.uk/press-release/voyager-announces-pricing-of-initial-public-offering', date: '2025-06', conf: 'company stated' },
    aiaa_blue_exit: { title: 'Blue Origin exits NASA commercial space station competition', publisher: 'AIAA', url: 'https://aiaa.org/2026/11/13/blue-origin-exits-nasa-commercial-space-station-competition/', date: '2026-11-13', conf: 'press estimate' },
    nasa_cldc: { title: 'JSC procurement: Commercial LEO Destinations (CLDC) — final RFP, award spring 2027', publisher: 'NASA', url: 'https://www.nasa.gov/johnson/jsc-procurement/cldc', date: '2026-12', conf: 'filing' },
    nasa_staying_leo: { title: 'Staying in Low Earth Orbit (NASA strategy document)', publisher: 'NASA', url: 'https://www.nasa.gov/wp-content/uploads/2026/03/staying-in-low-earth-orbit.pdf', date: '2026-03', conf: 'filing' },
    nasa_usdv: { title: 'NASA selects International Space Station US Deorbit Vehicle ($843M)', publisher: 'NASA', url: 'https://www.nasa.gov/news-release/nasa-selects-international-space-station-us-deorbit-vehicle', date: '2024-06', conf: 'filing' },

    /* ---------- totals ---------- */
    sf_2026: { title: 'The Space Report 2026: global space economy $686B in 2025', publisher: 'Space Foundation', url: 'https://www.spacefoundation.org/wp-content/uploads/2026/07/SF-GSE-REPORT-2026July-FOR-RELEASE.pdf', date: '2026-07-21', conf: 'company stated' },
    sia_2026: { title: 'SIA 29th annual State of the Satellite Industry Report (BryceTech): $429B in 2025', publisher: 'Satellite Industry Association', url: 'https://sia.org/affordability-productivity-drive-historic-satellite-industry-growth-satellite-industry-association-releases-29th-annual-state-of-the-satellite-industry-report/', date: '2026', conf: 'company stated' },
  };

  const CONFS = ['filing', 'company stated', 'press estimate', 'assumption'];
  const CONF_TEXT = {
    'filing': 'regulatory or statutory document (SEC, FCC, NASA awards, regulated results)',
    'company stated': 'the company’s own release, website or executive; industry-association reports',
    'press estimate': 'journalists, analysts, reference sites, trackers',
    'assumption': 'a modelling choice, explained in its note; not a fact',
  };

  // item: { src: 'id' | ['id', ...], conf?: 'assumption', note? }
  function resolve(item) {
    const ids = item.src == null ? [] : [].concat(item.src);
    const sources = ids.map(id => S[id]).filter(Boolean);
    const missing = ids.filter(id => !S[id]);
    let conf = item.conf;
    if (!conf) conf = sources.reduce((w, s) => CONFS.indexOf(s.conf) > CONFS.indexOf(w) ? s.conf : w, sources.length ? 'filing' : 'assumption');
    return { conf, sources, missing };
  }

  function usage() {
    const u = {};
    const add = it => [].concat(it.src || []).forEach(id => { u[id] = (u[id] || 0) + 1; });
    (root.OPERATORS || []).forEach(o => { o.facts.forEach(add); o.inputs.forEach(add); });
    if (root.STATIONS) { root.STATIONS.stations.forEach(s => s.facts.forEach(add)); root.STATIONS.context.facts.forEach(add); }
    if (root.TOTALS) root.TOTALS.reports.forEach(r => { add({ src: r.src }); r.headline.forEach(add); (r.breakdown || []).forEach(add); });
    return u;
  }

  root.SOURCES = S;
  root.Sources = { CONFS, CONF_TEXT, resolve, usage };
})(window);
