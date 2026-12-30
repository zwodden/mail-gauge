import { supportFor } from "../compat/data.js";

export interface SimulationResult {
  client: string;
  html: string;
  changes: string[];
  label: string;
}

function unsupported(slug: string, client: string): boolean {
  return supportFor(slug, client) === "n";
}

export function simulateClient(html: string, client: string): SimulationResult {
  let next = html;
  const changes: string[] = [];
  const replace = (pattern: RegExp, replacement: string, reason: string) => {
    if (!pattern.test(next)) return;
    next = next.replace(pattern, replacement);
    changes.push(reason);
  };

  if (unsupported("css-display-flex", client)) {
    replace(/display\s*:\s*(?:inline-)?flex/gi, "display:block", "Replaced flex layout with block layout.");
  }
  if (unsupported("css-display-grid", client)) {
    replace(/display\s*:\s*(?:inline-)?grid/gi, "display:block", "Replaced grid layout with block layout.");
  }
  if (unsupported("css-position", client)) {
    replace(/position\s*:\s*(?:absolute|fixed|sticky)/gi, "position:static", "Removed unsupported positioning.");
  }
  if (unsupported("html-video", client)) {
    replace(/<video\b[\s\S]*?<\/video>/gi, "<!-- video removed in client simulation -->", "Removed video.");
  }
  if (unsupported("html-audio", client)) {
    replace(/<audio\b[\s\S]*?<\/audio>/gi, "<!-- audio removed in client simulation -->", "Removed audio.");
  }
  if (unsupported("css-variables", client)) {
    replace(/var\(--[^)]+\)/gi, "inherit", "Replaced CSS variables.");
  }
  if (unsupported("image-webp", client)) {
    replace(/\.webp\b/gi, ".png", "Replaced WebP references with PNG.");
  }

  const label = `Approximate ${client} simulation. This is not a real client render.`;
  const banner = `<!-- ${label} -->`;
  return { client, html: `${banner}\n${next}`, changes, label };
}
