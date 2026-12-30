import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { checkHtml } from "../engine.js";
import { adapterById } from "./adapters/registry.js";
import { comparePngBytes } from "./diff.js";
import { applyMailboxEnv, startLocalMailbox, type LocalMailbox } from "./mailbox.js";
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
  mkdirSync(options.outputDir, { recursive: true });
  let mailbox: LocalMailbox | undefined;
  if (options.localMail) {
    mailbox = await startLocalMailbox();
    applyMailboxEnv(mailbox.account);
    options.send = true;
  }
  try {
    return await renderWithMailbox(options);
  } finally {
    await mailbox?.close();
  }
}

async function renderWithMailbox(options: RenderOptions): Promise<RenderReport> {
  if (options.send) {
    if (process.env.MAIL_GAUGE_ESP_URL) {
      await sendEsp(options.html, options.subject ?? "Mail Gauge render");
    } else {
      const host = process.env.MAIL_GAUGE_SMTP_HOST;
      const to = process.env.MAIL_GAUGE_SEED_TO;
      const from = process.env.MAIL_GAUGE_SMTP_FROM ?? "mail-gauge@localhost";
      if (!host || !to) {
        throw new Error("Sending needs MAIL_GAUGE_SMTP_HOST and MAIL_GAUGE_SEED_TO, or MAIL_GAUGE_ESP_URL.");
      }
      await sendSmtp({
        host,
        port: Number(process.env.MAIL_GAUGE_SMTP_PORT ?? "25"),
        from,
        to,
        user: process.env.MAIL_GAUGE_SMTP_USER,
        pass: process.env.MAIL_GAUGE_SMTP_PASS,
        message: buildMessage({ from, to, subject: options.subject ?? "Mail Gauge render", html: options.html }),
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
    for (const variant of options.variants) {
      const outputPath = join(options.outputDir, `${client}-${variant.name}-${variant.scheme}.png`);
      const capture = await adapter.capture({ client, variant, outputPath, subject: options.subject });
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
          shot.baselineRatio = comparePngBytes(join(options.baselineDir, `${client}-${variant.name}-${variant.scheme}.png`), shot.path).ratio;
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
    disclaimer: "Screenshots are captures from the configured adapters. Native clients can use the local IMAP mailbox and do not need Google, Microsoft, or Yahoo accounts. Gmail web, Outlook.com, and Yahoo web are experimental and unverified. iPhone Mail is unsupported without a real device.",
  };
}
