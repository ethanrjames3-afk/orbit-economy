# Orbit Economy (MVP)

A static website that models the commercial space economy:

- **Globe**: every active satellite in a bundled CelesTrak snapshot (16,961 objects, fetched 2026-12-17 04:02 UTC), propagated in the browser with SGP4 and drawn as one Three.js `InstancedMesh`. Objects are coloured by segment. Click a satellite or an operator button to open its card.
- **Operator cards** for Starlink, Amazon Leo (Kuiper), Eutelsat OneWeb, Astranis, Planet and Varda. Each card has public facts and an economics model with sliders, NPV, payback, break-even price, a cash-flow chart and a price-cap toggle.
- **Commercial stations** (Axiom, Vast, Starlab, Orbital Reef), from public information only, marked early-stage.
- **Space economy** totals from the Space Foundation ($686B in 2025) and SIA/BryceTech ($429B), shown separately.
- **Sources & method**: every source, with confidence levels and the results of the self-checks.

No build step and no npm. The libraries are in `vendor/` and the snapshot is in `data/`. The only network call at runtime is the optional, rate-limited live refresh from CelesTrak, described below.

## Run it

```powershell
python -m http.server 8765 --bind 127.0.0.1 --directory space-economy
```

Then open http://127.0.0.1:8765/. The page makes no fetch calls (the snapshot is a `.js` file, not fetched JSON), so opening `index.html` straight from disk should also work, but it was tested only through the local server.

## Using the globe

- **Zoom:** scroll or pinch, the `+` and `−` buttons in the bottom bar (hold to keep zooming), or the `+`/`-` keys. **Reset view** returns to the whole Earth.
- **Fly to a small group:** selecting an operator or segment with at most 12 objects (for example *Crewed stations* or *Astranis*) flies the camera to the first one and follows it along its orbit. Use ◀ ▶ in the "Following" bar to step through the group, and **Back to Earth view** to leave.
- **Fly to any object:** click a satellite, then **Fly to it**.
- **3D models are true scale and approximate.** The ISS and Tiangong follow published overall dimensions (NASA; Wikipedia citing CMSA), with simplified modules and arrays that turn to the Sun. Every other object gets a generic shape labelled as such; only its position is real.

The badge at the top right shows the self-checks: about 1,070 checks run in the browser on every load (see `js/validate.js`).

## Host it on GitHub Pages

The repository root should be the contents of this `space-economy/` folder. All asset paths are relative, so the site works under `https://<user>.github.io/<repo-name>/`; this was tested on a local `/space-economy/` subpath.

1. Create the repository and push this folder's contents to `main`.
2. In the repository, open Settings → Pages → Build and deployment, and set Source to **GitHub Actions**.
3. `.github/workflows/pages.yml` then deploys on every push to `main`, once a day at 05:17 UTC, and on demand from the Actions tab.
   - Each run first refreshes `data/snapshot.js` from CelesTrak.
   - If CelesTrak refuses or is down, the run keeps the committed snapshot and still deploys.
   - The refreshed file is deployed but not committed back to the repository.

## Live data with a bundled fallback

The globe always starts from the bundled `data/snapshot.js`, so it renders instantly, works offline, and survives CelesTrak outages. `js/live.js` then tries to swap in fresh data from CelesTrak in the visitor's browser. CelesTrak sends `Access-Control-Allow-Origin: *`, so this works from a static host.

To respect CelesTrak's one-download-per-update rule, each browser:

- skips the fetch when its data is under 2 hours old;
- makes at most one attempt every 2 hours, whether it succeeds or fails;
- asks for CSV, which is about 3× smaller than JSON;
- keeps the last good download in IndexedDB and reuses it on later visits.

On any failure (an HTTP 403 or other error, a network error, or an unexpected format), the page keeps showing the bundled or cached data. The left panel says which data is on screen and why.

You can turn live fetching off for everyone (`LIVE_ENABLED = false` in `js/live.js`) or for one visit (add `?live=0` to the URL). CelesTrak notes it cannot serve millions of users for free, so if the site gets heavy traffic, switch live fetching off and rely on the daily rebuild.

