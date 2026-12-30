export interface JourneyStep {
  file: string;
  subject?: string;
  html: string;
  links?: string[];
  offer?: string;
}

export interface JourneyFinding {
  file: string;
  message: string;
}

function hrefs(html: string): string[] {
  return [...html.matchAll(/\bhref\s*=\s*["']([^"']+)["']/gi)].map((match) => match[1]!.replace(/&amp;/g, "&"));
}

export function checkJourney(steps: JourneyStep[]): JourneyFinding[] {
  const findings: JourneyFinding[] = [];
  const subjects = new Map<string, string>();
  for (const step of steps) {
    const subject = (step.subject ?? "").trim().toLowerCase();
    if (subject) {
      const previous = subjects.get(subject);
      if (previous) {
        findings.push({ file: step.file, message: `Subject repeats the subject from ${previous}.` });
      } else {
        subjects.set(subject, step.file);
      }
    }
  }

  for (let index = 0; index < steps.length; index += 1) {
    const step = steps[index]!;
    const links = hrefs(step.html);
    for (const expected of step.links ?? []) {
      if (!links.some((href) => href === expected || href.startsWith(expected))) {
        findings.push({ file: step.file, message: `Step is missing its own link: ${expected}` });
      }
    }
    for (let other = 0; other < steps.length; other += 1) {
      if (other === index) continue;
      for (const foreign of steps[other]!.links ?? []) {
        if ((step.links ?? []).includes(foreign)) continue;
        if (links.some((href) => href === foreign || href.startsWith(foreign))) {
          findings.push({ file: step.file, message: `Step links to ${foreign}, which belongs to ${steps[other]!.file}.` });
        }
      }
    }
    if (step.offer && !step.html.includes(step.offer)) {
      findings.push({ file: step.file, message: `Step is missing offer "${step.offer}".` });
    }
  }

  const offers = steps.map((step) => step.offer).filter((offer): offer is string => Boolean(offer));
  if (offers.length > 1 && new Set(offers).size > 1) {
    findings.push({ file: steps[0]!.file, message: `Journey offers are inconsistent: ${[...new Set(offers)].join(", ")}.` });
  }
  return findings;
}
