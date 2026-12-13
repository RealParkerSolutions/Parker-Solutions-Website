// Cloudflare Pages Function: receives the site's forms and creates/updates the contact in GoHighLevel.
// Needs two environment variables set in Cloudflare (Settings -> Variables and Secrets):
//   GHL_TOKEN2       (secret)  "Website forms" Private Integration Token (contacts read/write only)
//   GHL_LOCATION_ID  (text)    The sub-account's location ID
const GHL = "https://services.leadconnectorhq.com";

const FORMS = {
  audit: { tags: ["website lead", "free audit request"], label: "Free lead-leak audit request" },
  "parker-tool": { tags: ["website lead", "parker tool interest"], label: "Parker Tool interest" },
};

function clean(v, max = 200) {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function respond(request, ok, message, status = 200) {
  const wantsJson = (request.headers.get("accept") || "").includes("application/json");
  if (wantsJson) {
    return new Response(JSON.stringify({ ok, message }), {
      status,
      headers: { "content-type": "application/json" },
    });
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

  if (!firstName || (!phone && !email)) {
    return respond(request, false, "Please add your first name and a phone number.", 422);
  }
  if (!token || !env.GHL_LOCATION_ID) {
    return respond(request, false, "The form isn't connected yet. Please call us instead.", 503);
  }

  const headers = {
    Authorization: `Bearer ${token}`,
    Version: "2021-07-28",
    "Content-Type": "application/json",
    Accept: "application/json",
  };

  const tags = [...FORMS[type].tags];
  if (smsConsent) tags.push("sms opt-in");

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

  const res = await fetch(`${GHL}/contacts/upsert`, { method: "POST", headers, body: JSON.stringify(body) });
  if (!res.ok) {
    console.log("GHL upsert failed", res.status, await res.text());
    return respond(request, false, "Something went wrong. Please call us instead.", 502);
  }
  const data = await res.json();
  const contactId = data?.contact?.id;

  if (contactId) {
    const lines = [
      `Website form: ${FORMS[type].label}`,
      business && `Business: ${business}`,
      website && `Current website: ${website}`,
      platform && `Booking platform: ${platform}`,
      `SMS consent: ${smsConsent ? "Yes (checked box on website)" : "No"}`,
      `Page: ${request.headers.get("referer") || "unknown"}`,
      `Submitted: ${new Date().toISOString()}`,
    ].filter(Boolean);
    await fetch(`${GHL}/contacts/${contactId}/notes`, {
      method: "POST",
      headers,
      body: JSON.stringify({ body: lines.join("\n") }),
    }).catch(() => {});
  }

  return respond(request, true, "Thanks! We'll reach out shortly.");
}
