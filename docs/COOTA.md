# Coota

The monthly community edition on lovemallacoota.au. The first weekly, Edition
26:36 (31 August–6 September 2026), is closed and archived. From September 2026
the live page is **Coota YY:MM**.

See the original weekly design in [`WEEKLY-MOUTH.md`](WEEKLY-MOUTH.md). The
next change is in [`COOTA-PLAN.md`](COOTA-PLAN.md): September includes week
36's stories; no weather/tides/forecast/business on Coota; those go to a
Sunday/Monday weekly extract; calendar source is the oze almanac. Not live
yet.

What changed:

- The open edition is a calendar month (`data/editions/2026-09.json`).
- Stories are added as they arrive. People read the live page as it grows.
- **New this week** lists pieces whose `publishedAt` falls in the current ISO
  week.
- Weather, tides and What's On on the monthly page are the coming seven days.
- At month-end the issue freezes and a PDF is rendered from the same HTML.
- The crossword for this issue is on the page; last issue's solution appears in
  the next Coota.

Month-end freeze is `node tools/roll-month.mjs` (`pnpm run roll:month`),
dispatched by `.github/workflows/month.yml`. No cron until it has been run by
hand once. Crossword solutions live in `data/crossword/` until the next issue
copies them onto the page.

The Sunday week-roll is off. Do not turn it back on.

## Reading on screen (v26.09.001, 25/09/2026 04:00 AM AEST)

Readers found the page clunky on phones, so the edition and its story pages
now have a plain reading layout on screen. Print and the PDF are unchanged
apart from the points marked below.

- **Plain paper, no glass.** No photograph, blur, shimmer or fade-in behind
  the text. Light and dark themes both work.
- **One column on screen**, about 68 characters wide, in slightly larger type.
  Two columns are for print only.
- **Contents first.** Short heading, then the PDF, Print and Past editions
  buttons, then "New this week", then the contents. The cover photograph
  follows the contents on screen. The survey banner sits below the stories on
  edition pages.
- **Always a way back.** A "Contents" button stays at the bottom right, and
  each section ends with "Back to contents".
- **A page for each story** at `/edition/<issue>/<story-id>.html`, with
  Previous, Contents and Next links. Easier on a phone, and a story can be
  shared by its own link (with its own photo on Facebook). The whole issue
  stays at `/edition/<issue>.html` and is what prints and becomes the PDF.
  The story markup lives in `src/components/EditionArticle.astro`, so the
  two can't drift apart.
- **Print:** "New this week" and the on-screen links no longer print.
  `PDF_LAYOUT` is bumped to 4, so cached PDFs are rendered again.

## Photographs on held stories (v26.09.001)

A guest's photograph is staged in `uploads/` when the story is sent, but the
story only reaches `data/editions/` when it is approved. `uploads.yml` now also
runs on edition changes, so approving a story converts its photographs.
Second and third photographs (`<id>-2`, `<id>-3`) attach to the story's
`images`. Photographs are rotated using the camera's orientation tag, so phone
photos no longer come out sideways.

## Fuller printed pages (v26.09.002, 25/09/2026 04:45 AM AEST)

- Story columns are balanced, so a story that ends mid-page splits evenly
  across both columns. Filling the left column first left the right one half
  empty, and the next story could not start in that gap.
- Tides, buses, radio and What's On may break between days or services. Kept
  whole, each jumped to a fresh page (the weather page was 60% empty).
- The closing photograph is capped at 85mm so the closing line isn't left
  alone on the last page.
- September went from 28 pages to 25; the week 36 archive from 19 to 18.
  `PDF_LAYOUT` is 5.

## Crossword placement in print (v26.09.004, 25/09/2026 09:00 AM AEST)

*Superseded by 26.09.005 and 26.09.006: the crossword now prints last, from a print-only copy.*

The crossword needs a page to itself. Wherever it fell mid-issue it jumped to
the next page and left most of the page before it empty (75% in September).
On paper it now follows the contents, which already ends a page, so it takes
page 3 with no gap. This is print-only CSS (`order` on a flex `main`); the
screen order and the contents list are unchanged. `PDF_LAYOUT` is 6.

## Crossword on the last printed page (v26.09.005, 25/09/2026 12:15 PM AEST)

*The flex reordering described here was replaced in 26.09.006; the page order is the same.*

Moved from page 3 to the back: the crossword is now the last page of the
printed issue, a puzzle page, after the radio, the closing photograph and the
closing line (`order` plus `break-before: page`, print only). September stays
at 25 pages. The screen order is unchanged. `PDF_LAYOUT` is 7.

