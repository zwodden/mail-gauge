import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { CaptureRequest, CaptureResult, ClientAdapter } from "../types.js";
import {
  configureAndroidGmail,
  configureAppleMail,
  configureOutlookDesktop,
  mailboxAccount,
  missingMailbox,
} from "./native.js";

const execFileAsync = promisify(execFile);

function unsupported(request: CaptureRequest, detail: string): CaptureResult {
  return {
    client: request.client,
    variant: request.variant.name,
    scheme: request.variant.scheme,
    status: "unsupported",
    detail,
  };
}

async function playwrightCapture(request: CaptureRequest, url: string, storageState?: string): Promise<CaptureResult> {
  const specifier = "playwright";
  const playwright = (await import(specifier)) as {
    chromium: {
      launch: (options: { headless: boolean }) => Promise<{
        newContext: (options: { storageState?: string; colorScheme: "light" | "dark" }) => Promise<{
          newPage: () => Promise<{
            goto: (url: string, options: { waitUntil: "domcontentloaded" }) => Promise<void>;
            setContent: (html: string) => Promise<void>;
            screenshot: (options: { path: string; fullPage: boolean }) => Promise<void>;
          }>;
          close: () => Promise<void>;
        }>;
        close: () => Promise<void>;
      }>;
    };
  };
  const browser = await playwright.chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ storageState, colorScheme: request.variant.scheme });
    const page = await context.newPage();
    if (url.startsWith("content:")) {
      await page.setContent(request.variant.html);
    } else {
      await page.goto(url, { waitUntil: "domcontentloaded" });
    }
    await page.screenshot({ path: request.outputPath, fullPage: true });
    await context.close();
    return {
      client: request.client,
      variant: request.variant.name,
      scheme: request.variant.scheme,
      status: "captured",
      path: request.outputPath,
      detail: `Captured ${request.client} with Playwright.`,
    };
  } finally {
    await browser.close();
  }
}

function webmailAdapter(id: string, label: string, inboxUrl: string, stateEnv: string): ClientAdapter {
  return {
    id,
    label,
    platforms: "any",
    async capture(request) {
      const state = process.env[stateEnv];
      if (!state) {
        return unsupported(request, `${label} is experimental and unverified. It needs a throwaway test account the user owns, saved as Playwright storageState in ${stateEnv}. Never use a personal account. Login, captcha, and 2FA are manual.`);
      }
      try {
        return await playwrightCapture(request, inboxUrl, state);
      } catch (error) {
        return {
          client: request.client,
          variant: request.variant.name,
          scheme: request.variant.scheme,
          status: "failed",
          detail: error instanceof Error ? error.message : "Playwright capture failed.",
        };
      }
    },
  };
}

export const fakeWebmailAdapter: ClientAdapter = {
  id: "fake-webmail",
  label: "Fake webmail",
  platforms: "any",
  async capture(request) {
    const url = process.env.MAIL_GAUGE_FAKE_WEBMAIL_URL;
    if (!url) return unsupported(request, "MAIL_GAUGE_FAKE_WEBMAIL_URL is not set.");
    try {
      return await playwrightCapture(request, url);
    } catch (error) {
      return {
        client: request.client,
        variant: request.variant.name,
        scheme: request.variant.scheme,
        status: "failed",
        detail: error instanceof Error ? error.message : "Fake webmail capture failed.",
      };
    }
  },
};

export const appleMailAdapter: ClientAdapter = {
  id: "apple-mail",
  label: "Apple Mail",
  platforms: ["darwin"],
  async capture(request) {
    if (process.platform !== "darwin") {
      return unsupported(request, "Apple Mail capture needs macOS, osascript, and screencapture.");
    }
    const account = mailboxAccount();
    if (!account) return missingMailbox(request, "Apple Mail");
    try {
      await configureAppleMail(account);
      await execFileAsync("screencapture", ["-x", request.outputPath], { timeout: 10000 });
      return {
        client: request.client,
        variant: request.variant.name,
        scheme: request.variant.scheme,
        status: "captured",
        path: request.outputPath,
        detail: `Captured Apple Mail after configuring local IMAP ${account.host}:${account.imapPort}. This is a screen capture, not a cropped message view.`,
      };
    } catch (error) {
      return {
        client: request.client,
        variant: request.variant.name,
        scheme: request.variant.scheme,
        status: "failed",
        detail: error instanceof Error ? error.message : "Apple Mail capture failed.",
      };
    }
  },
};

