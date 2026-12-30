import { previewDocument } from "../preview/document.js";
export interface LayoutIssue {
  ruleId: string;
  message: string;
}

export interface Box {
  tag: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  overflowHidden: boolean;
  scrollWidth: number;
  clientWidth: number;
  color: string;
  background: string;
  interactive: boolean;
}

export function analyzeLayout(boxes: Box[], viewportWidth: number, scrollWidth: number): LayoutIssue[] {
  const issues: LayoutIssue[] = [];
  if (scrollWidth > viewportWidth + 2) {
    issues.push({ ruleId: "browser-overflow", message: `Content is ${scrollWidth}px wide in a ${viewportWidth}px viewport.` });
  }
  for (const box of boxes) {
    if (box.overflowHidden && box.scrollWidth > box.clientWidth + 2 && box.text.trim()) {
      issues.push({ ruleId: "browser-clipped-text", message: `Text is clipped: "${box.text.trim().slice(0, 40)}".` });
    }
    if (box.text.trim().length >= 8 && box.fontSize > 0 && box.fontSize < 12) {
      issues.push({ ruleId: "browser-tiny-text", message: `Rendered text is ${box.fontSize.toFixed(1)}px: "${box.text.trim().slice(0, 40)}".` });
    }
    if (box.interactive && (box.width < 44 || box.height < 44) && viewportWidth <= 480) {
      issues.push({ ruleId: "browser-tap-target", message: `Tap target is ${Math.round(box.width)}×${Math.round(box.height)}px, below 44×44.` });
    }
  }
  const visible = boxes.filter((box) => box.text.trim().length > 0 && box.width > 0 && box.height > 0);
  for (let i = 0; i < visible.length; i += 1) {
    for (let j = i + 1; j < visible.length; j += 1) {
      const a = visible[i]!;
      const b = visible[j]!;
      const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
      const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
      if (overlapX > 8 && overlapY > 8) {
        issues.push({
          ruleId: "browser-overlap",
          message: `Text overlaps: "${a.text.trim().slice(0, 24)}" and "${b.text.trim().slice(0, 24)}".`,
        });
      }
    }
  }
  return issues.slice(0, 40);
}

async function importPlaywright(): Promise<unknown> {
  const attempts: Array<() => Promise<unknown>> = [
    () => {
      const specifier = "playwright";
      return import(specifier);
    },
    async () => {
      const { createRequire } = await import("node:module");
      const { pathToFileURL } = await import("node:url");
      const require = createRequire(pathToFileURL(`${process.cwd()}/package.json`));
      return import(pathToFileURL(require.resolve("playwright")).href);
    },
  ];
  const globalRoot = process.env.npm_config_prefix ? `${process.env.npm_config_prefix}/lib/node_modules/playwright` : undefined;
  if (globalRoot) {
    attempts.push(async () => {
      const { pathToFileURL } = await import("node:url");
      return import(pathToFileURL(`${globalRoot}/index.js`).href);
    });
  }
  let lastError: unknown;
  for (const attempt of attempts) {
    try {
      return await attempt();
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("playwright is not installed");
}

export async function loadPlaywright(): Promise<{
  chromium: { launch: (options: { headless: boolean }) => Promise<{ newPage: (options: { javaScriptEnabled: boolean; viewport: { width: number; height: number } }) => Promise<BrowserPage>; close: () => Promise<void> }> };
}> {
  try {
    return (await importPlaywright()) as never;
  } catch {
    throw new Error("Browser checks need Playwright installed alongside PreMailCheck: npm install playwright && npx playwright install chromium");
  }
}

interface BrowserPage {
  route: (pattern: string, handler: (route: { abort: () => Promise<void> }) => void) => Promise<void>;
  setContent: (html: string, options: { waitUntil: "domcontentloaded"; timeout: number }) => Promise<void>;
  evaluate: <T>(fn: () => T) => Promise<T>;
  screenshot: (options: { path: string; fullPage: boolean }) => Promise<void>;
  emulateMedia: (options: { colorScheme: "dark" }) => Promise<void>;
  close: () => Promise<void>;
}

export async function runBrowserLayout(
  html: string,
  options: { screenshotsDir?: string; allowNetwork?: boolean } = {},
): Promise<LayoutIssue[]> {
  const playwright = await loadPlaywright();
  const browser = await playwright.chromium.launch({ headless: true });
  const issues: LayoutIssue[] = [];
  try {
    const source = options.allowNetwork ? html : previewDocument(html);
    for (const viewport of [
      { name: "mobile", width: 375, height: 667 },
      { name: "desktop", width: 1280, height: 800 },
    ]) {
      const page = await browser.newPage({ viewport, javaScriptEnabled: false });
      if (!options.allowNetwork) {
        await page.route("**/*", (route) => route.abort());
      }
      await page.setContent(source, { waitUntil: "domcontentloaded", timeout: 5000 });
      const metrics = await page.evaluate(() => {
        const boxes = [...document.querySelectorAll("body *")].slice(0, 400).map((node) => {
          const element = node as HTMLElement;
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          const text = [...element.childNodes]
            .filter((child) => child.nodeType === Node.TEXT_NODE)
            .map((child) => child.textContent ?? "")
            .join("")
            .trim();
          return {
            tag: element.tagName.toLowerCase(),
            text,
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
            fontSize: Number.parseFloat(style.fontSize) || 0,
            overflowHidden: style.overflow === "hidden" || style.overflowX === "hidden",
            scrollWidth: element.scrollWidth,
            clientWidth: element.clientWidth,
            color: style.color,
            background: style.backgroundColor,
            interactive: element.tagName === "A" || element.tagName === "BUTTON",
          };
        });
        return { boxes, scrollWidth: document.documentElement.scrollWidth };
      });
      for (const issue of analyzeLayout(metrics.boxes, viewport.width, metrics.scrollWidth)) {
        issues.push({ ...issue, message: `${viewport.name}: ${issue.message}` });
      }
      if (options.screenshotsDir) {
        await page.screenshot({ path: `${options.screenshotsDir}/${viewport.name}.png`, fullPage: true });
      }
      await page.emulateMedia({ colorScheme: "dark" });
      const dark = await page.evaluate(() => {
        const samples = [...document.querySelectorAll("p, a, td, h1, h2, span")].slice(0, 40);
        return samples.map((node) => {
          const style = getComputedStyle(node);
          return { color: style.color, background: style.backgroundColor, text: (node.textContent ?? "").trim().slice(0, 40) };
        });
      });
      for (const sample of dark) {
        if (sample.text.length < 8) continue;
        const fg = parseRgb(sample.color);
        const bg = parseRgb(sample.background);
        if (!fg || !bg) continue;
        const ratio = contrast(fg, bg);
        if (ratio < 4.5) {
          issues.push({
            ruleId: "browser-dark-contrast",
            message: `${viewport.name} dark mode contrast ${ratio.toFixed(2)}:1 for "${sample.text}".`,
          });
        }
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
  return issues;
}

function parseRgb(value: string): [number, number, number] | undefined {
  const match = value.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!match) return undefined;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function channel(value: number): number {
  const scaled = value / 255;
  return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
}

function contrast(fg: [number, number, number], bg: [number, number, number]): number {
  const l1 = 0.2126 * channel(fg[0]) + 0.7152 * channel(fg[1]) + 0.0722 * channel(fg[2]);
  const l2 = 0.2126 * channel(bg[0]) + 0.7152 * channel(bg[1]) + 0.0722 * channel(bg[2]);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}
