/*
# Project:     lovemallacoota.au
# File Name:   takedown.ts
# Description: Server side of the request form for photographs, videos and
#              business listings. The browser posts here instead of calling
#              an email provider directly, so the sending credentials stay
#              on the server, every submission has to clear a Turnstile
#              challenge, and a request without the specifics needed to
#              find the content is turned back.
*/

const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

const REQUEST_TYPES = ["Remove", "Blur", "Other", "Business listing", "Business closed or retired", "Free online presence check"] as const;
const IN_VIDEO = ["No", "Yes"] as const;
const PHOTO_STANDING: Record<string, string> = {
  person: "I am the person shown",
  guardian: "I am the parent or legal guardian of the person shown, who is under 18",
};

/** Field name → label used in the email body, in the order they are shown. */
const FIELDS: Array<[string, string]> = [
  ["user_name", "Name"],
  ["user_email", "Email"],
  ["request_type", "Request"],
  ["page_url", "Page address"],
  ["description", "What appears, and who is in it"],
  ["in_video", "In a video?"],
  ["video_url", "Video address"],
  ["timestamp", "Time in the video"],
  ["business_name", "Business name"],
  ["listing_url", "Listing address"],
  ["business_website", "Website"],
  ["business_details", "What would you like changed?"],
  ["notes", "Notes"],
  ["from_page", "Submitted from"],
];

const MAX_FIELD_LENGTH = 4000;
const TIMESTAMP = /^(?:\d{1,2}:)?[0-5]?\d:[0-5]\d$/;

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function escapeHTML(value: string): string {
  return value.replace(/[&<>"']/g, (character) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] as string
  );
}

export function isSpecificPageUrl(value: string): { ok: true; href: string } | { ok: false; error: string } {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, error: "Please enter a full web address, starting with https://" };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { ok: false, error: "Please enter a full web address, starting with https://" };
  }
  if (!url.hostname.includes(".")) {
    return { ok: false, error: "Please enter a full web address, starting with https://" };
  }
  // A domain on its own (https://example.com or https://example.com/) is not
  // enough to find one image among tens of thousands. A path, a query such as
  // a YouTube watch address, or a fragment is.
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const hasPath = path !== "/";
  const hasQuery = url.search.length > 1;
  const hasHash = url.hash.length > 1;
  if (!hasPath && !hasQuery && !hasHash) {
    return {
      ok: false,
      error:
        "Please give the exact page address, not just the website name. For example https://lovemallacoota.au/listing/example.html",
    };
  }
  return { ok: true, href: url.toString() };
}

async function verifyTurnstile(token: string, secret: string, ip: string | null) {
  const body = new FormData();
  body.append("secret", secret);
  body.append("response", token);
  if (ip) body.append("remoteip", ip);

  const response = await fetch(TURNSTILE_VERIFY_URL, { method: "POST", body });
  const outcome = (await response
    .json()
    .catch(() => ({ success: false, "error-codes": [`http-${response.status}`] }))) as {
    success?: boolean;
    "error-codes"?: string[];
  };
  if (outcome.success !== true) {
    console.error("turnstile rejected", JSON.stringify(outcome["error-codes"] ?? []));
  }
  return outcome.success === true;
}

