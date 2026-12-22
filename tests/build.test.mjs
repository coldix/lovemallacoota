import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

import { ALL_LISTING_FILES, loadListings, verificationLine } from "../src/lib/listings.mjs";
import { loadDirectory, sectionEntities } from "../src/lib/directory.mjs";
import {
  AD_SIZES,
  SECTIONS,
  currentEdition,
  editionAds,
  editionSections,
  isMonthly,
  loadEditions,
  tableOfContents,
} from "../src/lib/editions.mjs";

/** Astro escapes these when it renders text, so the test has to match. */
const escapeEntities = (value) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/** Google takes the calendar id in the src plain or base64, so tests check both. */
function safeAtob(value) {
  try {
    return atob(value.padEnd(Math.ceil(value.length / 4) * 4, "="));
  } catch {
    return value;
  }
}

const generatedPages = [
  "index.html",
  "food.html",
  "accom.html",
  "activity.html",
  "community.html",
  "services.html",
  "directory.html",
  "add-listing.html",
  "business.html",
  "calendar.html",
  "archive.html",
  "contact.html",
  "takedown.html",
  "emergency.html",
  "editorial-policy.html",
  "corrections.html",
  "accessibility.html",
  "privacy.html",
  "terms.html",
  "404.html",
];

test("every listing image the data names is actually in the repository", async () => {
  const { loadDirectory } = await import("../src/lib/directory.mjs");
  // listingPhoto() drops a reference whose file is missing, so a wrong path
  // costs a picture and says nothing. Sixteen listings carried a reference to a
  // file that had never existed in any commit; the cards had been quietly
  // photoless since the data was written. Only `pnpm run check:images` knew,
  // and only when somebody ran it.
  const missing = [];
  for (const entity of loadDirectory()) {
    for (const image of entity.images || []) {
      if (!image.url) continue;
      try {
        await access(new URL(`..${image.url}`, import.meta.url));
      } catch {
        missing.push(`${entity.slug} -> ${image.url}`);
      }
    }
  }
  assert.deepEqual(missing, [], `listing images referenced but not in the repository:\n  ${missing.join("\n  ")}`);
});

