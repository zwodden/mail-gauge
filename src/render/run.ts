import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { checkHtml } from "../engine.js";
import { adapterById } from "./adapters/registry.js";
import { comparePngBytes } from "./diff.js";
import { startLocalMailbox, type LocalMailbox, type MailboxAccount } from "./mailbox.js";
import { buildMessage, sendEsp, sendSmtp } from "./smtp.js";
import type { RenderReport, RenderVariant } from "./types.js";

export interface RenderOptions {
  file: string;
  html: string;
  subject?: string;
  clients: string[];
  variants: RenderVariant[];
  outputDir: string;
  send?: boolean;
  localMail?: boolean;
  baselineDir?: string;
}

export async function renderEmail(options: RenderOptions): Promise<RenderReport> {
  if (options.localMail && options.send) throw new Error("Choose one delivery path: localMail or send.");
  mkdirSync(options.outputDir, { recursive: true });
  let mailbox: LocalMailbox | undefined;
  if (options.localMail) {
    mailbox = await startLocalMailbox();
  }
  try {
    return await renderWithMailbox(options, mailbox?.account);
  } finally {
    await mailbox?.close();
  }
}

async function renderWithMailbox(options: RenderOptions, local?: MailboxAccount): Promise<RenderReport> {
  if (local) {
    const from = "news@localhost";
    await sendSmtp({
      host: local.host, port: local.smtpPort, from, to: local.email,
      message: buildMessage({ from, to: local.email, subject: options.subject ?? "PreMailCheck render", html: options.html }),
    });
  } else if (options.send) {
    if (process.env.MAIL_GAUGE_ESP_URL) {
      await sendEsp(options.html, options.subject ?? "PreMailCheck render");
    } else {
      const host = process.env.MAIL_GAUGE_SMTP_HOST;
      const to = process.env.MAIL_GAUGE_SEED_TO;
      const from = process.env.MAIL_GAUGE_SMTP_FROM ?? "mail-gauge@localhost";
      if (!host || !to) {
        throw new Error("Sending needs MAIL_GAUGE_SMTP_HOST and MAIL_GAUGE_SEED_TO, or MAIL_GAUGE_ESP_URL.");
      }
      await sendSmtp({
        host,
        port: Number(process.env.MAIL_GAUGE_SMTP_PORT ?? "465"),
        secure: !["127.0.0.1", "::1"].includes(host) || (process.env.MAIL_GAUGE_SMTP_PORT ?? "465") === "465",
        from,
        to,
        user: process.env.MAIL_GAUGE_SMTP_USER,
        pass: process.env.MAIL_GAUGE_SMTP_PASS,
        message: buildMessage({ from, to, subject: options.subject ?? "PreMailCheck render", html: options.html }),
      });
    }
  }

  const shots: RenderReport["shots"] = [];
  for (const client of options.clients) {
    const adapter = adapterById(client);
    if (!adapter) {
      shots.push({
        client,
        variant: "default",
        scheme: "light",
        status: "unsupported",
        detail: `Unknown client adapter: ${client}`,
        findings: [],
      });
      continue;
    }
    const used = new Set<string>();
    for (const variant of options.variants) {
      const safeName = variant.name.replace(/[^A-Za-z0-9_-]/g, "_").slice(-100) || "variant";
      const stem = `${client}-${safeName}-${variant.scheme === "dark" ? "dark" : "light"}`;
      let filename = `${stem}.png`;
      for (let n = 2; used.has(filename); n++) filename = `${stem}-${n}.png`;
      used.add(filename);
      const outputPath = join(options.outputDir, filename);
      const capture = await adapter.capture({ client, variant, outputPath, subject: options.subject, local });
      const checked = await checkHtml(variant.html, { file: options.file, scenarios: false, subject: options.subject });
      const shot: RenderReport["shots"][number] = {
        ...capture,
        findings: checked.findings.slice(0, 12).map((finding) => ({
          ruleId: finding.ruleId,
          severity: finding.severity,
          message: finding.message,
        })),
      };
      const first = shots.find((item) => item.path && item.variant === variant.name && item.scheme === variant.scheme);
      if (shot.path && first?.path) {
        shot.diffRatio = comparePngBytes(first.path, shot.path).ratio;
      }
      if (shot.path && options.baselineDir) {
        try {
          shot.baselineRatio = comparePngBytes(join(options.baselineDir, filename), shot.path).ratio;
        } catch {
          shot.baselineRatio = undefined;
        }
      }
      shots.push(shot);
    }
  }

  return {
    file: options.file,
    shots,
    disclaimer: "Fake webmail is a Chromium simulation. Device screenshots are unverified until a reviewer confirms the message and theme. Use received with a cropped screenshot for manual evidence.",
  };
}
