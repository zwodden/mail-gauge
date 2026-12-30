export type PlatformName = "eloqua" | "marketo" | "hubspot" | "klaviyo" | "sfmc" | "braze";

export interface MigrationItem {
  kind: "token" | "link";
  value: string;
  suggestion: string;
}

export interface MigrationReport {
  from: PlatformName;
  to: PlatformName;
  inventory: MigrationItem[];
  leftovers: string[];
}

const PATTERNS: Record<PlatformName, RegExp> = {
  eloqua: /<span[^>]*eloquaemail[^>]*>[\s\S]*?<\/span>|~~eloqua[\s\S]*?~~/gi,
  marketo: /\{\{\s*(?:lead|company|system|my)\.[^}]+\}\}/gi,
  hubspot: /\{\{\s*(?:contact\.|unsubscribe_link|site_settings\.)[^}]*\}\}/gi,
  klaviyo: /\{\{\s*(?:first_name|person\.)[^}]*\}\}|\{%\s*unsubscribe(?:_link)?\b[^%]*%\}/gi,
  sfmc: /%%(?:=|\[)?[A-Za-z_][^%]*%%/g,
  braze: /\{\{\s*\$\{[^}]+\}\s*\}\}|\{\{\s*custom_attribute\.\$\{[^}]+\}\s*\}\}/g,
};

const SUGGESTIONS: Record<PlatformName, string> = {
  eloqua: "Replace with an Eloqua field merge span or documented URL syntax.",
  marketo: "Replace with a Marketo token such as {{lead.First Name:default=there}}.",
  hubspot: "Replace with a HubSpot token such as {{ contact.firstname }}.",
  klaviyo: "Replace with a Klaviyo tag such as {{ first_name }} or {% unsubscribe_link %}.",
  sfmc: "Replace with a Marketing Cloud personalization string such as %%firstname%%.",
  braze: "Replace with a Braze tag such as {{${first_name}}}.",
};

function links(html: string): string[] {
  return [...html.matchAll(/\bhref\s*=\s*["']([^"']+)["']/gi)].map((match) => match[1]!);
}

export function checkMigration(html: string, from: PlatformName, to: PlatformName): MigrationReport {
  const inventory: MigrationItem[] = [];
  for (const match of html.matchAll(PATTERNS[from])) {
    inventory.push({ kind: "token", value: match[0], suggestion: SUGGESTIONS[to] });
  }
  for (const href of links(html)) {
    inventory.push({ kind: "link", value: href, suggestion: `Confirm this link still resolves after moving to ${to}.` });
  }
  const leftovers = [...html.matchAll(PATTERNS[from])].map((match) => match[0]);
  return { from, to, inventory, leftovers };
}

export function formatMigration(report: MigrationReport): string {
  const lines = [
    `Migration inventory: ${report.from} -> ${report.to}`,
    `Tokens and links to convert: ${report.inventory.length}`,
    ...report.inventory.map((item) => `- ${item.kind}: ${item.value} | ${item.suggestion}`),
    `Leftover ${report.from} syntax: ${report.leftovers.length}`,
    ...report.leftovers.map((item) => `- ${item}`),
  ];
  return `${lines.join("\n")}\n`;
}
