import { detectPostalAddress } from "../compliance/address.js";
import { parseHtml, findElements, getAttr, textContent, isElement, type HtmlElement } from "../parse/html.js";
import { hostOf, isPrivateHost, isStagingHost, isTemplateUrl, isUnsubscribe, looksLikeUrl } from "../rules/helpers.js";
import { scanTemplates } from "../templating/scan.js";
import { GMAIL_CLIP_BYTES, GMAIL_WARN_BYTES } from "../rules/gmail.js";

export interface InventoryIssue {
  ruleId: string;
  message: string;
}

export interface InventoryLink {
  line: number;
  text: string;
  url: string;
  domain: string;
  scheme: string;
  type: string;
  target: string;
  utm: Record<string, string>;
  issues: InventoryIssue[];
  passed: boolean;
}

export interface InventoryImage {
  line: number;
  src: string;
  alt: string;
  altState: "missing" | "empty" | "decorative" | "present";
  width: string;
  height: string;
  display: string;
  fileType: string;
  issues: InventoryIssue[];
  passed: boolean;
  trackingPixel: boolean;
}

export interface UtmAudit {
  required: string[];
  rows: Array<{ line: number; url: string; values: Record<string, string>; issues: InventoryIssue[] }>;
  unique: Record<string, string[]>;
  issues: InventoryIssue[];
}

export interface EmailInventory {
  links: InventoryLink[];
  utm: UtmAudit;
  images: InventoryImage[];
  content: {
    subject: string;
    preheader: string;
    detectedPreheader: string;
    headings: Array<{ level: string; text: string; line: number }>;
    wordCount: number;
    ctas: Array<{ text: string; url: string; line: number }>;
    mergeTags: Array<{ platform: string; tag: string; line: number }>;
    marketoRegions: Array<{ kind: string; id: string; line: number }>;
    fonts: string[];
    colours: string[];
    sizeKb: number;
    gmailClipping: "ok" | "near" | "over";
    linksTextRatio: number;
    imagesTextRatio: number;
    footer: { address: boolean; unsubscribe: boolean; preferences: boolean };
  };
}

export interface InventoryOptions {
  subject?: string;
  preheader?: string;
  utmRequired?: string[];
  brandDomain?: string;
}

const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];
const SOCIAL = /(^|\.)(facebook|twitter|x|linkedin|instagram|youtube|tiktok)\.com$/i;
const SHORTENER = /^(bit\.ly|tinyurl\.com|t\.co|goo\.gl|ow\.ly|is\.gd|buff\.ly)$/i;

function lineOf(element: HtmlElement): number {
  return element.sourceCodeLocation?.startLine ?? 1;
}

function contains(root: HtmlElement, target: HtmlElement): boolean {
  return root.childNodes.some(function walk(node): boolean {
    if (node === target) return true;
    if ("childNodes" in node) return node.childNodes.some(walk);
    return false;
  });
}

function isCta(anchor: HtmlElement): boolean {
  const className = getAttr(anchor, "class") ?? "";
  if (/\b(btn|button|cta)\b/i.test(className)) return true;
  const parent = anchor.parentNode && isElement(anchor.parentNode) ? anchor.parentNode : undefined;
  if (!parent || (parent.tagName !== "td" && parent.tagName !== "th")) return false;
  const style = `${getAttr(parent, "style") ?? ""} ${getAttr(anchor, "style") ?? ""}`;
  return /background/i.test(style) && /padding|border-radius/i.test(style);
}

function styleValue(element: HtmlElement, property: string): string {
  const style = getAttr(element, "style") ?? "";
  const match = style.match(new RegExp(`${property}\\s*:\\s*([^;]+)`, "i"));
  return match?.[1]?.trim() ?? "";
}

function linkType(url: string, text: string): string {
  if (isTemplateUrl(url)) return "merge-tag";
  if (/^mailto:/i.test(url)) return "mailto";
  if (/^tel:/i.test(url)) return "tel";
  if (isUnsubscribe(url) || isUnsubscribe(text)) {
    if (/preference|profile|subscription.?center/i.test(`${url} ${text}`)) return "preference centre";
    return "unsubscribe";
  }
  if (/view[-_ ]?in[-_ ]?browser|view_email|view_as_page/i.test(`${url} ${text}`)) return "view-in-browser";
  const host = hostOf(url);
  if (host && SOCIAL.test(host)) return "social";
  return "web";
}

