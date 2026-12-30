import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const cli = resolve("dist/cli.js");

function run(args: string[]) {
  return spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });
}

describe("cli", () => {
  it("exits 0 for the clean sample", () => {
    const result = run([
      "examples/clean/welcome.html",
      "--text",
      "examples/clean/welcome.txt",
      "--subject",
      "Your October tasting box is reserved",
      "--preheader",
      "Your October tasting box ships Friday. See the roast notes and delivery window.",
      "--preset",
      "marketing",
    ]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("PASS");
  });

  it("exits 1 for the broken sample", () => {
    const result = run(["examples/broken/campaign.html", "--preset", "marketing", "--quiet"]);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("FAIL");
  });

  it("lists rules", () => {
    const result = run(["rules"]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("html-lang");
  });
});

it("rejects incompatible local and external render options before opening a connection", () => {
  for (const args of [["--provider", "litmus"], ["--send"]]) {
    const result = run(["render", "unused.html", "--local-mail", ...args]);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("--local-mail cannot be combined");
  }
});

it("documents the new evidence commands and ESP selectors in the CLI help", () => {
  const result = run(["--help"]);
  expect(result.status).toBe(0);
  for (const name of ["received", "--mailbox", "--message-key", "--expect-id", "--placement", "--capture", "klaviyo", "pardot", "iterable", "braze"]) {
    expect(result.stdout).toContain(name);
  }
  expect(result.stdout).not.toContain("SSRF-safe");
});

it("shows the example's reported claims separately from unknown placement", () => {
  const result = run(["received", "examples/eml/seed-observation.eml", "--receiver", "mx.seed.example", "--expect-id", "<test-77@sender.example>"]);
  expect(result.status).toBe(0);
  expect(result.stdout).toContain("Message-ID: matched");
  expect(result.stdout).toContain("Observed folder: unknown");
  expect(result.stdout).toContain("spf=pass, dkim=pass, dmarc=pass");
});

it("explains skipped checks in terminal and HTML reports", () => {
  for (const format of ["terminal", "html"]) {
    const result = run(["check", "examples/clean/welcome.html", "--coverage", "--format", format]);
    expect(result.stdout).toContain("plain text was not supplied");
    expect(result.stdout).toContain("subject was not supplied");
  }
});
