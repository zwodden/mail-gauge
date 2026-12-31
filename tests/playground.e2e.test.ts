import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { describe, expect, it } from "vitest";
import { chromium } from "playwright";
import { checkHtml } from "../src/engine.js";
import { builtinRules } from "../src/rules/registry.js";
import { scoreFindings } from "../src/report/score.js";

const requireBrowser = process.env.MAIL_GAUGE_REQUIRE_BROWSER === "1";
const root = join(process.cwd(), "playground");
const catalog = new Map(builtinRules.map((rule) => [rule.meta.id, rule.meta]));

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

const realistic = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <title>October tasting notes</title>
  <style>@media (prefers-color-scheme: dark) { body { background: #111111; } }</style>
</head>
<body style="margin:0;background:#ffffff;color:#1a1a1a;">
  <div class="preheader" style="display:none;">Your October tasting box ships Friday. See the roast notes and delivery window.</div>
  <table role="presentation" class="mktoContainer" id="main" width="600"><tr class="mktoModule" id="hero"><td style="color:#1a1a1a;background:#ffffff;font-size:16px;">
    <div class="mktoText" id="heroText"><h1>Hello friend</h1>
    ${Array.from({ length: 12 }, (_, index) => `<p style="color:#b0b0b0;background:#ffffff;font-size:16px;">Contrast line ${index + 1} for the tasting box.</p>`).join("")}
    </div>
    <p><a href="https://harborpine.example/notes?utm_source=marketo&amp;utm_medium=email&amp;utm_campaign=october">Read the roast notes</a></p>
    <p><a href="http://harborpine.example/offer">October offer</a></p>
    <p>Harbor and Pine, 48 Harbor Lane, Portland, OR 97201</p>
    <p><a href="https://harborpine.example/unsubscribe">Unsubscribe</a></p>
  </td></tr></table>
</body>
</html>`;

function startServer(): Promise<{ url: string; close: () => Promise<void> }> {
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    const relative = url.pathname === "/" ? "/index.html" : url.pathname;
    const file = normalize(join(root, relative));
    if (!file.startsWith(root) || !existsSync(file)) {
      response.writeHead(404);
      response.end("missing");
      return;
    }
    response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
    response.end(readFileSync(file));
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      resolve({
        url: `http://127.0.0.1:${port}/`,
        close: () =>
          new Promise((done, fail) => {
            server.close((error) => (error ? fail(error) : done()));
          }),
      });
    });
  });
}

