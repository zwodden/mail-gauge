import { describe, expect, it } from "vitest";
import { checkHtml, runRule } from "../src/engine.js";
import { shell } from "./helpers.js";

const spacer = "&nbsp;&zwnj;&#847;&zwj;&#xfeff;".repeat(60);

describe("ESP export accuracy", () => {
  it("ignores a preheader spacer made of zero-width characters and nbsp", async () => {
    const html = shell(`<p>Hello from Harbor and Pine.</p>`).replace(
      "A short preview line that explains the offer in the inbox.",
      `Your October tasting box ships Friday. See the roast notes. ${spacer}`,
    );
    expect(await runRule("spam-hidden-text", html)).toEqual([]);
    const lengthFindings = await runRule("content-preheader-length", html);
    expect(lengthFindings).toEqual([]);
  });

  it("still flags a hidden block of real words", async () => {
    const html = shell(`<div style="display:none;">${"hidden keyword stuffing ".repeat(20)}</div>`);
    const findings = await runRule("spam-hidden-text", html);
    expect(findings.length).toBeGreaterThan(0);
  });

  it("reports an empty background-image once and skips Outlook compatibility warnings", async () => {
    const html = shell(`<td style="background-image:url('');background-color:#1f4d3a;">Logo</td>`);
    const background = await runRule("css-background-image", html);
    const compat = await runRule("compat-unsupported", html);
    expect(background).toHaveLength(1);
    expect(background[0]?.message).toBe("Empty background-image declaration, remove it.");
    expect(compat.some((finding) => /background-image/i.test(finding.message))).toBe(false);
  });

  it("skips small logos and still flags a wide image", async () => {
    const small = shell(`<img src="https://cdn.harborpine.example/logo.png" width="160" height="40" alt="Harbor and Pine" style="display:block;">`);
    const wide = shell(`<img src="https://cdn.harborpine.example/hero.png" width="600" height="240" alt="Tasting box" style="display:block;">`);
    const fluid = shell(`<img src="https://cdn.harborpine.example/hero.png" width="100%" alt="Tasting box" style="display:block;">`);
    expect(await runRule("responsive-image-max-width", small)).toEqual([]);
    expect((await runRule("responsive-image-max-width", wide)).length).toBeGreaterThan(0);
    expect((await runRule("responsive-image-max-width", fluid)).length).toBeGreaterThan(0);
  });

  it("downgrades a missing dark-mode query when the email opts out with color-scheme light", async () => {
    const html = shell(`<p>Hello from Harbor and Pine.</p>`)
      .replace('content="light dark"', 'content="light"')
      .replace("@media (prefers-color-scheme: dark) { body { background: #111111; color: #f5f5f5; } }", ":root { color-scheme: light; }");
    const findings = await runRule("dark-prefers-scheme", html);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe("info");
    expect(findings[0]?.message).toMatch(/intentionally opts out/i);
    expect(findings[0]?.message).toMatch(/Gmail and Outlook may still invert/i);
  });

  it("reports every duplicate id occurrence", async () => {
    const html = shell(`<p id="intro">One</p>\n<p id="intro">Two</p>`);
    const findings = await runRule("html-duplicate-id", html);
    expect(findings).toHaveLength(2);
    expect(new Set(findings.map((finding) => finding.line)).size).toBe(2);
    expect(findings[0]?.message).toMatch(/2 times/);
  });

  it("flags a rounded button and accepts a VML roundrect fallback", async () => {
    const rounded = shell(
      `<table role="presentation"><tr><td style="background:#1f4d3a;border-radius:8px;"><a href="https://harborpine.example/go" style="color:#ffffff;">Read the roast notes</a></td></tr></table>`,
    );
    const fallback = rounded.replace(
      "</body>",
      `<!--[if mso]><v:roundrect href="https://harborpine.example/go"><center>Read the roast notes</center></v:roundrect><![endif]--></body>`,
    );
    expect((await runRule("outlook-border-radius", rounded)).length).toBeGreaterThan(0);
    expect(await runRule("outlook-border-radius", fallback)).toEqual([]);
  });

  it("flags raw spaces and parentheses in image and link URLs", async () => {
    const html = shell(
      `<img src="https://cdn.harborpine.example/hero (final).png" alt="Tasting box" width="20" height="20" style="display:block;"><a href="https://harborpine.example/notes draft">Notes</a>`,
    );
    const findings = await runRule("img-src-unencoded", html);
    expect(findings.length).toBeGreaterThanOrEqual(2);
  });

  it("flags display:inline-block on an image in a table cell", async () => {
    const html = shell(
      `<table role="presentation"><tr><td><img src="https://cdn.harborpine.example/logo.png" alt="Logo" width="20" height="20" style="display:inline-block;"></td></tr></table>`,
    );
    const findings = await runRule("img-display-block", html);
    expect(findings[0]?.severity).toBe("info");
    expect(findings[0]?.message).toMatch(/inline-block/);
  });

  it("does not treat Marketing Cloud personalization strings as relative links", async () => {
    const html = shell(
      `<p>Hello from Harbor and Pine, with enough live text for the sample.</p><a href="%%view_email_url%%">View in browser</a><a href="%%unsub_center_url%%">Unsubscribe</a>`,
    );
    expect(await runRule("link-relative", html)).toEqual([]);
    expect(await runRule("template-scenario-escape", html, { scenarios: true })).toEqual([]);
  });

  it("does not flag aria-hidden on a hidden preheader", async () => {
    const html = shell(`<p>Hello from Harbor and Pine.</p>`).replace(
      `<div class="preheader"`,
      `<div aria-hidden="true" class="preheader"`,
    );
    expect(await runRule("html-role-note", html)).toEqual([]);
  });

  it("does not treat :root as a Gmail selector that drops the stylesheet", async () => {
    const html = shell(`<p>Hello from Harbor and Pine.</p>`, ":root { color-scheme: light dark; }");
    expect(await runRule("gmail-unsupported-selector", html)).toEqual([]);
  });

  it("checks a synthetic Marketo-style export without the spacer and empty-background false positives", async () => {
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>October tasting notes</title>
  <style>:root { color-scheme: light; }</style>
</head>
<body style="margin:0;background:#f4efe6;color:#1f1a17;">
  <div class="preheader" aria-hidden="true" style="display:none;max-height:0;overflow:hidden;mso-hide:all;">
    Your October tasting box ships Friday. See the roast notes and delivery window.
    ${spacer}
  </div>
  <table role="presentation" width="600" style="width:600px;max-width:600px;">
    <tr>
      <td style="background-image:url();background-color:#1f4d3a;">
        <img src="https://cdn.harborpine.example/logo.png" width="160" height="40" alt="Harbor and Pine" style="display:block;">
      </td>
    </tr>
    <tr>
      <td style="padding:24px;color:#1f1a17;font-size:16px;">
        <p>Hello friend, your October tasting box is reserved and ships Friday.</p>
        <p>Harbor and Pine, 48 Harbor Lane, Portland, OR 97201</p>
        <a href="https://harborpine.example/unsubscribe">Unsubscribe</a>
      </td>
    </tr>
  </table>
</body>
</html>`;
    const result = await checkHtml(html, {
      scenarios: false,
      subject: "Your October tasting box is reserved",
      preheader: "Your October tasting box ships Friday. See the roast notes and delivery window.",
    });
    const ids = result.findings.map((finding) => finding.ruleId);
    expect(ids).not.toContain("spam-hidden-text");
    expect(ids).not.toContain("content-preheader-length");
    expect(ids).not.toContain("html-role-note");
    expect(ids).not.toContain("responsive-image-max-width");
    expect(ids).not.toContain("compat-unsupported");
    expect(result.findings.filter((finding) => finding.ruleId === "css-background-image")).toHaveLength(1);
    expect(result.findings.find((finding) => finding.ruleId === "css-background-image")?.message).toMatch(/Empty background-image/);
    const dark = result.findings.find((finding) => finding.ruleId === "dark-prefers-scheme");
    expect(dark?.severity).toBe("info");
  });
});
