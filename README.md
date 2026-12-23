# Love Mallacoota

Community information platform, weekly news edition, historical archive, and local guide for [lovemallacoota.au](https://lovemallacoota.au/).

[![Site Version](https://img.shields.io/badge/version-v2.10-0284c7.svg)](data/site-version.json)
[![Build & Test](https://img.shields.io/badge/tests-210%20passing-22c55e.svg)](tests/)

<!-- version -->
**v2.10** - built 23 December 2026.
<!-- /version -->

Both the line above and the version badge are written by
`tools/update-version.mjs`, so `pnpm run version:site` keeps them true. Do not
edit them by hand.

---

## Overview

**Love Mallacoota** is a modern, community-driven digital publication and directory serving residents, visitors, and history enthusiasts of Mallacoota and district (Gipsy Point, Genoa, and East Gippsland).

Historical project documentation and earlier README iterations have been preserved in [`docs/history.md`](docs/history.md).

---

## Platform Features

### 1. Coota (`/edition.html`)
The monthly community edition (`YY:MM`, e.g. Coota 26:09). Stories are added as they arrive; the issue freezes as a PDF at month-end. The first weekly, Edition 26:36, is archived at `/edition/2026-w36.html`.
* **Reading Mode on Screen**: Plain paper, one column of about 68 characters, no glass, blur or fade-in behind the text. The contents list comes first, a Contents button stays in reach, and each section ends with "Back to contents". See [`docs/COOTA.md`](docs/COOTA.md).
* **A Page for Each Story**: `/edition/<issue>/<story-id>.html`, with Previous, Contents and Next, so a phone can read one story at a time and a story can be shared by its own link. The whole issue stays one page, because print and the PDF are built from it. Story markup lives in `src/components/EditionArticle.astro`.
* **Automated Google Calendar Schedule**: Automated iCal parser (`tools/fetch-calendar.mjs`) fetching and expanding recurring `RRULE` events for the week, formatted into a compact 2-column print layout that may run over two pages.
* **Reordered Back Sections**: Structured flow featuring Classifieds, What's On This Week, Weekly Weather Forecast, Tide Times, Buses and Transport, ending with 3MGB Wilderness Radio last on screen. In print the crossword takes the final page, after the radio.
* **Local History & Bush Poetry**: Heritage articles, historical photo restorations (e.g. Henry Lawson and E.J. Brady at Captain's Point), and Lawson's 1910 poem *The Bar*.
* **Embedded Audio Narration & Recitals**: HTML5 audio players for local history pieces and poetry recitations (`/audio/*.mp3`), such as Shirley Dixon's recitation of *Farewell to Barbara*, hidden cleanly during printing (`@media print`).
* **Plain Punctuation, Guaranteed**: Every edition is published with straight quotes and hyphens. Text is normalised on submission (`src/submit.ts`), again when editions load (`src/lib/editions.mjs`), and a build test fails on any em dash, curly quote or mojibake in the rendered pages.
* **Contributor Markup**: Bold, italic, links, bullet lists, a `##` subheading, and line breaks kept as typed so a poem or an address is set out the way it was written.
* **Photo Layout and Lightbox**: The first photograph leads each piece, the rest sit in a grid; every picture opens larger in a lightbox that pages through the article's photographs with arrows, keyboard or swipe.
* **Multi-Column Poetry Layout**: Full-width stanza formatting ensuring every verse stays on one line.
* **Community & Editorial**: Local news, notices, classifieds (e.g., gardener wanted notice under Trilogy Care), and contributor submissions.
* **Live Conditions**: Open-Meteo weather forecasts, marine sea-level tides, and lunar cycle indicator.
* **Local Transport**: PTV coach & bus timetables.
* **Weekly Rotations**: Trail of the Week, Business of the Week, and featured videos.
* **Printable PDF**: Cloudflare Browser Rendering turns the edition page into A4, so print and web cannot drift. Photographs print whole — two to a row, a pair (original and reconstruction) side by side — never clipped to a strip and never `object-fit: cover` (that rasterises uncompressed and bloats the file). Headlines stay with their story. Story columns are balanced, and the long back sections (What's On, tides, buses, radio) may break between days, so pages are not left half empty. The crossword prints on the last page and is listed last in the printed contents. A story can set `"printPhotos": "small"` to print its photographs at 80mm. Pictures are re-encoded as JPEG at 1400px so the PDF is a few MB rather than 43MB. A frozen PDF is cached for a year; bump `PDF_LAYOUT` in `src/edition-pdf.ts` when the print CSS changes, or the old file stays. See [`docs/HANDOVER.md`](docs/HANDOVER.md).
* **Checking the print layout locally**: `pnpm run build`, serve `dist/` on a port, then `Google Chrome --headless=new --no-pdf-header-footer --host-resolver-rules='MAP * ~NOTFOUND, EXCLUDE localhost' --print-to-pdf=out.pdf http://localhost:PORT/edition/2026-w36.html` (blocking outside hosts stops the embeds hanging the render). `pdftoppm -r 40 -png out.pdf pg` gives a thumbnail per page; `pdftotext -layout out.pdf` is how you catch last week's weather without opening every page.

### 2. Article & Event Submissions (`/submit.html` & `/submit-event.html`)
* **Community Submissions**: Anyone can submit articles, notices, or photos via `/submit.html`.
* **Event Submission Form (`/submit-event.html`)**: Features event frequency options (*One-off*, *Weekly*, *Fortnightly*, *Monthly*, *Other*) and recurrence conditions (*Only during school term*, *Does not run on public holidays*, *School holidays only*).
* **Multi-Photo Attachments**: Supports high-resolution photographs per submission with captions and credits.
* **Guest & Contributor Safeguards**:
  * Authenticated contributors are published instantly upon passing automated policy checks.
  * Guest (unauthenticated) submissions require a valid email and phone number, automatically staging photos and placing articles in the `pending_approval` queue in the D1 database.
* **Admin Dashboard (`/admin.html`)**: Maintains an administrative dashboard for single-click review, approval, publishing, or rejection of pending submissions. It is closed to anyone who is not signed in through Cloudflare Access; see [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

### 3. Community Directory (`/directory.html`)
132 listings across 5 task-based sections, 81 of them with a photograph. Facebook groups are not listings; they appear in the edition under Around the Socials:
* **Eat & Drink** ([`/food.html`](https://lovemallacoota.au/food.html)): Cafes, pubs, takeaway, seafood, groceries.
* **Stay** ([`/accom.html`](https://lovemallacoota.au/accom.html)): Lodges, motels, holiday units, caravan parks.
* **Do & See** ([`/activity.html`](https://lovemallacoota.au/activity.html)): Boat hire, tours, attractions, parks.
* **Community** ([`/community.html`](https://lovemallacoota.au/community.html)): Clubs, sports, arts, volunteer groups, 3MGB radio.
* **Services** ([`/services.html`](https://lovemallacoota.au/services.html)): Trades, health, government, police, CFA, SES.
* **Self-Service Verification**: Free listing registration ([`/add-listing.html`](https://lovemallacoota.au/add-listing.html)) and listing claiming ([`/claim.html`](https://lovemallacoota.au/claim.html)) using D1-backed email verification tokens. A new listing, and any later public edit, waits in the admin queue until it is approved.
* **Priced Menus**: A listing whose whole offer is its menu can carry one - grouped items with prices, rendered as a leader-dotted list. Every menu states the date its prices were read, because a price is a fact about a day.
* **Opening Hours and Trading Status**: Hours render as lines a person reads - "Tue-Thu 9.30am-12pm and 1pm-4pm" - and a closed business says so on its own page, with the date that was recorded, not only on the section list.
* **What's New** ([`/directory-changes.html`](https://lovemallacoota.au/directory-changes.html)): A dated record of everything added, renamed and changed, built from the repository's git history rather than kept by hand, so it cannot fall behind the directory it describes. Renames are detected and shown as renames, not as a removal and a stranger.

### 4. What's On Calendar (`/calendar.html`)
* **Community Calendar**: The town's own Google Calendar, embedded in agenda view. The id must be a calendar made for the purpose (`@group.calendar.google.com`); `src/lib/calendar.mjs` fails the build on a consumer mail address, because an embedded calendar is downloadable in full.
* **Partner Calendars**: Other organisations' own public calendars, each in its own frame under its own name - MDHSS run theirs. A partner on a consumer domain must name `publishedAt`, the page where its owner already publishes it, or the build refuses it.
* **Weekly Diary**: `tools/fetch-calendar.mjs` reads the same calendar for the edition's diary, so what is in the calendar is what the paper prints.
* Public event submission form ([`/submit-event.html`](https://lovemallacoota.au/submit-event.html)).

### 5. Mouth Back-Issue Catalogue (`/mouth.html`)
* Dedicated searchable catalog of historic *Mallacoota Mouth* back-issues (1990s–2020s).
* Search by issue number, date, cover photo credits, or article headlines, with single-year filter tags.

### 6. Archive Hub (`/archive.html`)
* Central historical archive hub for Mallacoota.
* Features *The Mallacoota Mouth* back-issue catalogue (`/mouth.html`) and weekly digital editions index.

### 7. Shop & Gallery (`/shop.html`)
* **Dedicated Storefront & Gallery**: Brings together local art, coastal photography, wilderness merchandise, and community makers for visitors and locals ([`lovemallacoota.au/shop`](https://lovemallacoota.au/shop)).
* **Fine Art Panoramas & Ocean Prints**: High-resolution Mallacoota and Gabo Island panoramas printed on museum-grade cotton rag, fine-art canvas, and framed prints fulfilled by Australian fine-art lab [art.oze.au](https://art.oze.au/browse.html).
* **Wilderness Apparel & Goods**: Wildlife-inspired t-shirts, hoodies, caps, totes, and mugs featuring Mallacoota pelicans, sea eagles, lyrebirds, and historic coastal emblems fulfilled on-demand via Redbubble.
* **Community Creator Support**: Promotes local artisans and links directly to creative studios in the Community Directory, alongside the Love Mallacoota YouTube video channel.
* **Regional Network Showcase**: Boxed showcase linking our sister stores — [markets.oze.au](https://markets.oze.au/), the factual Gabo Island guide at [gaboisland.au/shop](https://gaboisland.au/shop/), and the fictional hospitality showcase at [girl.oze.au/shop](https://girl.oze.au/shop) — complete with their official emblems.
* **Redesigned Site Footer & Modal**: Features transparent community support cards ($10/mo Supporter, Chip In, $35/mo Sponsor) opening an accessible, in-page HTML5 `<dialog>` modal without full-screen redirects, paired with a structured 4-column footer directory.

### 8. Local Markets (`/markets.html`) & OZE Markets
* **Mallacoota & District Markets**: Details Mallacoota's monthly *Mallacoota Artisans and Produce Market* (1st Saturday, 9 am to 1 pm at the Mudbrick Pavilion and Lions Park), the annual *Wild Harvest Seafood Festival*, and nearby day-trip markets within 95 minutes' drive.
* **Synced Static Snapshot**: `tools/sync-markets.mjs` (`pnpm run markets:sync`) fetches live data from [OZE Markets](https://markets.oze.au/) into `data/markets-nearby.json` so builds remain offline and deterministic while staying current as markets are added.
* **Live Weekend Embeds**: Interactive weekend market embeds (`https://markets.oze.au/embed/weekend/?town=mallacoota`) on `/markets.html` and `/calendar.html`, plus prominent links encouraging visitors, stallholders, and organisers to use `markets.oze.au` for drive times, maps, phone `.ics` calendar feeds, and free stallholder/organiser listings.

### 9. Search (SEO) & AI Discoverability
* **Crawler & Assistant Guides**: `robots.txt` explicitly welcomes search and AI crawlers while disallowing `/api/`; dynamic `/llms.txt` and `/sitemap.xml` cover all indexable pages, regional sister sites, and machine-readable JSON datasets (`/data/listings_*.json`, `markets-nearby.json`, `bus-timetable.json`, `radio-program.json`, `archive-index.json`, `site-version.json`).
* **Structured Data (JSON-LD)**: Schema markup across public pages (`WebSite` with `SearchAction` `?q=` filtering, `Organization`, `CollectionPage`, `Event`, `FAQPage`, `NewsArticle`, `PublicationIssue`, `ContactPage`, `WebPage`, and `BreadcrumbList`).
* **Accessibility & Semantics**: Skip-to-main-content link in `BaseLayout.astro`, per-page Open Graph cards (`images/og/*.jpg` with `og:image:type`), and `max-image-preview:large, max-snippet:-1` meta directives.

---

## Site Architecture & Tech Stack

```text
                                 ┌───────────────────────────┐
                                 │    Cloudflare Workers     │
                                 │     (Edge Worker Engine)  │
                                 └─────────────┬─────────────┘
                                               │
               ┌───────────────────────────────┼───────────────────────────────┐
               ▼                               ▼                               ▼
┌──────────────────────────────┐┌──────────────────────────────┐┌──────────────────────────────┐
│     Static Assets (Astro)    ││    D1 SQLite Database (DB)   ││   Browser Rendering API      │
│  - Pre-rendered HTML pages   ││  - Directory Submissions     ││  - On-demand A4 PDF renders  │
│  - Optimized WebP images     ││  - Article Approval Queue    ││    of weekly editions        │
│  - CSS Glassmorphism theme   ││  - Verification Tokens       ││                              │
└──────────────────────────────┘└──────────────────────────────┘└──────────────────────────────┘
```

* **Core Framework**: Astro (Static Site Generation with file-based routing).
* **Server / Edge Runtime**: Cloudflare Workers with TypeScript API routes (`src/worker.ts`, `src/submit.ts`, `src/admin.ts`, `src/listing.ts`).
* **Database**: Cloudflare D1 (`lovemallacoota-directory`) for pending submissions, verification tokens, and audit logs.
* **Design System**: Custom Vanilla CSS featuring an Antigravity Glassmorphism theme with dark/light mode support, vibrant accents, smooth micro-animations, a responsive 4-column footer, and in-page `<dialog>` modals.
* **Image Optimization**: Photographs are converted to WebP with Sharp - submissions by `tools/process-uploads.mjs` (`uploads.yml`), and everything else by the `tools/prepare-*.mjs` scripts.
* **Build Manifest & Versioning**: Version hash and timestamp dynamically generated in `data/site-version.json` and displayed in the site footer stamp.

---

## Information Architecture

```text
Love Mallacoota (lovemallacoota.au)
├── Coota                               /edition.html
│   ├── Each story                      /edition/<issue>/<story-id>.html
│   ├── Local History & Stories
│   ├── Notices & Classifieds
│   ├── Weather, Tides & Moon
│   ├── Transport (PTV Coach/Buses)
│   └── Weekly Features (Trail / Business / Video)
│
├── What's On                           /calendar.html
│   ├── Community Calendar
│   ├── Local Markets (OZE Markets)     /markets.html
│   └── Submit an Event                 /submit-event.html
│
├── Directory                           /directory.html
│   ├── Eat & Drink                     /food.html
│   ├── Stay                            /accom.html
│   ├── Do & See                        /activity.html
│   ├── Community                       /community.html
│   ├── Services                        /services.html
│   ├── Add Listing                     /add-listing.html
│   └── Claim Listing                   /claim.html
│
├── What's New in the Directory         /directory-changes.html
│
├── Shop & Gallery                      /shop.html
│   ├── Fine Art & Panoramas (art.oze.au)
│   ├── Merch & Apparel (Redbubble)
│   └── Creator Support & Local Makers
│
├── Archive Hub                         /archive.html
│   └── Mallacoota Mouth Catalogue     /mouth.html
│
├── Submissions & Admin
│   ├── Submit Article / Notice         /submit.html
│   └── Admin Approval Dashboard        /admin.html
│
├── Emergency                           /emergency.html
│
└── About & Contribute
    ├── Support & Sponsor Modal         (In-page Footer Dialog)
    ├── Contact & Corrections           /contact.html
    ├── Request a Change                /takedown.html
    └── Editorial & Terms               /editorial-policy.html
```

---

## Local Development

### Requirements
* Node.js v22.13+ (see `engines` in `package.json`)
* `pnpm` package manager

### Getting Started

```sh
# 1. Install dependencies
pnpm install

# 2. Run type check & verification
pnpm run check

# 3. Run unit test suite (210 tests)
pnpm run test

# 4. Start local development server
pnpm run dev
```

The site will be served locally at `http://localhost:8787`.

### Local Database Setup (D1)

Apply D1 database migrations locally:

```sh
pnpm wrangler d1 migrations apply lovemallacoota-directory --local
```

---

## Deployment & Rebuilding

Production runs on **Cloudflare Workers** with static asset binding serving `lovemallacoota.au`.

### Build & Versioning

To update the version manifest (`data/site-version.json`) and rebuild the site:

```sh
pnpm run version:site
```

### Deployment Commands

Production is deployed from GitHub Actions, never from a laptop. A push to
`main` goes live on its own once the build and tests pass, unless it changes
only notes (`docs/`, Markdown, `tests/`, `.claude/`), which stop at the preview
[26.09.010]. To publish by hand, for example after a notes-only push:

```sh
gh workflow run deploy.yml -f target=production
```

**Do not run `pnpm run deploy` locally.** It builds without
`PUBLIC_TURNSTILE_SITE_KEY`, which lives in GitHub secrets, and ships the
always-passes Turnstile test key to production - every form on the site then
accepts anything. The same applies to `pnpm run deploy:preview`; push to `main`
and the workflow deploys the preview for you.

For detailed deployment runbooks, secret configuration, and DNS setup, see [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

---

## Tools

Everything under `tools/` is run by hand or by a workflow; none of it runs at
build time except `build-og.mjs`, `build-static.mjs` and `public-files.mjs`.

| Script | What it does |
| --- | --- |
| `refresh-weekly.mjs` | Builds the automatic half of an edition (forecast, tides, moon, events) and the coming seven days What's On shows. `pnpm run weekly` |
| `roll-edition.mjs` | Closes the week and opens the next. `pnpm run roll` |
| `check-images.mjs` | Listing images the data names but the repository lacks; `--gaps` lists listings with no photograph at all. `pnpm run check:images` |
| `build-directory-changes.mjs` | Builds the What's New record from git history. Runs first in every build. `pnpm run changes` |
| `process-uploads.mjs` | Converts photographs submitted through the form. Run by `uploads.yml`. |
| `prepare-cover.mjs` | One photograph into the two derivatives an edition cover needs. |
| `prepare-article-image.mjs` | One image per article, WebP at 1280px on the longest side. |
| `prepare-bank.mjs` | Adds a photograph to the filler bank at 1920px. |
| `sync-trails.mjs` | Copies TrailBound trails within a two-hour drive. `pnpm run trails:sync` |
| `sync-markets.mjs` | Syncs Mallacoota and nearby regional markets from OZE Markets (`markets.oze.au`). `pnpm run markets:sync` |
| `push-secrets.sh` | Verifies each secret against the service that owns it, then pushes it. |
| `update-version.mjs` | Writes `data/site-version.json`. `pnpm run version:site` |
| `build-og.mjs`, `build-static.mjs`, `public-files.mjs` | Build steps. `public-files.mjs` is the allow-list of what ships. |
| `fetch-calendar.mjs` | Reads the community calendar's iCal feed for the weekly diary. Does nothing until `data/community-calendar.json` names a calendar. |

### Giving a listing a photograph

Save it as `images/listings/<slug>.webp`. No data edit is needed, and it wins
over anything the listing data names. Further photographs go in the same folder
as `<slug>-anything.webp` and follow the first one into a gallery.

The slug in the filename must be the listing's actual slug, and the longest
matching slug wins so that one listing cannot inherit another's pictures. A file
whose stem matches no slug is **silently ignored** - it will not fail the build.
`mallacoota-and-district-tool-library.webp` matched nothing, because the listing
is `mallacoota-and-district-tool-library-madtl`.

Alt text goes in `data/listing-photos.json`, keyed by the file's stem rather than
the slug, so a listing with six photographs gets six descriptions. Without an
entry the alt text falls back to the listing's name, which is a poor description
of a photograph.

### One-shots

The spent one-off import scripts (NAS business photos, Stay photos, the Lawson
photographs) were removed on 25/09/2026 [26.09.009]. They are in git history if
the method is ever needed again: `git log --all -- tools/import-nas-images.mjs`.

---

## Documentation Index

- [`docs/history.md`](docs/history.md) - Legacy project history and original README archives.
- [`docs/HANDOVER.md`](docs/HANDOVER.md) - Maintainer handover notes.
- [`docs/EMAIL.md`](docs/EMAIL.md) - Email routing, Turnstile, and relay secret setup.
- [`docs/DIRECTORY.md`](docs/DIRECTORY.md) - Directory schema and management workflows.
- [`docs/WEEKLY-MOUTH.md`](docs/WEEKLY-MOUTH.md) - Weekly edition design decisions.
- [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) - Cloudflare Workers deployment details.
- [`docs/SOCIAL-MEDIA-POST.md`](docs/SOCIAL-MEDIA-POST.md) - Community invitation & outreach social media post templates.
- [`docs/MISSION.md`](docs/MISSION.md) - What the site is for, and what it refuses to be.
- [`docs/DIRECTORY-IA.md`](docs/DIRECTORY-IA.md) - How the directory's sections and tags are shaped.
- [`docs/ARCHIVE.md`](docs/ARCHIVE.md) - The Mouth back-issue archive and its rights position.
- [`docs/GOVERNMENT.md`](docs/GOVERNMENT.md) - Official listings and where their data comes from.
- [`docs/coordinates-wanted.md`](docs/coordinates-wanted.md) - Listings whose map pin is missing or unverified, and how to send one.
- [`docs/DIRECTORY-SUBMISSIONS.md`](docs/DIRECTORY-SUBMISSIONS.md) - How a business adds and maintains its own listing, and how verification dates are kept.
- [`docs/marketing/business-booklets/README.md`](docs/marketing/business-booklets/README.md) - The general and accommodation booklets, and the public page at /business.html.
- [`docs/INCORPORATED-ASSOCIATIONS.md`](docs/INCORPORATED-ASSOCIATIONS.md) - The Consumer Affairs Victoria register seed behind a third of the directory.
- [`docs/ASSOCIATION-RESEARCH.md`](docs/ASSOCIATION-RESEARCH.md) - Research notes behind those listings. Contact details are never invented.
- [`docs/archive/MISSION-COMMUNITY-DIRECTORY.md`](docs/archive/MISSION-COMMUNITY-DIRECTORY.md) - The brief for building out the directory.
- [`docs/archive/MISSION-NAVIGATION-SEO.md`](docs/archive/MISSION-NAVIGATION-SEO.md) - The brief for navigation, SEO and social sharing.
- [`docs/archive/MISSION-RADIO-PROGRAM.md`](docs/archive/MISSION-RADIO-PROGRAM.md) - The brief for carrying 3MGB's weekly program.
- [`docs/archive/REBUILD-PLAN.md`](docs/archive/REBUILD-PLAN.md) - The original rebuild plan, August 2026. Kept for the reasoning.
- [`docs/archive/NEXTSTEPS.md`](docs/archive/NEXTSTEPS.md) - A critical review of release v0.07. Largely addressed; kept for the reasoning.

---

## License

* **Code**: MIT License ([`LICENSE`](LICENSE)).
* **Original Content**: Creative Commons Attribution 4.0 International ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).
* **Archived Materials**: Retained under original rights / historical fair dealing.
