import { ancestors, getAttr, type HtmlElement } from "../parse/html.js";
import { expandBackground, parseDeclarations, type CssRule } from "../parse/css.js";
import { parseSelector, selectorSpecificity, type CompoundSelector, type SelectorPart } from "../parse/selector.js";
import type { CheckContext } from "../context.js";

export interface ComputedStyle {
  color?: string;
  backgroundColor?: string;
  backgroundImage?: string;
  fontSize?: string;
  fontWeight?: string;
  display?: string;
  visibility?: string;
  maxWidth?: string;
  width?: string;
}

interface RankedDeclaration {
  property: string;
  value: string;
  important: boolean;
  specificity: [number, number, number];
  order: number;
  inline: boolean;
}

function classList(element: HtmlElement): string[] {
  return (getAttr(element, "class") ?? "").split(/\s+/).filter(Boolean);
}

function attrMatches(element: HtmlElement, attr: CompoundSelector["attrs"][number]): boolean {
  const actual = getAttr(element, attr.name);
  if (actual === undefined) {
    return false;
  }
  if (!attr.operator || attr.value === undefined) {
    return true;
  }
  if (attr.operator === "=") return actual === attr.value;
  if (attr.operator === "~=") return actual.split(/\s+/).includes(attr.value);
  if (attr.operator === "|=") return actual === attr.value || actual.startsWith(`${attr.value}-`);
  if (attr.operator === "^=") return actual.startsWith(attr.value);
  if (attr.operator === "$=") return actual.endsWith(attr.value);
  if (attr.operator === "*=") return actual.includes(attr.value);
  return false;
}

function matchesCompound(element: HtmlElement, compound: CompoundSelector): boolean {
  if (compound.tag && element.tagName !== compound.tag) {
    return false;
  }
  if (compound.id && getAttr(element, "id") !== compound.id) {
    return false;
  }
  const classes = classList(element);
  if (compound.classes.some((name) => !classes.includes(name))) {
    return false;
  }
  return compound.attrs.every((attr) => attrMatches(element, attr));
}

function previousElementSibling(element: HtmlElement): HtmlElement | undefined {
  const parent = element.parentNode;
  if (!parent || !("childNodes" in parent)) {
    return undefined;
  }
  const siblings = parent.childNodes.filter((node): node is HtmlElement => "tagName" in node);
  const index = siblings.indexOf(element);
  return index > 0 ? siblings[index - 1] : undefined;
}

function matchesFrom(element: HtmlElement, parts: SelectorPart[], index: number): boolean {
  const part = parts[index];
  if (!part || !matchesCompound(element, part.compound)) {
    return false;
  }
  if (index === 0) {
    return true;
  }
  const combinator = part.combinator ?? " ";
  if (combinator === ">") {
    const parent = ancestors(element)[0];
    return Boolean(parent && matchesFrom(parent, parts, index - 1));
  }
  if (combinator === "+") {
    const previous = previousElementSibling(element);
    return Boolean(previous && matchesFrom(previous, parts, index - 1));
  }
  if (combinator === "~") {
    let sibling = previousElementSibling(element);
    while (sibling) {
      if (matchesFrom(sibling, parts, index - 1)) {
        return true;
      }
      sibling = previousElementSibling(sibling);
    }
    return false;
  }
  for (const parent of ancestors(element)) {
    if (matchesFrom(parent, parts, index - 1)) {
      return true;
    }
  }
  return false;
}

export function matchesSelector(element: HtmlElement, selector: string): boolean {
  const parts = parseSelector(selector);
  if (!parts) {
    return false;
  }
  return matchesFrom(element, parts, parts.length - 1);
}

