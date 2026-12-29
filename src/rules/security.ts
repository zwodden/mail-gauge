import { defineRule, draftFromElement, draftFromOffset } from "./helpers.js";
import { findElements, getAttr } from "../parse/html.js";
import type { Rule } from "../types.js";

function isJsonLd(element: { attrs: Array<{ name: string; value: string }> }): boolean {
  return element.attrs.some((attr) => attr.name.toLowerCase() === "type" && attr.value.toLowerCase() === "application/ld+json");
}

function isServerSideAmp(element: { attrs: Array<{ name: string; value: string }> }): boolean {
  const runat = element.attrs.find((attr) => attr.name.toLowerCase() === "runat")?.value.toLowerCase();
  const language = element.attrs.find((attr) => attr.name.toLowerCase() === "language")?.value.toLowerCase();
  return runat === "server" && (language === "ampscript" || language === "javascript");
}

const SECRET_PATTERNS: Array<{ name: string; pattern: RegExp }> = [
  { name: "cloud access key", pattern: new RegExp(["AK", "IA"].join("") + "[0-9A-Z]{16}") },
  { name: "GitHub token", pattern: new RegExp("gh" + "[pousr]_" + "[A-Za-z0-9]{20,}") },
  { name: "chat token", pattern: new RegExp("xox" + "[baprs]-" + "[A-Za-z0-9-]{10,}") },
  { name: "payment secret", pattern: new RegExp("sk_" + "live_" + "[A-Za-z0-9]{8,}") },
  { name: "private key", pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: "generic API key assignment", pattern: /\b(api[_-]?key|secret|token)\b\s*[:=]\s*['"][A-Za-z0-9_-]{20,}['"]/i },
];

export const securityRules: Rule[] = [
  defineRule(
    {
      id: "security-script",
      category: "security",
      severity: "error",
      title: "Script element",
      summary: "Script tags are stripped and treated as hostile.",
      rationale: "Email clients remove JavaScript, and filters score script tags as suspicious.",
      fix: "Remove the script. Use ESP templating for logic. Gmail markup belongs in <script type=\"application/ld+json\">.",
      limitations: "JSON-LD for Gmail markup and Salesforce server-side AMPscript or SSJS blocks are allowed because they are processed before the message reaches the inbox.",
    },
    (ctx) =>
      findElements(ctx.parsed, "script")
        .filter((element) => !isJsonLd(element) && !isServerSideAmp(element))
        .map((element) => draftFromElement(element, "<script> is not allowed in email.")),
  ),
  defineRule(
    {
      id: "security-handler",
      category: "security",
      severity: "error",
      title: "Inline event handler",
      summary: "onclick and similar attributes are stripped and unsafe.",
      rationale: "Clients remove event handlers, so the interaction never runs, and filters flag them.",
      fix: "Remove the handler and link to a page instead.",
    },
    (ctx) => {
      const findings = [];
      for (const element of ctx.parsed.elements) {
        const handler = element.attrs.find((attr) => /^on[a-z]+/i.test(attr.name));
        if (handler) {
          findings.push(draftFromElement(element, `Inline event handler ${handler.name} is not allowed.`));
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "security-secret",
      category: "security",
      severity: "error",
      title: "Possible leaked secret",
      summary: "API keys, tokens, and private keys must never appear in an email template.",
      rationale: "Templates are copied, previewed, and forwarded. A secret in HTML is a leak.",
      fix: "Remove the secret, rotate it, and load credentials from the ESP or a secret store.",
      limitations: "Detection is pattern-based. A value that does not match a known shape can still be sensitive.",
    },
    (ctx) => {
      const findings = [];
      for (const { name, pattern } of SECRET_PATTERNS) {
        const match = pattern.exec(ctx.source);
        if (match) {
          findings.push(draftFromOffset(ctx, match.index, `Possible ${name} found in the template.`));
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "security-form-action",
      category: "security",
      severity: "error",
      title: "Form action URL",
      summary: "A form that posts somewhere is both unsupported and a phishing pattern.",
      rationale: "Recipients cannot safely submit data from an email form.",
      fix: "Remove the form and link to a hosted page.",
    },
    (ctx) =>
      findElements(ctx.parsed, "form")
        .filter((form) => Boolean(getAttr(form, "action")))
        .map((form) => draftFromElement(form, "Form action is present.")),
  ),
];
