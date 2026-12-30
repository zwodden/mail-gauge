export function readingOrder(html: string): string[] {
  const withoutHidden = html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+style\s*=\s*["'][^"']*display\s*:\s*none[^"']*["'][^>]*>[\s\S]*?<\/[^>]+>/gi, " ");
  const order: string[] = [];
  const pattern = /<img\b[^>]*>|<(?:h[1-6]|p|a|li|td|th)\b[^>]*>([\s\S]*?)<\/(?:h[1-6]|p|a|li|td|th)>/gi;
  for (const match of withoutHidden.matchAll(pattern)) {
    if (match[0].startsWith("<img")) {
      const alt = match[0].match(/\balt\s*=\s*["']([^"']*)["']/i)?.[1];
      order.push(alt ? `Image: ${alt}` : "Image: missing alt text");
      continue;
    }
    const text = (match[1] ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (text) order.push(text);
  }
  return order;
}

export function imagesOffPreview(html: string): string {
  return html.replace(/<img\b[^>]*>/gi, (tag) => {
    const alt = tag.match(/\balt\s*=\s*["']([^"']*)["']/i)?.[1];
    return alt ? `[image: ${alt}]` : "[image: missing alt text]";
  });
}
