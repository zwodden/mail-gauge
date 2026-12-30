export { checkHtml } from "./engine.js";
export { formatHtml } from "./report/html.js";
export { MAIL_GAUGE_VERSION } from "./version.js";
export { builtinRules } from "./rules/registry.js";

import { builtinRules } from "./rules/registry.js";

export function ruleCatalog() {
  return builtinRules.map((rule) => rule.meta);
}
