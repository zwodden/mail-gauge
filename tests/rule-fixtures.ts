import { shell } from "./helpers.js";
import type { CheckOptions } from "../src/types.js";

export interface RuleFixture {
  pass: { html: string; options?: CheckOptions };
  fail: { html: string; options?: CheckOptions };
}

const okLink = `<table role="presentation"><tr><td style="color:#1a1a1a;background:#ffffff;font-size:16px;"><p>Hello from Harbor and Pine.</p><a href="https://harborpine.example/notes?utm_source=newsletter&amp;utm_medium=email&amp;utm_campaign=october">Read the roast notes</a><p>Harbor and Pine, 48 Harbor Lane, Portland, OR 97201</p><a href="https://harborpine.example/unsubscribe">Unsubscribe</a></td></tr></table>`;

const base = shell(okLink);

export const fixtures: Record<string, RuleFixture> = {
  "html-doctype": {
    pass: { html: base },
    fail: { html: base.replace("<!DOCTYPE html>", "") },
  },
  "html-lang": {
    pass: { html: base },
    fail: { html: base.replace(' lang="en"', "") },
  },
  "html-charset": {
    pass: { html: base },
    fail: { html: base.replace('<meta charset="utf-8">', "") },
  },
  "html-title": {
    pass: { html: base },
    fail: { html: base.replace("<title>Fixture</title>", "<title></title>") },
  },
  "html-viewport": {
    pass: { html: base },
    fail: { html: base.replace('<meta name="viewport" content="width=device-width, initial-scale=1">', "") },
  },
  "html-duplicate-id": {
    pass: { html: shell(`<p id="one">One</p><p id="two">Two</p>`) },
    fail: { html: shell(`<p id="dup">One</p><p id="dup">Two</p>`) },
  },
  "html-unbalanced-tags": {
    pass: { html: shell(`<table role="presentation"><tr><td>Closed</td></tr></table>`) },
    fail: { html: shell(`<table role="presentation"><tr><td>Open`) },
  },
  "html-dir": {
    pass: { html: shell(`<p dir="rtl">مرحبا بكم في هاربر</p>`) },
    fail: { html: shell(`<p>مرحبا بكم في هاربر</p>`) },
  },
  "html-form": {
    pass: { html: base },
    fail: { html: shell(`<form><input name="email"></form>`) },
  },
  "html-iframe": {
    pass: { html: base },
    fail: { html: shell(`<iframe src="https://harborpine.example/widget"></iframe>`) },
  },
  "html-video-audio": {
    pass: { html: base },
    fail: { html: shell(`<video src="https://harborpine.example/clip.mp4"></video>`) },
  },
  "html-base": {
    pass: { html: base },
    fail: { html: base.replace("<head>", `<head><base href="https://harborpine.example/">`) },
  },
  "html-meta-refresh": {
    pass: { html: base },
    fail: { html: base.replace("<head>", `<head><meta http-equiv="refresh" content="0;url=https://harborpine.example/">`) },
  },
  "html-nested-anchor": {
    pass: { html: shell(`<a href="https://harborpine.example/a">Outer</a>`) },
    fail: { html: shell(`<a href="https://harborpine.example/a">Outer <a href="https://harborpine.example/b">Inner</a></a>`) },
  },
  "html-role-note": {
    pass: { html: shell(`<p aria-hidden="true"><img src="https://cdn.harborpine.example/dot.png" alt="" width="8" height="8"></p>`) },
    fail: { html: shell(`<p aria-hidden="true">This sentence is visible but hidden from assistive technology.</p>`) },
  },
  "css-external-stylesheet": {
    pass: { html: base },
    fail: { html: base.replace("</head>", `<link rel="stylesheet" href="https://harborpine.example/email.css"></head>`) },
  },
  "css-import": {
    pass: { html: base },
    fail: { html: base.replace("<style>", `<style>@import url("https://harborpine.example/font.css");`) },
  },
  "css-unbalanced": {
    pass: { html: base },
    fail: { html: base.replace("color: #f5f5f5; } }", "color: #f5f5f5; }") },
  },
  "css-position": {
    pass: { html: base },
    fail: { html: shell(`<div style="position:absolute;top:0;">Badge</div>`) },
  },
  "css-flex-grid": {
    pass: { html: base },
    fail: { html: shell(`<div style="display:flex;">Columns</div>`) },
  },
  "css-background-image": {
    pass: { html: shell(`<td style="background:#ffffff;">No image</td>`) },
    fail: { html: shell(`<td style="background-image:url(https://cdn.harborpine.example/hero.png);">Hero</td>`) },
  },
  "css-style-in-body": {
    pass: { html: base },
    fail: { html: shell(`<style>.x{color:#111111;}</style><p>Body style</p>`) },
  },
  "outlook-mso-unbalanced": {
    pass: { html: shell(`<!--[if mso]><p>Outlook</p><![endif]-->`) },
    fail: { html: shell(`<!--[if mso]><p>Outlook</p>`) },
  },
  "outlook-vml-outside-mso": {
    pass: {
      html: base.replace("<html", `<html xmlns:v="urn:schemas-microsoft-com:vml"`).replace(
        "</body>",
        `<!--[if mso]><v:rect style="width:10px;height:10px;"></v:rect><![endif]--></body>`,
      ),
    },
    fail: { html: shell(`<v:rect style="width:10px;height:10px;"></v:rect>`) },
  },
  "outlook-vml-namespace": {
    pass: {
      html: base.replace("<html", `<html xmlns:v="urn:schemas-microsoft-com:vml"`).replace(
        "</body>",
        `<!--[if mso]><v:rect style="width:10px;height:10px;"></v:rect><![endif]--></body>`,
      ),
    },
    fail: { html: shell(`<!--[if mso]><v:rect style="width:10px;height:10px;"></v:rect><![endif]-->`) },
  },
  "outlook-div-layout": {
    pass: { html: shell(`<table role="presentation"><tr><td>Layout</td></tr></table>`) },
    fail: { html: `<!DOCTYPE html><html lang="en"><body><div style="width:600px;">Div layout</div></body></html>` },
  },
  "outlook-button-padding": {
    pass: { html: shell(`<table role="presentation"><tr><td style="padding:12px 20px;background:#1f4d3a;"><a href="https://harborpine.example/go" style="color:#ffffff;">Go</a></td></tr></table>`) },
    fail: { html: shell(`<a href="https://harborpine.example/go" style="padding:12px 20px;background:#1f4d3a;color:#ffffff;">Go</a>`) },
  },
  "outlook-border-radius": {
    pass: {
      html: shell(`<!--[if mso]><v:roundrect href="https://harborpine.example/go" style="width:160px;height:40px;"><center>Go</center></v:roundrect><![endif]--><table role="presentation"><tr><td style="background:#1f4d3a;border-radius:6px;padding:12px 20px;"><a href="https://harborpine.example/go" style="color:#ffffff;">Go</a></td></tr></table>`).replace(
        "<html",
        `<html xmlns:v="urn:schemas-microsoft-com:vml"`,
      ),
    },
    fail: {
      html: shell(`<table role="presentation"><tr><td style="background:#1f4d3a;border-radius:6px;padding:12px 20px;"><a href="https://harborpine.example/go" style="color:#ffffff;">Read the roast notes</a></td></tr></table>`),
    },
  },
  "outlook-max-width": {
    pass: {
      html: shell(`<!--[if mso]><table role="presentation" width="600"><tr><td><![endif]--><table role="presentation" style="max-width:600px;"><tr><td>Hi</td></tr></table><!--[if mso]></td></tr></table><![endif]-->`),
    },
    fail: { html: shell(`<table role="presentation" style="max-width:600px;"><tr><td>Hi</td></tr></table>`) },
  },
  "gmail-clip-size": {
    pass: { html: base },
    fail: { html: `${base}${"<!-- pad -->".repeat(12000)}` },
  },
  "gmail-clip-warning": {
    pass: { html: base },
    fail: { html: `${base}${"x".repeat(95_000)}` },
  },
  "gmail-unsupported-selector": {
    pass: { html: base.replace("</style>", `a:hover { color: #1f4d3a; } .container { width: 100%; }</style>`) },
    fail: { html: base.replace("</style>", `a[href] { color: #1f4d3a; }</style>`) },
  },
  "dark-color-scheme": {
    pass: { html: base },
    fail: { html: base.replace('<meta name="color-scheme" content="light dark">', "") },
  },
  "dark-prefers-scheme": {
    pass: { html: base },
    fail: { html: base.replace("@media (prefers-color-scheme: dark) { body { background: #111111; color: #f5f5f5; } }", "") },
  },
  "responsive-media-query": {
    pass: { html: shell(`<table role="presentation" width="100%" style="width:100%;max-width:600px;"><tr><td>Fluid hybrid</td></tr></table>`) },
    fail: { html: `<!DOCTYPE html><html lang="en"><head><title>x</title></head><body><table width="600"><tr><td>Fixed</td></tr></table></body></html>` },
  },
  "responsive-fixed-width": {
    pass: { html: shell(`<table role="presentation" width="600" style="max-width:100%;"><tr><td>Hi</td></tr></table>`) },
    fail: { html: `<!DOCTYPE html><html lang="en"><head><title>x</title></head><body><table width="600"><tr><td>Hi</td></tr></table></body></html>` },
  },
  "responsive-image-max-width": {
    pass: { html: shell(`<img src="https://cdn.harborpine.example/logo.png" width="160" height="40" alt="Harbor and Pine" style="display:block;"><img src="https://cdn.harborpine.example/hero.png" width="600" height="200" alt="Tasting box" style="display:block;max-width:100%;">`) },
    fail: { html: shell(`<img src="https://cdn.harborpine.example/hero.png" width="600" height="200" alt="Tasting box" style="display:block;">`) },
  },
  "size-base64": {
    pass: { html: shell(`<img src="https://cdn.harborpine.example/hero.png" alt="Hero" width="10" height="10">`) },
    fail: { html: shell(`<img src="data:image/png;base64,aaaa" alt="Hero" width="10" height="10">`) },
  },
  "link-empty": {
    pass: { html: shell(`<a href="https://harborpine.example/go">Go</a>`) },
    fail: { html: shell(`<a href="#">Go</a>`) },
  },
  "link-javascript": {
    pass: { html: shell(`<a href="https://harborpine.example/go">Go</a>`) },
    fail: { html: shell(`<a href="javascript:alert(1)">Go</a>`) },
  },
  "link-http": {
    pass: { html: shell(`<a href="https://harborpine.example/go">Go</a>`) },
    fail: { html: shell(`<a href="http://harborpine.example/go">Go</a>`) },
  },
  "link-relative": {
    pass: { html: shell(`<a href="https://harborpine.example/go">Go</a>`) },
    fail: { html: shell(`<a href="/go">Go</a>`) },
  },
  "link-protocol-relative": {
    pass: { html: shell(`<a href="https://harborpine.example/go">Go</a>`) },
    fail: { html: shell(`<a href="//harborpine.example/go">Go</a>`) },
  },
  "link-private-host": {
    pass: { html: shell(`<a href="https://harborpine.example/go">Go</a>`) },
    fail: { html: shell(`<a href="https://127.0.0.1/go">Go</a>`) },
  },
  "link-staging-host": {
    pass: { html: shell(`<a href="https://harborpine.example/go">Go</a>`) },
    fail: { html: shell(`<a href="https://staging.harborpine.example/go">Go</a>`) },
  },
  "link-placeholder": {
    pass: { html: shell(`<a href="https://harborpine.example/go">Go</a>`) },
    fail: { html: shell(`<a href="https://harborpine.example/TODO">Go</a>`) },
  },
  "link-text-mismatch": {
    pass: { html: shell(`<a href="https://harborpine.example/go">https://harborpine.example/go</a>`) },
    fail: { html: shell(`<a href="https://evil.example/go">https://harborpine.example/go</a>`) },
  },
  "link-pii": {
    pass: { html: shell(`<a href="https://harborpine.example/go?utm_source=newsletter">Go</a>`) },
    fail: { html: shell(`<a href="https://harborpine.example/go?email=alex@harborpine.example">Go</a>`) },
  },
  "link-mailto": {
    pass: { html: shell(`<a href="mailto:hello@harborpine.example">Email us</a>`) },
    fail: { html: shell(`<a href="mailto:not-an-address">Email us</a>`) },
  },
  "link-tel": {
    pass: { html: shell(`<a href="tel:+15035550100">Call</a>`) },
    fail: { html: shell(`<a href="tel:call-us">Call</a>`) },
  },
  "link-unsubscribe-tracked": {
    pass: { html: shell(`<a href="https://harborpine.example/unsubscribe">Unsubscribe</a>`) },
    fail: { html: shell(`<a href="https://harborpine.example/unsubscribe?utm_source=newsletter">Unsubscribe</a>`) },
  },
  "img-alt": {
    pass: { html: shell(`<img src="https://cdn.harborpine.example/logo.png" alt="Harbor and Pine" width="10" height="10">`) },
    fail: { html: shell(`<img src="https://cdn.harborpine.example/logo.png" width="10" height="10">`) },
  },
  "img-alt-filename": {
    pass: { html: shell(`<img src="https://cdn.harborpine.example/logo.png" alt="Harbor and Pine" width="10" height="10">`) },
    fail: { html: shell(`<img src="https://cdn.harborpine.example/logo.png" alt="logo.png" width="10" height="10">`) },
  },
  "img-src": {
    pass: { html: shell(`<img src="https://cdn.harborpine.example/logo.png" alt="Logo" width="10" height="10">`) },
    fail: { html: shell(`<img alt="Logo" width="10" height="10">`) },
  },
  "img-relative": {
    pass: { html: shell(`<img src="https://cdn.harborpine.example/logo.png" alt="Logo" width="10" height="10">`) },
    fail: { html: shell(`<img src="images/logo.png" alt="Logo" width="10" height="10">`) },
  },
  "img-http": {
    pass: { html: shell(`<img src="https://cdn.harborpine.example/logo.png" alt="Logo" width="10" height="10">`) },
    fail: { html: shell(`<img src="http://cdn.harborpine.example/logo.png" alt="Logo" width="10" height="10">`) },
  },
  "img-dimensions": {
    pass: { html: shell(`<img src="https://cdn.harborpine.example/logo.png" alt="Logo" width="10">`) },
    fail: { html: shell(`<img src="https://cdn.harborpine.example/logo.png" alt="Logo">`) },
  },
  "img-risky-format": {
    pass: { html: shell(`<img src="https://cdn.harborpine.example/logo.png" alt="Logo" width="10" height="10">`) },
    fail: { html: shell(`<img src="https://cdn.harborpine.example/logo.webp" alt="Logo" width="10" height="10">`) },
  },
  "img-display-block": {
    pass: { html: shell(`<img src="https://cdn.harborpine.example/logo.png" alt="Logo" width="10" height="10" style="display:block;">`) },
    fail: { html: shell(`<table role="presentation"><tr><td><img src="https://cdn.harborpine.example/logo.png" alt="Logo" width="10" height="10" style="display:inline-block;"></td></tr></table>`) },
  },
  "img-src-unencoded": {
    pass: { html: shell(`<img src="https://cdn.harborpine.example/hero%20final.png" alt="Tasting box" width="20" height="20" style="display:block;"><a href="https://harborpine.example/notes%28draft%29">Notes</a>`) },
    fail: { html: shell(`<img src="https://cdn.harborpine.example/hero (final).png" alt="Tasting box" width="20" height="20" style="display:block;">`) },
  },
  "img-protocol-relative": {
    pass: { html: shell(`<img src="https://cdn.harborpine.example/logo.png" alt="Logo" width="10" height="10">`) },
    fail: { html: shell(`<img src="//cdn.harborpine.example/logo.png" alt="Logo" width="10" height="10">`) },
  },
  "img-tracking-pixel": {
    pass: { html: shell(`<img src="https://cdn.harborpine.example/logo.png" alt="Logo" width="10" height="10">`) },
    fail: { html: shell(`<img src="https://harborpine.example/open.gif" alt="" width="1" height="1">`) },
  },
  "a11y-contrast": {
    pass: { html: shell(`<p style="color:#1a1a1a;background:#ffffff;font-size:16px;">Readable text on a light card.</p>`) },
    fail: { html: shell(`<p style="color:#bbbbbb;background:#ffffff;font-size:16px;">Faint text on a light card.</p>`) },
  },
  "a11y-presentation-table": {
    pass: { html: shell(`<table role="presentation"><tr><td>Layout</td></tr></table>`) },
    fail: { html: shell(`<table><tr><td>Layout</td></tr></table>`) },
  },
  "a11y-generic-link-text": {
    pass: { html: shell(`<a href="https://harborpine.example/notes">Read the roast notes</a>`) },
    fail: { html: shell(`<a href="https://harborpine.example/notes">Click here</a>`) },
  },
  "a11y-small-font": {
    pass: { html: shell(`<p style="font-size:14px;color:#1a1a1a;">Footer copy that is large enough to read.</p>`) },
    fail: { html: shell(`<p style="font-size:10px;color:#1a1a1a;">Footer copy that is too small to read.</p>`) },
  },
  "a11y-image-only": {
    pass: { html: shell(`<p>Harbor and Pine packed the October tasting box with two coffees and a card.</p><img src="https://cdn.harborpine.example/hero.png" alt="Tasting box" width="20" height="20">`) },
    fail: { html: shell(`<img src="https://cdn.harborpine.example/hero.png" alt="Tasting box" width="20" height="20">`) },
  },
  "a11y-reading-order": {
    pass: { html: shell(`<table role="presentation"><tr><td>First</td><td>Second</td></tr></table>`) },
    fail: { html: shell(`<div style="position:absolute;top:0;">Out of order</div>`) },
  },
  "a11y-data-table-headers": {
    pass: { html: shell(`<table role="presentation"><tr><td>Layout</td></tr></table>`) },
    fail: { html: shell(`<table><tr><td>Value</td></tr></table>`) },
  },
  "compliance-unsubscribe": {
    pass: { html: shell(`<a href="https://harborpine.example/unsubscribe">Unsubscribe</a>`), options: { preset: "marketing" } },
    fail: { html: shell(`<p>No footer link here.</p>`), options: { preset: "marketing" } },
  },
  "compliance-address": {
    pass: { html: shell(`<p>Harbor and Pine, 48 Harbor Lane, Portland, OR 97201</p>`), options: { preset: "marketing" } },
    fail: { html: shell(`<p>No postal address here.</p>`), options: { preset: "marketing" } },
  },
  "template-mixed": {
    pass: { html: shell(`<p>Hello {{lead.First Name:default=friend}}</p>`) },
    fail: { html: shell(`<p>Hello {{lead.First Name:default=friend}} *|FNAME|*</p>`) },
  },
  "template-unbalanced": {
    pass: { html: shell(`{% if lead.vip %}<p>VIP</p>{% endif %}`) },
    fail: { html: shell(`{% if lead.vip %}<p>VIP</p>`) },
  },
  "template-fallback": {
    pass: { html: shell(`<p>Hello {{lead.First Name:default=friend}}</p>`) },
    fail: { html: shell(`<p>Hello {{lead.First Name}}</p>`) },
  },
  "template-placeholder": {
    pass: { html: shell(`<p>Hello friend</p>`) },
    fail: { html: shell(`<p>Hello [FIRST NAME]</p>`) },
  },
  "template-velocity-in-html": {
    pass: { html: shell(`<p>Hello {{my.greeting}}</p>`) },
    fail: { html: shell(`<p>#if($lead.FirstName)Hello#end</p>`) },
  },
  "template-ampscript-script": {
    pass: { html: shell(`<script runat="server" language="ampscript">Write(@name)</script><p>%%=Lowercase(@name)=%%</p>`) },
    fail: { html: shell(`<script language="ampscript">Write(@name)</script>`) },
  },
  "template-unquoted": {
    pass: { html: shell(`<a href="{{my.ctaUrl}}">Go</a>`) },
    fail: { html: shell(`<a href={{my.ctaUrl}}>Go</a>`) },
  },
  "template-scenario-empty": {
    pass: { html: shell(`<p>Hello {{lead.First Name:default=friend}},</p>`), options: { scenarios: true } },
    fail: { html: shell(`<p>Hello {{lead.First Name}},</p>`), options: { scenarios: true } },
  },
  "template-scenario-escape": {
    pass: { html: shell(`<p>Hello {{lead.First Name:default=friend}}</p>`), options: { scenarios: true } },
    fail: { html: shell(`<a href="https://harborpine.example/?name={{lead.First Name:default=friend}}">Profile</a>`), options: { scenarios: true } },
  },
  "template-scenario-long": {
    pass: { html: shell(`<p style="white-space:normal;">Hello {{lead.First Name:default=friend}}</p>`), options: { scenarios: true } },
    fail: { html: shell(`<p style="white-space:nowrap;">Hello {{lead.First Name:default=friend}}</p>`), options: { scenarios: true } },
  },
  "content-preheader": {
    pass: { html: base },
    fail: { html: base.replace(/<div class="preheader"[\s\S]*?<\/div>/, "") },
  },
  "content-preheader-length": {
    pass: { html: base },
    fail: { html: base.replace("A short preview line that explains the offer in the inbox.", "Hi") },
  },
  "content-subject": {
    pass: { html: base, options: { subject: "Your October tasting box is reserved" } },
    fail: { html: base, options: { subject: "" } },
  },
  "content-lorem": {
    pass: { html: shell(`<p>Final copy about the tasting box.</p>`) },
    fail: { html: shell(`<p>Lorem ipsum dolor sit amet.</p>`) },
  },
  "content-todo": {
    pass: { html: shell(`<p>Final copy about the tasting box.</p>`) },
    fail: { html: shell(`<p>TODO write the offer.</p>`) },
  },
  "tracking-utm-missing": {
    pass: { html: shell(`<a href="https://harborpine.example/notes?utm_source=newsletter&amp;utm_medium=email&amp;utm_campaign=october">Notes</a>`), options: { preset: "marketing" } },
    fail: { html: shell(`<a href="https://harborpine.example/notes">Notes</a>`), options: { preset: "marketing" } },
  },
  "tracking-utm-inconsistent": {
    pass: { html: shell(`<a href="https://harborpine.example/a?utm_campaign=october">A</a><a href="https://harborpine.example/b?utm_campaign=october">B</a>`) },
    fail: { html: shell(`<a href="https://harborpine.example/a?utm_campaign=october">A</a><a href="https://harborpine.example/b?utm_campaign=november">B</a>`) },
  },
  "spam-phrases": {
    pass: { html: shell(`<p>Your tasting box ships Friday.</p>`) },
    fail: { html: shell(`<p>This offer is 100% free.</p>`) },
  },
  "spam-shortener": {
    pass: { html: shell(`<a href="https://harborpine.example/notes">Notes</a>`) },
    fail: { html: shell(`<a href="https://bit.ly/hp-notes">Notes</a>`) },
  },
  "spam-hidden-text": {
    pass: {
      html: base.replace(
        "A short preview line that explains the offer in the inbox.",
        `A short preview line that explains the offer in the inbox. ${"&nbsp;&zwnj;&#847;".repeat(80)}`,
      ),
    },
    fail: { html: shell(`<div style="display:none;">${"hidden keyword stuffing ".repeat(20)}</div>`) },
  },
  "spam-all-caps-subject": {
    pass: { html: base, options: { subject: "Your October tasting box" } },
    fail: { html: base, options: { subject: "YOUR OCTOBER TASTING BOX" } },
  },
  "security-script": {
    pass: { html: base },
    fail: { html: shell(`<script>alert(1)</script>`) },
  },
  "security-handler": {
    pass: { html: base },
    fail: { html: shell(`<a href="https://harborpine.example/go" onclick="steal()">Go</a>`) },
  },
  "security-secret": {
    pass: { html: shell(`<p>No credentials here.</p>`) },
    fail: { html: shell(`<p>placeholder</p>`) },
  },
  "security-form-action": {
    pass: { html: base },
    fail: { html: shell(`<form action="https://harborpine.example/collect"><p>Form</p></form>`) },
  },
  "plaintext-missing": {
    pass: { html: base, options: { text: "Hello from Harbor and Pine." } },
    fail: { html: base },
  },
  "plaintext-empty": {
    pass: { html: base, options: { text: "Hello from Harbor and Pine." } },
    fail: { html: base, options: { text: "   " } },
  },
  "plaintext-tags": {
    pass: { html: base, options: { text: "Hello from Harbor and Pine." } },
    fail: { html: base, options: { text: "<p>Hello</p>" } },
  },
  "plaintext-links": {
    pass: {
      html: shell(`<a href="https://harborpine.example/notes">Notes</a>`),
      options: { text: "Notes: https://harborpine.example/notes" },
    },
    fail: {
      html: shell(`<a href="https://harborpine.example/notes">Notes</a>`),
      options: { text: "Notes are on the website." },
    },
  },
  "plaintext-unsubscribe": {
    pass: {
      html: shell(`<a href="https://harborpine.example/unsubscribe">Unsubscribe</a>`),
      options: { text: "Unsubscribe: https://harborpine.example/unsubscribe" },
    },
    fail: {
      html: shell(`<a href="https://harborpine.example/unsubscribe">Unsubscribe</a>`),
      options: { text: "Thanks for reading." },
    },
  },
  "compat-unsupported": {
    pass: { html: shell(`<table role="presentation"><tr><td>Safe layout</td></tr></table>`) },
    fail: { html: shell(`<div style="display:flex;">Columns</div>`) },
  },
  "link-live": {
    pass: { html: shell(`<a href="https://harborpine.example/unsubscribe">Unsubscribe</a>`), options: { liveLinks: true } },
    fail: { html: shell(`<a href="https://127.0.0.1/missing">Go</a>`), options: { liveLinks: true } },
  },
  "marketo-element-id": {
    pass: { html: shell(`<div class="mktoText" id="heroText" mktoName="Hero">Hello</div>`) },
    fail: { html: shell(`<div class="mktoText">Hello</div>`) },
  },
  "marketo-container": {
    pass: { html: shell(`<table class="mktoContainer" id="main"><tr class="mktoModule" id="hero" mktoName="Hero"><td>Hi</td></tr></table>`) },
    fail: { html: shell(`<div class="mktoContainer" id="main"><p>Not a module</p></div>`) },
  },
  "marketo-module": {
    pass: { html: shell(`<table class="mktoContainer" id="main"><tr class="mktoModule" id="hero" mktoName="Hero"><td>Hi</td></tr></table>`) },
    fail: { html: shell(`<table class="mktoContainer" id="main"><tr><td><div class="mktoModule" id="hero">Hi</div></td></tr></table>`) },
  },
  "marketo-variable": {
    pass: { html: base.replace("<head>", `<head><meta class="mktoString" id="textHeader" mktoName="Text Header" default="Edit Me">`).replace("</body>", `<p>\${textHeader}</p></body>`) },
    fail: { html: base.replace("<head>", `<head><meta class="mktoList" id="textFont" mktoName="Font">`) },
  },
  "marketo-token-default": {
    pass: { html: shell(`<p>Hello {{lead.First Name:default=friend}}</p>`) },
    fail: { html: shell(`<p>Hello {{lead.First Name}}</p>`) },
  },
  "eml-from": {
    pass: { html: base, options: { kind: "eml", headers: { from: "Harbor and Pine <news@harborpine.example>" } } },
    fail: { html: base, options: { kind: "eml", headers: { from: "Harbor and Pine" } } },
  },
  "eml-reply-to": {
    pass: { html: base, options: { kind: "eml", headers: { from: "news@harborpine.example", "reply-to": "news@harborpine.example" } } },
    fail: { html: base, options: { kind: "eml", headers: { from: "news@harborpine.example", "reply-to": "not-a-mailbox" } } },
  },
  "eml-list-unsubscribe": {
    pass: { html: base, options: { kind: "eml", headers: { "list-unsubscribe": "<https://harborpine.example/unsubscribe>" } } },
    fail: { html: base, options: { kind: "eml", headers: { from: "news@harborpine.example" } } },
  },
  "eml-one-click": {
    pass: {
      html: base,
      options: {
        kind: "eml",
        headers: {
          "list-unsubscribe": "<https://harborpine.example/unsubscribe>",
          "list-unsubscribe-post": "List-Unsubscribe=One-Click",
        },
      },
    },
    fail: {
      html: base,
      options: { kind: "eml", headers: { "list-unsubscribe": "<mailto:unsubscribe@harborpine.example>" } },
    },
  },
  "dark-outlook-ogsc": {
    pass: { html: base.replace("</style>", `[data-ogsc] .card { color: #f4efe6; }</style>`) },
    fail: { html: base },
  },
  "gmail-jsonld": {
    pass: { html: shell(`<script type="application/ld+json">{"@context":"https://schema.org","@type":"EmailMessage"}</script><p>Hello from Harbor and Pine with enough live text.</p>`) },
    fail: { html: shell(`<script type="application/ld+json">{not json</script><p>Hello from Harbor and Pine with enough live text.</p>`) },
  },
  "gmail-style-size": {
    pass: { html: base },
    fail: { html: base.replace("<style>", `<style>${".x{color:#111111;}".repeat(1200)}`) },
  },
  "outlook-dpi": {
    pass: {
      html: base.replace(
        "</head>",
        `<!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]--></head>`,
      ).replace("<table", `<table width="600"`),
    },
    fail: { html: shell(`<table role="presentation" width="600"><tr><td>Hi</td></tr></table>`) },
  },
  "responsive-min-width": {
    pass: { html: shell(`<table role="presentation" style="min-width:320px;"><tr><td>Hi</td></tr></table>`) },
    fail: { html: shell(`<table role="presentation" style="min-width:640px;"><tr><td>Hi</td></tr></table>`) },
  },
  "tracking-utm-medium": {
    pass: { html: shell(`<a href="https://harborpine.example/notes?utm_medium=email">Notes</a>`) },
    fail: { html: shell(`<a href="https://harborpine.example/notes?utm_medium=social">Notes</a>`) },
  },
  "content-preheader-padding": {
    pass: { html: base.replace("A short preview line that explains the offer in the inbox.", "A short preview line that explains the offer in the inbox. &nbsp;&zwnj;") },
    fail: { html: base },
  },
  "auth-results": {
    pass: { html: base, options: { kind: "eml", headers: { "authentication-results": "mx.harborpine.example; dkim=pass; spf=pass; dmarc=pass" } } },
    fail: { html: base, options: { kind: "eml", headers: { "authentication-results": "mx.harborpine.example; dkim=fail; spf=fail; dmarc=fail" } } },
  },
  "auth-dkim": {
    pass: {
      html: base,
      options: { kind: "eml", auth: true, authSummary: { mode: "message", dkim: [{ result: "pass", aligned: true }], authenticationResults: [], notes: [] } },
    },
    fail: {
      html: base,
      options: { kind: "eml", auth: true, authSummary: { mode: "message", dkim: [{ result: "fail" }], authenticationResults: [], notes: [] } },
    },
  },
  "auth-spf": {
    pass: {
      html: base,
      options: { auth: true, senderDomain: "harborpine.example", authSummary: { mode: "dns", domain: "harborpine.example", dkim: [], spf: { result: "record" }, authenticationResults: [], notes: [] } },
    },
    fail: {
      html: base,
      options: { auth: true, senderDomain: "harborpine.example", authSummary: { mode: "dns", domain: "harborpine.example", dkim: [], spf: { result: "none" }, authenticationResults: [], notes: [] } },
    },
  },
  "auth-dmarc": {
    pass: {
      html: base,
      options: { auth: true, authSummary: { mode: "dns", dkim: [], dmarc: { result: "record", policy: "reject" }, authenticationResults: [], notes: [] } },
    },
    fail: {
      html: base,
      options: { auth: true, authSummary: { mode: "dns", dkim: [], dmarc: { result: "none" }, authenticationResults: [], notes: [] } },
    },
  },
  "auth-bimi": {
    pass: {
      html: base,
      options: { auth: true, authSummary: { mode: "dns", dkim: [], bimi: { result: "record" }, authenticationResults: [], notes: [] } },
    },
    fail: {
      html: base,
      options: { auth: true, authSummary: { mode: "dns", dkim: [], bimi: { result: "none" }, authenticationResults: [], notes: [] } },
    },
  },
  "auth-alignment": {
    pass: {
      html: base,
      options: { kind: "eml", auth: true, authSummary: { mode: "message", dkim: [{ result: "pass", aligned: true }], dmarc: { result: "pass" }, authenticationResults: [], notes: [] } },
    },
    fail: {
      html: base,
      options: { kind: "eml", auth: true, authSummary: { mode: "message", dkim: [{ result: "pass", aligned: false }], spf: { result: "fail", aligned: false }, dmarc: { result: "fail" }, authenticationResults: [], notes: [] } },
    },
  },
  "browser-overflow": {
    pass: { html: base },
    fail: { html: base, options: { browser: true, browserIssues: [{ ruleId: "browser-overflow", message: "mobile: Content is 720px wide in a 375px viewport." }] } },
  },
  "browser-overlap": {
    pass: { html: base },
    fail: { html: base, options: { browser: true, browserIssues: [{ ruleId: "browser-overlap", message: "desktop: Text overlaps." }] } },
  },
  "browser-clipped-text": {
    pass: { html: base },
    fail: { html: base, options: { browser: true, browserIssues: [{ ruleId: "browser-clipped-text", message: "mobile: Text is clipped." }] } },
  },
  "browser-tiny-text": {
    pass: { html: base },
    fail: { html: base, options: { browser: true, browserIssues: [{ ruleId: "browser-tiny-text", message: "mobile: Rendered text is 10px." }] } },
  },
  "browser-tap-target": {
    pass: { html: base },
    fail: { html: base, options: { browser: true, browserIssues: [{ ruleId: "browser-tap-target", message: "mobile: Tap target is 20×20px, below 44×44." }] } },
  },
  "browser-dark-contrast": {
    pass: { html: base },
    fail: { html: base, options: { browser: true, browserIssues: [{ ruleId: "browser-dark-contrast", message: "mobile dark mode contrast 2.10:1." }] } },
  },
  "brief-match": {
    pass: {
      html: shell(`${okLink}<p>Ships Friday, October 16, 2026. Price $48. Code TASTING48.</p>`),
      options: {
        brief: {
          dates: ["Friday, October 16, 2026"],
          prices: ["$48"],
          offerCodes: ["TASTING48"],
          links: ["https://harborpine.example/unsubscribe"],
          requiredText: ["Unsubscribe"],
          forbiddenText: ["lorem ipsum"],
        },
      },
    },
    fail: {
      html: base,
      options: { brief: { prices: ["$48"], requiredText: ["Reserve the tasting box"] } },
    },
  },
  "brief-weekday-date": {
    pass: { html: shell(`${okLink}<p>Ships Friday, October 16, 2026.</p>`), options: { now: "2026-10-01" } },
    fail: { html: shell(`${okLink}<p>Ships Friday, October 15, 2026.</p>`), options: { now: "2026-10-01" } },
  },
  "brief-expired-offer": {
    pass: { html: shell(`${okLink}<p>Offer ends December 31, 2026.</p>`), options: { now: "2026-10-01" } },
    fail: { html: shell(`${okLink}<p>Offer ends October 1, 2025.</p>`), options: { now: "2026-10-01" } },
  },
  "brief-copyright-year": {
    pass: { html: shell(`${okLink}<p>© 2026 Harbor and Pine</p>`), options: { now: "2026-10-01" } },
    fail: { html: shell(`${okLink}<p>© 2024 Harbor and Pine</p>`), options: { now: "2026-10-01" } },
  },
  "template-branch-coverage": {
    pass: {
      html: shell(`${okLink}<p>{% if vip %}VIP tasting{% else %}Standard tasting{% endif %}</p>`),
      options: {
        branches: true,
        branchCoverage: {
          engine: "liquid",
          scenarios: [],
          branches: [{ id: "if-1-then", label: "if vip", covered: true }],
        },
      },
    },
    fail: {
      html: shell(`${okLink}<p>{% if vip %}VIP tasting{% endif %}</p>`),
      options: {
        branches: true,
        branchCoverage: {
          engine: "liquid",
          scenarios: [],
          branches: [{ id: "if-1-then", label: "if vip", covered: false }],
        },
      },
    },
  },
  "policy-approved-domain": {
    pass: { html: base, options: { policy: { approvedDomains: ["harborpine.example"] } } },
    fail: {
      html: shell(`<a href="https://offers.example.net/deal">Deal</a>${okLink}`),
      options: { policy: { approvedDomains: ["harborpine.example"] } },
    },
  },
  "policy-footer-link": {
    pass: { html: base, options: { policy: { requiredFooterLinks: ["https://harborpine.example/unsubscribe"] } } },
    fail: { html: base, options: { policy: { requiredFooterLinks: ["https://harborpine.example/preferences"] } } },
  },
  "policy-utm": {
    pass: { html: base, options: { policy: { utm: { medium: "^email$" } } } },
    fail: {
      html: shell(`<a href="https://harborpine.example/notes?utm_source=newsletter&amp;utm_medium=social&amp;utm_campaign=october">Read the roast notes</a><p>Harbor and Pine, 48 Harbor Lane, Portland, OR 97201</p><a href="https://harborpine.example/unsubscribe">Unsubscribe</a>`),
      options: { policy: { utm: { medium: "^email$" } } },
    },
  },
  "policy-banned-word": {
    pass: { html: base, options: { policy: { bannedWords: ["guarantee"] } } },
    fail: { html: shell(`${okLink}<p>Results guarantee a perfect cup.</p>`), options: { policy: { bannedWords: ["guarantee"] } } },
  },
  "platform-eloqua-syntax": {
    pass: { html: shell(`${okLink}<p><span class="eloquaemail">FirstName</span></p><a href="https://harborpine.example/?id=~~eloqua..type--emailfield..syntax--[ContactID]~~">Open</a>`), options: { esp: "eloqua" } },
    fail: { html: shell(`${okLink}<p><span class="eloquaemail"></span></p>`), options: { esp: "eloqua" } },
  },
  "platform-sfmc-footer": {
    pass: { html: shell(`${okLink}<p>%%firstname%%</p><a href="%%unsub_center_url%%">Unsubscribe from this list</a>`), options: { esp: "ampscript" } },
    fail: { html: shell(`${okLink}<p>%%firstname%%</p>`), options: { esp: "ampscript" } },
  },
  "platform-hubspot-required": {
    pass: {
      html: shell(`${okLink}<p>{{ contact.firstname }}</p><p>{{ site_settings.company_name }} {{ site_settings.company_street_address_1 }} {{ site_settings.company_city }} {{ site_settings.company_state }}</p><a href="{{ unsubscribe_link }}">Unsubscribe from HubSpot</a>`),
      options: { esp: "hubspot" },
    },
    fail: { html: shell(`${okLink}<p>{{ contact.firstname }}</p>`), options: { esp: "hubspot" } },
  },
  "platform-braze-syntax": {
    pass: { html: shell(`${okLink}<p>{{$\{first_name}}}</p><a href="{{$\{set_user_to_unsubscribed_url}}}">Leave this list</a>`), options: { esp: "braze" } },
    fail: { html: shell(`${okLink}<p>{{first_name}}</p>`), options: { esp: "braze" } },
  },
  "platform-klaviyo-unsubscribe": {
    pass: { html: shell(`${okLink}<p>{{ first_name }}</p><a href="{% unsubscribe_link %}">Leave this list</a>`), options: { esp: "klaviyo" } },
    fail: { html: shell(`${okLink}<a href="{% unsubscribe %}">Leave this list</a>`), options: { esp: "klaviyo" } },
  },
  "platform-iterable-unsubscribe": {
    pass: { html: shell(`${okLink}<p>{{firstName}}</p><a href="{{unsubscribeUrl}}">Leave this list</a>`), options: { esp: "iterable" } },
    fail: { html: shell(`${okLink}<p>{{firstName}}</p>`), options: { esp: "iterable" } },
  },
  "privacy-tracking-pixel": {
    pass: { html: base, options: { region: "eu" } },
    fail: { html: shell(`${okLink}<img src="https://harborpine.example/open/pixel.gif" width="1" height="1" alt="">`), options: { region: "eu" } },
  },
  "privacy-prefilled-link": {
    pass: { html: base, options: { region: "eu" } },
    fail: { html: shell(`${okLink}<a href="https://harborpine.example/account?email=reader@example.com">Account</a>`), options: { region: "eu" } },
  },
  "privacy-region-note": {
    pass: { html: base },
    fail: { html: base, options: { region: "us" } },
  },
  "platform-pardot-hml": {
    pass: { html: shell(`${okLink}<p>{{#if Recipient.FirstName}}Hi {{Recipient.FirstName}}{{else}}Hello{{/if}}</p>`), options: { esp: "pardot" } },
    fail: { html: shell(`${okLink}<p>{{Recipient.FirstName}} %%first_name%%</p>`), options: { esp: "pardot" } },
  },
};
