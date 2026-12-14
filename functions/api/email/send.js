// POST /api/email/send  {subject, preheader, bodyHtml, cta, to: {tag?|emails?}, test?}
// Sends the branded email through Mailgun. Recipients come from a GHL tag or a typed list.
import { renderEmail } from "../../_email/brand.js";
import { authorized } from "./draft.js";

const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function contactsByTag(env, tag) {
  const token = env.GHL_TOKEN2 || env.GHL_TOKEN;
  const out = [];
  let searchAfter;
  for (let page = 0; page < 20; page++) {
    const body = { locationId: env.GHL_LOCATION_ID, pageLimit: 100, filters: [{ field: "tags", operator: "contains", value: tag }] };
    if (searchAfter) body.searchAfter = searchAfter;
    const r = await fetch("https://services.leadconnectorhq.com/contacts/search", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, Version: "2021-07-28", "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!r.ok) throw new Error(`GHL contact search failed (${r.status})`);
    const d = await r.json();
    for (const c of d.contacts || []) {
      if (c.email && EMAIL_RE.test(c.email) && !c.dnd && !(c.dndSettings && c.dndSettings.Email && c.dndSettings.Email.status === "active")) {
        out.push({ email: c.email.toLowerCase(), first_name: c.firstName || "there" });
      }
    }
    if (!d.contacts || d.contacts.length < 100) break;
    searchAfter = d.contacts[d.contacts.length - 1].searchAfter;
  }
  return out;
}

export async function onRequestPost({ request, env }) {
  if (!authorized(request, env)) return json({ error: "Not signed in." }, 401);
  for (const k of ["MAILGUN_API_KEY", "MAILGUN_DOMAIN", "MAILGUN_FROM"]) if (!env[k]) return json({ error: `${k} is not set in Cloudflare.` }, 503);
  const p = await request.json().catch(() => ({}));
  if (!p.subject || !p.bodyHtml) return json({ error: "Draft an email first." }, 422);

  let recipients = [];
  try {
    if (p.test) {
      recipients = [{ email: String(p.test).trim().toLowerCase(), first_name: "Tabari" }];
    } else if (p.to && p.to.tag) {
      recipients = await contactsByTag(env, p.to.tag.trim());
    } else if (p.to && p.to.emails) {
      recipients = String(p.to.emails).split(/[\s,;]+/).filter((e) => EMAIL_RE.test(e)).map((e) => ({ email: e.toLowerCase(), first_name: "there" }));
    }
  } catch (e) { return json({ error: e.message }, 502); }
  recipients = [...new Map(recipients.map((r) => [r.email, r])).values()];
  if (!recipients.length) return json({ error: "No one to send to (no emails found, or all have unsubscribed)." }, 422);
  if (p.countOnly) return json({ count: recipients.length });

  const html = renderEmail(p);
  const base = (env.MAILGUN_REGION === "eu" ? "https://api.eu.mailgun.net" : "https://api.mailgun.net") + `/v3/${env.MAILGUN_DOMAIN}/messages`;
  let sent = 0;
  for (let i = 0; i < recipients.length; i += 900) {
    const batch = recipients.slice(i, i + 900);
    const f = new FormData();
    f.append("from", env.MAILGUN_FROM);
    if (env.EMAIL_REPLY_TO) f.append("h:Reply-To", env.EMAIL_REPLY_TO);
    batch.forEach((r) => f.append("to", r.email));
    f.append("recipient-variables", JSON.stringify(Object.fromEntries(batch.map((r) => [r.email, { first_name: r.first_name }]))));
    f.append("subject", p.subject.replace(/%recipient\.first_name%/g, "%recipient.first_name%"));
    f.append("html", html);
    f.append("o:tracking", "yes");
    f.append("o:tracking-opens", "yes");
    f.append("o:tracking-clicks", "htmlonly");
    f.append("o:tag", p.test ? "test" : "campaign");
    const r = await fetch(base, { method: "POST", headers: { Authorization: "Basic " + btoa("api:" + env.MAILGUN_API_KEY) }, body: f });
    if (!r.ok) return json({ error: `Mailgun refused the send (${r.status}).`, detail: (await r.text()).slice(0, 300), sent }, 502);
    sent += batch.length;
  }
  return json({ ok: true, sent });
}
