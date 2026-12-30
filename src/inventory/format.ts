import type { EmailInventory } from "./collect.js";

export function formatInventory(inventory: EmailInventory): string {
  const lines = [
    `Links: ${inventory.links.length}`,
    ...inventory.links.map(
      (link) =>
        `  L${link.line} ${link.passed ? "ok" : "issue"} ${link.type} ${link.url || "(empty)"} ${link.issues.map((issue) => issue.message).join("; ")}`.trimEnd(),
    ),
    `UTM issues: ${inventory.utm.issues.length + inventory.utm.rows.filter((row) => row.issues.length).length}`,
    `Images: ${inventory.images.length}, tracking pixels: ${inventory.images.filter((image) => image.trackingPixel).length}`,
    `Words: ${inventory.content.wordCount}. Size: ${inventory.content.sizeKb} KB. Gmail clipping: ${inventory.content.gmailClipping}.`,
    `Footer: address ${inventory.content.footer.address ? "yes" : "no"}, unsubscribe ${inventory.content.footer.unsubscribe ? "yes" : "no"}, preferences ${inventory.content.footer.preferences ? "yes" : "no"}.`,
  ];
  return `${lines.join("\n")}\n`;
}

export function formatInventoryHtml(inventory: EmailInventory): string {
  const linkRows = inventory.links
    .map(
      (link) =>
        `<tr><td>${link.line}</td><td>${escapeHtml(link.text)}</td><td>${escapeHtml(link.url)}</td><td>${escapeHtml(link.domain)}</td><td>${escapeHtml(link.type)}</td><td>${link.passed ? "pass" : escapeHtml(link.issues.map((issue) => issue.message).join("; "))}</td></tr>`,
    )
    .join("");
  return `<section><h2>Inventory</h2><table><thead><tr><th>Line</th><th>Text</th><th>URL</th><th>Domain</th><th>Type</th><th>Status</th></tr></thead><tbody>${linkRows}</tbody></table></section>`;
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
