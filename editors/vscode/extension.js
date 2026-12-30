const vscode = require("vscode");
const { execFile } = require("node:child_process");

function checkFile(document, collection) {
  if (document.languageId !== "html") return;
  const cli = process.env.MAIL_GAUGE_CLI || "mail-gauge";
  execFile(cli, [document.fileName, "--format", "json", "--no-scenarios"], { timeout: 20000 }, (error, stdout) => {
    if (!stdout) {
      collection.set(document.uri, []);
      return;
    }
    let parsed;
    try {
      parsed = JSON.parse(stdout);
    } catch {
      collection.set(document.uri, []);
      return;
    }
    const results = Array.isArray(parsed) ? parsed : parsed.results ?? [parsed];
    const diagnostics = [];
    for (const result of results) {
      for (const finding of result.findings ?? []) {
        const line = Math.max(0, (finding.line ?? 1) - 1);
        const range = new vscode.Range(line, Math.max(0, (finding.column ?? 1) - 1), line, 200);
        const severity = finding.severity === "error" ? vscode.DiagnosticSeverity.Error : finding.severity === "warning" ? vscode.DiagnosticSeverity.Warning : vscode.DiagnosticSeverity.Information;
        const diagnostic = new vscode.Diagnostic(range, `${finding.ruleId}: ${finding.message}`, severity);
        diagnostic.source = "mail-gauge";
        diagnostics.push(diagnostic);
      }
    }
    collection.set(document.uri, diagnostics);
  });
}

function activate(context) {
  const collection = vscode.languages.createDiagnosticCollection("mail-gauge");
  context.subscriptions.push(collection);
  context.subscriptions.push(vscode.workspace.onDidOpenTextDocument((document) => checkFile(document, collection)));
  context.subscriptions.push(vscode.workspace.onDidSaveTextDocument((document) => checkFile(document, collection)));
  context.subscriptions.push(vscode.commands.registerCommand("mailGauge.checkFile", () => {
    const editor = vscode.window.activeTextEditor;
    if (editor) checkFile(editor.document, collection);
  }));
  for (const document of vscode.workspace.textDocuments) {
    checkFile(document, collection);
  }
}

function deactivate() {}

module.exports = { activate, deactivate };
