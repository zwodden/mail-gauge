import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { checkHtml } from "../src/engine.js";
import { formatGithub } from "../src/report/github.js";
import { formatHtml } from "../src/report/html.js";
import { formatJson } from "../src/report/json.js";
import { formatSarif } from "../src/report/sarif.js";
import { isSafePublicUrl } from "../src/live/check.js";

const cleanHtml = readFileSync(resolve("examples/clean/welcome.html"), "utf8");
const cleanText = readFileSync(resolve("examples/clean/welcome.txt"), "utf8");
const brokenHtml = readFileSync(resolve("examples/broken/campaign.html"), "utf8");
const brokenText = readFileSync(resolve("examples/broken/campaign.txt"), "utf8");

describe("engine samples", () => {
  it("passes the clean marketing sample", async () => {
    const result = await checkHtml(cleanHtml, {
      file: "examples/clean/welcome.html",
      text: cleanText,
      subject: "Your October tasting box is reserved",
      preheader: "Your October tasting box ships Friday. See the roast notes and delivery window.",
      preset: "marketing",
    });
    expect(result.summary.errors).toBe(0);
    expect(result.summary.passed).toBe(true);
    expect(result.coverage.rulesRun.length).toBeGreaterThan(50);
    expect(result.coverage.notCovered.length).toBeGreaterThan(3);
  });

  it("fails the broken sample", async () => {
    const result = await checkHtml(brokenHtml, {
      file: "examples/broken/campaign.html",
      text: brokenText,
      preset: "marketing",
    });
    expect(result.summary.passed).toBe(false);
    expect(result.summary.errors).toBeGreaterThan(5);
    expect(result.findings.some((finding) => finding.ruleId === "security-script")).toBe(true);
    expect(result.findings.some((finding) => finding.ruleId === "template-mixed")).toBe(true);
  });

  it("emits json, html, sarif, and github reports", async () => {
    const result = await checkHtml(brokenHtml, { file: "broken.html", preset: "marketing" });
    expect(JSON.parse(formatJson([result])).tool).toBe("mail-gauge");
    expect(formatHtml([result])).toContain("PreMailCheck");
    expect(JSON.parse(formatSarif([result])).version).toBe("2.1.0");
    expect(formatGithub([result])).toContain("::error");
  });
});

describe("live URL safety", () => {
  it("refuses private hosts and unsubscribe links", () => {
    expect(isSafePublicUrl("http://127.0.0.1/admin").ok).toBe(false);
    expect(isSafePublicUrl("https://harborpine.example/unsubscribe").ok).toBe(false);
    expect(isSafePublicUrl("https://harborpine.example/notes").ok).toBe(true);
    expect(isSafePublicUrl("http://[::1]/admin").ok).toBe(false);
    expect(isSafePublicUrl("http://[fc00::1]/admin").ok).toBe(false);
    expect(isSafePublicUrl("http://[::ffff:127.0.0.1]/admin").ok).toBe(false);
  });
});
