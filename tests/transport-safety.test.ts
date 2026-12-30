import { createServer } from "node:net";
import { expect, it, vi } from "vitest";
import { buildMessage, sendEsp, sendSmtp } from "../src/render/smtp.js";

const delivery = { from: "note@quiet.example", to: "test@seed.example", message: "Private test body", port: 25 };

it("requires TLS before attempting credentials or remote SMTP", async () => {
  await expect(sendSmtp({ ...delivery, host: "smtp.example" })).rejects.toThrow(/TLS/);
  await expect(sendSmtp({ ...delivery, host: "127.0.0.1", user: "seed", pass: "test" })).rejects.toThrow(/TLS/);
  expect(() => buildMessage({ ...delivery, subject: "Two\nlines", html: "Note" })).toThrow(/single line/);
  await expect(sendSmtp({ ...delivery, host: "127.0.0.1", to: "one@seed.example\ntwo@seed.example" })).rejects.toThrow(/address/);
});

it("stops before DATA if a loopback test server rejects the recipient", async () => {
  let sent = "";
  const server = createServer((socket) => {
    socket.write("220 ready\r\n");
    socket.on("data", (chunk) => {
      const line = String(chunk);
      sent += line;
      socket.write(line.startsWith("RCPT") ? "550 unavailable\r\n" : "250 ok\r\n");
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Expected local port");
    await expect(sendSmtp({ ...delivery, host: "127.0.0.1", port: address.port })).rejects.toThrow(/recipient/);
    expect(sent).not.toMatch(/DATA|Private test body/);
  } finally {
    server.close();
  }
});

it("restricts ESP sends to explicit HTTPS endpoints and refuses redirects", async () => {
  const send = vi.fn(async () => new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", send);
  vi.stubEnv("MAIL_GAUGE_ESP_KEY", "synthetic");
  vi.stubEnv("MAIL_GAUGE_SEED_TO", delivery.to);
  vi.stubEnv("MAIL_GAUGE_ESP_URL", "http://seed.example/mail");
  try {
    await expect(sendEsp("note", "test")).rejects.toThrow(/HTTPS/);
    expect(send).not.toHaveBeenCalled();
    vi.stubEnv("MAIL_GAUGE_ESP_URL", "https://seed.example/mail");
    await sendEsp("note", "test");
    expect(send).toHaveBeenCalledWith(expect.any(URL), expect.objectContaining({ redirect: "error" }));
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
