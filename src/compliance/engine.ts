import regulations from "../data/regulations.json" with { type: "json" };
import { detectPostalAddress } from "./address.js";
import { createContext } from "../engine.js";
import { hasMailtoUnsubscribe, hasOneClickUnsubscribe } from "../parse/eml.js";
import { complianceBodyText, hasUnsubscribePath } from "../rules/helpers.js";

export interface ComplianceConfig {
  jurisdictions: string[];
  messageType: "marketing" | "transactional";
  disclosures?: string[];
}

export interface ComplianceFinding {
  regulation: string;
  requirement: string;
  mode: "automated" | "configurable" | "manual";
  status: "signal" | "missing" | "manual" | "ok";
  message: string;
  source: string;
  checked: string;
}

interface Requirement {
  id: string;
  mode: "automated" | "configurable" | "manual";
  appliesTo: "marketing" | "transactional" | "both";
  check?: string;
  text: string;
}

interface Regulation {
  id: string;
  name: string;
  source: string;
  sourceSecondary?: string;
  requirements: Requirement[];
}

function hasTracking(html: string): boolean {
  return /<img\b[^>]*(?:width|height)\s*=\s*["']?1["']?[^>]*>/i.test(html) || /pixel|\/wf\/open/i.test(html);
}

export function runCompliance(
  html: string,
  config: ComplianceConfig,
  headers?: Record<string, string>,
): { findings: ComplianceFinding[]; matrix: string } {
  const ctx = createContext(html, { scenarios: false });
  const catalog = regulations.regulations as Regulation[];
  const unknown = config.jurisdictions.filter((id) => !catalog.some((item) => item.id === id));
  if (!config.jurisdictions.length || unknown.length) {
    throw new Error(unknown.length ? `Unknown compliance jurisdiction: ${unknown.join(", ")}` : "Select at least one compliance jurisdiction.");
  }
  const selected = catalog.filter((item) => config.jurisdictions.includes(item.id));
  const findings: ComplianceFinding[] = [];
  const matrixLines = [
    regulations.disclaimer,
    `Sources checked ${regulations.checked}.`,
    "",
  ];

  for (const regulation of selected) {
    matrixLines.push(`## ${regulation.name}`, `Source: ${regulation.source}`);
    if (regulation.sourceSecondary) matrixLines.push(`Additional source: ${regulation.sourceSecondary}`);
    matrixLines.push("");
    for (const requirement of regulation.requirements) {
      if (requirement.appliesTo !== "both" && requirement.appliesTo !== config.messageType) {
        matrixLines.push(`- ${requirement.id}: skipped for ${config.messageType}`);
        continue;
      }
      matrixLines.push(`- ${requirement.id} [${requirement.mode}]: ${requirement.text}`);
      if (requirement.mode === "manual") {
        findings.push({
          regulation: regulation.id,
          requirement: requirement.id,
          mode: "manual",
          status: "manual",
          message: `Manual checklist: ${requirement.text}`,
          source: regulation.source,
          checked: regulations.checked,
        });
        continue;
      }
      if (requirement.mode === "configurable") {
        const missing = (config.disclosures ?? []).filter((text) => !html.includes(text));
        if ((config.disclosures ?? []).length === 0 || missing.length > 0) {
          findings.push({
            regulation: regulation.id,
            requirement: requirement.id,
            mode: "configurable",
            status: "missing",
            message: missing.length > 0 ? `Configured disclosure is missing: ${missing.join("; ")}` : "No required disclosure text was configured.",
            source: regulation.source,
            checked: regulations.checked,
          });
        }
        continue;
      }
      let ok = true;
      if (requirement.check === "unsubscribe") ok = hasUnsubscribePath(ctx);
      if (requirement.check === "address") ok = detectPostalAddress(complianceBodyText(ctx)).found;
      if (requirement.check === "tracking") ok = !hasTracking(html);
      if (requirement.check === "lang") ok = /<html\b[^>]*\blang\s*=/i.test(html);
      if (requirement.check === "alt") ok = ![...html.matchAll(/<img\b[^>]*>/gi)].some((match) => !/\balt\s*=/i.test(match[0]));
      if (requirement.check === "one-click") {
        if (!headers) {
          findings.push({
            regulation: regulation.id,
            requirement: requirement.id,
            mode: "manual",
            status: "manual",
            message: "Message headers were not supplied. Verify the received EML and unsubscribe mechanism.",
            source: regulation.source,
            checked: regulations.checked,
          });
          continue;
        }
        ok = hasOneClickUnsubscribe(headers) ||
          (regulation.id === "yahoo-bulk" && hasMailtoUnsubscribe(headers));
      }
      if (!ok) {
        findings.push({
          regulation: regulation.id,
          requirement: requirement.id,
          mode: "automated",
          status: "signal",
          message: requirement.text,
          source: regulation.source,
          checked: regulations.checked,
        });
      }
    }
    matrixLines.push("");
  }
  return { findings, matrix: `${matrixLines.join("\n")}\n` };
}
