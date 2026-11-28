import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import { handleTakedownSubmit, isSpecificPageUrl } from "../src/takedown.ts";

const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const RELAY_URL = "https://ads.oze.au/relay";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** Stub both outbound calls: the Turnstile check and the relay hop. */
function stubFetch({ turnstileOk = true, relayStatus = 200 } = {}) {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    const href = typeof url === "string" ? url : url.url;
    calls.push({ href, init });
    if (href === SITEVERIFY) {
      return new Response(JSON.stringify({ success: turnstileOk }), { status: 200 });
    }
    if (href === RELAY_URL) {
      return new Response(relayStatus === 200 ? '{"ok":true}' : "no", { status: relayStatus });
    }
    throw new Error(`unexpected fetch to ${href}`);
  };
  return calls;
}

function env(overrides = {}) {
  return {
    TURNSTILE_SECRET_KEY: "0xSECRET",
    RELAY_KEY: "relay-key",
    RELAY_URL,
    ...overrides,
  };
}

function submit(fields = {}, method = "POST") {
  const body = new FormData();
  const defaults = {
    user_name: "A Visitor",
    user_email: "visitor@example.com",
    request_type: "Blur",
    page_url: "https://lovemallacoota.au/listing/example.html",
    description: "I am the person in the red jacket on the jetty.",
    in_video: "No",
    standing: "person",
    "cf-turnstile-response": "token",
  };
  for (const [key, value] of Object.entries({ ...defaults, ...fields })) {
    if (value !== null) body.append(key, value);
  }
  return method === "POST"
    ? new Request("https://lovemallacoota.au/api/takedown", { method, body })
    : new Request("https://lovemallacoota.au/api/takedown", { method });
}

async function errorOf(fields) {
  stubFetch();
  const response = await handleTakedownSubmit(submit(fields), env());
  const body = await response.json();
  return { status: response.status, error: body.error };
}

test("a domain on its own is not a specific page address", () => {
  assert.equal(isSpecificPageUrl("https://lovemallacoota.au").ok, false);
  assert.equal(isSpecificPageUrl("https://lovemallacoota.au/").ok, false);
  assert.equal(isSpecificPageUrl("lovemallacoota.au").ok, false);
  assert.equal(isSpecificPageUrl("https://lovemallacoota.au/listing/example.html").ok, true);
  assert.equal(isSpecificPageUrl("https://www.youtube.com/watch?v=abcdefghijk").ok, true);
});

test("only accepts POST", async () => {
  const response = await handleTakedownSubmit(submit({}, "GET"), env());
  assert.equal(response.status, 405);
});

test("fails closed when Turnstile is not configured", async () => {
  const response = await handleTakedownSubmit(submit(), env({ TURNSTILE_SECRET_KEY: undefined }));
  assert.equal(response.status, 503);
});

test("rejects a submission that fails the Turnstile check", async () => {
  const calls = stubFetch({ turnstileOk: false });
  const response = await handleTakedownSubmit(submit(), env());
  assert.equal(response.status, 403);
  assert.equal(calls.filter((call) => call.href === RELAY_URL).length, 0);
});

