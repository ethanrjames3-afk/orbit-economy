/* How snapshot objects are grouped and coloured on the globe.
 * Matching is by CelesTrak OBJECT_NAME prefix (or international designator for a few
 * operators whose satellites carry customer names). First match wins.
 * Colours: the dataviz reference categorical palette, dark-mode steps, in fixed order.
 * Anything not matched is shown honestly as "Other / unclassified".
 */
(function (root) {
  'use strict';
  const SEGMENTS = [
    { id: 'starlink', label: 'Starlink', color: '#338ced', operator: 'starlink',
      name: /^STARLINK/ },
    { id: 'kuiper', label: 'Amazon Leo (Kuiper)', color: '#e76624', operator: 'kuiper',
      name: /^KUIPER/ },
    { id: 'oneweb', label: 'Eutelsat OneWeb', color: '#00a888', operator: 'oneweb',
      name: /^ONEWEB/ },
    { id: 'china_mega', label: 'China megaconstellations (Guowang, Qianfan)', color: '#d28e05',
      name: /^(HULIANWANG|QIANFAN|GUOWANG)/ },
    { id: 'nav', label: 'Navigation (GPS, Galileo, BeiDou, GLONASS)', color: '#9887ef',
      name: /(NAVSTAR|GPS |GPS\d|GPS-|GALILEO|BEIDOU|GLONASS|QZS|IRNSS|NVS-|MICHIBIKI)/ },
    { id: 'comms', label: 'Other communications (GEO, MEO, mobile, IoT)', color: '#e24d8b',
      // Astranis MicroGEO satellites fly under customer names; matched by designator below.
      name: /^(INTELSAT|SES|O3B|EUTELSAT|INMARSAT|VIASAT|ECHOSTAR|GALAXY|ASTRA |ASTRA\d|HISPASAT|THAICOM|TELSTAR|ARABSAT|TURKSAT|AMAZONAS|SKYNET|IRIDIUM|GLOBALSTAR|ORBCOMM|KINEIS|SPACEMOBILE|BLUEBIRD|SWARM|LYNK|TIANQI|GONETS|EXPRESS|YAMAL|APSTAR|CHINASAT|ZHONGXING|TIANTONG|JCSAT|NSS|DIRECTV|SIRIUS|XM|NILESAT|MEASAT|KOREASAT|NUSANTARA|BADR|AMOS|ABS|GSAT|INSAT|CENTISPACE|SATELIOT|OMNISPACE|HELLAS|ANIK|NIMIQ|CIEL|QUETZSAT|STARONE|BRASILSAT|KACIFIC|TDRS|AST |LUCH|RADUGA|ELEKTRO)/,
      ids: [] },
    { id: 'eo', label: 'Earth observation (optical, SAR, weather)', color: '#0aac23',
      name: /^(FLOCK|SKYSAT|PELICAN|TANAGER|DOVE|WORLDVIEW|LEGION|GEOEYE|ICEYE|CAPELLA|UMBRA|SENTINEL|LANDSAT|JILIN|SUPERVIEW|GAOFEN|NUSAT|BLACKSKY|SPOT|PLEIADES|KOMPSAT|CARTOSAT|RESOURCESAT|RADARSAT|TERRASAR|TANDEM|COSMO|SAOCOM|HAWK|GHGSAT|SPIRE|LEMUR|IRIDE|GRUS|QPS|STRIX|YUNHAI|FENGYUN|NOAA|GOES|METOP|METEOSAT|HIMAWARI|METEOR|HAIYANG|PIESAT|SATELLOGIC|ALOS|AQUA|TERRA|SUOMI|JPSS|SWOT|GCOM|OCO|EOS|SAR|TOMORROW|DMC|KANOPUS|RESURS|AEROCUBE|EARTHCARE|SMOS|PRISMA|CHUANGXIN|TIANHUI|ZIYUAN|HUANJING|SIWEI|DIGUI|XIGUANG|ARCTIC WEATHER|PLANETSCOPE|OPTIMUS)/ },
    { id: 'gov', label: 'Government, military & science', color: '#eb6263',
      name: /^(USA |USA\d|YAOGAN|COSMOS|KOSMOS|SDA|SHIYAN|SHIJIAN|SJ-|TJS|WGS|AEHF|MUOS|SBIRS|NROL|OFEQ|CSO|HELIOS|SICRAL|SYRACUSE|PRAETORIAN|TRANCHE|STARSHIELD|LKW|BRO|RSW|XW|CALSPHERE|TECHSAT|HST|HUBBLE|SWIFT|FERMI|CHANDRA|NUSTAR|TESS|GAIA|XMM|INTEGRAL|CHEOPS|HXMT|DAMPE|IXPE)/ },
    { id: 'station', label: 'Crewed stations (ISS, Tiangong)', color: '#ffffff', station: true,
      name: /^(ISS \(|CSS \(|TIANGONG)/ },
  ];
  const OTHER = { id: 'other', label: 'Other / unclassified', color: '#6b7785' };

  // Operators with model cards whose satellites are matched by designator rather than name.
  // Source for Astranis designators: launch records in the CelesTrak SATCAT (2023-060B Arcturus;
  // 2024-252A-D Astranis Block 2: UtilitySat, NuView Alpha/Bravo, Agila).
  const OPERATOR_IDS = {
    astranis: ['2023-060B', '2024-252A', '2024-252B', '2024-252C', '2024-252D'],
  };
  const OPERATOR_NAMES = {
    planet: /^(FLOCK|SKYSAT|PELICAN|TANAGER|DOVE)/,
    varda: /^(VARDA|WINNEBAGO)/,
    starlink: /^STARLINK/,
    kuiper: /^KUIPER/,
    oneweb: /^ONEWEB/,
  };

  function classify(name, intlId) {
    let operator = null;
    for (const op in OPERATOR_IDS) if (OPERATOR_IDS[op].includes(intlId)) operator = op;
    if (!operator) for (const op in OPERATOR_NAMES) if (OPERATOR_NAMES[op].test(name)) { operator = op; break; }
    if (operator === 'astranis') return { seg: SEGMENTS.find(s => s.id === 'comms'), operator };
    for (const s of SEGMENTS) if (s.name.test(name)) return { seg: s, operator };
    return { seg: OTHER, operator };
  }

  root.Segments = { SEGMENTS, OTHER, ALL: SEGMENTS.concat([OTHER]), classify, OPERATOR_IDS, OPERATOR_NAMES };
})(window);
