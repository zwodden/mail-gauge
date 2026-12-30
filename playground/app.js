import { checkHtml, formatHtml, ruleCatalog, MAIL_GAUGE_VERSION } from "./mail-gauge.js";
import { buildPdf } from "./report-pdf.js";

const CATEGORY_LABELS = {
  a11y: "Accessibility",
  outlook: "Outlook",
  "dark-mode": "Dark mode",
  links: "Links",
  images: "Images",
  content: "Content",
  compliance: "Compliance",
  security: "Security",
  html: "HTML",
  css: "CSS",
  gmail: "Gmail",
  responsive: "Responsive",
  size: "Size",
  tracking: "Tracking",
  templating: "Templating",
  spam: "Spam",
  plaintext: "Plain text",
  compat: "Compatibility",
  marketo: "Marketo",
  headers: "Headers",
  authentication: "Authentication",
  browser: "Browser",
  brief: "Brief",
  policy: "Policy",
  platform: "Platform",
  privacy: "Privacy",
};

const CATEGORY_ORDER = [
  "Accessibility",
  "Outlook",
  "Dark mode",
  "Links",
  "Images",
  "Content",
  "Compliance",
  "Security",
];

const source = document.getElementById("source");
const sourceView = document.getElementById("source-view");
const report = document.getElementById("report");
const preview = document.getElementById("preview");
const previewFrame = document.getElementById("preview-frame");
const drop = document.getElementById("drop");
const subject = document.getElementById("subject");
const preheader = document.getElementById("preheader");
const catalog = new Map(ruleCatalog().map((rule) => [rule.id, rule]));

let lastResult = null;
let lastHtml = "";
let fileName = "playground.html";
let previewWidth = "desktop";
let previewScheme = "light";

document.getElementById("version").textContent = `Version ${MAIL_GAUGE_VERSION}`;