test("swallows a honeypot submission without relaying it", async () => {
  const calls = stubFetch();
  const response = await handleTakedownSubmit(
    submit({ lm_leave_blank: "http://spam.example" }),
    env()
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(calls.length, 0);
});

test("turns back a request that is missing the specifics needed to find the content", async () => {
  assert.equal((await errorOf({ user_name: null })).status, 400);
  assert.match((await errorOf({ user_name: null })).error, /name/i);
  assert.match((await errorOf({ user_email: "nope" })).error, /email/i);
  assert.match((await errorOf({ request_type: null })).error, /asking for/i);
  assert.match((await errorOf({ page_url: null })).error, /exact page address/i);
  assert.match((await errorOf({ page_url: "https://lovemallacoota.au" })).error, /not just the website name/i);
  assert.match((await errorOf({ description: null })).error, /describe/i);
  assert.match((await errorOf({ in_video: null })).error, /video/i);
  assert.match((await errorOf({ standing: null })).error, /person shown|parent or legal guardian/i);
});

test("a video request needs the video address and a timestamp", async () => {
  const base = {
    in_video: "Yes",
    video_url: "https://www.youtube.com/watch?v=abcdefghijk",
    timestamp: "2:15",
  };
  assert.match((await errorOf({ ...base, video_url: null })).error, /address of the video/i);
  assert.match((await errorOf({ ...base, video_url: "https://youtube.com" })).error, /exact address of the video/i);
  assert.match((await errorOf({ ...base, timestamp: null })).error, /time in the video/i);
  assert.match((await errorOf({ ...base, timestamp: "quarter past two" })).error, /2:15/i);
});

test("relays a valid still-photograph request with the visitor as reply-to", async () => {
  const calls = stubFetch();
  const response = await handleTakedownSubmit(submit(), env());
  assert.equal(response.status, 200);

  const relayed = calls.find((call) => call.href === RELAY_URL);
  assert.ok(relayed, "the submission was not relayed");
  assert.equal(relayed.init.headers.Authorization, "Bearer relay-key");

  const payload = JSON.parse(relayed.init.body);
  assert.equal(payload.site, "lovemallacoota");
  assert.equal(payload.replyTo, "visitor@example.com");
  assert.match(payload.subject, /Blur/);
  assert.match(payload.text, /red jacket/);
  assert.match(payload.text, /I am the person shown/);
  assert.doesNotMatch(payload.text, /Video address/);
});

test("relays a valid video request including the timestamp", async () => {
  const calls = stubFetch();
  const response = await handleTakedownSubmit(
    submit({
      in_video: "Yes",
      video_url: "https://www.youtube.com/watch?v=abcdefghijk",
      timestamp: "2:15",
      request_type: "Remove",
    }),
    env()
  );
  assert.equal(response.status, 200);
  const relayed = calls.find((call) => call.href === RELAY_URL);
  const payload = JSON.parse(relayed.init.body);
  assert.match(payload.subject, /Remove/);
  assert.match(payload.text, /2:15/);
  assert.match(payload.text, /youtube.com\/watch/);
});

test("accepts a request from a parent or legal guardian of a person under 18", async () => {
  const calls = stubFetch();
  const response = await handleTakedownSubmit(submit({ standing: "guardian" }), env());
  assert.equal(response.status, 200);
  const payload = JSON.parse(calls.find((call) => call.href === RELAY_URL).init.body);
  assert.match(payload.text, /parent or legal guardian of the person shown, who is under 18/);
});

test("turns back a business listing request that is missing the details or authority", async () => {
  const base = {
    request_type: "Business listing",
    business_name: "Example Store",
    listing_url: "https://lovemallacoota.au/listing/example.html",
    business_details: "Please remove the extra photographs.",
    business_authority: "yes",
    page_url: null,
    description: null,
    in_video: null,
    standing: null,
  };
  assert.match((await errorOf({ ...base, business_name: null })).error, /business name/i);
  assert.match((await errorOf({ ...base, listing_url: null })).error, /listing page/i);
  assert.match((await errorOf({ ...base, listing_url: "https://lovemallacoota.au" })).error, /not just the website name/i);
  assert.match((await errorOf({ ...base, business_details: null })).error, /changed/i);
  assert.match((await errorOf({ ...base, business_authority: null })).error, /authorised representative/i);
});

test("relays a valid business listing request from an authorised representative", async () => {
  const calls = stubFetch();
  const response = await handleTakedownSubmit(
    submit({
      request_type: "Business listing",
      business_name: "Example Store",
      listing_url: "https://lovemallacoota.au/listing/example.html",
      business_details: "Please remove the extra photographs.",
      business_authority: "yes",
      page_url: null,
      description: null,
      in_video: null,
      standing: null,
    }),
    env()
  );
  assert.equal(response.status, 200);
  const payload = JSON.parse(calls.find((call) => call.href === RELAY_URL).init.body);
  assert.match(payload.subject, /Business listing request: Example Store/);
  assert.match(payload.text, /Example Store/);
  assert.match(payload.text, /extra photographs/);
  assert.match(payload.text, /owner or an authorised representative/);
  assert.doesNotMatch(payload.text, /In a video/);
});

test("anyone can report a closed or retired business without the owner tick", async () => {
  const base = {
    request_type: "Business closed or retired",
    business_name: "Example Store",
    business_details: "They retired last winter.",
    listing_url: null,
    business_authority: null,
    page_url: null,
    description: null,
    in_video: null,
    standing: null,
  };
  assert.match((await errorOf({ ...base, business_name: null })).error, /business name/i);
  assert.match((await errorOf({ ...base, business_details: null })).error, /short note/i);
  assert.match((await errorOf({ ...base, listing_url: "https://lovemallacoota.au" })).error, /not just the website name/i);

  const calls = stubFetch();
  const response = await handleTakedownSubmit(submit(base), env());
  assert.equal(response.status, 200);
  const payload = JSON.parse(calls.find((call) => call.href === RELAY_URL).init.body);
  assert.match(payload.subject, /Closed or retired business: Example Store/);
  assert.match(payload.text, /retired last winter/);
  assert.doesNotMatch(payload.text, /authorised representative/);
  assert.doesNotMatch(payload.text, /Listing address/);
});

test("a closure report may include the listing address when it is known", async () => {
  const calls = stubFetch();
  const response = await handleTakedownSubmit(
    submit({
      request_type: "Business closed or retired",
      business_name: "Example Store",
      listing_url: "https://lovemallacoota.au/listing/example.html",
      business_details: "The shop has shut.",
      business_authority: null,
      page_url: null,
      description: null,
      in_video: null,
      standing: null,
    }),
    env()
  );
  assert.equal(response.status, 200);
  const payload = JSON.parse(calls.find((call) => call.href === RELAY_URL).init.body);
  assert.match(payload.text, /listing\/example\.html/);
  assert.doesNotMatch(payload.text, /authorised representative/);
});


test("anyone can ask for a free online presence check without the owner tick", async () => {
  const base = {
    request_type: "Free online presence check",
    business_name: "Example Store",
    business_website: "example-store.com.au",
    listing_url: null,
    business_details: null,
    business_authority: null,
    page_url: null,
    description: null,
    in_video: null,
    standing: null,
  };
  assert.match((await errorOf({ ...base, business_name: null })).error, /business name/i);
  assert.match((await errorOf({ ...base, business_website: "not a website" })).error, /web address/i);

  const calls = stubFetch();
  const response = await handleTakedownSubmit(submit(base), env());
  assert.equal(response.status, 200);
  const payload = JSON.parse(calls.find((call) => call.href === RELAY_URL).init.body);
  assert.match(payload.subject, /Online presence check: Example Store/);
  assert.match(payload.text, /example-store\.com\.au/);
  assert.match(payload.text, /visitor@example.com/);
  assert.doesNotMatch(payload.text, /authorised representative/);
  assert.doesNotMatch(payload.text, /Listing address/);
  assert.doesNotMatch(payload.text, /In a video/);
});

test("an online presence check can omit the website", async () => {
  const calls = stubFetch();
  const response = await handleTakedownSubmit(
    submit({
      request_type: "Free online presence check",
      business_name: "Example Store",
      business_website: null,
      business_authority: null,
      page_url: null,
      description: null,
      in_video: null,
      standing: null,
    }),
    env()
  );
  assert.equal(response.status, 200);
  const payload = JSON.parse(calls.find((call) => call.href === RELAY_URL).init.body);
  assert.match(payload.subject, /Online presence check: Example Store/);
  assert.doesNotMatch(payload.text, /Website:/);
  assert.doesNotMatch(payload.text, /authorised representative/);
});

test("reports a relay failure instead of claiming the request was sent", async () => {
  stubFetch({ relayStatus: 502 });
  const response = await handleTakedownSubmit(submit(), env());
  assert.equal(response.status, 502);
  assert.equal((await response.json()).ok, false);
});

test("fails closed when the relay key is missing", async () => {
  stubFetch();
  const response = await handleTakedownSubmit(submit(), env({ RELAY_KEY: undefined }));
  assert.equal(response.status, 503);
});