## Crossword last in the printed contents (v26.09.006, 25/09/2026 01:15 PM AEST)

- The printed contents list now ends with the crossword, matching the page
  it's on. The on-screen list is unchanged.
- The crossword prints from a copy placed after the closing line
  (`EditionCrossword.astro`, used in both places); the one in its screen
  position doesn't print. This replaces the print-only flex reordering from
  26.09.004/005, which cut the third column of the printed contents off at
  the right edge.
- September prints at 26 pages. What's On stays a whole page, as designed,
  so it starts on a fresh page after Classifieds. `PDF_LAYOUT` is 8.

## What's On may run over two pages (v26.09.007, 25/09/2026 01:30 PM AEST)

What's On used to be kept whole on one printed page, so it jumped to a fresh
page and left half the page after Classifieds empty. It can now run over two
pages; each event still holds together and the heading stays with the first
events. September prints at 25 pages (was 26). `PDF_LAYOUT` is 9.

## Smaller photos in print for one story (v26.09.008, 25/09/2026 02:00 PM AEST)

Add `"printPhotos": "small"` to a story in `data/editions/<issue>.json` to
print its photographs at 80mm tall instead of up to 120mm. Useful for tall
portrait pairs. The screen is unchanged. Set on "Sand dam busting". The
underline of the photo link no longer prints as a line under photos.
`PDF_LAYOUT` is 10.

## First month-end roll: September closed, October opened (2 October 2026)

`node tools/roll-month.mjs` was run by hand on 2 October 2026 (Melbourne), on a
branch, rather than through `month.yml`, because that workflow commits and
deploys straight to production.

- `data/editions/2026-09.json` is `frozen` with all 23 stories. Its permanent
  page `/edition/2026-09.html`, its story pages and its PDF are unchanged in
  URL; the archive lists it under Coota.
- `data/editions/2026-10.json` is open and empty. It carries crossword 2's
  solution (copied from `data/crossword/` to `images/editions/` and `pdf/`).
- `featuredBusiness` (`mallacoota-food-chariot`) was carried over by hand so
  the business of the week does not change at the roll. The script does not
  copy it; decide each month.
- Still needed for October, by hand: a cover photograph (`cover`), crossword 3
  (`crossword.number/title/pages/pdf/credit`, with its solution files placed in
  `data/crossword/` for November), and the stories themselves.

Why `month.yml` could not have done this on 1 October: two build tests named
September as the live issue (a third, in `roll.test.mjs`, needs `featuredBusiness`
set on the open month), and the survey-banner test still expected a
banner the component expires after 30 September. That one also failed the
daily refresh on 1 October, so the forecast stopped shipping. The tests now
follow the open month and the banner's own closing date, so the next roll
(1 November) should pass `pnpm run check` unattended.

## Second month-end roll: October closed, November opened (1 November 2026)

`node tools/roll-month.mjs --today=2026-11-01` was run by hand on a branch, then
`node tools/refresh-weekly.mjs` for the automatic sections.

- `data/editions/2026-10.json` is `frozen` with all 24 stories and its cover. Its
  permanent page `/edition/2026-10.html`, story pages and PDF keep their URLs.
- `data/editions/2026-11.json` is open and empty. `featuredBusiness`
  (`mallacoota-food-chariot`) was carried over by hand.
- No crossword solution carries over: October ran no new puzzle, and crossword
  2's solution already appeared in October.
- Still needed for November, by hand: a cover photograph, any new crossword, and
  the stories.

## Third month-end roll: November closed, December opened (4 December 2026)

`node tools/roll-month.mjs` was run by hand on a branch on 4 December 2026
(Melbourne), then `node tools/refresh-weekly.mjs` for the automatic sections.
Not through `month.yml`, which would have committed and deployed straight to
production.

- `data/editions/2026-11.json` is `frozen` with all 8 stories and its cover
  ("Mallacoota Inlet and the ocean, looking out to Gabo Island"). Its
  permanent page `/edition/2026-11.html`, story pages and PDF keep their URLs.
- `data/editions/2026-12.json` is open and empty. `featuredBusiness`
  (`mallacoota-bakery`) was carried over by hand. The script does not copy it;
  Colin can pick a different business of the month.
- No crossword solution carries over: November ran no new puzzle.
- Still needed for December, by hand: a cover photograph, any new crossword, and
  the stories.
