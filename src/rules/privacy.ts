import { allHrefs, defineRule, draftFromElement, draftFromOffset } from "./helpers.js";
import { getAttr } from "../parse/html.js";
import type { Rule } from "../types.js";

const PIXEL = /(?:pixel|track|open|beacon|\/wf\/open|\/trk)/i;
const PERSONAL_QUERY = /(?:^|[?&])(?:email|e-mail|firstname|first_name|lastname|last_name|phone|mobile)=/i;

function regionOf(ctx: { config: { region?: string } }): string {
  return ctx.config.region ?? "none";
}

export const privacyRules: Rule[] = [
  defineRule(
    {
      id: "privacy-tracking-pixel",
      category: "privacy",
      severity: "warning",
      title: "Tracking pixel signal",
      summary: "Flags likely open-tracking pixels. This is a privacy signal, not legal advice.",
      rationale: "A 1x1 image can record an open. Some regions expect a consent signal before that happens.",
      fix: "Confirm the pixel is intended, and document the consent basis for the selected region.",
      limitations: "Region profiles change the severity of the signal. They do not decide whether tracking is lawful.",
    },
    (ctx) => {
      const region = regionOf(ctx);
      if (region === "none") return [];
      return ctx.parsed.elements
        .filter((element) => element.tagName === "img")
        .filter((element) => {
          const src = getAttr(element, "src") ?? "";
          const width = getAttr(element, "width") ?? "";
          const height = getAttr(element, "height") ?? "";
          return PIXEL.test(src) || ((width === "1" || width === "0") && (height === "1" || height === "0"));
        })
        .map((element) =>
          draftFromElement(element, `Privacy signal (${region}): possible tracking pixel.`, {
            severity: region === "eu" || region === "uk" ? "warning" : "info",
          }),
        );
    },
  ),
  defineRule(
    {
      id: "privacy-prefilled-link",
      category: "privacy",
      severity: "warning",
      title: "Prefilled personal data in a link",
      summary: "Flags links that put an email address, name, or phone number in the query string. This is a privacy signal, not legal advice.",
      rationale: "Query strings are copied into logs, analytics, and forwarded messages.",
      fix: "Remove personal data from the URL, or use a non-identifying token.",
      limitations: "The rule looks for common parameter names. It does not classify every identifier.",
    },
    (ctx) => {
      const region = regionOf(ctx);
      if (region === "none") return [];
      return allHrefs(ctx)
        .filter(({ href }) => PERSONAL_QUERY.test(href) || /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(href))
        .map(({ element, href }) =>
          draftFromElement(element, `Privacy signal (${region}): link contains personal data: ${href.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted]")}`),
        );
    },
  ),
  defineRule(
    {
      id: "privacy-region-note",
      category: "privacy",
      severity: "info",
      title: "Privacy region profile",
      summary: "Records which privacy region profile was used. The result is a signal, not legal advice.",
      rationale: "A reviewer needs to know which profile produced the privacy findings.",
      fix: "Pass --region eu, uk, us, or ca when those signals should run.",
    },
    (ctx) => {
      const region = regionOf(ctx);
      if (region === "none") return [];
      return [draftFromOffset(ctx, 0, `Privacy signals used the ${region} region profile. This is not legal advice.`)];
    },
  ),
];
