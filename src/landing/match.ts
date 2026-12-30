import { fetchPublicPage } from "../live/check.js";
import type { CampaignBrief } from "../types.js";
import { compareLandingContent } from "./facts.js";
export { expectedLandingFacts, pageText } from "./facts.js";

export interface LandingMatch {
  url: string;
  ok: boolean;
  findings: string[];
}

export async function matchLandingPage(
  url: string,
  emailHtml: string,
  brief: CampaignBrief | undefined,
  fetcher: typeof fetchPublicPage = fetchPublicPage,
): Promise<LandingMatch> {
  const page = await fetcher(url);
  const findings: string[] = [];
  if (!page.ok) {
    findings.push(page.reason ?? `Landing page request failed for ${url}.`);
    return { url, ok: false, findings };
  }
  const comparison = compareLandingContent(emailHtml, page.text ?? "", brief);
  if (comparison.soft404) findings.push(`Landing page looks like a soft 404: ${url}`);
  if (!comparison.facts.length) findings.push("No price, date or offer-code facts were available to compare.");
  for (const fact of comparison.facts) {
    if (!fact.present) findings.push(`Landing page is missing "${fact.value}" from the email or brief.`);
  }
  return { url, ok: findings.length === 0, findings };
}
