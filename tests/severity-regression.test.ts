import { describe, expect, it } from "vitest";
import { checkHtml, runRule } from "../src/engine.js";
import { shell } from "./helpers.js";

describe("explicit severity overrides", () => {
  const html = shell("<p>Field notes</p>");
  const options = { kind: "eml" as const, headers: { from: "news@quiet-orbit.example", "reply-to": "invalid" } };

  it("uses the rule-specific default when no override was specified", async () => {
    const findings = await runRule("eml-reply-to", html, options);
    expect(findings[0]?.severity).toBe("warning");
  });
  it("honors explicit rule severity in both API entry points", async () => {
    const rules = { "eml-reply-to": "info" as const };
    const allFindings = (await checkHtml(html, { ...options, rules })).findings;
    expect(allFindings.find((finding) => finding.ruleId === "eml-reply-to")?.severity).toBe("info");
    expect((await runRule("eml-reply-to", html, { ...options, rules }))[0]?.severity).toBe("info");
  });
});
