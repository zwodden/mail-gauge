import packs from "../data/packs.json" with { type: "json" };

export interface PackDefinition {
  id: string;
  name: string;
  required: string[];
  banned: string[];
  phi?: boolean;
  calendar?: boolean;
  notes: string;
}

export interface PackFinding {
  pack: string;
  message: string;
}

const PHI = /\b(?:\d{3}-\d{2}-\d{4}|MRN\s*\d+|patient id)\b/i;

export function loadPacks(extra: PackDefinition[] = []): PackDefinition[] {
  return [...(packs.packs as PackDefinition[]), ...extra];
}

export function runPacks(html: string, packIds: string[], disclosures: string[] = [], extra: PackDefinition[] = []): PackFinding[] {
  const findings: PackFinding[] = [];
  const selected = loadPacks(extra).filter((pack) => packIds.includes(pack.id));
  for (const pack of selected) {
    for (const text of [...pack.required, ...disclosures]) {
      if (!html.includes(text)) {
        findings.push({ pack: pack.id, message: `${pack.name} is missing required text: ${text}` });
      }
    }
    for (const phrase of pack.banned) {
      if (html.toLowerCase().includes(phrase.toLowerCase())) {
        findings.push({ pack: pack.id, message: `${pack.name} contains a banned phrase: ${phrase}` });
      }
    }
    if (pack.phi && PHI.test(html)) {
      findings.push({ pack: pack.id, message: `${pack.name} contains a PHI/PII leakage signal.` });
    }
    if (pack.calendar) {
      const stated = html.match(/\b(\d{1,2}:\d{2})\s*(UTC|GMT|[A-Z]{2,4})\b/);
      const calendar = html.match(/calendar[^"']*|BEGIN:VCALENDAR[\s\S]*?END:VCALENDAR/i)?.[0] ?? "";
      if (stated && calendar && !calendar.includes(stated[1]!)) {
        findings.push({ pack: pack.id, message: `Calendar link does not match the stated time ${stated[1]} ${stated[2]}.` });
      }
      if (stated && !/calendar|BEGIN:VCALENDAR|\.ics\b/i.test(html)) {
        findings.push({ pack: pack.id, message: "Event email states a time but has no calendar link." });
      }
    }
  }
  return findings;
}
