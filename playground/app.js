import {
  checkHtml,
  previewDocument as buildPreview,
  previewInbox,
  compareVariants,
  compareLandingContent,
  auditLocales,
  compareSourceAndReceived,
  parseAudience,
  measureAudienceImpact,
  compareAudienceLists,
  checkJourney,
  analyzeExperiment,
  compareApprovedVersion,
  scanTemplates,
  isPersonalizationField,
  applyScenario,
  formatHtml,
  ruleCatalog,
  MAIL_GAUGE_VERSION,
  DEFAULT_CLIENTS,
  loadCaniemail,
  scoreFindings,
  pointsRecovered,
  applySafeFixes,
  collectInventory,
} from "./mail-gauge.js";
import { buildPdf } from "./report-pdf.js";
import { buildShareSummary, shareSummaryForReport } from "./share-report.js";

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

const source = document.getElementById("source");
const sourceView = document.getElementById("source-view");
const editor = document.getElementById("editor");
const report = document.getElementById("report");
const summaryBar = document.getElementById("summary-bar");
const preview = document.getElementById("preview");
const previewFrame = document.getElementById("preview-frame");
const drop = document.getElementById("drop");
const subject = document.getElementById("subject");
const preheader = document.getElementById("preheader");
const campaignPreset = document.getElementById("campaign-preset");
const campaignEsp = document.getElementById("campaign-esp");
const campaignCompat = document.getElementById("campaign-compat");
const campaignText = document.getElementById("campaign-text");
const clientOptions = document.getElementById("client-options");
const clientCount = document.getElementById("client-count");
const clientLabels = new Map([
  ["outlook.windows", "Classic Outlook (Windows)"], ["outlook.outlook-com", "Outlook.com"],
  ["outlook.macos", "Outlook (Mac)"], ["outlook.ios", "Outlook (iOS)"], ["outlook.android", "Outlook (Android)"],
  ["gmail.desktop-webmail", "Gmail (web)"], ["gmail.ios", "Gmail (iOS)"], ["gmail.android", "Gmail (Android)"],
  ["apple-mail.macos", "Apple Mail (Mac)"], ["apple-mail.ios", "Apple Mail (iOS)"],
  ["yahoo.desktop-webmail", "Yahoo Mail (web)"], ["yahoo.ios", "Yahoo Mail (iOS)"], ["yahoo.android", "Yahoo Mail (Android)"],
  ["samsung-email.android", "Samsung Email (Android)"], ["protonmail.desktop-webmail", "Proton Mail (web)"],
]);
const snapshot = loadCaniemail();
const availableClients = new Set(snapshot.features.flatMap((feature) =>
  Object.entries(feature.stats).flatMap(([family, platforms]) => Object.keys(platforms).map((platform) => `${family}.${platform}`))
));
const snapshotDate = snapshot.last_update_date.slice(0, 10);
for (const [id, name] of clientLabels) {
  if (!availableClients.has(id)) continue;
  const label = document.createElement("label");
  const input = document.createElement("input");
  input.type = "checkbox";
  input.name = "campaign-client";
  input.value = id;
  input.defaultChecked = DEFAULT_CLIENTS.includes(id);
  label.append(input, name);
  clientOptions.append(label);
}
function selectedClients() {
  return [...clientOptions.querySelectorAll("input:checked")].map((input) => input.value);
}
function updateClientCount() {
  const count = selectedClients().length;
  clientCount.textContent = count ? `${count} selected · data: ${snapshotDate}` : "No target clients selected — compatibility rule skipped";
}
updateClientCount();
const scenarioEnabled = document.getElementById("scenario-enabled");
const previewProfile = document.getElementById("preview-profile");
const previewProfileNote = document.getElementById("preview-profile-note");
const remember = document.getElementById("remember");
const shareSummary = document.getElementById("share-summary");
const workspace = document.querySelector(".workspace");
const manualReview = document.getElementById("manual-review");
const manualItems = document.getElementById("manual-items");
const manualChecks = [
  ["audience", "Audience and exclusion logic"],
  ["schedule", "Send time, timezone and frequency"],
  ["client-render", "Actual email-client rendering"],
  ["personalization", "ESP test data and dynamic content"],
  ["destination", "Destination and tracked link verification"],
  ["localization", "Localized copy, dates and offers"],
  ["consent", "Consent, unsubscribe and applicable policy"],
  ["approval", "Final stakeholder approval"],
];
const manualStates = [["not-reviewed", "Not reviewed"], ["confirmed", "Confirmed by reviewer"], ["needs-attention", "Needs attention"], ["not-applicable", "Not applicable"]];
for (const [id, label] of manualChecks) {
  const row = document.createElement("label");
  row.textContent = label;
  const select = document.createElement("select");
  select.id = `manual-${id}`;
  for (const [value, name] of manualStates) select.add(new Option(name, value));
  row.append(select);
  manualItems.append(row);
}

const catalog = new Map(ruleCatalog().map((rule) => [rule.id, rule]));
const STORE_KEY = "mail-gauge-playground";

let lastResult = null;
let lastHtml = "";
let fileName = "playground.html";
let previewWidth = "desktop";
let previewScheme = "light";
let pendingFix = null;
let lastInventory = null;
let revealTimer = 0;
let scanGeneration = 0;
let previewTokenScan = null;

document.getElementById("version").textContent = `Version ${MAIL_GAUGE_VERSION}`;

