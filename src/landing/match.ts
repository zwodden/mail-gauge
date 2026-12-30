import { fetchPublicPage } from "../live/check.js";
import type { CampaignBrief } from "../types.js";

export interface LandingMatch {
  url: string;
  ok: boolean;
  findings: string[];
}

const SOFT_404 = /\b(?:404|page not found|not found|no longer available|doesn't exist|does not exist)\b/i;

export function expectedLandingFacts(html: string, brief?: CampaignBrief): string[] {
  const facts = new Set<string>();
  for (const price of brief?.prices ?? []) facts.add(price);
  for (const code of brief?.offerCodes ?? []) facts.add(code);
  for (const item of brief?.dates ?? []) facts.add(typeof item === "string" ? item : item.text);
  for (const match of html.matchAll(/[$€£]\s?\d[\d,.]*/g)) facts.add(match[0].replace(/\s+/g, ""));
  for (const match of html.matchAll(/\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}(?:,\s+\d{4})?\b/g)) {
    facts.add(match[0]);
  }
  return [...facts];
}

export function pageText(html: string): string {
  return html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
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
  const text = pageText(page.text ?? "");
  if (SOFT_404.test(text) || SOFT_404.test(page.text ?? "")) {
    findings.push(`Landing page looks like a soft 404: ${url}`);
  }
  for (const fact of expectedLandingFacts(emailHtml, brief)) {
    if (!text.includes(fact) && !(page.text ?? "").includes(fact)) {
      findings.push(`Landing page is missing "${fact}" from the email or brief.`);
    }
  }
  return { url, ok: findings.length === 0, findings };
}
