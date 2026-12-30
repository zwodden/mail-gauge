import { describe, expect, it } from "vitest";
import { findingsFor, shell } from "./helpers.js";

describe("literal and templated link destinations", () => {
  it("uses the actual href rather than a data-href", async () => {
    const html = shell('<a data-href="/draft" href="https://quiet-orbit.example/notes">Read</a>');
    expect(await findingsFor("link-relative", html)).toEqual([]);
  });

  it("recognizes entity-encoded absolute and script schemes", async () => {
    expect(await findingsFor("link-relative", shell('<a href="https&#58;//quiet-orbit.example/notes">Read</a>'))).toEqual([]);
    expect(await findingsFor("link-javascript", shell('<a href="java&#115;cript:void(0)">Read</a>'))).not.toEqual([]);
  });

  it("preserves platform URL tokens without assuming they are literal relative links", async () => {
    for (const href of ["%%unsub_center_url%%", "{{system.unsubscribeLink}}", "*|UNSUB|*", "{% unsubscribe_link %}"]) {
      expect(await findingsFor("link-relative", shell(`<a href="${href}">Unsubscribe</a>`))).toEqual([]);
    }
    expect(await findingsFor("link-relative", shell('<a href="/notes">Read</a>'))).not.toEqual([]);
  });
});
