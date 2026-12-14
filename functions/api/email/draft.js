// POST /api/email/draft  {prompt, previous?}  -> {subject, preheader, bodyHtml, cta, html}
// Writes a branded email from a prompt with Claude. Requires ADMIN_KEY and ANTHROPIC_API_KEY.
import { BRAND, renderEmail } from "../../_email/brand.js";

const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });

export function authorized(request, env) {
  if (request.headers.get("cf-access-authenticated-user-email")) return true; // Cloudflare Access
  const key = (request.headers.get("x-admin-key") || "").trim();
  const want = (env.ADMIN_KEY || "").trim();
  return Boolean(want && key && key === want);
}

export async function onRequestPost({ request, env }) {
  if (!authorized(request, env)) return json({ error: "Not signed in." }, 401);
  const { prompt = "", previous = null, render = null } = await request.json().catch(() => ({}));
  if (render) return json(Object.assign({}, render, { html: renderEmail(render) }));
  if (!env.ANTHROPIC_API_KEY) return json({ error: "ANTHROPIC_API_KEY is not set in Cloudflare." }, 503);
  if (!prompt.trim()) return json({ error: "Write what the email should say." }, 422);

  const system = `You write marketing and client emails for ${BRAND.name}, a Fresno small-business consultancy run by Tabari Parker.
Voice: ${BRAND.voice.join(" ")}
Website: ${BRAND.site} (free audit: ${BRAND.site}/#audit, services: /lead-capture, /ai-setup, /paid-ads, /parker-tool, /work). Phone ${BRAND.phone}.
Rules: 90-180 words unless asked otherwise. Never invent results, prices, dates, client names or statistics the prompt did not give. Use the placeholder %recipient.first_name% for the reader's first name (e.g. "Hi %recipient.first_name%,"). Do not add a signature or unsubscribe text; the template adds both.
Return ONLY JSON: {"subject": "...", "preheader": "...", "bodyHtml": "<p>...</p>", "cta": {"label": "...", "url": "..."} or null}. bodyHtml may use only p, strong, em, ul, ol, li, a, h2, h3, br.`;

  const messages = [];
  if (previous) {
    messages.push({ role: "user", content: "Write the email." });
    messages.push({ role: "assistant", content: JSON.stringify(previous) });
    messages.push({ role: "user", content: `Revise it: ${prompt}` });
  } else {
    messages.push({ role: "user", content: prompt });
  }

  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: env.ANTHROPIC_MODEL || "claude-sonnet-5-5", max_tokens: 1500, system, messages }),
  });
  if (!r.ok) return json({ error: `AI request failed (${r.status}).`, detail: (await r.text()).slice(0, 300) }, 502);
  const data = await r.json();
  const text = (data.content || []).map((c) => c.text || "").join("");
  const m = text.match(/\{[\s\S]*\}/);
  let email;
  try { email = JSON.parse(m ? m[0] : text); } catch { return json({ error: "The AI reply could not be read. Try again." }, 502); }
  email.html = renderEmail(email);
  return json(email);
}