function schemeOf(url: string): string {
  const match = url.trim().match(/^([a-z][a-z0-9+.-]*):/i);
  if (match) return match[1]!.toLowerCase();
  if (isTemplateUrl(url)) return "merge-tag";
  return "";
}

function parseUtm(url: string): { values: Record<string, string>; issues: InventoryIssue[] } {
  const values: Record<string, string> = {};
  const issues: InventoryIssue[] = [];
  const queryStart = url.indexOf("?");
  const query = queryStart < 0 ? "" : url.slice(queryStart + 1).split("#")[0] ?? "";
  if (!query) return { values, issues };
  const seen = new Set<string>();
  // Decode each pair independently: malformed user input must not abort
  // the inventory, and valid encoded percent signs must remain valid.
  const decode = (raw: string): { value: string; malformed: boolean } => {
    const spaced = raw.replace(/\+/g, " ");
    try {
      return { value: decodeURIComponent(spaced), malformed: false };
    } catch {
      return { value: spaced, malformed: true };
    }
  };
  for (const part of query.split("&")) {
    const [rawKey, ...rest] = part.split("=");
    const decodedKey = decode(rawKey ?? "");
    const key = decodedKey.value.toLowerCase();
    if (!key.startsWith("utm_")) continue;
    const decodedValue = decode(rest.join("="));
    const value = decodedValue.value;
    if (seen.has(key)) issues.push({ ruleId: "tracking-utm-inconsistent", message: `Duplicate ${key} parameter.` });
    seen.add(key);
    values[key] = value;
    if (!value) issues.push({ ruleId: "tracking-utm-missing", message: `${key} is empty.` });
    if (decodedKey.malformed || decodedValue.malformed) issues.push({ ruleId: "tracking-utm-inconsistent", message: `${key} may contain malformed percent encoding.` });
    if (/\s/.test(value)) issues.push({ ruleId: "tracking-utm-inconsistent", message: `${key} contains a space.` });
    if (value && value !== value.toLowerCase()) issues.push({ ruleId: "tracking-utm-inconsistent", message: `${key} is not lowercase.` });
  }
  return { values, issues };
}

function unencoded(url: string): boolean {
  if (!url || isTemplateUrl(url) || /^(mailto:|tel:|sms:)/i.test(url)) return false;
  return /\s/.test(url) || /[()]/.test(url);
}

function syntacticallyValid(url: string): boolean {
  if (!url || url === "#" || isTemplateUrl(url) || /^(mailto:|tel:|sms:)/i.test(url)) return true;
  try {
    const parsed = new URL(url);
    return Boolean(parsed.protocol);
  } catch {
    return false;
  }
}

