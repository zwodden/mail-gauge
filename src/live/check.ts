import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { isUnsubscribe } from "../rules/helpers.js";
import { isBlockedMetadataHost, isPrivateAddress, isPrivateHost, normalizeHost } from "../net/address.js";

export interface LiveCheckResult {
  url: string;
  ok: boolean;
  status?: number;
  reason?: string;
  skipped?: boolean;
}

interface ResolvedTarget {
  url: URL;
  address: string;
  family: 4 | 6;
}

const MAX_BODY_BYTES = 64_000;

export function isSafePublicUrl(raw: string): { ok: boolean; reason?: string; url?: URL } {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: "URL is not absolute." };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { ok: false, reason: "Only http and https URLs can be checked." };
  }
  if (url.username || url.password) {
    return { ok: false, reason: "URLs with credentials are not fetched." };
  }
  const host = normalizeHost(url.hostname);
  if (isBlockedMetadataHost(host) || isPrivateHost(host) || host.endsWith(".localhost")) {
    return { ok: false, reason: "Private, local, or metadata hosts are not fetched." };
  }
  if (isUnsubscribe(raw) || /one[-_]?click|list-unsubscribe/i.test(raw)) {
    return { ok: false, reason: "Unsubscribe and one-click links are never requested." };
  }
  return { ok: true, url };
}

async function resolvePublic(hostname: string): Promise<{ address: string; family: 4 | 6 }> {
  const host = normalizeHost(hostname);
  if (isIP(host)) {
    if (isPrivateAddress(host)) {
      throw new Error("Resolved address is private.");
    }
    return { address: host, family: isIP(host) === 6 ? 6 : 4 };
  }
  const records = await lookup(host, { all: true, verbatim: true });
  if (records.length === 0) {
    throw new Error("Host did not resolve.");
  }
  for (const record of records) {
    if (isPrivateAddress(record.address) || isPrivateHost(record.address)) {
      throw new Error(`Host resolved to a private address (${record.address}).`);
    }
  }
  const first = records[0]!;
  return { address: first.address, family: first.family === 6 ? 6 : 4 };
}

function requestPinned(
  target: ResolvedTarget,
  method: "HEAD" | "GET",
  timeoutMs: number,
  collectBody = false,
): Promise<{ status: number; location?: string; body?: string }> {
  const lib = target.url.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    const req = lib.request(
      {
        protocol: target.url.protocol,
        hostname: target.address,
        servername: normalizeHost(target.url.hostname),
        port: target.url.port || (target.url.protocol === "https:" ? 443 : 80),
        path: `${target.url.pathname}${target.url.search}`,
        method,
        headers: {
          host: target.url.host,
          "user-agent": "mail-gauge/0.1 (+https://github.com/zwodden/mail-gauge)",
          accept: "*/*",
        },
        timeout: timeoutMs,
        lookup: (_hostname, _options, callback) => {
          callback(null, target.address, target.family);
        },
      },
      (response) => {
        let received = 0;
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => {
          received += chunk.length;
          if (collectBody && received <= MAX_BODY_BYTES) {
            chunks.push(chunk);
          }
          if (received > MAX_BODY_BYTES) {
            response.destroy();
          }
        });
        response.on("end", () => {
          resolve({
            status: response.statusCode ?? 0,
            location: typeof response.headers.location === "string" ? response.headers.location : undefined,
            body: collectBody ? Buffer.concat(chunks).toString("utf8") : undefined,
          });
        });
        response.on("error", reject);
      },
    );
    req.on("timeout", () => {
      req.destroy(new Error("Request timed out."));
    });
    req.on("error", reject);
    req.end();
  });
}

async function pin(url: URL): Promise<ResolvedTarget> {
  const resolved = await resolvePublic(url.hostname);
  return { url, ...resolved };
}

export async function checkLiveUrl(raw: string, timeoutMs = 5000): Promise<LiveCheckResult> {
  const safety = isSafePublicUrl(raw);
  if (!safety.ok || !safety.url) {
    return { url: raw, ok: true, skipped: true, reason: safety.reason };
  }
  try {
    let current = await pin(safety.url);
    for (let hop = 0; hop < 4; hop += 1) {
      let response = await requestPinned(current, "HEAD", timeoutMs);
      if (response.status === 405 || response.status === 403 || response.status === 501) {
        response = await requestPinned(current, "GET", timeoutMs);
      }
      if (response.status >= 300 && response.status < 400) {
        if (!response.location) {
          return { url: raw, ok: false, status: response.status, reason: "Redirect without a Location header." };
        }
        const next = new URL(response.location, current.url);
        const nextSafety = isSafePublicUrl(next.href);
        if (!nextSafety.ok || !nextSafety.url) {
          return { url: raw, ok: false, status: response.status, reason: nextSafety.reason ?? "Unsafe redirect." };
        }
        current = await pin(nextSafety.url);
        continue;
      }
      return {
        url: raw,
        ok: response.status >= 200 && response.status < 400,
        status: response.status,
        reason: response.status >= 400 ? `HTTP ${response.status}` : undefined,
      };
    }
    return { url: raw, ok: false, reason: "Too many redirects." };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Request failed.";
    return { url: raw, ok: false, reason };
  }
}

export async function fetchPublicPage(
  raw: string,
  timeoutMs = 5000,
): Promise<{ url: string; ok: boolean; status?: number; text?: string; reason?: string; skipped?: boolean }> {
  const safety = isSafePublicUrl(raw);
  if (!safety.ok || !safety.url) {
    return { url: raw, ok: false, skipped: true, reason: safety.reason };
  }
  try {
    let current = await pin(safety.url);
    for (let hop = 0; hop < 4; hop += 1) {
      const response = await requestPinned(current, "GET", timeoutMs, true);
      if (response.status >= 300 && response.status < 400) {
        if (!response.location) {
          return { url: raw, ok: false, status: response.status, reason: "Redirect without a Location header." };
        }
        const next = new URL(response.location, current.url);
        const nextSafety = isSafePublicUrl(next.href);
        if (!nextSafety.ok || !nextSafety.url) {
          return { url: raw, ok: false, status: response.status, reason: nextSafety.reason ?? "Unsafe redirect." };
        }
        current = await pin(nextSafety.url);
        continue;
      }
      return {
        url: raw,
        ok: response.status >= 200 && response.status < 400,
        status: response.status,
        text: response.body ?? "",
        reason: response.status >= 400 ? `HTTP ${response.status}` : undefined,
      };
    }
    return { url: raw, ok: false, reason: "Too many redirects." };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Request failed.";
    return { url: raw, ok: false, reason };
  }
}
