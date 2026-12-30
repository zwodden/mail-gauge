import { readFileSync } from "node:fs";
import net from "node:net";
import { describe, expect, it } from "vitest";
import { checkMigration } from "../src/migrate/check.js";
import { compareVariants } from "../src/ab/compare.js";
import { imagesOffPreview, readingOrder } from "../src/preview/reading.js";
import { measureSizeBudget } from "../src/size/budget.js";
import { previewInbox } from "../src/inbox/preview.js";
import { startCatcher } from "../src/catcher/smtp.js";
import { measureHealth } from "../src/health/history.js";
import { runCompliance } from "../src/compliance/engine.js";
import { runPacks } from "../src/packs/engine.js";

describe("0.4 review features", () => {
  it("inventories Eloqua tokens for a Marketo migration", () => {
    const report = checkMigration(readFileSync("examples/migrate/eloqua.html", "utf8"), "eloqua", "marketo");
    expect(report.leftovers.some((item) => item.includes("FirstName"))).toBe(true);
    expect(report.inventory.some((item) => item.kind === "link")).toBe(true);
  });

  it("warns when an A/B change is outside the declared variable", () => {
    const report = compareVariants(
      readFileSync("examples/ab/variant-a.html", "utf8"),
      readFileSync("examples/ab/variant-b.html", "utf8"),
      ["October tasting box"],
    );
    expect(report.differences.length).toBeGreaterThan(0);
    expect(report.undeclared.length).toBeGreaterThan(0);
  });

  it("prints reading order and an images-off preview", () => {
    const html = '<h1>Tasting</h1><img src="https://harborpine.example/cup.png" alt="Coffee cup"><p>Ships Friday.</p>';
    expect(readingOrder(html)).toEqual(["Tasting", "Image: Coffee cup", "Ships Friday."]);
    expect(imagesOffPreview(html)).toContain("[image: Coffee cup]");
  });

  it("reports size budget and clipping risk", () => {
    const report = measureSizeBudget(`<style>${"a".repeat(200)}</style><div id="hero">${"b".repeat(50)}</div>`);
    expect(report.totalBytes).toBeGreaterThan(200);
    expect(report.modules.some((module) => module.name === "hero")).toBe(true);
  });

  it("truncates inbox preview fields", () => {
    const preview = previewInbox({
      sender: "Harbor and Pine Roastery Newsletter",
      subject: "Your October tasting box is reserved and the roast notes are ready to read",
      preheader: "See the washed Ethiopia, the chocolate blend, and the Friday delivery window for Portland.",
    });
    expect(preview.truncated.length).toBeGreaterThan(0);
    expect(preview.subject.endsWith("…")).toBe(true);
  });

  it("catches a localhost SMTP test send and runs checks", async () => {
    const summaries: string[] = [];
    const server = await startCatcher({ port: 0, onMessage: (summary) => summaries.push(summary) });
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : 0;
    await new Promise<void>((resolve, reject) => {
      const socket = net.connect(port, "127.0.0.1", () => {
        socket.write("EHLO test\r\nMAIL FROM:<news@harborpine.example>\r\nRCPT TO:<reader@example.com>\r\nDATA\r\n");
        socket.write("From: Harbor and Pine <news@harborpine.example>\r\nSubject: Test\r\nContent-Type: text/html\r\n\r\n<p>Hello</p>\r\n.\r\nQUIT\r\n");
      });
      socket.on("error", reject);
      socket.on("data", (chunk) => {
        if (chunk.toString("utf8").includes("221")) socket.end();
      });
      socket.on("close", () => resolve());
    });
    const started = Date.now();
    while (summaries.length === 0 && Date.now() - started < 3000) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    server.close();
    expect(summaries[0]).toMatch(/Caught message/);
  });

  it("tracks template health and module findings", async () => {
    const report = await measureHealth([
      { file: "one.html", html: '<div class="mktoModule" id="hero"><img src="cup.png"></div>' },
    ]);
    expect(report.current.files).toBe(1);
    expect(report.topModules.length).toBeGreaterThan(0);
  });

  it("builds a compliance matrix with automated, configurable, and manual items", () => {
    const html = readFileSync("examples/compliance/marketing.html", "utf8");
    const result = runCompliance(html, {
      jurisdictions: ["can-spam", "gdpr-eprivacy"],
      messageType: "marketing",
      disclosures: ["You are receiving this advertisement from Harbor and Pine."],
    });
    expect(result.matrix).toContain("not legal advice");
    expect(result.matrix).toContain("[manual]");
    expect(result.findings.some((finding) => finding.status === "manual")).toBe(true);
    const transactional = runCompliance(html, { jurisdictions: ["can-spam"], messageType: "transactional" });
    expect(transactional.matrix).toContain("skipped for transactional");
  });

  it("runs data-driven industry packs, including a contributor pack", () => {
    const pharma = runPacks(readFileSync("examples/packs/pharma.html", "utf8"), ["pharma"]);
    expect(pharma).toEqual([]);
    const missing = runPacks("<p>No safety section.</p>", ["pharma"]);
    expect(missing.some((finding) => finding.message.includes("Important Safety Information"))).toBe(true);
    const event = runPacks(readFileSync("examples/packs/event.html", "utf8"), ["events"]);
    expect(event).toEqual([]);
    const custom = runPacks("<p>Hello</p>", ["custom"], [], [{ id: "custom", name: "Custom", required: ["Required line"], banned: [], notes: "" }]);
    expect(custom[0]?.message).toContain("Required line");
  });
});
