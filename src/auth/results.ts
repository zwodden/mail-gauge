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

export function parseAuthenticationResults(headers: Record<string, string> | undefined): string[] {
  const raw = headers?.["authentication-results"];
  if (!raw) {
    return [];
  }
  return raw.split(/,(?=\s*[a-z0-9.-]+\s*;)/i).map((part) => part.trim()).filter(Boolean);
}
