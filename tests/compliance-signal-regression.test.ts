import { describe, expect, it } from "vitest";
import { findingsFor, shell } from "./helpers.js";
import { runCompliance } from "../src/compliance/engine.js";
import { isUnsubscribe } from "../src/rules/helpers.js";

describe("compliance signals are not mere source keywords", () => {
  for (const body of ["<!-- unsubscribe -->", "<p>Unsubscribe</p>", "<p>Terms apply *</p>", '<a href="#">Unsubscribe</a>', '<div hidden><a href="https://quiet-orbit.example/unsubscribe">Unsubscribe</a></div>']) {
    it(`flags a missing destination in ${body}`, async () => {
      const html = shell(body);
      expect(await findingsFor("compliance-unsubscribe", html, { text: "Unsubscribe at https://quiet-orbit.example/unsubscribe" })).not.toEqual([]);
      const result = runCompliance(html, { jurisdictions: ["can-spam"], messageType: "marketing" });
      expect(result.findings.some((finding) => finding.requirement === "unsubscribe")).toBe(true);
    });
  }

  it("recognizes valid URL, mailto, and template destinations", async () => {
    for (const href of ["https://quiet-orbit.example/leave", "mailto:leave@quiet-orbit.example", "{{system.unsubscribeLink}}", "%%unsub_center_url%%", "*|UNSUB|*", "{% unsubscribe_link %}", "*|UPDATE_PROFILE|*"]) {
      expect(await findingsFor("compliance-unsubscribe", shell(`<a href="${href}">Unsubscribe</a>`))).toEqual([]);
    }
    expect(await findingsFor("compliance-unsubscribe", shell("<p>{% unsubscribe %}</p>"))).toEqual([]);
    expect(isUnsubscribe("*")).toBe(false);
  });

  it("does not count an address present only in a comment, attribute or text part", async () => {
    const address = "18 Fictional Lane, Imaginary City, NY 12345";
    const html = shell(`<!-- ${address} --><p data-address="${address}">Field notes</p>`);
    expect(await findingsFor("compliance-address", html, { text: address })).not.toEqual([]);
    expect(await findingsFor("compliance-address", shell(`<p>${address}</p>`))).toEqual([]);
    expect(await findingsFor("compliance-address", shell("<p>*|LIST:ADDRESS|*</p>"))).toEqual([]);
  });

  it("does not schedule live requests for opaque unsubscribe destinations", async () => {
    const html = shell('<a href="https://quiet-orbit.example/r/abc">Unsubscribe</a>');
    expect(await findingsFor("link-live", html, { liveLinks: true })).toEqual([]);
  });
});
