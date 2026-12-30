export const MAX_HTML_BYTES = 1_500_000;
export const MAX_TEXT_BYTES = 500_000;
export const MAX_EML_BYTES = 2_500_000;
export const MAX_FINDINGS_PER_RULE = 50;
export const MAX_LIVE_URLS = 40;
export const MAX_INPUT_FILES = 500;

export function utf8Bytes(source: string): number {
  return new TextEncoder().encode(source).length;
}

export function assertInputSize(source: string, limit: number, label: string): void {
  const bytes = utf8Bytes(source);
  if (bytes > limit) {
    throw new Error(`${label} is ${bytes} bytes, above the ${limit}-byte PreMailCheck limit.`);
  }
}
