import { previewDocument } from "../../preview/document.js";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { CaptureRequest, CaptureResult, ClientAdapter } from "../types.js";
import {
  configureAndroidGmail,
  configureAppleMail,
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

async function playwrightCapture(request: CaptureRequest): Promise<CaptureResult> {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ javaScriptEnabled: false, colorScheme: request.variant.scheme });
    await page.route("**/*", (route) => route.abort());
    await page.setContent(previewDocument(request.variant.html), { waitUntil: "domcontentloaded", timeout: 5000 });
    await page.screenshot({ path: request.outputPath, fullPage: true });
    return {
      client: request.client, variant: request.variant.name, scheme: request.variant.scheme,
      status: "captured", path: request.outputPath, detail: "Simulated Chromium preview of this variant.",
    };
  } finally {
    await browser.close();
  }
}

function webmailAdapter(id: string, label: string): ClientAdapter {
  return {
    id, label, platforms: "any",
    async capture(request) {
      // A mailbox landing page cannot identify the intended message.
      return unsupported(request, `${label} message selection is experimental and unverified. No storageState is read. Use a throwaway test account and import a cropped message screenshot with received.`);
    },
  };
}

export const fakeWebmailAdapter: ClientAdapter = {
  id: "fake-webmail",
  label: "Fake webmail",
  platforms: "any",
  async capture(request) {
    try {
      return await playwrightCapture(request);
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
    if (process.env.MAIL_GAUGE_ALLOW_DEVICE_CAPTURE !== "1") return unsupported(request, "Device capture requires explicit opt-in on a dedicated test machine.");
    const account = request.local ?? mailboxAccount();
    if (!account) return missingMailbox(request, "Apple Mail");
    try {
      await configureAppleMail(account);
      await execFileAsync("screencapture", ["-x", request.outputPath], { timeout: 10000 });
      return {
        client: request.client,
        variant: request.variant.name,
        scheme: request.variant.scheme,
        status: "unverified",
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
    return unsupported(request, "Automatic Outlook screenshots are unavailable. Import a cropped message screenshot with received. No Outlook profile was changed.");
  },
};

export const androidGmailAdapter: ClientAdapter = {
  id: "android-gmail",
  label: "Android Gmail",
  platforms: "any",
  async capture(request) {
    if (process.env.MAIL_GAUGE_ALLOW_DEVICE_CAPTURE !== "1") return unsupported(request, "Device capture requires explicit opt-in on a dedicated test device.");
    try {
      const devices = await execFileAsync("adb", ["devices"]);
      if (!/\tdevice\b/.test(devices.stdout)) {
        return unsupported(request, "No Android emulator or device is connected over adb.");
      }
      const account = request.local ?? mailboxAccount();
      if (!account) return missingMailbox(request, "Android Gmail");
      await configureAndroidGmail(account);
      const shot = await execFileAsync("adb", ["exec-out", "screencap", "-p"], { encoding: "buffer", maxBuffer: 20_000_000 });
      const { writeFileSync } = await import("node:fs");
      writeFileSync(request.outputPath, shot.stdout);
      return {
        client: request.client,
        variant: request.variant.name,
        scheme: request.variant.scheme,
        status: "unverified",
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
    webmailAdapter("gmail-web", "Gmail web"),
    webmailAdapter("outlook-web", "Outlook.com"),
    webmailAdapter("yahoo-web", "Yahoo web"),
    appleMailAdapter,
    outlookDesktopAdapter,
    androidGmailAdapter,
    iphoneMailAdapter,
  ];
}

export function adapterById(id: string): ClientAdapter | undefined {
  return builtinAdapters().find((adapter) => adapter.id === id);
}
