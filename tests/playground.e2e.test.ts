import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { describe, expect, it } from "vitest";
import { chromium } from "playwright";

const requireBrowser = process.env.MAIL_GAUGE_REQUIRE_BROWSER === "1";
const root = join(process.cwd(), "playground");

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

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
  it("renders findings, filters them, highlights a line, and exports a PDF", async () => {
    if (!requireBrowser) return;
    const server = await startServer();
    const browser = await chromium.launch();
    const page = await browser.newPage();
    try {
      await page.goto(server.url, { waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Broken campaign" }).click();
      await page.locator(".finding").first().waitFor();
      expect(await page.locator(".finding").count()).toBeGreaterThan(3);
      expect(await page.locator(".badge.error").count()).toBeGreaterThan(0);
      expect(await page.getByText("Why it matters:").count()).toBeGreaterThan(0);

      const total = await page.locator(".finding").count();
      await page.locator("#filter-severity").selectOption("error");
      expect(await page.locator(".finding").count()).toBeGreaterThan(0);
      expect(await page.locator(".badge.warning").count()).toBe(0);

      await page.locator("#filter-severity").selectOption("all");
      await page.locator("#filter-search").fill("javascript");
      const searched = await page.locator(".finding").count();
      expect(searched).toBeGreaterThan(0);
      expect(searched).toBeLessThan(total);
      expect(await page.locator(".finding").filter({ hasText: /javascript/i }).count()).toBe(searched);

      await page.locator("#filter-search").fill("");
      await page.locator(".line-jump").first().click();
      expect(await page.locator(".source-view .line.hl").count()).toBe(1);

      await page.getByRole("button", { name: "Mobile" }).click();
      expect(await page.locator("#preview-frame").getAttribute("class")).toMatch(/mobile/);
      await page.getByRole("button", { name: "Dark", exact: true }).click();
      expect(await page.locator("#preview-frame").getAttribute("class")).toMatch(/dark/);

      const downloadPromise = page.waitForEvent("download");
      await page.getByRole("button", { name: "Export PDF" }).click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toBe("mail-gauge-report.pdf");
      const path = await download.path();
      expect(path).toBeTruthy();
      const pdf = readFileSync(path!, "utf8");
      expect(pdf.startsWith("%PDF-1.4")).toBe(true);
      expect(pdf).toContain("Mail Gauge");
    } finally {
      await browser.close();
      await server.close();
    }
  });
});
