import { defineRule, draftFromElement, draftFromOffset } from "./helpers.js";
import { closestElement, findElements, getAttr } from "../parse/html.js";
import type { Rule } from "../types.js";

const MKTO_ID = /^[A-Za-z0-9_-]+$/;
const ELEMENT_CLASSES = ["mktoText", "mktEditable", "mktoImg", "mktoSnippet", "mktoVideo"] as const;
const VARIABLE_CLASSES = ["mktoString", "mktoList", "mktoNumber", "mktoColor", "mktoBoolean", "mktoHTML", "mktoImg"] as const;

function classTokens(value: string | undefined): string[] {
  return (value ?? "").split(/\s+/).filter(Boolean);
}

export function looksLikeMarketoTemplate(ctx: { source: string }): boolean {
  return /\b(?:mkto(?:Text|Img|Snippet|Module|Container|Video|String|List|Number|Color|Boolean|HTML)|mktEditable)\b/.test(ctx.source);
}

export const marketoRules: Rule[] = [
  defineRule(
    {
      id: "marketo-element-id",
      category: "marketo",
      severity: "error",
      title: "Marketo editable element missing a valid id",
      summary: "mktoText, mktEditable, mktoImg, mktoSnippet, and mktoVideo need a unique id of letters, numbers, dash, or underscore.",
      rationale: "Adobe documents that these class values are case-sensitive and that the id is required and must be unique.",
      fix: "Add a unique id such as id=\"heroText\" using only letters, numbers, dash, and underscore.",
    },
    (ctx) => {
      if (!looksLikeMarketoTemplate(ctx)) return [];
      const findings = [];
      const seen = new Map<string, number>();
      for (const element of ctx.parsed.elements) {
        const classes = classTokens(getAttr(element, "class"));
        if (!ELEMENT_CLASSES.some((name) => classes.includes(name))) continue;
        const id = getAttr(element, "id") ?? "";
        if (!id || !MKTO_ID.test(id)) {
          findings.push(draftFromElement(element, "Marketo editable element is missing a valid id."));
          continue;
        }
        seen.set(id, (seen.get(id) ?? 0) + 1);
        if ((seen.get(id) ?? 0) === 2) {
          findings.push(draftFromElement(element, `Marketo editable id "${id}" is duplicated.`));
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "marketo-container",
      category: "marketo",
      severity: "error",
      title: "Invalid Marketo container",
      summary: "A template may have one mktoContainer, on table, tbody, thead, tfoot, or td, and it may contain only modules.",
      rationale: "Adobe documents that more than one container, a container on the wrong element, or non-module content makes the container invalid.",
      fix: "Keep a single mktoContainer and place only mktoModule children inside it.",
    },
    (ctx) => {
      if (!looksLikeMarketoTemplate(ctx)) return [];
      const containers = ctx.parsed.elements.filter((element) => classTokens(getAttr(element, "class")).includes("mktoContainer"));
      if (containers.length === 0) {
        const modules = ctx.parsed.elements.filter((element) => classTokens(getAttr(element, "class")).includes("mktoModule"));
        if (modules.length > 0) {
          return [draftFromElement(modules[0]!, "mktoModule is present without an mktoContainer.")];
        }
        return [];
      }
      const findings = [];
      if (containers.length > 1) {
        findings.push(draftFromElement(containers[1]!, "Marketo templates allow only one mktoContainer."));
      }
      for (const container of containers) {
        if (!["table", "tbody", "thead", "tfoot", "td"].includes(container.tagName)) {
          findings.push(draftFromElement(container, `mktoContainer is not valid on <${container.tagName}>.`));
        }
        if (!getAttr(container, "id")) {
          findings.push(draftFromElement(container, "mktoContainer is missing an id."));
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "marketo-module",
      category: "marketo",
      severity: "error",
      title: "Invalid Marketo module",
      summary: "mktoModule belongs on a tr inside a table-like container, or on a table inside a td container.",
      rationale: "Adobe documents the allowed module elements and that modules can only live in a container.",
      fix: "Place <tr class=\"mktoModule\"> inside a table container, or <table class=\"mktoModule\"> inside a td container, with id and mktoName.",
    },
    (ctx) => {
      if (!looksLikeMarketoTemplate(ctx)) return [];
      const findings = [];
      for (const element of ctx.parsed.elements) {
        if (!classTokens(getAttr(element, "class")).includes("mktoModule")) continue;
        const container = closestElement(element, (node) => classTokens(getAttr(node, "class")).includes("mktoContainer"));
        if (!container) {
          findings.push(draftFromElement(element, "mktoModule is not inside an mktoContainer."));
          continue;
        }
        const containerIsTd = container.tagName === "td";
        if (containerIsTd && element.tagName !== "table") {
          findings.push(draftFromElement(element, "A td container requires mktoModule on a <table>."));
        }
        if (!containerIsTd && element.tagName !== "tr") {
          findings.push(draftFromElement(element, "A table container requires mktoModule on a <tr>."));
        }
        if (!getAttr(element, "id") || !MKTO_ID.test(getAttr(element, "id") ?? "")) {
          findings.push(draftFromElement(element, "mktoModule is missing a valid id."));
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "marketo-variable",
      category: "marketo",
      severity: "warning",
      title: "Marketo template variable is incomplete",
      summary: "Local variables are declared with meta.mktoString and similar classes, then referenced as ${id}.",
      rationale: "Adobe documents required id and mktoName attributes, and extra required fields such as values for lists and default for numbers.",
      fix: "Declare the variable in <head> and reference it as ${id}.",
    },
    (ctx) => {
      if (!looksLikeMarketoTemplate(ctx)) return [];
      const findings = [];
      const declared = new Set<string>();
      for (const meta of findElements(ctx.parsed, "meta")) {
        const classes = classTokens(getAttr(meta, "class"));
        const kind = VARIABLE_CLASSES.find((name) => classes.includes(name));
        if (!kind) continue;
        const id = getAttr(meta, "id") ?? "";
        if (!id || !getAttr(meta, "mktoName")) {
          findings.push(draftFromElement(meta, `Marketo ${kind} variable needs id and mktoName.`));
        }
        if (kind === "mktoList" && !getAttr(meta, "values")) {
          findings.push(draftFromElement(meta, "mktoList needs a values attribute."));
        }
        if (kind === "mktoNumber" && !getAttr(meta, "default")) {
          findings.push(draftFromElement(meta, "mktoNumber needs a default value."));
        }
        if (id) declared.add(id);
      }
      for (const match of ctx.source.matchAll(/\$\{([A-Za-z][\w-]*)\}/g)) {
        const id = match[1] ?? "";
        if (declared.size > 0 && !declared.has(id)) {
          findings.push(draftFromOffset(ctx, match.index ?? 0, `Marketo variable \${${id}} is not declared in a meta tag.`));
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "marketo-token-default",
      category: "marketo",
      severity: "warning",
      title: "Marketo lead token without a default",
      summary: "Lead and company tokens should include :default= so empty fields do not leave a blank.",
      rationale: "Adobe recommends a default value on tokens such as {{lead.First Name:default=Friend}}.",
      fix: "Add :default=value inside the token, for example {{lead.First Name:default=friend}}.",
    },
    (ctx) =>
      ctx.templates.tokens
        .filter((token) => token.esp === "marketo" && /^(lead|company)\./i.test(token.name) && !token.hasFallback)
        .map((token) => ({
          message: `Marketo token ${token.raw} has no default value.`,
          line: token.line,
          column: token.column,
        })),
  ),
];
