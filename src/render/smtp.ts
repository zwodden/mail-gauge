import net from "node:net";
import tls from "node:tls";

export interface SmtpSendOptions {
  host: string;
  port: number;
  from: string;
  to: string;
  message: string;
  user?: string;
  pass?: string;
  secure?: boolean;
}

function readResponse(socket: net.Socket): Promise<string> {
  return new Promise((resolve, reject) => {
    let buffer = "";
    const onData = (chunk: Buffer) => {
      buffer += chunk.toString("utf8");
      if (/\r?\n$/.test(buffer) && /^\d{3} /m.test(buffer)) {
        socket.off("data", onData);
        resolve(buffer);
      }
    };
    socket.on("data", onData);
    socket.once("error", reject);
  });
}

async function command(socket: net.Socket, line: string): Promise<string> {
  socket.write(`${line}\r\n`);
  return readResponse(socket);
}

export async function sendSmtp(options: SmtpSendOptions): Promise<void> {
  const socket = options.secure
    ? tls.connect({ host: options.host, port: options.port, servername: options.host })
    : net.connect({ host: options.host, port: options.port });
  await new Promise<void>((resolve, reject) => {
    socket.once("connect", () => resolve());
    socket.once("secureConnect", () => resolve());
    socket.once("error", reject);
  });
  const greeting = await readResponse(socket);
  if (!greeting.startsWith("220")) {
    socket.end();
    throw new Error(`SMTP greeting failed: ${greeting.trim()}`);
  }
  await command(socket, "EHLO mail-gauge");
  if (options.user && options.pass) {
    await command(socket, "AUTH LOGIN");
    await command(socket, Buffer.from(options.user).toString("base64"));
    const auth = await command(socket, Buffer.from(options.pass).toString("base64"));
    if (!auth.startsWith("235")) {
      socket.end();
      throw new Error("SMTP authentication failed.");
    }
  }
  await command(socket, `MAIL FROM:<${options.from}>`);
  await command(socket, `RCPT TO:<${options.to}>`);
  await command(socket, "DATA");
  socket.write(`${options.message.replace(/\n\./g, "\n..")}\r\n.\r\n`);
  const accepted = await readResponse(socket);
  await command(socket, "QUIT");
  socket.end();
  if (!accepted.startsWith("250")) {
    throw new Error(`SMTP DATA failed: ${accepted.trim()}`);
  }
}

export async function sendEsp(html: string, subject: string): Promise<void> {
  const url = process.env.MAIL_GAUGE_ESP_URL;
  const key = process.env.MAIL_GAUGE_ESP_KEY;
  if (!url || !key) {
    throw new Error("ESP sending needs MAIL_GAUGE_ESP_URL and MAIL_GAUGE_ESP_KEY.");
  }
  const response = await fetch(url, {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ subject, html, to: process.env.MAIL_GAUGE_SEED_TO }),
  });
  if (!response.ok) {
    throw new Error(`ESP API returned HTTP ${response.status}.`);
  }
}

export function buildMessage(input: { from: string; to: string; subject: string; html: string }): string {
  return [
    `From: ${input.from}`,
    `To: ${input.to}`,
    `Subject: ${input.subject}`,
    "MIME-Version: 1.0",
    "Content-Type: text/html; charset=utf-8",
    "",
    input.html,
  ].join("\r\n");
}
