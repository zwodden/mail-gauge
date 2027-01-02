import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { MAIL_GAUGE_VERSION } from "../src/version.js";

function run(entry: string, args: string[] = [], input?: string) {
  return spawnSync(process.execPath, [resolve(entry), ...args], { encoding: "utf8", input, timeout: 15000 });
}

describe("PreMailCheck distribution compatibility", () => {
  it("ships both CLI and MCP names and retains legacy version output", () => {
    const pkg = JSON.parse(readFileSync("package.json", "utf8"));
    const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
    expect(pkg.name).toBe("premailcheck");
    expect(lock.name).toBe(pkg.name);
    expect(lock.packages[""].name).toBe(pkg.name);
    expect(Object.keys(pkg.bin).sort()).toEqual(["mail-gauge", "mail-gauge-mcp", "premailcheck", "premailcheck-mcp"]);
    for (const [name, target] of Object.entries(pkg.bin)) {
      expect(lock.packages[""].bin[name]).toBe(String(target).replace(/^\.\//, ""));
    }
    expect(run("dist/premailcheck-cli.js", ["--version"]).stdout.trim()).toBe("premailcheck " + MAIL_GAUGE_VERSION);
    expect(run("dist/cli.js", ["--version"]).stdout.trim()).toBe("mail-gauge " + MAIL_GAUGE_VERSION);
    expect(run("dist/premailcheck-cli.js", ["--help"]).stdout).toContain("premailcheck [check]");
    expect(run("dist/cli.js", ["--help"]).stdout).toContain("mail-gauge [check]");
  });

  it("uses the same rules and CLI exit code for both branded and legacy commands", () => {
    const args = ["examples/broken/campaign.html", "--preset", "marketing", "--format", "json", "--no-scenarios"];
    const branded = run("dist/premailcheck-cli.js", args);
    const legacy = run("dist/cli.js", args);
    expect(branded.status).toBe(1);
    expect(legacy.status).toBe(branded.status);
    const a = JSON.parse(branded.stdout);
    const b = JSON.parse(legacy.stdout);
    expect(a).toEqual(b);
  });

  it("initializes both MCP entry points with identical protocol capabilities", () => {
    const request = JSON.stringify({jsonrpc:"2.0",id:1,method:"initialize"});
    const input = "Content-Length: " + Buffer.byteLength(request) + "\r\n\r\n" + request;
    const legacy = run("dist/mcp.js", [], input);
    const branded = run("dist/premailcheck-mcp.js", [], input);
    expect(legacy.status).toBe(0);
    expect(branded.status).toBe(0);
    const result = (stdout: string) => JSON.parse(stdout.split("\r\n\r\n")[1]!).result;
    expect(result(legacy.stdout).serverInfo.name).toBe("mail-gauge");
    expect(result(branded.stdout).serverInfo.name).toBe("premailcheck");
    expect(result(branded.stdout).capabilities).toEqual(result(legacy.stdout).capabilities);
    expect(result(branded.stdout).serverInfo.version).toBe(result(legacy.stdout).serverInfo.version);
  });

  it("accepts standard newline-delimited MCP, Unicode, notifications and invalid requests", () => {
    const html = "<p>தமிழ் 日本語 😀</p>";
    const requests = [
      {jsonrpc:"2.0",id:1,method:"initialize",params:{protocolVersion:"2024-11-05"}},
      {jsonrpc:"2.0",method:"notifications/initialized"},
      {jsonrpc:"2.0",id:2,method:"tools/list"},
      {jsonrpc:"2.0",id:3,method:"tools/call",params:{name:"check_email",arguments:{html}}},
      {jsonrpc:"2.0",id:4,method:"tools/call",params:{name:"check_email",arguments:{html:123}}},
      {jsonrpc:"2.0",id:5,method:"tools/call",params:{name:"not-a-tool"}},
      {jsonrpc:"2.0",id:6,method:"ping"},
      {jsonrpc:"2.0",id:7,method:"tools/call",params:{name:"check_email",arguments:{html,preset:"unknown"}}},
      {jsonrpc:"2.0",id:8,method:"not-a-method"},
    ];
    const input = requests.map(request => JSON.stringify(request)).join("\n") + "\n{malformed}\nnull\n";
    for (const [entry, name] of [["dist/premailcheck-mcp.js","premailcheck"],["dist/mcp.js","mail-gauge"]]) {
      const process = run(entry!, [], input);
      expect(process.status).toBe(0);
      expect(process.stderr).toBe("");
      const frames = process.stdout.trim().split("\n").map(line => JSON.parse(line));
      expect(frames.map(frame => frame.id)).toEqual([1,2,3,4,5,6,7,8,null,null]);
      expect(frames[0].result.serverInfo.name).toBe(name);
      expect(frames[1].result.tools.map((tool: { name: string }) => tool.name)).toEqual(["check_email","list_rules"]);
      const checked = JSON.parse(frames[2].result.content[0].text);
      expect(checked.htmlBytes).toBe(Buffer.byteLength(html));
      expect(frames[3].error.code).toBe(-32602);
      expect(frames[4].error.code).toBe(-32602);
      expect(frames[5].result).toEqual({});
      expect(frames[6].error.code).toBe(-32602);
      expect(frames[7].error.code).toBe(-32601);
      expect(frames[8].error.code).toBe(-32700);
      expect(frames[9].error.code).toBe(-32600);
    }
  });

  it("retains byte-accurate legacy content-length framing after non-ASCII input", () => {
    const html = "<p>தமிழ் 日本語 😀</p>";
    const requests = [
      {jsonrpc:"2.0",id:1,method:"tools/call",params:{name:"check_email",arguments:{html}}},
      {jsonrpc:"2.0",id:2,method:"ping"},
    ];
    const input = requests.map(value => {
      const body = JSON.stringify(value);
      return "Content-Length: " + Buffer.byteLength(body) + "\r\n\r\n" + body;
    }).join("");
    const result = run("dist/premailcheck-mcp.js", [], input);
    expect(result.status).toBe(0);
    let bytes = Buffer.from(result.stdout);
    const frames = [];
    while (bytes.length) {
      const end = bytes.indexOf("\r\n\r\n");
      expect(end).toBeGreaterThan(0);
      const length = Number(bytes.subarray(0,end).toString().split(":")[1]);
      frames.push(JSON.parse(bytes.subarray(end+4,end+4+length).toString()));
      bytes = bytes.subarray(end+4+length);
    }
    expect(frames.map(frame => frame.id)).toEqual([1,2]);
    expect(JSON.parse(frames[0].result.content[0].text).htmlBytes).toBe(Buffer.byteLength(html));
  });

  it("bounds transport frames and rejects oversized HTML without echoing it", () => {
    const secret = "PRIVATE-TEST-" + "x".repeat(1_500_000);
    const oversized = run("dist/premailcheck-mcp.js", [], JSON.stringify({
      jsonrpc:"2.0",id:1,method:"tools/call",params:{name:"check_email",arguments:{html:secret}},
    }) + "\n" + JSON.stringify({jsonrpc:"2.0",id:2,method:"ping"}) + "\n");
    expect(oversized.status).toBe(0);
    expect(oversized.stdout).not.toContain("PRIVATE-TEST");
    const frames = oversized.stdout.trim().split("\n").map(line => JSON.parse(line));
    expect(frames[0].result.isError).toBe(true);
    expect(frames[1].result).toEqual({});
    for (const input of ["Content-Length: 10000001\r\n\r\n", "Content-Length: 12\r\n\r\n{}"]) {
      const result = run("dist/premailcheck-mcp.js", [], input);
      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("invalid or oversized transport frame");
    }
  });

  it("preserves VS Code fallback, override priority and both command IDs", () => {
    const source = readFileSync("editors/vscode/extension.js", "utf8");
    function activate(env: Record<string,string>, firstError?: string) {
      const commands: string[] = [];
      const invocations: string[] = [];
      const disposable = {};
      const module = {exports: {} as { activate: (context: { subscriptions: unknown[] }) => void }};
      const document = {languageId:"html",fileName:"sample.html",uri:"sample"};
      const vscode = {
        languages:{createDiagnosticCollection:()=>({set:()=>{}})},
        workspace:{textDocuments:[document],onDidOpenTextDocument:()=>disposable,onDidSaveTextDocument:()=>disposable},
        commands:{registerCommand:(name:string)=>{commands.push(name);return disposable;}},
        window:{activeTextEditor:null},
      };
      runInNewContext(source,{module,process:{env},require:(name:string)=>{
        if(name==="vscode")return vscode;
        if(name==="node:child_process")return {execFile:(command:string,_args:unknown,_options:unknown,callback:(err:unknown,stdout:string)=>void)=>{
          invocations.push(command);
          callback(invocations.length===1&&firstError?{code:firstError}:null,"");
        }};
        throw new Error("Unexpected require");
      }});
      module.exports.activate({subscriptions:[]});
      return {commands,invocations};
    }
    expect(activate({},"ENOENT").invocations).toEqual(["premailcheck","mail-gauge"]);
    expect(activate({},"EACCES").invocations).toEqual(["premailcheck"]);
    expect(activate({PREMAILCHECK_CLI:"new-cli",MAIL_GAUGE_CLI:"old-cli"}).invocations).toEqual(["new-cli"]);
    expect(activate({MAIL_GAUGE_CLI:"old-cli"}).invocations).toEqual(["old-cli"]);
    expect(activate({}).commands).toEqual(["premailcheck.checkFile","mailGauge.checkFile"]);
  });
});
