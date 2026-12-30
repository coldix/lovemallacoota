# Love Mallacoota business booklets

Version 1.1.1, 30/12/2026 12:27 AEDT. AI: Claude Opus 5.6, high effort. First version: Codex, 22/12/2026.

Change log:
- v1.1.1, 30/12/2026 12:27 AEDT: the outreach email draft says Self-Edit too (still a draft, not sent), and the unused `assets/qr-home.svg` is deleted, both on Colin's word. No change to the print files.
- v1.1.0, 30/12/2026 11:17 AEDT: reviewed with the markets stall pieces as one set, at Colin's request. The $39 plan is now called Self-Edit, the name on the Oze Domains page ("Essential Site Care" isn't on it). Plainer Facebook figures. The accommodation front QR opens the Stay list instead of the home page. The care plan address matches its QR code. One voice ("tell me"), and business.html added to both back pages.

## Plan and audience

Two single-sheet folded handouts for Colin's local business outreach:
- **General**: food, cafés, restaurants, shops, services and trades. Explains the three listing offers, introduces the website offer and directs owners to the directory, add and claim pages.
- **Accommodation**: motels, cabins, holiday houses and single Airbnbs. Same listing offers, with additional emphasis on calendar-linked direct bookings and the GIRL demonstration.

No third booklet yet. A separate community group/event handout could make sense when that audience has its own brief; it doesn't need the business sales pitch.

Each booklet has four A5 panels, laid out in the same imposed order as the named markets v2 stallholder reference. The front introduces the offer, the inside explains it, and the back provides contact details. Each A5 panel has exactly one QR code, with ample separation and a printed URL or destination label. General: directory, add, care plans, claim. Accommodation: Stay list, add, GIRL demo, care plans; claim remains a printed link. Use the existing Love Mallacoota emblem and inlet-inspired colours on white to save ink and make the type easy to read. The accommodation interior uses the existing GIRL emblem.

## Public page and promotion

The two print PDFs are published at [For local businesses](https://lovemallacoota.au/business.html), with the same offer in searchable HTML. The page is linked from the directory and footer and listed in the sitemap and llms.txt. The build copies the two PDFs verbatim using the explicit allowlist in `tools/public-files.mjs`; do not publish the outreach draft or source files. A direct business outreach campaign is planned for February 2027, not December 2026. No emails or announcements are sent by this build.

## Print and fold on the Epson ET-8550

Each PDF is **two A4 landscape spreads, 297 x 210 mm**, already imposed:
- Page 1 (outside): back cover on left, front cover on right.
- Page 2 (inside): panel 2 on left, panel 3 on right.
- Print on one A4 sheet, at **100% / Actual Size**, landscape, double-sided, **flip on short edge**. No booklet, N-up, fit-to-page or borderless setting. Select the correct paper type in the Epson driver.
- If your chosen paper does not support automatic duplex, print spread 1 and manually reload for spread 2; test the feed orientation on plain paper first.
- Fold centrally at 148.5 mm, with the front cover outside. You get a nominal A5 booklet, 148.5 x 210 mm. No trimming, staples or bleed needed.
- Print one proof of each first, fold it and scan the codes on a phone before making a batch. Physical printer output has not been tested in this cloud environment.

## Files and rebuild

- `general.html`, `accommodation.html`, `print.css`: editable print sources.
- `assets/qr-*.svg`: generated vector QR codes. The emblems are read directly from the existing repo (`images/logos/`).
- `love-mallacoota-general-A4.pdf`, `love-mallacoota-accommodation-A4.pdf`: print files.
- `previews/`: one PNG per spread at 150 dpi.
- `outreach-email.md`: draft for Colin's review; not sent.
- `build.py`: regenerates both PDFs, QR assets and PNGs, validates size, number of pages, embedded fonts, safe text clearance and every QR code's decoded URL.

From the repo root (Python 3.10+; WeasyPrint 70 uses Pango and related system libraries):

```sh
# macOS, if needed: brew install pango
python3 -m venv /tmp/love-mallacoota-booklets-venv
source /tmp/love-mallacoota-booklets-venv/bin/activate
python -m pip install -r docs/marketing/business-booklets/requirements.txt
python docs/marketing/business-booklets/build.py
```

Linux: install the WeasyPrint system dependencies (Pango, fontconfig and fonts) if missing. The runtime uses standard Arial/Georgia or Liberation Sans/Serif substitutes; ensure appropriate fonts are installed. The v2 markets layout/build reference uses Chrome; this build uses WeasyPrint because Chrome was not functional in the execution environment. The checked-in PDFs have embedded fonts and are the authoritative print versions. Review every PNG after copy or style changes.

## Accuracy and decisions for review

- URLs: `src/pages/index.astro`, `directory.astro`, `add-listing.astro`, `claim.astro` and `astro.config.mjs` confirm the canonical Love Mallacoota paths. Live directory, add and claim pages were reachable during checking. Home and GIRL root could not be retrieved by the web check; the former is canonical in repo, and GIRL is explicitly supplied by Colin, with its domain and fictional showcase described in `README.md` and `src/pages/shop.astro`. Confirm the demo works before printing.
- Branding: `images/logos/love-mallacoota-emblem-512.webp`, `images/logos/girl-logo.webp` and colour palette in `assets/css/style.css`.
- Contact: `docs/outreach/promotional-material.md` and `data/directory/colin-dixon.json`.
- Listings: `docs/DIRECTORY.md`, `docs/DIRECTORY-SUBMISSIONS.md` and the current add form support free listing, claiming and one self-service photo. Photo listing and premium are outreach offers, not new self-service tiers implemented by these files. Talk to Colin about additional photos, prices and details. Basic and photo listings remain free; any premium cost is agreed first.
- Reach: Colin supplied the 22/12/2026 Facebook Group Insights export. The 353 rows in Daily Numbers dated 01/01/2026 to 19/12/2026 sum to 2,751,093 in the Viewed column. This is a cumulative daily count, not unique individuals. Members--City lists Melbourne at 2,855. Neither figure establishes a comparative tourist audience ranking. The source spreadsheet contains member and post information and is not committed. The booklets use the aggregate figures, not an unverified superlative. `data/social-links.json` and `src/components/SiteFooter.astro` confirm MallacootaNow and @mallacoota2020.
- Website review is free. The revised offer provides a no-obligation sample rebuild or basic new site, with price and trial period agreed before going live, no upfront development fee, monthly traffic reports, an opportunity to improve the site, and no development fee if the customer is still dissatisfied. The agreed fee is payable if the customer is satisfied. Third-party costs and suitable care plans are agreed separately. The booklets say care plans start at $39/month or $390/year with Self-Edit; a plan is not required. Oze Domains' [website and care page](https://domains.oze.au/websites.html) showed that plan name and those prices on 30/12/2026 (page v2.12.1); the QR links directly to that page. A reciprocal link is welcome but not required. Colin also confirmed the one-photo online limit and evidence-based reach wording.
- The GIRL demo is fictional, not a real resort. Booking functionality and scalability are based on Colin's brief; the system itself has not been tested or changed here. Direct bookings avoid the intermediary platform commission on those bookings, not all possible costs. “Trivago tax” is Colin's informal term for OTA commissions, not a literal tax.

## Build verification

The build must report two A4 pages for each booklet, with all eight QR placements (six distinct destinations) decoded from the rendered PDFs at 150 dpi, one per A5 panel. Both PDFs must have embedded fonts, text clear of the paper edge and centre fold, and visually reviewed spreads with no clipped or overlapping elements.
