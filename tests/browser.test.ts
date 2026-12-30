import { describe, expect, it } from "vitest";
import { loadPlaywright, runBrowserLayout } from "../src/browser/layout.js";
import { checkHtml } from "../src/engine.js";

const requireBrowser = process.env.MAIL_GAUGE_REQUIRE_BROWSER === "1";

describe("browser layout checks", () => {
  it("launches Chromium and flags a wide layout", async () => {
    if (!requireBrowser) {
      return;
    }
    await loadPlaywright();
    const html = `<!DOCTYPE html><html><body><div style="width:900px;height:40px;background:#eee;">Wide tasting box layout for Harbor and Pine.</div></body></html>`;
    const issues = await runBrowserLayout(html);
    expect(issues.some((issue) => issue.ruleId === "browser-overflow")).toBe(true);
  });

  it("runs --browser checks through the engine", async () => {
    if (!requireBrowser) {
      return;
    }
    const result = await checkHtml(
      `<!DOCTYPE html><html lang="en"><body><a href="https://harborpine.example/go" style="display:inline-block;width:20px;height:20px;">Go</a><p>Harbor and Pine packed the October tasting box.</p></body></html>`,
      { browser: true, scenarios: false },
    );
    expect(result.coverage.rulesRun).toContain("browser-overflow");
    expect(result.findings.some((finding) => finding.ruleId === "browser-tap-target")).toBe(true);
  });
});
