// The built-in Helvetica font cannot render arbitrary Unicode. Preserve
// unsupported characters explicitly instead of silently replacing them with "?".
// Native-script printing is available through the UTF-8 HTML report.
function asciiEvidence(value) {
  return String(value).replace(/[^\x00-\x7F]/gu, (char) =>
    `[U+${char.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}]`
  );
}

function pdfEscape(value) {
  return String(value)
    .replace(/[^\x20-\x7E]/g, "?")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrap(text, width) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let current = "";
  for (const original of words) {
    if (original.length > width) {
      if (current) lines.push(current);
      current = "";
      // Never break an explicit Unicode code-point marker in the middle.
      const units = original.match(/\[U\+[0-9A-F]{4,6}\]|./g) ?? [];
      for (const unit of units) {
        if (current && current.length + unit.length > width) {
          lines.push(current);
          current = "";
        }
        current += unit;
      }
      if (current.length === width) { lines.push(current); current = ""; }
      continue;
    }
    const word = original;
    const next = current ? `${current} ${word}` : word;
    if (next.length > width && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

export function buildPdf(report) {
  const lines = [];
  const push = (text, size = 10) => {
    // Letter page, 46pt margins; use a conservative one-em maximum
    // per ASCII glyph in Helvetica, including a small safety margin.
    const width = Math.floor((612 - 2 * 46 - 4) / size);
    for (const line of wrap(asciiEvidence(text), width)) lines.push({ text: line, size });
  };
  const gap = () => lines.push({ text: "", size: 7 });

  push("PreMailCheck", 18);
  push("Every campaign deserves a preflight.", 10);
  push(report.shareSafe ? "Share-safe email quality summary" : "Pre-send summary", 12);
  if (report.shareSafe) {
    push(report.blocking ? "Blocking findings detected." : "No blocking findings detected.");
    push("Source-derived details omitted. Review before sharing.");
    if (report.inventoryCounts) push(`Inventory: ${report.inventoryCounts.links} links, ${report.inventoryCounts.images} images`);
  }
  gap();
  push(`File: ${report.fileName || "playground.html"}`);
  push(`Date: ${report.date}`);
  push(`Version: ${report.version}`);
  push("Static analysis is not proof of actual email-client rendering, inbox placement or legal compliance.");
  push("Non-ASCII characters are shown as Unicode code-point markers. For native script, export HTML and print to PDF.");
  if (report.compatibilityScope) push(`Compatibility: ${report.compatibilityScope}`);
  else if (report.shareSafe) push("Target-client scope omitted in this summary.");
  if (report.coverageRows) {
    push("Evidence and coverage", 13);
    for (const [name, value] of report.coverageRows) push(`${name}: ${value}`);
    for (const item of report.result?.coverage?.notCovered ?? []) push(`Not covered: ${item}`);
  }
  push(`Score: ${report.score}  Grade: ${report.grade || ""}`);
  push(`${report.passed ?? 0} passed, ${report.issues ?? 0} issues, ${report.skipped ?? 0} skipped`);
  for (const category of report.categories ?? []) {
    push(`${category.category}: ${category.score}`);
  }
  gap();
  push("Top fixes", 13);
  for (const fix of report.topFixes ?? []) {
    push(`${fix.ruleId}: ${fix.fix} (${fix.points} points)`);
  }

  gap();
  push("Findings", 13);
  for (const rule of report.rules ?? []) {
    push(`${rule.severity.toUpperCase()} ${rule.ruleId} (${rule.occurrences.length})`);
    if (rule.why) push(`Why: ${rule.why}`);
    if (rule.fix) push(`Fix: ${rule.fix}`);
    if (rule.limitations) push(`Limitation: ${rule.limitations}`);
    for (const occurrence of rule.occurrences.slice(0, 8)) {
      push(`  Line ${occurrence.line}: ${occurrence.message}`);
      if (occurrence.snippet) push(`  Source: ${occurrence.snippet}`);
      if (occurrence.clients?.length) push(`  Target clients: ${occurrence.clients.join(", ")}`);
      if (occurrence.scenario) push(`  Synthetic scenario: ${occurrence.scenario}`);
      if (occurrence.fix && occurrence.fix !== rule.fix) push(`  Fix: ${occurrence.fix}`);
    }
    if (rule.occurrences.length > 8) push(`  ${rule.occurrences.length - 8} more occurrences`);
    gap();
  }

  push("Passed checks", 13);
  push((report.passedChecks ?? []).join(", ") || "None");
  push("A passed check means no issue reported by a rule that ran; not certification.");
  gap();
  push("Skipped checks", 13);
  const skipped = report.result?.coverage?.rulesSkipped ?? [];
  if (!skipped.length) push("None listed");
  for (const { id, reason } of skipped) push(`${id}: ${reason}`);

  const inventory = report.inventory;
  if (inventory) {
    gap();
    push("Inventory", 13);
    push(`${inventory.links.length} links, ${inventory.images.length} images, ${inventory.content.wordCount} words, ${inventory.content.sizeKb} KB`);
    push(`Gmail clipping: ${inventory.content.gmailClipping}. Tracking pixels: ${inventory.images.filter((image) => image.trackingPixel).length}`);
    push(`UTM campaigns: ${(inventory.utm.unique.utm_campaign || []).join(", ") || "none"}`);
    for (const link of inventory.links.slice(0, 40)) {
      push(`L${link.line} ${link.type} ${link.passed ? "pass" : "issue"} ${link.url}`);
    }
    if (inventory.links.length > 40) push(`${inventory.links.length - 40} more links`);
  }

  const pages = [];
  let current = [];
  let y = 748;
  const flush = () => {
    pages.push(current);
    current = [];
    y = 748;
  };
  for (const line of lines) {
    const step = line.size + 3;
    if (y - step < 46) flush();
    current.push({ ...line, y });
    y -= step;
  }
  if (current.length) flush();

  const objects = [];
  const add = (body) => {
    objects.push(body);
    return objects.length;
  };
  const fontId = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const pageIds = [];
  for (const page of pages) {
    const commands = ["BT", "0.067 0.094 0.153 rg"];
    for (const line of page) {
      commands.push(`/F1 ${line.size} Tf`);
      commands.push(`1 0 0 1 46 ${line.y} Tm`);
      commands.push(`(${pdfEscape(line.text)}) Tj`);
    }
    commands.push("ET");
    const stream = commands.join("\n");
    const contentId = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    pageIds.push(
      add(`<< /Type /Page /Parent PAGES /MediaBox [0 0 612 792] /Contents ${contentId} 0 R /Resources << /Font << /F1 ${fontId} 0 R >> >> >>`),
    );
  }
  const pagesId = add(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`);
  const catalogId = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  const rendered = objects.map((body, index) => `${index + 1} 0 obj\n${body.replace("/Parent PAGES", `/Parent ${pagesId} 0 R`)}\nendobj\n`);
  let offset = "%PDF-1.4\n".length;
  const offsets = [0];
  for (const object of rendered) {
    offsets.push(offset);
    offset += object.length;
  }
  const xref = [
    "xref",
    `0 ${rendered.length + 1}`,
    "0000000000 65535 f ",
    ...offsets.slice(1).map((value) => `${String(value).padStart(10, "0")} 00000 n `),
    "trailer",
    `<< /Size ${rendered.length + 1} /Root ${catalogId} 0 R >>`,
    "startxref",
    String(offset),
    "%%EOF",
  ].join("\n");
  return new Blob(["%PDF-1.4\n", ...rendered, xref], { type: "application/pdf" });
}
