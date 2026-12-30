export interface CompareChange {
  kind: "link" | "tag" | "css" | "token" | "size";
  message: string;
}

const TOKEN = /\{\{[^}]+\}\}|\{%[^%]+%\}|\*\|[^|]+\|\*|%%[^%]+%%|~~eloqua[\s\S]*?~~|\$\{?[A-Za-z][\w.]*\}?/g;

function hrefs(html: string): string[] {
  return [...html.matchAll(/\bhref\s*=\s*["']([^"']+)["']/gi)].map((match) => match[1]!.replace(/&amp;/g, "&"));
}

function tags(html: string): string[] {
  return [...html.matchAll(/<\/?([a-z0-9:-]+)/gi)].map((match) => match[1]!.toLowerCase());
}

function styleBlocks(html: string): string[] {
  return [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((match) => match[1]!.replace(/\s+/g, " ").trim());
}

function tokens(html: string): string[] {
  return [...html.matchAll(TOKEN)].map((match) => match[0]);
}

function hostOf(href: string): string | undefined {
  try {
    return new URL(href).host;
  } catch {
    return undefined;
  }
}

export function compareSourceAndReceived(source: string, received: string): CompareChange[] {
  const changes: CompareChange[] = [];
  const sourceHrefs = hrefs(source);
  const receivedHrefs = hrefs(received);
  for (const href of sourceHrefs) {
    if (receivedHrefs.includes(href)) continue;
    const wrapped = receivedHrefs.find((candidate) => candidate.includes(encodeURIComponent(href)) || candidate.includes(href));
    if (wrapped) {
      changes.push({ kind: "link", message: `Link was wrapped or rewritten: ${href} -> ${wrapped}` });
      continue;
    }
    const sourceHost = hostOf(href);
    const rewritten = receivedHrefs.find((candidate) => sourceHost && hostOf(candidate) && hostOf(candidate) !== sourceHost);
    if (rewritten && !sourceHrefs.includes(rewritten)) {
      changes.push({ kind: "link", message: `Link host changed: ${href} -> ${rewritten}` });
    } else if (!receivedHrefs.includes(href)) {
      changes.push({ kind: "link", message: `Source link is missing from the received message: ${href}` });
    }
  }

  const sourceTags = new Set(tags(source));
  const receivedTags = new Set(tags(received));
  for (const tag of ["style", "link", "script", "video", "form"]) {
    if (sourceTags.has(tag) && !receivedTags.has(tag)) {
      changes.push({ kind: "tag", message: `Received message no longer contains <${tag}>.` });
    }
  }

  const sourceCss = styleBlocks(source);
  const receivedCss = styleBlocks(received).join("\n");
  for (const block of sourceCss) {
    if (block && !receivedCss.includes(block.slice(0, Math.min(block.length, 80)))) {
      changes.push({ kind: "css", message: "A source <style> block is missing or was rewritten in the received message." });
      break;
    }
  }

  for (const token of tokens(received)) {
    changes.push({ kind: "token", message: `Unrendered token remains in the received message: ${token}` });
  }

  const sourceBytes = new TextEncoder().encode(source).length;
  const receivedBytes = new TextEncoder().encode(received).length;
  if (receivedBytes > sourceBytes) {
    changes.push({
      kind: "size",
      message: `Received HTML is ${receivedBytes} bytes, ${receivedBytes - sourceBytes} bytes larger than the source.`,
    });
  }
  if (receivedBytes > 102_400) {
    changes.push({
      kind: "size",
      message: `Received HTML is ${receivedBytes} bytes, above the 102400-byte Gmail clipping threshold.`,
    });
  }
  return changes;
}
