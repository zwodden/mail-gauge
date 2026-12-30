import { expect, it, vi } from "vitest";
import { inspectMailbox } from "../src/received/mailbox.js";

const options = { messageKey: "msg_12", expectedMessageId: "<test-77@quiet.example>", accessToken: "synthetic-token" };
const message = `Message-ID: ${options.expectedMessageId}\r\nAuthentication-Results: mx.seed.example; dkim=pass\r\n\r\nPrivate test`;
const raw = Buffer.from(message).toString("base64url");

it("reads only the given Gmail message, preserves Promotions as inbox and exposes no raw source", async () => {
  const fetchImpl = vi.fn(async () => Response.json({ id: options.messageKey, labelIds: ["INBOX", "CATEGORY_PROMOTIONS"], raw }));
  const report = await inspectMailbox({ mailbox: "gmail", ...options, fetchImpl });
  expect(fetchImpl).toHaveBeenCalledTimes(1);
  expect(fetchImpl).toHaveBeenCalledWith("https://gmail.googleapis.com/gmail/v1/users/me/messages/msg_12?format=raw&fields=id,labelIds,raw",
    expect.objectContaining({ method: "GET", redirect: "error" }));
  expect(report.placement).toBe("inbox");
  expect(report.placementSource).toBe("Gmail API labels");
  expect(report.messageId).toBe("matched");
  expect(Date.parse(report.observedAt!)).toBeGreaterThan(0);
  expect(JSON.stringify(report)).not.toMatch(/Private test|synthetic-token|@quiet.example/);
});

it("uses Outlook folder IDs and separately verifies the MIME Message-ID", async () => {
  const fetchImpl = vi.fn(async (url: RequestInfo | URL) => {
    const path = new URL(String(url)).pathname;
    if (path.endsWith("/inbox")) return Response.json({ id: "A" });
    if (path.endsWith("/junkemail")) return Response.json({ id: "B" });
    if (path.endsWith("/$value")) return new Response(message);
    return Response.json({ id: options.messageKey, parentFolderId: "B", internetMessageId: options.expectedMessageId });
  });
  const result = await inspectMailbox({ mailbox: "outlook", ...options, fetchImpl });
  expect(result.placement).toBe("spam");
  expect(result.authentication.reports[0]?.results[0]?.result).toBe("pass");
  expect(fetchImpl).toHaveBeenCalledTimes(4);
  expect(fetchImpl).toHaveBeenCalledWith("https://graph.microsoft.com/v1.0/me/messages/msg_12/$value", expect.objectContaining({ method: "GET", redirect: "error" }));
});

it("rejects conflicting identities, unsafe keys, oversized replies and provider errors", async () => {
  const opts = { ...options, mailbox: "gmail" as const };
  const fetchImpl = vi.fn(async () => Response.json({ id: options.messageKey, raw }));
  await expect(inspectMailbox({ ...opts, messageKey: "../", fetchImpl })).rejects.toThrow(/key/);
  expect(fetchImpl).not.toHaveBeenCalled();
  await expect(inspectMailbox({ ...opts, expectedMessageId: "<other@quiet.example>", fetchImpl })).rejects.toThrow(/Message-ID/);
  await expect(inspectMailbox({ ...opts, fetchImpl: async () => new Response("private", { status: 401 }) })).rejects.toThrow(/HTTP 401/);
  await expect(inspectMailbox({ ...opts, fetchImpl: async () => new Response("x".repeat(3_500_001)) })).rejects.toThrow(/limit/);
  await expect(inspectMailbox({ ...opts, fetchImpl: async () => Response.json({ id: options.messageKey, raw, labelIds: ["INBOX", "SPAM"] }) })).rejects.toThrow(/Conflicting/);
});
