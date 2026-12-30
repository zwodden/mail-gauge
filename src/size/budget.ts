const GMAIL_CLIP = 102_400;

export interface SizeBudget {
  totalBytes: number;
  styleBytes: number;
  modules: Array<{ name: string; bytes: number }>;
  suggestions: string[];
  clippingRisk: boolean;
}

function bytes(value: string): number {
  return new TextEncoder().encode(value).length;
}

export function measureSizeBudget(html: string): SizeBudget {
  const styles = [...html.matchAll(/<style\b[^>]*>[\s\S]*?<\/style>/gi)].map((match) => match[0]);
  const styleBytes = styles.reduce((sum, style) => sum + bytes(style), 0);
  const modules = [...html.matchAll(/<(?:table|div|section)\b([^>]*)>([\s\S]*?)<\/(?:table|div|section)>/gi)].slice(0, 40).map((match, index) => {
    const id = match[1]?.match(/\bid\s*=\s*["']([^"']+)["']/i)?.[1] ?? `block-${index + 1}`;
    return { name: id, bytes: bytes(match[0]) };
  });
  const totalBytes = bytes(html);
  const suggestions: string[] = [];
  if (totalBytes > GMAIL_CLIP) {
    suggestions.push(`HTML is ${totalBytes} bytes, above the ${GMAIL_CLIP}-byte Gmail clipping threshold.`);
  } else if (totalBytes > GMAIL_CLIP * 0.8) {
    suggestions.push(`HTML is ${totalBytes} bytes, within 20% of the Gmail clipping threshold.`);
  }
  if (styleBytes > 16_384) {
    suggestions.push(`Style blocks total ${styleBytes} bytes. Gmail may ignore CSS after the first 16,384 characters of head styles.`);
  }
  const largest = [...modules].sort((a, b) => b.bytes - a.bytes)[0];
  if (largest && largest.bytes > 20_000) {
    suggestions.push(`Module ${largest.name} is ${largest.bytes} bytes. Trim repeated markup or move nonessential content.`);
  }
  if (/data:image\//i.test(html)) {
    suggestions.push("Inline base64 images increase message size. Host the image and use an absolute URL.");
  }
  return { totalBytes, styleBytes, modules, suggestions, clippingRisk: totalBytes > GMAIL_CLIP };
}

export function formatSizeBudget(report: SizeBudget): string {
  const lines = [
    `Size budget: ${report.totalBytes} bytes. Styles: ${report.styleBytes} bytes. Clipping risk: ${report.clippingRisk ? "yes" : "no"}.`,
    ...report.modules.slice(0, 8).map((module) => `- ${module.name}: ${module.bytes} bytes`),
    ...report.suggestions.map((suggestion) => `Suggestion: ${suggestion}`),
  ];
  return `${lines.join("\n")}\n`;
}
