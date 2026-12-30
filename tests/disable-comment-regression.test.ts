import { describe, expect, it } from "vitest";
import { checkHtml } from "../src/engine.js";
import { findingsFor, shell } from "./helpers.js";

describe("suppression directives", () => {
  it("does not mistake body text or attribute text for directives", async () => {
    for (const prefix of [
      "<p>mail-gauge-disable-file security-script</p>",
      '<p title="<!-- mail-gauge-disable-file security-script -->">Field notes</p>',
      '<style>/* mail-gauge-disable-file security-script */</style>',
    ]) {
      expect(await findingsFor("security-script", shell(prefix + "<script>void 0</script>"))).not.toEqual([]);
    }
  });
  it("respects explicit comments and reports file-disabled coverage as skipped", async () => {
    const html = shell("<!-- mail-gauge-disable-file security-script --><script>void 0</script>");
    const result = await checkHtml(html);
    expect(result.findings.some((finding) => finding.ruleId === "security-script")).toBe(false);
    expect(result.coverage.rulesRun.includes("security-script")).toBe(false);
    expect(result.coverage.rulesSkipped.some((rule) => rule.id === "security-script")).toBe(true);
  });
  it("retains next-line and range directives", async () => {
    const href = '<a href="#">Read</a>';
    const html = shell(`<!-- mail-gauge-disable-next-line link-empty -->\n${href}\n${href}\n<!-- mail-gauge-disable link-empty -->\n${href}\n<!-- mail-gauge-enable link-empty -->\n${href}`);
    expect((await findingsFor("link-empty", html)).length).toBe(2);
  });
});