function escapeHtml(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function categoryLabel(ruleId) {
  const category = catalog.get(ruleId)?.category ?? "content";
  return CATEGORY_LABELS[category] ?? category;
}

function scoreFor(summary) {
  return Math.max(0, 100 - summary.errors * 12 - summary.warnings * 4 - summary.infos);
}

function download(filename, blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function previewDocument(html) {
  const scheme = previewScheme === "dark" ? "dark" : "light";
  const guard = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:;"><meta name="color-scheme" content="${scheme}"><style>:root{color-scheme:${scheme};}</style>`;
  const guarded = html.replace(/<head([^>]*)>/i, `<head$1>${guard}`);
  if (guarded === html) return `${guard}${html}`;
  return guarded;
}

function renderSource(html, highlightLine) {
  const lines = html.split(/\n/);
  sourceView.innerHTML = lines
    .map((line, index) => {
      const number = index + 1;
      const active = number === highlightLine ? " hl" : "";
      return `<div class="line${active}" id="source-line-${number}"><span class="num">${number}</span><span>${escapeHtml(line) || " "}</span></div>`;
    })
    .join("");
  source.classList.add("hidden");
  sourceView.classList.remove("hidden");
  if (highlightLine) {
    document.getElementById(`source-line-${highlightLine}`)?.scrollIntoView({ block: "center" });
  }
}

function showEditor() {
  sourceView.classList.add("hidden");
  source.classList.remove("hidden");
  source.focus();
}

function groupedFindings(findings) {
  const groups = new Map();
  for (const finding of findings) {
    const label = categoryLabel(finding.ruleId);
    const list = groups.get(label) ?? [];
    list.push(finding);
    groups.set(label, list);
  }
  return [...groups.entries()].sort((a, b) => {
    const ai = CATEGORY_ORDER.indexOf(a[0]);
    const bi = CATEGORY_ORDER.indexOf(b[0]);
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi) || a[0].localeCompare(b[0]);
  });
}

function findingMatches(finding, severity, category, query) {
  if (severity !== "all" && finding.severity !== severity) return false;
  if (category !== "all" && categoryLabel(finding.ruleId) !== category) return false;
  if (!query) return true;
  const haystack = `${finding.ruleId} ${finding.message} ${finding.fix} ${finding.snippet ?? ""}`.toLowerCase();
  return haystack.includes(query);
}

function renderReport(result) {
  const summary = result.summary;
  const score = scoreFor(summary);
  const categories = [...new Set(result.findings.map((finding) => categoryLabel(finding.ruleId)))].sort();
  report.innerHTML = `
    <div class="summary">
      <div class="stat"><b id="score">${score}</b><span>Score</span></div>
      <div class="stat"><b>${summary.errors}</b><span>Errors</span></div>
      <div class="stat"><b>${summary.warnings}</b><span>Warnings</span></div>
      <div class="stat"><b>${summary.infos}</b><span>Info</span></div>
    </div>
    <div class="filters">
      <label>Severity
        <select id="filter-severity">
          <option value="all">All severities</option>
          <option value="error">Error</option>
          <option value="warning">Warning</option>
          <option value="info">Info</option>
        </select>
      </label>
      <label>Category
        <select id="filter-category">
          <option value="all">All categories</option>
          ${categories.map((label) => `<option value="${escapeHtml(label)}">${escapeHtml(label)}</option>`).join("")}
        </select>
      </label>
      <label>Search
        <input id="filter-search" type="search" placeholder="Rule, message, or fix">
      </label>
    </div>
    <div id="finding-groups"></div>
  `;
  const paint = () => {
    const severity = document.getElementById("filter-severity").value;
    const category = document.getElementById("filter-category").value;
    const query = document.getElementById("filter-search").value.trim().toLowerCase();
    const visible = result.findings.filter((finding) => findingMatches(finding, severity, category, query));
    const host = document.getElementById("finding-groups");
    if (!visible.length) {
      host.innerHTML = `<p>No findings match these filters.</p>`;
      return;
    }
    host.innerHTML = groupedFindings(visible)
      .map(([label, findings]) => {
        const cards = findings
          .map((finding) => {
            const meta = catalog.get(finding.ruleId);
            const doc = `https://github.com/zwodden/mail-gauge/blob/main/docs/rules/${encodeURIComponent(finding.ruleId)}.md`;
            return `<article class="finding ${finding.severity}">
              <span class="finding-top">
                <span class="badge ${finding.severity}">${escapeHtml(finding.severity)}</span>
                <strong>${escapeHtml(finding.ruleId)}</strong>
                <button class="line-jump" type="button" data-line="${finding.line}">Line ${finding.line}</button>
              </span>
              <span>${escapeHtml(finding.message)}</span>
              ${finding.snippet ? `<code class="snippet">${escapeHtml(finding.snippet)}</code>` : ""}
              <span class="why">Why it matters: ${escapeHtml(meta?.rationale ?? finding.message)}</span>
              <span class="fix">How to fix: ${escapeHtml(finding.fix)}</span>
              <a href="${doc}" target="_blank" rel="noreferrer">Rule doc</a>
            </article>`;
          })
          .join("");
        return `<section class="group"><h3>${escapeHtml(label)}</h3>${cards}</section>`;
      })
      .join("");
  };
  paint();
  document.getElementById("filter-severity").addEventListener("change", paint);
  document.getElementById("filter-category").addEventListener("change", paint);
  document.getElementById("filter-search").addEventListener("input", paint);
  document.getElementById("finding-groups").addEventListener("click", (event) => {
    const link = event.target.closest("a");
    if (link) return;
    const jump = event.target.closest(".line-jump");
    if (!jump) return;
    renderSource(lastHtml, Number(jump.dataset.line));
  });
}

function setPressed(id, pressed) {
  document.getElementById(id).setAttribute("aria-pressed", pressed ? "true" : "false");
}

function applyPreviewChrome() {
  previewFrame.classList.toggle("mobile", previewWidth === "mobile");
  previewFrame.classList.toggle("dark", previewScheme === "dark");
  setPressed("preview-desktop", previewWidth === "desktop");
  setPressed("preview-mobile", previewWidth === "mobile");
  setPressed("preview-light", previewScheme === "light");
  setPressed("preview-dark", previewScheme === "dark");
  if (lastHtml) preview.srcdoc = previewDocument(lastHtml);
}

async function run() {
  lastHtml = source.value;
  fileName = fileName || "playground.html";
  const options = { file: fileName, scenarios: false };
  if (subject.value.trim()) options.subject = subject.value.trim();
  if (preheader.value.trim()) options.preheader = preheader.value.trim();
  lastResult = await checkHtml(lastHtml, options);
  renderSource(lastHtml);
  renderReport(lastResult);
  preview.srcdoc = previewDocument(lastHtml);
  for (const id of ["export-pdf", "export-json", "export-html"]) {
    document.getElementById(id).disabled = false;
  }
}

function exportPayload() {
  if (!lastResult) return null;
  const groups = groupedFindings(lastResult.findings).map(([label, findings]) => ({
    label,
    findings: findings.map((finding) => ({
      ...finding,
      why: catalog.get(finding.ruleId)?.rationale ?? "",
    })),
  }));
  return {
    fileName,
    date: new Date().toISOString().slice(0, 10),
    version: MAIL_GAUGE_VERSION,
    score: scoreFor(lastResult.summary),
    errors: lastResult.summary.errors,
    warnings: lastResult.summary.warnings,
    infos: lastResult.summary.infos,
    groups,
    result: lastResult,
  };
}

document.getElementById("run").addEventListener("click", () => {
  void run();
});
document.getElementById("edit-source").addEventListener("click", showEditor);
document.getElementById("choose-file").addEventListener("click", () => document.getElementById("file").click());
document.getElementById("file").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  fileName = file.name;
  source.value = await file.text();
  showEditor();
  await run();
});

