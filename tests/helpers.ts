import { runRule } from "../src/engine.js";
import type { CheckOptions, Finding } from "../src/types.js";

export async function findingsFor(ruleId: string, html: string, options: CheckOptions = {}): Promise<Finding[]> {
  return runRule(ruleId, html, options);
}

export const shell = (body: string, head = ""): string => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <title>Fixture</title>
  <style>
    @media only screen and (max-width: 620px) { .container { width: 100% !important; } }
    @media (prefers-color-scheme: dark) { body { background: #111111; color: #f5f5f5; } }
    ${head}
  </style>
</head>
<body style="margin:0;background:#ffffff;color:#1a1a1a;">
  <div class="preheader" style="display:none;max-height:0;overflow:hidden;mso-hide:all;">A short preview line that explains the offer in the inbox.</div>
  ${body}
</body>
</html>`;