## Refresh the satellite snapshot

```powershell
python space-economy/tools/refresh_snapshot.py
```

- The script downloads `https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=csv` (OMM fields as CSV, gzip) and rewrites `data/snapshot.js`, including its "as of" stamp and the epoch range.
- It refuses to download again within 2 hours. CelesTrak updates GP data every 2 hours and, since March 2026, enforces one download per update (repeat requests get HTTP 403). Use `--force` to override.
- Any non-200 response stops the script, as CelesTrak's usage policy asks.
- `--input file.json` or `--input file.csv` converts an OMM file you already have instead of downloading.
- The page warns when the snapshot is more than 14 days old. SGP4 error grows by kilometres per day from each element set's epoch.


## Data sources

### Orbital data

- **[CelesTrak](https://celestrak.org) GP data**, `GROUP=active`, OMM JSON.
  - CelesTrak's [usage policy](https://celestrak.org/usage-policy.php) covers rate limits only and states no redistribution terms.
  - The data originates from USSPACECOM (18th/19th Space Defense Squadrons) via Space-Track.org. [Space-Track's user agreement](https://www.space-track.org/documentation#/user_agree) gives blanket approval to redistribute basic SSA data, conditioned on appropriate citation. The site carries that citation (Sources & method page).
  - Space-Track itself is not queried.
  - This reading of the terms is not legal advice. For certainty, ask CelesTrak or file a Space-Track Orbital Data Request.
- **Coastlines**: Natural Earth 1:110m land (public domain), `data/land.js`.

### Economic and company data

All figures were collected on 2026-12-16 and are listed with URLs in `js/sources.js` and on the Sources & method page. The main ones:

| Topic | Source | Confidence |
|---|---|---|
| Starlink subscribers, ARPU, Connectivity revenue, useful life, V3 capacity | SpaceX S-1/A No. 2 (SEC, 3 Jun 2026) | filing |
| Starlink Q3 2026 subscribers (13.6M) | Company results via Broadband Breakfast | company stated |
| Starlink fleet counts | Jonathan McDowell, planet4589.org | press estimate |
| Starlink and Amazon Leo authorisations | FCC DA 26-36, DA 26-553 | filing |
| Amazon Leo launches and per-vehicle counts | aboutamazon.com | company stated |
| OneWeb LEO revenue (€297M FY2025-26) | Eutelsat regulated full-year results | filing |
| OneWeb replacement orders (669) | Airbus press releases | company stated |
| Planet revenue, margins, backlog, capex | Planet 10-K (FY2026) and 10-Q (Q3 FY2027) | filing |
| Astranis fleet, funding, backlog | Astranis blog, Spaceflight Now, Via Satellite | company stated / press estimate |
| Varda missions, payload, cadence | varda.com, Aviation Week, Defense News, Cooley | company stated / press estimate |
| Launch prices | Spaceflight Now (Falcon 9 $74M); SpaceX rideshare estimator ($7,000/kg) | press estimate / company stated |
| Global totals | Space Foundation *The Space Report 2026*; SIA *State of the Satellite Industry 2026* | company stated |
| Stations and the NASA CLD programme | NASA releases and procurement pages, company releases, press | filing / company stated / press estimate |

### Confidence labels

| Label | Meaning |
|---|---|
| **filing** | A regulatory or statutory document: SEC, FCC, NASA contract awards or regulated results. Catalogue counts from the snapshot are labelled "press estimate", on the same footing as other trackers. |
| **company stated** | The company's own release, website or executive, or an industry association's own report. |
| **press estimate** | Journalists, analysts, reference sites, trackers or resellers. |
| **assumption** | A modelling choice, never a fact. It always carries a note saying where it came from. |

When an input cites several sources, the weakest label wins. Private companies (Astranis, Varda) have no economic input labelled "filing", and `js/validate.js` enforces this.

### Verification status

- **Checked against the filing text:** these quotes were matched in the SEC filing during this build:
  - SpaceX S-1/A: $66 ARPU, $11,387M Connectivity revenue, 10.3M subscribers, ≈ 9,000 satellites, 5-year useful life, 1 Tbps V3, 60 V3 per Starship, ≈ 3,100 launched in 2025, Connectivity capex.
  - Planet 10-K/10-Q: the research agent grepped the filings for these.
- **Not checked word for word:** most non-SEC quotes came through a page-reading tool that summarises, so check them before quoting. These rows are the softest:
  - the SIA segment split
  - OneWeb Gen1 specs (eoPortal)
  - Astranis customer assignments
  - Varda W-4, where sources conflict

## How the model works

The model is in `js/finance.js`, and the segment templates are in `js/models.js`.

1. **Fleet.** The fleet ramps from today's count to a target, satellites retire at their design life, and the model replaces them. Today's fleet retires evenly over one lifetime.
2. **Build cost.** Each fleet uses a Wright's-law learning curve that continues from the units already built. A learning rate of 0.90 means each doubling of units built makes the next unit 10% cheaper.
3. **Launch.** Either $/kg × mass, or rocket price ÷ satellites per launch, rounded up to whole launches.
4. **Opex.** Fixed $/yr, plus $/satellite/yr, plus a % of revenue.
5. **Revenue, by segment:**
   - **Broadband:** min(capacity × sellable share ÷ busy-hour Mbps per subscriber, demand) × ARPU, plus other revenue.
   - **Micro-GEO:** leased Mbps × $/Mbps/month.
   - **Earth observation:** revenue run-rate × growth × coverage × price index.
   - **Capsules:** flights × (payload + government revenue per flight).
6. **Price cap.** The price becomes min(price, customer's cheapest alternative). The cap can only lower revenue, which the self-check verifies for every model.
7. **Outputs.**
   - NPV, with end-of-year discounting.
   - Payback year.
   - Break-even price: the price at which NPV = 0, with volumes held fixed and only price-proportional revenue scaled (fixed items such as Starlink's other revenue or Varda's government revenue stay put). A self-check sets each model's price to that value and confirms NPV = 0.

## Files

```
index.html            page shell (four tabs)
css/style.css
js/finance.js         shared finance engine + self-tests
js/models.js          broadband, micro-GEO, EO and capsule templates
js/operators.js       six operator cards: facts + inputs
js/stations.js        stations page and space-economy totals
js/sources.js         source registry and confidence logic
js/segments.js        globe classification rules and colours
js/globe.js           Three.js globe, SGP4 time-slicing, picking, data swap, fly-to and tracking
js/craft.js           procedural true-scale 3D models (ISS, Tiangong, generic shapes)
js/live.js            optional live CelesTrak refresh with cache and backoff
js/validate.js        structural checks run on load
js/app.js             UI
data/snapshot.js      generated by tools/refresh_snapshot.py
data/land.js          Natural Earth coastlines
vendor/               three.js r128, OrbitControls, satellite.js 6.0.1 (MIT)
tools/refresh_snapshot.py
.github/workflows/pages.yml   GitHub Pages deploy + daily snapshot refresh
```

## Known limits

- Classification uses name prefixes (`js/segments.js`). About 2,000 objects, many with placeholder names like "2026-…", are honestly left as "Other / unclassified".
- Astranis satellites are matched by international designator, because they fly under customer names.
- The 3D models are simplified: docked vehicles are not drawn, attitude is the usual along-track orientation rather than measured, and the Earth's shadow does not darken them.
- Varda capsules are short-lived, so none appear in a snapshot of active objects.
- Several satellites per operator are spares, retired or drifting, so catalogue counts are higher than company fleet counts. The cards show both.

## Research trail

`research/*.json` holds the raw figures collected on 2026-12-16, with the URL, a short quote and notes for each figure, plus a `not_found` list of gaps. The site does not load these files; they are kept for auditing. Some files are cp1252-encoded.
