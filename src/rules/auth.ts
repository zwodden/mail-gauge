import { receiverResults } from "../auth/results.js";
import { defineRule, draftFromOffset } from "./helpers.js";
import type { Rule } from "../types.js";

function requireAuth(ctx: { config: { auth: boolean }; auth?: unknown }): boolean {
  return ctx.config.auth && ctx.auth !== undefined;
}

export const authRules: Rule[] = [
  defineRule(
    {
      id: "auth-results",
      category: "authentication",
      severity: "warning",
      title: "Authentication-Results reports a failure",
      summary: "When an .eml includes Authentication-Results, PreMailCheck reports failing DKIM, SPF, or DMARC results.",
      rationale: "A received message can already say that authentication failed. That is useful even when DNS checks are off.",
      fix: "Inspect the Authentication-Results header and repair the failing mechanism.",
      limitations: "This reads the header only. It does not re-verify the signature. DNS checks stay off unless --auth is set.",
    },
    (ctx) => {
      const results = ctx.auth?.authenticationResults ?? [];
      const failing = results.flatMap((line) => receiverResults(line)?.results ?? [])
        .filter(({ result }) => ["fail", "softfail", "hardfail", "permerror", "temperror"].includes(result));
      if (failing.length === 0) return [];
      const methods = [...new Set(failing.map(({ method, result }) => `${method}=${result}`))];
      return [draftFromOffset(ctx, 0, `Authentication-Results reports a failure: ${methods.join(", ")}. Confirm the receiver and original headers.`)];

    },
  ),
  defineRule(
    {
      id: "auth-dkim",
      category: "authentication",
      severity: "error",
      title: "DKIM verification failed",
      summary: "With --auth, received .eml files are checked for a passing DKIM signature.",
      rationale: "DKIM helps authenticate the message. DMARC can also pass through aligned SPF.",
      fix: "Sign the message with a DKIM key published for the From domain, and keep the signed headers intact.",
      limitations: "DKIM verification needs DNS and is opt-in. Tests inject a resolver and do not use live DNS.",
    },
    (ctx) => {
      if (!requireAuth(ctx) || ctx.kind !== "eml" || !ctx.auth) return [];
      if (ctx.auth.dkim.some((entry) => entry.result === "pass")) return [];
      if (ctx.auth.dkim.some((entry) => entry.result === "temperror")) {
        return [draftFromOffset(ctx, 0, "DKIM temporarily unavailable. Retry verification.", { severity: "warning" })];
      }
      const detail = ctx.auth.dkim[0]?.result ?? "none";
      return [draftFromOffset(ctx, 0, `No passing DKIM signature was found (${detail}).`)];
    },
  ),
  defineRule(
    {
      id: "auth-spf",
      category: "authentication",
      severity: "warning",
      title: "SPF check failed or record missing",
      summary: "With --auth, PreMailCheck checks SPF for the sender domain.",
      rationale: "SPF authorises sending hosts. A missing record or fail result is a deliverability risk.",
      fix: "Publish a single SPF TXT record that includes every sending service.",
      limitations: "Message SPF needs the connecting IP. DNS-only mode only checks that an SPF record exists.",
    },
    (ctx) => {
      if (!requireAuth(ctx) || !ctx.auth?.spf) return [];
      const result = ctx.auth.spf.result;
      if (result === "pass" || result === "record" || result === "neutral") return [];
      if (result === "none") {
        return [draftFromOffset(ctx, 0, `No SPF record was found for ${ctx.auth.domain ?? "the sender domain"}.`)];
      }
      return [draftFromOffset(ctx, 0, `SPF result is ${result}${ctx.auth.spf.comment ? `: ${ctx.auth.spf.comment}` : ""}.`)];
    },
  ),
  defineRule(
    {
      id: "auth-dmarc",
      category: "authentication",
      severity: "error",
      title: "DMARC failed or is missing",
      summary: "With --auth, PreMailCheck checks DMARC policy and alignment.",
      rationale: "DMARC tells receivers what to do when SPF and DKIM do not align with the From domain.",
      fix: "Publish a DMARC record and align SPF or DKIM with the From domain.",
      limitations: "DNS-only mode reports the published policy. Alignment needs a full message and --auth.",
    },
    (ctx) => {
      if (!requireAuth(ctx) || !ctx.auth?.dmarc) return [];
      const result = ctx.auth.dmarc.result;
      if (result === "pass" || result === "record") return [];
      if (result === "temperror") return [draftFromOffset(ctx, 0, "DMARC lookup temporarily unavailable. Retry verification.", { severity: "warning" })];
      return [draftFromOffset(ctx, 0, `DMARC result is ${result}${ctx.auth.dmarc.policy ? ` (p=${ctx.auth.dmarc.policy})` : ""}.`)];
    },
  ),
  defineRule(
    {
      id: "auth-bimi",
      category: "authentication",
      severity: "info",
      title: "BIMI record missing or not usable",
      summary: "With --auth, PreMailCheck reports BIMI record status.",
      rationale: "BIMI can show a brand logo, but only after DMARC enforcement.",
      fix: "Publish a BIMI record with an SVG logo, and enforce DMARC if BIMI matters for this domain.",
      limitations: "BIMI is optional. A missing record is informational.",
    },
    (ctx) => {
      if (!requireAuth(ctx) || !ctx.auth?.bimi) return [];
      if (ctx.auth.bimi.result === "pass" || ctx.auth.bimi.result === "record") return [];
      return [draftFromOffset(ctx, 0, `BIMI result is ${ctx.auth.bimi.result}.`)];
    },
  ),
  defineRule(
    {
      id: "auth-alignment",
      category: "authentication",
      severity: "warning",
      title: "DMARC alignment missing",
      summary: "With --auth on a received message, SPF or DKIM must align with the From domain.",
      rationale: "Unaligned authentication does not satisfy DMARC.",
      fix: "Use a DKIM d= domain that aligns with From, or an aligned SPF domain.",
    },
    (ctx) => {
      if (!requireAuth(ctx) || ctx.auth?.mode !== "message") return [];
      const dkimAligned = ctx.auth.dkim.some((entry) => entry.result === "pass" && entry.aligned);
      const spfAligned = ctx.auth.spf?.result === "pass" && ctx.auth.spf.aligned;
      if (dkimAligned || spfAligned || ctx.auth.dmarc?.result === "pass") return [];
      return [draftFromOffset(ctx, 0, "Neither SPF nor DKIM aligned with the From domain.")];
    },
  ),
];
