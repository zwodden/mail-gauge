#!/usr/bin/env node
import { checkHtml } from "./engine.js";
import { builtinRules } from "./rules/registry.js";
import { MAIL_GAUGE_VERSION } from "./version.js";
import { isPreMailCheckInvocation } from "./command-name.js";

interface RpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: { name?: string; arguments?: Record<string, unknown> };
}

function send(message: unknown): void {
  const body = JSON.stringify(message);
  process.stdout.write(`Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
}

async function handle(request: RpcRequest): Promise<void> {
  if (request.method === "initialize") {
    send({
      jsonrpc: "2.0",
      id: request.id ?? null,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: isPreMailCheckInvocation() ? "premailcheck" : "mail-gauge", version: MAIL_GAUGE_VERSION },
      },
    });
    return;
  }
  if (request.method === "tools/list") {
    send({
      jsonrpc: "2.0",
      id: request.id ?? null,
      result: {
        tools: [
          {
            name: "check_email",
            description: "Run PreMailCheck checks on HTML email.",
            inputSchema: {
              type: "object",
              properties: { html: { type: "string" }, preset: { type: "string" } },
              required: ["html"],
            },
          },
          {
            name: "list_rules",
            description: "List PreMailCheck rule ids.",
            inputSchema: { type: "object", properties: {} },
          },
        ],
      },
    });
    return;
  }
  if (request.method === "tools/call") {
    const name = request.params?.name;
    if (name === "list_rules") {
      send({
        jsonrpc: "2.0",
        id: request.id ?? null,
        result: { content: [{ type: "text", text: builtinRules.map((rule) => rule.meta.id).join("\n") }] },
      });
      return;
    }
    if (name === "check_email") {
      const html = String(request.params?.arguments?.html ?? "");
      const preset = request.params?.arguments?.preset;
      const result = await checkHtml(html, {
        scenarios: false,
        preset: preset === "marketing" || preset === "strict" || preset === "transactional" ? preset : "standard",
      });
      send({
        jsonrpc: "2.0",
        id: request.id ?? null,
        result: { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] },
      });
      return;
    }
  }
  if (request.id !== undefined) {
    send({ jsonrpc: "2.0", id: request.id, error: { code: -32601, message: `Unknown method ${request.method ?? ""}` } });
  }
}

let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  while (true) {
    const headerEnd = buffer.indexOf("\r\n\r\n");
    if (headerEnd === -1) return;
    const header = buffer.slice(0, headerEnd);
    const lengthMatch = header.match(/Content-Length:\s*(\d+)/i);
    if (!lengthMatch) {
      buffer = buffer.slice(headerEnd + 4);
      continue;
    }
    const length = Number(lengthMatch[1]);
    const start = headerEnd + 4;
    if (buffer.length < start + length) return;
    const body = buffer.slice(start, start + length);
    buffer = buffer.slice(start + length);
    void handle(JSON.parse(body) as RpcRequest);
  }
});
