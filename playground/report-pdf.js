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
  for (const word of words) {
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
  const pages = [];
  let lines = [];
  const push = (text, size = 11) => {
    for (const line of wrap(text, size >= 16 ? 62 : 92)) {
      lines.push({ text: line, size });
    }
  };
  const gap = () => lines.push({ text: "", size: 8 });

  push("Mail Gauge", 20);
  push("Pre-send report", 13);
  gap();
  push(`File: ${report.fileName || "playground.html"}`);
  push(`Date: ${report.date}`);
  push(`Mail Gauge version: ${report.version}`);
  push(`Score: ${report.score}`);
  push(`${report.errors} errors, ${report.warnings} warnings, ${report.infos} info`);
  gap();

  if (!report.groups.length) {
    push("No findings.");
  }

  for (const group of report.groups) {
    push(group.label, 14);
    for (const finding of group.findings) {
      push(`${finding.severity.toUpperCase()}  ${finding.ruleId}  line ${finding.line}`);
      push(finding.message);
      if (finding.snippet) push(`Snippet: ${finding.snippet}`);
      if (finding.why) push(`Why it matters: ${finding.why}`);
      if (finding.fix) push(`How to fix: ${finding.fix}`);
      gap();
    }
  }

  const pageHeight = 792;
  const top = 748;
  const bottom = 48;
  let y = top;
  let current = [];
  const flush = () => {
    pages.push(current);
    current = [];
    y = top;
  };
  for (const line of lines) {
    const step = line.size + 4;
    if (y - step < bottom) flush();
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
    const commands = ["BT"];
    for (const line of page) {
      commands.push(`/F1 ${line.size} Tf`);
      commands.push(`1 0 0 1 48 ${line.y} Tm`);
      commands.push(`(${pdfEscape(line.text)}) Tj`);
    }
    commands.push("ET");
    const stream = commands.join("\n");
    const contentId = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    const pageId = add(
      `<< /Type /Page /Parent PAGES /MediaBox [0 0 612 ${pageHeight}] /Contents ${contentId} 0 R /Resources << /Font << /F1 ${fontId} 0 R >> >> >>`,
    );
    pageIds.push(pageId);
  }
  const pagesId = add(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`);
  const catalogId = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);

  const rendered = objects.map((body, index) => {
    const id = index + 1;
    const fixed = body.replace("/Parent PAGES", `/Parent ${pagesId} 0 R`);
    return `${id} 0 obj\n${fixed}\nendobj\n`;
  });

  let offset = 0;
  const header = "%PDF-1.4\n";
  offset = header.length;
  const offsets = [0];
  for (const object of rendered) {
    offsets.push(offset);
    offset += object.length;
  }
  const xrefStart = offset;
  const xref = [
    "xref",
    `0 ${rendered.length + 1}`,
    "0000000000 65535 f ",
    ...offsets.slice(1).map((value) => `${String(value).padStart(10, "0")} 00000 n `),
    "trailer",
    `<< /Size ${rendered.length + 1} /Root ${catalogId} 0 R >>`,
    "startxref",
    String(xrefStart),
    "%%EOF",
  ].join("\n");

  return new Blob([header, ...rendered, xref], { type: "application/pdf" });
}
