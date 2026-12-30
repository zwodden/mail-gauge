import { defineRule, draftFromOffset } from "./helpers.js";
import { isPersonalizationField } from "../templating/scan.js";
import { renderScenarios } from "../templating/scenarios.js";
import { parseHtml, findElements, getAttr, hasAttr } from "../parse/html.js";
import { findUnbalancedTags } from "../parse/tags.js";
import type { Rule } from "../types.js";

const PLACEHOLDER =
  /\b(?:TODO|TBD|FIXME|LOREM IPSUM|INSERT[_ ]?(?:NAME|URL|LINK)|YOUR[_ ]?(?:NAME|COMPANY))\b|\[(?:FIRST|LAST) ?NAME\]|\{\{\s*\}\}/i;

export const templateRules: Rule[] = [
  defineRule(
    {
      id: "template-mixed",
      category: "templating",
      severity: "error",
      title: "Mixed ESP templating syntax",
      summary: "One template should not mix Marketo, Mailchimp, AMPscript, Liquid, and similar syntaxes.",
      rationale: "The unused syntax ships as literal text, so recipients see raw merge tags.",
      fix: "Keep a single ESP syntax, or compile the template for the destination platform before sending.",
    },
    (ctx) => {
      if (!ctx.templates.mixed) return [];
      return [
        draftFromOffset(ctx, 0, `Mixed templating syntax detected: ${ctx.templates.detected.join(", ")}.`),
      ];
    },
  ),
  defineRule(
    {
      id: "template-unbalanced",
      category: "templating",
      severity: "error",
      title: "Unbalanced template blocks",
      summary: "If, for, and script delimiters must be closed.",
      rationale: "An unclosed block can dump the rest of the email as raw code or drop content.",
      fix: "Close every {{, }}, {% if %}, Handlebars helper, AMPscript block, and Velocity #if.",
    },
    (ctx) => ctx.templates.unbalanced.map((issue) => ({ message: issue.message, line: issue.line, column: issue.column })),
  ),
  defineRule(
    {
      id: "template-fallback",
      category: "templating",
      severity: "warning",
      title: "Personalisation without a fallback",
      summary: "Name and profile fields are often empty.",
      rationale: "Without a default, the email can render \"Hi ,\" or a blank button label.",
      fix: "Add a fallback, for example {{lead.First Name:default=there}} or {{ first_name | default: \"there\" }}.",
    },
    (ctx) =>
      ctx.templates.tokens
        .filter((token) => isPersonalizationField(token) && !token.hasFallback)
        .filter((token) => /first|last|name|company|city|title/i.test(token.name) || token.esp === "marketo" || token.esp === "hubspot" || token.esp === "mailchimp")
        .map((token) => ({
          message: `No inline fallback was recognized for ${token.raw}. Check any defaults in the sending platform.`,
          line: token.line,
          column: token.column,
        })),
  ),
  defineRule(
    {
      id: "template-placeholder",
      category: "templating",
      severity: "error",
      title: "Leftover placeholder copy",
      summary: "Authoring placeholders must not ship.",
      rationale: "TODO, lorem ipsum, and [FIRST NAME] are unfinished content.",
      fix: "Replace the placeholder with final copy or a real merge tag.",
    },
    (ctx) => {
      const findings = [];
      const match = PLACEHOLDER.exec(ctx.source);
      if (match) {
        findings.push(draftFromOffset(ctx, match.index, `Leftover placeholder found: ${match[0]}`));
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "template-velocity-in-html",
      category: "templating",
      severity: "warning",
      title: "Velocity script in email HTML",
      summary: "Marketo Velocity belongs in an email script token, not in the email HTML.",
      rationale: "Raw #if or $lead.FirstName in the HTML is shown as text or rejected by the editor.",
      fix: "Move the Velocity into a {{my.script}} token and reference that token from the email.",
    },
    (ctx) => {
      if (!/#(?:if|foreach|set)\s*\(/i.test(ctx.source) && !/\$\{?lead\./i.test(ctx.source)) return [];
      const offset = ctx.source.search(/#(?:if|foreach|set)\s*\(|\$\{?lead\./i);
      return [draftFromOffset(ctx, Math.max(0, offset), "Velocity syntax appears in the email HTML.")];
    },
  ),
  defineRule(
    {
      id: "template-ampscript-script",
      category: "templating",
      severity: "warning",
      title: "Incomplete AMPscript script tag",
      summary: "Salesforce tag-based AMPscript needs both runat=\"server\" and language=\"ampscript\".",
      rationale: "Official AMPscript docs allow <script runat=\"server\" language=\"ampscript\">. Marketing Cloud processes that block before send. A script tag that mentions AMPscript without those attributes can leak to the inbox.",
      fix: "Use %%[ ]%%, %%= =%%, or a complete <script runat=\"server\" language=\"ampscript\"> block.",
    },
    (ctx) => {
      const findings = [];
      const pattern = /<script\b[^>]*ampscript[^>]*>/gi;
      for (const match of ctx.source.matchAll(pattern)) {
        const tag = match[0];
        if (/runat\s*=\s*["']?server["']?/i.test(tag) && /language\s*=\s*["']?ampscript["']?/i.test(tag)) {
          continue;
        }
        findings.push(draftFromOffset(ctx, match.index ?? 0, "AMPscript script tag is missing runat=\"server\" or language=\"ampscript\"."));
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "template-unquoted",
      category: "templating",
      severity: "error",
      title: "Unquoted merge tag in an attribute",
      summary: "A merge tag in an attribute must be quoted.",
      rationale: "An empty or spaced value can break out of the attribute and destroy the tag.",
      fix: "Quote the attribute: href=\"{{url}}\".",
    },
    (ctx) => {
      const findings = [];
      const pattern = /\s(?:href|src|alt|title|width|height)=([^\s"'=<>`]+)/gi;
      for (const match of ctx.source.matchAll(pattern)) {
        const value = match[1] ?? "";
        if (/\{\{|\{%|\*\||%%/.test(value)) {
          findings.push(draftFromOffset(ctx, match.index ?? 0, "Merge tag is used in an unquoted attribute."));
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "template-scenario-empty",
      category: "templating",
      severity: "warning",
      title: "Empty personalisation scenario",
      summary: "When profile fields are empty, greetings and links must still make sense.",
      rationale: "\"Hi ,\" and empty hrefs only appear for some recipients, so a single preview misses them.",
      limitations: "Simulated substitutions cannot evaluate account defaults or all ESP control flow. Confirm with the sending platform.",
      fix: "Add fallbacks and avoid using a personalisation field as the only link text or href.",
    },
    (ctx) => {
      if (!ctx.config.scenarios) return [];
      const empty = renderScenarios(ctx.source, ctx.templates).find((scenario) => scenario.name === "empty");
      if (!empty) return [];
      const findings = [];
      if (/\b(hi|hello|dear|hey)\s*,/i.test(empty.html) || /\b(hi|hello|dear|hey)\s+!/i.test(empty.html)) {
        findings.push(draftFromOffset(ctx, 0, "Empty-data simulation suggests a broken greeting such as \"Hi ,\".", { scenario: "empty" }));
      }
      const parsed = parseHtml(empty.html);
      for (const anchor of findElements(parsed, "a")) {
        const href = (getAttr(anchor, "href") ?? "").trim();
        const parent = anchor.parentNode;
        const parentClass = parent && "attrs" in parent ? parent.attrs.find((attr) => attr.name.toLowerCase() === "class")?.value ?? "" : "";
        if (!href && !parentClass.split(/\s+/).includes("mktoImg")) {
          findings.push(draftFromOffset(ctx, 0, "Empty-data simulation suggests a link with an empty href.", { scenario: "empty" }));
          break;
        }
      }
      for (const image of findElements(parsed, "img")) {
        if (hasAttr(image, "alt") && (getAttr(image, "alt") ?? "") === "" && /logo|hero|product/i.test(getAttr(image, "src") ?? "")) {
          // decorative empty alt is allowed
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "template-scenario-escape",
      category: "templating",
      severity: "warning",
      title: "Special-character personalisation scenario",
      summary: "If a field is not HTML-escaped, quotes and angle brackets can break the markup.",
      rationale: "Names and company fields regularly contain &, quotes, and occasionally pasted HTML.",
      fix: "Confirm the ESP escapes HTML in body fields, and never place raw fields inside unquoted attributes or JavaScript.",
      limitations: "PreMailCheck simulates an unescaped substitution. Most ESPs escape body fields; URL fields and custom code may not.",
    },
    (ctx) => {
      if (!ctx.config.scenarios) return [];
      const special = renderScenarios(ctx.source, ctx.templates).find((scenario) => scenario.name === "special");
      if (!special) return [];
      const attributeToken = ctx.templates.tokens.find((token) => {
        if (token.kind !== "variable") return false;
        if (!isPersonalizationField(token)) return false;
        if (/^(system|my)\./i.test(token.name) || /unsubscribe_link/i.test(token.name)) return false;
        const before = ctx.source.slice(Math.max(0, token.start - 80), token.start);
        return /(?:href|src|alt|title|style)\s*=\s*["'][^"']*$/i.test(before);
      });
      if (attributeToken) {
        return [
          {
            message: "A merge field sits inside an HTML attribute. Quotes in the value will break the attribute unless the ESP escapes them.",
            line: attributeToken.line,
            column: attributeToken.column,
            scenario: "special",
          },
        ];
      }
      const before = findUnbalancedTags(ctx.masked).length;
      const after = findUnbalancedTags(special.html).length;
      if (after > before) {
        return [
          draftFromOffset(ctx, 0, "Special-character scenario breaks HTML if the merge field is not escaped.", { scenario: "special" }),
        ];
      }
      return [];
    },
  ),
  defineRule(
    {
      id: "template-scenario-long",
      category: "templating",
      severity: "warning",
      title: "Long personalisation scenario",
      summary: "A long name or company value can overflow a nowrap or fixed-width cell.",
      rationale: "Previewing only a short sample name hides overflow that real data will cause.",
      fix: "Avoid white-space:nowrap on personalised text, and let cells grow or wrap.",
    },
    (ctx) => {
      if (!ctx.config.scenarios) return [];
      const long = renderScenarios(ctx.source, ctx.templates).find((scenario) => scenario.name === "long");
      if (!long) return [];
      if (/white-space\s*:\s*nowrap/i.test(ctx.source) && ctx.templates.tokens.some((token) => token.kind === "variable")) {
        return [draftFromOffset(ctx, 0, "Long-data scenario may overflow because personalised text sits near white-space:nowrap.", { scenario: "long" })];
      }
      return [];
    },
  ),
];
