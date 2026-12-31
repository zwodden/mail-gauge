#!/usr/bin/env node
import { checkHtml } from "./engine.js";
import { builtinRules } from "./rules/registry.js";
import { MAIL_GAUGE_VERSION } from "./version.js";
import { isPreMailCheckInvocation } from "./command-name.js";
import { MAX_HTML_BYTES, utf8Bytes } from "./limits.js";

type RpcId = string | number | null;
type Framing = "newline" | "content-length";
const MAX_RPC_BYTES = 10_000_000;
const MAX_HEADER_BYTES = 4096;
const LEGACY_PREFIX = "content-length:";

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function reply(id: RpcId, result: unknown) {
  return { jsonrpc: "2.0", id, result };
}

function rpcError(id: RpcId, code: number, message: string) {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

function toolError(message: string) {
  return { isError: true, content: [{ type: "text", text: message }] };
}

async function send(message: unknown, framing: Framing): Promise<void> {
  const body = JSON.stringify(message);
  const frame = framing === "content-length"
    ? `Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`
    : body + "\n";
  await new Promise<void>((resolve, reject) => process.stdout.write(frame, (error) => error ? reject(error) : resolve()));
}

async function handle(request: unknown): Promise<unknown> {
  if (!record(request) || request.jsonrpc !== "2.0" || typeof request.method !== "string") {
    return rpcError(null, -32600, "Invalid request");
  }
  // Notifications have no request ID; never produce a response or execute a tool for them.
  if (!Object.hasOwn(request, "id")) return undefined;
  if (typeof request.id !== "string" && (typeof request.id !== "number" || !Number.isFinite(request.id))) {
    return rpcError(null, -32600, "Invalid request ID");
  }
  const id = request.id;
  if (request.params !== undefined && !record(request.params)) {
    return rpcError(id, -32602, "Invalid params");
  }
  const params = request.params;
  if (request.method === "initialize") {
    return reply(id, {
      protocolVersion: "2024-11-05",
      capabilities: { tools: {} },
      serverInfo: { name: isPreMailCheckInvocation() ? "premailcheck" : "mail-gauge", version: MAIL_GAUGE_VERSION },
    });
  }
  if (request.method === "ping") return reply(id, {});
  if (request.method === "tools/list") {
    return reply(id, {
      tools: [
        {
          name: "check_email",
          description: "Run PreMailCheck checks on HTML email.",
          inputSchema: {
            type: "object",
            properties: {
              html: { type: "string" },
              preset: { type: "string", enum: ["standard", "marketing", "strict", "transactional"] },
            },
            required: ["html"],
          },
        },
        {
          name: "list_rules",
          description: "List PreMailCheck rule ids.",
          inputSchema: { type: "object", properties: {} },
        },
      ],
    });
  }
  if (request.method === "tools/call") {
    if (params?.name === "list_rules") {
      return reply(id, { content: [{ type: "text", text: builtinRules.map((rule) => rule.meta.id).join("\n") }] });
    }
    if (params?.name === "check_email") {
      const args = params.arguments;
      if (!record(args) || typeof args.html !== "string") {
        return rpcError(id, -32602, "check_email requires a string html argument");
      }
      const preset = args.preset;
      if (preset !== undefined && preset !== "standard" && preset !== "marketing" && preset !== "strict" && preset !== "transactional") {
        return rpcError(id, -32602, "Invalid preset");
      }
      if (utf8Bytes(args.html) > MAX_HTML_BYTES) {
        return reply(id, toolError("HTML is above the PreMailCheck input size limit."));
      }
      try {
        const result = await checkHtml(args.html, { scenarios: false, preset: preset ?? "standard" });
        return reply(id, { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] });
      } catch {
        return reply(id, toolError("PreMailCheck could not check this email."));
      }
    }
    return rpcError(id, -32602, "Unknown tool");
  }
  return rpcError(id, -32601, "Unknown method");
}

async function processFrame(body: Buffer, framing: Framing): Promise<void> {
  let request: unknown;
  try {
    // Reject malformed UTF-8 instead of modifying the supplied email.
    request = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body));
  } catch {
    await send(rpcError(null, -32700, "Parse error"), framing);
    return;
  }
  const response = await handle(request);
  if (response !== undefined) await send(response, framing);
}

async function serve(): Promise<void> {
  let buffer = Buffer.alloc(0);
  let framing: Framing | undefined;
  // Sequential processing bounds in-flight checks and preserves response order.
  for await (const chunk of process.stdin) {
    buffer = Buffer.concat([buffer, Buffer.from(chunk)]);
    while (buffer.length) {
      if (!framing) {
        // Ignore initial whitespace for newline-delimited clients; recognize a
        // fragmented legacy header before selecting the connection's framing.
        const prefix = buffer.subarray(0, LEGACY_PREFIX.length).toString("ascii").toLowerCase();
        if (LEGACY_PREFIX.startsWith(prefix) && prefix.length < LEGACY_PREFIX.length) break;
        framing = prefix === LEGACY_PREFIX ? "content-length" : "newline";
      }
      if (framing === "newline") {
        const end = buffer.indexOf(10);
        if (end === -1) {
          if (buffer.length > MAX_RPC_BYTES) throw new Error("Frame too large");
          break;
        }
        if (end > MAX_RPC_BYTES) throw new Error("Frame too large");
        const body = buffer.subarray(0, end);
        buffer = buffer.subarray(end + 1);
        if (body.toString("ascii").trim()) await processFrame(body, framing);
      } else {
        const headerEnd = buffer.indexOf("\r\n\r\n");
        if (headerEnd === -1) {
          if (buffer.length > MAX_HEADER_BYTES) throw new Error("Header too large");
          break;
        }
        if (headerEnd > MAX_HEADER_BYTES) throw new Error("Header too large");
        const header = buffer.subarray(0, headerEnd).toString("ascii");
        const lengths = [...header.matchAll(/^Content-Length:[ \t]*(\d+)[ \t]*$/gim)];
        if (lengths.length !== 1) throw new Error("Invalid frame header");
        const length = Number(lengths[0]![1]);
        if (!Number.isSafeInteger(length) || length < 1 || length > MAX_RPC_BYTES) throw new Error("Invalid frame size");
        const start = headerEnd + 4;
        if (buffer.length < start + length) break;
        const body = buffer.subarray(start, start + length);
        buffer = buffer.subarray(start + length);
        await processFrame(body, framing);
      }
    }
  }
  if (buffer.length && buffer.toString("ascii").trim()) throw new Error("Incomplete frame");
}

serve().catch(() => {
  // Diagnostics remain separate from the protocol; never log request data.
  process.stderr.write("PreMailCheck MCP: invalid or oversized transport frame.\n");
  process.exitCode = 1;
  process.stdin.destroy();
});