function compareRank(a: RankedDeclaration, b: RankedDeclaration): number {
  if (a.important !== b.important) return a.important ? 1 : -1;
  if (a.inline !== b.inline) return a.inline ? 1 : -1;
  for (let i = 0; i < 3; i += 1) {
    const diff = (a.specificity[i] ?? 0) - (b.specificity[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return a.order - b.order;
}

function collectDeclarations(ctx: CheckContext, element: HtmlElement): RankedDeclaration[] {
  const ranked: RankedDeclaration[] = [];
  let order = 0;
  const rules = ctx.parsed.css.rules.filter((rule) => rule.source === "style" && !rule.media);
  for (const rule of rules) {
    for (const selector of rule.selectors) {
      const parts = parseSelector(selector);
      if (!parts || !matchesFrom(element, parts, parts.length - 1)) {
        continue;
      }
      const specificity = selectorSpecificity(parts);
      for (const declaration of rule.declarations) {
        ranked.push({
          property: declaration.property,
          value: declaration.value,
          important: declaration.important,
          specificity,
          order,
          inline: false,
        });
        order += 1;
      }
    }
  }
  const style = getAttr(element, "style");
  if (style) {
    for (const declaration of parseDeclarations(style)) {
      ranked.push({
        property: declaration.property,
        value: declaration.value,
        important: declaration.important,
        specificity: [1, 0, 0],
        order,
        inline: true,
      });
      order += 1;
    }
  }
  return ranked;
}

function applyWinner(target: ComputedStyle, property: string, value: string): void {
  if (property === "color") target.color = value;
  if (property === "background-color") target.backgroundColor = value;
  if (property === "background") {
    const expanded = expandBackground(value);
    if (expanded.color) target.backgroundColor = expanded.color;
    if (expanded.image) target.backgroundImage = expanded.image;
  }
  if (property === "background-image") target.backgroundImage = value;
  if (property === "font-size") target.fontSize = value;
  if (property === "font-weight") target.fontWeight = value;
  if (property === "display") target.display = value;
  if (property === "visibility") target.visibility = value;
  if (property === "max-width") target.maxWidth = value;
  if (property === "width") target.width = value;
}

export function computedStyle(ctx: CheckContext, element: HtmlElement): ComputedStyle {
  const computed: ComputedStyle = {};
  const winners = new Map<string, RankedDeclaration>();
  for (const declaration of collectDeclarations(ctx, element)) {
    const current = winners.get(declaration.property);
    if (!current || compareRank(declaration, current) >= 0) {
      winners.set(declaration.property, declaration);
    }
  }
  for (const winner of winners.values()) {
    applyWinner(computed, winner.property, winner.value);
  }
  const bgcolor = getAttr(element, "bgcolor");
  if (bgcolor && !computed.backgroundColor) computed.backgroundColor = bgcolor;
  const color = getAttr(element, "color");
  if (color && !computed.color) computed.color = color;
  const background = getAttr(element, "background");
  if (background && !computed.backgroundImage) computed.backgroundImage = `url(${background})`;
  return computed;
}

export function inheritedColor(ctx: CheckContext, element: HtmlElement): string | undefined {
  const own = computedStyle(ctx, element).color;
  if (own) return own;
  for (const parent of ancestors(element)) {
    const color = computedStyle(ctx, parent).color;
    if (color) return color;
  }
  return "#000000";
}

export function inheritedBackground(ctx: CheckContext, element: HtmlElement): { color: string; image?: string } {
  const chain = [element, ...ancestors(element)];
  for (const node of chain) {
    const style = computedStyle(ctx, node);
    if (style.backgroundImage && style.backgroundImage !== "none") {
      return { color: style.backgroundColor ?? "#ffffff", image: style.backgroundImage };
    }
    if (style.backgroundColor && style.backgroundColor !== "transparent") {
      return { color: style.backgroundColor };
    }
  }
  return { color: "#ffffff" };
}

export function isHidden(ctx: CheckContext, element: HtmlElement): boolean {
  const chain = [element, ...ancestors(element)];
  for (const node of chain) {
    const style = computedStyle(ctx, node);
    if (style.display === "none" || style.visibility === "hidden") {
      return true;
    }
    const raw = getAttr(node, "style") ?? "";
    if (/mso-hide\s*:\s*all/i.test(raw) || /max-height\s*:\s*0/i.test(raw) || /opacity\s*:\s*0(?:\.0+)?\b/i.test(raw) || /font-size\s*:\s*0/i.test(raw)) {
      return true;
    }
  }
  return false;
}

export function matchingRules(rules: CssRule[], element: HtmlElement): CssRule[] {
  return rules.filter((rule) => rule.selectors.some((selector) => matchesSelector(element, selector)));
}