function escapeHtml(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function categoryLabel(ruleId) {
  const category = catalog.get(ruleId)?.category ?? "content";
  return CATEGORY_LABELS[category] ?? category;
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
  const profile = previewProfile.value;
  const synthetic = previewTokenScan && profile !== "original";
  previewProfileNote.hidden = !synthetic;
  return buildPreview(synthetic ? applyScenario(html, previewTokenScan, profile) : html, previewScheme);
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
  document.getElementById("edit-source").hidden = false;
  if (highlightLine) {
    const line = document.getElementById(`source-line-${highlightLine}`);
    line?.scrollIntoView({ block: "center" });
    sourceView.focus();
  }
}

function showEditor() {
  sourceView.classList.add("hidden");
  source.classList.remove("hidden");
  document.getElementById("edit-source").hidden = true;
  source.focus();
}

function showTab(name) {
  workspace.classList.remove("show-report", "show-preview", "show-source", "show-inventory");
  workspace.classList.add(`show-${name}`);
  for (const tab of ["report", "preview", "source", "inventory"]) {
    const button = document.getElementById(`tab-${tab}`);
    button.setAttribute("aria-selected", tab === name ? "true" : "false");
    button.tabIndex = tab === name ? 0 : -1;
  }
  document.getElementById("preview-panel").hidden = name !== "preview";
  document.getElementById("inventory-panel").hidden = name !== "inventory";
}

function checklistRows(result) {
  const failed = new Map();
  for (const finding of result.findings) {
    const list = failed.get(finding.ruleId) ?? [];
    list.push(finding);
    failed.set(finding.ruleId, list);
  }
  const skipped = new Map(result.coverage.rulesSkipped.map((item) => [item.id, item.reason]));
  const rows = [];
  for (const rule of ruleCatalog()) {
    if (skipped.has(rule.id)) {
      rows.push({ id: rule.id, category: categoryLabel(rule.id), status: "skipped", reason: skipped.get(rule.id) });
      continue;
    }
    if (!result.coverage.rulesRun.includes(rule.id)) continue;
    const findings = failed.get(rule.id) ?? [];
    if (!findings.length) {
      rows.push({ id: rule.id, category: categoryLabel(rule.id), status: "passed", reason: "No issue found" });
      continue;
    }
    const severity = findings.some((finding) => finding.severity === "error")
      ? "error"
      : findings.some((finding) => finding.severity === "warning")
        ? "warning"
        : "info";
    rows.push({
      id: rule.id,
      category: categoryLabel(rule.id),
      status: "failed",
      severity,
      reason: `${findings.length} occurrence${findings.length === 1 ? "" : "s"}`,
      findings,
    });
  }
  return rows;
}

function groupedRules(findings) {
  const groups = new Map();
  for (const finding of findings) {
    const list = groups.get(finding.ruleId) ?? [];
    list.push(finding);
    groups.set(finding.ruleId, list);
  }
  return [...groups.entries()].map(([ruleId, items]) => ({
    ruleId,
    findings: items,
    severity: items.some((item) => item.severity === "error") ? "error" : items.some((item) => item.severity === "warning") ? "warning" : "info",
    category: categoryLabel(ruleId),
  }));
}

function renderSummary(result, scored) {
  summaryBar.hidden = false;
  summaryBar.innerHTML = `
    <div class="score-overview">
      <div class="score-main"><small>Campaign score</small><b id="score">${scored.score}</b><span class="score-max"> / 100</span> <span class="grade" id="grade">${scored.grade}</span></div>
      <div class="score-status"><strong>${result.summary.passed ? "No blocking findings" : "Blocking findings — review before sending"}</strong>Heuristic score, not proof of rendering, delivery or compliance. Info does not reduce the score.<br><a href="https://github.com/zwodden/premailcheck/blob/main/docs/playground.md#score">How scoring works</a></div>
    </div>
    <p class="muted" id="scan-context">Profile: ${escapeHtml(campaignPreset.selectedOptions[0].textContent)} · Platform: ${escapeHtml(campaignEsp.selectedOptions[0].textContent)} · Compatibility: ${escapeHtml(campaignCompat.selectedOptions[0].textContent)} · Plain text: ${result.coverage.inputs.text ? "supplied" : "not supplied"}</p>
    <p class="muted" id="scan-clients">Compatibility targets: ${result.coverage.clients.length ? result.coverage.clients.map((id) => escapeHtml(clientLabels.get(id) ?? id)).join(", ") : "None — compatibility rule skipped"}. Bundled Can I email data: ${escapeHtml(snapshotDate)}. Other client safeguards remain active; unknown support is not verified.</p>
    <div class="score-counts" aria-label="Finding counts">
      <div class="score-count errors"><span>Errors</span><strong>${result.summary.errors}</strong></div>
      <div class="score-count warnings"><span>Warnings</span><strong>${result.summary.warnings}</strong></div>
      <div class="score-count"><span>Info</span><strong>${result.summary.infos}</strong></div>
    </div>
    <details class="score-breakdown"><summary>Category breakdown</summary>
      <div class="bars" id="category-bars">
        ${scored.categories
          .map((item) => `<div class="bar"><span>${escapeHtml(item.category)}</span><i><span style="width:${item.score}%"></span></i><span>${item.score}</span></div>`)
          .join("")}
      </div>
    </details>
  `;
}

function coverageRows(result) {
  const { inputs, rulesRun } = result.coverage;
  return [
    ["Source HTML", inputs.html ? "Supplied" : "Not supplied"],
    ["Subject", inputs.subject ? "Supplied" : "Not supplied"],
    ["Preheader", inputs.preheader ? "Supplied" : "Not supplied"],
    ["Plain-text alternative", inputs.text ? "Supplied" : "Not supplied"],
    ["Detected ESP syntax", result.detectedEsp.join(", ") || "None detected"],
    ["Synthetic personalization", rulesRun.some((id) => id.startsWith("template-scenario-")) ? "Source-based synthetic checks ran; no ESP execution" : "Not run"],
    ["Live destinations", rulesRun.includes("link-live") ? "Opt-in check ran" : "Not checked"],
    ["Received message headers", inputs.headers ? "Supplied" : "Not supplied"],
    ["DNS and message authentication", inputs.auth ? "Opt-in checks requested; see findings" : "Not verified"],
    ["Browser layout checks", inputs.browser ? "Opt-in checks requested" : "Not run; preview is an approximation"],
    ["Actual email-client rendering / inbox placement", "Not verified"],
  ];
}

function renderReport(result) {
  const scored = scoreFindings(result.findings, catalog);
  const rules = groupedRules(result.findings);
  const rows = checklistRows(result);
  const passed = rows.filter((row) => row.status === "passed").length;
  const issues = rows.filter((row) => row.status === "failed" && row.severity !== "info").length;
  const skipped = rows.filter((row) => row.status === "skipped").length;
  const top = scored.impacts.slice(0, 5).map((impact) => ({
    ...impact,
    recovered: pointsRecovered(result.findings, catalog, impact.ruleId),
  }));

  renderSummary(result, scored);
  report.innerHTML = `
    <section>
      <h3>Top fixes</h3>
      ${
        top.length
          ? `<ol id="top-fixes">${top
              .map(
                (item) =>
                  `<li><strong>${escapeHtml(item.ruleId)}</strong> — ${escapeHtml(item.fix)} <span class="muted">Recovers about ${item.recovered} point${item.recovered === 1 ? "" : "s"}.</span></li>`,
              )
              .join("")}</ol>`
          : "<p>No scoring issues.</p>"
      }
    </section>
    <details class="evidence-coverage" id="evidence-coverage">
      <summary>Evidence and coverage · ${result.coverage.rulesRun.length} rules run, ${result.coverage.rulesSkipped.length} skipped</summary>
      <p class="muted">A passed check means that an applicable rule ran and reported no issue, not that the email is certified.</p>
      <dl class="coverage-grid">${coverageRows(result).map(([name, value]) => `<div><dt>${escapeHtml(name)}</dt><dd>${escapeHtml(value)}</dd></div>`).join("")}</dl>
      <h4>Outside this checker's coverage</h4>
      <ul>${result.coverage.notCovered.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
    </details>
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
          ${[...new Set(rules.map((rule) => rule.category))].map((label) => `<option>${escapeHtml(label)}</option>`).join("")}
        </select>
      </label>
      <label>Search
        <input id="filter-search" type="search" placeholder="Rule, message, or fix">
      </label>
    </div>
    <div id="finding-groups"></div>
    <section>
      <div class="check-tools">
        <h3>Checks</h3>
        <p id="check-totals">${passed} passed, ${issues} issues, ${skipped} skipped</p>
        <button id="show-passed" type="button" aria-pressed="true">Show passed</button>
        <button id="show-issues" type="button" aria-pressed="false">Show issues only</button>
        <button id="skip-animation" type="button">Skip animation</button>
      </div>
      <div id="checklist"></div>
    </section>
  `;

  const paintFindings = () => {
    const severity = document.getElementById("filter-severity").value;
    const category = document.getElementById("filter-category").value;
    const query = document.getElementById("filter-search").value.trim().toLowerCase();
    const host = document.getElementById("finding-groups");
    const visible = rules.filter((rule) => {
      if (severity !== "all" && rule.severity !== severity) return false;
      if (category !== "all" && rule.category !== category) return false;
      if (!query) return true;
      const haystack = `${rule.ruleId} ${rule.findings.map((finding) => `${finding.message} ${finding.fix} ${finding.snippet ?? ""}`).join(" ")}`.toLowerCase();
      return haystack.includes(query);
    });
    if (!visible.length) {
      host.innerHTML = "<p>No findings match these filters.</p>";
      return;
    }
    host.innerHTML = visible
      .map((rule) => {
        const meta = catalog.get(rule.ruleId);
        const open = rule.severity === "error" ? " open" : "";
        const occurrenceMarkup = (finding, withCopy) => `<div class="occurrence">
          <button class="line-jump" type="button" data-line="${finding.line}">Line ${finding.line}</button>
          <div class="occurrence-evidence">
            <p>${escapeHtml(finding.message)}</p>
            ${finding.clients?.length ? `<p class="muted">Target clients: ${finding.clients.map((id) => escapeHtml(clientLabels.get(id) ?? id)).join(", ")}</p>` : ""}
            ${finding.scenario ? `<p class="muted">Synthetic scenario: ${escapeHtml(finding.scenario)}</p>` : ""}
            ${finding.snippet ? `<code class="snippet">${escapeHtml(finding.snippet)}</code>` : ""}
            ${withCopy ? `<button class="copy-fix" type="button" data-copy="${escapeHtml(finding.fix)}">Copy fix</button>` : ""}
          </div>
        </div>`;
        const occurrences = rule.findings.map((finding) => occurrenceMarkup(finding, true)).join("");
        const partialHtml = rule.severity === "warning" ? rule.findings.slice(0, 2).map((finding) => occurrenceMarkup(finding, false)).join("") : "";
        return `<article class="rule-card finding ${rule.severity}" data-rule="${escapeHtml(rule.ruleId)}" tabindex="-1">
          <div class="finding-top">
            <span class="badge ${rule.severity}">${escapeHtml(rule.severity)}</span>
            <strong>${escapeHtml(rule.ruleId)}</strong>
            <span>${rule.findings.length} occurrence${rule.findings.length === 1 ? "" : "s"}</span>
          </div>
          <p>${escapeHtml(rule.findings[0].message)}</p>
          <p class="why">Why it matters: ${escapeHtml(meta?.rationale ?? rule.findings[0].message)}</p>
          <p class="fix">How to fix: ${escapeHtml(rule.findings[0].fix)}</p>
          ${meta?.limitations ? `<p class="muted rule-limitations">Limitation: ${escapeHtml(meta.limitations)}</p>` : ""}
          <button class="copy-fix" type="button" data-copy="${escapeHtml(rule.findings[0].fix)}">Copy fix</button>
          <a href="https://github.com/zwodden/premailcheck/blob/main/docs/rules/${encodeURIComponent(rule.ruleId)}.md" target="_blank" rel="noreferrer">Rule doc</a>
          ${partialHtml}
          <details${open}>
            <summary>${rule.findings.length} occurrence${rule.findings.length === 1 ? "" : "s"}</summary>
            ${occurrences}
          </details>
        </article>`;
      })
      .join("");
  };

  const paintChecks = (animate) => {
    const host = document.getElementById("checklist");
    const issuesOnly = document.getElementById("show-issues").getAttribute("aria-pressed") === "true";
    const showPassed = document.getElementById("show-passed").getAttribute("aria-pressed") === "true";
    const visible = rows.filter((row) => {
      if (issuesOnly) return row.status === "failed";
      if (!showPassed && row.status === "passed") return false;
      return true;
    });
    const grouped = new Map();
    for (const row of visible) {
      const list = grouped.get(row.category) ?? [];
      list.push(row);
      grouped.set(row.category, list);
    }
    host.innerHTML = [...grouped.entries()]
      .map(([label, items]) => {
        const checks = items
          .map((row) => {
            const icon = row.status === "passed" ? "✓" : row.status === "skipped" ? "–" : row.severity === "error" ? "✕" : "!";
            const iconClass = row.status === "passed" ? "icon-pass" : row.status === "skipped" ? "icon-skip" : row.severity === "error" ? "icon-fail" : "icon-warn";
            return `<div class="check${animate ? " pending" : ""}" data-rule="${escapeHtml(row.id)}">
              <span class="${iconClass}" aria-hidden="true">${icon}</span>
              <span><strong>${escapeHtml(row.id)}</strong> <span class="badge ${row.status === "passed" ? "pass" : row.status === "skipped" ? "skip" : row.severity}">${escapeHtml(row.status)}</span><br><span class="muted">${escapeHtml(row.reason ?? "")}</span></span>
            </div>`;
          })
          .join("");
        return `<section class="group"><h3>${escapeHtml(label)}</h3>${checks}</section>`;
      })
      .join("");
    if (!animate) return;
    const checks = [...host.querySelectorAll(".check")];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !checks.length) {
      checks.forEach((node) => node.classList.remove("pending"));
      return;
    }
    const step = Math.max(8, Math.min(30, Math.floor(2800 / checks.length)));
    let index = 0;
    const tick = () => {
      if (index >= checks.length) return;
      checks[index].classList.remove("pending");
      index += 1;
      revealTimer = window.setTimeout(tick, step);
    };
    tick();
  };

  paintFindings();
  paintChecks(true);
  document.getElementById("filter-severity").addEventListener("change", paintFindings);
  document.getElementById("filter-category").addEventListener("change", paintFindings);
  document.getElementById("filter-search").addEventListener("input", paintFindings);
  document.getElementById("show-passed").addEventListener("click", () => {
    const button = document.getElementById("show-passed");
    const next = button.getAttribute("aria-pressed") !== "true";
    button.setAttribute("aria-pressed", next ? "true" : "false");
    paintChecks(false);
  });
  document.getElementById("show-issues").addEventListener("click", () => {
    const button = document.getElementById("show-issues");
    const next = button.getAttribute("aria-pressed") !== "true";
    button.setAttribute("aria-pressed", next ? "true" : "false");
    paintChecks(false);
  });
  document.getElementById("skip-animation").addEventListener("click", () => {
    window.clearTimeout(revealTimer);
    document.querySelectorAll(".check.pending").forEach((node) => node.classList.remove("pending"));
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

function persist() {
  if (!remember.checked) {
    localStorage.removeItem(STORE_KEY);
    return;
  }
  localStorage.setItem(
    STORE_KEY,
    JSON.stringify({ html: source.value, subject: subject.value, preheader: preheader.value, fileName }),
  );
}

function scanStatus(text, state = "") {
  const status = document.getElementById("scan-status");
  status.textContent = text;
  status.dataset.state = state;
}

function setExportsEnabled(enabled) {
  for (const id of ["download-fixed", "export-pdf", "export-json", "export-html"]) {
    document.getElementById(id).disabled = !enabled;
  }
}

function manualSnapshot() {
  return manualChecks.map(([id]) => ({ id, state: document.getElementById(`manual-${id}`).value }));
}

function renderManualStatus() {
  const items = manualSnapshot();
  const reviewed = items.filter((item) => item.state !== "not-reviewed").length;
  const attention = items.filter((item) => item.state === "needs-attention").length;
  document.getElementById("manual-count").textContent = `${reviewed} of ${items.length} reviewed`;
  document.getElementById("manual-status").textContent = attention
    ? `${attention} item(s) need attention`
    : reviewed === items.length ? "Review recorded; not a send approval" : "Review incomplete";
}

function resetManualReview() {
  for (const [id] of manualChecks) document.getElementById(`manual-${id}`).value = "not-reviewed";
  manualReview.hidden = true;
  manualReview.open = false;
  renderManualStatus();
}

manualItems.addEventListener("change", renderManualStatus);
document.getElementById("manual-export").addEventListener("click", () => {
  if (!lastResult) return;
  const payload = {
    schema: "premailcheck-manual-review/v1",
    recordedAt: new Date().toISOString(),
    automatedFindings: { errors: lastResult.summary.errors, warnings: lastResult.summary.warnings, infos: lastResult.summary.infos },
    items: manualSnapshot(),
    note: "Reviewer declarations only; no send approval, authenticity, legal compliance or email-client result is certified.",
  };
  download("premailcheck-manual-review.json", new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
});

function invalidateScan() {
  invalidateAbIfChanged();
  invalidateLandingIfChanged();
  invalidateLocaleIfChanged();
  invalidateReceivedIfChanged();
  resetAudienceImpactIfChanged();
  invalidateVersionIfChanged();
  resetManualReview();
  const hadResult = lastResult !== null || document.getElementById("run").disabled;
  scanGeneration += 1;
  lastResult = null;
  lastHtml = "";
  lastInventory = null;
  pendingFix = null;
  window.clearTimeout(revealTimer);
  setExportsEnabled(false);
  document.getElementById("run").disabled = false;
  document.getElementById("run").textContent = "Check email";
  summaryBar.hidden = true;
  report.innerHTML = '<div class="empty-report"><strong>No current report</strong><p>Check the email to review your latest campaign changes.</p></div>';
  document.getElementById("inventory").textContent = "Check the email to refresh inventory.";
  preview.removeAttribute("srcdoc");
  previewTokenScan = null;
  previewProfile.value = "original";
  previewProfile.disabled = true;
  previewProfileNote.hidden = true;
  const fix = document.getElementById("fix-preview");
  fix.hidden = true;
  fix.classList.add("hidden");
  fix.dataset.confirmed = "";
  if (hadResult) scanStatus("Changes detected · recheck needed", "stale");
}

const briefFields = {
  dates: "brief-dates",
  prices: "brief-prices",
  offerCodes: "brief-offer-codes",
  links: "brief-links",
  requiredText: "brief-required-text",
  forbiddenText: "brief-forbidden-text",
};

function campaignBrief() {
  const brief = {};
  for (const [key, id] of Object.entries(briefFields)) {
    const items = [...new Set(document.getElementById(id).value.split(/\r?\n/).map((value) => value.trim()).filter(Boolean))];
    if (items.length) brief[key] = items;
  }
  const expires = document.getElementById("brief-expires").value;
  if (expires) brief.offerExpires = expires;
  return Object.keys(brief).length ? brief : undefined;
}

function refreshBrief() {
  const brief = campaignBrief();
  const count = Object.values(brief ?? {}).reduce((total, value) => total + (Array.isArray(value) ? value.length : 1), 0);
  document.getElementById("brief-count").textContent = count ? `${count} requirement${count === 1 ? "" : "s"} added` : "No requirements added";
}

for (const id of [...Object.values(briefFields), "brief-expires"]) {
  document.getElementById(id).addEventListener("input", () => { invalidateScan(); refreshBrief(); });
}
document.getElementById("brief-clear").addEventListener("click", () => {
  if (!campaignBrief()) return;
  for (const id of [...Object.values(briefFields), "brief-expires"]) document.getElementById(id).value = "";
  invalidateScan();
  refreshBrief();
});

const abVariant = document.getElementById("ab-variant");
const abMarkers = document.getElementById("ab-markers");
const abStatus = document.getElementById("ab-status");
const abResults = document.getElementById("ab-results");
const abDifferences = document.getElementById("ab-differences");
let abSnapshot = null;

function resetAb(message = "No comparison yet.") {
  abSnapshot = null;
  abStatus.textContent = message;
  abResults.hidden = true;
  abDifferences.replaceChildren();
}

function invalidateAbIfChanged() {
  if (abSnapshot && (abSnapshot.a !== source.value || abSnapshot.b !== abVariant.value || abSnapshot.markers !== abMarkers.value)) {
    resetAb("Variants changed. Compare again.");
  }
}

for (const field of [abVariant, abMarkers]) field.addEventListener("input", invalidateAbIfChanged);
document.getElementById("ab-clear").addEventListener("click", () => {
  abVariant.value = "";
  abMarkers.value = "";
  resetAb();
});

document.getElementById("ab-compare").addEventListener("click", () => {
  resetAb();
  const a = source.value;
  const b = abVariant.value;
  const markers = [...new Set(abMarkers.value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean))];
  if (!a.trim() || !b.trim()) {
    abStatus.textContent = "Enter HTML for both variants first (variant A is your email source).";
    return;
  }
  if ([a, b].some((value) => value.length > 250000 || value.split(/\n/).length > 12000) || markers.length > 20) {
    abStatus.textContent = "Limit: 250,000 characters and 12,000 lines per variant, up to 20 markers.";
    return;
  }
  const result = compareVariants(a, b, markers);
  abSnapshot = { a, b, markers: abMarkers.value };
  abStatus.textContent = result.differences.length
    ? `${result.differences.length} changed line position(s) · ${result.undeclared.length} without a declared marker.`
    : "No line-level source differences found.";
  const undeclared = new Set(result.undeclared);
  abDifferences.replaceChildren(...result.differences.slice(0, 100).map((difference) => {
    const item = document.createElement("li");
    const badge = document.createElement("strong");
    badge.textContent = undeclared.has(difference) ? "Review: no marker" : "Marker match";
    const code = document.createElement("code");
    code.textContent = difference.length > 750 ? difference.slice(0, 750) + "…" : difference;
    item.append(badge, code);
    return item;
  }));
  abResults.hidden = !result.differences.length;
});

const policyLists = { approvedDomains: "policy-domains", requiredFooterLinks: "policy-footer", bannedWords: "policy-banned" };
const utmKeys = ["source", "medium", "campaign", "content", "term"];
const policyIds = [...Object.values(policyLists), ...utmKeys.map((key) => `policy-utm-${key}`)];

function teamPolicy() {
  const policy = {};
  for (const [key, id] of Object.entries(policyLists)) {
    const items = [...new Set(document.getElementById(id).value.split(/\r?\n/).map((value) => value.trim()).filter(Boolean))];
    if (items.length) policy[key] = items;
  }
  const utm = {};
  for (const key of utmKeys) {
    const value = document.getElementById(`policy-utm-${key}`).value.trim();
    if (value) utm[key] = `^${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$(?![\\s\\S])`;
  }
  if (Object.keys(utm).length) policy.utm = utm;
  return Object.keys(policy).length ? policy : undefined;
}

function refreshPolicy() {
  const policy = teamPolicy();
  const count = Object.values(policy ?? {}).reduce((total, value) => total + (Array.isArray(value) ? value.length : Object.keys(value).length), 0);
  document.getElementById("policy-count").textContent = count ? `${count} policy requirement${count === 1 ? "" : "s"} added` : "No policy requirements added";
}
for (const id of policyIds) document.getElementById(id).addEventListener("input", () => { invalidateScan(); refreshPolicy(); });
document.getElementById("policy-clear").addEventListener("click", () => {
  if (!teamPolicy()) return;
  for (const id of policyIds) document.getElementById(id).value = "";
  invalidateScan();
  refreshPolicy();
});

const landingContent = document.getElementById("landing-content");
const landingStatus = document.getElementById("landing-status");
const landingFacts = document.getElementById("landing-facts");
const landingSoft404 = document.getElementById("landing-soft404");
let landingSnapshot = null;

function resetLanding(message = "No comparison yet.") {
  landingSnapshot = null;
  landingStatus.textContent = message;
  landingFacts.replaceChildren();
  landingFacts.hidden = true;
  landingSoft404.hidden = true;
}

function invalidateLandingIfChanged() {
  if (landingSnapshot && (landingSnapshot.email !== source.value || landingSnapshot.page !== landingContent.value || landingSnapshot.brief !== JSON.stringify(campaignBrief()))) {
    resetLanding("Content or brief changed. Compare again.");
  }
}
landingContent.addEventListener("input", invalidateLandingIfChanged);
document.getElementById("landing-clear").addEventListener("click", () => {
  landingContent.value = "";
  resetLanding();
});
document.getElementById("landing-compare").addEventListener("click", () => {
  resetLanding();
  const email = source.value;
  const page = landingContent.value;
  const brief = campaignBrief();
  if (!email.trim() || !page.trim()) {
    landingStatus.textContent = "Enter email source and landing-page content first.";
    return;
  }
  if ([email, page].some((value) => value.length > 250000)) {
    landingStatus.textContent = "Limit: 250,000 characters per source.";
    return;
  }
  try {
    const result = compareLandingContent(email, page, brief);
    landingSnapshot = { email, page, brief: JSON.stringify(brief) };
    const matches = result.facts.filter((fact) => fact.present).length;
    landingStatus.textContent = result.facts.length
      ? `${matches} of ${result.facts.length} facts found in static copy.${result.facts.length > 100 ? " First 100 shown." : ""}`
      : "No price, date or offer-code facts found. Add them to the campaign brief.";
    landingSoft404.hidden = !result.soft404;
    landingFacts.replaceChildren(...result.facts.slice(0, 100).map((fact) => {
      const item = document.createElement("li");
      const state = document.createElement("strong");
      state.textContent = fact.present ? "Found: " : "Not found: ";
      item.append(state, document.createTextNode(fact.value.slice(0, 500)));
      return item;
    }));
    landingFacts.hidden = !result.facts.length;
  } catch {
    landingStatus.textContent = "Could not compare the content. Try a smaller source.";
  }
});

const localeContent = document.getElementById("locale-content");
const localeStatus = document.getElementById("locale-status");
const localeIssues = document.getElementById("locale-issues");
let localeSnapshot = null;

function resetLocale(message = "No review yet.") {
  localeSnapshot = null;
  localeStatus.textContent = message;
  localeIssues.replaceChildren();
  localeIssues.hidden = true;
}
function invalidateLocaleIfChanged() {
  if (localeSnapshot && (localeSnapshot.source !== source.value || localeSnapshot.localized !== localeContent.value)) resetLocale("Source changed. Review again.");
}
localeContent.addEventListener("input", invalidateLocaleIfChanged);
document.getElementById("locale-clear").addEventListener("click", () => {
  localeContent.value = "";
  resetLocale();
});
document.getElementById("locale-compare").addEventListener("click", () => {
  resetLocale();
  const original = source.value;
  const localized = localeContent.value;
  if (!original.trim() || !localized.trim()) {
    localeStatus.textContent = "Enter both the reference and localized HTML first.";
    return;
  }
  if ([original, localized].some((value) => value.length > 250000)) {
    localeStatus.textContent = "Limit: 250,000 characters per source.";
    return;
  }
  try {
    const findings = auditLocales([{ file: "Reference", html: original }, { file: "Localized", html: localized }], "Reference");
    localeSnapshot = { source: original, localized };
    localeStatus.textContent = findings.length
      ? `${findings.length} difference(s) or issue(s) to review.${findings.length > 100 ? " First 100 shown." : ""}`
      : "No differences identified by these static checks. Review the translation separately.";
    localeIssues.replaceChildren(...findings.slice(0, 100).map((finding) => {
      const item = document.createElement("li");
      const label = document.createElement("strong");
      label.textContent = `${finding.file}: `;
      item.append(label, document.createTextNode(finding.message.slice(0, 1000)));
      return item;
    }));
    localeIssues.hidden = !findings.length;
  } catch {
    localeStatus.textContent = "Could not review the content. Try a smaller source.";
  }
});

const receivedContent = document.getElementById("received-content");
const receivedStatus = document.getElementById("received-status");
const receivedChanges = document.getElementById("received-changes");
let receivedSnapshot = null;

function resetReceived(message = "No comparison yet.") {
  receivedSnapshot = null;
  receivedStatus.textContent = message;
  receivedChanges.replaceChildren();
  receivedChanges.hidden = true;
}
function invalidateReceivedIfChanged() {
  if (receivedSnapshot && (receivedSnapshot.source !== source.value || receivedSnapshot.received !== receivedContent.value)) resetReceived("Content changed. Compare again.");
}
receivedContent.addEventListener("input", invalidateReceivedIfChanged);
document.getElementById("received-clear").addEventListener("click", () => {
  receivedContent.value = "";
  resetReceived();
});
document.getElementById("received-compare").addEventListener("click", () => {
  resetReceived();
  const original = source.value;
  const received = receivedContent.value;
  if (!original.trim() || !received.trim()) {
    receivedStatus.textContent = "Enter both source and received HTML first.";
    return;
  }
  if ([original, received].some((value) => value.length > 250000)) {
    receivedStatus.textContent = "Limit: 250,000 characters per source.";
    return;
  }
  try {
    const changes = compareSourceAndReceived(original, received);
    receivedSnapshot = { source: original, received };
    receivedStatus.textContent = changes.length
      ? `${changes.length} source change(s) or issue(s) to review.${changes.length > 100 ? " First 100 shown." : ""}`
      : "No differences identified by these static checks. Actual delivery and client rendering are not verified.";
    receivedChanges.replaceChildren(...changes.slice(0, 100).map((change) => {
      const item = document.createElement("li");
      const label = document.createElement("strong");
      label.textContent = `${change.kind}: `;
      item.append(label, document.createTextNode(change.message.slice(0, 1000)));
      return item;
    }));
    receivedChanges.hidden = !changes.length;
  } catch {
    receivedStatus.textContent = "Could not compare the content. Try a smaller source.";
  }
});

document.getElementById("tools-back-source").addEventListener("click", (event) => {
  event.preventDefault();
  showTab("source");
  document.getElementById("source-panel").scrollIntoView({block:"start"});
  (source.classList.contains("hidden") ? sourceView : source).focus({preventScroll:true});
});
const toolFilters = [...document.querySelectorAll("[data-tool-filter]")];
const toolGroups = [...document.querySelectorAll("[data-tool-group]")];
const toolFilterStatus = document.getElementById("tool-filter-status");
const reviewLinks = [...document.querySelectorAll("[data-review-link]")];
function filterReviewTools(selected) {
  let count = 0;
  for (const candidate of toolFilters) candidate.setAttribute("aria-pressed", String(candidate.dataset.toolFilter === selected));
  for (const group of toolGroups) {
    const visible = selected === "all" || group.dataset.toolGroup === selected;
    group.hidden = !visible;
    if (visible) count += group.querySelectorAll("details").length;
  }
  toolFilterStatus.textContent = count + (count === 1 ? " tool" : " tools");
  for (const link of reviewLinks) link.removeAttribute("aria-current");
}
for (const button of toolFilters) button.addEventListener("click", () => filterReviewTools(button.dataset.toolFilter));

function navigateReview(hash) {
  if (hash === "#review-tools") {
    filterReviewTools("all");
    const section = document.getElementById("review-tools");
    section.scrollIntoView({ block: "start" });
    section.focus({ preventScroll: true });
    return;
  }
  const link = reviewLinks.find((item) => item.getAttribute("href") === hash);
  if (!link) return;
  const tool = document.getElementById(hash.slice(1));
  const group = tool.closest("[data-tool-group]");
  filterReviewTools(group.dataset.toolGroup);
  tool.open = true;
  link.setAttribute("aria-current", "location");
  tool.scrollIntoView({ block: "start" });
  tool.querySelector("summary").focus({ preventScroll: true });
}
for (const link of [...reviewLinks, ...document.querySelectorAll('a[href="#review-tools"]')]) {
  link.addEventListener("click", (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const hash = link.getAttribute("href");
    if (location.hash !== hash) history.pushState(null, "", hash);
    navigateReview(hash);
  });
}
window.addEventListener("hashchange", () => navigateReview(location.hash));

const versionApproved = document.getElementById("version-approved");
const versionStatus = document.getElementById("version-status");
const versionResults = document.getElementById("version-results");
let versionSnapshot = null;
function resetVersion(message = "No comparison yet.") {
  versionSnapshot = null;
  versionStatus.textContent = message;
  versionResults.replaceChildren();
  versionResults.hidden = true;
}
function invalidateVersionIfChanged() {
  if (versionSnapshot && (versionSnapshot.approved !== versionApproved.value || versionSnapshot.current !== source.value)) resetVersion("HTML changed. Compare again.");
}
versionApproved.addEventListener("input", invalidateVersionIfChanged);
document.getElementById("version-clear").addEventListener("click", () => {
  versionApproved.value = "";
  resetVersion();
});
document.getElementById("version-compare").addEventListener("click", () => {
  resetVersion();
  const approved = versionApproved.value;
  const current = source.value;
  if (!approved.trim() || !current.trim()) {
    versionStatus.textContent = "Enter both approved and current HTML first.";
    return;
  }
  if (approved.length > 250000 || current.length > 250000) {
    versionStatus.textContent = "Limit: 250,000 characters per source.";
    return;
  }
  try {
    const report = compareApprovedVersion(approved, current);
    versionSnapshot = {approved,current};
    versionStatus.textContent = report.identical ? "Source is identical to the supplied approved version."
      : report.differences.length ? "Changes in " + report.differences.length + " static categories. Review before approval."
        : "Raw source differs, but these parsed signals match. Review formatting and any parser-normalized changes.";
    const labels = {structure:"Parsed structure / attributes",copy:"Static copy segments",links:"Anchor destinations",images:"Image / source references",styles:"CSS blocks / inline styles",comments:"Comments / conditional markup"};
    for (const item of report.differences) {
      const li = document.createElement("li");
      li.textContent = labels[item.category] + " changed (" + item.before + " → " + item.after + " entries).";
      versionResults.append(li);
    }
    if (report.beforeBytes !== report.afterBytes) {
      const li = document.createElement("li");
      li.textContent = "HTML size: " + report.beforeBytes + " → " + report.afterBytes + " bytes.";
      versionResults.append(li);
    }
    versionResults.hidden = !versionResults.children.length;
  } catch {
    versionStatus.textContent = "Could not compare the content. Try smaller HTML.";
  }
});

const experimentFields = ["experiment-a-n", "experiment-a-x", "experiment-b-n", "experiment-b-x"].map((id) => document.getElementById(id));
const experimentMetric = document.getElementById("experiment-metric");
const experimentStatus = document.getElementById("experiment-status");
const experimentResults = document.getElementById("experiment-results");
const experimentWarning = document.getElementById("experiment-warning");
function resetExperiment(message = "No outcome analysis yet.") {
  experimentStatus.textContent = message;
  experimentResults.replaceChildren();
  experimentResults.hidden = true;
  experimentWarning.textContent = "";
  experimentWarning.hidden = true;
}
for (const field of experimentFields) field.addEventListener("input", () => resetExperiment("Counts changed. Analyze again."));
experimentMetric.addEventListener("change", () => resetExperiment("Metric changed. Analyze again."));
document.getElementById("experiment-clear").addEventListener("click", () => {
  for (const field of experimentFields) field.value = "";
  experimentMetric.value = "clicks";
  resetExperiment();
});
document.getElementById("experiment-run").addEventListener("click", () => {
  resetExperiment();
  if (experimentFields.some((field) => !field.value.trim() || !field.validity.valid)) {
    experimentStatus.textContent = "Enter all four valid whole-number counts.";
    return;
  }
  const [an, ax, bn, bx] = experimentFields.map((field) => field.valueAsNumber);
  try {
    const report = analyzeExperiment({recipients:an,events:ax},{recipients:bn,events:bx});
    const percent = (value) => (value * 100).toFixed(2) + "%";
    const points = (value) => (value * 100).toFixed(2) + " pp";
    const metrics = [
      ["Variant A rate", percent(report.a.rate)],
      ["Variant B rate", percent(report.b.rate)],
      ["A 95% interval", percent(report.a.lower) + " to " + percent(report.a.upper)],
      ["B 95% interval", percent(report.b.lower) + " to " + percent(report.b.upper)],
      ["Observed B − A", points(report.difference)],
      ["95% difference interval", points(report.lower) + " to " + points(report.upper)],
      ["Observed relative lift", report.relativeLift === null ? "Undefined (A = 0)" : percent(report.relativeLift)],
    ];
    for (const [name, value] of metrics) {
      const item = document.createElement("div");
      const term = document.createElement("dt");
      const description = document.createElement("dd");
      term.textContent = name;
      description.textContent = value;
      item.append(term, description);
      experimentResults.append(item);
    }
    experimentResults.hidden = false;
    experimentStatus.textContent = report.direction === "higher"
      ? "The estimated 95% difference interval is above zero."
      : report.direction === "lower"
        ? "The estimated 95% difference interval is below zero."
        : "The estimated 95% difference interval includes zero; direction is uncertain.";
    const notes = [];
    if (report.sparse) notes.push("Small or sparse counts: interpret the interval cautiously.");
    if (experimentMetric.value === "opens") notes.push("Recorded opens may reflect Apple Mail Privacy Protection or other automatic loading, not human engagement.");
    if (experimentMetric.value === "clicks") notes.push("Automated link scanners may inflate unique click counts. Use comparable bot filtering.");
    if (notes.length) {
      experimentWarning.textContent = notes.join(" ");
      experimentWarning.hidden = false;
    }
  } catch {
    experimentStatus.textContent = "Recipients must be positive whole numbers, with outcomes between zero and recipients.";
  }
});

const journeySteps = document.getElementById("journey-steps");
const journeyTemplate = document.getElementById("journey-step-template");
const journeyStatus = document.getElementById("journey-status");
const journeyResults = document.getElementById("journey-results");
const journeyAdd = document.getElementById("journey-add");
const journeyConsistency = document.getElementById("journey-consistency");
function resetJourney(message = "No journey review yet.") {
  journeyStatus.textContent = message;
  journeyResults.replaceChildren();
  journeyResults.hidden = true;
}
function renumberJourney() {
  const fields = [...journeySteps.children];
  fields.forEach((field, index) => {
    field.querySelector("legend").textContent = `Step ${index + 1}`;
    const remove = field.querySelector(".journey-remove");
    remove.disabled = fields.length <= 2;
    remove.setAttribute("aria-label", `Remove step ${index + 1}`);
  });
  journeyAdd.disabled = fields.length >= 8;
}
function addJourneyStep() {
  if (journeySteps.children.length >= 8) return;
  journeySteps.append(journeyTemplate.content.cloneNode(true));
  const field = journeySteps.lastElementChild;
  field.querySelector(".journey-remove").addEventListener("click", () => {
    if (journeySteps.children.length <= 2) return;
    field.remove();
    renumberJourney();
    resetJourney("Steps changed. Review again.");
  });
  renumberJourney();
}
journeySteps.addEventListener("input", () => resetJourney("Steps changed. Review again."));
journeyConsistency.addEventListener("change", () => resetJourney("Offer setting changed. Review again."));
journeyAdd.addEventListener("click", () => {
  addJourneyStep();
  resetJourney("Steps changed. Review again.");
  journeySteps.lastElementChild.querySelector(".journey-subject").focus();
});
document.getElementById("journey-clear").addEventListener("click", () => {
  journeySteps.replaceChildren();
  addJourneyStep();
  addJourneyStep();
  journeyConsistency.checked = true;
  resetJourney();
});
document.getElementById("journey-run").addEventListener("click", () => {
  resetJourney();
  const steps = [...journeySteps.children].map((field, index) => ({
    file: `Step ${index + 1}`,
    subject: field.querySelector(".journey-subject").value.trim(),
    offer: field.querySelector(".journey-offer").value.trim(),
    links: field.querySelector(".journey-links").value.split(/\r?\n/).map((link) => link.trim()).filter(Boolean),
    html: field.querySelector(".journey-html").value,
  }));
  if (steps.some((step) => !step.html.trim())) {
    journeyStatus.textContent = "Paste HTML for every step first.";
    return;
  }
  if (steps.some((step) => step.html.length > 60000 || step.subject.length > 300 || step.offer.length > 200 || step.links.length > 10 || step.links.join("\n").length > 5000)) {
    journeyStatus.textContent = "Limit: 60,000 HTML characters, 300 subject characters, 200 offer characters and 10 planned links (5,000 characters) per step.";
    return;
  }
  try {
    const report = checkJourney(steps, { consistentOffers: journeyConsistency.checked });
    journeyStatus.textContent = report.length
      ? `${report.length} review item(s) across ${steps.length} steps. Check whether differences are intentional.`
      : `No discrepancies in these static checks across ${steps.length} steps.`;
    journeyResults.replaceChildren(...report.slice(0, 100).map((finding) => {
      const li = document.createElement("li");
      li.textContent = `${finding.file}: ${finding.message}`;
      return li;
    }));
    if (report.length > 100) {
      const li = document.createElement("li");
      li.textContent = "Showing the first 100 items. Narrow the review to investigate the rest.";
      journeyResults.append(li);
    }
    journeyResults.hidden = !report.length;
  } catch {
    journeyStatus.textContent = "Could not review these steps. Try smaller HTML.";
  }
});
addJourneyStep();
addJourneyStep();

const audienceLists = ["audience-target", "audience-excluded", "audience-secondary"].map((id) => document.getElementById(id));
const overlapStatus = document.getElementById("audience-overlap-status");
const overlapResults = document.getElementById("audience-overlap-results");
function resetOverlap(message = "No audience comparison yet.") {
  overlapStatus.textContent = message;
  overlapResults.replaceChildren();
  overlapResults.hidden = true;
}
for (const field of audienceLists) field.addEventListener("input", () => resetOverlap("Lists changed. Check again."));
document.getElementById("audience-overlap-clear").addEventListener("click", () => {
  for (const field of audienceLists) field.value = "";
  resetOverlap();
});
document.getElementById("audience-overlap").addEventListener("click", () => {
  resetOverlap();
  try {
    const report = compareAudienceLists(...audienceLists.map((field) => field.value));
    if (!report.uniqueTarget) { overlapStatus.textContent = "Enter at least one target ID."; return; }
    const metrics = [
      ["Target rows", report.targetRows], ["Unique targets", report.uniqueTarget], ["Duplicate target entries", report.duplicateTarget],
      ["Unique excluded IDs", report.uniqueExcluded], ["Duplicate excluded entries", report.duplicateExcluded], ["Excluded targets", report.excludedFromTarget],
      ["Targets after exclusions", report.remainingTarget], ["Unique second audience IDs", report.uniqueSecondary], ["Duplicate second-audience entries", report.duplicateSecondary],
      ["Target / second audience overlap", report.overlappingSecondary], ["Overlap after exclusions", report.eligibleOverlap],
    ];
    for (const [label,value] of metrics) {
      const box = document.createElement("div");
      const term = document.createElement("dt");
      term.textContent = label;
      const count = document.createElement("dd");
      count.textContent = String(value);
      box.append(term, count);
      overlapResults.append(box);
    }
    overlapResults.hidden = false;
    overlapStatus.textContent = report.excludedFromTarget ? "Excluded IDs overlap the target audience. Review before sending." : "No exact excluded ID matches in target list.";
  } catch { overlapStatus.textContent = "List limit: 20,000 entries and 500,000 characters each."; }
});

const audienceProfiles = document.getElementById("audience-profiles");
const impactStatus = document.getElementById("audience-impact-status");
const impactResults = document.getElementById("audience-impact-results");
const impactButton = document.getElementById("audience-impact");
let impactGeneration = 0;
let impactSnapshot = null;

function resetImpact(message = "No sample impact check yet.") {
  impactGeneration += 1;
  impactSnapshot = null;
  impactButton.disabled = false;
  impactStatus.textContent = message;
  impactResults.replaceChildren();
  impactResults.hidden = true;
}
function resetAudienceImpactIfChanged() {
  if (impactSnapshot && (impactSnapshot.source !== source.value || impactSnapshot.profiles !== audienceProfiles.value)) resetImpact("Source or profiles changed. Check again.");
}
audienceProfiles.addEventListener("input", resetAudienceImpactIfChanged);
document.getElementById("audience-impact-clear").addEventListener("click", () => {
  audienceProfiles.value = "";
  resetImpact();
});
impactButton.addEventListener("click", async () => {
  resetImpact();
  const original = source.value;
  const profiles = audienceProfiles.value;
  if (!original.trim() || !profiles.trim()) {
    impactStatus.textContent = "Enter email source and synthetic profiles first.";
    return;
  }
  if (original.length > 60000 || profiles.length > 15000 || scanTemplates(original).tokens.length > 100) {
    impactStatus.textContent = "Limit: 60,000 source characters, 15,000 profile characters and 100 tokens.";
    return;
  }
  let rows;
  try { rows = parseAudience(profiles, "synthetic.csv"); }
  catch { impactStatus.textContent = "Invalid profile CSV or JSON. Use a header row or an array of scalar objects."; return; }
  if (!rows.length || rows.length > 20) {
    impactStatus.textContent = "Enter 1 to 20 synthetic profile rows.";
    return;
  }
  const generation = impactGeneration;
  impactSnapshot = { source: original, profiles };
  impactButton.disabled = true;
  impactStatus.textContent = "Checking synthetic rows locally…";
  try {
    await new Promise((resolve) => setTimeout(resolve, 0));
    const report = await measureAudienceImpact(original, rows);
    if (generation !== impactGeneration) return;
    impactStatus.textContent = report.issues.length
      ? `${report.issues.length} rule group(s) across ${report.recipients} synthetic profiles.`
      : `No findings in ${report.recipients} synthetic profiles using these static checks.`;
    impactResults.replaceChildren(...report.issues.map((issue) => {
      const item = document.createElement("li");
      const label = document.createElement("strong");
      label.textContent = `${issue.affected}/${report.recipients} profiles · `;
      item.append(label, document.createTextNode(`${issue.ruleId}: ${issue.message}`));
      return item;
    }));
    impactResults.hidden = !report.issues.length;
  } catch {
    if (generation === impactGeneration) impactStatus.textContent = "Could not check the synthetic profiles. Try a smaller input.";
  } finally {
    if (generation === impactGeneration) impactButton.disabled = false;
  }
});

async function run() {
  invalidateScan();
  const generation = scanGeneration;
  const html = source.value;
  if (!html.trim()) {
    scanStatus("Paste or choose an HTML email first", "error");
    showTab("source");
    showEditor();
    return;
  }
  const options = { file: fileName, scenarios: scenarioEnabled.checked, preset: campaignPreset.value, esp: campaignEsp.value, compat: campaignCompat.value, clients: selectedClients() };
  if (campaignText.value.length) options.text = campaignText.value;
  let tokenScan = null;
  if (options.scenarios) {
    if (html.length > 250000) {
      scanStatus("Synthetic checks limit: 250,000 source characters. Turn off personalization tests to check this email.", "error");
      return;
    }
    tokenScan = scanTemplates(html);
    if (tokenScan.tokens.length > 250) {
      scanStatus("Synthetic checks limit: 250 template tokens. Turn off personalization tests to check this email.", "error");
      return;
    }
  }
  if (subject.value.trim()) options.subject = subject.value.trim();
  if (preheader.value.trim()) options.preheader = preheader.value.trim();
  const brief = campaignBrief();
  if (brief) options.brief = brief;
  const policy = teamPolicy();
  if (policy) options.policy = policy;
  const button = document.getElementById("run");
  button.disabled = true;
  button.textContent = "Checking…";
  scanStatus("Checking email locally…");
  try {
    const result = await checkHtml(html, options);
    if (generation !== scanGeneration) return;
    lastHtml = html;
    lastResult = result;
    lastInventory = collectInventory(html, { subject: options.subject, preheader: options.preheader });
    renderSource(html);
    renderReport(result);
    manualReview.hidden = false;
    renderInventory(lastInventory, result);
    previewTokenScan = tokenScan?.tokens.some(isPersonalizationField) ? tokenScan : null;
    previewProfile.disabled = !previewTokenScan;
    preview.srcdoc = previewDocument(html);
    pendingFix = applySafeFixes(html);
    setExportsEnabled(true);
    persist();
    scanStatus("Check complete", "complete");
    showTab("report");
    const panel = document.getElementById("report-panel");
    panel.focus({ preventScroll: true });
    if (window.matchMedia("(max-width: 900px)").matches) panel.scrollIntoView({ block: "start" });
  } catch {
    if (generation !== scanGeneration) return;
    invalidateScan();
    scanStatus("Could not check email. Please try again.", "error");
  } finally {
    if (generation === scanGeneration) {
      button.disabled = false;
      button.textContent = "Check email";
    }
  }
}

function exportPayload() {
  if (!lastResult) return null;
  const scored = scoreFindings(lastResult.findings, catalog);
  const rows = checklistRows(lastResult);
  return {
    fileName,
    date: new Date().toISOString().slice(0, 10),
    version: MAIL_GAUGE_VERSION,
    score: scored.score,
    grade: scored.grade,
    categories: scored.categories,
    passed: rows.filter((row) => row.status === "passed").length,
    issues: rows.filter((row) => row.status === "failed" && row.severity !== "info").length,
    skipped: rows.filter((row) => row.status === "skipped").length,
    topFixes: scored.impacts.slice(0, 5).map((impact) => ({
      ruleId: impact.ruleId,
      fix: impact.fix,
      points: pointsRecovered(lastResult.findings, catalog, impact.ruleId),
    })),
    rules: groupedRules(lastResult.findings).map((rule) => ({
      ruleId: rule.ruleId,
      severity: rule.severity,
      why: catalog.get(rule.ruleId)?.rationale ?? "",
      limitations: catalog.get(rule.ruleId)?.limitations ?? "",
      fix: rule.findings[0]?.fix ?? "",
      occurrences: rule.findings.map((finding) => ({ line: finding.line, snippet: finding.snippet ?? "", message: finding.message, fix: finding.fix, clients: finding.clients, scenario: finding.scenario })),
    })),
    passedChecks: rows.filter((row) => row.status === "passed").map((row) => row.id),
    inventory: lastInventory,
    result: lastResult,
    coverageRows: coverageRows(lastResult),
    compatibilityScope: `Targets: ${lastResult.coverage.clients.map((id) => clientLabels.get(id) ?? id).join(", ") || "None"}; ${campaignCompat.selectedOptions[0].textContent}; bundled Can I email data: ${snapshotDate}. Unknown support is not verified; other client safeguards are independent.`,
  };
}

function styledReport(p) {
  const e = escapeHtml;
  const sorted = [...p.rules].sort((a,b) => ["error","warning","info"].indexOf(a.severity)-["error","warning","info"].indexOf(b.severity));
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PreMailCheck QA report</title><style>
  *{box-sizing:border-box}body{font:15px/1.6 Geist, "Segoe UI", system-ui, sans-serif;color:#111827;background:#FAF9F6;margin:0}main{max-width:1000px;margin:auto;padding:24px}header,section,article{background:white;border:1px solid #E5E5E0;border-radius:10px;padding:20px;margin-bottom:16px}header{border-top:6px solid #059669}h1,h2,h3,p{margin:0 0 12px}small{color:#57534E}.metrics{display:flex;flex-wrap:wrap;gap:24px}.metrics strong{display:block;font-size:28px}.error{border-left:5px solid #B91C1C}.warning{border-left:5px solid #92400E}.info{border-left:5px solid #57534E}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#FAF9F6;padding:12px}table{border-collapse:collapse;width:100%;table-layout:fixed}td,th{padding:8px;border-bottom:1px solid #E5E5E0;overflow-wrap:anywhere;text-align:left}progress{width:100%;accent-color:#059669} @media print{body{background:white}main{padding:0}article{break-inside:avoid}header,section,article{box-shadow:none}}
  </style><main><header><small>PREMAILCHECK / EMAIL PREFLIGHT</small><h1>${p.shareSafe ? "Share-safe email quality summary" : "Email quality report"}</h1><p>${e(p.fileName)} · ${e(p.date)} · v${e(p.version)}</p><div class="metrics"><div><strong>${e(String(p.score))}/100</strong>Score · ${e(p.grade)}</div><div><strong>${p.passed}</strong>Passed checks</div><div><strong>${p.issues}</strong>Failed checks</div><div><strong>${p.skipped}</strong>Skipped checks</div></div><p>Static analysis is not proof of inbox placement, actual email-client rendering, or legal compliance.</p>${p.compatibilityScope ? `<p>Compatibility: ${e(p.compatibilityScope)}</p>` : "<p>Target-client scope omitted in this summary.</p>"}${p.shareSafe ? `<p>${p.blocking ? "Blocking findings detected." : "No blocking findings detected."} Source-derived details omitted. Review before sharing. ${p.inventoryCounts ? `Inventory: ${p.inventoryCounts.links} links, ${p.inventoryCounts.images} images.` : ""} ${p.omittedRules ? `${p.omittedRules} unrecognized rule groups omitted.` : ""}</p>` : "<p>Detailed report may contain sensitive campaign data. Review before sharing.</p>"}</header>
  ${p.coverageRows ? `<section><h2>Evidence and coverage</h2><p>Passed means a rule ran and no issue was reported, not certification.</p><table><tbody>${p.coverageRows.map(([name,value]) => `<tr><th scope="row">${e(name)}</th><td>${e(value)}</td></tr>`).join("")}</tbody></table><h3>Not covered</h3><ul>${(p.result.coverage.notCovered ?? []).map(item=>`<li>${e(item)}</li>`).join("")}</ul></section>` : ""}
  <section><h2>Category breakdown</h2>${p.categories.map(c=>`<p>${e(String(c.category))}: ${e(String(c.score))}/100 <progress max="100" value="${Number(c.score)}"></progress></p>`).join("")}</section>
  <section><h2>Recommended priorities</h2>${p.topFixes.length?p.topFixes.map(f=>`<p><strong>${e(f.ruleId)}</strong> — ${e(f.fix || "Review the finding below.")} (potential score recovery: ${f.points})</p>`).join(""):"<p>No scored fixes identified.</p>"}</section>
  <h2>Detailed findings</h2>${sorted.map(r=>`<article class="${e(r.severity)}"><small>${e(r.severity.toUpperCase())}</small><h3>${e(r.ruleId)}</h3><p>${e(r.why)}</p><p><strong>Recommended fix:</strong> ${e(r.fix || "Review the affected markup and rule documentation.")}</p>${r.limitations ? `<p><strong>Limitation:</strong> ${e(r.limitations)}</p>` : ""}${r.occurrences.map(o=>`<p>Line ${e(String(o.line))}: ${e(o.message)}</p>${o.clients?.length ? `<p>Target clients: ${e(o.clients.join(", "))}</p>` : ""}${o.scenario ? `<p>Synthetic scenario: ${e(o.scenario)}</p>` : ""}${o.fix && o.fix !== r.fix ? `<p>Fix: ${e(o.fix)}</p>` : ""}${o.snippet?`<pre>${e(o.snippet)}</pre>`:""}`).join("")}</article>`).join("") || "<p>No findings.</p>"}
  <section><h2>Passed checks</h2><p>${p.passedChecks.map(e).join(", ") || "None"}</p><h2>Skipped checks</h2>${(p.result.coverage.rulesSkipped || []).map(r=>`<p>${e(r.id)} — ${e(r.reason)}</p>`).join("")}</section>${inventoryHtml(p.inventory)}</main></html>`;
}

function inventoryHtml(inventory) {
  if (!inventory) return "";
  const rows = inventory.links
    .map((link) => `<tr><td>${link.line}</td><td>${escapeHtml(link.text)}</td><td>${escapeHtml(link.url)}</td><td>${escapeHtml(link.type)}</td><td>${link.passed ? "pass" : escapeHtml(link.issues.map((issue) => issue.message).join("; "))}</td></tr>`)
    .join("");
  return `<section><h2>Inventory</h2><p>${inventory.links.length} links, ${inventory.images.length} images, ${inventory.content.wordCount} words.</p><table><thead><tr><th>Line</th><th>Text</th><th>URL</th><th>Type</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table></section>`;
}

function statusCell(passed, issues) {
  if (passed) return `<span class="icon-pass" aria-label="Passed">✓</span>`;
  return issues
    .map((issue) => `<button class="finding-jump" type="button" data-rule="${escapeHtml(issue.ruleId)}">${escapeHtml(issue.message)}</button>`)
    .join(" ");
}

function renderInventory(inventory, result) {
  const host = document.getElementById("inventory");
  const linkRows = inventory.links
    .map(
      (link) => `<tr>
        <td>${link.line}</td>
        <td>${escapeHtml(link.text)}</td>
        <td>${escapeHtml(link.url)}</td>
        <td>${escapeHtml(link.domain)}</td>
        <td>${escapeHtml(link.scheme)}${link.scheme === "http" ? " !" : ""}</td>
        <td>${escapeHtml(link.type)}</td>
        <td>${escapeHtml(link.target)}</td>
        <td>${statusCell(link.passed, link.issues)}</td>
      </tr>`,
    )
    .join("");
  const utmRows = inventory.utm.rows
    .map(
      (row) => `<tr>
        <td>${row.line}</td>
        <td>${escapeHtml(row.values.utm_source ?? "")}</td>
        <td>${escapeHtml(row.values.utm_medium ?? "")}</td>
        <td>${escapeHtml(row.values.utm_campaign ?? "")}</td>
        <td>${escapeHtml(row.values.utm_content ?? "")}</td>
        <td>${escapeHtml(row.values.utm_term ?? "")}</td>
        <td>${statusCell(row.issues.length === 0, row.issues)}</td>
      </tr>`,
    )
    .join("");
  const imageRows = inventory.images
    .map(
      (image) => `<tr>
        <td>${image.line}</td>
        <td>${escapeHtml(image.src)}</td>
        <td>${escapeHtml(image.altState)}${image.alt ? `: ${escapeHtml(image.alt)}` : ""}</td>
        <td>${escapeHtml(image.width)}×${escapeHtml(image.height)}</td>
        <td>${escapeHtml(image.display)}</td>
        <td>${escapeHtml(image.fileType)}</td>
        <td>${image.trackingPixel ? "tracking pixel" : ""}</td>
        <td>${statusCell(image.passed, image.issues)}</td>
      </tr>`,
    )
    .join("");
  const content = inventory.content;
  host.innerHTML = `
    <p class="muted">Live HTTP checks are not run here. Use the CLI with <code>--live</code> when you want network status. Browser fetch cannot read cross-origin status reliably.</p>
    <h3>Links</h3>
    <table><thead><tr><th>Line</th><th>Text</th><th>URL</th><th>Domain</th><th>Scheme</th><th>Type</th><th>Target</th><th>Status</th></tr></thead><tbody>${linkRows}</tbody></table>
    <h3>UTM audit</h3>
    <p>Required: ${escapeHtml(inventory.utm.required.join(", "))}. Unique campaigns: ${escapeHtml((inventory.utm.unique.utm_campaign ?? []).join(", ") || "none")}.</p>
    ${inventory.utm.issues.map((issue) => `<p>${statusCell(false, [issue])}</p>`).join("")}
    <table><thead><tr><th>Line</th><th>Source</th><th>Medium</th><th>Campaign</th><th>Content</th><th>Term</th><th>Status</th></tr></thead><tbody>${utmRows}</tbody></table>
    <h3>Images</h3>
    <p>${inventory.images.filter((image) => image.trackingPixel).length} tracking pixel${inventory.images.filter((image) => image.trackingPixel).length === 1 ? "" : "s"}.</p>
    <table><thead><tr><th>Line</th><th>Src</th><th>Alt</th><th>Size</th><th>Display</th><th>Type</th><th>Pixel</th><th>Status</th></tr></thead><tbody>${imageRows}</tbody></table>
    <h3>Content summary</h3>
    <ul>
      <li>Subject: ${escapeHtml(content.subject || "not supplied")}</li>
      <li>Preheader: ${escapeHtml(content.preheader || content.detectedPreheader || "not found")}</li>
      <li>Words: ${content.wordCount}. Links/text: ${content.linksTextRatio}. Images/text: ${content.imagesTextRatio}.</li>
      <li>Size: ${content.sizeKb} KB. Gmail clipping: ${escapeHtml(content.gmailClipping)}.</li>
      <li>Footer: address ${content.footer.address ? "yes" : "no"}, unsubscribe ${content.footer.unsubscribe ? "yes" : "no"}, preferences ${content.footer.preferences ? "yes" : "no"}.</li>
    </ul>
    <p>Headings: ${content.headings.map((heading) => escapeHtml(`${heading.level} ${heading.text}`)).join("; ") || "none"}</p>
    <p>CTAs: ${content.ctas.map((cta) => escapeHtml(`${cta.text} → ${cta.url}`)).join("; ") || "none"}</p>
    <p>Merge tags: ${content.mergeTags.map((tag) => escapeHtml(`${tag.platform} ${tag.tag}`)).join("; ") || "none"}</p>
    <p>Marketo regions: ${content.marketoRegions.map((region) => escapeHtml(`${region.kind}#${region.id}`)).join(", ") || "none"}</p>
    <p>Fonts: ${content.fonts.map((font) => escapeHtml(font)).join("; ") || "none"}</p>
    <p>Colours: ${content.colours.map((colour) => `<span class="swatch" style="background:${escapeHtml(colour)}"></span>${escapeHtml(colour)}`).join(" ") || "none"}</p>
  `;
  host.querySelectorAll(".finding-jump").forEach((button) => {
    button.addEventListener("click", () => {
      showTab("report");
      const card = document.querySelector(`[data-rule="${button.getAttribute("data-rule")}"]`);
      card?.scrollIntoView({ block: "center" });
      if (card instanceof HTMLElement) card.focus();
    });
  });
  void result;
}

document.getElementById("run").addEventListener("click", () => {
  void run();
});
document.getElementById("choose-file").addEventListener("click", () => document.getElementById("file").click());
document.getElementById("edit-source").addEventListener("click", showEditor);
document.getElementById("toggle-source").addEventListener("click", () => {
  const expanded = editor.classList.toggle("expanded");
  document.getElementById("toggle-source").setAttribute("aria-expanded", expanded ? "true" : "false");
  document.getElementById("toggle-source").textContent = expanded ? "Collapse source" : "Expand source";
});
document.getElementById("file").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  fileName = file.name;
  source.value = await file.text();
  campaignText.value = "";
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
  campaignText.value = "";
  showEditor();
  await run();
});

for (const tab of ["report", "preview", "source", "inventory"]) {
  document.getElementById(`tab-${tab}`).addEventListener("click", () => showTab(tab));
}
const tabs = document.querySelector(".tabs");
const smallScreen = window.matchMedia("(max-width: 900px)");
function updateTabOrientation() {
  tabs.setAttribute("aria-orientation", smallScreen.matches ? "horizontal" : "vertical");
}
smallScreen.addEventListener("change", updateTabOrientation);
updateTabOrientation();
tabs.addEventListener("keydown", (event) => {
  const names = ["source", "report", "preview", "inventory"];
  const vertical = tabs.getAttribute("aria-orientation") === "vertical";
  const forward = vertical ? "ArrowDown" : "ArrowRight";
  const backward = vertical ? "ArrowUp" : "ArrowLeft";
  if (![forward, backward, "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  const current = names.findIndex((name) => document.getElementById(`tab-${name}`).getAttribute("aria-selected") === "true");
  const next = event.key === "Home" ? 0 : event.key === "End" ? names.length - 1 : event.key === forward ? (current + 1) % names.length : (current + names.length - 1) % names.length;
  showTab(names[next]);
  document.getElementById(`tab-${names[next]}`).focus();
});
document.getElementById("toggle-nav").addEventListener("click", () => {
  const button = document.getElementById("toggle-nav");
  const expanded = button.getAttribute("aria-expanded") === "true";
  button.setAttribute("aria-expanded", String(!expanded));
  button.textContent = expanded ? "Show navigation" : "Hide navigation";
  document.getElementById("workspace-nav").hidden = expanded;
  document.querySelector(".app-shell").classList.toggle("nav-collapsed", expanded);
});

document.getElementById("report").addEventListener("click", async (event) => {
  const jump = event.target.closest(".line-jump");
  if (jump) {
    showTab("source");
    renderSource(lastHtml, Number(jump.dataset.line));
    return;
  }
  const copy = event.target.closest(".copy-fix");
  if (!copy) return;
  const value = copy.getAttribute("data-copy") ?? "";
  try {
    await navigator.clipboard.writeText(value);
    copy.textContent = "Copied";
  } catch {
    copy.textContent = "Copy failed";
  }
});

scenarioEnabled.addEventListener("change", invalidateScan);
previewProfile.addEventListener("change", () => {
  if (lastHtml) preview.srcdoc = previewDocument(lastHtml);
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
  const dark = document.documentElement.dataset.theme === "dark" || (!document.documentElement.dataset.theme && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const next = dark ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  document.getElementById("theme").setAttribute("aria-pressed", next === "dark" ? "true" : "false");
  document.getElementById("theme").textContent = next === "dark" ? "Light mode" : "Dark mode";
});

shareSummary.addEventListener("change", () => {
  document.getElementById("export-privacy-note").textContent = shareSummary.checked
    ? "Omits source text, filenames, URLs and campaign values. Review every report before sharing."
    : "Detailed exports include source-derived content, links and campaign data. Share only with authorized recipients.";
});

function reportExport(format) {
  const payload = exportPayload();
  if (!payload) return;
  const safe = shareSummary.checked;
  const summary = safe ? buildShareSummary(payload, catalog) : null;
  const report = summary ? shareSummaryForReport(summary) : payload;
  const base = safe ? "premailcheck-summary" : "mail-gauge-report";
  if (format === "json") {
    const data = summary ?? { ...payload.result, score: payload.score, grade: payload.grade, inventory: payload.inventory };
    download(`${base}.json`, new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  } else if (format === "html") {
    download(`${base}.html`, new Blob([styledReport(report)], { type: "text/html" }));
  } else {
    download(`${base}.pdf`, buildPdf(report));
  }
}

document.getElementById("export-json").addEventListener("click", () => reportExport("json"));
document.getElementById("export-html").addEventListener("click", () => reportExport("html"));
document.getElementById("export-pdf").addEventListener("click", () => reportExport("pdf"));

document.getElementById("download-fixed").addEventListener("click", () => {
  if (!pendingFix) return;
  const box = document.getElementById("fix-preview");
  box.hidden = false;
  box.classList.remove("hidden");
  if (!pendingFix.changes.length) {
    box.innerHTML = "<p>No safe automatic fixes apply to this HTML.</p>";
    return;
  }
  if (box.dataset.confirmed === "yes") {
    download(fileName.replace(/\.html?$/i, "") + ".fixed.html", new Blob([pendingFix.html], { type: "text/html" }));
    box.dataset.confirmed = "";
    return;
  }
  box.innerHTML = `<p>These safe fixes will be applied:</p><ul>${pendingFix.changes.map((change) => `<li>${escapeHtml(change)}</li>`).join("")}</ul><button id="confirm-fix" type="button">Download fixed HTML</button>`;
  document.getElementById("confirm-fix").addEventListener("click", () => {
    box.dataset.confirmed = "yes";
    download(fileName.replace(/\.html?$/i, "") + ".fixed.html", new Blob([pendingFix.html], { type: "text/html" }));
  });
});

remember.addEventListener("change", persist);
for (const field of [source, subject, preheader]) {
  field.addEventListener("input", () => { invalidateScan(); persist(); });
}

for (const field of [campaignPreset, campaignEsp, campaignCompat]) field.addEventListener("change", invalidateScan);
campaignText.addEventListener("input", invalidateScan);
clientOptions.addEventListener("change", () => {
  updateClientCount();
  invalidateScan();
});
document.getElementById("client-reset").addEventListener("click", () => {
  for (const input of clientOptions.querySelectorAll("input")) input.checked = input.defaultChecked;
  updateClientCount();
  invalidateScan();
});

function renderInbox() {
  const sender = document.getElementById("inbox-sender").value;
  const result = previewInbox({ sender, subject: subject.value, preheader: preheader.value });
  document.getElementById("inbox-from-preview").textContent = result.sender || "(No sender)";
  document.getElementById("inbox-subject-preview").textContent = result.subject || "(No subject)";
  document.getElementById("inbox-preheader-preview").textContent = result.preheader || "(No preheader)";
  document.getElementById("inbox-subject-count").textContent = `${subject.value.length} characters`;
  document.getElementById("inbox-preheader-count").textContent = `${preheader.value.length} characters`;
  const warnings = document.getElementById("inbox-warnings");
  warnings.replaceChildren(...result.truncated.map((message) => {
    const item = document.createElement("li");
    item.textContent = message;
    return item;
  }));
  warnings.hidden = !result.truncated.length;
}

for (const field of [subject, preheader, document.getElementById("inbox-sender")]) {
  field.addEventListener("input", renderInbox);
}

async function loadSamples() {
  const response = await fetch("./samples/index.json");
  const samples = await response.json();
  const host = document.getElementById("samples");
  host.innerHTML = `<details><summary>Try a sample (optional)</summary><div class="samples">${samples.map((sample) => `<button type="button" data-sample="${escapeHtml(sample.file)}">${escapeHtml(sample.label)}</button>`).join("")}</div></details>`;
  host.addEventListener("click", async (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const sample = samples.find((item) => item.file === button.dataset.sample);
    if (!sample) return;
    const html = await fetch(`./samples/${sample.file}`).then((item) => item.text());
    fileName = sample.file;
    source.value = html;
    campaignText.value = "";
    subject.value = sample.subject ?? "";
    preheader.value = sample.preheader ?? "";
    renderInbox();
    showEditor();
    await run();
  });
}

function restore() {
  remember.checked = false;
  const raw = localStorage.getItem(STORE_KEY);
  if (!raw) return;
  try {
    const saved = JSON.parse(raw);
    remember.checked = true;
    source.value = saved.html ?? "";
    subject.value = saved.subject ?? "";
    preheader.value = saved.preheader ?? "";
    fileName = saved.fileName ?? "playground.html";
  } catch {
    localStorage.removeItem(STORE_KEY);
  }
}

if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
  document.getElementById("theme").setAttribute("aria-pressed", "true");
  document.getElementById("theme").textContent = "Light mode";
}
showTab("source");
restore();
renderInbox();
void loadSamples();
if (location.hash) navigateReview(location.hash);
