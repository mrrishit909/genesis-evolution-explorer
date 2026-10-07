# GENESIS: the tree of life through time

An explorer of 4.5 billion years of life where the public page is the product. Scrolling starts at a molten, barren Earth and moves
time forward. Oceans form, simplified continents drift, and the tree of life grows branch by branch as each lineage reaches its
first-appearance range. From there you can play time, jump to the dinosaurs, follow theropods to birds, trigger the K-Pg extinction
and watch the lost branches collapse, then open a house sparrow and trace its ancestry back to the first cells.

Built from blueprint 05 of the *Motion-First Interactive Product Engineering Build Book (Volume V)* as a **vertical slice**: the
section 17 demo scenario is built end to end on the book's stack. What is not built is listed under
[Not built, and why](#not-built-and-why).

**What is real and what is not.** The 56 clades and species, their first and last appearances, the Big Five extinctions with their ages
and loss estimates, and the geological time scale are curated from published sources. Every entry names its sources (48 references,
listed in the text timeline and in `packages/domain/src/data.ts`), and dates stay **ranges** wherever the evidence is a range.
**The fossil occurrences are synthetic.** **The continents are seven simplified blocks** moving between four keyframes; they are
illustrative and are not a plate reconstruction.

This is a teaching-scale summary of standard references, not a phylogeny inferred here. Some placements are debated (for example the
earliest ornithischians), and their ranges are wide on purpose.

- Live sandbox (static, runs in your browser): https://mrrishit909.github.io/projects/genesis-evolution-explorer/demo/
- 2 min 21 s captioned recording of the whole scenario: [`docs/video/demo.mp4`](docs/video/demo.mp4)
- Case study: https://mrrishit909.github.io/projects/genesis-evolution-explorer/

## Run it

```bash
docker compose up --build -d --wait   # web :8471, API :8470, Postgres :55470, mail sink :8472, OTel collector, generator
make test                             # 35 unit + API tests in Docker against a throwaway Postgres
make e2e                              # 10 Playwright journeys against the static export (needs Google Chrome)
make load-test                        # 32 concurrent clients on the tree and fossil queries
make seed | make reset | make record  # rebuild fixtures / wipe and reseed / re-record the demo video
```

The Docker web app on :8471 is the same site as the public sandbox, but built to call the API. The museum tour can be e-mailed from the
API (`POST /v1/tours/{slug}/share`), and the e-mail lands in Mailpit on :8472. The demo tokens are for local use only:
`museum-editor-demo`, `museum-viewer-demo` and `school-editor-demo`, the last for a second institution used in the tenant-isolation
tests. To run the static sandbox without a backend:
`npm ci && node data/simulators/generate.ts && npm run build -w @genesis/web && PORT=8479 node scripts/serve.ts`.

## The demo, step by step (blueprint section 17)

1. **Start at 4.5 billion years ago.** The globe is molten and the tree is empty. Four scroll chapters move time along a deep-time
   (logarithmic) axis. The crust cools, oceans form, simplified continents appear, land turns green after land plants (about 470 Ma),
   and the tree fades in.
2. **Advance the timeline and watch the tree grow.** Play runs time toward the present. A branch appears once time passes the oldest
   end of its first-appearance range. The faded start of each branch is that range: Dinosauria spans 243 to 231 Ma because
   *Nyasasaurus* may or may not be a dinosaur.
3. **Jump to the dinosaurs** (150 Ma, Jurassic). *Archaeopteryx* is on the tree; crown birds are not.
4. **Select theropods and follow the line to birds.** The tree frames the lineage and everything outside it recedes. The globe turns
   to the lineage's occurrences, which are synthetic. The inspector shows dating ranges, sources and branches, and you can step down
   through coelurosaurs and paravians to Avialae.
5. **Trigger the K-Pg event.** The sequence runs impact, collapse, aftermath on a deterministic clock: an impact ring at Chicxulub's
   position for 66 Ma, then the 11 lineages in this tree that end at the boundary fade while the remaining rows close up. Those are
   ammonites, plesiosaurs, mosasaurs, pterosaurs, ornithischians, *Triceratops*, sauropodomorphs, titanosaurs, *Tyrannosaurus*,
   raptors and the enantiornithine birds. About 76% of species were lost (Barnosky et al. 2011); crown birds and mammals cross. The
   other four extinctions work the same way. The end-Permian (about 96%) is where trilobites end.
6. **Open a modern bird and trace its ancestry backward.** Searching for the house sparrow shows a 24-step lineage, animated as
   breadcrumbs, from "all living things" through animals, vertebrates, amniotes, archosaurs, dinosaurs and theropods to perching birds.
   Each step is clickable and cited.

Museum mode plays the same story from a structured scene script (`TOUR_DINOSAURS_TO_BIRDS`). The URL keeps the state:
`?sel=dinosauria&t=0` reopens a selection, `?x=k-pg&xf=0.5` freezes the K-Pg sequence halfway through the collapse, and `?kiosk=1`
starts museum mode.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[Next.js + React UI<br/>store = source of truth] --> MO[packages/motion<br/>state machines, tweens, one clock]
    MO --> TREE[Tree renderer<br/>SVG / Canvas / WebGL by zoom]
    MO --> GLOBE[React Three Fiber globe<br/>surface, continents, occurrences]
    UI --> MUS[Museum player<br/>scene script, idle resume]
    SW[Service worker<br/>offline cache] -.-> UI
  end
  UI -- static mode --> FX[(fixtures JSON)]
  UI -- api mode --> API
  subgraph Docker
    API[Fastify API<br/>OpenAPI 3.1, idempotency,<br/>rate limits, audit] --> PG[(Postgres 16<br/>recursive SQL, RLS)]
    API --> MAIL[Mailpit]
    API --> OTEL[OTel collector]
    GEN[generator] --> FX
  end
  UI & API --> DOM[packages/domain<br/>curated data, tree checks, layout,<br/>extinctions, paleo blocks, fossils, story]
```

| Piece | What it does |
|---|---|
| `packages/domain` | **Data**: 56 taxa, 5 extinctions, the ICS 2023/09 time scale and 48 sources. **Integrity checks** (`validate`): one root, every parent present, no cycles, every source known, no reversed ranges, no descendant able to appear before its ancestor, no clade outliving the clade that contains it. **Queries**: `lineage`, `descendants`, `presence` at a time (not-yet / maybe-appearing / alive / maybe-gone / gone), `lostAt` and `survivorsOf` an extinction. **Deep-time axis**: log10(Ma + 1). **Layout**: iterative pre-order layout. Leaves and single-branch clades get their own rows, other clades sit at the mean of their children. It lays out a 20,000-leaf tree in under 100 ms. `blend` drives the collapse animation. **Paleo**: 7 blocks between keyframes at 0, 66, 150 and 250 Ma. **Fossils**: a seeded generator plus queries by taxon subtree, age overlap and box (also across 180°). **Search** and **recommend** (nearby unseen taxa, nudged toward eras not yet visited). **Story**: scene-script validation and a deterministic kiosk player. |
| `packages/motion` | State machines (`transition`, `replay`) and an orchestrator that tweens on an explicit clock. The extinction sequence runs on that clock too, so Pause motion freezes it. Reduced motion makes every transition instant. |
| `apps/web` | Next.js 16 static export. Intro chapters drive time. The tree renderer picks SVG (labelled, focusable buttons) under 250 visible branches, Canvas up to 2,500 and WebGL above that. The globe is a canvas texture repainted as time changes, with occurrences placed for the current time. Also: museum mode, a service worker for the offline cache, a command palette, keyboard navigation of the tree, the text timeline, deep links, a failure lab and a telemetry HUD. |
| `apps/api` | One Fastify process with the section 6 contract. Lineage and descendants are recursive CTEs; fossils are queried in SQL by subtree, age overlap and box. Every route carries structured errors, `RateLimit-*` headers and cursor pagination. Mutations (institutions' tours, sharing) take an `Idempotency-Key`. There is a hash-chained audit log (canonical JSON), OpenTelemetry HTTP and Postgres spans, and `/metrics`. |
| Postgres | Tables from section 5 (`taxa`, `phylogeny_edges`, `fossil_occurrences`, `extinction_events`), plus range columns, sources, slugs and tenant-owned `tours`. CHECK constraints guard the data: reversed ranges, latitude outside ±90 (this one caught a generator bug) and `extinct` disagreeing with the last appearance. The API role cannot write reference data; tours are under row-level security. |

## Motion, accessibility and responsible motion

- Motion follows state. The store holds the time, the selection and the extinction being shown. The journey machine decides the view,
  and the tree viewport and globe camera tween toward that view's targets. Branches grow because time moved, the collapse happens
  because a lineage ended, and the globe turns toward the selected lineage's occurrences.
- **Reduced motion** (OS setting, the toggle, or `?rm=1`) makes transitions instant, sends extinctions straight to the aftermath,
  turns off breadcrumb animation and makes intro chapters snap. An e2e test checks the facts are still all there.
- **The text timeline** (L) is the non-motion mode: every dated event in order, with ranges and sources, plus the tree as a nested
  list. It also replaces the globe when WebGL is missing or the GPU context is lost.
- **Keyboard**: tree branches are buttons (Tab, Enter). ↑/↓ moves through the tree, Backspace goes to the parent, ←/→ steps time,
  Space plays, E steps through the extinctions, ⌘K searches, Esc goes back. **Pause motion** stops playback and every tween.
- Nothing flashes or strobes. The K-Pg impact is a single ring, not a flash.

## What the tests check

| Test | Result |
|---|---|
| Graph ancestry integrity (`validate`) on the curated tree and on the 20,000-leaf synthetic tree | 0 problems; 12 kinds of breakage each detected on a deliberately broken tree |
| No temporal paradoxes, checked against every ancestor (not only the parent) | none |
| Every fact sourced; every source used | yes |
| Fossil geographic and age queries, in the domain and in SQL (subtree, age overlap, box, wrap at 180°) | identical results |
| SQL lineage, descendants (paginated), time snapshots at 6 ages, and losses at all 5 extinctions | identical to the domain |
| Deep-time scale monotonic and invertible; layout invariants; collapse blend endpoints | pass |
| Kiosk player: advances, pauses on input, resumes after the idle period, skips a failing step, loops | pass (unit and e2e) |
| Coverage (domain + motion) | 98% statements (threshold 85%) |
| API (12 tests, every body validated against the published OpenAPI 3.1) | authz matrix (no token / unknown / viewer / editor); tenant escape (another institution gets 404 on a tour and its share; RLS blocks a WHERE-less query and a cross-tenant insert; the API role cannot write taxa); idempotency replay and 409; script validation; audit chain; 503 outage; trace propagation; 429 with headers |
| Playwright (10 journeys) | section 17 walk with deep-link restore; reduced motion and text timeline; keyboard only; museum autoplay, pause, resume and broken-step recovery; offline from the service-worker cache; data-service outage and recovery; GPU context loss and recovery; SVG→Canvas→WebGL handover on a 20,000-leaf tree with first-interactive time; visual baselines of the K-Pg sequence (impact, mid-collapse, aftermath) and the barren Earth; Pause motion freezes the sequence mid-collapse |

## Performance

- Real GPU (headless Chrome with Metal, `docs/performance-gpu.json`): 60 FPS with p95 frame 16.8 ms on the curated tree during
  playback (SVG renderer), and 60 FPS on the 20,000-leaf stress tree with 5,897 branches visible (WebGL). INP 48 ms, LCP 112 ms on
  localhost.
- Software GL (SwiftShader, in the e2e run, `docs/performance-e2e.json`): first interactive 233 ms on localhost (budget 5 s in the
  test). Zooming the stress tree hands over WebGL → Canvas → SVG.
- API (same machine, shared with other builds, `docs/load-test.json`): 32 clients over 10 s gave 2,372 req/s, p50 11.5 ms, p95 27.6 ms,
  p99 47.2 ms, 0 errors.

## Tradeoffs

- **Curated backbone, not a database of species.** 56 taxa cover the golden path (first life to a sparrow) and the lineages that end
  at each extinction. The layout and renderers are tested on 20,000 leaves, so a real taxonomy (Open Tree of Life, for example) would
  plug in, but it is not loaded.
- **Ranges, not dates.** Every first and last appearance is `[youngest, oldest]`. The tree draws the range and `presence()` reasons
  over it. The cost is that "is X alive at t" sometimes has the honest answer "maybe".
- **Simplified paleogeography.** Seven ellipses moving between keyframes give the idea of drift and put occurrences in the right
  hemisphere. A real reconstruction (GPlates rotations, for example) would replace `paleo.ts`. Before 300 Ma the blocks hold the
  Pangaea arrangement and the page says so.
- **Synthetic fossils.** Occurrences exist to make the map and the geographic queries real code paths; they are not data about the
  past.
- **One API process.** The section 4 services share one domain package and would split along the route groups.

## Not built, and why

- A real occurrence database (the Paleobiology Database, for example) and real paleogeographic rotations: the book asks for demo mode on
  redistributable fixtures, and synthetic occurrences on real-looking coordinates must not be mistaken for finds.
- Neo4j / graph DB, PostGIS, Redis, Kafka, object storage and a CDN for imagery: 56 taxa and recursive SQL do not need them, and there
  are no images or 3D models of organisms.
- Species detail pages with media, narrated audio tours, species-distribution models, and the subscription and billing service.
- Terraform, Kubernetes and cloud deployment, single sign-on: the public deployment is the static export on GitHub Pages.
  `.github/workflows/ci.yml` runs audit, type-check, unit + coverage and Playwright.
- Chaos testing of the database, and a production-like load test across machines.

## Layout

```
apps/web          Next.js site: intro, tree renderers, globe, museum mode, service worker
apps/api          Fastify API, migrations, seed
packages/domain   curated data + tree/time/paleo/fossil/story logic + tests
packages/motion   state machines, tweens + tests      packages/telemetry   frontend telemetry      packages/sdk   typed client
data/simulators   fixture builder                     data/fixtures        generated data and provenance
tests/e2e         Playwright                          tests/performance    load test
infra             Dockerfiles, nginx (CSP), OTel collector                  docs   OpenAPI, performance, video
```
