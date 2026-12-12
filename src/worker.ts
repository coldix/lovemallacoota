import { adminUnauthorized, handleAdminApprove, handleAdminPending, handleAdminReject, isAdmin } from "./admin.ts";
import { handleCheckoutSession } from "./checkout.ts";
import { handleContactSubmit } from "./contact.ts";
import { handleTakedownSubmit } from "./takedown.ts";
import { handleEditionPdf, weekFromPath } from "./edition-pdf.ts";
import { handleListingManage, handleListingSubmit, handleListingVerify } from "./listing.ts";
import { handleArticleSubmit } from "./submit.ts";
import { handleStripeWebhook } from "./stripe-webhook.ts";

const CANONICAL_HOST = "lovemallacoota.au";

/** Clean paths that hand off to Stripe. */
const PAYMENT_PATHS: Record<string, "STRIPE_LINK_DONATE" | "STRIPE_LINK_SUBSCRIBE" | "STRIPE_LINK_ADVERTISE"> = {
  "/donate": "STRIPE_LINK_DONATE",
  "/subscribe": "STRIPE_LINK_SUBSCRIBE",
  "/advertise": "STRIPE_LINK_ADVERTISE",
};

/**
 * One-off amounts offered on the page. A named amount opens ready to pay, so
 * somebody who has just decided to give something is not handed a form to work
 * out first. The open link is for anyone who wants a figure of their own; it
 * opens at a suggested A$25 rather than at nothing.
 *
 * Each amount needs its own Stripe link, in STRIPE_LINK_DONATE_10 and so on.
 * An amount with no link configured falls back to the open link rather than
 * failing: the reader still reaches a page where they can pay, and the site
 * works before the links exist.
 */
export const DONATE_PRESETS = [10, 20, 50, 100] as const;

function donateLink(amount: string | null, env: Env): string | null {
  if (!amount) return null;
  // Digits only: Number() reads "20 " and "0x14" as twenty, and an amount that
  // was not written plainly is not one of ours.
  if (!/^[0-9]{1,4}$/.test(amount)) return null;
  const dollars = Number(amount);
  if (!(DONATE_PRESETS as readonly number[]).includes(dollars)) return null;
  const named = (env as unknown as Record<string, string | undefined>)[`STRIPE_LINK_DONATE_${dollars}`];
  return named || null;
}

const REDIRECT_HOSTS = new Set([
  "www.lovemallacoota.au",
  "lovemallacoota.com.au",
  "www.lovemallacoota.com.au",
  "lovemallacoota.com",
  "www.lovemallacoota.com",
]);

