import { expect, it } from "vitest";
import { renderTemplateVariant } from "../src/templating/execute.js";
import { MAX_HTML_BYTES } from "../src/limits.js";

it("enforces the same input, clock and output limits for the Velocity subset", async () => {
  expect(await renderTemplateVariant("Hello $person.first", "velocity", { person: { first: "River" } })).toBe("Hello River");
  expect(await renderTemplateVariant("$!person.constructor", "velocity", { person: {} })).toBe("");
  await expect(renderTemplateVariant("🌱", "velocity", {}, { timeoutMs: 2000, maxOutputBytes: 3 })).rejects.toThrow(/output limit/);
  await expect(renderTemplateVariant("hello", "velocity", {}, { timeoutMs: 0, maxOutputBytes: 4 })).rejects.toThrow(/positive/);
  await expect(renderTemplateVariant("a".repeat(MAX_HTML_BYTES + 1), "velocity", {})).rejects.toThrow(/limit/);
  await expect(renderTemplateVariant("hello", "velocity", {}, { timeoutMs: 1, maxOutputBytes: 12 })).rejects.toThrow(/exceeded/);
});
