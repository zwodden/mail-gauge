import { defineRule, draftFromOffset } from "./helpers.js";
import { headerValue } from "../parse/eml.js";
import type { Rule } from "../types.js";

function requireEml(ctx: { kind: string; headers?: Record<string, string> }): boolean {
  return ctx.kind === "eml" && ctx.headers !== undefined;
}

export const emlRules: Rule[] = [
  defineRule(
    {
      id: "eml-from",
      category: "headers",
      severity: "error",
      title: "Missing or invalid From header",
      summary: "A message needs a From header with a mailbox.",
      rationale: "Receivers reject or distrust mail without a usable From address.",
      fix: "Set From to a mailbox on the sending domain, for example Harbor and Pine <news@harborpine.example>.",
    },
    (ctx) => {
      if (!requireEml(ctx)) return [];
      const from = headerValue(ctx.headers, "from") ?? "";
      if (/@/.test(from)) return [];
      return [draftFromOffset(ctx, 0, "EML is missing a usable From header.")];
    },
  ),
  defineRule(
    {
      id: "eml-reply-to",
      category: "headers",
      severity: "info",
      title: "Reply-To differs from From",
      summary: "When Reply-To is present, it should be intentional and well-formed.",
      rationale: "A mismatched or broken Reply-To sends replies to the wrong place.",
      fix: "Use a monitored mailbox in Reply-To, or omit the header.",
    },
    (ctx) => {
      if (!requireEml(ctx)) return [];
      const replyTo = headerValue(ctx.headers, "reply-to");
      if (!replyTo) return [];
      if (!/@/.test(replyTo)) {
        return [draftFromOffset(ctx, 0, "Reply-To is present but does not contain a mailbox.", { severity: "warning" })];
      }
      const from = headerValue(ctx.headers, "from") ?? "";
      const mailbox = (value: string) => (value.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] ?? value).toLowerCase();
      if (from && mailbox(replyTo) !== mailbox(from)) {
        return [draftFromOffset(ctx, 0, "Reply-To differs from From. Confirm that replies should go to a different mailbox.")];
      }
      return [];
    },
  ),
  defineRule(
    {
      id: "eml-list-unsubscribe",
      category: "headers",
      severity: "warning",
      title: "Missing List-Unsubscribe header",
      summary: "Marketing messages should include List-Unsubscribe.",
      rationale: "Mailbox providers use List-Unsubscribe, together with a visible footer link, for one-click opt-out.",
      fix: "Add List-Unsubscribe with an https URL, and optionally a mailto URI.",
      limitations: "HTML-only checks cannot see MIME headers. This rule runs only for .eml input.",
    },
    (ctx) => {
      if (!requireEml(ctx)) return [];
      if (headerValue(ctx.headers, "list-unsubscribe")) return [];
      return [draftFromOffset(ctx, 0, "EML is missing a List-Unsubscribe header.")];
    },
  ),
  defineRule(
    {
      id: "eml-one-click",
      category: "headers",
      severity: "warning",
      title: "Missing one-click unsubscribe",
      summary: "RFC 8058 one-click unsubscribe needs List-Unsubscribe-Post: List-Unsubscribe=One-Click and an https URI.",
      rationale: "Gmail and Yahoo bulk-sender rules expect one-click unsubscribe on marketing mail.",
      fix: "Add List-Unsubscribe with an https URI and List-Unsubscribe-Post: List-Unsubscribe=One-Click. Cover both headers with DKIM.",
      limitations: "Mail Gauge checks header presence and syntax. It cannot verify the DKIM signature or the POST endpoint.",
    },
    (ctx) => {
      if (!requireEml(ctx)) return [];
      const list = headerValue(ctx.headers, "list-unsubscribe") ?? "";
      const post = headerValue(ctx.headers, "list-unsubscribe-post") ?? "";
      if (!list) return [];
      const hasHttps = /<https:\/\//i.test(list);
      const hasOneClick = /^List-Unsubscribe=One-Click$/i.test(post.trim());
      if (hasHttps && hasOneClick) return [];
      return [
        draftFromOffset(
          ctx,
          0,
          "One-click unsubscribe is incomplete. RFC 8058 needs an https URI in List-Unsubscribe and List-Unsubscribe-Post: List-Unsubscribe=One-Click.",
        ),
      ];
    },
  ),
];
