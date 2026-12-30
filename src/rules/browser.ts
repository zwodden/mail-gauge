import { defineRule, draftFromOffset } from "./helpers.js";
import type { Rule } from "../types.js";

function issuesFor(ctx: { browserIssues?: Array<{ ruleId: string; message: string }> }, ruleId: string) {
  return (ctx.browserIssues ?? []).filter((issue) => issue.ruleId === ruleId);
}

export const browserRules: Rule[] = [
  defineRule(
    {
      id: "browser-overflow",
      category: "browser",
      severity: "warning",
      title: "Horizontal overflow in a browser engine",
      summary: "Optional Playwright checks look for content wider than a mobile or desktop viewport.",
      rationale: "Overflow causes horizontal scrolling in Apple Mail, Gmail web, and other browser-engine clients.",
      fix: "Constrain widths and allow images and tables to shrink.",
      limitations: "This approximates browser-engine clients. It is not Outlook desktop rendering. Network access is blocked by default.",
    },
    (ctx) => issuesFor(ctx, "browser-overflow").map((issue) => draftFromOffset(ctx, 0, issue.message)),
  ),
  defineRule(
    {
      id: "browser-overlap",
      category: "browser",
      severity: "warning",
      title: "Overlapping text in a browser engine",
      summary: "Optional browser checks flag visible text boxes that overlap.",
      rationale: "Overlapping text is unreadable even when the HTML looks valid.",
      fix: "Remove absolute positioning or fixed heights that collide at the tested widths.",
      limitations: "Browser-engine approximation only. Not Outlook desktop.",
    },
    (ctx) => issuesFor(ctx, "browser-overlap").map((issue) => draftFromOffset(ctx, 0, issue.message)),
  ),
  defineRule(
    {
      id: "browser-clipped-text",
      category: "browser",
      severity: "warning",
      title: "Clipped text in a browser engine",
      summary: "Optional browser checks flag text cut off by overflow:hidden.",
      rationale: "A fixed height or nowrap rule can hide the offer or the unsubscribe line.",
      fix: "Allow the text to wrap, or increase the container.",
    },
    (ctx) => issuesFor(ctx, "browser-clipped-text").map((issue) => draftFromOffset(ctx, 0, issue.message)),
  ),
  defineRule(
    {
      id: "browser-tiny-text",
      category: "browser",
      severity: "warning",
      title: "Tiny rendered text",
      summary: "Optional browser checks flag rendered text smaller than 12px.",
      rationale: "Computed size can shrink after client CSS even when the source looked larger.",
      fix: "Keep body and footer text at 12px or larger at mobile and desktop widths.",
    },
    (ctx) => issuesFor(ctx, "browser-tiny-text").map((issue) => draftFromOffset(ctx, 0, issue.message)),
  ),
  defineRule(
    {
      id: "browser-tap-target",
      category: "browser",
      severity: "warning",
      title: "Small tap target",
      summary: "Optional mobile browser checks flag links smaller than 44×44 CSS pixels.",
      rationale: "Small tap targets are hard to use on a phone.",
      fix: "Increase padding on links and buttons.",
    },
    (ctx) => issuesFor(ctx, "browser-tap-target").map((issue) => draftFromOffset(ctx, 0, issue.message)),
  ),
  defineRule(
    {
      id: "browser-dark-contrast",
      category: "browser",
      severity: "warning",
      title: "Dark-mode contrast in a browser engine",
      summary: "Optional browser checks recompute contrast under prefers-color-scheme: dark.",
      rationale: "A light-mode pass can still fail after a browser client applies dark colours.",
      fix: "Set dark-mode colours that keep text at 4.5:1 against the dark background.",
      limitations: "Gmail and Outlook apply their own dark-mode transforms. This is a Chromium approximation.",
    },
    (ctx) => issuesFor(ctx, "browser-dark-contrast").map((issue) => draftFromOffset(ctx, 0, issue.message)),
  ),
];
