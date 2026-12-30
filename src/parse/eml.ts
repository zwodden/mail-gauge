import { MAX_EML_BYTES, assertInputSize } from "../limits.js";

export interface ParsedEml {
  headers: Record<string, string>;
  headerLines: Array<{ name: string; value: string; line: number }>;
  html?: string;
  text?: string;
  subject?: string;
}

function decodePart(body: string, encoding: string | undefined, charset?: string): string {
  const normalized = encoding?.trim().toLowerCase();
  let bytes: Buffer;
  if (normalized === "quoted-printable") {
    // Unwrap soft line breaks before interpreting octets as one byte stream.
    const binary = Buffer.from(body.replace(/=\r?\n/g, ""), "utf8").toString("latin1")
      .replace(/=([0-9A-Fa-f]{2})/g, (_match, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)));
    bytes = Buffer.from(binary, "latin1");
  } else if (normalized === "base64") {
    bytes = Buffer.from(body, "base64");
  } else {
    return body;
  }
  try {
    return new TextDecoder(charset ?? "utf-8").decode(bytes);
  } catch {
    return bytes.toString("utf8");
  }
}

function unfoldHeaders(raw: string): { headers: Record<string, string>; headerLines: ParsedEml["headerLines"]; body: string } {
  const split = raw.search(/\r?\n\r?\n/);
  const headerText = split === -1 ? raw : raw.slice(0, split);
  const body = split === -1 ? "" : raw.slice(split).replace(/^\r?\n\r?\n/, "");
  const unfolded = headerText.replace(/\r?\n[ \t]+/g, " ");
  const headers: Record<string, string> = Object.create(null);
  const headerLines: ParsedEml["headerLines"] = [];
  const lines = unfolded.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const colon = line.indexOf(":");
    if (colon <= 0) {
      continue;
    }
    const name = line.slice(0, colon).trim();
    const value = line.slice(colon + 1).trim();
    const key = name.toLowerCase();
    headers[key] = headers[key] ? `${headers[key]}, ${value}` : value;
    headerLines.push({ name, value, line: index + 1 });
  }
  return { headers, headerLines, body };
}

function headerParam(value: string | undefined, name: string): string | undefined {
  if (!value) {
    return undefined;
  }
  const match = value.match(new RegExp(`${name}\\s*=\\s*"([^"]+)"|${name}\\s*=\\s*([^;\\s]+)`, "i"));
  return match?.[1] ?? match?.[2];
}

function parseEntity(raw: string): { headers: Record<string, string>; body: string } {
  const parsed = unfoldHeaders(raw);
  return { headers: parsed.headers, body: parsed.body };
}

function* splitMultipart(body: string, boundary: string): Generator<string> {
  if (boundary.length > 70 || /[\r\n]/.test(boundary)) throw new Error("Invalid MIME boundary.");
  const marker = `--${boundary}`;
  let start: number | undefined;
  let offset = 0;
  while (offset < body.length) {
    const newline = body.indexOf("\n", offset);
    const end = newline < 0 ? body.length : newline;
    if (body.startsWith(marker, offset)) {
      const line = body.slice(offset, end).trimEnd();
      if (line === marker || line === marker + "--") {
        if (start !== undefined) yield body.slice(start, offset).replace(/\r?\n$/, "");
        if (line.endsWith(marker + "--")) return;
        start = end + 1;
      }
    }
    offset = end + 1;
  }
  if (start !== undefined) yield body.slice(start);
}

function collectBodies(
  headers: Record<string, string>,
  body: string,
  into: { html?: string; text?: string },
  depth = 0,
  budget = { remaining: 512 },
): void {
  if (depth > 24 || --budget.remaining < 0) throw new Error("Message exceeds MIME nesting or part limit.");
  if (/^attachment\b/i.test(headers["content-disposition"] ?? "")) return;
  const contentType = headers["content-type"] ?? "text/plain";
  const encoding = headers["content-transfer-encoding"];
  if (/multipart\//i.test(contentType)) {
    const boundary = headerParam(contentType, "boundary");
    if (!boundary) {
      return;
    }
    for (const part of splitMultipart(body, boundary)) {
      const entity = parseEntity(part);
      collectBodies(entity.headers, entity.body, into, depth + 1, budget);
    }
    return;
  }
  if (!/^text\/(?:html|plain)\b/i.test(contentType)) return;
  const decoded = decodePart(body, encoding, headerParam(contentType, "charset"));
  if (/text\/html/i.test(contentType) && into.html === undefined) {
    into.html = decoded;
  } else if (/text\/plain/i.test(contentType) && into.text === undefined) {
    into.text = decoded;
  }
}

export function parseEml(source: string): ParsedEml {
  assertInputSize(source, MAX_EML_BYTES, "EML input");
  const parsed = unfoldHeaders(source.replace(/^\uFEFF/, ""));
  const bodies: { html?: string; text?: string } = {};
  collectBodies(parsed.headers, parsed.body, bodies);
  if (!parsed.headers["content-type"] && !parsed.headers["content-disposition"] && !bodies.html && /<html[\s>]/i.test(parsed.body)) {
    bodies.html = parsed.body;
  }
  return {
    headers: parsed.headers,
    headerLines: parsed.headerLines,
    html: bodies.html,
    text: bodies.text,
    subject: parsed.headers.subject,
  };
}

export function headerValue(headers: Record<string, string> | undefined, name: string): string | undefined {
  return headers?.[name.toLowerCase()];
}

/** Header syntax signals only; no endpoint request or DKIM verification. */
export function hasOneClickUnsubscribe(headers: Record<string, string> | undefined): boolean {
  const list = headerValue(headers, "list-unsubscribe") ?? "";
  const post = headerValue(headers, "list-unsubscribe-post") ?? "";
  if (!/^List-Unsubscribe=One-Click$/i.test(post.trim())) return false;
  return [...list.matchAll(/<([^<>\s]+)>/g)].some((match) => {
    try {
      const raw = match[1] ?? "";
      if (!/^https:\/\//i.test(raw)) return false;
      const url = new URL(raw);
      return Boolean(url.hostname) && !url.username && !url.password;
    } catch {
      return false;
    }
  });
}

export function hasMailtoUnsubscribe(headers: Record<string, string> | undefined): boolean {
  const list = headerValue(headers, "list-unsubscribe") ?? "";
  return /<mailto:[^<>@\s]+@[^<>@\s?]+(?:\?[^<>\s]*)?>/i.test(list);
}
