import { describe, expect, it } from "vitest";
import { compareApprovedVersion } from "../src/baseline/compare.js";

describe("approved version comparison", () => {
  it("recognizes identical content and attribute formatting differences", () => {
    const approved = '<p title="Welcome" lang="en">Hi</p>';
    expect(compareApprovedVersion(approved,approved)).toMatchObject({identical:true,differences:[]});
    expect(compareApprovedVersion(approved,"<p lang=en title=Welcome>Hi</p>")).toMatchObject({identical:false,differences:[]});
  });

  it("distinguishes real link/image/style/copy changes and detects duplicates", () => {
    const before = '<a href="https://example.test/a">Go</a><img src="one.png"><p style="color:red">Hi</p>';
    const after = '<a href="https://example.test/b">Go</a><img src="two.png"><p style="color:blue">Bye</p>';
    const result = compareApprovedVersion(before,after);
    expect(result.differences.map((item) => item.category)).toEqual(["copy","links","images","styles"]);
    expect(compareApprovedVersion(before,before + '<a href="https://example.test/a">Go</a>').differences).toContainEqual({category:"links",before:1,after:2});
    expect(JSON.stringify(result)).not.toContain("example.test");
  });

  it("detects structural changes and conditional comments separately", () => {
    expect(compareApprovedVersion('<table><tr><td>x</td></tr></table>','<div>x</div>').differences.map((item) => item.category)).toContain("structure");
    expect(compareApprovedVersion('<!--[if mso]>a<![endif]--><p>x</p>','<!--[if mso]>b<![endif]--><p>x</p>').differences.map((item) => item.category)).toEqual(["comments"]);
  });

  it("counts UTF-8 bytes and never treats data-href as a real destination", () => {
    const result = compareApprovedVersion('<p data-href="x">é</p>','<p data-href="y">é</p>');
    expect(result.beforeBytes).toBe(new TextEncoder().encode('<p data-href="x">é</p>').length);
    expect(result.differences.map((item) => item.category)).toEqual(["structure"]);
  });
});
