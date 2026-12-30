import { allHrefs, defineRule, draftFromOffset, visibleText } from "./helpers.js";
import { briefMismatches, briefOfferExpired, expiredOffers, staleCopyrightYears, weekdayMismatches } from "../brief/check.js";
import type { Rule } from "../types.js";

function hostAllowed(href: string, domains: string[]): boolean {
  try {
    const host = new URL(href).hostname.toLowerCase();
    return domains.some((domain) => host === domain.toLowerCase() || host.endsWith(`.${domain.toLowerCase()}`));
  } catch {
    return true;
  }
}

export const reviewRules: Rule[] = [
  defineRule(
    {
      id: "brief-match",
      category: "brief",
      severity: "error",
      title: "Campaign brief mismatch",
      summary: "The email is checked against a brief of expected dates, prices, offer codes, links, and required or forbidden text.",
      rationale: "A reviewer signs off the brief, then the HTML drifts: the price changes, the code is mistyped, or a required line disappears.",
      fix: "Update the email so every brief item is present and no forbidden text remains.",
    },
    (ctx) => {
      if (!ctx.brief) return [];
      const problems = briefMismatches(ctx.source, allHrefs(ctx).map((item) => item.href), ctx.brief);
      if (briefOfferExpired(ctx.brief, ctx.now)) {
        problems.push(`Brief offer expired on ${ctx.brief.offerExpires}.`);
      }
      return problems.map((message) => draftFromOffset(ctx, 0, message));
    },
  ),
  defineRule(
    {
      id: "brief-weekday-date",
      category: "brief",
      severity: "error",
      title: "Weekday does not match the date",
      summary: "A named weekday must match the calendar date beside it.",
      rationale: "Friday, October 16 is wrong when that date is a Thursday, and recipients notice.",
      fix: "Correct the weekday or the date. Pass --now so the year is unambiguous in tests.",
      limitations: "When the year is omitted, PreMailCheck uses the year of --now or the current year.",
    },
    (ctx) =>
      weekdayMismatches(`${ctx.subject ?? ""}\n${ctx.source}`, ctx.now).map((mention) =>
        draftFromOffset(ctx, mention.index, `"${mention.text}" names the wrong weekday.`),
      ),
  ),
  defineRule(
    {
      id: "brief-expired-offer",
      category: "brief",
      severity: "error",
      title: "Expired offer date",
      summary: "Offer end dates in the copy must still be in the future.",
      rationale: "An email that says the offer ends last week trains recipients to ignore the deadline.",
      fix: "Remove the expired offer or update the end date.",
    },
    (ctx) =>
      expiredOffers(`${ctx.subject ?? ""}\n${visibleText(ctx)}`, ctx.now).map((mention) =>
        draftFromOffset(ctx, 0, `Offer date is already past: ${mention.text}`),
      ),
  ),
  defineRule(
    {
      id: "brief-copyright-year",
      category: "brief",
      severity: "warning",
      title: "Stale copyright year",
      summary: "The footer copyright year should be the current year.",
      rationale: "A previous year in the footer is a common leftover from last season's template.",
      fix: "Update the copyright year.",
    },
    (ctx) =>
      staleCopyrightYears(ctx.source, ctx.now).map((item) =>
        draftFromOffset(ctx, item.index, `Copyright year ${item.year} is earlier than ${ctx.now.getUTCFullYear()}.`),
      ),
  ),
  defineRule(
    {
      id: "template-branch-coverage",
      category: "templating",
      severity: "warning",
      title: "Conditional branch was not exercised",
      summary: "With --branches, PreMailCheck generates scenarios for Liquid, Handlebars, and the Velocity subset and reports uncovered branches.",
      rationale: "A branch that never renders in review can ship a broken else path.",
      fix: "Add a scenario that takes the uncovered branch, or simplify the condition.",
      limitations: "Coverage follows the documented Liquid, Handlebars, and Velocity subset. It does not execute every ESP dialect.",
    },
    (ctx) =>
      (ctx.branchCoverage?.branches ?? [])
        .filter((branch) => !branch.covered)
        .map((branch) => draftFromOffset(ctx, 0, `Uncovered branch: ${branch.label}`)),
  ),
  defineRule(
    {
      id: "policy-approved-domain",
      category: "policy",
      severity: "error",
      title: "Link host is outside the approved domains",
      summary: "When policy.approvedDomains is set, http(s) links must use those hosts.",
      rationale: "A campaign should not send recipients to an unapproved domain.",
      fix: "Point the link at an approved domain, or add the domain to the policy.",
    },
    (ctx) => {
      const domains = ctx.config.policy?.approvedDomains ?? [];
      if (domains.length === 0) return [];
      return allHrefs(ctx)
        .filter(({ href }) => /^https?:\/\//i.test(href) && !hostAllowed(href, domains))
        .map(({ href }) => ({
          message: `Link host is not approved: ${href}`,
          line: 1,
          column: 1,
          snippet: href,
        }));
    },
  ),
  defineRule(
    {
      id: "policy-footer-link",
      category: "policy",
      severity: "error",
      title: "Required footer link is missing",
      summary: "When policy.requiredFooterLinks is set, each URL must appear in the email.",
      rationale: "Team policy often requires unsubscribe and preference links even when the legal minimum is only unsubscribe.",
      fix: "Add the required footer link.",
    },
    (ctx) => {
      const required = ctx.config.policy?.requiredFooterLinks ?? [];
      const hrefs = allHrefs(ctx).map((item) => item.href);
      return required
        .filter((link) => !hrefs.some((href) => href === link || href.startsWith(link)))
        .map((link) => draftFromOffset(ctx, 0, `Required footer link is missing: ${link}`));
    },
  ),
  defineRule(
    {
      id: "policy-utm",
      category: "policy",
      severity: "warning",
      title: "UTM value does not match the naming pattern",
      summary: "When policy.utm patterns are set, matching query parameters must satisfy those regular expressions.",
      rationale: "Inconsistent campaign names break reporting.",
      fix: "Rename the UTM value to match the team pattern.",
    },
    (ctx) => {
      const patterns = ctx.config.policy?.utm;
      if (!patterns) return [];
      const findings = [];
      for (const { href } of allHrefs(ctx)) {
        let url: URL;
        try {
          url = new URL(href);
        } catch {
          continue;
        }
        for (const key of ["source", "medium", "campaign", "content", "term"] as const) {
          const pattern = patterns[key];
          const value = url.searchParams.get(`utm_${key}`);
          if (!pattern || value === null) continue;
          if (!new RegExp(pattern).test(value)) {
            findings.push(draftFromOffset(ctx, 0, `utm_${key} "${value}" does not match ${pattern}.`));
          }
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "policy-banned-word",
      category: "policy",
      severity: "error",
      title: "Banned word",
      summary: "When policy.bannedWords is set, those words must not appear in the email.",
      rationale: "Legal or brand review often bans specific claims.",
      fix: "Remove the banned word.",
    },
    (ctx) => {
      const words = ctx.config.policy?.bannedWords ?? [];
      const text = `${ctx.subject ?? ""} ${visibleText(ctx)}`.toLowerCase();
      return words
        .filter((word) => word && text.includes(word.toLowerCase()))
        .map((word) => draftFromOffset(ctx, 0, `Banned word found: ${word}`));
    },
  ),
];
