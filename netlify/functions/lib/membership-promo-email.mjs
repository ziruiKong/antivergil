function esc(value) {
  return String(value || "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

export function membershipPromoEmail(activationUrl, accountName = "there") {
  const url = String(activationUrl || "");
  if (!/^https:\/\/antivergil\.cc\/membership\/\?token=[\w-]+$/.test(url)) {
    throw new Error("Invalid membership activation URL");
  }
  const safeName = esc(String(accountName || "there").split(/\s+/)[0]);
  const safeUrl = esc(url);
  return {
    subject: "Your 7 days of Antivergil Supporter + 2,000 points",
    text: `Hi ${safeName}, your 7-day Antivergil Supporter membership and 2,000 membership points are ready. Open this link to verify your email and activate them automatically: ${url} These points can be used while the membership is active. This link expires in 20 minutes and works once. If you did not request it, you can ignore this email.`,
    html: `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f3f0;color:#242424;font-family:Arial,Helvetica,sans-serif">
<div style="display:none;max-height:0;overflow:hidden">Activate your free 7-day Antivergil Supporter membership.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f3f0">
<tr><td align="center" style="padding:44px 16px 24px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#fff;border:1px solid #deddd8;border-radius:18px">
<tr><td align="center" style="padding:30px 32px 12px"><img src="https://antivergil.cc/assets/antivergil-logo-cutout.png" width="112" alt="ANTIVERGIL" style="display:block;width:112px;height:auto;border:0"></td></tr>
<tr><td style="padding:16px 38px 8px;text-align:center">
<p style="margin:0 0 10px;color:#7a7c74;font-size:11px;letter-spacing:.12em;text-transform:uppercase">7 days on us</p>
<h1 style="margin:0;color:#181916;font-size:34px;line-height:1.12;letter-spacing:-1.1px">Welcome for the next week, ${safeName}.</h1>
</td></tr>
<tr><td style="padding:10px 38px 26px;text-align:center">
<p style="margin:0;color:#5f625b;font-size:16px;line-height:1.65">Click below to verify your email and activate your free 7-day Supporter membership with 2,000 points automatically.</p>
</td></tr>
<tr><td align="center" style="padding:0 38px 12px">
<a href="${safeUrl}" style="display:inline-block;min-width:220px;padding:15px 26px;border-radius:8px;background:#1d1e1b;color:#fff;font-size:15px;line-height:1.2;font-weight:700;text-decoration:none">Activate 7 days free</a>
</td></tr>
<tr><td align="center" style="padding:8px 38px 28px">
<p style="margin:0;color:#85877f;font-size:12px;line-height:1.55">The link expires in <strong style="color:#555850">20 minutes</strong> and can be used once.</p>
</td></tr>
<tr><td style="padding:24px 32px 30px;border-top:1px solid #ecebe6">
<p style="margin:0;color:#7b7e76;font-size:13px;line-height:1.65">If you did not request this membership, you can safely ignore this email.</p>
</td></tr>
</table>
</td></tr>
<tr><td align="center" style="padding:0 20px 40px;color:#858b90;font-size:12px;line-height:1.7">Antivergil · <a href="https://antivergil.cc" style="color:#687076;text-decoration:none">antivergil.cc</a></td></tr>
</table>
</body>
</html>`,
  };
}
