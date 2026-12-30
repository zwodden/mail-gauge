import { describe, expect, it } from "vitest";
import { findingsFor, shell } from "./helpers.js";
import { runCompliance } from "../src/compliance/engine.js";

describe("header and compliance signal accuracy", () => {
  const html = shell('<a href="https://quiet-orbit.example/unsubscribe">Unsubscribe</a>');

  it("flags a From value containing only an at sign", async () => {
    expect(await findingsFor("eml-from", html, { kind: "eml", headers: { from: "@" } })).not.toEqual([]);
    expect(await findingsFor("eml-from", html, { kind: "eml", headers: { from: "News <news@quiet-orbit.example>" } })).toEqual([]);
  });
  it("requires an actual HTTPS URI and the exact one-click header value", async () => {
    const options = { kind: "eml" as const, headers: { "list-unsubscribe": "<https://", "list-unsubscribe-post": "List-Unsubscribe=One-Click" } };
    expect(await findingsFor("eml-one-click", html, options)).not.toEqual([]);
    expect(await findingsFor("eml-one-click", html, { ...options, headers: { ...options.headers, "list-unsubscribe": "<https://quiet-orbit.example/leave>" } })).toEqual([]);
  });
  it("does not call unavailable headers a failure", () => {
    const result = runCompliance(html, { jurisdictions: ["gmail-bulk"], messageType: "marketing" });
    expect(result.findings.find((finding) => finding.requirement === "one-click")?.status).toBe("manual");
  });
  it("distinguishes the Yahoo mailto option from Gmail RFC 8058", () => {
    const result = runCompliance(html, { jurisdictions: ["gmail-bulk", "yahoo-bulk"], messageType: "marketing" },
      { "list-unsubscribe": "<mailto:leave@quiet-orbit.example>" });
    expect(result.findings.some((finding) => finding.regulation === "gmail-bulk" && finding.requirement === "one-click" && finding.status === "signal")).toBe(true);
    expect(result.findings.some((finding) => finding.regulation === "yahoo-bulk" && finding.requirement === "one-click")).toBe(false);
  });
  it("rejects an unknown jurisdiction instead of returning an empty pass", () => {
    let failed = false;
    try {
      runCompliance(html, { jurisdictions: ["can-spma"], messageType: "marketing" });
    } catch {
      failed = true;
    }
    expect(failed).toBe(true);
  });
});
