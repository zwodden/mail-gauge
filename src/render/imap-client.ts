import net from "node:net";
import type { MailboxAccount } from "./mailbox.js";

export async function fetchInbox(account: MailboxAccount, timeoutMs = 4000): Promise<string[]> {
  const socket = net.connect({ host: account.host, port: account.imapPort });
  const chunks: string[] = [];
  socket.setEncoding("utf8");
  socket.on("data", (chunk) => {
    chunks.push(String(chunk));
  });
  await new Promise<void>((resolve, reject) => {
    socket.once("connect", () => resolve());
    socket.once("error", reject);
  });

  const waitFor = (pattern: RegExp) =>
    new Promise<string>((resolve, reject) => {
      const started = Date.now();
      const timer = setInterval(() => {
        const text = chunks.join("");
        if (pattern.test(text)) {
          clearInterval(timer);
          resolve(text);
        } else if (Date.now() - started > timeoutMs) {
          clearInterval(timer);
          reject(new Error(`IMAP timed out waiting for ${pattern}`));
        }
      }, 20);
    });

  await waitFor(/\* OK/);
  socket.write(`A1 LOGIN ${account.user} ${account.pass}\r\n`);
  await waitFor(/A1 OK/);
  socket.write("A2 SELECT INBOX\r\n");
  await waitFor(/A2 OK/);
  socket.write("A3 FETCH 1:* (BODY[])\r\n");
  const fetched = await waitFor(/A3 OK/);
  socket.write("A4 LOGOUT\r\n");
  socket.end();
  return [fetched];
}
