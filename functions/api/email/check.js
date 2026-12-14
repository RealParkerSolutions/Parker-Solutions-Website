// POST /api/email/check  -> tells the send page whether the admin key works and what is set up
import { authorized } from "./draft.js";
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store" } });
export async function onRequestPost({ request, env }) {
  if (!env.ADMIN_KEY) return json({ ok: false, error: "The site doesn't have an ADMIN_KEY yet. Add it in Cloudflare as a Secret on the Production environment, then redeploy." }, 401);
  if (!authorized(request, env)) return json({ ok: false, error: "That admin key doesn't match the ADMIN_KEY saved in Cloudflare." }, 401);
  return json({ ok: true, mailgun: Boolean(env.MAILGUN_API_KEY && env.MAILGUN_DOMAIN), writer: Boolean(env.ANTHROPIC_API_KEY), ghl: Boolean(env.GHL_TOKEN2) });
}
