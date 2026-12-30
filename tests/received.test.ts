import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { inspectReceived, formatReceipt, formatReceiptHtml } from "../src/received/inspect.js";

const message = [
  "From: note@quiet.example", "To: seed@quiet.example", "Message-ID: <note-77@quiet.example>",
  "Received: by mx.quiet.example", "Authentication-Results: mx.quiet.example;",
  " spf=pass (synthetic; dmarc=fail); dkim=pass header.d=quiet.example; dkim=fail; dmarc=pass",
  'Authentication-Results: prior.example; spf=fail reason="other; dkim=pass"',
  "List-Unsubscribe: <https://quiet.example/remove>, <mailto:leave@quiet.example>",
  "List-Unsubscribe-Post: List-Unsubscribe=One-Click", "Content-Type: text/html", "", "<p>Private body</p>",
].join("\r\n");

describe("offline received-message evidence", () => {
  it("separates observations from reported, repeated and folded results", () => {
    const report = inspectReceived(message, { receiver: "MX.quiet.example", expectedMessageId: "<note-77@quiet.example>" });
    expect(report.placement).toBe("unknown");
    expect(report.messageId).toBe("matched");
    expect(report.authentication.headerCount).toBe(2);
    expect(report.authentication.reports).toEqual([{ receiver: "mx.quiet.example", results: [
      { method: "spf", result: "pass" }, { method: "dkim", result: "pass" },
      { method: "dkim", result: "fail" }, { method: "dmarc", result: "pass" },
    ] }]);
    expect(report.unsubscribeSyntax).toEqual({ httpsOneClick: true, mailto: true });
    expect(JSON.stringify(report)).not.toMatch(/Private body|seed@|note-77|https:/);
    expect(inspectReceived(message).authentication.reports[1]?.results).toHaveLength(1);
  });
  it("never infers delivery from authentication or trusts a matching suffix", () => {
    const report = inspectReceived(message, { placement: "spam", receiver: "quiet.example" });
    expect(report.placement).toBe("spam");
    expect(report.authentication.reports).toEqual([]);
    expect(formatReceipt(report)).toMatch(/No matching/);
    expect(() => inspectReceived(message, { expectedMessageId: "wrong" })).toThrow(/Message-ID/);
    expect(() => inspectReceived(message, { placement: "passed" })).toThrow(/placement/);
    expect(() => inspectReceived("<p>not a message</p>")).toThrow(/original/);
    const multiple = inspectReceived(message.replace("prior.example", "mx.quiet.example"), { receiver: "mx.quiet.example" });
    expect(multiple.warnings.join(" ")).toContain("Multiple headers");
  });
  it("pairs an operator-supplied PNG with an escaped offline report", () => {
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
    const report = inspectReceived(message, { capture: png, client: "<test>", scheme: "dark" });
    expect(report.capture?.width).toBe(1);
    const html = formatReceiptHtml(report, png);
    expect(html).toContain("&lt;test&gt;");
    expect(html).toContain("data:image/png;base64,");
    expect(html).not.toContain("Private body");
    expect(() => inspectReceived(message, { capture: Buffer.from("no"), client: "Test" })).toThrow(/PNG/);
    expect(() => formatReceiptHtml(report, Buffer.from("changed"))).toThrow(/differs/);
  });
  it("writes private CLI JSON, rejects network options and refuses overwrite", () => {
    const dir = mkdtempSync(join(tmpdir(), "seed-"));
    const path = join(dir, "message.eml");
    const target = join(dir, "observations.json");
    writeFileSync(path, message);
    const run = (...args: string[]) => spawnSync(process.execPath, ["dist/cli.js", "received", path, ...args], { encoding: "utf8" });
    const args = ["--format", "json", "--placement", "inbox", "--output", target];
    expect(run(...args).status).toBe(0);
    expect(JSON.parse(readFileSync(target, "utf8")).placement).toBe("inbox");
    expect(run(...args).status).toBe(2);
    expect(run("--send").status).toBe(2);
  });
});