const MOVED_PATHS = new Map([
  // /index.html and / served the same page, which is duplicate content.
  ["/index.html", "/"],
  // Local of the Week is an article inside the weekly edition, not a product of
  // its own. The archive indexes every profile and keeps the anchors the old
  // page used, so /locals.html#article-… still lands on the right story: a
  // fragment is never sent to the server, and the browser carries it across a
  // redirect whose Location has none of its own.
  ["/locals.html", "/archive.html"],
  ["/locals", "/archive.html"],
  // Edna Brady asked for the Love of Mallacoota book page to come down; old
  // links redirect home rather than keep a stub Brady page.
  ["/brady.html", "/"],
  ["/brady", "/"],
  ["/eat-drink", "/food.html"],
  ["/stay", "/accom.html"],
  ["/do-see", "/activity.html"],
  ["/calendar", "/calendar.html"],
  ["/markets", "/markets.html"],
  ["/contact", "/contact.html"],
  ["/takedown", "/takedown.html"],
  ["/food", "/food.html"],
  ["/accommodation", "/accom.html"],
  ["/activities", "/activity.html"],
  ["/archive", "/archive.html"],
  ["/community", "/community.html"],
  ["/services", "/services.html"],
  ["/shop", "/shop.html"],
  ["/directory", "/directory.html"],
  ["/add-listing", "/add-listing.html"],
  ["/claim", "/claim.html"],
  ["/listing", "/directory.html"],
  // The gift shop dropped the flowers and went back to trading as Sue's Bribes.
  // The old slug was the name, so the listing moved with it.
  [
    "/listing/bribes-gift-shop-and-fresh-flowers.html",
    "/listing/sues-bribes.html",
  ],
  // The hall was listed as the Sporting Club Rooms for a few hours on a
  // misreading: the Clubrooms is the Angling Club building, and this one is the
  // Mudbrick Hall.
  [
    "/listing/mallacoota-sporting-club-rooms.html",
    "/listing/mudbrick-hall.html",
  ],
  // MallaMaurice Holiday Units no longer operate. The listing is gone; the old
  // address sends people to Stay rather than a 404.
  ["/listing/mallamaurice-holiday-units.html", "/accom.html"],
  // Fably Photography is a Sydney / Parramatta wedding photographer, not a
  // local business. The record is kept as hidden; this address goes to Services.
  ["/listing/fably-photography.html", "/services.html"],
  // alrafay is an IT consulting firm in Bolingbrook/Chicago, IL, USA - not a
  // local business. Kept on file as hidden; old address goes to Services.
  ["/listing/alrafay.html", "/services.html"],
  // Typo in the first slug, then the later renames recorded on
  // /directory-changes.html. Each old address still has a current page.
  [
    "/listing/bega-valley-garage-doos.html",
    "/listing/bega-valley-garage-doors.html",
  ],
  [
    "/listing/mallacoota-and-district-tool-library.html",
    "/listing/mallacoota-and-district-tool-library-madtl.html",
  ],
  [
    "/listing/mallacoota-and-district-business-and-tourism-association.html",
    "/listing/mallacoota-district-business-and-tourism-association-mdbta.html",
  ],
  [
    "/listing/mallacoota-and-district-university-of-the-third-age-u3a.html",
    "/listing/u3a-mallacoota.html",
  ],
  [
    "/listing/mallacoota-boardriders-club.html",
    "/listing/mallacoota-boardriders.html",
  ],
  [
    "/listing/mallacoota-halls-and-recreation-reserve-grounds-management-committee.html",
    "/listing/mallacoota-halls-and-recreation-community-precinct-gum.html",
  ],
  [
    "/listing/mallacoota-inlet-aged-care.html",
    "/listing/mallacoota-inlet-aged-care-miac.html",
  ],
  [
    "/listing/mallacoota-progress-association.html",
    "/listing/mallacoota-progress-association-mpa.html",
  ],
  [
    "/listing/the-mallacoota-wilderness-collective.html",
    "/listing/the-wilderness-collective.html",
  ],
  // Week 37 was opened for a few hours on Sunday night, then taken down. The
  // first weekly edition is archived; Coota is the live monthly.
  ["/edition/2026-w37.html", "/edition.html"],
  ["/edition/2026-w37", "/edition.html"],
  ["/category", "/"],
  ["/category/news", "/"],
  ["/category/how", "/"],
  ["/category/what", "/"],
  ["/category/where", "/"],
  ["/category/who", "/"],
  ["/category/why", "/"],
]);

function pathWithoutTrailingSlash(pathname: string): string {
  if (pathname === "/") return pathname;
  return pathname.replace(/\/+$/, "");
}

function resolveMovedPath(pathname: string): string | undefined {
  const normalized = pathWithoutTrailingSlash(pathname);
  const exact = MOVED_PATHS.get(normalized);
  if (exact) return exact;
  if (normalized.startsWith("/category/")) {
    return "/";
  }
  return undefined;
}

function redirectToCanonical(url: URL): Response {
  url.protocol = "https:";
  url.hostname = CANONICAL_HOST;
  url.port = "";
  return Response.redirect(url.toString(), 301);
}