drop.addEventListener("dragover", (event) => event.preventDefault());
drop.addEventListener("drop", async (event) => {
  event.preventDefault();
  const file = event.dataTransfer?.files?.[0];
  if (!file) return;
  fileName = file.name;
  source.value = await file.text();
  await run();
});

document.getElementById("preview-desktop").addEventListener("click", () => {
  previewWidth = "desktop";
  applyPreviewChrome();
});
document.getElementById("preview-mobile").addEventListener("click", () => {
  previewWidth = "mobile";
  applyPreviewChrome();
});
document.getElementById("preview-light").addEventListener("click", () => {
  previewScheme = "light";
  applyPreviewChrome();
});
document.getElementById("preview-dark").addEventListener("click", () => {
  previewScheme = "dark";
  applyPreviewChrome();
});

document.getElementById("theme").addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  document.getElementById("theme").setAttribute("aria-pressed", next === "dark" ? "true" : "false");
  document.getElementById("theme").textContent = next === "dark" ? "Light mode" : "Dark mode";
});

document.getElementById("export-json").addEventListener("click", () => {
  const payload = exportPayload();
  if (!payload) return;
  download("mail-gauge-report.json", new Blob([JSON.stringify(payload.result, null, 2)], { type: "application/json" }));
});

document.getElementById("export-html").addEventListener("click", () => {
  const payload = exportPayload();
  if (!payload) return;
  download("mail-gauge-report.html", new Blob([formatHtml([payload.result])], { type: "text/html" }));
});

document.getElementById("export-pdf").addEventListener("click", () => {
  const payload = exportPayload();
  if (!payload) return;
  download("mail-gauge-report.pdf", buildPdf(payload));
});

async function loadSamples() {
  const response = await fetch("./samples/index.json");
  const samples = await response.json();
  const host = document.getElementById("samples");
  host.innerHTML = samples
    .map((sample) => `<button type="button" data-sample="${escapeHtml(sample.file)}">${escapeHtml(sample.label)}</button>`)
    .join("");
  host.addEventListener("click", async (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const sample = samples.find((item) => item.file === button.dataset.sample);
    if (!sample) return;
    const html = await fetch(`./samples/${sample.file}`).then((item) => item.text());
    fileName = sample.file;
    source.value = html;
    subject.value = sample.subject ?? "";
    preheader.value = sample.preheader ?? "";
    showEditor();
    await run();
  });
}

void loadSamples();
