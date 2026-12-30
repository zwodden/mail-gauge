export interface SafeFixResult {
  html: string;
  changes: string[];
}

function has(html: string, pattern: RegExp): boolean {
  return pattern.test(html);
}

export function applySafeFixes(html: string): SafeFixResult {
  let next = html;
  const changes: string[] = [];
  const insertHead = (snippet: string, reason: string) => {
    if (/<head[\s>]/i.test(next)) {
      next = next.replace(/<head([^>]*)>/i, `<head$1>\n  ${snippet}`);
    } else if (/<html[\s>]/i.test(next)) {
      next = next.replace(/<html([^>]*)>/i, `<html$1>\n<head>\n  ${snippet}\n</head>`);
    } else {
      next = `${snippet}\n${next}`;
    }
    changes.push(reason);
  };

  if (!/^<!DOCTYPE html>/i.test(next.trim())) {
    next = `<!DOCTYPE html>\n${next}`;
    changes.push("Added <!DOCTYPE html>.");
  }
  if (/<html\b/i.test(next) && !/<html\b[^>]*\blang\s*=/i.test(next)) {
    next = next.replace(/<html\b/i, '<html lang="en"');
    changes.push('Added lang="en" to <html>.');
  }
  if (!has(next, /<meta\b[^>]*charset\s*=/i)) {
    insertHead('<meta charset="utf-8">', "Added charset meta.");
  }
  if (!has(next, /<meta\b[^>]*name\s*=\s*["']viewport["']/i)) {
    insertHead('<meta name="viewport" content="width=device-width, initial-scale=1">', "Added viewport meta.");
  }
  if (!has(next, /<meta\b[^>]*name\s*=\s*["']color-scheme["']/i) && !/color-scheme\s*:/i.test(next)) {
    insertHead('<meta name="color-scheme" content="light dark">', "Added color-scheme meta.");
  }
  return { html: next, changes };
}

export function unifiedDiff(before: string, after: string, file: string): string {
  if (before === after) {
    return `No changes for ${file}.\n`;
  }
  const left = before.split("\n");
  const right = after.split("\n");
  const lines = [`--- ${file}`, `+++ ${file}`];
  const max = Math.max(left.length, right.length);
  for (let i = 0; i < max; i += 1) {
    if (left[i] === right[i]) continue;
    if (left[i] !== undefined) lines.push(`-${left[i]}`);
    if (right[i] !== undefined) lines.push(`+${right[i]}`);
  }
  return `${lines.join("\n")}\n`;
}

export function preservesProtectedMarkup(before: string, after: string): boolean {
  const tokens = before.match(/\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\}|<!--\[if[\s\S]*?<!\[endif\]-->|%%[\s\S]*?%%/g) ?? [];
  return tokens.every((token) => after.includes(token));
}
