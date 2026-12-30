import { expect, it } from "vitest";
import { shell, findingsFor } from "./helpers.js";

it("recognizes literal HubL defaults in filters and personalization calls", async () => {
  for (const token of ['{{ contact.firstname|default("friend") }}', "{{ personalization_token('contact.firstname', 'friend') }}"]) {
    const html = shell(`<p>Hello ${token},</p>`);
    expect(await findingsFor("template-fallback", html)).toEqual([]);
    expect(await findingsFor("template-scenario-empty", html, { scenarios: true })).toEqual([]);
  }
  const empty = shell('<p>Hello {{ contact.firstname|default("") }},</p>');
  expect(await findingsFor("template-fallback", empty)).not.toEqual([]);
});

it("does not block on approximated account defaults or AMPscript logic", async () => {
  for (const field of ["*|FNAME|*", "%%=v(@firstName)=%%"]) {
    const findings = await findingsFor("template-scenario-empty", shell(`<p>Hi ${field},</p>`), { scenarios: true });
    expect(findings[0]?.severity).toBe("warning");
    expect(findings[0]?.message).toContain("simulation");
  }
});
