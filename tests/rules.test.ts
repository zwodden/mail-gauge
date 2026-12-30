import { describe, expect, it } from "vitest";
import { builtinRules } from "../src/rules/registry.js";
import { findingsFor } from "./helpers.js";
import { fixtures } from "./rule-fixtures.js";

function assembleSecretFixture(): string {
  const key = ["AK", "IA"].join("") + "A".repeat(16);
  return `<!DOCTYPE html><html lang="en"><body><p>${key}</p></body></html>`;
}

describe("rule fixtures", () => {
  it("covers every built-in rule", () => {
    const missing = builtinRules.map((rule) => rule.meta.id).filter((id) => !fixtures[id]);
    expect(missing).toEqual([]);
  });

  for (const rule of builtinRules) {
    const fixture = fixtures[rule.meta.id];
    if (!fixture) continue;

    it(`${rule.meta.id} passes its clean fixture`, async () => {
      const findings = await findingsFor(rule.meta.id, fixture.pass.html, fixture.pass.options);
      expect(findings, findings.map((finding) => finding.message).join("\n")).toEqual([]);
    });

    it(`${rule.meta.id} fails its broken fixture`, async () => {
      const html = rule.meta.id === "security-secret" ? assembleSecretFixture() : fixture.fail.html;
      const findings = await findingsFor(rule.meta.id, html, fixture.fail.options);
      expect(findings.length).toBeGreaterThan(0);
    });
  }
});
