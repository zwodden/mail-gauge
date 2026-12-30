import { randomBytes } from "node:crypto";
import { MAX_EML_BYTES } from "../limits.js";
import net from "node:net";

export interface MailboxAccount {
  host: string;
  smtpPort: number;
  imapPort: number;
  user: string;
  pass: string;
  email: string;
}

export interface LocalMailbox {
  account: MailboxAccount;
  messages: string[];
  close: () => Promise<void>;
}

interface StoredMessage {
  uid: number;
  raw: string;
}

function listen(server: net.Server, host: string, port: number): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      const address = server.address();
      resolve(typeof address === "object" && address ? address.port : port);
    });
  });
}

function closeServer(server: net.Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

function attachSmtp(socket: net.Socket, store: StoredMessage[]): void {
  let buffer = "";
  let dataMode = false;
  let message = "";
  socket.write("220 mail-gauge local mailbox ready\r\n");
  socket.on("data", (chunk) => {
    if (socket.bytesRead > MAX_EML_BYTES + 4096) { socket.destroy(); return; }
    buffer += String(chunk);
    while (buffer.includes("\n")) {
      const index = buffer.indexOf("\n");
      const line = buffer.slice(0, index).replace(/\r$/, "");
      buffer = buffer.slice(index + 1);
      if (dataMode) {
        if (line === ".") {
          dataMode = false;
          if (store.length >= 8 || Buffer.byteLength(message) > MAX_EML_BYTES) {
            socket.end("552 mailbox limit exceeded\r\n");
            return;
          }
          store.push({ uid: store.length + 1, raw: message.replace(/^\.\./gm, ".") });
          message = "";
          socket.write("250 queued\r\n");
        } else {
          message += `${line}\n`;
        }
        continue;
      }
      const command = line.split(" ")[0]?.toUpperCase();
      if (command === "EHLO" || command === "HELO") socket.write("250 mail-gauge\r\n");
      else if (command === "AUTH") socket.write("502 AUTH unavailable\r\n");
      else if (command === "MAIL" || command === "RCPT") socket.write("250 ok\r\n");
      else if (command === "DATA") {
        dataMode = true;
        socket.write("354 end with .\r\n");
      } else if (command === "QUIT") {
        socket.write("221 bye\r\n");
        socket.end();
      } else socket.write("250 ok\r\n");
    }
  });
}

function imapLiteral(raw: string): string {
  const body = raw.replace(/\n/g, "\r\n");
  return `{${Buffer.byteLength(body)}}\r\n${body}`;
}

function attachImap(socket: net.Socket, account: MailboxAccount, store: StoredMessage[]): void {
  let buffer = "";
  let authed = false;
  socket.write("* OK PreMailCheck IMAP ready\r\n");
  socket.on("data", (chunk) => {
    if (socket.bytesRead > 128000) { socket.destroy(); return; }
    buffer += String(chunk);
    while (buffer.includes("\n")) {
      const index = buffer.indexOf("\n");
      const line = buffer.slice(0, index).replace(/\r$/, "");
      buffer = buffer.slice(index + 1);
      const parts = line.split(" ");
      const tag = parts[0] ?? "*";
      const command = (parts[1] ?? "").toUpperCase();
      if (command === "CAPABILITY") {
        socket.write("* CAPABILITY IMAP4rev1\r\n");
        socket.write(`${tag} OK CAPABILITY completed\r\n`);
      } else if (command === "LOGIN") {
        const user = (parts[2] ?? "").replace(/"/g, "");
        const pass = (parts.slice(3).join(" ") ?? "").replace(/"/g, "");
        authed = user === account.user && pass === account.pass;
        socket.write(authed ? `${tag} OK LOGIN completed\r\n` : `${tag} NO LOGIN failed\r\n`);
      } else if (command === "AUTHENTICATE") {
        socket.write(`${tag} NO Use LOGIN\r\n`);
      } else if (!authed && command !== "LOGOUT" && command !== "CAPABILITY") {
        socket.write(`${tag} NO authenticate first\r\n`);
      } else if (command === "LIST" || command === "LSUB") {
        socket.write(`* LIST (\\HasNoChildren) "/" "INBOX"\r\n`);
        socket.write(`${tag} OK LIST completed\r\n`);
      } else if (command === "SELECT" || command === "EXAMINE") {
        socket.write(`* ${store.length} EXISTS\r\n`);
        socket.write("* 0 RECENT\r\n");
        socket.write("* OK [UIDVALIDITY 1]\r\n");
        socket.write(`* OK [UIDNEXT ${store.length + 1}]\r\n`);
        socket.write("* FLAGS (\\Seen)\r\n");
        socket.write(`${tag} OK [READ-WRITE] SELECT completed\r\n`);
      } else if (command === "STATUS") {
        socket.write(`* STATUS INBOX (MESSAGES ${store.length} UNSEEN ${store.length} UIDNEXT ${store.length + 1})\r\n`);
        socket.write(`${tag} OK STATUS completed\r\n`);
      } else if (command === "NAMESPACE") {
        socket.write('* NAMESPACE (("" "/")) NIL NIL\r\n');
        socket.write(`${tag} OK NAMESPACE completed\r\n`);
      } else if (command === "ID") {
        socket.write('* ID ("name" "mail-gauge")\r\n');
        socket.write(`${tag} OK ID completed\r\n`);
      } else if (command === "SEARCH" || (command === "UID" && (parts[2] ?? "").toUpperCase() === "SEARCH")) {
        const ids = store.map((item) => item.uid).join(" ");
        socket.write(`* SEARCH${ids ? ` ${ids}` : ""}\r\n`);
        socket.write(`${tag} OK SEARCH completed\r\n`);
      } else if (command === "FETCH" || (command === "UID" && (parts[2] ?? "").toUpperCase() === "FETCH")) {
        const sequence = command === "UID" ? parts[3] : parts[2];
        const selected = !sequence || sequence === "1:*" || sequence === "*"
          ? store
          : store.filter((item) => String(item.uid) === sequence || sequence === "1");
        for (const item of selected) {
          socket.write(`* ${item.uid} FETCH (UID ${item.uid} FLAGS (\\Seen) RFC822.SIZE ${Buffer.byteLength(item.raw)} BODY[] ${imapLiteral(item.raw)})\r\n`);
        }
        socket.write(`${tag} OK FETCH completed\r\n`);
      } else if (command === "STORE" || command === "CLOSE" || command === "EXPUNGE" || command === "NOOP" || command === "CHECK") {
        socket.write(`${tag} OK ${command} completed\r\n`);
      } else if (command === "LOGOUT") {
        socket.write("* BYE\r\n");
        socket.write(`${tag} OK LOGOUT completed\r\n`);
        socket.end();
      } else {
        socket.write(`${tag} OK completed\r\n`);
      }
    }
  });
}

export async function startLocalMailbox(options: {
  host?: string;
  smtpPort?: number;
  imapPort?: number;
  user?: string;
  pass?: string;
  email?: string;
} = {}): Promise<LocalMailbox> {
  const host = options.host === "localhost" ? "127.0.0.1" : options.host ?? "127.0.0.1";
  if (host !== "127.0.0.1" && host !== "::1" && host !== "localhost") {
    throw new Error("The local mailbox binds to localhost only.");
  }
  const store: StoredMessage[] = [];
  const account: MailboxAccount = {
    host,
    smtpPort: options.smtpPort ?? 0,
    imapPort: options.imapPort ?? 0,
    user: options.user ?? "seed",
    pass: options.pass ?? randomBytes(18).toString("hex"),
    email: options.email ?? "seed@localhost",
  };
  const sockets = new Set<net.Socket>();
  const attach = (socket: net.Socket, protocol: "smtp" | "imap") => {
    if (sockets.size >= 12) { socket.destroy(); return; }
    sockets.add(socket);
    socket.once("close", () => sockets.delete(socket));
    socket.setEncoding("utf8");
    socket.setTimeout(30000, () => socket.destroy());
    socket.on("error", () => socket.destroy());
    if (protocol === "smtp") attachSmtp(socket, store);
    else attachImap(socket, account, store);
  };
  const smtp = net.createServer((socket) => attach(socket, "smtp"));
  const imap = net.createServer((socket) => attach(socket, "imap"));
  account.smtpPort = await listen(smtp, host, account.smtpPort);
  try {
    account.imapPort = await listen(imap, host, account.imapPort);
  } catch (error) {
    for (const socket of sockets) socket.destroy();
    await closeServer(smtp);
    throw error;
  }
  return {
    account,
    get messages() {
      return store.map((item) => item.raw);
    },
    close: async () => {
      for (const socket of sockets) socket.destroy();
      await Promise.all([closeServer(smtp), closeServer(imap)]);
    },
  };
}
