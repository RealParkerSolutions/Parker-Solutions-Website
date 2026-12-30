// Cloudflare Pages Function: receives the site's forms and creates/updates the contact in GoHighLevel.
// Needs two environment variables set in Cloudflare (Settings -> Variables and Secrets):
//   GHL_TOKEN2       (secret)  "Website forms" Private Integration Token (contacts read/write only)
//   GHL_LOCATION_ID  (text)    The sub-account's location ID
const GHL = "https://services.leadconnectorhq.com";

// Every lead gets a business tag ("parker solutions" or "cvphc") so one GHL account can
// keep both businesses apart with Smart Lists.
const FORMS = {
  audit: { tags: ["parker solutions", "website lead", "free audit request"], label: "Free lead-leak audit request", alertTag: "website lead" },
  "parker-tool": { tags: ["parker solutions", "website lead", "parker tool interest"], label: "Parker Tool interest", alertTag: "website lead" },
  cvphc: { tags: ["cvphc", "cvphc website lead", "cvphc assessment request"], label: "CVPHC - Assessment request", site: "Central Valley Plant Health Care", alertTag: "cvphc website lead" },
};
// alertTag: the tag a GHL "tag added" workflow listens for ("CVPHC - New website lead alert" and
// "Parker Solutions - New website lead alert", which emails hello@tabariparker.com).
// It is taken off and put back on every submission, after the note is written, so the alert
// fires for returning contacts too and the note is already there when the email goes out.

const PROPERTY_TYPES = {
  "home-ranchette": "Home / Ranchette",
  "orchard-grower": "Orchard / Grower",
  "commercial-hoa": "Commercial / HOA",
  "campus-public": "Campus / Public Landscape",
};

// Other sites allowed to post leads here.
const ALLOWED_ORIGINS = [
  "https://cvplanthealthcare.com",
  "https://www.cvplanthealthcare.com",
  "http://cvplanthealthcare.com",
  "http://www.cvplanthealthcare.com",
  "https://cv-plant-health-care.pages.dev",
  "https://tabariparker.com",
  "https://www.tabariparker.com",
];

function corsHeaders(request) {
  const origin = request.headers.get("origin") || "";
  return ALLOWED_ORIGINS.includes(origin) ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : {};
}

export async function onRequestOptions({ request }) {
  return new Response(null, {
    status: 204,
    headers: { ...corsHeaders(request), "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Accept", "Access-Control-Max-Age": "86400" },
  });
}

function clean(v, max = 200) {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function respond(request, ok, message, status = 200, type = "audit") {
  const wantsJson = (request.headers.get("accept") || "").includes("application/json");
  if (wantsJson) {
    return new Response(JSON.stringify({ ok, message }), {
      status,
      headers: { "content-type": "application/json", ...corsHeaders(request) },
    });
  }
  if (type === "cvphc") {
    return Response.redirect(`https://cvplanthealthcare.com/?sent=${ok ? 1 : 0}#request-assessment`, 303);
  }
  return Response.redirect(new URL(ok ? "/thanks.html" : "/#audit", request.url).toString(), 303);
}

export async function onRequestPost({ request, env }) {
  const token = env.GHL_TOKEN2 || env.GHL_TOKEN;
  let form;
  try {
    form = await request.formData();
  } catch {
    return respond(request, false, "Could not read the form.", 400);
  }

  // Honeypot: real people never fill this hidden field.
  if (clean(form.get("company_url"))) return respond(request, true, "Thanks!");

  const type = FORMS[clean(form.get("form_type"))] ? clean(form.get("form_type")) : "audit";
  const firstName = clean(form.get("first_name"), 60);
  const lastName = clean(form.get("last_name"), 60);
  const phone = clean(form.get("phone"), 30);
  const email = clean(form.get("email"), 120);
  const business = clean(form.get("business_name"), 120);
  const website = clean(form.get("website"), 200);
  const platform = clean(form.get("booking_platform"), 40);
  const smsConsent = form.get("sms_consent") ? true : false;
  const propertyType = PROPERTY_TYPES[clean(form.get("property_type"))] || "";
  const city = clean(form.get("city"), 80);
  const message = clean(form.get("message"), 1500);
  // Where the visitor came from (sent by the CVPHC site's form)
  const attribution = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"]
    .map((k) => [k, clean(form.get(k), 120)])
    .filter(([, v]) => v)
    .map(([k, v]) => `${k.replace("utm_", "")}=${v}`)
    .join(", ");
  const landingPage = clean(form.get("landing_page"), 300);
  const referrer = clean(form.get("referrer"), 300);

  if (!firstName || (!phone && !email)) {
    return respond(request, false, "Please add your first name and a phone number or email.", 422, type);
  }
  if (!token || !env.GHL_LOCATION_ID) {
    return respond(request, false, "The form isn't connected yet. Please try again later.", 503, type);
  }

  const headers = {
    Authorization: `Bearer ${token}`,
    Version: "2021-07-28",
    "Content-Type": "application/json",
    Accept: "application/json",
  };

  const alertTag = FORMS[type].alertTag;
  const tags = FORMS[type].tags.filter((t) => t !== alertTag);
  if (smsConsent) tags.push("sms opt-in");
  if (type === "cvphc" && propertyType) tags.push(`cvphc - ${propertyType.split(" /")[0].toLowerCase()}`);

  const body = {
    locationId: env.GHL_LOCATION_ID,
    firstName,
    source: `Website - ${FORMS[type].label}`,
    tags,
  };
  if (lastName) body.lastName = lastName;
  if (phone) body.phone = phone;
  if (email) body.email = email;
  if (business) body.companyName = business;
  if (website) body.website = website;
  if (city) body.city = city;

  const res = await fetch(`${GHL}/contacts/upsert`, { method: "POST", headers, body: JSON.stringify(body) });
  if (!res.ok) {
    console.log("GHL upsert failed", res.status, await res.text());
    return respond(request, false, "Something went wrong. Please try again.", 502, type);
  }
  const data = await res.json();
  const contactId = data?.contact?.id;

  if (contactId) {
    const lines = [
      `Website form: ${FORMS[type].label}`,
      FORMS[type].site && `Business line: ${FORMS[type].site}`,
      propertyType && `Property type: ${propertyType}`,
      city && `City: ${city}`,
      message && `Message: ${message}`,
      business && `Business: ${business}`,
      website && `Current website: ${website}`,
      platform && `Booking platform: ${platform}`,
      `SMS consent: ${smsConsent ? "Yes (checked box on website)" : "No - do not send marketing texts"}`,
      `Page: ${request.headers.get("referer") || "unknown"}`,
      attribution && `Campaign: ${attribution}`,
      landingPage && `Landing page: ${landingPage}`,
      referrer && `Referred by: ${referrer}`,
      `Submitted: ${new Date().toISOString()}`,
    ].filter(Boolean);
    await fetch(`${GHL}/contacts/${contactId}/notes`, {
      method: "POST",
      headers,
      body: JSON.stringify({ body: lines.join("\n") }),
    }).catch(() => {});

    if (alertTag) {
      const tagBody = JSON.stringify({ tags: [alertTag] });
      await fetch(`${GHL}/contacts/${contactId}/tags`, { method: "DELETE", headers, body: tagBody }).catch(() => {});
      const added = await fetch(`${GHL}/contacts/${contactId}/tags`, { method: "POST", headers, body: tagBody }).catch(() => null);
      if (!added || !added.ok) console.log("GHL alert tag failed", added && added.status);
    }
  }

  return respond(request, true, "Thanks! We'll reach out shortly.", 200, type);
}