export function isWebsiteUrl(value: string): { ok: true; href: string } | { ok: false; error: string } {
  const raw = value.trim();
  try {
    const url = new URL(raw.includes("://") ? raw : `https://${raw}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return { ok: false, error: "Please enter a web address for the website, or leave it blank." };
    }
    if (!url.hostname.includes(".")) {
      return { ok: false, error: "Please enter a web address for the website, or leave it blank." };
    }
    return { ok: true, href: url.toString() };
  } catch {
    return { ok: false, error: "Please enter a web address for the website, or leave it blank." };
  }
}

export async function handleTakedownSubmit(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") {
    return json({ ok: false, error: "Use POST." }, 405);
  }

  if (!env.TURNSTILE_SECRET_KEY) {
    return json({ ok: false, error: "The form is not configured yet." }, 503);
  }

  const ip = request.headers.get("CF-Connecting-IP");

  if (env.CONTACT_RATE) {
    const { success } = await env.CONTACT_RATE.limit({ key: `takedown:${ip || "unknown"}` });
    if (!success) {
      return json({ ok: false, error: "Too many submissions. Try again shortly." }, 429);
    }
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ ok: false, error: "Could not read the form." }, 400);
  }

  // Hidden field. A person never fills it in; naive bots fill in everything.
  if (String(form.get("lm_leave_blank") || "").trim() !== "") {
    console.error("honeypot tripped - submission discarded, nothing was written or sent");
    return json({ ok: true }, 200);
  }

  const token = String(form.get("cf-turnstile-response") || "");
  if (!token) {
    console.error("no turnstile token in the submission - the widget did not produce one");
    return json({ ok: false, error: "The verification box did not load. Reload the page and try again." }, 403);
  }
  if (!(await verifyTurnstile(token, env.TURNSTILE_SECRET_KEY, ip))) {
    return json({ ok: false, error: "Verification failed. Reload the page and try again." }, 403);
  }

  const values = new Map<string, string>();
  for (const [name] of FIELDS) {
    const value = String(form.get(name) || "").trim();
    if (value.length > MAX_FIELD_LENGTH) {
      return json({ ok: false, error: "One of the fields is too long. Please shorten it and try again." }, 400);
    }
    if (value) values.set(name, value);
  }

  if (!values.get("user_name")) {
    return json({ ok: false, error: "Please enter your name." }, 400);
  }

  const replyTo = values.get("user_email") || "";
  if (!replyTo) {
    return json({ ok: false, error: "Please enter your email address." }, 400);
  }
  if (!looksLikeEmail(replyTo)) {
    return json({ ok: false, error: "That email address does not look right." }, 400);
  }

  const requestType = values.get("request_type") || "";
  if (!(REQUEST_TYPES as readonly string[]).includes(requestType)) {
    return json({ ok: false, error: "Please choose what you are asking for." }, 400);
  }

  const rows: Array<readonly [string, string]> = [];
  const pushRows = () => {
    for (const [name, label] of FIELDS) {
      if (values.has(name)) rows.push([label, values.get(name) as string]);
    }
  };

  let subject = `Photo request: ${requestType}`;
  let heading = "Photograph or video request from lovemallacoota.au";

  const isClosure = requestType === "Business closed or retired";
  const isPresenceCheck = requestType === "Free online presence check";
  if (requestType === "Business listing" || isClosure || isPresenceCheck) {
    for (const name of ["page_url", "description", "in_video", "video_url", "timestamp"]) {
      values.delete(name);
    }
    if (!values.get("business_name")) {
      return json({ ok: false, error: "Please enter the business name." }, 400);
    }
    if (isPresenceCheck) {
      values.delete("listing_url");
      values.delete("business_details");
      const website = values.get("business_website") || "";
      if (website) {
        const site = isWebsiteUrl(website);
        if (!site.ok) {
          return json({ ok: false, error: site.error }, 400);
        }
        values.set("business_website", site.href);
      }
      pushRows();
      subject = `Online presence check: ${values.get("business_name")}`;
      heading = "Online presence check request from lovemallacoota.au";
    } else {
      values.delete("business_website");
      const listingUrl = values.get("listing_url") || "";
      if (!isClosure && !listingUrl) {
        return json({ ok: false, error: "Please give the exact address of the listing page." }, 400);
      }
      if (listingUrl) {
        const listing = isSpecificPageUrl(listingUrl);
        if (!listing.ok) {
          return json({ ok: false, error: "Please give the exact address of the listing page, not just the website name." }, 400);
        }
        values.set("listing_url", listing.href);
      }
      if (!values.get("business_details")) {
        return json({
          ok: false,
          error: isClosure ? "Please add a short note so we can look into it." : "Please say what you would like changed.",
        }, 400);
      }
      if (!isClosure && String(form.get("business_authority") || "").trim() !== "yes") {
        return json({
          ok: false,
          error: "Please confirm that you are the owner or an authorised representative of this business. Requests made on someone else's behalf cannot be acted on.",
        }, 400);
      }
      // For a closure the details field is a short note, not a change request.
      if (isClosure) {
        const note = values.get("business_details") as string;
        values.delete("business_details");
        pushRows();
        rows.push(["Note", note]);
        subject = `Closed or retired business: ${values.get("business_name")}`;
        heading = "Closed or retired business report from lovemallacoota.au";
      } else {
        pushRows();
        rows.push(["Confirmation", "I am the owner or an authorised representative of this business"]);
        subject = `Business listing request: ${values.get("business_name")}`;
        heading = "Business listing request from lovemallacoota.au";
      }
    }
  } else {
    for (const name of ["business_name", "listing_url", "business_website", "business_details"]) {
      values.delete(name);
    }
    const pageUrl = values.get("page_url") || "";
    if (!pageUrl) {
      return json({ ok: false, error: "Please give the exact page address where the image or video appears." }, 400);
    }
    const page = isSpecificPageUrl(pageUrl);
    if (!page.ok) {
      return json({ ok: false, error: page.error }, 400);
    }
    values.set("page_url", page.href);

    if (!values.get("description")) {
      return json({ ok: false, error: "Please describe the image or video, and the person in it, so it can be recognised." }, 400);
    }

    const inVideo = values.get("in_video") || "";
    if (!(IN_VIDEO as readonly string[]).includes(inVideo)) {
      return json({ ok: false, error: "Please say whether the content is in a video." }, 400);
    }

    if (inVideo === "Yes") {
      const videoUrl = values.get("video_url") || "";
      if (!videoUrl) {
        return json({ ok: false, error: "Please give the address of the video." }, 400);
      }
      const video = isSpecificPageUrl(videoUrl);
      if (!video.ok) {
        return json({ ok: false, error: "Please give the exact address of the video, not just the website name." }, 400);
      }
      values.set("video_url", video.href);

      const stamp = values.get("timestamp") || "";
      if (!stamp) {
        return json({ ok: false, error: "Please give the time in the video, as minutes and seconds (for example 2:15)." }, 400);
      }
      if (!TIMESTAMP.test(stamp)) {
        return json({ ok: false, error: "Please give the time in the video as minutes and seconds, for example 2:15." }, 400);
      }
    } else {
      values.delete("video_url");
      values.delete("timestamp");
    }

    const standing = String(form.get("standing") || "").trim();
    const standingLabel = PHOTO_STANDING[standing];
    if (!standingLabel) {
      return json({
        ok: false,
        error: "Please say whether you are the person shown, or the parent or legal guardian of a person under 18 who is shown.",
      }, 400);
    }
    pushRows();
    rows.push(["Confirmation", standingLabel]);
    subject = `Photo request: ${requestType} — ${values.get("page_url")}`;
  }

  const text = rows.map(([label, value]) => `${label}: ${value}`).join("\n");
  const html = `<h2>${escapeHTML(heading)}</h2><dl>${rows
    .map(([label, value]) => `<dt><strong>${escapeHTML(label)}</strong></dt><dd>${escapeHTML(value)}</dd>`)
    .join("")}</dl>`;

  if (!env.RELAY_KEY) {
    return json({ ok: false, error: "The form is not configured yet." }, 503);
  }

  try {
    const relayed = await fetch(env.RELAY_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.RELAY_KEY}`,
      },
      body: JSON.stringify({
        site: "lovemallacoota",
        subject,
        replyTo,
        text,
        html,
      }),
    });
    if (!relayed.ok) {
      console.error("relay rejected the submission", relayed.status, await relayed.text());
      return json({ ok: false, error: "Could not send your request. Please try again." }, 502);
    }
  } catch (error) {
    console.error("takedown submit failed", error);
    return json({ ok: false, error: "Could not send your request. Please try again." }, 502);
  }

  return json({ ok: true }, 200);
}
