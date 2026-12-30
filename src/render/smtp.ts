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

function validateAddresses(from: string, to: string): void {
  for (const value of [from, to]) {
    if (!/^[^\s@<>,;]+@[^\s@<>,;]+$/.test(value)) throw new Error("Use one plain email address per SMTP envelope field.");
  }
}

function expectReply(socket: net.Socket, allowed: number[], step: string): Promise<void> {
  return new Promise((resolve, reject) => {
    let buffer = "";
    const finish = (error?: Error) => {
      socket.off("data", onData);
      socket.off("close", onClose);
      socket.off("error", finish);
      if (error) reject(error);
      else resolve();
    };
    const onClose = () => finish(new Error(`SMTP connection closed during ${step}.`));
    const onData = (chunk: Buffer) => {
      buffer += chunk.toString("utf8");
      if (buffer.length > 16384) return finish(new Error("SMTP response too long."));
      if (!buffer.endsWith("\n")) return;
      const lines = buffer.trimEnd().split(/\r?\n/);
      const last = lines.at(-1) ?? "";
      if (/^\d{3}-/.test(last)) return;
      const code = Number(last.slice(0, 3));
      if (!/^\d{3}(?: |$)/.test(last) || !allowed.includes(code) ||
          lines.slice(0, -1).some((line) => !line.startsWith(`${code}-`))) {
        return finish(new Error(`SMTP ${step} rejected (${code}).`));
      }
      finish();
    };
    socket.on("data", onData);
    socket.once("close", onClose);
    socket.once("error", finish);
  });
}

export async function sendSmtp(options: SmtpSendOptions): Promise<void> {
  validateAddresses(options.from, options.to);
  const loopback = ["127.0.0.1", "::1"].includes(options.host);
  if (!options.secure && (!loopback || options.user || options.pass)) {
    throw new Error("SMTP requires implicit TLS for external delivery or credentials. Only unauthenticated loopback may use plaintext.");
  }
  if (Boolean(options.user) !== Boolean(options.pass)) throw new Error("Supply both SMTP credentials or neither.");
  const socket = options.secure
    ? tls.connect({ host: options.host, port: options.port, servername: options.host, rejectUnauthorized: true })
    : net.connect({ host: options.host, port: options.port });
  const deadline = setTimeout(() => socket.destroy(new Error("SMTP delivery timed out.")), 15000);
  const command = (line: string, codes: number[], step: string) => {
    const reply = expectReply(socket, codes, step);
    socket.write(line + "\r\n");
    return reply;
  };
  try {
    await expectReply(socket, [220], "greeting");
    await command("EHLO mail-gauge", [250], "EHLO");
    if (options.user && options.pass) {
      await command("AUTH LOGIN", [334], "authentication");
      await command(Buffer.from(options.user).toString("base64"), [334], "authentication");
      await command(Buffer.from(options.pass).toString("base64"), [235], "authentication");
    }
    await command(`MAIL FROM:<${options.from}>`, [250], "sender");
    await command(`RCPT TO:<${options.to}>`, [250, 251, 252], "recipient");
    await command("DATA", [354], "DATA");
    const data = options.message.replace(/\r\n?|\n/g, "\r\n").replace(/^\./gm, "..");
    await command(data + (data.endsWith("\r\n") ? "." : "\r\n."), [250], "message acceptance");
    // A final 250 means the receiver accepted responsibility. A lost QUIT
    // reply must not make callers retry an already accepted message.
    socket.end("QUIT\r\n");
  } finally {
    clearTimeout(deadline);
    if (!socket.writableEnded) socket.destroy();
    else socket.on("error", () => {}).setTimeout(1000, () => socket.destroy());
  }
}

export async function sendEsp(html: string, subject: string): Promise<void> {
  const url = process.env.MAIL_GAUGE_ESP_URL;
  const key = process.env.MAIL_GAUGE_ESP_KEY;
  if (!url || !key) {
    throw new Error("ESP sending needs MAIL_GAUGE_ESP_URL and MAIL_GAUGE_ESP_KEY.");
  }
  const endpoint = new URL(url);
  if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password) throw new Error("ESP sending requires an HTTPS endpoint without embedded credentials.");
  const to = process.env.MAIL_GAUGE_SEED_TO;
  if (!to) throw new Error("Set MAIL_GAUGE_SEED_TO to a dedicated test address.");
  validateAddresses("news@localhost", to);
  const response = await fetch(endpoint, {
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ subject, html, to }),
  });
  if (!response.ok) {
    throw new Error(`ESP API returned HTTP ${response.status}.`);
  }
}

export function buildMessage(input: { from: string; to: string; subject: string; html: string }): string {
  validateAddresses(input.from, input.to);
  if (/[\r\n]/.test(input.subject)) throw new Error("Subject must be a single line.");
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
