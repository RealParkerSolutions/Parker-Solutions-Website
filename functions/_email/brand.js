// Parker Solutions email brand kit, taken from tabariparker.com.
export const BRAND = {
  name: "Parker Solutions",
  legalName: "Tabari Parker, doing business as Parker Solutions",
  navy: "#0A1A33",
  sky: "#22B5EC",
  blue: "#0B6FAE",
  ink: "#0F172A",
  body: "#334155",
  muted: "#64748B",
  bg: "#1B3A66",       // outer email background (lighter than the navy header)
  footText: "#B9C7DB", // footer text on the dark background
  font: "Poppins, 'Segoe UI', Helvetica, Arial, sans-serif",
  logo: "https://tabariparker.com/assets/logo-mark.png",
  site: "https://tabariparker.com",
  address: "2721 Cesar Chavez Blvd, Ste 110, Fresno, CA 93721",
  phone: "(559) 354-1094",
  voice: [
    "Plain, warm and direct. Short sentences. Sounds like a local Fresno business owner, not a marketing agency.",
    "Specific over hype: name the problem, the fix and the next step. No buzzwords, no exclamation-mark stacking, no emoji.",
    "Tagline: Structure that converts. Systems that run. Clarity that stays.",
    "Main offer: a free 15-minute lead-leak audit. Services: lead capture and follow-up, AI setup and training, paid ads, websites, Parker Tool for barbershops and salons.",
  ],
};

const esc = (s = "") => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// Only a small, safe set of tags is allowed in AI-written body HTML.
export function cleanBody(html = "") {
  let h = String(html);
  h = h.replace(/<(script|style|iframe|object|embed|form|input|img)[\s\S]*?(<\/\1>|\/?>)/gi, "");
  h = h.replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  h = h.replace(/<(?!\/?(p|strong|em|b|i|ul|ol|li|a|br|h2|h3)\b)[^>]*>/gi, "");
  h = h.replace(/<a\s+[^>]*href\s*=\s*"((?:https?:|mailto:|tel:)[^"]*)"[^>]*>/gi,
    (_, u) => `<a href="${u}" style="color:${BRAND.blue};font-weight:600;text-decoration:underline">`);
  h = h.replace(/<p>/gi, `<p style="margin:0 0 16px;font-size:16px;line-height:1.65;color:${BRAND.body}">`);
  h = h.replace(/<h2>/gi, `<h2 style="margin:24px 0 12px;font-size:20px;line-height:1.3;color:${BRAND.ink}">`);
  h = h.replace(/<h3>/gi, `<h3 style="margin:20px 0 8px;font-size:17px;line-height:1.35;color:${BRAND.ink}">`);
  h = h.replace(/<(ul|ol)>/gi, `<$1 style="margin:0 0 16px;padding-left:22px;color:${BRAND.body};font-size:16px;line-height:1.65">`);
  h = h.replace(/<li>/gi, `<li style="margin:0 0 6px">`);
  return h;
}

export function renderEmail({ subject, preheader = "", bodyHtml, cta }) {
  const button = cta && cta.url
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 8px"><tr><td style="background:${BRAND.sky};border-radius:8px">
        <a href="${esc(cta.url)}" style="display:inline-block;padding:14px 26px;font-family:${BRAND.font};font-size:16px;font-weight:600;color:${BRAND.navy};text-decoration:none">${esc(cta.label || "Learn more")}</a>
       </td></tr></table>`
    : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:${BRAND.bg}" bgcolor="${BRAND.bg}">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.bg}"><tr><td align="center" style="padding:24px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;font-family:${BRAND.font}">
    <tr><td style="background:${BRAND.navy};border-radius:14px 14px 0 0;padding:22px 28px">
      <a href="${BRAND.site}" style="text-decoration:none;color:#fff"><img src="${BRAND.logo}" width="26" height="32" alt="" style="vertical-align:middle;border:0">
      <span style="vertical-align:middle;margin-left:10px;font-size:19px;font-weight:700;color:#fff">${BRAND.name}</span></a>
    </td></tr>
    <tr><td style="height:4px;background:${BRAND.sky};line-height:4px;font-size:0">&nbsp;</td></tr>
    <tr><td style="background:#fff;padding:32px 28px 24px;border-left:1px solid #E2E8F0;border-right:1px solid #E2E8F0">
      ${cleanBody(bodyHtml)}
      ${button}
    </td></tr>
    <tr><td style="background:#fff;padding:0 28px 28px;border-left:1px solid #E2E8F0;border-right:1px solid #E2E8F0;border-radius:0 0 14px 14px;border-bottom:1px solid #E2E8F0">
      <p style="margin:0;font-size:15px;line-height:1.6;color:${BRAND.body}">Tabari Parker<br><span style="color:${BRAND.muted}">${BRAND.name} · ${BRAND.phone}</span></p>
    </td></tr>
    <tr><td style="padding:20px 28px;font-size:12px;line-height:1.6;color:${BRAND.footText};text-align:center">
      ${BRAND.legalName}<br>${BRAND.address}<br>
      <a href="${BRAND.site}" style="color:${BRAND.footText}">tabariparker.com</a> ·
      <a href="%unsubscribe_url%" style="color:${BRAND.footText}">Unsubscribe</a>
    </td></tr>
  </table>
</td></tr></table></body></html>`;
}