describe("playground e2e", () => {
  it("uses campaign settings and never remembers the plain-text part", async () => {
    if (!requireBrowser) return;
    const server = await startServer();
    const browser = await chromium.launch();
    const page = await browser.newPage();
    try {
      await page.goto(server.url, { waitUntil: "networkidle" });
      await page.locator("#source").fill(realistic);
      await page.locator("#campaign-settings summary").click();
      await page.locator("#campaign-esp").selectOption("hubspot");
      await page.locator("#campaign-preset").selectOption("marketing");
      await page.locator("#campaign-compat").selectOption("full");
      await page.locator("#campaign-text").fill("PRIVATE-PLAINTEXT-TEST");
      await page.locator("#remember").check();
      await page.getByRole("button", { name: "Check email" }).click();
      await page.locator("#score").waitFor();
      await page.getByRole("button", { name: "Skip animation" }).click();
      expect(await page.locator("#scan-context").innerText()).toContain("Marketing · Platform: HubSpot");
      expect(await page.locator("#scan-context").innerText()).toContain("Plain text: supplied");
      expect(await page.locator(".check[data-rule='platform-hubspot-required']").innerText()).not.toMatch(/skipped/i);
      expect(await page.locator(".check[data-rule='platform-eloqua-syntax']").innerText()).toMatch(/skipped/i);
      expect(await page.locator(".check[data-rule='plaintext-missing']").innerText()).toMatch(/passed/i);
      expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain("PRIVATE-PLAINTEXT-TEST");
      await page.locator("#campaign-preset").selectOption("strict");
      expect(await page.locator("#summary-bar").isVisible()).toBe(false);
      await page.reload({ waitUntil: "networkidle" });
      await page.locator("#campaign-settings summary").click();
      expect(await page.locator("#campaign-text").inputValue()).toBe("");
      expect(await page.locator("#campaign-esp").inputValue()).toBe("auto");
    } finally {
      await browser.close();
      await server.close();
    }
  });

  it("scopes compatibility checks to selected clients and invalidates stale reports", async () => {
    if (!requireBrowser) return;
    const server = await startServer();
    const browser = await chromium.launch();
    const page = await browser.newPage();
    try {
      await page.goto(server.url, { waitUntil: "networkidle" });
      await page.locator("#source").fill(realistic.replace("<h1>Hello friend", '<h1 style="display:flex">Hello friend'));
      await page.locator("#campaign-settings summary").click();
      const clients = page.locator("#client-options input");
      expect(await page.locator("#client-options input:checked").count()).toBe(7);
      for (const input of await clients.all()) await input.uncheck();
      await page.locator('input[name="campaign-client"][value="outlook.windows"]').check();
      await page.getByRole("button", { name: "Check email" }).click();
      await page.locator("#score").waitFor();
      await page.getByRole("button", { name: "Skip animation" }).click();
      expect(await page.locator("#scan-clients").innerText()).toContain("Classic Outlook (Windows)");
      expect(await page.locator("#scan-clients").innerText()).not.toContain("Gmail (web)");
      expect(await page.locator(".check[data-rule='compat-unsupported']").innerText()).not.toMatch(/passed|skipped/i);
      const compatCard = page.locator(".rule-card[data-rule='compat-unsupported']");
      expect(await compatCard.locator(".rule-limitations").innerText()).toContain("does not render the email");
      expect(await compatCard.locator(".occurrence-evidence").first().innerText()).toContain("Classic Outlook (Windows)");
      expect(await compatCard.locator(".occurrence .copy-fix").first().getAttribute("data-copy")).toBe(catalog.get("compat-unsupported")?.fix);
      await page.locator('input[name="campaign-client"][value="outlook.windows"]').uncheck();
      expect(await page.locator("#summary-bar").isVisible()).toBe(false);
      expect(await page.locator("#client-count").innerText()).toContain("skipped");
      await page.getByRole("button", { name: "Check email" }).click();
      await page.locator("#score").waitFor();
      await page.getByRole("button", { name: "Skip animation" }).click();
      expect(await page.locator("#scan-clients").innerText()).toContain("None");
      expect(await page.locator(".check[data-rule='compat-unsupported']").innerText()).toMatch(/skipped/i);
      await page.locator("#client-reset").click();
      expect(await page.locator("#client-options input:checked").count()).toBe(7);
      expect(await page.locator("#summary-bar").isVisible()).toBe(false);
      await page.locator('input[name="campaign-client"][value="gmail.android"]').check();
      await page.locator("#remember").check();
      await page.reload({ waitUntil: "networkidle" });
      await page.locator("#campaign-settings summary").click();
      expect(await page.locator("#client-options input:checked").count()).toBe(7);
      expect(await page.locator('input[name="campaign-client"][value="gmail.android"]').isChecked()).toBe(false);
    } finally {
      await browser.close();
      await server.close();
    }
  });

  it("shows a scrollable source, grouped report, passed checks, inventory, and PDF", async () => {
    if (!requireBrowser) return;
    const server = await startServer();
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    try {
      await page.goto(server.url, { waitUntil: "networkidle" });
      await expect(page.title()).resolves.toContain("PreMailCheck");
      expect(await page.locator("h1").innerText()).toBe("PreMailCheck");
      expect(await page.locator(".mark-light").evaluate((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0)).toBe(true);
      await page.locator("#inbox-tool summary").click();
      await page.locator("#inbox-sender").fill("Harbor and Pine");
      await page.locator("#subject").fill("A".repeat(75));
      expect(await page.locator("#inbox-subject-count").innerText()).toBe("75 characters");
      expect(await page.locator("#inbox-subject-preview").innerText()).toContain("…");
      expect(await page.locator("#inbox-warnings").innerText()).toContain("truncated at 60");
      await page.locator("#subject").fill("Your October tasting box is reserved");
      expect(await page.locator("#inbox-warnings").isVisible()).toBe(false);
      await page.locator("#inbox-tool summary").click();
      await page.locator("#source").fill(realistic);
      await page.locator("#subject").fill("Your October tasting box is reserved");
      await page.getByRole("button", { name: "Check email" }).click();
      await page.locator("#score").waitFor();
      await page.getByRole("button", { name: "Skip animation" }).click();

      const editorBox = await page.locator("#editor").boundingBox();
      expect(editorBox?.height ?? 0).toBeGreaterThanOrEqual(320);
      expect(editorBox?.height ?? 0).toBeLessThanOrEqual(680);
      expect(await page.locator("#report-panel").isVisible()).toBe(true);
      expect(await page.locator("#scan-status").innerText()).toBe("Check complete");
      expect(await page.locator(".score-count").count()).toBe(3);
      expect(await page.locator(".workspace-sidebar").isVisible()).toBe(true);
      expect(await page.locator("#workspace-nav").isVisible()).toBe(true);
      await page.locator("#toggle-nav").click();
      expect(await page.locator("#workspace-nav").isVisible()).toBe(false);
      await page.locator("#toggle-nav").click();
      expect(await page.locator("#workspace-nav").isVisible()).toBe(true);
      expect(await page.locator(".rule-card").count()).toBeGreaterThan(0);
      expect(await page.locator(".rule-card[data-rule='a11y-contrast']").count()).toBe(1);
      expect(await page.getByText("passed,").count()).toBeGreaterThan(0);
      expect(await page.locator(".check .icon-pass").count()).toBeGreaterThan(10);
      await page.locator("#evidence-coverage summary").click();
      expect(await page.locator("#evidence-coverage").innerText()).toContain("Actual email-client rendering / inbox placement");
      expect(await page.locator("#evidence-coverage").innerText()).toContain("Not verified");
      expect(await page.locator("#evidence-coverage").innerText()).toContain("Received message headers");
      expect(await page.locator("#evidence-coverage").innerText()).toContain("Not supplied");
      await page.locator("#evidence-coverage summary").click();

      const score = Number(await page.locator("#score").textContent());
      expect(score).toBeGreaterThanOrEqual(55);
      expect(score).toBeLessThanOrEqual(75);

      await page.getByRole("tab", { name: "Inventory" }).click();
      expect(await page.locator("#inventory-panel").isVisible()).toBe(true);
      expect(await page.locator("#inventory table").count()).toBeGreaterThan(1);
      expect(await page.locator("#inventory").innerText()).toMatch(/utm_campaign|Campaign/i);

      await page.getByRole("tab", { name: "Report" }).click();
      expect(await page.locator("#share-summary").isChecked()).toBe(true);
      const sharePromise = page.waitForEvent("download");
      await page.getByRole("button", { name: "Export JSON" }).click();
      const shareDownload = await sharePromise;
      const shareJson = readFileSync((await shareDownload.path())!, "utf8");
      expect(shareDownload.suggestedFilename()).toBe("premailcheck-summary.json");
      expect(shareJson).not.toContain("harborpine.example");
      expect(JSON.parse(shareJson).schema).toBe("premailcheck-share-summary/v1");
      await page.locator("#share-summary").uncheck();
      const downloadPromise = page.waitForEvent("download");
      await page.getByRole("button", { name: "Export PDF" }).click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toBe("mail-gauge-report.pdf");
      const pdf = readFileSync((await download.path())!, "utf8");
      expect(pdf.startsWith("%PDF-1.4")).toBe(true);
      expect(pdf).toContain("Inventory");
      expect(pdf).toContain("Top fixes");
      expect(pdf).toContain("Evidence and coverage");
      expect(pdf).toContain("Skipped checks");
      expect(pdf).toContain("plain text was not supplied");
      const htmlDownloadPromise = page.waitForEvent("download");
      await page.getByRole("button", { name: "Export HTML" }).click();
      const htmlDownload = await htmlDownloadPromise;
      const exportedHtml = readFileSync((await htmlDownload.path())!, "utf8");
      expect(exportedHtml).toContain("Evidence and coverage");
      expect(exportedHtml).toContain("Not covered");
      expect(exportedHtml).toContain("Plain-text alternative");
      await page.getByRole("tab", { name: "Email checker" }).click();
      await page.getByRole("button", { name: "Edit source" }).click();
      await page.locator("#source").fill(realistic + "<!-- edit -->");
      expect(await page.locator("#export-json").isDisabled()).toBe(true);
      expect(await page.locator("#scan-status").innerText()).toContain("recheck needed");
      await page.getByRole("button", { name: "Check email" }).click();
      await page.locator("#score").waitFor();
      expect(await page.locator("#scan-status").innerText()).toBe("Check complete");
    } finally {
      await browser.close();
      await server.close();
    }
  });

  it("checks an optional campaign brief locally, invalidates stale reports, and never remembers the brief", async () => {
    if (!requireBrowser) return;
    const server = await startServer();
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    try {
      await page.goto(server.url, { waitUntil: "networkidle" });
      await page.locator("#source").fill(realistic);
      await page.locator("#brief-tool summary").click();
      await page.locator("#brief-prices").fill("  $48\n$48\n");
      await page.locator("#brief-required-text").fill("Unsubscribe");
      await page.locator("#remember").check();
      expect(await page.locator("#brief-count").innerText()).toBe("2 requirements added");
      await page.getByRole("button", { name: "Check email" }).click();
      await page.locator("#score").waitFor();
      await page.getByRole("button", { name: "Skip animation" }).click();
      const finding = page.locator(".rule-card[data-rule='brief-match']");
      expect(await finding.count()).toBe(1);
      expect(await finding.innerText()).toContain("Brief price");
      expect(await finding.innerText()).toContain("$48");
      const stored = await page.evaluate(() => localStorage.getItem("mail-gauge-playground"));
      expect(stored).not.toContain("$48");
      expect(stored).not.toContain("requiredText");
      const downloadPromise = page.waitForEvent("download");
      await page.getByRole("button", { name: "Export JSON" }).click();
      const download = await downloadPromise;
      const json = readFileSync((await download.path())!, "utf8");
      expect(json).not.toContain("$48");

      await page.locator("#brief-prices").fill("");
      expect(await page.locator("#export-json").isDisabled()).toBe(true);
      expect(await page.locator("#scan-status").innerText()).toContain("recheck needed");
      await page.getByRole("button", { name: "Check email" }).click();
      await page.locator("#score").waitFor();
      expect(await page.locator(".rule-card[data-rule='brief-match']").count()).toBe(0);
      await page.getByRole("button", { name: "Clear brief" }).click();
      expect(await page.locator("#brief-count").innerText()).toBe("No requirements added");
      expect(await page.locator("#export-json").isDisabled()).toBe(true);
      await page.reload({ waitUntil: "networkidle" });
      expect(await page.locator("#brief-required-text").inputValue()).toBe("");
      expect(await page.locator("#brief-prices").inputValue()).toBe("");
    } finally {
      await browser.close();
      await server.close();
    }
  });

  it("compares A/B source changes locally without persisting or rendering variant B", async () => {
    if (!requireBrowser) return;
    const server = await startServer();
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
    const outside: string[] = [];
    try {
      await page.route("**/*", (route) => {
        const url = route.request().url();
        if (url.startsWith(server.url)) return route.continue();
        outside.push(url);
        return route.abort();
      });
      await page.goto(server.url, { waitUntil: "networkidle" });
      await page.locator("#source").fill("<p>Offer A</p>\n<p>Original footer</p>");
      await page.locator("#ab-tool summary").click();
      await page.locator("#ab-variant").fill("<p>Offer B</p>\n<img src='https://seed.example/private-variant'>");
      await page.locator("#ab-markers").fill("Offer");
      await page.locator("#remember").check();
      await page.locator("#ab-compare").click();
      expect(await page.locator("#ab-status").innerText()).toContain("2 changed line position(s) · 1 without a declared marker.");
      expect(await page.locator("#ab-differences li").count()).toBe(2);
      expect(await page.locator("#ab-differences").innerText()).toContain("Review: no marker");
      expect(await page.locator("#ab-differences").innerText()).toContain("Marker match");
      expect(await page.locator("#ab-differences img").count()).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(outside).toEqual([]);
      expect(await page.evaluate(() => localStorage.getItem("mail-gauge-playground"))).not.toContain("private-variant");
      await page.locator("#ab-markers").fill("");
      expect(await page.locator("#ab-status").innerText()).toBe("Variants changed. Compare again.");
      expect(await page.locator("#ab-results").isVisible()).toBe(false);
      await page.locator("#ab-compare").click();
      expect(await page.locator("#ab-status").innerText()).toContain("2 without a declared marker");
      await page.locator("#source").fill("<p>Offer B</p>\n<img src='https://seed.example/private-variant'>");
      expect(await page.locator("#ab-status").innerText()).toBe("Variants changed. Compare again.");
      await page.locator("#ab-compare").click();
      expect(await page.locator("#ab-status").innerText()).toBe("No line-level source differences found.");
      await page.locator("#ab-clear").click();
      expect(await page.locator("#ab-variant").inputValue()).toBe("");
      expect(await page.locator("#ab-status").innerText()).toBe("No comparison yet.");
    } finally {
      await browser.close();
      await server.close();
    }
  });

  it("checks literal UTM and team policy values without remembering them", async () => {
    if (!requireBrowser) return;
    const server = await startServer();
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    try {
      await page.goto(server.url, { waitUntil: "networkidle" });
      await page.locator("#source").fill(realistic.replace("utm_medium=email", "utm_medium=eXmail"));
      await page.locator("#policy-tool summary").click();
      await page.locator("#policy-domains").fill("harborpine.example");
      await page.locator("#policy-utm-medium").fill("e.mail");
      await page.locator("#remember").check();
      expect(await page.locator("#policy-count").innerText()).toBe("2 policy requirements added");
      await page.getByRole("button", { name: "Check email" }).click();
      await page.locator("#score").waitFor();
      await page.getByRole("button", { name: "Skip animation" }).click();
      expect(await page.locator(".rule-card[data-rule='policy-utm']").innerText()).toContain('utm_medium "eXmail"');
      expect(await page.locator(".check[data-rule='policy-footer-link']").innerText()).toMatch(/skipped/i);
      expect(await page.locator(".check[data-rule='policy-banned-word']").innerText()).toMatch(/skipped/i);
      expect(await page.locator(".check[data-rule='policy-approved-domain']").innerText()).toMatch(/passed/i);
      expect(await page.evaluate(() => localStorage.getItem("mail-gauge-playground"))).not.toContain("e.mail");
      const downloadPromise = page.waitForEvent("download");
      await page.getByRole("button", { name: "Export JSON" }).click();
      const download = await downloadPromise;
      expect(readFileSync((await download.path())!, "utf8")).not.toContain("eXmail");
      await page.locator("#policy-utm-medium").fill("eXmail");
      expect(await page.locator("#export-json").isDisabled()).toBe(true);
      await page.getByRole("button", { name: "Check email" }).click();
      await page.locator("#score").waitFor();
      expect(await page.locator(".rule-card[data-rule='policy-utm']").count()).toBe(0);
      await page.getByRole("button", { name: "Clear policy" }).click();
      expect(await page.locator("#policy-count").innerText()).toBe("No policy requirements added");
      await page.reload({ waitUntil: "networkidle" });
      expect(await page.locator("#policy-utm-medium").inputValue()).toBe("");
      expect(await page.locator("#policy-domains").inputValue()).toBe("");
    } finally {
      await browser.close();
      await server.close();
    }
  });

  it("runs synthetic personalization checks and previews without executing ESP logic", async () => {
    if (!requireBrowser) return;
    const server = await startServer();
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const outside: string[] = [];
    try {
      await page.route("**/*", (route) => {
        const url = route.request().url();
        if (url.startsWith(server.url)) return route.continue();
        outside.push(url);
        return route.abort();
      });
      await page.goto(server.url, { waitUntil: "networkidle" });
      await page.locator("#source").fill('<html><body><p>Hello {{lead.First Name}},</p><img src="https://seed.example/hero.png"></body></html>');
      await page.locator("#scenario-tool summary").click();
      await page.locator("#scenario-enabled").check();
      await page.getByRole("button", { name: "Check email" }).click();
      await page.locator("#score").waitFor();
      expect(await page.locator(".rule-card[data-rule='template-scenario-empty']").innerText()).toContain("broken greeting");
      await page.getByRole("tab", { name: "Preview" }).click();
      expect(await page.locator("#preview-profile").isEnabled()).toBe(true);
      await page.locator("#preview-profile").selectOption("empty");
      expect(await page.locator("#preview").getAttribute("srcdoc")).toContain("Hello ,");
      await page.locator("#preview-profile").selectOption("long");
      expect(await page.locator("#preview").getAttribute("srcdoc")).toContain("Alexandria Cassandra");
      await page.locator("#preview-profile").selectOption("special");
      expect(await page.locator("#preview").getAttribute("srcdoc")).toContain("Reilly");
      expect(outside).toEqual([]);
      await page.locator("#scenario-enabled").uncheck();
      expect(await page.locator("#preview-profile").isDisabled()).toBe(true);
      expect(await page.locator("#export-json").isDisabled()).toBe(true);
    } finally {
      await browser.close();
      await server.close();
    }
  });

  it("records manual preflight states separately from automated scoring and resets after edits", async () => {
    if (!requireBrowser) return;
    const server = await startServer();
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    try {
      await page.goto(server.url, { waitUntil: "networkidle" });
      expect(await page.locator("#manual-review").isVisible()).toBe(false);
      await page.locator("#source").fill(realistic);
      await page.getByRole("button", { name: "Check email" }).click();
      await page.locator("#score").waitFor();
      await page.getByRole("button", { name: "Skip animation" }).click();
      const score = await page.locator("#score").innerText();
      await page.locator("#manual-review summary").click();
      await page.locator("#manual-audience").selectOption("confirmed");
      await page.locator("#manual-consent").selectOption("needs-attention");
      expect(await page.locator("#manual-count").innerText()).toBe("2 of 8 reviewed");
      expect(await page.locator("#manual-status").innerText()).toContain("1 item(s) need attention");
      expect(await page.locator("#score").innerText()).toBe(score);
      const downloadPromise = page.waitForEvent("download");
      await page.getByRole("button", { name: "Export checklist JSON" }).click();
      const download = await downloadPromise;
      const raw = readFileSync((await download.path())!, "utf8");
      const data = JSON.parse(raw);
      expect(data.schema).toBe("premailcheck-manual-review/v1");
      expect(data.items).toHaveLength(8);
      expect(data.items.find((item: { id: string }) => item.id === "audience").state).toBe("confirmed");
      expect(raw).not.toContain("harborpine.example");
      await page.locator("#subject").fill("Edited");
      expect(await page.locator("#manual-review").isVisible()).toBe(false);
      await page.getByRole("button", { name: "Check email" }).click();
      await page.locator("#score").waitFor();
      await page.locator("#manual-review summary").click();
      expect(await page.locator("#manual-audience").inputValue()).toBe("not-reviewed");
      expect(await page.locator("#manual-count").innerText()).toBe("0 of 8 reviewed");
    } finally {
      await browser.close();
      await server.close();
    }
  });

  it("compares pasted landing content without loading it and clears stale evidence", async () => {
    if (!requireBrowser) return;
    const server = await startServer();
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
    const outside: string[] = [];
    try {
      await page.route("**/*", (route) => {
        if (route.request().url().startsWith(server.url)) return route.continue();
        outside.push(route.request().url());
        return route.abort();
      });
      await page.goto(server.url, { waitUntil: "networkidle" });
      await page.locator("#source").fill("<p>Offer: $48 until October 16.</p>");
      await page.locator("#brief-tool summary").click();
      await page.locator("#brief-offer-codes").fill("OFFER48");
      await page.locator("#landing-tool summary").click();
      await page.locator("#landing-content").fill('<p>$480 October 16 OFFER48</p><img src="https://seed.example/never-load"><script>$48</script>');
      await page.locator("#landing-compare").click();
      expect(await page.locator("#landing-status").innerText()).toContain("2 of 3 facts found");
      expect(await page.locator("#landing-facts").innerText()).toContain("Not found: $48");
      expect(await page.locator("#landing-facts img").count()).toBe(0);
      expect(outside).toEqual([]);
      await page.locator("#brief-offer-codes").fill("NEWCODE");
      expect(await page.locator("#landing-status").innerText()).toContain("Compare again");
      expect(await page.locator("#landing-facts").isVisible()).toBe(false);
      await page.locator("#landing-clear").click();
      expect(await page.locator("#landing-content").inputValue()).toBe("");
      expect(await page.locator("#landing-status").innerText()).toBe("No comparison yet.");
    } finally {
      await browser.close();
      await server.close();
    }
  });

  it("reviews localized HTML without loading or remembering localized content", async () => {
    if (!requireBrowser) return;
    const server = await startServer();
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
    const outside: string[] = [];
    try {
      await page.route("**/*", (route) => {
        if (route.request().url().startsWith(server.url)) return route.continue();
        outside.push(route.request().url());
        return route.abort();
      });
      await page.goto(server.url, { waitUntil: "networkidle" });
      await page.locator("#source").fill('<html lang="en"><p>Our offer is available to all new customers.</p><p>₹48</p><a href="https://example.com/offer">Open</a></html>');
      await page.locator("#locale-tool summary").click();
      await page.locator("#locale-content").fill('<html lang="ar" dir="ltr"><p>Our offer is available to all new customers.</p><p>₹480</p><img src="https://seed.example/not-loaded"></html>');
      await page.locator("#remember").check();
      await page.locator("#locale-compare").click();
      expect(await page.locator("#locale-status").innerText()).toContain("4 difference(s)");
      const findings = await page.locator("#locale-issues").innerText();
      expect(findings).toContain('dir="rtl"');
      expect(findings).toContain("Missing link");
      expect(findings).toContain("Prices or numbers differ");
      expect(findings).toContain("Untranslated leftover");
      expect(outside).toEqual([]);
      expect(await page.evaluate(() => localStorage.getItem("mail-gauge-playground"))).not.toContain("not-loaded");
      await page.locator("#locale-content").fill('<html lang="ar" dir="rtl"><p>عرض جديد</p></html>');
      expect(await page.locator("#locale-status").innerText()).toContain("Review again");
      expect(await page.locator("#locale-issues").isVisible()).toBe(false);
      await page.locator("#locale-clear").click();
      expect(await page.locator("#locale-content").inputValue()).toBe("");
    } finally {
      await browser.close();
      await server.close();
    }
  });

  it("compares received HTML without loading URLs and distinguishes missing from wrapped links", async () => {
    if (!requireBrowser) return;
    const server = await startServer();
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
    const outside: string[] = [];
    try {
      await page.route("**/*", (route) => {
        if (route.request().url().startsWith(server.url)) return route.continue();
        outside.push(route.request().url());
        return route.abort();
      });
      await page.goto(server.url, { waitUntil: "networkidle" });
      await page.locator("#source").fill('<style>.x{color:red}</style><a href="https://example.com/offer">Offer</a><a href="https://example.com/preferences">Preferences</a>');
      await page.locator("#received-tool summary").click();
      await page.locator("#received-content").fill('<a href="https://click.example/?url=https%3A%2F%2Fexample.com%2Foffer">Offer</a><a href="https://other.example/else">Else</a><img src="https://seed.example/received-only"><p>{{lead.FirstName}}</p>');
      await page.locator("#remember").check();
      await page.locator("#received-compare").click();
      const findings = await page.locator("#received-changes").innerText();
      expect(findings).toContain("Possible wrapped link");
      expect(findings).toContain("Source link is missing");
      expect(findings).toContain("Received-only link");
      expect(findings).toContain("Token-like text remains");
      expect(outside).toEqual([]);
      expect(await page.evaluate(() => localStorage.getItem("mail-gauge-playground"))).not.toContain("received-only");
      await page.locator("#received-content").fill("<p>Updated.</p>");
      expect(await page.locator("#received-status").innerText()).toContain("Compare again");
      expect(await page.locator("#received-changes").isVisible()).toBe(false);
      await page.locator("#received-clear").click();
      expect(await page.locator("#received-content").inputValue()).toBe("");
    } finally {
      await browser.close();
      await server.close();
    }
  });

  it("checks local audience exclusions and aggregates synthetic profiles without retaining IDs", async () => {
    if (!requireBrowser) return;
    const server = await startServer();
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
    const outside: string[] = [];
    try {
      await page.route("**/*", (route) => {
        if (route.request().url().startsWith(server.url)) return route.continue();
        outside.push(route.request().url());
        return route.abort();
      });
      await page.goto(server.url, { waitUntil: "networkidle" });
      await page.locator("#source").fill("<p>Hello {{first_name}},</p><a href='{{url}}'>Offer</a>");
      await page.locator("#audience-tool summary").click();
      await page.locator("#audience-target").fill("opaque-a\nopaque-a\nopaque-b");
      await page.locator("#audience-excluded").fill("opaque-b");
      await page.locator("#audience-secondary").fill("opaque-a");
      await page.locator("#audience-overlap").click();
      const counts = await page.locator("#audience-overlap-results").innerText();
      expect(counts).toContain("Unique targets");
      expect(counts).toContain("Excluded targets");
      expect(counts).not.toContain("opaque-");
      expect(await page.locator("#audience-overlap-status").innerText()).toContain("overlap");
      await page.locator("#audience-excluded").fill("");
      expect(await page.locator("#audience-overlap-results").isVisible()).toBe(false);
      await page.locator("#audience-profiles").fill('[{"first_name":"Fictional","url":"http://seed.example/private-one"},{"first_name":"","url":"http://seed.example/private-two"}]');
      await page.locator("#remember").check();
      await page.locator("#audience-impact").click();
      await page.locator("#audience-impact-results").waitFor({state:"visible"});
      const results = await page.locator("#audience-impact-results").innerText();
      expect(results).toContain("audience-empty-personalization");
      expect(results).toContain("1/2 profiles");
      expect(results).not.toContain("private-one");
      expect(outside).toEqual([]);
      expect(await page.evaluate(() => localStorage.getItem("mail-gauge-playground"))).not.toContain("Fictional");
      await page.locator("#audience-profiles").fill("[]");
      expect(await page.locator("#audience-impact-status").innerText()).toContain("Check again");
      expect(await page.locator("#audience-impact-results").isVisible()).toBe(false);
    } finally {
      await browser.close();
      await server.close();
    }
  });

  it("groups optional tools below the primary workspace and preserves values while filtering", async () => {
    if (!requireBrowser) return;
    const server = await startServer();
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({viewport:{width:375,height:812}});
      await page.goto(server.url, {waitUntil:"networkidle"});
      expect(await page.locator(".intake #brief-tool").count()).toBe(1);
      expect(await page.locator(".intake #policy-tool").count()).toBe(1);
      expect(await page.locator(".intake #journey-tool").count()).toBe(0);
      expect(await page.locator("#review-tools details").count()).toBe(10);
      await page.locator(".toolbar-tools").click();
      await page.locator('[data-tool-filter="audience"]').click();
      expect(await page.locator("#tool-filter-status").innerText()).toBe("2 tools");
      expect(await page.locator("#journey-tool").isVisible()).toBe(true);
      expect(await page.locator("#version-tool").isVisible()).toBe(false);
      await page.locator("#audience-tool summary").click();
      await page.locator("#audience-target").fill("fictional-sample");
      await page.locator('[data-tool-filter="measurement"]').click();
      expect(await page.locator("#tool-filter-status").innerText()).toBe("1 tool");
      expect(await page.locator("#experiment-tool").isVisible()).toBe(true);
      await page.locator('[data-tool-filter="all"]').click();
      expect(await page.locator("#tool-filter-status").innerText()).toBe("10 tools");
      expect(await page.locator("#audience-target").inputValue()).toBe("fictional-sample");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    } finally {
      await browser.close();
      await server.close();
    }
  });

  it("opens any review tool directly from the navigation and preserves in-tab input", async () => {
    if (!requireBrowser) return;
    const server = await startServer();
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({viewport:{width:1280,height:900}});
      await page.goto(server.url, {waitUntil:"networkidle"});
      const links = page.locator("[data-review-link]");
      expect(await links.count()).toBe(10);
      for (const link of await links.all()) {
        const hash = await link.getAttribute("href");
        await link.click();
        expect(new URL(page.url()).hash).toBe(hash);
        expect(await page.locator(hash!).getAttribute("open")).not.toBeNull();
        expect(await page.locator(hash!).isVisible()).toBe(true);
        expect(await link.getAttribute("aria-current")).toBe("location");
        expect(await page.locator(hash! + " > summary").evaluate((node) => document.activeElement === node)).toBe(true);
      }
      await page.locator('[data-review-link][href="#ab-tool"]').click();
      await page.locator("#ab-variant").fill("fictional alternate");
      await page.locator('[data-review-link][href="#experiment-tool"]').click();
      expect(await page.locator("#ab-tool").isVisible()).toBe(false);
      await page.locator('[data-review-link][href="#ab-tool"]').click();
      expect(await page.locator("#ab-variant").inputValue()).toBe("fictional alternate");
      await page.goBack();
      expect(await page.locator("#experiment-tool").isVisible()).toBe(true);
      await page.locator(".review-nav-all").click();
      expect(await page.locator("#tool-filter-status").innerText()).toBe("10 tools");
      await page.setViewportSize({width:375,height:812});
      await page.goto(server.url + "#experiment-tool", {waitUntil:"networkidle"});
      expect(await page.locator("#experiment-tool").getAttribute("open")).not.toBeNull();
      expect(await page.locator("#experiment-tool").isVisible()).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.locator('[data-review-link][href="#ab-tool"]').click();
      expect(await page.locator("#ab-variant").isVisible()).toBe(true);
      await page.locator("#review-navigation > summary").click();
      expect(await page.locator('[data-review-link][href="#ab-tool"]').isVisible()).toBe(false);
    } finally {
      await browser.close();
      await server.close();
    }
  });

  it("compares approved versions locally and invalidates changed source", async () => {
    if (!requireBrowser) return;
    const server = await startServer();
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      const outside: string[] = [];
      await page.route("**/*", (route) => {
        const url = route.request().url();
        if (url.startsWith(server.url)) return route.continue();
        outside.push(url);
        return route.abort();
      });
      await page.goto(server.url, {waitUntil:"networkidle"});
      await page.locator("#source").fill('<a href="https://example.test/current">Current</a>');
      await page.locator("#version-tool summary").click();
      await page.locator("#version-approved").fill('<a href="https://private.example/approved">Approved</a>');
      await page.locator("#remember").check();
      await page.locator("#version-compare").click();
      const result = await page.locator("#version-results").innerText();
      expect(result).toContain("Anchor destinations changed");
      expect(result).toContain("Static copy segments changed");
      expect(result).not.toContain("private.example");
      expect(outside).toEqual([]);
      expect(await page.evaluate(() => localStorage.getItem("mail-gauge-playground"))).not.toContain("private.example");
      await page.locator("#source").fill("<p>new</p>");
      expect(await page.locator("#version-results").isVisible()).toBe(false);
      expect(await page.locator("#version-status").innerText()).toContain("Compare again");
      await page.locator("#version-clear").click();
      expect(await page.locator("#version-approved").inputValue()).toBe("");
    } finally {
      await browser.close();
      await server.close();
    }
  });

  it("analyzes aggregate experiment outcomes, cautions on opens and clears stale values", async () => {
    if (!requireBrowser) return;
    const server = await startServer();
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      const outside: string[] = [];
      await page.route("**/*", (route) => {
        const url = route.request().url();
        if (url.startsWith(server.url)) return route.continue();
        outside.push(url);
        return route.abort();
      });
      await page.goto(server.url, {waitUntil:"networkidle"});
      await page.locator("#experiment-tool summary").click();
      await page.locator("#experiment-run").click();
      expect(await page.locator("#experiment-status").innerText()).toContain("all four");
      await page.locator("#experiment-a-n").fill("1000");
      await page.locator("#experiment-a-x").fill("50");
      await page.locator("#experiment-b-n").fill("1000");
      await page.locator("#experiment-b-x").fill("65");
      await page.locator("#experiment-metric").selectOption("opens");
      await page.locator("#remember").check();
      await page.locator("#experiment-run").click();
      const results = await page.locator("#experiment-results").innerText();
      expect(results).toContain("5.00%");
      expect(results).toContain("6.50%");
      expect(results).toContain("1.50 pp");
      expect(results).toContain("30.00%");
      expect(await page.locator("#experiment-status").innerText()).toContain("includes zero");
      expect(await page.locator("#experiment-warning").innerText()).toContain("Apple Mail Privacy Protection");
      expect(outside).toEqual([]);
      expect(await page.evaluate(() => localStorage.getItem("mail-gauge-playground"))).not.toContain("experiment");
      await page.locator("#experiment-b-x").fill("1001");
      expect(await page.locator("#experiment-results").isVisible()).toBe(false);
      await page.locator("#experiment-run").click();
      expect(await page.locator("#experiment-status").innerText()).toContain("between zero and recipients");
      await page.locator("#experiment-clear").click();
      expect(await page.locator("#experiment-a-n").inputValue()).toBe("");
    } finally {
      await browser.close();
      await server.close();
    }
  });

  it("reviews multi-step journeys locally, invalidates edits and handles optional steps", async () => {
    if (!requireBrowser) return;
    const server = await startServer();
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
      const outside: string[] = [];
      await page.route("**/*", (route) => {
        const url = route.request().url();
        if (url.startsWith(server.url)) return route.continue();
        outside.push(url);
        return route.abort();
      });
      await page.goto(server.url, { waitUntil: "networkidle" });
      await page.locator("#journey-tool summary").click();
      await page.locator("#journey-run").click();
      expect(await page.locator("#journey-status").innerText()).toContain("every step");
      const steps = page.locator("#journey-steps .journey-step");
      await steps.nth(0).locator(".journey-subject").fill("Same subject");
      await steps.nth(1).locator(".journey-subject").fill("same subject");
      await steps.nth(0).locator(".journey-links").fill("https://private.example/reserve");
      await steps.nth(1).locator(".journey-links").fill("https://private.example/notes");
      await steps.nth(0).locator(".journey-html").fill('<a href="https://private.example/notes">Notes</a><img src="https://private.example/pixel">');
      await steps.nth(1).locator(".journey-html").fill('<a href="https://private.example/notes?utm_source=email">Notes</a>');
      await steps.nth(0).locator(".journey-offer").fill("SPECIAL");
      await page.locator("#remember").check();
      await page.locator("#journey-run").click();
      const findings = await page.locator("#journey-results").innerText();
      expect(findings).toContain("repeats");
      expect(findings).toContain("missing its own link");
      expect(findings).toContain("belongs to Step 2");
      expect(findings).toContain("missing offer");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(outside).toEqual([]);
      expect(await page.evaluate(() => localStorage.getItem("mail-gauge-playground"))).not.toContain("private.example");
      await page.locator("#journey-add").click();
      expect(await steps.count()).toBe(3);
      expect(await page.locator("#journey-results").isVisible()).toBe(false);
      await steps.nth(2).locator(".journey-remove").click();
      expect(await steps.count()).toBe(2);
      await page.locator("#journey-clear").click();
      expect(await steps.nth(0).locator(".journey-html").inputValue()).toBe("");
    } finally {
      await browser.close();
      await server.close();
    }
  });

  it("keeps a mobile preview isolated and makes no external requests", async () => {
    if (!requireBrowser) return;
    const server = await startServer();
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
      const outside: string[] = [];
      await page.route("**/*", (route) => {
        const url = route.request().url();
        if (url.startsWith(server.url)) return route.continue();
        outside.push(url);
        return route.abort();
      });
      await page.goto(server.url, { waitUntil: "networkidle" });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.locator("#source").fill(`<!-- <head> --><html><head><style>
        p{background:url(https://seed.example/image)}</style></head><body>
        <meta http-equiv="refresh" content="0;url=https://seed.example/redirect">
        <img src="https://seed.example/image"><p>Preview only</p>
        <a href="https://seed.example/">Read</a></body></html>`);
      await page.getByRole("button", { name: "Check email" }).click();
      await page.locator("#score").waitFor();
      await page.getByRole("tab", { name: "Preview" }).click();
      const frame = page.frameLocator("#preview");
      await frame.getByText("Preview only").waitFor({ timeout: 4000 });
      expect(await page.locator("#preview").getAttribute("sandbox")).toBe("");
      expect(await frame.locator("a").getAttribute("href")).toBeNull();
      await frame.locator("a").click();
      expect(await frame.locator("body").innerText()).toContain("Preview only");
      expect(outside).toEqual([]);
    } finally {
      await browser.close();
      await server.close();
    }
  });

  it("scores the realistic fixture inside the documented range", async () => {
    if (!requireBrowser) return;
    const result = await checkHtml(realistic, { scenarios: false, subject: "Your October tasting box is reserved" });
    const scored = scoreFindings(result.findings, catalog);
    expect(scored.score).toBeGreaterThanOrEqual(55);
    expect(scored.score).toBeLessThanOrEqual(75);
  });
});