/**
 * Everything the site actually loads, and nothing else. Each entry is here
 * because a feature needs it:
 *   Google Fonts        the typefaces
 *   Google Analytics    the tag and its beacons
 *   ads.oze.au      the house ad tag, its decisions and its artwork
 *   challenges.…        Turnstile on the contact form
 *   YouTube, Maps       the two embeds on the home page
 *   kuula.co            the weekly three-sixty view
 *   js.stripe.com       the donate form, which opens on the page rather than
 *                       on Stripe's own site; it frames itself and talks to
 *                       api.stripe.com from inside that frame
 *   cloudflareinsights  the analytics beacon Cloudflare injects at the edge,
 *                       which the policy blocked until it was named here
 *   calendar.google.com the What's On embed
 *   markets.oze.au      the OZE Markets weekend widget on Markets and What's On
 * 'unsafe-inline' for scripts is regrettable and load-bearing: the theme
 * flash-guard, the analytics config and the page-level handlers are all inline
 * script blocks. Removing it means giving every one of them a nonce, which the
 * static build cannot do without rendering each page through the Worker.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://ads.oze.au https://challenges.cloudflare.com https://static.cloudflareinsights.com https://js.stripe.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: https://ads.oze.au https://www.google-analytics.com https://*.stripe.com",
  // challenges.cloudflare.com belongs here as well as in script-src and
  // frame-src. Turnstile loads its script, builds its container, and then calls
  // home to start the challenge — and that last call was blocked, so the widget
  // died without an iframe, without a token and without an error. Every form on
  // the site failed from launch until 31 August 2026 for this reason.
  "connect-src 'self' https://challenges.cloudflare.com https://ads.oze.au https://www.google-analytics.com https://region1.google-analytics.com https://cloudflareinsights.com https://static.cloudflareinsights.com https://api.stripe.com https://merchant-ui-api.stripe.com https://r.stripe.com",
  "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://www.google.com https://calendar.google.com https://markets.oze.au https://challenges.cloudflare.com https://kuula.co https://js.stripe.com https://checkout.link.com",
  "form-action 'self'",
  "base-uri 'self'",
  "frame-ancestors 'self'",
  "object-src 'self'",
  "upgrade-insecure-requests",
].join("; ");

function applySecurityHeaders(response: Response, url?: URL): Response {
  const secured = new Response(response.body, response);
  // The preview worker and the workers.dev hostname serve the production HTML.
  // The canonical tag points home, but a crawler should not have to take that
  // on trust: anything not on the real domain is told plainly not to index.
  if (url && url.hostname !== CANONICAL_HOST) {
    secured.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  // API routes are not pages. Search Console was fetching them as if they were
  // and filing the 405s under "blocked due to other 4xx".
  if (url?.pathname.startsWith("/api/") && !secured.headers.has("X-Robots-Tag")) {
    secured.headers.set("X-Robots-Tag", "noindex");
  }
  secured.headers.set("X-Content-Type-Options", "nosniff");
  secured.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  secured.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  secured.headers.set("X-Frame-Options", "SAMEORIGIN");
  // Two years, subdomains included. No preload: that is a one-way door and
  // belongs to whoever owns the domain, not to a deploy script.
  secured.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains");
  secured.headers.set("Content-Security-Policy", CSP);
  return secured;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const movedPath = resolveMovedPath(url.pathname);

    if (movedPath) {
      url.pathname = movedPath;
    }

    if (REDIRECT_HOSTS.has(url.hostname) || movedPath) {
      return redirectToCanonical(url);
    }

    if (url.pathname === "/api/submit") {
      return applySecurityHeaders(await handleContactSubmit(request, env), url);
    }

    if (url.pathname === "/api/takedown") {
      return applySecurityHeaders(await handleTakedownSubmit(request, env), url);
    }

    // Short paths to the Stripe payment links. The URLs are vars rather than
    // code so they can be replaced without a source change, and the redirect is
    // temporary because a payment link can be regenerated.
    const payment = PAYMENT_PATHS[url.pathname];
    if (payment) {
      const target =
        (url.pathname === "/donate" ? donateLink(url.searchParams.get("amount"), env) : null) ??
        env[payment];
      if (target) return Response.redirect(target, 302);
      return applySecurityHeaders(
        new Response("That payment link is not configured yet.", { status: 503 }),
        url
      );
    }

    if (url.pathname === "/api/checkout") {
      return applySecurityHeaders(await handleCheckoutSession(request, env), url);
    }

    if (url.pathname === "/api/stripe") {
      return applySecurityHeaders(await handleStripeWebhook(request, env), url);
    }

    if (url.pathname === "/api/article") {
      return applySecurityHeaders(await handleArticleSubmit(request, env), url);
    }

    if (url.pathname === "/api/listing") {
      return applySecurityHeaders(await handleListingSubmit(request, env), url);
    }

    if (url.pathname === "/api/listing/verify") {
      return applySecurityHeaders(await handleListingVerify(request, env), url);
    }

    if (url.pathname === "/api/listing/manage") {
      return applySecurityHeaders(await handleListingManage(request, env), url);
    }

    if (url.pathname === "/api/admin/pending") {
      return applySecurityHeaders(await handleAdminPending(request, env), url);
    }

    if (url.pathname === "/api/admin/approve") {
      return applySecurityHeaders(await handleAdminApprove(request, env), url);
    }

    if (url.pathname === "/api/admin/reject") {
      return applySecurityHeaders(await handleAdminReject(request, env), url);
    }

    if (url.pathname === "/admin.html" || url.pathname === "/api/admin" || url.pathname.startsWith("/api/admin/")) {
      if (!(await isAdmin(request, env))) return applySecurityHeaders(adminUnauthorized(), url);
    }

    if (url.pathname.startsWith("/api/")) {
      return applySecurityHeaders(
        new Response(JSON.stringify({ ok: false, error: "Not found." }), {
          status: 404,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        }),
        url
      );
    }

    if (weekFromPath(url.pathname)) {
      return applySecurityHeaders(await handleEditionPdf(request, env, ctx), url);
    }

    const assetRequest = url.pathname === "/"
      ? new Request(new URL(`/index.html${url.search}`, url), request)
      : request;
    const response = await env.ASSETS.fetch(assetRequest);
    return applySecurityHeaders(response, url);
  },
} satisfies ExportedHandler<Env>;
