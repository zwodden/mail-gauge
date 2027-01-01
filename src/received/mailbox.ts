import { MAX_EML_BYTES } from "../limits.js";
import { inspectReceived, type ReceiptOptions, type ReceiptReport } from "./inspect.js";

export interface MailboxOptions extends Omit<ReceiptOptions, "placement" | "expectedMessageId"> {
  mailbox: "gmail" | "outlook";
  messageKey: string;
  expectedMessageId: string;
  accessToken: string;
  fetchImpl?: typeof fetch;
}

async function readLimited(response: Response, max: number): Promise<Buffer> {
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error(`Mailbox request returned HTTP ${response.status}. Check access and message identity.`);
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        await reader.cancel();
        throw new Error("Mailbox response exceeds inspection limit.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks);
}

/** Read one known test message. No search, account enumeration, sends or updates. */
export async function inspectMailbox(options: MailboxOptions): Promise<ReceiptReport> {
  const { mailbox, messageKey, expectedMessageId, accessToken, fetchImpl = fetch } = options;
  if (mailbox !== "gmail" && mailbox !== "outlook") throw new Error("Choose gmail or outlook.");
  if (!accessToken?.trim() || /[\r\n]/.test(accessToken)) throw new Error("Set a short-lived OAuth token for the selected test mailbox.");
  if (!/^[a-z0-9_+=/-]{1,1024}$/i.test(messageKey) || expectedMessageId.length > 998 || !/^<[^<>@\s]+@[^<>@\s]+>$/.test(expectedMessageId)) {
    throw new Error("Specify the provider message key and the exact expected <Message-ID>.");
  }
  const key = encodeURIComponent(messageKey);
  const signal = AbortSignal.timeout(15000);
  const base = mailbox === "gmail" ? "https://gmail.googleapis.com/gmail/v1/users/me/" : "https://graph.microsoft.com/v1.0/me/";
  const get = async (path: string, max: number) => {
    const response = await fetchImpl(base + path, {
      method: "GET", redirect: "error", signal, cache: "no-store",
      headers: { authorization: `Bearer ${accessToken}` },
    });
    return readLimited(response, max);
  };
  const json = async (path: string, max = 64_000): Promise<Record<string, unknown>> => {
    const data = await get(path, max);
    try {
      const value: unknown = JSON.parse(data.toString("utf8"));
      if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
    } catch {
      // Do not echo snippets from a private provider response.
    }
    throw new Error("Invalid mailbox response.");
  };

  let raw: Buffer;
  let placement = "unknown";
  if (mailbox === "gmail") {
    const message = await json(`messages/${key}?format=raw&fields=id,labelIds,raw`, 3_500_000);
    if (message.id !== messageKey || typeof message.raw !== "string" || !/^[a-zA-Z0-9_-]+={0,2}$/.test(message.raw)) {
      throw new Error("Unexpected Gmail message identity or missing raw content.");
    }
    raw = Buffer.from(message.raw, "base64url");
    if (Array.isArray(message.labelIds) && message.labelIds.every((label) => typeof label === "string")) {
      const labels = new Set(message.labelIds);
      if (labels.has("INBOX") && labels.has("SPAM")) throw new Error("Conflicting Gmail folder evidence.");
      placement = labels.has("SPAM") ? "spam" : labels.has("INBOX") ? "inbox" : "other";
    }
  } else {
    const message = await json(`messages/${key}?$select=id,internetMessageId,parentFolderId`);
    if (message.id !== messageKey || message.internetMessageId !== expectedMessageId) throw new Error("Outlook message identity mismatch.");
    const inbox = await json("mailFolders/inbox?$select=id");
    const junk = await json("mailFolders/junkemail?$select=id");
    if (typeof inbox.id !== "string" || !inbox.id || typeof junk.id !== "string" || !junk.id || inbox.id === junk.id) {
      throw new Error("Outlook folder identity unavailable.");
    }
    if (typeof message.parentFolderId === "string" && message.parentFolderId) {
      placement = message.parentFolderId === inbox.id ? "inbox" : message.parentFolderId === junk.id ? "spam" : "other";
    }
    raw = await get(`messages/${key}/$value`, MAX_EML_BYTES);
  }
  if (raw.length > MAX_EML_BYTES) throw new Error("Message exceeds EML size limit.");
  const report = inspectReceived(raw, {
    placement, expectedMessageId, receiver: options.receiver, capture: options.capture,
    client: options.client, scheme: options.scheme,
  });
  return {
    ...report,
    placementSource: mailbox === "gmail" ? "Gmail API labels" : "Microsoft Graph folder",
    observedAt: new Date().toISOString(),
  };
}
