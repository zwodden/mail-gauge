import { allHrefs, defineRule, draftFromOffset, isUnsubscribe, visibleText } from "./helpers.js";
import { textContent } from "../parse/html.js";
import { detectPostalAddress } from "../compliance/address.js";
import type { Rule } from "../types.js";

export const complianceRules: Rule[] = [
  defineRule(
    {
      id: "compliance-unsubscribe",
      category: "compliance",
      severity: "warning",
      title: "Missing unsubscribe path",
      summary: "Marketing email needs a visible unsubscribe or preference link.",
      rationale: "Mailbox providers and anti-spam law expect a working opt-out in commercial mail.",
      fix: "Add the ESP unsubscribe merge tag and visible unsubscribe text in the footer.",
      limitations: "This looks for unsubscribe language and known merge tags. It cannot confirm the ESP will inject a working List-Unsubscribe header.",
    },
    (ctx) => {
      const haystack = `${ctx.source}\n${ctx.text ?? ""}`;
      const linked = allHrefs(ctx).some(({ element, href }) => isUnsubscribe(href) || isUnsubscribe(textContent(element)));
      if (linked || isUnsubscribe(haystack)) return [];
      return [draftFromOffset(ctx, 0, "No unsubscribe or preference link was found.")];
    },
  ),
  defineRule(
    {
      id: "compliance-address",
      category: "compliance",
      severity: "warning",
      title: "Missing physical address signal",
      summary: "Commercial email usually needs a physical postal address.",
      rationale: "CAN-SPAM and similar rules require a valid postal address in marketing mail.",
      fix: "Add the organisation's postal address in the footer.",
      limitations: "This is a heuristic for street, postal-code, PO box, known configured addresses, and ESP address tokens. It is not a legal determination and will miss some valid international formats.",
    },
    (ctx) => {
      const text = `${visibleText(ctx)}\n${ctx.text ?? ""}\n${ctx.source}`;
      if (detectPostalAddress(text, ctx.config.knownAddresses).found) return [];
      return [draftFromOffset(ctx, 0, "No physical postal address was detected in the footer.")];
    },
  ),
];
