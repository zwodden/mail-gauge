import { createHash } from "node:crypto";
import { parseEml, hasMailtoUnsubscribe, hasOneClickUnsubscribe } from "../parse/eml.js";

export interface ReceiptOptions {
  receiver?: string;
  placement?: string;
  expectedMessageId?: string;
  client?: string;
  scheme?: string;
  capture?: Buffer;
}

const sha256 = (data: Buffer | string) => createHash("sha256").update(data).digest("hex");
export const MAX_CAPTURE_BYTES = 16 * 1024 * 1024;

// Read only method results at the start of a clause. Comments and quoted
// property values may contain arbitrary text, including semicolons.
function clauses(value: string): string[] {
  let depth = 0;
  let quoted = false;
  let part = "";
  const result: string[] = [];
  for (let i = 0; i < value.length; i++) {
    const char = value[i]!;
    if ((quoted || depth) && char === "\\") { i++; continue; }
    if (!depth && char === '"') { quoted = !quoted; part += " "; continue; }
    if (quoted) continue;
    if (char === "(") { depth++; part += " "; continue; }
    if (char === ")") { if (!depth) return []; depth--; continue; }
    if (depth) continue;
    if (char === ";") { result.push(part.trim()); part = ""; }
    else part += char;
  }
  if (quoted || depth) return [];
  result.push(part.trim());
  return result;
}

export function receiverResults(value: string) {
  const [source, ...parts] = clauses(value);
  const receiver = source?.match(/^([a-z0-9][a-z0-9.-]*)(?:\s+\d+)?$/i)?.[1]?.toLowerCase();
  if (!receiver || !parts.length) return undefined;
  const results: Array<{ method: string; result: string }> = [];
  for (const clause of parts) {
    const match = /^(spf|dkim|dmarc|arc|bimi)(?:\/\d+)?\s*=\s*(pass|fail|softfail|neutral|none|policy|temperror|permerror|bestguesspass|hardfail)(?=\s|$)/i.exec(clause);
    if (match) results.push({ method: match[1]!.toLowerCase(), result: match[2]!.toLowerCase() });
  }
  return { receiver, results };
}

function captureInfo(png: Buffer | undefined, client?: string, scheme?: string) {
  if (!png) return undefined;
  if (!client?.trim() || client.length > 100 || /[\r\n]/.test(client)) throw new Error("A screenshot needs a short --client label.");
  if (png.length > MAX_CAPTURE_BYTES || png.length < 45 ||
      png.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
      png.readUInt32BE(8) !== 13 || png.toString("ascii", 12, 16) !== "IHDR" ||
      png.subarray(-12).toString("hex") !== "0000000049454e44ae426082") {
    throw new Error("Supply a cropped PNG screenshot up to 16 MiB.");
  }
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  if (!width || !height || width * height > 50_000_000) throw new Error("Invalid or oversized screenshot dimensions.");
  return { source: "operator-supplied", client: client.trim(), scheme: scheme ?? "unknown", width, height, sha256: sha256(png) };
}

