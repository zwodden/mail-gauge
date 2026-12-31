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