export const outlookDesktopAdapter: ClientAdapter = {
  id: "outlook-desktop",
  label: "Outlook desktop",
  platforms: ["win32"],
  async capture(request) {
    if (process.platform !== "win32") {
      return unsupported(request, "Outlook desktop capture needs Windows, PowerShell, and the user's own Microsoft 365 licence.");
    }
    const account = mailboxAccount();
    if (!account) return missingMailbox(request, "Outlook desktop");
    try {
      await configureOutlookDesktop(account);
      return unsupported(
        request,
        `Outlook COM started against local IMAP ${account.host}:${account.imapPort}. Screenshot capture still needs a desktop session and the user's own Microsoft 365 licence. No screenshot was written.`,
      );
    } catch (error) {
      return {
        client: request.client,
        variant: request.variant.name,
        scheme: request.variant.scheme,
        status: "failed",
        detail: error instanceof Error ? error.message : "Outlook desktop automation failed.",
      };
    }
  },
};

export const androidGmailAdapter: ClientAdapter = {
  id: "android-gmail",
  label: "Android Gmail",
  platforms: "any",
  async capture(request) {
    try {
      const devices = await execFileAsync("adb", ["devices"]);
      if (!/\tdevice\b/.test(devices.stdout)) {
        return unsupported(request, "No Android emulator or device is connected over adb.");
      }
      const account = mailboxAccount();
      if (!account) return missingMailbox(request, "Android Gmail");
      await configureAndroidGmail(account);
      const shot = await execFileAsync("adb", ["exec-out", "screencap", "-p"], { encoding: "buffer", maxBuffer: 20_000_000 });
      const { writeFileSync } = await import("node:fs");
      writeFileSync(request.outputPath, shot.stdout);
      return {
        client: request.client,
        variant: request.variant.name,
        scheme: request.variant.scheme,
        status: "captured",
        path: request.outputPath,
        detail: `Captured the Android screen after pointing the emulator at local IMAP ${account.host}:${account.imapPort}. Gmail account setup on the emulator may still need a one-time confirmation.`,
      };
    } catch (error) {
      return unsupported(request, error instanceof Error ? error.message : "adb is not available.");
    }
  },
};

export const iphoneMailAdapter: ClientAdapter = {
  id: "iphone-mail",
  label: "iPhone Mail",
  platforms: "any",
  async capture(request) {
    return unsupported(
      request,
      "iPhone Mail is unsupported without a real device. A device-cloud adapter can implement this interface later.",
    );
  },
};

export interface DeviceCloudAdapter extends ClientAdapter {
  provider: string;
}

export function builtinAdapters(): ClientAdapter[] {
  return [
    fakeWebmailAdapter,
    webmailAdapter("gmail-web", "Gmail web", "https://mail.google.com/mail/u/0/#inbox", "MAIL_GAUGE_GMAIL_STATE"),
    webmailAdapter("outlook-web", "Outlook.com", "https://outlook.live.com/mail/0/", "MAIL_GAUGE_OUTLOOK_STATE"),
    webmailAdapter("yahoo-web", "Yahoo web", "https://mail.yahoo.com/", "MAIL_GAUGE_YAHOO_STATE"),
    appleMailAdapter,
    outlookDesktopAdapter,
    androidGmailAdapter,
    iphoneMailAdapter,
  ];
}

export function adapterById(id: string): ClientAdapter | undefined {
  return builtinAdapters().find((adapter) => adapter.id === id);
}
