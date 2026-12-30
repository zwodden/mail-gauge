function isIP(value: string): 0 | 4 | 6 {
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(value)) return 4;
  if (value.includes(":")) return 6;
  return 0;
}

function stripBrackets(host: string): string {
  return host.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
}

function ipv4Octets(value: string): [number, number, number, number] | undefined {
  const match = value.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!match) {
    return undefined;
  }
  const octets = match.slice(1).map((part) => Number(part)) as [number, number, number, number];
  if (octets.some((octet) => octet > 255)) {
    return undefined;
  }
  return octets;
}

function isPrivateIpv4(octets: [number, number, number, number]): boolean {
  const [a, b] = octets;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51) return true;
  if (a === 203 && b === 0) return true;
  if (a >= 224) return true;
  return false;
}

function expandIpv6(value: string): number[] | undefined {
  const raw = value.split("%")[0] ?? value;
  if (raw.includes(".")) {
    const lastColon = raw.lastIndexOf(":");
    const mapped = ipv4Octets(raw.slice(lastColon + 1));
    if (!mapped) {
      return undefined;
    }
    const head = raw.slice(0, lastColon);
    const high = ((mapped[0] << 8) | mapped[1]).toString(16);
    const low = ((mapped[2] << 8) | mapped[3]).toString(16);
    return expandIpv6(`${head}:${high}:${low}`);
  }
  const sides = raw.split("::");
  if (sides.length > 2) {
    return undefined;
  }
  const parseSide = (side: string): number[] =>
    side
      .split(":")
      .filter(Boolean)
      .map((part) => Number.parseInt(part, 16));
  const left = sides[0] ? parseSide(sides[0]) : [];
  const right = sides.length === 2 && sides[1] ? parseSide(sides[1]) : [];
  if ([...left, ...right].some((part) => Number.isNaN(part) || part > 0xffff)) {
    return undefined;
  }
  if (sides.length === 1) {
    return left.length === 8 ? left : undefined;
  }
  const fill = 8 - left.length - right.length;
  if (fill < 0) {
    return undefined;
  }
  return [...left, ...Array.from({ length: fill }, () => 0), ...right];
}

function ipv4FromMapped(parts: number[]): [number, number, number, number] | undefined {
  const prefixZero = parts.slice(0, 5).every((part) => part === 0);
  if (!prefixZero) {
    return undefined;
  }
  if (parts[5] !== 0xffff && parts[5] !== 0) {
    return undefined;
  }
  if (parts[5] === 0 && parts[6] === 0 && (parts[7] === 0 || parts[7] === 1)) {
    return undefined;
  }
  const high = parts[6] ?? 0;
  const low = parts[7] ?? 0;
  return [high >> 8, high & 0xff, low >> 8, low & 0xff];
}

function isPrivateIpv6(value: string): boolean {
  const parts = expandIpv6(value);
  if (!parts) {
    return true;
  }
  if (parts.every((part) => part === 0)) return true;
  if (parts.slice(0, 7).every((part) => part === 0) && parts[7] === 1) return true;
  const first = parts[0] ?? 0;
  if ((first & 0xfe00) === 0xfc00) return true;
  if ((first & 0xffc0) === 0xfe80) return true;
  if ((first & 0xff00) === 0xff00) return true;
  if (first === 0x2001 && parts[1] === 0xdb8) return true;
  const mapped = ipv4FromMapped(parts);
  if (mapped) {
    return isPrivateIpv4(mapped);
  }
  return false;
}

export function normalizeHost(host: string): string {
  return stripBrackets(host);
}

export function isPrivateAddress(address: string): boolean {
  const value = stripBrackets(address);
  const version = isIP(value);
  if (version === 4) {
    const octets = ipv4Octets(value);
    return !octets || isPrivateIpv4(octets);
  }
  if (version === 6) {
    return isPrivateIpv6(value);
  }
  return false;
}

export function isPrivateHost(host: string): boolean {
  const value = stripBrackets(host);
  if (!value) {
    return true;
  }
  if (
    value === "localhost" ||
    value.endsWith(".localhost") ||
    value.endsWith(".local") ||
    value.endsWith(".internal") ||
    value.endsWith(".lan") ||
    value === "metadata.google.internal" ||
    value === "metadata"
  ) {
    return true;
  }
  if (isIP(value) || value.includes(":")) {
    return isPrivateAddress(value);
  }
  return false;
}

export function isBlockedMetadataHost(host: string): boolean {
  const value = stripBrackets(host);
  return value === "metadata.google.internal" || value === "metadata" || value === "169.254.169.254";
}