test("the survey banner is on the ordinary pages and off the urgent ones", async () => {
  // The banner expires itself after its closing date (SurveyBanner.astro), so
  // what a build should contain depends on the day it runs. Asserting it is
  // always present failed every build from 1 October 2026 and stopped the daily
  // refresh from shipping.
  const banner = await readFile(new URL("../src/components/SurveyBanner.astro", import.meta.url), "utf8");
  const closes = /closes:\s*"(\d{4}-\d{2}-\d{2})"/.exec(banner)?.[1];
  assert.ok(closes, "SurveyBanner.astro has no closing date");
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Australia/Melbourne",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const open = today <= closes;

  for (const page of ["index.html", "directory.html", "edition.html", "calendar.html", "contact.html"]) {
    const html = await readFile(new URL(`../dist/${page}`, import.meta.url), "utf8");
    if (!open) {
      assert.doesNotMatch(html, /survey-banner/, `${page} still carries the survey banner after ${closes}`);
      continue;
    }
    assert.match(html, /class="survey-banner"/, `${page} carries no survey banner`);
    assert.match(html, /https:\/\/survey\.oze\.net\.au\/s\/love-mallacoota/);
    // The closing date is rendered from the same constant that expires it.
    const closingDate = new Intl.DateTimeFormat("en-AU", {
      timeZone: "Australia/Melbourne",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date(`${closes}T12:00:00+10:00`));
    assert.ok(html.includes(`Open now through ${closingDate}.`), `${page} does not state the closing date`);
  }

  // Somebody reaching the emergency page is not there to answer a survey, and
  // the 404 is not a place to ask either.
  for (const page of ["emergency.html", "404.html"]) {
    const html = await readFile(new URL(`../dist/${page}`, import.meta.url), "utf8");
    assert.doesNotMatch(html, /survey-banner/, `${page} should carry no survey banner`);
  }

  // display:grid beats the hidden attribute, and the close button sets it.
  const css = await readFile(new URL("../assets/css/style.css", import.meta.url), "utf8");
  assert.match(css, /\.survey-banner\[hidden\]\s*{\s*display:\s*none/);
});

test("the claim and event forms can name the listing behind ?slug=", async () => {
  const { listingIndex } = await import("../src/lib/directory.mjs");
  const listings = listingIndex();
  const claimable = listings.filter((listing) => listing.claimable);

  // These pages are built once, so Astro.url carries no query string and the
  // build-time lookup was always null: the branches that named the listing, or
  // refused an unclaimable one, had never rendered. They ship the directory as
  // a data block and resolve the slug in the browser instead.
  for (const page of ["claim.html", "submit-event.html"]) {
    const html = await readFile(new URL(`../dist/${page}`, import.meta.url), "utf8");
    const block = /<script type="application\/json" id="listing-index">([\s\S]*?)<\/script>/.exec(html);
    assert.ok(block, `${page} ships no listing index`);
    const shipped = JSON.parse(block[1].replace(/\\u003c/g, "<"));
    assert.equal(shipped.length, listings.length);
    // Booleans, not addresses: the form says whether a published address exists.
    assert.deepEqual(Object.keys(shipped[0]).sort(), [
      "claimable",
      "hasEmail",
      "name",
      "official",
      "slug",
    ]);
    assert.ok(!JSON.stringify(shipped).includes("@"), `${page} ships mail addresses`);
    assert.match(html, /id="slug-summary"/);
  }

  const claim = await readFile(new URL("../dist/claim.html", import.meta.url), "utf8");
  // Only listings that can be claimed are offered for completion.
  const offered = [...claim.matchAll(/<option value="([^"]+)" label=/g)].map((m) => m[1]);
  assert.equal(offered.length, claimable.length);
  assert.ok(offered.every((slug) => claimable.some((listing) => listing.slug === slug)));
  assert.match(claim, /id="claim-blocked"/);
  assert.match(claim, /id="blocked-reason"/);

  // display:grid beats the hidden attribute, so the refusal path leaves the
  // form on screen without this rule.
  const css = await readFile(new URL("../assets/css/style.css", import.meta.url), "utf8");
  assert.match(css, /\.form-grid\[hidden\]\s*{\s*display:\s*none/);
});

test("the shipped stylesheet and script carry the site's address, not a personal one", async () => {
  // assets/ goes to the browser verbatim, header comments and all, so anything
  // in them is published to every visitor and every scraper. Both files headed
  // themselves with crdixon@gmail.com until v1.12. Business addresses in the
  // directory are published on purpose; these two files hold no listing data,
  // so any consumer-mail address in them is a leak.
  for (const file of ["../assets/css/style.css", "../assets/js/script.js"]) {
    const source = await readFile(new URL(file, import.meta.url), "utf8");
    assert.doesNotMatch(
      source,
      /[A-Za-z0-9._%+-]+@(?:gmail|googlemail|hotmail|outlook|live|yahoo|bigpond|icloud|me|mac)\.[A-Za-z.]+/,
      `${file} publishes a personal mail address`
    );
    assert.match(source, /# Contact:\s+coota@lovemallacoota\.au/);
  }
});

test("What's On embeds no personal calendar", async () => {
  const html = await readFile(new URL("../dist/calendar.html", import.meta.url), "utf8");
  const { isPersonalCalendarId } = await import("../src/lib/calendar.mjs");
  // An embedded Google Calendar is downloadable in full, so a personal one puts
  // its whole history on the page. What's On carried crdixon@gmail.com until
  // v1.11, base64'd in the src, which is how it stayed unnoticed.
  assert.doesNotMatch(html, /crdixon/i);

  // Entities first. The scan used to run over the raw HTML looking for "?src="
  // or "&src=", and an embed built by Astro writes "&amp;src=", so anything but
  // the first parameter went unread. A personal calendar could have sat in the
  // second position and passed.
  const plain = html.replace(/&amp;/g, "&");
  const { partnerCalendars, communityCalendar } = await import("../src/lib/calendar.mjs");
  const vouched = new Map();
  for (const partner of partnerCalendars()) {
    for (const id of partner.calendarIds || [partner.calendarId]) {
      vouched.set(id, partner);
    }
  }
  const expected = partnerCalendars().length + (communityCalendar() ? 1 : 0);

  let embeds = 0;
  for (const [, embedUrl] of plain.matchAll(/(https:\/\/calendar\.google\.com\/calendar\/embed\?[^"'\s]+)/g)) {
    embeds += 1;
    const srcs = new URL(embedUrl).searchParams.getAll("src");
    assert.ok(srcs.length > 0, `calendar embed ${embedUrl} has no src parameter`);
    for (const value of srcs) {
      const decoded = /^[A-Za-z0-9+/]+=*$/.test(value) ? safeAtob(value) : value;
      for (const candidate of [value, decoded]) {
        if (!isPersonalCalendarId(candidate)) continue;
        // One exception, and it has to be earned: a calendar its owner already
        // publishes themselves, named in the config with the page that proves it.
        const partner = vouched.get(candidate);
        assert.ok(partner, `calendar.html embeds ${candidate}, which is nobody's declared partner`);
        assert.ok(
          partner.publishedAt,
          `${candidate} is embedded on a personal domain without a publishedAt to justify it`
        );
      }
    }
  }
  // The scan proving nothing because it matched nothing is the failure mode
  // this test already had once.
  assert.equal(embeds, expected, "the embed scan found the wrong number of calendars");
  assert.match(html, /id="nav-menu-toggle"/);
});

test("the calendar embed comes from the config, and refuses a personal address", async () => {
  const { communityCalendar, isPersonalCalendarId } = await import("../src/lib/calendar.mjs");
  assert.equal(isPersonalCalendarId("crdixon@gmail.com"), true);
  assert.equal(isPersonalCalendarId("someone@bigpond.net.au"), true);
  assert.equal(isPersonalCalendarId("abc123@group.calendar.google.com"), false);

  const html = await readFile(new URL("../dist/calendar.html", import.meta.url), "utf8");
  const calendar = communityCalendar();
  if (calendar) {
    // Agenda view, week starting Monday, Melbourne time.
    assert.match(html, /calendar\.google\.com\/calendar\/embed\?/);
    assert.match(html, /wkst=2/);
    assert.ok(html.includes(encodeURIComponent(calendar.calendarId)) || html.includes(calendar.calendarId));
  } else {
    // No community calendar yet: the page says so rather than showing an empty
    // frame. Partner calendars are a different thing and may still be embedded,
    // so this asks that ours is absent, not that the page has no iframe at all.
    assert.match(html, /shared calendar is on its way/i);
    assert.match(html, /submit-event\.html/);
  }

  const { partnerCalendars } = await import("../src/lib/calendar.mjs");
  for (const partner of partnerCalendars()) {
    assert.ok(partner.title, `${partner.calendarId} is embedded without a name on it`);
    for (const id of partner.calendarIds || [partner.calendarId]) {
      if (isPersonalCalendarId(id)) {
        assert.ok(
          partner.publishedAt,
          `${id} is on a personal domain and names no page where its owner publishes it`
        );
      }
      // A partner's calendar is theirs, and the page has to say so.
      assert.ok(
        html.includes(encodeURIComponent(id)) || html.includes(id),
        `${id} is configured but not on the page`
      );
    }
  }
});

/*
 * The coming week is refreshed once a day by the "Refresh the weekly edition" workflow
 * (05:10 UTC, 15:10 AEST) and committed. Asking that it start *today* therefore failed
 * every check that ran before the day's refresh — including the deploy of a story a
 * contributor had just published, which then sat unpublished until the afternoon. What
 * matters is that the data is current enough to be useful and that the page looks
 * forward rather than back, so this allows the ordinary one-day lag plus one missed run.
 */
const MAX_REFRESH_LAG_DAYS = 2;

const daysBetween = (from, to) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

test("What's On looks forward from a freshly refreshed week, not at the edition's Monday", async () => {
  const html = await readFile(new URL("../dist/calendar.html", import.meta.url), "utf8");
  const { currentEdition, loadComingWeek, loadWeekly } = await import("../src/lib/editions.mjs");
  const { melbourneToday } = await import("../tools/roll-edition.mjs");
  const coming = loadComingWeek();
  const today = melbourneToday();

  assert.ok(coming?.weather?.days?.length === 7, "coming week has no seven-day forecast");

  const lag = daysBetween(coming.start, today);
  assert.ok(lag >= 0, `the coming week starts ${coming.start}, which is after today (${today})`);
  assert.ok(
    lag <= MAX_REFRESH_LAG_DAYS,
    `the coming week starts ${coming.start}, ${lag} days before today (${today}) - the daily refresh has not run`
  );
  assert.equal(
    coming.weather.days[0].date,
    coming.start,
    "the first forecast day is not the day the coming week starts"
  );
  assert.match(html, /The next seven days/);
  assert.doesNotMatch(html, /This week's weather/);

  const edition = currentEdition();
  const weekly = edition ? loadWeekly(edition.week) : null;
  const editionStart = weekly?.weather?.days?.[0]?.date;
  if (editionStart && editionStart !== coming.start) {
    assert.notEqual(
      coming.weather.days[0].date,
      editionStart,
      "What's On is still showing the edition's first day"
    );
  }

  const editionHtml = await readFile(new URL("../dist/edition.html", import.meta.url), "utf8");
  assert.match(editionHtml, /Seven-Day Weather Forecast/);
  if (editionStart && edition.weekStart) {
    assert.equal(editionStart, edition.weekStart, "the edition forecast does not start on its Monday");
  }
});

test("Coota 26:09 is closed and archived with its stories and crossword", async () => {
  // [Oct 2026] September was frozen by tools/roll-month.mjs on 2 October. It
  // keeps its permanent page and PDF; the live page moves to the open month.
  const html = await readFile(new URL("../dist/edition/2026-09.html", import.meta.url), "utf8");
  const { loadEditions, isMonthly } = await import("../src/lib/editions.mjs");
  const edition = loadEditions().find((entry) => entry.week === "2026-09");
  assert.ok(edition && isMonthly(edition), "Coota 26:09 is missing or not monthly");
  assert.equal(edition.status, "frozen", "Coota 26:09 was not closed at month-end");
  assert.match(html, /Coota 26:09/);
  // Seventeen came over from the weekly editions; a frozen month only keeps them.
  assert.ok((edition.articles || []).length >= 17, "Coota 26:09 is missing last week's stories");
  assert.match(html, /A weekly edition, starting small/);
  assert.match(html, /Farewell to Barbara/);
  assert.match(html, /The Bar/);
  assert.match(html, /Found: Gardener/);
  assert.match(html, /Mallacoota Buy, Swap and Sell/);
  assert.match(html, /qr-ozol-bbs\.webp/);
  assert.match(html, /ozol\.au\/bbs/);
  assert.match(html, /Food Chariot/);
  assert.doesNotMatch(html, /Alf's Pizza/);
  assert.doesNotMatch(
    html.match(/<img[^>]+class="edition-photo"[^>]*>/g)?.join(" ") || "",
    /loading="lazy"/,
    "edition photographs are lazy and will not print"
  );
  assert.match(
    html,
    /download="mallacoota-2026-09.pdf"/,
    "the PDF link has no download filename, so the browser tries to preview it"
  );
  assert.match(html, /The Coota Crossword/);
  assert.match(html, /crossword-2-1\.webp/);
  assert.match(html, /crossword-2\.pdf/);
  // Its own solution belongs to the next issue, not this one.
  assert.doesNotMatch(html, /crossword-2-soln/);
  assert.doesNotMatch(html, /crossword-2-solution/);
  const weekly = await readFile(new URL("../dist/edition/2026-w36.html", import.meta.url), "utf8");
  assert.match(weekly, /Edition 26:36/);

  const archive = await readFile(new URL("../dist/archive.html", import.meta.url), "utf8");
  assert.match(archive, /id="archive-coota-title"/);
  assert.match(archive, /id="archive-editions-title"/);
  assert.match(archive, /Weekly digital editions/);
});

test("the live page is the open month, and it prints last issue's crossword solution", async () => {
  const html = await readFile(new URL("../dist/edition.html", import.meta.url), "utf8");
  const { currentEdition, isMonthly, loadEditions } = await import("../src/lib/editions.mjs");
  const edition = currentEdition();
  assert.ok(isMonthly(edition), "the live edition is not monthly");
  assert.equal(edition.status, "open", "the live edition is not the open month");
  assert.equal(
    loadEditions().filter((entry) => entry.status === "open").length,
    1,
    "more than one edition is open"
  );
  const [year, month] = edition.week.split("-");
  assert.match(html, new RegExp(`Coota ${year.slice(2)}:${month}`));
  assert.match(html, new RegExp(`download="mallacoota-${edition.week}.pdf"`));
  const liveTitle = html.match(/<title>([\s\S]*?)<\/title>/)[1];
  const permanent = await readFile(new URL(`../dist/edition/${edition.week}.html`, import.meta.url), "utf8");
  const permanentTitle = permanent.match(/<title>([\s\S]*?)<\/title>/)[1];
  assert.notEqual(liveTitle, permanentTitle, "the live page and the permanent monthly share a title");

  const solution = edition.crossword?.solutionOfPrevious;
  if (solution) {
    for (const file of [...(solution.pages || []), solution.pdf].filter(Boolean)) {
      await access(new URL(`../dist${file}`, import.meta.url));
    }
  }
});

test("week 36 starts Sunday 6 September and looks a week ahead", async () => {
  const { loadEditions, loadWeekly } = await import("../src/lib/editions.mjs");
  const edition = loadEditions().find((entry) => entry.week === "2026-w36");
  assert.ok(edition, "week 36 is missing");
  assert.equal(edition.weekStart, "2026-09-06");
  assert.equal(edition.weekEnd, "2026-09-12");

  const weekly = loadWeekly("2026-w36");
  assert.equal(weekly.weather.days[0].date, "2026-09-06", "tides and forecast still start on the old Monday");
  assert.equal(weekly.weather.days.at(-1).date, "2026-09-12");
  assert.equal(weekly.tides.extremes[0].time.slice(0, 10), "2026-09-06");
  assert.equal(weekly.business.slug, "mallacoota-food-chariot");

  const html = await readFile(new URL("../dist/edition/2026-w36.html", import.meta.url), "utf8");
  assert.match(html, /Food Chariot/);
  assert.doesNotMatch(html, /Adobe Holiday Flats/);
  assert.match(html, /bastion-point\.webp/);
  assert.match(html, /w35-local-frank-stokes-2\.webp/);
  assert.match(html, /class="[^"]*edition-figure[^"]*wide/);
  assert.match(html, /class="[^"]*edition-figures-grid pair/);
  assert.doesNotMatch(html, /class="[^"]*edition-figures-grid stack/);
  assert.match(html, /qr-mallacoota-now\.webp/);
  assert.match(html, /qr-ozol-bbs\.webp/);
  assert.match(html, /qr-mallacoota-weather\.webp/);
  assert.match(html, /qr-love-mallacoota\.webp/);
  assert.match(html, /qr-gippsland-vic\.webp/);
  assert.match(html, /qr-mallacoota-birds\.webp/);
  assert.match(html, /Pickleball/);
  assert.doesNotMatch(html, /Tue 1 Sept/);
});

test("Astro produces every public route with canonical metadata", async () => {
  for (const page of generatedPages) {
    const html = await readFile(new URL(`../dist/${page}`, import.meta.url), "utf8");
    assert.match(html, /<title>.+<\/title>/);
    assert.match(html, /<link rel="canonical" href="https:\/\/lovemallacoota\.au\//);
  }
});

test("private archive source material is excluded from the public build", async () => {
  await assert.rejects(access(new URL("../dist/docs/Edition 1771 18th June 2020 Electronic Version.pdf", import.meta.url)));
});

const directoryPages = [
  { page: "food.html", section: "eat-drink" },
  { page: "accom.html", section: "stay" },
  { page: "activity.html", section: "do-see" },
  { page: "community.html", section: "community" },
  { page: "services.html", section: "services" },
];

test("directory pages carry every listing in the static HTML", async () => {
  for (const { page, section } of directoryPages) {
    const html = await readFile(new URL(`../dist/${page}`, import.meta.url), "utf8");
    const entities = sectionEntities(section);
    assert.ok(entities.length > 0, `${page} has no listing data`);
    for (const entity of entities) {
      assert.ok(
        html.includes(escapeEntities(entity.name)),
        `${page} is missing ${entity.name} — it must not depend on client-side rendering`
      );
    }
    assert.match(html, /Showing \d+ of \d+ /);
  }
});

test("directory structured data is rendered at build time", async () => {
  for (const { page, section } of directoryPages) {
    const html = await readFile(new URL(`../dist/${page}`, import.meta.url), "utf8");
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    const collection = blocks
      .map((match) => JSON.parse(match[1]))
      .find((schema) => schema["@type"] === "CollectionPage");
    assert.ok(collection, `${page} has no CollectionPage JSON-LD in the HTML`);
    assert.equal(
      collection.mainEntity.itemListElement.length,
      sectionEntities(section).length
    );
  }
});

test("individual listing pages exist and government is not a LocalBusiness", async () => {
  const police = loadDirectory().find((entity) => entity.slug === "mallacoota-police-station");
  assert.ok(police);
  const html = await readFile(new URL("../dist/listing/mallacoota-police-station.html", import.meta.url), "utf8");
  assert.ok(html.includes("Mallacoota Police Station"));
  assert.ok(html.includes("Official"));
  assert.ok(!html.includes("Claim this listing"));
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  const schema = JSON.parse(blocks[0][1]);
  assert.notEqual(schema["@type"], "LocalBusiness");
});

test("Lucy's listing has no Facebook link, and the edition points to its menu", async () => {
  const listing = await readFile(
    new URL("../dist/listing/lucys-chinese-restaurant.html", import.meta.url),
    "utf8"
  );
  assert.ok(listing.includes(escapeEntities("Lucy's Chinese Restaurant")));
  assert.ok(listing.includes('id="menu"'), "the menu has no anchor");
  assert.ok(listing.includes("Yum Cha"), "the menu is missing from the listing");
  assert.ok(
    !listing.includes("facebook.com/lucysmallacoota"),
    "the listing still links to the closed Facebook page"
  );

  const edition = await readFile(new URL("../dist/edition.html", import.meta.url), "utf8");
  const start = edition.indexOf('id="section-business"');
  const end = edition.indexOf('id="section-social"', start);
  assert.ok(start > -1, "no Business of the Month section");
  const business = edition.slice(start, end > -1 ? end : undefined);
  assert.ok(business.includes(escapeEntities("Lucy's Chinese Restaurant")), "Lucy's is not business of the month");
  assert.ok(
    business.includes('href="/listing/lucys-chinese-restaurant.html#menu"'),
    "the edition does not link to the menu on the listing"
  );
  assert.ok(business.includes("has the menu"), "the edition does not say the listing has the menu");
  assert.ok(
    !business.includes("facebook.com/lucysmallacoota"),
    "business of the month still sends people to the closed Facebook page"
  );
});

test("every image the built pages reference is actually deployed", async () => {
  const pages = [...generatedPages];
  const missing = [];
  for (const page of pages) {
    const html = await readFile(new URL(`../dist/${page}`, import.meta.url), "utf8");
    const referenced = new Set();
    for (const match of html.matchAll(/(?:src|href)="(\/[^"]+\.(?:webp|jpg|jpeg|png|svg|ico))"/g)) {
      referenced.add(match[1]);
    }
    for (const match of html.matchAll(/"image":\s*"https:\/\/lovemallacoota\.au([^"]+)"/g)) {
      referenced.add(match[1]);
    }
    for (const url of referenced) {
      try {
        await access(new URL(`../dist${url}`, import.meta.url));
      } catch {
        missing.push(`${page} → ${url}`);
      }
    }
  }
  assert.deepEqual(missing, [], `referenced images are not in the build:\n${missing.join("\n")}`);
});

test("the contact form uses the configured Turnstile site key", async () => {
  const html = await readFile(new URL("../dist/contact.html", import.meta.url), "utf8");
  assert.match(html, /class="cf-turnstile" data-sitekey="[^"]+"/);

  const configured = process.env.PUBLIC_TURNSTILE_SITE_KEY;
  if (!configured) return; // Local builds fall back to the always-passes test key.

  assert.ok(
    html.includes(`data-sitekey="${configured}"`),
    "the build did not pick up PUBLIC_TURNSTILE_SITE_KEY — the form would ship with the test key"
  );
});

test("the weekly edition is rendered into the HTML, not fetched", async () => {
  const html = await readFile(new URL("../dist/edition.html", import.meta.url), "utf8");
  const editions = loadEditions();
  const current = currentEdition(editions);
  assert.ok(current, "no edition to render");

  for (const article of current.articles) {
    assert.ok(
      html.includes(escapeEntities(article.title)),
      `edition.html is missing "${article.title}"`
    );
  }

  // The table of contents links every article it lists.
  for (const section of tableOfContents(current)) {
    assert.ok(html.includes(`#section-${section.id}`), `no ToC link for ${section.title}`);
    for (const entry of section.entries) {
      assert.ok(html.includes(`#${entry.id}`), `no ToC link for ${entry.title}`);
    }
  }
});

test("sections with nothing in them are left out of the edition", async () => {
  const html = await readFile(new URL("../dist/edition.html", import.meta.url), "utf8");
  // A section earns its place with a contribution or with automatic content.
  const present = new Set(editionSections(currentEdition()).map((section) => section.id));
  for (const section of SECTIONS) {
    if (present.has(section.id)) continue;
    assert.ok(
      !html.includes(`id="section-${section.id}"`),
      `empty section ${section.title} should not be rendered`
    );
  }
  assert.ok(present.size < SECTIONS.length, "expected at least one empty section to drop");
});

test("every edition keeps its own permanent page", async () => {
  for (const edition of loadEditions()) {
    const html = await readFile(
      new URL(`../dist/edition/${edition.week}.html`, import.meta.url),
      "utf8"
    );
    assert.match(html, new RegExp(`<link rel="canonical" href="https://lovemallacoota\\.au/edition/${edition.week}\\.html"`));
  }
});

test("a verification date is never invented, and never in the future", async () => {
  const today = new Date().toISOString().slice(0, 10);
  for (const file of ALL_LISTING_FILES) {
    for (const business of loadListings([file])) {
      const verification = business.verification;
      if (!verification) continue;

      const verifiedAt = verification.email?.verifiedAt;
      if (verifiedAt) {
        assert.match(verifiedAt, /^\d{4}-\d{2}-\d{2}$/, `${business.business_name}: bad date`);
        assert.ok(
          verifiedAt <= today,
          `${business.business_name} claims to have been verified on ${verifiedAt}, in the future`
        );
      }

      // There is no SMS verification path, so nothing may claim one.
      assert.notEqual(
        verification.mobile?.verified,
        true,
        `${business.business_name} claims a verified mobile, but no SMS verification exists`
      );
    }
  }
});

test("filtered listing cards actually disappear", async () => {
  const css = await readFile(new URL("../assets/css/style.css", import.meta.url), "utf8");
  assert.match(
    css,
    /\.listing-card\[hidden\]\s*\{\s*display:\s*none\s*!important/,
    "display:flex on .listing-card would otherwise keep hidden cards on screen"
  );
});

test("text links are themed, not browser blue on the dark page", async () => {
  const css = await readFile(new URL("../assets/css/style.css", import.meta.url), "utf8");
  assert.match(
    css,
    /:where\(a\)\s*\{\s*color:\s*var\(--link\)/,
    "bare <a> would otherwise be browser blue on black"
  );
  assert.match(
    css,
    /:where\(a:visited\)\s*\{\s*color:\s*var\(--link\)/,
    "visited links would otherwise be browser purple on black"
  );
  assert.match(
    css,
    /\.copyright a\s*\{\s*color:\s*var\(--link\)/,
    "footer CC BY / MIT links must stay readable"
  );
});

test("an unverified listing says so rather than staying silent", async () => {
  const unverified = loadListings(["listings_food.json"]).find(
    (business) => !business.verification?.email?.verifiedAt
  );
  assert.ok(unverified, "expected at least one unverified listing to check");
  assert.deepEqual(verificationLine(unverified), {
    verified: false,
    kind: "none",
    text: "Not yet verified",
  });

  const html = await readFile(new URL("../dist/food.html", import.meta.url), "utf8");
  assert.ok(html.includes("Not yet verified"), "the card does not show verification state");
});

test("the rotation features a different trail and business every week", async () => {
  const trails = JSON.parse(
    await readFile(new URL("../data/trails-nearby.json", import.meta.url), "utf8")
  );
  assert.ok(trails.length > 10, "expected a meaningful pool of nearby trails");

  // Every trail must come up once before any repeats.
  const seen = new Set();
  for (let week = 0; week < trails.length; week += 1) {
    seen.add(trails[week % trails.length].slug);
  }
  assert.equal(seen.size, trails.length, "the rotation repeats before featuring them all");

  // Nothing beyond a two-hour drive is ever featured.
  for (const trail of trails) {
    assert.ok(trail.directLineKm <= 70, `${trail.name} is ${trail.directLineKm} km away`);
    assert.match(trail.url, /^https:\/\/trailbound\.au\/trails\//);
  }
});

test("automatic sections say where their content came from", async () => {
  const html = await readFile(new URL("../dist/edition.html", import.meta.url), "utf8");
  assert.ok(html.includes("Open-Meteo"), "the forecast does not credit its source");
  assert.ok(
    html.includes("Not an official warning service"),
    "the forecast does not disclaim being a warning service"
  );
  assert.ok(
    html.includes("Not paid placement"),
    "the featured business does not say it is unpaid"
  );
});

test("tide times are linked, never invented", async () => {
  const html = await readFile(new URL("../dist/edition.html", import.meta.url), "utf8");
  assert.ok(html.includes("bom.gov.au"), "tides do not link to the official source");
  // No table of tide figures should ever be rendered from data we do not hold.
  assert.ok(
    !/high\s*tide|low\s*tide/i.test(html),
    "the edition appears to publish tide figures"
  );
});

test("published text is plain punctuation, and never mojibake", async () => {
  // An earlier edit mangled every em dash and curly quote through a bad
  // encoding round trip, a repair of that left C1 control characters behind,
  // and both only showed up in the rendered page. The edition now publishes
  // straight quotes and hyphens, so none of these characters belong anywhere
  // a reader sees.
  const forbidden = /[\u2013\u2014\u2018\u2019\u201C\u201D\u2026\u0080-\u009F\uFFFD]|â€|Â/;
  const pages = ["edition.html", "index.html", "directory.html", "calendar.html", "archive.html"];
  for (const page of pages) {
    const html = await readFile(new URL(`../dist/${page}`, import.meta.url), "utf8");
    const hit = forbidden.exec(html);
    assert.ok(!hit, `${page} carries typographic or corrupted punctuation near: ${html.slice(Math.max(0, hit?.index - 40), hit?.index + 40)}`);
  }

  for (const edition of loadEditions()) {
    for (const article of edition.articles || []) {
      const text = [article.title, article.byline, ...(article.body || [])].join(" ");
      assert.ok(!forbidden.test(text), `${article.id} has typographic or corrupted punctuation`);
    }
  }
});

test("no piece appears twice in an edition", () => {
  // A submission approved from the queue after a hand-edited copy had been
  // committed put "Farewell to Barbara" in the edition twice.
  for (const edition of loadEditions()) {
    const articles = edition.articles || [];
    const ids = articles.map((article) => article.id);
    assert.equal(new Set(ids).size, ids.length, `${edition.week}: an article id is repeated`);
    const titles = articles.map((article) => String(article.title).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim());
    assert.equal(new Set(titles).size, titles.length, `${edition.week}: a headline is repeated`);
  }
});

test("a headline is never left at the foot of a page without its story", async () => {
  // The headline and byline sit in their own block, outside the text columns,
  // and print refuses to break after it. "Local of the Week" once sat alone at
  // the bottom of page six with the story overleaf.
  //
  // After Sunday's roll the open edition can be empty. The rule still has to
  // hold on every week that actually has a story.
  const css = await readFile(new URL("../assets/css/style.css", import.meta.url), "utf8");
  const print = css.slice(css.indexOf("@media print"));
  assert.match(print, /\.edition-article-head\s*\{[^}]*break-after:\s*avoid/, "print does not keep the head with the story");
  assert.match(print, /@bottom-right\s*\{[^}]*counter\(page\)/, "print has no page number");
  assert.match(print, /print-color-adjust:\s*exact/, "photographs would print as empty boxes");
  assert.match(print, /\.edition-crossword[\s\S]*max-height:\s*240mm/, "the crossword is capped too small to solve");
  assert.match(print, /#section-classifieds[\s\S]*columns:\s*1/, "classifieds with a QR stay in three columns");
  assert.match(print, /\.edition-figures-grid\s*\{[^}]*break-inside:\s*auto/, "a photo grid that cannot break jumps a page and leaves it blank");
  assert.match(print, /\.edition-figures-grid\.pair[^}]*grid-template-columns:\s*repeat\(2/, "a pair of portraits stacks instead of sitting side by side");
  assert.match(print, /\.edition-figures-grid \.edition-zoom\s*\{[^}]*overflow:\s*visible/, "photographs are still clipped in the grid");
  assert.doesNotMatch(print, /max-height:\s*180mm/, "a full portrait is still capped at most of a page");
  assert.doesNotMatch(print, /\.edition-figures-grid \.edition-zoom\s*\{[^}]*overflow:\s*hidden/, "the grid still clips photographs");

  const withStories = loadEditions().filter((edition) => (edition.articles || []).length);
  assert.ok(withStories.length, "no edition has a story to check");
  for (const edition of withStories) {
    const html = await readFile(new URL(`../dist/edition/${edition.week}.html`, import.meta.url), "utf8");
    assert.ok(html.includes('class="edition-article-head"'), `${edition.week} has no head block`);
    assert.ok(html.includes('class="edition-article-columns"'), `${edition.week} has no column block`);
  }
});

test("the Worker does not set a CPU limit the Free plan rejects", async () => {
  // v1.82 asked for cpu_ms: 60000 so a long PDF render would not be killed.
  // Cloudflare refused both preview and production (code 100328). PDF time
  // is spent waiting on Browser Rendering, not burning Worker CPU.
  const config = await readFile(new URL("../wrangler.jsonc", import.meta.url), "utf8");
  assert.doesNotMatch(config, /"cpu_ms"/, "cpu_ms cannot be deployed on the Free plan");
});

test("every picture in the edition opens larger, with its own words", async () => {
  // A newly opened week may have no photographs yet. The caption still has to
  // render on the week that carries it.
  let html = "";
  for (const edition of loadEditions()) {
    // The monthly also carries these stories, plus a crossword figure that is
    // not a photograph. The caption rule is checked on the weekly that ran it.
    if (isMonthly(edition)) continue;
    const page = await readFile(new URL(`../dist/edition/${edition.week}.html`, import.meta.url), "utf8");
    if (page.includes("farewell Barb in 2009")) {
      html = page;
      break;
    }
  }
  assert.ok(html, "a caption in the caption field is dropped");
  const figures = html.match(/<figure class="edition-figure[^"]*">/g) || [];
  const zooms = html.match(/<a class="edition-zoom" href="\/images\/[^"]+"/g) || [];
  assert.ok(figures.length > 0, "no figures in the edition");
  assert.equal(zooms.length, figures.length, "a figure is not a link to its picture");
});

test("the coach timetable publishes times, not a link telling people to look", async () => {
  const html = await readFile(new URL("../dist/edition.html", import.meta.url), "utf8");
  const timetable = JSON.parse(
    await readFile(new URL("../data/bus-timetable.json", import.meta.url), "utf8")
  );

  assert.ok(timetable.services.length > 0, "no services in the timetable");
  for (const service of timetable.services) {
    assert.ok(service.departures.length > 0, `${service.from} has no departure times`);
    for (const time of service.departures) {
      assert.match(time, /^\d{2}:\d{2}$/, `"${time}" is not a time`);
    }
    assert.notEqual(service.from, service.to, "a service cannot depart to where it already is");
  }

  // Times go stale. The edition must say which period they cover.
  assert.ok(html.includes(timetable.validTo), "the timetable does not state its validity");
  assert.ok(html.includes(timetable.source), "the timetable does not credit its source");
});

test("the edition is numbered by year and month or week", async () => {
  const html = await readFile(new URL("../dist/edition.html", import.meta.url), "utf8");
  const edition = currentEdition();
  const { editionLabel, isMonthly } = await import("../src/lib/editions.mjs");
  assert.ok(html.includes(editionLabel(edition)), "no edition label on the page");
  if (isMonthly(edition)) {
    assert.match(html, /Coota 26:09/);
  } else {
    const [year, week] = edition.week.split("-w");
    assert.ok(html.includes(`Week ${week}`), "no week number on the page");
    assert.ok(html.includes(`Edition ${year.slice(2)}:${week}`), "no YY:WK edition number");
  }
});

test("advertisements are booked per edition, at a known size, one to a page", async () => {
  for (const edition of loadEditions()) {
    const ads = editionAds(edition);
    for (const ad of ads) {
      assert.ok(AD_SIZES.has(ad.size), `${ad.advertiser}: unknown size "${ad.size}"`);
      assert.ok(ad.image, `${ad.advertiser}: no artwork`);
      assert.ok(ad.alt || ad.advertiser, `${ad.advertiser}: nothing for a screen reader to say`);
    }

    // One per page means at most one attached to any single section, and the
    // full-page ones take their own sheet.
    const bySection = new Map();
    for (const ad of ads.filter((entry) => entry.size !== "full")) {
      const count = (bySection.get(ad.after) || 0) + 1;
      assert.ok(count <= 1, `two advertisements are attached to ${ad.after}`);
      bySection.set(ad.after, count);
    }
  }
});

test("the classifieds and family notices are offered to contributors", async () => {
  const offered = SECTIONS.filter((section) => !section.automatic).map((section) => section.id);
  assert.ok(offered.includes("classifieds"), "no classifieds section");
  assert.ok(offered.includes("bdm"), "no births, deaths and marriages section");

  const html = await readFile(new URL("../dist/submit.html", import.meta.url), "utf8");
  assert.ok(html.includes("Classifieds"), "classifieds is not on the submit form");
  assert.ok(html.includes("Births, Deaths and Marriages"), "family notices are not on the form");
});

test("every photograph in the bank has a caption, a credit and a file", async () => {
  const bank = JSON.parse(
    await readFile(new URL("../data/photo-bank.json", import.meta.url), "utf8")
  );
  for (const photo of bank) {
    assert.ok(photo.caption, `${photo.slug}: no caption`);
    assert.ok(photo.credit, `${photo.slug}: no credit`);
    assert.ok(photo.alt, `${photo.slug}: nothing for a screen reader to say`);
    await access(new URL(`../dist${photo.url}`, import.meta.url));
  }
});

test("a section that says it has content actually renders it", async () => {
  // A refactor once removed the video embed while leaving its heading, and the
  // page looked right. Check the content, not the title.
  const html = await readFile(new URL("../dist/edition.html", import.meta.url), "utf8");
  const edition = currentEdition();

  if (edition?.video) {
    assert.ok(html.includes("Video of the Month"), "no video heading");
    assert.match(html, /youtube-nocookie\.com\/embed\/[A-Za-z0-9_-]{11}/, "heading with no embed");
  }
  for (const section of editionSections(edition)) {
    if (section.auto?.type === "weather") {
      assert.ok(html.includes("Forecast from"), "weather heading with no table");
    }
    if (section.auto?.type === "tide-table") {
      assert.ok(html.includes("tide-day-card"), "tide heading with no tides");
    }
  }
});

test("no editor's note is left where the town can read it", async () => {
  // Forty-one listings shipped with "(Add more details here)." on the end of
  // their description — a note to ourselves, rendered on the public page. The
  // card blurbs were clean, so it only showed on the individual listing pages
  // and nobody spotted it.
  const notes = /\(add more details here\)|\blorem ipsum\b|\bplaceholder\b|\bTODO\b|\bFIXME\b|\bXXX\b/i;
  const offenders = [];
  for (const entity of loadDirectory()) {
    for (const [field, value] of Object.entries({
      description: entity.description,
      descriptionShort: entity.descriptionShort,
      notes_seasonal: entity.notes_seasonal,
    })) {
      if (typeof value === "string" && notes.test(value)) {
        offenders.push(`${entity.slug} [${field}]: ${value.slice(0, 80)}`);
      }
    }
  }
  assert.deepEqual(offenders, [], `unfinished text on public listing pages:\n${offenders.join("\n")}`);
});

test("the honeypot is not something a password manager will fill in", async () => {
  // It was called "website", sat beside a real website_url field, and the real
  // field's label pointed at the honeypot's id. Autofill filled the trap, the
  // Worker discarded the submission as a bot, and the page said "Check your
  // email for a code" — a false success with nothing sent and nothing written.
  const tempting = /^(website|url|homepage|company|address|name|email|phone|first|last)/i;
  for (const page of ["add-listing.html", "claim.html", "contact.html", "submit-event.html", "takedown.html"]) {
    const html = await readFile(new URL(`../dist/${page}`, import.meta.url), "utf8");
    const trap = html.match(/<div class="field visually-hidden"[\s\S]*?<input[^>]*name="([^"]+)"[^>]*>/);
    assert.ok(trap, `${page} has no honeypot`);
    assert.ok(
      !tempting.test(trap[1]),
      `${page}: the honeypot is named "${trap[1]}", which autofill will recognise`
    );

    // Every label must name a field that exists, or it labels nothing and may
    // focus something hidden.
    const ids = new Set([...html.matchAll(/<(?:input|select|textarea)[^>]*\sid="([^"]+)"/g)].map((m) => m[1]));
    for (const [, target] of html.matchAll(/<label[^>]*\sfor="([^"]+)"/g)) {
      assert.ok(ids.has(target), `${page}: <label for="${target}"> matches no field`);
    }
  }
});

test("the radio programme is 3MGB's, attributed and printed as they published it", async () => {
  const html = await readFile(new URL("../dist/edition.html", import.meta.url), "utf8");
  const program = JSON.parse(
    await readFile(new URL("../data/radio-program.json", import.meta.url), "utf8")
  );

  // Every local show they print, present on the page.
  const shows = program.days.flatMap((day) => day.shows);
  assert.ok(shows.length > 15, "the grid looks truncated");
  for (const show of shows) {
    assert.ok(html.includes(escapeEntities(show.title)), `missing "${show.title}"`);
    if (show.presenter) {
      assert.ok(html.includes(escapeEntities(show.presenter)), `missing ${show.presenter}`);
    }
  }

  // Whether a show is postponed is Colin's call — the published guide still
  // says July 2026 and July has been and gone, so the three it names are shown
  // as running. What must hold is that a postponement in the data reaches the
  // page: a show quietly listed as on when the data says otherwise would put a
  // listener in front of a radio at seven on a Saturday for nothing.
  for (const show of shows.filter((s) => s.postponed)) {
    assert.ok(
      html.includes(escapeEntities(show.postponed)),
      `${show.title} is marked postponed in the data but the page does not say so`
    );
  }
  for (const show of shows.filter((s) => s.note)) {
    assert.ok(html.includes(escapeEntities(show.note)), `${show.title} loses its note`);
  }

  // Attribution: their guide, their version, their frequencies, their station.
  assert.ok(html.includes(program.source), "the programme version is not credited");
  assert.ok(html.includes(program.sourceUrl), "3MGB's programme page is not linked");
  assert.ok(html.includes(program.caution), "the volunteers-and-may-change note is missing");
  for (const frequency of program.frequencies) {
    assert.ok(html.includes(frequency.mhz), `${frequency.mhz} is not shown`);
  }
  assert.ok(
    /3MGB's programme, not ours/.test(html),
    "the page does not say whose programme this is"
  );

  // It is a standing file, like the timetable — never regenerated per week.
  const weekly = await readFile(new URL("../tools/refresh-weekly.mjs", import.meta.url), "utf8");
  assert.ok(
    !weekly.includes("radio-program"),
    "the weekly refresh is rewriting 3MGB's programme; it is theirs to change, not ours"
  );
});

test("pages that need a query parameter read it at runtime, not at build time", async () => {
  // This is a static build, so Astro.url is the URL at build time and has no
  // query string. Reading it in the frontmatter shipped an empty value on every
  // copy of the page: /verify.html?id=… posted no id at all, and the server
  // blamed the code the person had just typed correctly.
  for (const page of ["verify.astro", "claim.astro", "submit-event.astro"]) {
    const source = await readFile(new URL(`../src/pages/${page}`, import.meta.url), "utf8");
    assert.ok(
      !/Astro\.url\.searchParams/.test(source),
      `${page} reads a query parameter at build time, where there is never one`
    );
    assert.match(
      source,
      /new URLSearchParams\(location\.search\)/,
      `${page} never reads its query parameter at runtime either`
    );
  }

  // And the built page must carry the field for the script to fill.
  const verify = await readFile(new URL("../dist/verify.html", import.meta.url), "utf8");
  assert.match(verify, /name="id"/, "verify.html has no id field to populate");
});

test("a claimed listing stops offering to be claimed", async () => {
  const { canClaim } = await import("../src/lib/directory-model.mjs");
  const base = { entityType: "business", status: "published" };
  assert.equal(canClaim({ ...base, verification: {} }), true, "an unclaimed listing should be claimable");
  assert.equal(
    canClaim({ ...base, verification: { email: { verifiedAt: "2026-08-31" } } }),
    false,
    "a listing whose owner has proved their address still offers Claim"
  );
});

test("neither form offers a type the server will refuse", async () => {
  // government and school are in FORM_ENTITY_TYPES but handleListingSubmit
  // rejects official types, so offering them produced a refusal after somebody
  // had filled the whole form in.
  const { ENTITY_TYPES } = await import("../src/lib/directory-model.mjs");
  const official = Object.entries(ENTITY_TYPES)
    .filter(([, info]) => info.official)
    .map(([id]) => id);
  assert.ok(official.length > 0, "expected some official types");

  for (const page of ["add-listing.html", "manage.html"]) {
    const html = await readFile(new URL(`../dist/${page}`, import.meta.url), "utf8");
    const offered = [...html.matchAll(/<option value="([a-z-]+)"/g)].map((m) => m[1]);
    for (const id of official) {
      assert.ok(!offered.includes(id), `${page} offers "${id}", which the server refuses`);
    }
    assert.ok(offered.includes("business"), `${page} does not offer Business`);
  }

  // And the owner must be able to change it at all.
  const manage = await readFile(new URL("../dist/manage.html", import.meta.url), "utf8");
  assert.match(manage, /name="entityType"/, "the manage form cannot change what a listing is");
});

test("the automatic sections are normalised like the pieces are", async () => {
  // The calendar feed sends curly apostrophes; the first scheduled refresh
  // after the plain-punctuation guard failed on "Senior Women\u2019s Exercise
  // Class". Whatever the weekly file holds, the page prints it plain.
  const { plainEdition } = await import("../src/lib/editions.mjs");
  const weekly = plainEdition({
    events: [{ title: "Senior Women\u2019s Exercise Class", location: "MIVA \u2014 hall" }],
    trail: { name: "Betka \u2013 Quarry", url: "https://example.com/a\u2019b" },
  });
  assert.equal(weekly.events[0].title, "Senior Women's Exercise Class");
  assert.equal(weekly.events[0].location, "MIVA - hall");
  assert.equal(weekly.trail.name, "Betka - Quarry");
  assert.equal(weekly.trail.url, "https://example.com/a\u2019b", "a url is not prose");
});

test("the README states the version the site was actually built at", async () => {
  // Written by hand, this drifted six releases behind, which is worse than
  // saying nothing: a reader trusts a number that is there. It is stamped by
  // tools/update-version.mjs now, and this fails if someone edits it back.
  const readme = await readFile(new URL("../README.md", import.meta.url), "utf8");
  const manifest = JSON.parse(
    await readFile(new URL("../data/site-version.json", import.meta.url), "utf8")
  );

  const block = /<!-- version -->\n(.*)\n<!-- \/version -->/.exec(readme);
  assert.ok(block, "no version block at the top of the README");
  assert.match(
    block[1],
    new RegExp(`\\*\\*${manifest.version}\\*\\*`),
    `the README says "${block[1]}" but the site was built at ${manifest.version}`
  );

  // The date has to be a real one, and the day the manifest records.
  const [, day, month, year] = /built (\d{1,2}) (\w+) (\d{4})\./.exec(block[1]) || [];
  assert.ok(day, `no readable build date in "${block[1]}"`);
  const stated = new Date(`${day} ${month} ${year} 12:00:00 GMT+1000`);
  assert.ok(!Number.isNaN(stated.valueOf()), `"${day} ${month} ${year}" is not a date`);
  assert.equal(
    stated.toISOString().slice(0, 10),
    manifest.generatedAt.slice(0, 10),
    "the README's build date is not the manifest's"
  );

  assert.ok(
    readme.includes(`badge/version-${manifest.version}-`),
    "the version badge is not the built version"
  );
});

test("what's new in the directory reports real changes, not renames as deaths", async () => {
  const record = JSON.parse(
    await readFile(new URL("../data/directory-changes.json", import.meta.url), "utf8")
  );
  const html = await readFile(new URL("../dist/directory-changes.html", import.meta.url), "utf8");
  const directory = loadDirectory();
  const slugs = new Set(directory.map((entity) => entity.slug));

  assert.ok(record.entries.length > 0, "no directory history was recorded");
  assert.equal(record.listings, directory.length, "the record's listing count is not the directory's");

  for (const entry of record.entries) {
    // A slug cannot be added and removed in the same breath: that is a rename,
    // and reporting it as a removal tells readers a group folded when it did not.
    const added = new Set(entry.added.map((item) => item.slug));
    for (const item of entry.removed) {
      assert.ok(!added.has(item.slug), `${item.slug} is both added and removed on ${entry.date}`);
    }
    for (const item of entry.renamed || []) {
      assert.notEqual(item.from, item.to, "a rename that renames nothing");
      assert.ok(item.name, `${item.to} was renamed to nothing`);
    }
    // Every listing named as added or changed must still be reachable, or the
    // page offers a link to a 404.
    for (const item of [...entry.added, ...entry.changed]) {
      if (!slugs.has(item.slug)) continue;
      assert.ok(
        html.includes(`/listing/${item.slug}.html`),
        `${item.slug} is in the record but not linked on the page`
      );
    }
  }

  // The page has to state where the record begins, or "79 added" means nothing.
  assert.ok(record.baseline?.date, "the record does not say when it starts");
  assert.match(html, /listings now/, "the page does not state the current count");
});

test("what an enrichment row sets actually reaches the listing", async () => {
  // associationToEntity copies enrichment field by field, so a field nobody
  // remembered to add is accepted and silently dropped. Four listings went live
  // with opening hours and without the notes that qualified them, because
  // notes_seasonal was one of the ones nobody had added.
  const { loadDirectory } = await import("../src/lib/directory.mjs");
  const enrichment = JSON.parse(
    await readFile(new URL("../data/directory-enrichment.json", import.meta.url), "utf8")
  );
  const directory = loadDirectory();
  const bySlug = new Map(directory.map((entity) => [entity.slug, entity]));

  // Fields the listing page renders. Add to this list when the page learns to
  // show something new, and this test will say whether it arrives.
  const CARRIED = ["notes_seasonal", "meetingTimes", "trading", "menu", "video", "accessibility", "phone", "email"];
  let checked = 0;

  for (const [number, row] of Object.entries(enrichment)) {
    const entity = bySlug.get(row.slug) || directory.find((e) => e.registration?.number === number);
    if (!entity) continue;
    for (const field of CARRIED) {
      if (row[field] === undefined || row[field] === null) continue;
      checked += 1;
      assert.deepEqual(
        entity[field],
        row[field],
        `${number} (${entity.slug}) sets ${field} in enrichment, but the listing does not carry it`
      );
    }
    if (row.openingHours?.length) {
      checked += 1;
      assert.deepEqual(entity.openingHours, row.openingHours, `${entity.slug} loses its opening hours`);
    }
  }

  // A test that checks nothing passes for the wrong reason.
  assert.ok(checked > 5, `only ${checked} enrichment fields were checked`);
});

test("every story has its own page, linked from the issue, with Previous and Next", async () => {
  // [26.09.001] 25/09/2026 AEST. The whole issue stays one page for print and
  // the PDF; each piece also gets a page a phone can read and a link can share.
  const { storiesInOrder, storyPath } = await import("../src/lib/editions.mjs");
  // A month that has just opened has nothing in it yet, so check the live issue
  // once it has stories, and the latest closed month until then.
  const live = currentEdition();
  const edition = storiesInOrder(live).length
    ? live
    : loadEditions()
        .filter((entry) => entry.status === "frozen" && storiesInOrder(entry).length)
        .sort((a, b) => b.week.localeCompare(a.week))[0];
  const issuePath = edition === live ? "/edition.html" : `/edition/${edition.week}.html`;
  const issue = await readFile(new URL(`../dist${issuePath}`, import.meta.url), "utf8");
  const stories = storiesInOrder(edition);
  assert.ok(stories.length > 0, "no stories to give pages to");

  for (const [index, { article }] of stories.entries()) {
    const path = storyPath(edition, article);
    assert.ok(issue.includes(`href="${path}"`), `the issue does not link to ${path}`);
    const page = await readFile(new URL(`../dist${path}`, import.meta.url), "utf8");
    assert.ok(page.includes(escapeEntities(article.title)), `${path} is missing its headline`);
    assert.ok(page.includes(`href="${issuePath}#contents"`), `${path} has no way back to the contents`);
    const next = stories[index + 1]?.article;
    if (next) assert.ok(page.includes(`href="${storyPath(edition, next)}"`), `${path} does not lead on to the next story`);
  }

  // The live issue opens with its contents, not with a page of furniture.
  assert.ok(issue.indexOf('id="contents"') < issue.indexOf('class="edition-article'), "the contents comes after the stories");
});

test("Fably Photography and alrafay are hidden, and the two service stations use Colin's wording", async () => {
  const services = await readFile(new URL("../dist/services.html", import.meta.url), "utf8");
  const directory = await readFile(new URL("../dist/directory.html", import.meta.url), "utf8");
  assert.doesNotMatch(services, /Fably Photography/, "Fably is still on Services");
  assert.doesNotMatch(directory, /Fably Photography/, "Fably is still in the directory");
  assert.doesNotMatch(services, />alrafay</, "alrafay is still on Services");
  assert.doesNotMatch(directory, />alrafay</, "alrafay is still in the directory");

  for (const slug of ["fably-photography", "alrafay"]) {
    const kept = await readFile(new URL(`../data/directory/${slug}.json`, import.meta.url), "utf8");
    const record = JSON.parse(kept);
    assert.equal(record.status, "hidden");
    assert.match(record.hiddenReason || "", /not a local business/i);

    try {
      await access(new URL(`../dist/listing/${slug}.html`, import.meta.url));
      assert.fail(`${slug} still has a public listing page`);
    } catch (error) {
      assert.equal(error.code, "ENOENT");
    }
  }

  const caltex = await readFile(new URL("../dist/listing/ampol-mallacoota.html", import.meta.url), "utf8");
  assert.ok(caltex.includes("Caltex Mallacoota"));
  assert.ok(caltex.includes("Independent Caltex-branded service station"));
  assert.ok(caltex.includes("closed for a few years"));
  assert.doesNotMatch(caltex, /Ampol \(still often signed Caltex\)/);

  const bp = await readFile(new URL("../dist/listing/bp-mallacoota.html", import.meta.url), "utf8");
  assert.ok(bp.includes("Independent service station in BP colours"));
});

test("business offer is discoverable with exactly the approved print PDFs", async () => {
  const read = (file) => readFile(new URL(`../dist/${file}`, import.meta.url), "utf8");
  const html = await read("business.html");
  assert.match(html, /rel="canonical" href="https:\/\/lovemallacoota\.au\/business\.html"/);
  assert.match(html, /name="robots" content="index, follow/);
  assert.match(html, /no upfront development fee/i);
  assert.match(html, /monthly traffic reports/i);
  assert.match(await read("sitemap.xml"), /<loc>https:\/\/lovemallacoota\.au\/business\.html<\/loc>/);
  assert.match(await read("llms.txt"), /https:\/\/lovemallacoota\.au\/business\.html/);
  assert.match(await read("directory.html"), /href="\/business\.html"/);
  for (const audience of ["general", "accommodation"]) {
    const name = `love-mallacoota-${audience}-A4.pdf`;
    assert.ok(html.includes(`href="/pdf/${name}"`));
    assert.ok((await read("llms.txt")).includes(`https://lovemallacoota.au/pdf/${name}`));
    const published = await readFile(new URL(`../dist/pdf/${name}`, import.meta.url));
    const original = await readFile(new URL(`../docs/marketing/business-booklets/${name}`, import.meta.url));
    assert.deepEqual(published, original);
  }
  await assert.rejects(access(new URL("../dist/docs/marketing/business-booklets/outreach-email.md", import.meta.url)));
});
