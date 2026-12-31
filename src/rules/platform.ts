import { defineRule, draftFromOffset } from "./helpers.js";
import type { Rule } from "../types.js";
import type { CheckContext } from "../context.js";

export function platformRuleApplies(id: string, ctx: CheckContext): boolean | undefined {
  switch (id) {
    case "platform-eloqua-syntax": return ctx.config.esp === "eloqua" || ctx.templates.detected.includes("eloqua") || /eloquaemail|~~eloqua/i.test(ctx.source);
    case "platform-sfmc-footer": return ctx.config.esp === "ampscript" || ctx.templates.detected.includes("ampscript");
    case "platform-hubspot-required": return ctx.config.esp === "hubspot" || ctx.templates.detected.includes("hubspot");
    case "platform-braze-syntax": return ctx.config.esp === "braze" || ctx.templates.detected.includes("braze") || /\{\{\s*\$\{/.test(ctx.source);
    case "platform-klaviyo-unsubscribe": return ctx.config.esp === "klaviyo" || ctx.templates.detected.includes("klaviyo") || /\{%\s*unsubscribe/.test(ctx.source);
    case "platform-iterable-unsubscribe": return ctx.config.esp === "iterable" || ctx.templates.detected.includes("iterable");
    case "platform-pardot-hml": return ctx.config.esp === "pardot" || ctx.templates.detected.includes("pardot") || /\{\{\s*Recipient\./.test(ctx.source);
    default: return undefined;
  }
}


export const platformRules: Rule[] = [
  defineRule(
    {
      id: "platform-eloqua-syntax",
      category: "platform",
      severity: "error",
      title: "Eloqua field merge syntax",
      summary: "Eloqua field merges in HTML use a span with class eloquaemail, and URL merges use the documented tilde syntax.",
      rationale: "A broken field merge prints the merge name or drops the value.",
      fix: "Use <span class=\"eloquaemail\">FieldName</span> in HTML, or ~~eloqua..type--emailfield..syntax--[FieldName]~~ in a URL.",
      limitations: "Source: Oracle Eloqua Help, Adding field merges to emails.",
    },
    (ctx) => {
      if (!platformRuleApplies("platform-eloqua-syntax", ctx)) return [];
      const findings = [];
      for (const match of ctx.source.matchAll(/<span\b([^>]*)>([\s\S]*?)<\/span>/gi)) {
        const attrs = match[1] ?? "";
        if (!/\bclass\s*=\s*["'][^"']*eloquaemail/i.test(attrs)) continue;
        if (!(match[2] ?? "").trim()) {
          findings.push(draftFromOffset(ctx, match.index ?? 0, "Eloqua field merge span is empty."));
        }
      }
      for (const match of ctx.source.matchAll(/~~eloqua[\s\S]*?~~/gi)) {
        if (!/^~~eloqua\.\.type--emailfield\.\.syntax--\[[^\]]+\]~~$/i.test(match[0])) {
          findings.push(draftFromOffset(ctx, match.index ?? 0, `Eloqua URL field merge does not match the documented syntax: ${match[0]}`));
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "platform-sfmc-footer",
      category: "platform",
      severity: "warning",
      title: "Marketing Cloud unsubscribe string",
      summary: "Marketing Cloud emails should include %%unsub_center_url%% or another documented unsubscribe personalization string.",
      rationale: "Salesforce documents %%unsub_center_url%% as the unsubscribe center link for Email Studio messages.",
      fix: "Add <a href=\"%%unsub_center_url%%\">Unsubscribe</a>.",
      limitations: "Source: Salesforce Help, Personalization Strings in Email Studio. Account footer settings can add this automatically.",
    },
    (ctx) => {
      if (!platformRuleApplies("platform-sfmc-footer", ctx)) return [];
      if (/%%\s*(?:unsub_center_url|subscription_center_url)\s*%%/i.test(ctx.source)) return [];
      return [draftFromOffset(ctx, 0, "Marketing Cloud email is missing %%unsub_center_url%%.")];
    },
  ),
  defineRule(
    {
      id: "platform-hubspot-required",
      category: "platform",
      severity: "error",
      title: "HubSpot required email variables",
      summary: "Coded HubSpot emails need an unsubscribe variable and the company address variables.",
      rationale: "HubSpot documents unsubscribe_link and site_settings company fields as required for CAN-SPAM on coded templates.",
      fix: "Add {{ unsubscribe_link }} and the site_settings company name and address variables.",
      limitations: "Source: HubSpot HubL variables, required email template variables. The drag-and-drop editor can insert these separately.",
    },
    (ctx) => {
      if (!platformRuleApplies("platform-hubspot-required", ctx)) return [];
      const findings = [];
      if (!/\{\{\s*unsubscribe_link(?:_all|_single)?\s*\}\}/i.test(ctx.source)) {
        findings.push(draftFromOffset(ctx, 0, "HubSpot email is missing {{ unsubscribe_link }}."));
      }
      for (const name of ["company_name", "company_street_address_1", "company_city", "company_state"]) {
        if (!new RegExp(`site_settings\\.${name}`, "i").test(ctx.source)) {
          findings.push(draftFromOffset(ctx, 0, `HubSpot email is missing site_settings.${name}.`));
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "platform-braze-syntax",
      category: "platform",
      severity: "error",
      title: "Braze Liquid personalization syntax",
      summary: "Braze standard attributes use {{${first_name}}}, and custom attributes use {{custom_attribute.${name}}}.",
      rationale: "A bare {{first_name}} is not the documented Braze tag, so the value does not personalize.",
      fix: "Use {{${first_name}}} and {{${set_user_to_unsubscribed_url}}} for the unsubscribe URL.",
      limitations: "Source: Braze docs, Supported personalization tags.",
    },
    (ctx) => {
      if (!platformRuleApplies("platform-braze-syntax", ctx)) return [];
      const findings = [];
      if (/\{\{\s*(?:first_name|last_name|email)\s*\}\}/.test(ctx.source)) {
        findings.push(draftFromOffset(ctx, 0, "Braze standard attributes must use {{${first_name}}} syntax."));
      }
      if (!/\{\{\s*\$\{\s*(?:set_user_to_unsubscribed_url|unsubscribe_url)\s*\}\s*\}\}/.test(ctx.source)) {
        findings.push(draftFromOffset(ctx, 0, "Braze email is missing {{${set_user_to_unsubscribed_url}}}."));
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "platform-klaviyo-unsubscribe",
      category: "platform",
      severity: "error",
      title: "Klaviyo unsubscribe tag",
      summary: "Klaviyo href values must use {% unsubscribe_link %}, not {% unsubscribe %}.",
      rationale: "Klaviyo documents that {% unsubscribe %} renders a full link, so placing it in href breaks the URL.",
      fix: "Use <a href=\"{% unsubscribe_link %}\">Unsubscribe</a>.",
      limitations: "Source: Klaviyo Help Center, How to add an unsubscribe link to Klaviyo emails.",
    },
    (ctx) => {
      if (!platformRuleApplies("platform-klaviyo-unsubscribe", ctx)) return [];
      const findings = [];
      if (/href\s*=\s*["']\s*\{%\s*unsubscribe\s*%\}/i.test(ctx.source)) {
        findings.push(draftFromOffset(ctx, 0, "Klaviyo href uses {% unsubscribe %}, which renders a full link. Use {% unsubscribe_link %}."));
      }
      if (!/\{%\s*unsubscribe(?:_link)?\b/.test(ctx.source)) {
        findings.push(draftFromOffset(ctx, 0, "Klaviyo marketing email is missing an unsubscribe tag."));
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "platform-iterable-unsubscribe",
      category: "platform",
      severity: "warning",
      title: "Iterable unsubscribe merge tag",
      summary: "Iterable marketing emails need {{unsubscribeUrl}}, {{unsubscribeMessageTypeUrl}}, or {{hostedUnsubscribeUrl}} unless the project auto-appends the unsubscribe block.",
      rationale: "Iterable documents these merge tags for marketing-channel unsubscribe links.",
      fix: "Add <a href=\"{{unsubscribeUrl}}\">Unsubscribe</a>.",
      limitations: "Source: Iterable Support, Handlebars Reference: Built-In Merge Tags. Auto-append can satisfy this outside the HTML.",
    },
    (ctx) => {
      if (!platformRuleApplies("platform-iterable-unsubscribe", ctx)) return [];
      if (/\{\{\s*(?:unsubscribeUrl|unsubscribeMessageTypeUrl|hostedUnsubscribeUrl)\s*\}\}/.test(ctx.source)) return [];
      return [draftFromOffset(ctx, 0, "Iterable email is missing an unsubscribe merge tag.")];
    },
  ),
  defineRule(
    {
      id: "platform-pardot-hml",
      category: "platform",
      severity: "error",
      title: "Account Engagement HML syntax",
      summary: "Account Engagement HML uses {{Recipient.FirstName}} and {{#if Recipient.FirstName}}. Conditionals nest at most three levels.",
      rationale: "Salesforce documents HML field names and a three-level nesting limit.",
      fix: "Use HML merge fields, and keep conditional nesting to three levels.",
      limitations: "Source: Salesforce Help, Handlebars Merge Fields in Account Engagement, and Use HML Conditional Merge Fields.",
    },
    (ctx) => {
      if (!platformRuleApplies("platform-pardot-hml", ctx)) return [];
      const findings = [];
      if (/%%[A-Za-z][A-Za-z0-9_]*%%/.test(ctx.source) && /\{\{\s*Recipient\./.test(ctx.source)) {
        findings.push(draftFromOffset(ctx, 0, "Account Engagement email mixes HML and legacy %% variable tags."));
      }
      let depth = 0;
      let max = 0;
      for (const match of ctx.source.matchAll(/\{\{\s*(#if|\/if)\b/gi)) {
        if (match[1] === "#if") {
          depth += 1;
          max = Math.max(max, depth);
        } else {
          depth = Math.max(0, depth - 1);
        }
      }
      if (max > 3) {
        findings.push(draftFromOffset(ctx, 0, `HML conditionals nest ${max} levels; Account Engagement allows 3.`));
      }
      return findings;
    },
  ),
];