export function inspectReceived(raw: Buffer | string, options: ReceiptOptions = {}) {
  const parsed = parseEml(raw.toString());
  if (!parsed.headerLines.some(({ name }) => /^(?:from|message-id|received|date|authentication-results)$/i.test(name))) {
    throw new Error("Expected an original received RFC 5322 message with headers.");
  }
  const placement = options.placement ?? "unknown";
  if (!["inbox", "spam", "other", "unknown"].includes(placement)) throw new Error("Invalid --placement. Choose inbox, spam, other or unknown.");
  if (options.scheme && !["light", "dark"].includes(options.scheme)) throw new Error("Specify light or dark for one actual screenshot.");
  const receiver = options.receiver?.trim().toLowerCase();
  if (options.receiver !== undefined && (!receiver || !/^[a-z0-9][a-z0-9.-]*$/.test(receiver))) throw new Error("Invalid --receiver authentication service ID.");
  const fields = (name: string) => parsed.headerLines.filter((h) => h.name.toLowerCase() === name);
  const ids = fields("message-id");
  if (options.expectedMessageId !== undefined && (!options.expectedMessageId.trim() || ids.length !== 1 || ids[0]!.value !== options.expectedMessageId.trim())) {
    throw new Error("Expected Message-ID did not match exactly one received header.");
  }
  const auth = fields("authentication-results");
  const reports = auth.flatMap(({ value }) => {
    const report = receiverResults(value);
    return report && (!receiver || report.receiver === receiver) ? [report] : [];
  });
  const ambiguous = receiver && reports.length > 1;
  const warnings = [
    "Authentication-Results contains header claims. Verify the receiving system and original message independently.",
    "Placement is a single operator observation. Authentication cannot predict inbox placement.",
  ];
  if (!reports.length) warnings.push("No matching parseable Authentication-Results header.");
  if (ambiguous) warnings.push("Multiple headers match the receiver. Review all of them before relying on the results.");
  if (reports.some((r) => !r.results.length)) warnings.push("A header had no recognized method results.");
  if (options.capture) warnings.push("The operator must confirm the screenshot shows this exact message, client and theme.");
  const uniqueList = fields("list-unsubscribe").length === 1;
  return {
    messageSha256: sha256(raw),
    messageId: options.expectedMessageId !== undefined ? "matched" : ids.length === 1 ? "present" : ids.length ? "ambiguous" : "absent",
    placement, placementSource: placement === "unknown" ? "unknown" : "operator",
    receivedHeaderCount: fields("received").length,
    authentication: { source: "reported-headers", selectedReceiver: receiver, headerCount: auth.length, reports },
    mime: { htmlBytes: parsed.html === undefined ? null : Buffer.byteLength(parsed.html), hasText: parsed.text !== undefined },
    unsubscribeSyntax: {
      httpsOneClick: uniqueList && fields("list-unsubscribe-post").length === 1 && hasOneClickUnsubscribe(parsed.headers),
      mailto: uniqueList && hasMailtoUnsubscribe(parsed.headers),
    },
    capture: captureInfo(options.capture, options.client, options.scheme),
    warnings,
  };
}

export type ReceiptReport = ReturnType<typeof inspectReceived>;

export function formatReceipt(report: ReceiptReport): string {
  const lines = [
    "Mail Gauge | Received message",
    `Message SHA-256: ${report.messageSha256}`,
    `Message-ID: ${report.messageId}`,
    `Observed folder: ${report.placement} (${report.placementSource})`,
    `Received headers: ${report.receivedHeaderCount}`,
    `HTML bytes: ${report.mime.htmlBytes ?? "unavailable"} | Plain text: ${report.mime.hasText ? "present" : "absent"}`,
    `Unsubscribe syntax only | HTTPS one-click: ${report.unsubscribeSyntax.httpsOneClick} | mailto: ${report.unsubscribeSyntax.mailto}`,
    `Reported authentication (${report.authentication.headerCount} header(s))`,
    ...report.authentication.reports.map((r) => `  ${r.receiver}: ${r.results.map((m) => m.method + "=" + m.result).join(", ") || "no recognized results"}`),
  ];
  if (report.capture) lines.push(`Supplied image: ${report.capture.client} / ${report.capture.scheme} / ${report.capture.width} × ${report.capture.height}`);
  return [...lines, "", ...report.warnings].join("\n") + "\n";
}

export function formatReceiptHtml(report: ReceiptReport, png?: Buffer): string {
  if (report.capture && (!png || sha256(png) !== report.capture.sha256)) throw new Error("Screenshot differs from the inspected image.");
  const details = formatReceipt(report).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const image = report.capture && png ? `<h2>Supplied client screenshot</h2><img alt="Manually supplied message view" src="data:image/png;base64,${png.toString("base64")}">` : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Received message | Mail Gauge</title><style>body{max-width:70rem;margin:auto;padding:1rem;font:16px/1.6 system-ui;color:#172735}pre{white-space:pre-wrap;overflow-wrap:anywhere}img{max-width:100%;height:auto}</style></head><body><main><h1>Received message</h1><pre>${details}</pre>${image}</main></body></html>\n`;
}
