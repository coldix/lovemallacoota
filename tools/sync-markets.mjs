/*
# Project:     lovemallacoota.au
# File Name:   sync-markets.mjs
# Description: Syncs Mallacoota and nearby regional markets from OZE Markets
#              (https://markets.oze.au/) into data/markets-nearby.json so builds
#              stay static and offline. Run when markets.oze.au adds or updates
#              markets.
#              Usage: node tools/sync-markets.mjs
*/

import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { plainPunctuation } from "../src/lib/markup.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE_URL = "https://markets.oze.au/";
const EMBED_URL = "https://markets.oze.au/embed/weekend/?town=mallacoota";
const CALENDAR_FEED_URL = "https://markets.oze.au/calendar/all.ics";
const NEARBY_MAX_DRIVE_MINUTES = 95;

const DAY_NAMES = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};

const ORDINALS = { 1: "1st", 2: "2nd", 3: "3rd", 4: "4th", 5: "5th" };
const MONTHS = [
  "",
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const LOCAL_LISTINGS = {
  "mallacoota-artisans-and-produce-market": [
    { label: "Mudbrick Hall", href: "/listing/mudbrick-hall.html" },
    {
      label: "Mallacoota Halls and Recreation Community Precinct",
      href: "/listing/mallacoota-halls-and-recreation-community-precinct-gum.html",
    },
  ],
};

function clean(value) {
  if (value === null || value === undefined) return value;
  return plainPunctuation(String(value)).replace(/\bDevelling\b/g, "Devlin").trim();
}

function decodeHtml(value) {
  return String(value || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function formatTime(hhmm) {
  const match = /^(\d{2}):(\d{2})$/.exec(String(hhmm || "").trim());
  if (!match) return null;
  const h24 = Number(match[1]);
  const m = Number(match[2]);
  if (h24 === 12 && m === 0) return "noon";
  if (h24 === 0 && m === 0) return "midnight";
  const suffix = h24 >= 12 ? "pm" : "am";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return m === 0 ? `${h12} ${suffix}` : `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

function formatHours(start, end) {
  const from = formatTime(start);
  const to = formatTime(end);
  if (from && to) return `${from} to ${to}`;
  if (from) return `from ${from}`;
  return null;
}

function formatMonthList(months) {
  if (!Array.isArray(months) || !months.length) return "";
  const names = months.map((m) => MONTHS[m]).filter(Boolean);
  if (names.length === 1) return `in ${names[0]}`;
  if (names.length > 1) {
    return `in ${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  }
  return "";
}

function formatSchedule(rule) {
  if (!rule) return "";
  if (rule.note && rule.freq === "dates" && (!rule.dates || rule.dates.length === 0)) {
    return clean(rule.note);
  }
  const day = DAY_NAMES[rule.day] || rule.day || "";
  if (rule.freq === "weekly") {
    const base = `Every ${day}`;
    return rule.note ? clean(`${base} (${rule.note})`) : base;
  }
  if (rule.freq === "monthly") {
    const nthList = (rule.nth || []).map((n) => (n === -1 ? "Last" : ORDINALS[n] || `${n}th`));
    const nthText =
      nthList.length > 1
        ? `${nthList.slice(0, -1).join(", ")} and ${nthList.at(-1)}`
        : nthList[0] || "";
    const monthsText = formatMonthList(rule.months);
    const base = `${nthText} ${day} of the month${monthsText ? `, ${monthsText}` : ""}`.trim();
    return rule.note ? clean(`${base} (${rule.note})`) : base;
  }
  if (rule.note) return clean(rule.note);
  return "See OZE Markets for dates";
}

function marketUrl(id) {
  return `https://markets.oze.au/markets/${id}/`;
}

async function fetchText(url) {
  const response = await fetch(url, {
    headers: { "User-Agent": "lovemallacoota-sync/1.0 (+https://lovemallacoota.au)" },
  });
  if (!response.ok) {
    throw new Error(`${url} returned ${response.status}`);
  }
  return response.text();
}

async function fetchMarketDetail(market) {
  const url = marketUrl(market.id);
  const html = await fetchText(url);

  const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
  let description = descMatch ? clean(decodeHtml(descMatch[1])) : "";
  const schedule = formatSchedule(market.rule);
  // OZE Markets often prefixes the meta description with "<schedule>. ".
  if (schedule && description.startsWith(`${schedule}. `)) {
    description = description.slice(schedule.length + 2).trim();
  }

  // Extract Stalls from <dt>Stalls</dt><dd>...</dd>
  const stallsMatch = html.match(/<dt>\s*Stalls\s*<\/dt>\s*<dd>([\s\S]*?)<\/dd>/i);
  const stalls = stallsMatch
    ? clean(decodeHtml(stallsMatch[1].replace(/<[^>]+>/g, " ")))
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  // Extract Event JSON-LD startDates for upcoming dates
  const ldBlocks = [
    ...html.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi),
  ];
  const upcomingDates = [];
  for (const match of ldBlocks) {
    try {
      const parsed = JSON.parse(match[1]);
      if (parsed?.["@type"] === "Event" && typeof parsed.startDate === "string") {
        upcomingDates.push(parsed.startDate.slice(0, 10));
      }
    } catch {
      // Ignore malformed blocks
    }
  }

  // Extract helpful public notes (e.g. extra holiday markets or varying listed hours)
  const noteCandidates = [];
  const mainMatch = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
  if (mainMatch) {
    const paragraphs = [...mainMatch[1].matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)].map((m) =>
      clean(decodeHtml(m[1].replace(/<[^>]+>/g, " ")))
    );
    for (const p of paragraphs) {
      if (
        /extra market|listings give different hours|usually late|date to be confirmed/i.test(p) &&
        !noteCandidates.includes(p)
      ) {
        noteCandidates.push(p);
      }
    }
  }

  return {
    id: market.id,
    name: clean(market.name),
    type: market.type || "market",
    town: clean(market.town),
    state: clean(market.state),
    venue: clean(market.venue),
    lat: market.lat,
    lng: market.lng,
    schedule,
    hours: formatHours(market.start, market.end),
    description,
    stalls,
    notes: noteCandidates.join(" "),
    verified: market.verified || null,
    url,
    localListings: LOCAL_LISTINGS[market.id] || [],
    upcomingDates: [...new Set(upcomingDates)].sort(),
  };
}

async function sync() {
  const embedHtml = await fetchText(EMBED_URL);
  const dataMatch = embedHtml.match(
    /<script\s+type="application\/json"\s+id="markets-data">([\s\S]*?)<\/script>/i
  );
  if (!dataMatch) {
    throw new Error(`Could not locate #markets-data JSON in ${EMBED_URL}`);
  }
  const allMarkets = JSON.parse(dataMatch[1]);
  if (!Array.isArray(allMarkets) || allMarkets.length === 0) {
    throw new Error("OZE Markets embed returned an empty markets list");
  }

  const localRaw = allMarkets.filter(
    (m) => String(m.town || "").trim().toLowerCase() === "mallacoota"
  );
  const mallacoota = await Promise.all(localRaw.map(fetchMarketDetail));
  mallacoota.sort((a, b) => (a.type === "event" ? 1 : 0) - (b.type === "event" ? 1 : 0));

  const nearby = allMarkets
    .filter(
      (m) =>
        String(m.town || "").trim().toLowerCase() !== "mallacoota" &&
        typeof m.drive?.minutes === "number" &&
        m.drive.minutes <= NEARBY_MAX_DRIVE_MINUTES
    )
    .sort((a, b) => a.drive.minutes - b.drive.minutes || a.name.localeCompare(b.name))
    .map((m) => ({
      id: m.id,
      name: clean(m.name),
      type: m.type || "market",
      town: clean(m.town),
      state: clean(m.state),
      region: clean(m.region),
      venue: clean(m.venue),
      schedule: formatSchedule(m.rule),
      hours: formatHours(m.start, m.end),
      driveMinutes: m.drive.minutes,
      verified: m.verified || null,
      url: marketUrl(m.id),
    }));

  const payload = {
    source: "OZE Markets",
    sourceUrl: SOURCE_URL,
    embedUrl: EMBED_URL,
    calendarFeedUrl: CALENDAR_FEED_URL,
    syncedAt: new Date().toISOString(),
    regionalTotal: allMarkets.length,
    mallacoota,
    nearby,
  };

  const out = path.join(rootDir, "data", "markets-nearby.json");
  writeFileSync(out, `${JSON.stringify(payload, null, 2)}\n`);
  console.log(
    `Synced ${mallacoota.length} Mallacoota market(s), ${nearby.length} nearby (<= ${NEARBY_MAX_DRIVE_MINUTES} min), ${allMarkets.length} total on OZE Markets.`
  );
}

await sync();
