import { describe, expect, it } from "vitest";
import { collectInventory } from "../src/inventory/collect.js";

describe("inventory handles author-supplied URL encoding", () => {
  it("does not abort on malformed UTM percent escapes", () => {
    const result = collectInventory('<a href="https://quiet-orbit.example/notes?utm_campaign=%E0%A4%A">Notes</a>');
    expect(result.links.length).toBe(1);
    expect(result.links[0]?.issues.some((issue) => issue.message.includes("malformed percent encoding"))).toBe(true);
  });
  it("accepts a correctly encoded literal percent", () => {
    const result = collectInventory('<a href="https://quiet-orbit.example/notes?utm_campaign=100%25">Notes</a>');
    expect(result.links[0]?.utm.utm_campaign).toBe("100%");
    expect(result.links[0]?.issues.some((issue) => issue.message.includes("malformed percent encoding"))).toBe(false);
  });
  it("decodes query plus signs as spaces", () => {
    const result = collectInventory('<a href="https://quiet-orbit.example/notes?utm_campaign=winter+notes">Notes</a>');
    expect(result.links[0]?.utm.utm_campaign).toBe("winter notes");
    expect(result.links[0]?.issues.some((issue) => issue.message.includes("contains a space"))).toBe(true);
  });
});
