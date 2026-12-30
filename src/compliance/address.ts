const STREET_WORDS =
  "street|st|avenue|ave|road|rd|lane|ln|boulevard|blvd|drive|dr|way|court|ct|place|pl|terrace|close|crescent|gardens|square|row|walk|highway|hwy|parkway|pkwy|circle|cir";

const PATTERNS: RegExp[] = [
  new RegExp(String.raw`\b\d{1,6}\s+[A-Za-z0-9.'’-]+\s+(?:${STREET_WORDS})\b`, "i"),
  /\b\d{1,6}[A-Za-z]?\s+[A-Za-zÀ-ÿ.'’-]+(?:\s+[A-Za-zÀ-ÿ.'’-]+){0,4}\s+\d{4,6}\b/,
  /\b(?:rue|avenue|boulevard|chemin|place|allée|allee)\s+[A-Za-zÀ-ÿ0-9'’ -]{2,40}\b/i,
  /\b[A-Za-zÀ-ÿ.'’-]+(?:straße|strasse|str\.|platz|weg|allee|gasse)\s+\d{1,4}[a-z]?\b/i,
  /\b\d{1,4}[a-z]?\s+[A-Za-zÀ-ÿ.'’-]+(?:straße|strasse|str\.)\b/i,
  /\b(?:calle|avenida|carrera|rua|avenida)\s+[A-Za-zÀ-ÿ0-9'’ -]{2,40}\b/i,
  /\b\d{1,4}-\d{1,4}-\d{1,4}\b/,
  /\b\d{3}-\d{4}\b/,
  /\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/i,
  /\b[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z]\s?\d[ABCEGHJ-NPRSTV-Z]\d\b/i,
  /\b\d{4}\s?[A-Z]{2}\b/,
  /\b\d{5}(?:-\d{4})?\b/,
  /\b\d{6}\b/,
  /\bP\.?\s*O\.?\s*Box\s+\d+/i,
  /\b(?:postbus|postfach|boîte postale|apartado)\s+\d+/i,
];

const ESP_TOKENS = [
  /\{\{\s*company\.(?:address|city|zip|postal)/i,
  /\{\{\s*system\.(?:mailingAddress|companyAddress)/i,
  /\{\{\s*site_settings\.company_(?:street_address_1|city|zip|country)/i,
  /\*\|(?:LIST:ADDRESSLINE|HTML:LIST_ADDRESS|LIST:ADDRESS|LIST:CITY|LIST:ZIP)\|\*/i,
  /%%(?:Member_Addr|Member_City|Member_PostalCode|Member_Busname|Member_State)%%/i,
  /~~eloqua\.\.type--emailfield\.\.syntax--(?:address|city|postal)/i,
];

export interface AddressMatch {
  found: boolean;
  reason?: string;
}

export function detectPostalAddress(text: string, knownAddresses: string[] = []): AddressMatch {
  const haystack = text.replace(/\s+/g, " ").trim();
  for (const known of knownAddresses) {
    if (known.trim() && haystack.toLowerCase().includes(known.trim().toLowerCase())) {
      return { found: true, reason: "known address from configuration" };
    }
  }
  if (ESP_TOKENS.some((pattern) => pattern.test(haystack))) {
    return { found: true, reason: "ESP address token" };
  }
  const street = PATTERNS[0]?.test(haystack) || PATTERNS[1]?.test(haystack) || PATTERNS[2]?.test(haystack) || PATTERNS[3]?.test(haystack) || PATTERNS[4]?.test(haystack) || PATTERNS[5]?.test(haystack);
  const postal = PATTERNS.slice(6).some((pattern) => pattern.test(haystack)) || /\b\d{4,6}\b/.test(haystack);
  if (street && postal) {
    return { found: true, reason: "street and postal-code pattern" };
  }
  if (/\bP\.?\s*O\.?\s*Box\s+\d+/i.test(haystack) && postal) {
    return { found: true, reason: "post office box and postal code" };
  }
  if (street && /\b(?:suite|floor|unit|building)\b/i.test(haystack)) {
    return { found: true, reason: "street and unit pattern" };
  }
  return { found: false };
}
