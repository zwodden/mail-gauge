import { describe, expect, it } from "vitest";
import { previewDocument } from "../src/preview/document.js";

describe("passive email preview", () => {
  it("places the policy before the message and keeps table layout and raster data", () => {
    const preview = previewDocument('<!-- <head> --><style>.note{color:red}</style><table width="500"><tr><td class="note">Note</td></tr></table><img src="data:image/png;base64,AA==">', "dark");
    expect(preview.indexOf("Content-Security-Policy")).toBeGreaterThan(0);
    expect(preview.indexOf("Content-Security-Policy")).toBeLessThan(preview.indexOf(".note"));
    expect(preview).toContain('width="500"');
    expect(preview).toContain("data:image/png");
    expect(preview).toContain("color-scheme:dark");
  });
  it("discards navigation, subdocuments, active content and remote fetch attributes", () => {
    const preview = previewDocument(`<base href="https://seed.example"><meta http-equiv="refresh" content="0">
      <form><a href="https://seed.example" ping="https://seed.example">Read</a></form>
      <img srcset="https://seed.example" onload="void 0"><svg><a href="https://seed.example"></a></svg>
      <iframe srcdoc="x"></iframe><script>void 0</script><link rel="preconnect" href="https://seed.example">`);
    expect(preview).not.toMatch(/seed\.example|onload=|<script|<iframe|<base|<form|<svg|refresh/i);
    expect(preview).toContain(">Read</a>");
  });
});
