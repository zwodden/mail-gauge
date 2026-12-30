import { allHrefs, defineRule, isUnsubscribe } from "./helpers.js";
import { getAttr, textContent } from "../parse/html.js";
import { MAX_LIVE_URLS } from "../limits.js";
import type { Rule } from "../types.js";

export const liveRules: Rule[] = [
  defineRule(
    {
      id: "link-live",
      category: "links",
      severity: "error",
      title: "Live link check",
      summary: "When enabled, public http(s) links are requested with SSRF protections.",
      rationale: "A 404 or timeout is a broken campaign even when the HTML looks valid.",
      fix: "Repair or replace the failing URL.",
      limitations: "Live checks are off by default. Unsubscribe and one-click links are never requested. Private, local, and metadata hosts are refused. Some servers reject automated HEAD requests.",
    },
    async (ctx) => {
      if (!ctx.config.liveLinks) return [];
      const urls = new Set<string>();
      for (const { element, href } of allHrefs(ctx)) {
        if (isUnsubscribe(href) || isUnsubscribe(textContent(element))) continue;
        if (/^https?:\/\//i.test(href)) urls.add(href);
      }
      for (const image of ctx.parsed.elements.filter((element) => element.tagName === "img")) {
        const src = getAttr(image, "src") ?? "";
        if (/^https?:\/\//i.test(src)) urls.add(src);
      }
      const { checkLiveUrl } = await import("../live/check.js");
      const findings = [];
      for (const url of [...urls].slice(0, MAX_LIVE_URLS)) {
        const result = await checkLiveUrl(url);
        if (result.skipped && /Private, local, or metadata/i.test(result.reason ?? "")) {
          findings.push({
            message: `Live check refused ${url}: ${result.reason}`,
            line: 1,
            column: 1,
          });
          continue;
        }
        if (!result.ok) {
          findings.push({
            message: `Live check failed for ${url}: ${result.reason ?? "unknown error"}`,
            line: 1,
            column: 1,
          });
        }
      }
      return findings;
    },
  ),
];
