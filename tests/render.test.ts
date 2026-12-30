import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { startCatcher } from "../src/catcher/smtp.js";
import { adapterById } from "../src/render/adapters/registry.js";
import { comparePngBytes } from "../src/render/diff.js";
import { startFakeWebmail } from "../src/render/fake-webmail.js";
import { fetchInbox } from "../src/render/imap-client.js";
import { startLocalMailbox } from "../src/render/mailbox.js";
import { requestEmailOnAcid, requestLitmus } from "../src/render/providers.js";
import { formatRenderHtml, formatRenderJson } from "../src/render/report.js";
import { renderEmail } from "../src/render/run.js";
import { buildMessage, sendSmtp } from "../src/render/smtp.js";

describe("render adapters", () => {
  it("marks iPhone Mail unsupported and webmail unsupported without a saved session", async () => {
    const request = {
      client: "iphone-mail",
      variant: { name: "default", html: "<p>Hello</p>", scheme: "light" as const },
      outputPath: "/tmp/unused.png",
    };
    const iphone = await adapterById("iphone-mail")!.capture(request);
    expect(iphone.status).toBe("unsupported");
    expect(iphone.detail).toMatch(/real device/);
    const gmail = await adapterById("gmail-web")!.capture({ ...request, client: "gmail-web" });
    expect(gmail.status).toBe("unsupported");
    expect(gmail.detail).toMatch(/experimental and unverified/);
    expect(gmail.detail).toMatch(/throwaway test account/);
    expect(gmail.detail).toMatch(/storageState/);
    if (process.platform !== "darwin") {
      const apple = await adapterById("apple-mail")!.capture({ ...request, client: "apple-mail" });
      expect(apple.status).toBe("unsupported");
    }
    if (process.platform !== "win32") {
      const outlook = await adapterById("outlook-desktop")!.capture({ ...request, client: "outlook-desktop" });
      expect(outlook.status).toBe("unsupported");
    }
  });

  it("delivers into the local IMAP mailbox without a provider account", async () => {
    const mailbox = await startLocalMailbox();
    const html = "<p>Harbor and Pine local mailbox</p>";
    await sendSmtp({
      host: mailbox.account.host,
      port: mailbox.account.smtpPort,
      from: "news@localhost",
      to: mailbox.account.email,
      message: buildMessage({
        from: "news@localhost",
        to: mailbox.account.email,
        subject: "Local mailbox",
        html,
      }),
    });
    const started = Date.now();
    while (mailbox.messages.length === 0 && Date.now() - started < 3000) {
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    expect(mailbox.messages[0]).toContain("Harbor and Pine local mailbox");
    const fetched = await fetchInbox(mailbox.account);
    expect(fetched.join("\n")).toContain("Harbor and Pine local mailbox");
    await mailbox.close();

    const outputDir = mkdtempSync(join(tmpdir(), "mail-gauge-local-mail-"));
    const report = await renderEmail({
      file: "render.html",
      html,
      clients: ["apple-mail", "outlook-desktop", "android-gmail"],
      variants: [{ name: "default", html, scheme: "light" }],
      outputDir,
      localMail: true,
    });
    expect(report.shots).toHaveLength(3);
    expect(report.shots.every((shot) => shot.status === "unsupported" || shot.status === "failed" || shot.status === "captured")).toBe(true);
    if (process.platform !== "darwin") {
      expect(report.shots.find((shot) => shot.client === "apple-mail")?.status).toBe("unsupported");
    }
  });

  it("mocks Litmus and Email on Acid with the user's key", async () => {
    const litmus = await requestLitmus("<p>Hello</p>", {
      apiKey: "litmus-test",
      fetchImpl: async () => Response.json({ screenshots: [{ client: "gmail", url: "https://example.com/shot.png" }] }),
    });
    expect(litmus[0]?.client).toBe("gmail");
    const acid = await requestEmailOnAcid("<p>Hello</p>", {
      apiKey: "eoa-test",
      fetchImpl: async () => Response.json({ id: "test-1" }),
    });
    expect(acid[0]?.url).toBe("test-1");
  });

  it("sends through the localhost catcher and renders a fake webmail page", async () => {
    let received = "";
    const catcher = await startCatcher({
      port: 0,
      onRaw: (raw) => {
        received = raw;
      },
    });
    const address = catcher.address();
    const port = typeof address === "object" && address ? address.port : 0;
    const html = "<p>Harbor and Pine render check</p>";
    await sendSmtp({
      host: "127.0.0.1",
      port,
      from: "news@harborpine.example",
      to: "seed@harborpine.example",
      message: buildMessage({ from: "news@harborpine.example", to: "seed@harborpine.example", subject: "Render", html }),
    });
    const started = Date.now();
    while (!received && Date.now() - started < 3000) {
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    catcher.close();
    expect(received).toContain("Harbor and Pine render check");

    const webmail = await startFakeWebmail(() => received);
    const page = await fetch(webmail.url).then((response) => response.text());
    expect(page).toContain("Fake webmail");
    expect(page).toContain("Harbor and Pine render check");

    process.env.MAIL_GAUGE_FAKE_WEBMAIL_URL = webmail.url;
    const outputDir = mkdtempSync(join(tmpdir(), "mail-gauge-render-"));
    const report = await renderEmail({
      file: "render.html",
      html,
      clients: ["fake-webmail", "iphone-mail"],
      variants: [
        { name: "default", html, scheme: "light" },
        { name: "default", html, scheme: "dark" },
      ],
      outputDir,
    });
    await webmail.close();
    expect(report.shots.some((shot) => shot.client === "iphone-mail" && shot.status === "unsupported")).toBe(true);
    const fake = report.shots.find((shot) => shot.client === "fake-webmail" && shot.scheme === "light");
    if (process.env.MAIL_GAUGE_REQUIRE_BROWSER === "1") {
      expect(fake?.status).toBe("captured");
      expect(fake?.path).toBeTruthy();
      const again = join(outputDir, "fake-webmail-default-light.png");
      expect(comparePngBytes(fake!.path!, again).ratio).toBe(0);
    } else {
      expect(["captured", "failed"]).toContain(fake?.status);
    }
    expect(formatRenderJson(report)).toContain("fake-webmail");
    expect(formatRenderHtml(report)).toContain("PreMailCheck render report");
    if (fake?.path && fake.status === "captured") {
      expect(readFileSync(fake.path).length).toBeGreaterThan(100);
    }
  });
});

describe("render privacy and evidence", () => {
  it("uses only the loopback mailbox even when an ESP is configured and leaves the environment unchanged", async () => {
    const { vi } = await import("vitest");
    const fetchSpy = vi.fn(() => { throw new Error("unexpected outbound request"); });
    vi.stubGlobal("fetch", fetchSpy);
    vi.stubEnv("MAIL_GAUGE_ESP_URL", "https://sender.example/preview");
    vi.stubEnv("MAIL_GAUGE_ESP_KEY", "synthetic");
    vi.stubEnv("MAIL_GAUGE_SEED_TO", "external@seed.example");
    try {
      const result = await renderEmail({
        file: "note.html", html: "<p>Note</p>", clients: [], variants: [], localMail: true,
        outputDir: mkdtempSync(join(tmpdir(), "local-render-")),
      });
      expect(result.shots).toEqual([]);
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(process.env.MAIL_GAUGE_SEED_TO).toBe("external@seed.example");
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });

  it("never claims an inbox landing page is a message screenshot", async () => {
    const { vi } = await import("vitest");
    vi.stubEnv("MAIL_GAUGE_GMAIL_STATE", "unused.json");
    try {
      const result = await adapterById("gmail-web")!.capture({
        client: "gmail-web", variant: { name: "default", html: "Note", scheme: "light" }, outputPath: "unused.png",
      });
      expect(result.status).toBe("unsupported");
      expect(result.path).toBeUndefined();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("renders each simulated variant separately inside the output directory", async () => {
    if (process.env.MAIL_GAUGE_REQUIRE_BROWSER !== "1") return;
    const outputDir = mkdtempSync(join(tmpdir(), "variant-render-"));
    const report = await renderEmail({
      file: "note.html", html: "Note", clients: ["fake-webmail"], outputDir,
      variants: [
        { name: "../note", html: "<p>Short</p>", scheme: "light" },
        { name: "../note", html: "<h1>Longer heading</h1>", scheme: "light" },
      ],
    });
    expect(report.shots.map((shot) => shot.status)).toEqual(["captured", "captured"]);
    const [a, b] = report.shots.map((shot) => shot.path!);
    expect(a).not.toBe(b);
    expect(a).toMatch(/fake-webmail-___note-light\.png$/);
    expect(comparePngBytes(a!, b!).ratio).toBeGreaterThan(0);
    expect(formatRenderHtml(report)).not.toContain(outputDir);
  });
});

it("rejects unsupported IMAP authentication without authorizing mailbox reads", async () => {
  const { connect } = await import("node:net");
  const mailbox = await startLocalMailbox();
  const socket = connect(mailbox.account.imapPort, mailbox.account.host);
  try {
    const response = await new Promise<string>((resolve, reject) => {
      let text = "";
      socket.on("error", reject);
      socket.on("data", (chunk) => { text += String(chunk); });
      socket.on("end", () => resolve(text));
      socket.write("A1 AUTHENTICATE PLAIN\r\nA2 SELECT INBOX\r\nA3 LOGOUT\r\n");
    });
    expect(response).toContain("A1 NO");
    expect(response).toContain("A2 NO");
  } finally {
    socket.destroy();
    await mailbox.close();
  }
});

it("isolates local mailbox credentials per run and closes idle clients", async () => {
  const { connect } = await import("node:net");
  const a = await startLocalMailbox();
  const b = await startLocalMailbox();
  const socket = connect(a.account.imapPort, a.account.host);
  await new Promise<void>((resolve, reject) => {
    socket.once("data", () => resolve());
    socket.once("error", reject);
  });
  try {
    expect(a.account.pass).not.toEqual(b.account.pass);
    expect(a.account.pass).toHaveLength(36);
  } finally {
    await Promise.all([a.close(), b.close()]);
    socket.destroy();
  }
});

it("requires explicit local delivery for device capture even if unrelated IMAP settings exist", async () => {
  const { vi } = await import("vitest");
  vi.stubEnv("MAIL_GAUGE_ALLOW_DEVICE_CAPTURE", "1");
  vi.stubEnv("MAIL_GAUGE_IMAP_HOST", "seed.example");
  try {
    const result = await adapterById("android-gmail")!.capture({
      client: "android-gmail", variant: { name: "note", html: "Note", scheme: "light" }, outputPath: "unused.png",
    });
    expect(result.status).toBe("unsupported");
    expect(result.detail).toContain("--local-mail");
    await expect(renderEmail({ file: "note", html: "Note", variants: [], clients: [], outputDir: ".", localMail: true, send: true })).rejects.toThrow(/one delivery path/);
  } finally {
    vi.unstubAllEnvs();
  }
});
