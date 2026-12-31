import { backgroundDeclarationIsEmpty, defineRule, draftFromOffset } from "./helpers.js";
import { featureBySlug, supportFor } from "../compat/data.js";
import { offsetInRanges } from "../parse/mso.js";
import type { Rule } from "../types.js";

interface DetectedFeature {
  slug: string;
  offset: number;
  critical: boolean;
}

const CRITICAL = new Set([
  "css-display-flex",
  "css-display-grid",
  "css-position",
  "css-background-image",
  "css-at-import",
  "css-variables",
  "html-video",
  "html-audio",
  "html-form",
  "html-svg",
  "html-picture",
  "image-webp",
  "image-svg",
  "image-avif",
  "image-base64",
  "css-max-width",
]);

function detectFeatures(source: string): DetectedFeature[] {
  const found: DetectedFeature[] = [];
  const add = (slug: string, offset: number, critical = CRITICAL.has(slug)) => {
    found.push({ slug, offset, critical });
  };

  const checks: Array<[RegExp, string]> = [
    [/display\s*:\s*(?:inline-)?flex/gi, "css-display-flex"],
    [/display\s*:\s*(?:inline-)?grid/gi, "css-display-grid"],
    [/position\s*:\s*(?:absolute|fixed|sticky|relative)/gi, "css-position"],
    [/float\s*:\s*(?:left|right)/gi, "css-float"],
    [/background(?:-image)?\s*:[^;]*url\(/gi, "css-background-image"],
    [/@import\b/gi, "css-at-import"],
    [/@font-face\b/gi, "css-at-font-face"],
    [/@media\b/gi, "css-at-media"],
    [/var\(--/gi, "css-variables"],
    [/border-radius\s*:/gi, "css-border-radius"],
    [/box-shadow\s*:/gi, "css-box-shadow"],
    [/max-width\s*:/gi, "css-max-width"],
    [/<video\b/gi, "html-video"],
    [/<audio\b/gi, "html-audio"],
    [/<form\b/gi, "html-form"],
    [/<svg\b/gi, "html-svg"],
    [/<picture\b/gi, "html-picture"],
    [/<link\b[^>]*stylesheet/gi, "html-link"],
    [/\.webp(?:\?|["'\s]|$)/gi, "image-webp"],
    [/\.svg(?:\?|["'\s]|$)/gi, "image-svg"],
    [/\.avif(?:\?|["'\s]|$)/gi, "image-avif"],
    [/data:image\//gi, "image-base64"],
  ];

  for (const [pattern, slug] of checks) {
    for (const match of source.matchAll(pattern)) {
      const offset = match.index ?? 0;
      if (slug === "css-background-image" && backgroundDeclarationIsEmpty(source, offset)) continue;
      add(slug, offset);
    }
  }
  return found;
}

export const compatRules: Rule[] = [
  defineRule(
    {
      id: "compat-unsupported",
      category: "compat",
      severity: "warning",
      title: "Feature unsupported in a target client",
      summary: "Reports HTML, CSS, and image features that Can I email marks unsupported in the selected clients.",
      rationale: "A feature that works in Apple Mail can disappear in Gmail or classic Outlook.",
      fix: "Provide a fallback, or drop the feature for the clients you must support.",
      limitations: "This uses the latest bundled Can I email result per client platform. It does not render the email. Partial support is reported only in full compatibility mode. Missing or unknown support data is not verified. Other client-specific safeguards run independently.",
    },
    (ctx) => {
      if (ctx.config.compat === "off") return [];
      const findings = [];
      const seen = new Set<string>();
      for (const feature of detectFeatures(ctx.source)) {
        if (ctx.config.compat === "critical" && !feature.critical) continue;
        if (offsetInRanges(feature.offset, ctx.mso.msoOnlyRanges) && !ctx.config.clients.includes("outlook.windows")) {
          continue;
        }
        const unsupported = ctx.config.clients.filter((client: string) => {
          if (client === "outlook.windows" && offsetInRanges(feature.offset, ctx.mso.notMsoRanges)) {
            return false;
          }
          if (client !== "outlook.windows" && offsetInRanges(feature.offset, ctx.mso.msoOnlyRanges)) {
            return false;
          }
          const support = supportFor(feature.slug, client);
          return support === "n" || (ctx.config.compat === "full" && support === "a");
        });
        if (unsupported.length === 0) continue;
        const key = `${feature.slug}:${unsupported.join(",")}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const meta = featureBySlug(feature.slug);
        findings.push(
          draftFromOffset(
            ctx,
            feature.offset,
            `${meta?.title ?? feature.slug} is not fully supported in ${unsupported.join(", ")}.`,
            { clients: unsupported },
          ),
        );
      }
      return findings;
    },
  ),
];
