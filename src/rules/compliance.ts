import { allHrefs, defineRule, draftFromOffset, isUnsubscribe, visibleText } from "./helpers.js";
import { textContent } from "../parse/html.js";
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
      limitations: "This is a heuristic search for street, suite, PO box, or postal-code patterns. It is not a legal determination.",
    },
    (ctx) => {
      const text = `${visibleText(ctx)}\n${ctx.text ?? ""}`;
      const hasAddress =
        /\b\d{1,5}\s+[A-Za-z0-9.'-]+\s+(street|st|avenue|ave|road|rd|lane|ln|boulevard|blvd|drive|dr|way|court|ct)\b/i.test(text) ||
        /\bP\.?\s*O\.?\s*Box\s+\d+/i.test(text) ||
        /\b\d{5}(?:-\d{4})?\b/.test(text) && /\b(street|st|avenue|ave|road|suite|floor)\b/i.test(text);
      if (hasAddress) return [];
      return [draftFromOffset(ctx, 0, "No physical postal address was detected in the footer.")];
    },
  ),
];
