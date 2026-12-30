import type { Rule } from "../types.js";
import { htmlRules } from "./html.js";
import { cssRules } from "./css.js";
import { outlookRules } from "./outlook.js";
import { gmailRules } from "./gmail.js";
import { layoutRules } from "./layout.js";
import { linkRules } from "./links.js";
import { imageRules } from "./images.js";
import { a11yRules } from "./a11y.js";
import { complianceRules } from "./compliance.js";
import { templateRules } from "./template.js";
import { contentRules } from "./content.js";
import { securityRules } from "./security.js";
import { plaintextRules } from "./plaintext.js";
import { compatRules } from "./compat.js";
import { liveRules } from "./live.js";
import { marketoRules } from "./marketo.js";
import { emlRules } from "./eml.js";
import { depthRules } from "./depth.js";
import { authRules } from "./auth.js";
import { browserRules } from "./browser.js";
import { reviewRules } from "./review.js";
import { platformRules } from "./platform.js";
import { privacyRules } from "./privacy.js";

export const builtinRules: Rule[] = [
  ...htmlRules,
  ...cssRules,
  ...outlookRules,
  ...gmailRules,
  ...layoutRules,
  ...linkRules,
  ...imageRules,
  ...a11yRules,
  ...complianceRules,
  ...templateRules,
  ...contentRules,
  ...securityRules,
  ...plaintextRules,
  ...compatRules,
  ...liveRules,
  ...marketoRules,
  ...emlRules,
  ...depthRules,
  ...authRules,
  ...browserRules,
  ...reviewRules,
  ...platformRules,
  ...privacyRules,
];

export function rulesById(extra: Rule[] = []): Map<string, Rule> {
  const map = new Map<string, Rule>();
  for (const rule of [...builtinRules, ...extra]) {
    map.set(rule.meta.id, rule);
  }
  return map;
}

export function ruleCountsByCategory(rules: Rule[] = builtinRules): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const rule of rules) {
    counts[rule.meta.category] = (counts[rule.meta.category] ?? 0) + 1;
  }
  return counts;
}
