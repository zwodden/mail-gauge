import { complianceBodyText, defineRule, draftFromOffset, hasUnsubscribePath } from "./helpers.js";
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
      limitations: "This detects likely unsubscribe destinations and known ESP link tags. It cannot confirm visibility in every client, reply-based opt-outs, ESP-injected footers, or whether a destination actually honors requests.",
    },
    (ctx) => {
      if (hasUnsubscribePath(ctx)) return [];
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
      const text = complianceBodyText(ctx);
      if (detectPostalAddress(text, ctx.config.knownAddresses).found) return [];
      return [draftFromOffset(ctx, 0, "No physical postal address was detected in the footer.")];
    },
  ),
];
