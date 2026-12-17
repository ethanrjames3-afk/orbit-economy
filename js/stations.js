/* Commercial stations (public information only) and global space-economy totals.
 * Collected 2026-12-16. Every fact cites a source id from js/sources.js. */
(function (root) {
  'use strict';
  root.STATIONS = {
    banner: 'None of these stations is in orbit or carrying crew yet. Schedules have slipped repeatedly, NASA’s funding plan has changed, and most costs and prices are unpublished. Treat everything here as a status snapshot, not a forecast.',
    intro: 'NASA plans to retire the International Space Station around 2030 and buy services from commercial stations instead. Four US teams received NASA development money; their status as of December 2026 is below.',
    context: {
      title: 'NASA Commercial LEO Destinations (CLD) programme',
      facts: [
        { label: 'ISS end of life', value: 'Operational life ends in 2030, followed by a controlled deorbit', src: 'nasa_usdv' },
        { label: 'US Deorbit Vehicle', value: '$843M total potential value, awarded to SpaceX (2024)', src: 'nasa_usdv' },
        { label: 'Funding gap', value: 'NASA says it "cannot afford" two commercial stations and today cannot afford even one (Mar 2026)', src: 'nasa_staying_leo' },
        { label: 'Phase 2 procurement', value: 'On hold Aug 2025, resumed Jun 2026; final RFP 9 Oct 2026, proposals due 14 Dec 2026, award planned spring 2027', src: 'nasa_cldc' },
        { label: 'Phase 1 awards (Dec 2021)', value: 'Nanoracks/Starlab $160M; Blue Origin/Orbital Reef $130M', src: 'nasa_cld_2021' },
      ],
    },
    stations: [
      {
        id: 'axiom', name: 'Axiom Station', status: 'Module in build', who: 'Axiom Space (Houston)',
        summary: 'Plans to attach its first module to the ISS, then detach as a free-flying station. Already sells private astronaut missions to the ISS.',
        facts: [
          { label: 'NASA module contract', value: '$140M maximum value (Jan 2020)', src: 'nasa_axiom_2020' },
          { label: 'First module', value: 'Payload Power Thermal Module, launch slated for early 2028', src: 'aiaa_whitson' },
          { label: 'Final configuration', value: 'Five modules, up to eight crew', src: 'aiaa_whitson' },
          { label: 'Financing', value: 'More than $525M closed (Jun 2026)', src: 'axiom_525' },
          { label: 'Private missions', value: 'Ax-4 launched 25 Jun 2025; Ax-5 targeted no earlier than Jan 2027', src: ['nasa_ax4', 'nasa_ax5'] },
          { label: 'Seat price', value: 'Around $70M including training (press; set case by case)', src: 'axiom_seat' },
        ],
      },
      {
        id: 'vast', name: 'Vast Haven-1', status: 'Pre-launch', who: 'Vast (Long Beach)',
        summary: 'A single-module station to launch on a Falcon 9, with crews flying on Crew Dragon. Haven-2 is Vast’s bid for NASA’s Phase 2 contract.',
        facts: [
          { label: 'Haven-1 launch', value: 'No earlier than Q1 2027', src: 'payload_haven1' },
          { label: 'Crew', value: 'Up to four, for missions of up to two weeks', src: 'payload_haven1' },
          { label: 'Mass', value: '≈ 14,000 kg at launch', src: 'wiki_haven1' },
          { label: 'Haven Demo', value: 'Completed 49 test objectives; deorbited Feb 2026', src: 'vast_demo' },
          { label: 'Funding', value: '$500M in Mar 2026 ($300M equity, $200M debt); over $1B in total', src: ['satnews_vast', 'viasat_today_vast'] },
          { label: 'NASA Phase 2', value: 'Haven-2 is the company’s primary CLD Phase 2 bid', src: 'satnews_vast' },
        ],
      },
      {
        id: 'starlab', name: 'Starlab', status: 'In design', who: 'Starlab Space (Voyager Technologies, Airbus and partners)',
        summary: 'A single-launch station designed to fly fully outfitted on one Starship.',
        facts: [
          { label: 'NASA funded agreement', value: '$217.5M total (from $160M, plus $57.5M)', src: ['nasa_cld_adjust', 'nasa_cld_2021'] },
          { label: 'Launch', value: 'Scheduled for 2029 on a single launch', src: 'airbus_starlab' },
          { label: 'Customer reservations', value: 'About $700M (Nov 2026)', src: 'spaceq_voyager' },
          { label: 'Parent company', value: 'Voyager IPO: 12,348,387 shares at $31 (Jun 2025)', src: 'voyager_ipo' },
        ],
      },
      {
        id: 'orbital_reef', name: 'Orbital Reef', status: 'Lead partner withdrew from Phase 2', who: 'Blue Origin with Sierra Space',
        summary: 'A mixed-use business park in orbit. Blue Origin withdrew from NASA’s Phase 2 competition in November 2026.',
        facts: [
          { label: 'NASA funded agreement', value: '$172M total (from $130M, plus $42M)', src: ['nasa_cld_adjust', 'nasa_cld_2021'] },
          { label: 'Status', value: 'Blue Origin withdrew from the CLD competition (13 Nov 2026)', src: 'aiaa_blue_exit' },
        ],
      },
    ],
    footer: 'Commercial ISS prices for crew time and cargo date from 2021 and are listed on the Varda card for comparison.',
  };

  root.TOTALS = {
    intro: 'Two widely cited annual estimates. They define the economy differently (the Space Foundation includes government budgets; SIA counts the satellite industry), so they are shown separately and never added together.',
    reports: [
      {
        title: 'Space Foundation: The Space Report 2026 (2025 data)', src: 'sf_2026',
        headline: [
          { label: 'Global space economy, 2025', value: 686e9, src: 'sf_2026', note: '+12% year on year' },
          { label: 'Commercial, 2025', value: 544.3e9, src: 'sf_2026', note: '79% of total' },
          { label: 'Government budgets, 2025', value: 141e9, src: 'sf_2026', note: '53 national budgets' },
        ],
        breakdownTitle: 'Components (they sum to the $686B total, within rounding)', breakdownTotal: 686e9,
        breakdown: [
          { label: 'Commercial space products & services', value: 385.9e9, src: 'sf_2026' },
          { label: 'Commercial infrastructure & support industries', value: 158.3e9, src: 'sf_2026' },
          { label: 'US government space budget', value: 78.3e9, src: 'sf_2026' },
          { label: 'Non-US government space budgets', value: 62.7e9, conf: 'assumption', src: 'sf_2026', note: 'Derived as $141B total government minus $78.3B US; not stated in the report.' },
        ],
        note: 'The prior edition put 2024 at $613B; the report revised 2024 commercial activity to $481.5B.',
      },
      {
        title: 'SIA / BryceTech: State of the Satellite Industry 2026 (2025 data)', src: 'sia_2026',
        headline: [
          { label: 'Global space economy (SIA definition), 2025', value: 429e9, src: 'sia_2026' },
          { label: 'Commercial satellite industry, 2025', value: 303e9, src: 'sia_2026', note: '71% of SIA’s total' },
        ],
        breakdownTitle: 'Commercial satellite industry by segment', breakdownTotal: 303e9,
        breakdown: [
          { label: 'Ground equipment', value: 165.2e9, src: 'sia_2026' },
          { label: 'Satellite services', value: 105.0e9, src: 'sia_2026' },
          { label: 'Satellite manufacturing', value: 20.4e9, src: 'sia_2026' },
          { label: 'Commercial launch', value: 12.4e9, src: 'sia_2026' },
        ],
        note: 'Segment figures were taken from SIA’s release as relayed by a page reader; check the release before quoting them.',
      },
    ],
    footer: 'For scale: Starlink’s Connectivity segment ($11.4B in 2025) is about 2% of the Space Foundation total, and Planet’s FY2026 revenue ($0.31B) about 0.05%.',
    footerSrc: ['spacex_s1', 'planet_10k', 'sf_2026'],
  };
})(window);