export function collectInventory(html: string, options: InventoryOptions = {}): EmailInventory {
  const parsed = parseHtml(html);
  const required = options.utmRequired ?? ["utm_source", "utm_medium", "utm_campaign"];
  const anchors = parsed.elements.filter((element) => element.tagName === "a");
  const destinations = new Map<string, number>();
  for (const anchor of anchors) {
    const url = (getAttr(anchor, "href") ?? "").replace(/&amp;/g, "&").trim();
    destinations.set(url, (destinations.get(url) ?? 0) + 1);
  }

  const links: InventoryLink[] = anchors.map((anchor) => {
    const url = (getAttr(anchor, "href") ?? "").replace(/&amp;/g, "&").trim();
    const text = textContent(anchor).replace(/\s+/g, " ").trim();
    const image = parsed.elements.find((element) => element.tagName === "img" && contains(anchor, element));
    const label = text || (image ? getAttr(image, "alt") ?? "" : "");
    const host = hostOf(url) ?? "";
    const issues: InventoryIssue[] = [];
    const parentClass = anchor.parentNode && isElement(anchor.parentNode) ? getAttr(anchor.parentNode, "class") ?? "" : "";
    const marketoImage = parentClass.split(/\s+/).includes("mktoImg");
    if ((!url || url === "#") && !marketoImage) issues.push({ ruleId: "link-empty", message: "Empty or # href." });
    if (/^javascript:/i.test(url)) issues.push({ ruleId: "link-javascript", message: "javascript: URL." });
    if (/^http:\/\//i.test(url)) issues.push({ ruleId: "link-http", message: "Link uses http." });
    if (!syntacticallyValid(url)) issues.push({ ruleId: "link-relative", message: "URL is not syntactically valid." });
    if (unencoded(url)) issues.push({ ruleId: "img-src-unencoded", message: "URL contains unencoded characters." });
    if (host && isPrivateHost(host)) issues.push({ ruleId: "link-private-host", message: "Local or private host." });
    if (host && isStagingHost(host) && !isPrivateHost(host)) issues.push({ ruleId: "link-staging-host", message: "Staging or test host." });
    if (host && SHORTENER.test(host)) issues.push({ ruleId: "spam-shortener", message: "Public URL shortener." });
    if (looksLikeUrl(text) && !isTemplateUrl(url) && !isTemplateUrl(text)) {
      const visible = hostOf(text.startsWith("http") || text.startsWith("//") ? text : `https://${text}`);
      if (visible && host && visible !== host) issues.push({ ruleId: "link-text-mismatch", message: "Visible URL host does not match the href." });
    }
    if (url && (destinations.get(url) ?? 0) > 1) issues.push({ ruleId: "tracking-utm-inconsistent", message: "Duplicate destination." });
    const utm = parseUtm(url);
    issues.push(...utm.issues);
    const type = linkType(url, label);
    if (type === "web" && /^https?:/i.test(url) && required.some((key) => !utm.values[key])) {
      issues.push({ ruleId: "tracking-utm-missing", message: "Missing required UTM parameters." });
    }
    return {
      line: lineOf(anchor),
      text: label,
      url,
      domain: host,
      scheme: schemeOf(url),
      type: image && !text ? "image link" : type,
      target: getAttr(anchor, "target") ?? "",
      utm: utm.values,
      issues,
      passed: issues.length === 0,
    };
  });

  const brandDomain =
    options.brandDomain ??
    links.find((link) => link.type === "web" && link.domain && !SOCIAL.test(link.domain))?.domain ??
    "";

  const utmRows = links
    .filter((link) => link.type !== "mailto" && link.type !== "tel")
    .map((link) => {
      const issues = [...link.issues.filter((issue) => issue.ruleId.startsWith("tracking-utm"))];
      if ((link.type === "unsubscribe" || link.type === "preference centre") && Object.keys(link.utm).length) {
        issues.push({ ruleId: "link-unsubscribe-tracked", message: "UTM parameters on an unsubscribe or preference link." });
      }
      if (brandDomain && link.domain === brandDomain && link.type === "web" && required.some((key) => !link.utm[key])) {
        issues.push({ ruleId: "tracking-utm-missing", message: "Brand-domain link is missing UTMs." });
      }
      if (link.domain && brandDomain && link.domain !== brandDomain && Object.keys(link.utm).length && (link.type === "social" || link.type === "web")) {
        issues.push({ ruleId: "tracking-utm-medium", message: "UTMs on a third-party or social link." });
      }
      return { line: link.line, url: link.url, values: link.utm, issues };
    });

  const campaigns = links.map((link) => link.utm.utm_campaign).filter((value): value is string => Boolean(value));
  const utmIssues: InventoryIssue[] = [];
  const uniqueCampaigns = [...new Set(campaigns)];
  if (uniqueCampaigns.length > 1) utmIssues.push({ ruleId: "tracking-utm-inconsistent", message: `Multiple utm_campaign values: ${uniqueCampaigns.join(", ")}.` });
  if (new Set(campaigns.map((value) => value.toLowerCase())).size < new Set(campaigns).size) {
    utmIssues.push({ ruleId: "tracking-utm-inconsistent", message: "utm_campaign values differ only by letter case." });
  }

  const unique: Record<string, string[]> = {};
  for (const key of UTM_KEYS) {
    unique[key] = [...new Set(links.map((link) => link.utm[key]).filter((value): value is string => Boolean(value)))];
  }

  const images: InventoryImage[] = findElements(parsed, "img").map((image) => {
    const src = getAttr(image, "src") ?? "";
    const alt = getAttr(image, "alt");
    const width = getAttr(image, "width") ?? "";
    const height = getAttr(image, "height") ?? "";
    const trackingPixel = (width === "1" && height === "1") || /track|open\.gif|pixel/i.test(src);
    const issues: InventoryIssue[] = [];
    if (alt === undefined) issues.push({ ruleId: "img-alt", message: "Missing alt text." });
    if (/^http:\/\//i.test(src)) issues.push({ ruleId: "img-http", message: "Image uses http." });
    if (unencoded(src)) issues.push({ ruleId: "img-src-unencoded", message: "Image URL contains unencoded characters." });
    const fileType = (src.split("?")[0]?.match(/\.([a-z0-9]+)$/i)?.[1] ?? "").toLowerCase();
    return {
      line: lineOf(image),
      src,
      alt: alt ?? "",
      altState: alt === undefined ? "missing" : alt === "" ? "decorative" : "present",
      width,
      height,
      display: styleValue(image, "display") || "inline",
      fileType,
      issues,
      passed: issues.length === 0,
      trackingPixel,
    };
  });

  const text = textContent(parsed.document).replace(/\s+/g, " ").trim();
  const words = text ? text.split(" ").length : 0;
  const preheader = parsed.elements.find((element) => /preheader/i.test(getAttr(element, "class") ?? ""));
  const fonts = new Set<string>();
  const colours = new Set<string>();
  for (const element of parsed.elements) {
    const style = getAttr(element, "style") ?? "";
    const font = style.match(/font-family\s*:\s*([^;]+)/i)?.[1];
    if (font) fonts.add(font.trim());
    for (const colour of style.match(/#(?:[0-9a-f]{3,8})\b/gi) ?? []) colours.add(colour.toLowerCase());
    const colorAttr = getAttr(element, "color") ?? getAttr(element, "bgcolor");
    if (colorAttr) colours.add(colorAttr.toLowerCase());
  }
  for (const block of parsed.css.rawBlocks ?? []) {
    for (const font of block.match(/font-family\s*:\s*([^;}{]+)/gi) ?? []) fonts.add(font.replace(/font-family\s*:\s*/i, "").trim());
    for (const colour of block.match(/#(?:[0-9a-f]{3,8})\b/gi) ?? []) colours.add(colour.toLowerCase());
  }

  const bytes = new TextEncoder().encode(html).length;
  const templates = scanTemplates(html);
  const ctas = anchors
    .filter((anchor) => isCta(anchor))
    .map((anchor) => ({
      text: textContent(anchor).replace(/\s+/g, " ").trim(),
      url: (getAttr(anchor, "href") ?? "").replace(/&amp;/g, "&"),
      line: lineOf(anchor),
    }));

  return {
    links,
    utm: { required, rows: utmRows, unique, issues: utmIssues },
    images,
    content: {
      subject: options.subject ?? "",
      preheader: options.preheader ?? "",
      detectedPreheader: preheader ? textContent(preheader).replace(/\s+/g, " ").trim() : "",
      headings: parsed.elements
        .filter((element) => /^h[1-6]$/.test(element.tagName))
        .map((element) => ({ level: element.tagName, text: textContent(element).replace(/\s+/g, " ").trim(), line: lineOf(element) })),
      wordCount: words,
      ctas,
      mergeTags: templates.tokens.map((token) => ({ platform: token.esp, tag: token.raw, line: token.line })),
      marketoRegions: parsed.elements
        .filter((element) => /\b(?:mktoText|mktoImg|mktoSnippet|mktoVideo|mktEditable|mktoModule|mktoContainer)\b/.test(getAttr(element, "class") ?? ""))
        .map((element) => ({
          kind: (getAttr(element, "class") ?? "").split(/\s+/).find((token) => /^(mkto|mktEditable)/.test(token)) ?? "",
          id: getAttr(element, "id") ?? "",
          line: lineOf(element),
        })),
      fonts: [...fonts],
      colours: [...colours],
      sizeKb: Math.round((bytes / 1024) * 10) / 10,
      gmailClipping: bytes > GMAIL_CLIP_BYTES ? "over" : bytes > GMAIL_WARN_BYTES ? "near" : "ok",
      linksTextRatio: words ? Math.round((links.length / words) * 1000) / 1000 : 0,
      imagesTextRatio: words ? Math.round((images.length / words) * 1000) / 1000 : 0,
      footer: {
        address: detectPostalAddress(text).found,
        unsubscribe: links.some((link) => link.type === "unsubscribe" || isUnsubscribe(link.url) || isUnsubscribe(link.text)),
        preferences: links.some((link) => link.type === "preference centre" || /preference/i.test(`${link.url} ${link.text}`)),
      },
    },
  };
}
