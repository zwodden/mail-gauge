import type { CampaignBrief } from "../types.js";

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS: Record<string, number> = {
  january: 0, february: 1, march: 2, april: 3, may: 4, june: 5,
  july: 6, august: 7, september: 8, october: 9, november: 10, december: 11,
  jan: 0, feb: 1, mar: 2, apr: 3, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11,
};

export interface DateMention {
  text: string;
  weekday?: string;
  date: Date;
  index: number;
}

function utcDate(year: number, month: number, day: number): Date | undefined {
  const date = new Date(Date.UTC(year, month, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month || date.getUTCDate() !== day) {
    return undefined;
  }
  return date;
}

export function findDateMentions(source: string, now: Date): DateMention[] {
  const mentions: DateMention[] = [];
  const year = now.getUTCFullYear();
  const named = /\b(?:(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday),?\s+)?(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\b/gi;
  for (const match of source.matchAll(named)) {
    const month = MONTHS[match[2]!.toLowerCase()];
    const day = Number(match[3]);
    const mentionedYear = match[4] ? Number(match[4]) : year;
    if (month === undefined) continue;
    const date = utcDate(mentionedYear, month, day);
    if (!date) continue;
    mentions.push({
      text: match[0],
      weekday: match[1]?.toLowerCase(),
      date,
      index: match.index ?? 0,
    });
  }
  const iso = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
  for (const match of source.matchAll(iso)) {
    const date = utcDate(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    if (!date) continue;
    mentions.push({ text: match[0], date, index: match.index ?? 0 });
  }
  return mentions;
}

export function weekdayMismatches(source: string, now: Date): DateMention[] {
  return findDateMentions(source, now).filter((mention) => {
    if (!mention.weekday) return false;
    return WEEKDAYS[mention.date.getUTCDay()] !== mention.weekday;
  });
}

export function expiredOffers(source: string, now: Date): DateMention[] {
  const pattern = /\b(?:offer\s+)?(?:ends|expires|expiry|valid\s+(?:through|until)|until)\b[:\s]+([^.<\n]{0,40})/gi;
  const expired: DateMention[] = [];
  for (const match of source.matchAll(pattern)) {
    const window = match[1] ?? "";
    const mentions = findDateMentions(window, now);
    for (const mention of mentions) {
      if (mention.date.getTime() < Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) {
        expired.push({ ...mention, text: `${match[0].trim()}`, index: match.index ?? 0 });
      }
    }
  }
  return expired;
}

export function staleCopyrightYears(source: string, now: Date): Array<{ year: number; index: number; text: string }> {
  const found: Array<{ year: number; index: number; text: string }> = [];
  const pattern = /(?:©|&copy;|copyright)\s*(?:\d{4}\s*[-–]\s*)?(\d{4})/gi;
  for (const match of source.matchAll(pattern)) {
    const year = Number(match[1]);
    if (year < now.getUTCFullYear()) {
      found.push({ year, index: match.index ?? 0, text: match[0] });
    }
  }
  return found;
}

export function briefMismatches(source: string, hrefs: string[], brief: CampaignBrief): string[] {
  const text = source.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const problems: string[] = [];
  for (const item of brief.dates ?? []) {
    const expected = typeof item === "string" ? item : item.text;
    if (!text.includes(expected) && !source.includes(expected)) {
      problems.push(`Brief date "${expected}" is missing.`);
    }
  }
  for (const price of brief.prices ?? []) {
    if (!text.includes(price) && !source.includes(price)) {
      problems.push(`Brief price "${price}" is missing.`);
    }
  }
  for (const code of brief.offerCodes ?? []) {
    if (!text.includes(code) && !source.includes(code)) {
      problems.push(`Brief offer code "${code}" is missing.`);
    }
  }
  for (const link of brief.links ?? []) {
    if (!hrefs.some((href) => href === link || href.startsWith(`${link}?`) || href.startsWith(`${link}&`))) {
      problems.push(`Brief link "${link}" is missing.`);
    }
  }
  for (const required of brief.requiredText ?? []) {
    if (!text.toLowerCase().includes(required.toLowerCase()) && !source.toLowerCase().includes(required.toLowerCase())) {
      problems.push(`Required text "${required}" is missing.`);
    }
  }
  for (const forbidden of brief.forbiddenText ?? []) {
    if (text.toLowerCase().includes(forbidden.toLowerCase()) || source.toLowerCase().includes(forbidden.toLowerCase())) {
      problems.push(`Forbidden text "${forbidden}" is present.`);
    }
  }
  return problems;
}

export function briefOfferExpired(brief: CampaignBrief, now: Date): boolean {
  if (!brief.offerExpires) return false;
  const expires = new Date(brief.offerExpires);
  if (Number.isNaN(expires.getTime())) return false;
  return expires.getTime() < Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
}
