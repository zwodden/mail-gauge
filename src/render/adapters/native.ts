import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { MailboxAccount } from "../mailbox.js";
import type { CaptureRequest, CaptureResult } from "../types.js";

const execFileAsync = promisify(execFile);

export async function configureAppleMail(account: MailboxAccount): Promise<void> {
  if (!["127.0.0.1", "::1"].includes(account.host) || !Number.isInteger(account.imapPort)) {
    throw new Error("Native rendering requires a local mailbox.");
  }
  const script = `
on run argv
set seedUser to item 1 of argv
set seedHost to item 2 of argv
set seedPort to (item 3 of argv) as integer
set seedPassword to system attribute "MAIL_GAUGE_LOCAL_PASS"
tell application "Mail"
  set existing to every account whose name is "Mail Gauge Local"
  if (count of existing) is 0 then
    make new imap account with properties {name:"Mail Gauge Local", user name:seedUser, password:seedPassword, server name:seedHost, port:seedPort, uses ssl:false}
  else
    error "Use a clean test profile with no existing Mail Gauge account."
  end if
  check for new mail
  delay 2
  activate
end tell
end run
`;
  await execFileAsync("/usr/bin/osascript", ["-e", script, account.user, account.host, String(account.imapPort)], {
    timeout: 20000, env: { MAIL_GAUGE_LOCAL_PASS: account.pass },
  });
}

export async function configureAndroidGmail(account: MailboxAccount): Promise<void> {
  await execFileAsync("adb", ["reverse", `tcp:${account.imapPort}`, `tcp:${account.imapPort}`], { timeout: 5000 });
  await execFileAsync("adb", ["reverse", `tcp:${account.smtpPort}`, `tcp:${account.smtpPort}`], { timeout: 5000 });
  await execFileAsync("adb", [
    "shell",
    "am",
    "start",
    "-a",
    "android.intent.action.MAIN",
    "-c",
    "android.intent.category.APP_EMAIL",
  ], { timeout: 5000 });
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
