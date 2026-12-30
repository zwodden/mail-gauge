import net from "node:net";
import { checkHtml } from "../engine.js";
import { parseEml } from "../parse/eml.js";

export interface CatcherOptions {
  host?: string;
  port?: number;
  onMessage?: (summary: string) => void;
  onRaw?: (raw: string) => void;
}

export function startCatcher(options: CatcherOptions = {}): Promise<net.Server> {
  const host = options.host ?? "127.0.0.1";
  if (host !== "127.0.0.1" && host !== "::1" && host !== "localhost") {
    return Promise.reject(new Error("The test-send catcher binds to localhost only."));
  }
  const port = options.port ?? 2525;
  const server = net.createServer((socket) => {
    let buffer = "";
    let dataMode = false;
    let message = "";
    socket.write("220 mail-gauge catcher ready\r\n");
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      while (buffer.includes("\n")) {
        const index = buffer.indexOf("\n");
        const line = buffer.slice(0, index).replace(/\r$/, "");
        buffer = buffer.slice(index + 1);
        if (dataMode) {
          if (line === ".") {
            dataMode = false;
            options.onRaw?.(message);
            void handleMessage(message, options.onMessage);
            message = "";
            socket.write("250 queued\r\n");
          } else {
            message += `${line}\n`;
          }
          continue;
        }
        const command = line.split(" ")[0]?.toUpperCase();
        if (command === "EHLO" || command === "HELO") socket.write("250 mail-gauge\r\n");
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
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => resolve(server));
  });
}

async function handleMessage(raw: string, onMessage?: (summary: string) => void): Promise<void> {
  const parsed = parseEml(raw);
  const result = await checkHtml(parsed.html ?? raw, {
    file: "catcher.eml",
    subject: parsed.subject,
    text: parsed.text,
    headers: parsed.headers,
    kind: "eml",
    rawEml: raw,
    scenarios: false,
  });
  const summary = `Caught message: ${result.summary.errors} error(s), ${result.summary.warnings} warning(s), ${result.summary.infos} info.`;
  onMessage?.(summary);
}
