import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { localMailboxFromEnv, type MailboxAccount } from "../mailbox.js";
import type { CaptureRequest, CaptureResult } from "../types.js";

const execFileAsync = promisify(execFile);

export function mailboxAccount(): MailboxAccount | undefined {
  return localMailboxFromEnv();
}

export async function configureAppleMail(account: MailboxAccount): Promise<void> {
  const script = `
tell application "Mail"
  set existing to every account whose name is "Mail Gauge Local"
  if (count of existing) is 0 then
    make new imap account with properties {name:"Mail Gauge Local", user name:"${account.user}", password:"${account.pass}", server name:"${account.host}", port:${account.imapPort}, uses ssl:false}
  end if
  check for new mail
  delay 2
  activate
end tell
`;
  await execFileAsync("osascript", ["-e", script], { timeout: 20000 });
}

export async function configureOutlookDesktop(account: MailboxAccount): Promise<void> {
  const { writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const prf = join(tmpdir(), "mail-gauge-outlook.prf");
  writeFileSync(
    prf,
    [
      "[General]",
      "Custom=1",
      "ProfileName=MailGaugeLocal",
      "DefaultProfile=Yes",
      "OverwriteProfile=Yes",
      "",
      "[Service List]",
      "Service1=Microsoft Outlook Internet Settings",
      "",
      "[Internet Account List]",
      "Account1=I_MailGauge",
      "",
      "[I_MailGauge]",
      "AccountName=Mail Gauge Local",
      "AccountType=IMAP",
      `IMAP Server=${account.host}`,
      `IMAP Port=${account.imapPort}`,
      `IMAP User=${account.user}`,
      `IMAP Password=${account.pass}`,
      "IMAP Use SSL=0",
      `SMTP Server=${account.host}`,
      `SMTP Port=${account.smtpPort}`,
      "",
    ].join("\r\n"),
  );
  const script = `
$ErrorActionPreference = "Stop"
Start-Process outlook.exe -ArgumentList "/importprf","${prf.replace(/\\/g, "\\\\")}"
Start-Sleep -Seconds 3
$outlook = New-Object -ComObject Outlook.Application
$namespace = $outlook.GetNamespace("MAPI")
$namespace.Logon() | Out-Null
`;
  await execFileAsync("powershell", ["-NoProfile", "-Command", script]);
}

export async function configureAndroidGmail(account: MailboxAccount): Promise<void> {
  await execFileAsync("adb", ["reverse", `tcp:${account.imapPort}`, `tcp:${account.imapPort}`]);
  await execFileAsync("adb", ["reverse", `tcp:${account.smtpPort}`, `tcp:${account.smtpPort}`]);
  await execFileAsync("adb", [
    "shell",
    "am",
    "start",
    "-a",
    "android.intent.action.MAIN",
    "-c",
    "android.intent.category.APP_EMAIL",
  ]);
}

export function missingMailbox(request: CaptureRequest, client: string): CaptureResult {
  return {
    client,
    variant: request.variant.name,
    scheme: request.variant.scheme,
    status: "unsupported",
    detail: `${client} needs the local IMAP mailbox. Run render with --local-mail so no Google, Microsoft, or Yahoo account is required.`,
  };
}
