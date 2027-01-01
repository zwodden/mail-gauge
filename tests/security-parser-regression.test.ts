import { describe, expect, it } from "vitest";
import { scanTemplates } from "../src/templating/scan.js";
import { scanMso } from "../src/parse/mso.js";
import { readingOrder, imagesOffPreview } from "../src/preview/reading.js";
import { compareBaseline, createBaseline } from "../src/baseline/guard.js";
import { inspectMailbox } from "../src/received/mailbox.js";

describe("untrusted email parser regression", () => {
  it("keeps real tokens, raw offsets, line numbers and fallbacks", () => {
    const html = '<p>{{lead.First Name:default=Friend}}</p>\n{{ contact.firstname | default("friend") }} {{#if ok}}{{name}}{{/if}}<span class="eloquaemail">FirstName</span>';
    const tokens = scanTemplates(html).tokens;
    expect(tokens.some(t => t.esp === "marketo" && t.hasFallback)).toBe(true);
    expect(tokens.some(t => t.esp === "hubspot" && t.hasFallback && t.line === 2)).toBe(true);
    expect(tokens.some(t => t.esp === "handlebars")).toBe(true);
    expect(tokens.some(t => t.esp === "eloqua")).toBe(true);
    for (const t of tokens) expect(html.slice(t.start,t.end)).toBe(t.raw);
  });
  it("recovers after malformed delimiter input without repeated suffix scans", () => {
    const html = "{{ lead.".repeat(12000) + "{{lead.Name:default=Friend}}";
    expect(scanTemplates(html).tokens.map(t=>t.raw)).toEqual(["{{lead.Name:default=Friend}}"]);
    const result = scanMso("<!--[if ".repeat(12000) + "<!--[if mso]>One<![endif]-->");
    expect(result.blocks.map(b=>b.inner)).toEqual(["One"]);
  }, 3000);
  it("retains both conditional comment forms and offsets", () => {
    const html = "<!--[if mso]>A<![endif]--><!--[if !mso]><!-->B<!--<![endif]-->";
    const result = scanMso(html);
    expect(result.blocks.map(b=>[b.kind,b.inner])).toEqual([["mso","A"],["not-mso","B"]]);
    expect(result.unbalanced).toEqual([]);
  });
  it("excludes nested hidden content and decodes text without interpreting fake image tags", () => {
    expect(readingOrder('<div style="display:none"><p>hidden</p></div><p>Visible &amp; safe <img alt="Logo"></p><script>bad()</script>')).toEqual(["Visible & safe","Image: Logo"]);
    expect(imagesOffPreview('<script>const x = "<img alt=test>";</script><img alt="&lt;b&gt; &amp;">')).toBe('<script>const x = "<img alt=test>";</script>[image: &lt;b&gt; &amp;]');
  });
  it("normalizes comments without changing legitimate baseline comparison semantics", () => {
    const baseline=createBaseline("email.html","<p>Hello</p><!--one-->");
    expect(compareBaseline(baseline,"<p>Hello</p><!--two-->")).toEqual(["Content changed, but structure and links match the approved baseline."]);
  });
  it("rejects malformed and oversized message identity before contacting a provider", async () => {
    const fetchImpl=async()=>{throw new Error("unexpected network request");};
    for (const expectedMessageId of ["<a@b@c>", "<"+ "x".repeat(1500)+"@b>"]) {
      await expect(inspectMailbox({mailbox:"gmail",messageKey:"abc",expectedMessageId,accessToken:"synthetic",fetchImpl})).rejects.toThrow("exact expected");
    }
  });
});
