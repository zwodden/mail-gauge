import { resolveTxt } from "node:dns/promises";
import { authenticate } from "mailauth";

export type DnsResolver = (name: string, rrtype: string) => Promise<string[][] | string[]>;

export interface AuthSummary {
  mode: "message" | "dns";
  domain?: string;
  dkim: Array<{ result: string; domain?: string; selector?: string; aligned?: boolean; comment?: string }>;
  spf?: { result: string; domain?: string; aligned?: boolean; comment?: string };
  dmarc?: { result: string; policy?: string; aligned?: boolean; comment?: string };
  bimi?: { result: string; comment?: string; location?: string };
  authenticationResults: string[];
  notes: string[];
}

export const liveResolver: DnsResolver = async (name, rrtype) => {
  if (rrtype.toUpperCase() !== "TXT") {
    throw new Error(`Unsupported DNS type ${rrtype}`);
  }
  return resolveTxt(name);
};

export function memoryResolver(records: Record<string, string[] | string[][]>): DnsResolver {
  return async (name, rrtype) => {
    if (rrtype.toUpperCase() !== "TXT") {
      return [];
    }
    const found = records[name.toLowerCase()] ?? records[name];
    if (!found) {
      const error = new Error(`ENOTFOUND ${name}`) as Error & { code: string };
      error.code = "ENOTFOUND";
      throw error;
    }
    return found;
  };
}

function flattenTxt(value: string[][] | string[]): string[] {
  return value.map((entry) => (Array.isArray(entry) ? entry.join("") : entry));
}

export function parseAuthenticationResults(headers: Record<string, string> | undefined): string[] {
  const raw = headers?.["authentication-results"];
  if (!raw) {
    return [];
  }
  return raw.split(/,(?=\s*[a-z0-9.-]+\s*;)/i).map((part) => part.trim()).filter(Boolean);
}

export function domainFromAddress(value: string | undefined): string | undefined {
  const match = value?.match(/@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/);
  return match?.[1]?.toLowerCase();
}

function resultOf(value: unknown): string {
  if (!value || typeof value !== "object") {
    return "none";
  }
  const record = value as { status?: { result?: string }; result?: string };
  return (record.status?.result ?? record.result ?? "none").toLowerCase();
}

export async function authenticateMessage(
  raw: string,
  options: { resolver?: DnsResolver; sender?: string; ip?: string } = {},
): Promise<AuthSummary> {
  const resolver = options.resolver ?? liveResolver;
  const result = await authenticate(raw, {
    resolver,
    sender: options.sender,
    ip: options.ip,
    disableArc: true,
  });
  const dkimResults = (result.dkim?.results ?? []).map((entry) => ({
    result: (entry.status?.result ?? "none").toLowerCase(),
    domain: entry.signingDomain,
    selector: entry.selector,
    aligned: Boolean(result.dmarc && result.dmarc.alignment?.dkim?.result && entry.status?.result === "pass"),
    comment: entry.status?.comment ?? entry.info,
  }));
  return {
    mode: "message",
    domain: domainFromAddress(options.sender) ?? domainFromAddress(result.dkim?.results?.[0]?.signingDomain),
    dkim: dkimResults,
    spf: result.spf
      ? {
          result: resultOf(result.spf),
          domain: result.spf.domain,
          aligned: Boolean(result.dmarc && result.dmarc.alignment?.spf?.result),
          comment: result.spf.status?.comment,
        }
      : undefined,
    dmarc: result.dmarc
      ? {
          result: resultOf(result.dmarc),
          policy: (result.dmarc as { policy?: string }).policy,
          aligned: resultOf(result.dmarc) === "pass",
          comment: result.dmarc.status?.comment,
        }
      : undefined,
    bimi: result.bimi
      ? {
          result: resultOf(result.bimi),
          comment: result.bimi.status?.comment,
          location: (result.bimi as { location?: string }).location,
        }
      : undefined,
    authenticationResults: [],
    notes: options.ip ? [] : ["SPF needs the connecting IP. Without --client-ip, SPF is reported only from Authentication-Results or skipped."],
  };
}

async function txtRecords(resolver: DnsResolver, name: string): Promise<string[]> {
  try {
    return flattenTxt(await resolver(name, "TXT"));
  } catch {
    return [];
  }
}

export async function authenticateDomain(domain: string, resolver: DnsResolver = liveResolver): Promise<AuthSummary> {
  const host = domain.toLowerCase().replace(/\.$/, "");
  const spf = (await txtRecords(resolver, host)).filter((record) => /^v=spf1\b/i.test(record));
  const dmarc = (await txtRecords(resolver, `_dmarc.${host}`)).filter((record) => /^v=DMARC1\b/i.test(record));
  const bimi = (await txtRecords(resolver, `default._bimi.${host}`)).filter((record) => /^v=BIMI1\b/i.test(record));
  const policy = dmarc[0]?.match(/\bp=([a-z]+)/i)?.[1]?.toLowerCase();
  return {
    mode: "dns",
    domain: host,
    dkim: [],
    spf: {
      result: spf.length === 1 ? "record" : spf.length === 0 ? "none" : "permerror",
      domain: host,
      comment: spf[0],
    },
    dmarc: {
      result: dmarc.length === 1 ? "record" : dmarc.length === 0 ? "none" : "permerror",
      policy,
      comment: dmarc[0],
    },
    bimi: {
      result: bimi.length === 1 ? "record" : bimi.length === 0 ? "none" : "permerror",
      comment: bimi[0],
      location: bimi[0]?.match(/\bl=([^;\s]+)/i)?.[1],
    },
    authenticationResults: [],
    notes: [
      "DNS-only checks confirm that SPF, DMARC, and BIMI records exist. They do not verify a signature or DMARC alignment.",
    ],
  };
}
