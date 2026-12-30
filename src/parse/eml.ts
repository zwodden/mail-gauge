import { MAX_EML_BYTES, assertInputSize } from "../limits.js";

export interface ParsedEml {
  headers: Record<string, string>;
  headerLines: Array<{ name: string; value: string; line: number }>;
  html?: string;
  text?: string;
  subject?: string;
}

function decodeQuotedPrintable(input: string): string {
  return input
    .replace(/=\r?\n/g, "")
    .replace(/=([0-9A-Fa-f]{2})/g, (_match, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)));
}

function decodePart(body: string, encoding: string | undefined): string {
  const normalized = (encoding ?? "7bit").toLowerCase();
  if (normalized === "quoted-printable") {
    return decodeQuotedPrintable(body);
  }
  if (normalized === "base64") {
    try {
      return Buffer.from(body.replace(/\s+/g, ""), "base64").toString("utf8");
    } catch {
      return body;
    }
  }
  return body;
}

function unfoldHeaders(raw: string): { headers: Record<string, string>; headerLines: ParsedEml["headerLines"]; body: string } {
  const split = raw.search(/\r?\n\r?\n/);
  const headerText = split === -1 ? raw : raw.slice(0, split);
  const body = split === -1 ? "" : raw.slice(split).replace(/^\r?\n\r?\n/, "");
  const unfolded = headerText.replace(/\r?\n[ \t]+/g, " ");
  const headers: Record<string, string> = {};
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

function splitMultipart(body: string, boundary: string): string[] {
  const marker = `--${boundary}`;
  const parts: string[] = [];
  const chunks = body.split(marker);
  for (const chunk of chunks) {
    const trimmed = chunk.replace(/^\r?\n/, "").replace(/\r?\n$/, "");
    if (!trimmed || trimmed === "--" || trimmed.startsWith("--")) {
      continue;
    }
    parts.push(trimmed.replace(/\r?\n--$/, ""));
  }
  return parts;
}

function collectBodies(
  headers: Record<string, string>,
  body: string,
  into: { html?: string; text?: string },
): void {
  const contentType = headers["content-type"] ?? "text/plain";
  const encoding = headers["content-transfer-encoding"];
  if (/multipart\//i.test(contentType)) {
    const boundary = headerParam(contentType, "boundary");
    if (!boundary) {
      return;
    }
    for (const part of splitMultipart(body, boundary)) {
      const entity = parseEntity(part);
      collectBodies(entity.headers, entity.body, into);
    }
    return;
  }
  const decoded = decodePart(body, encoding);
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
  if (!bodies.html && /<html[\s>]/i.test(parsed.body)) {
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
