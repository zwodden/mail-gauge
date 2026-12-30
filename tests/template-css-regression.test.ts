import { describe, expect, it } from "vitest";
import { findingsFor, shell } from "./helpers.js";

describe("template delimiters in email CSS", () => {
  const css = "@media screen and (max-width:620px){.container{width:100%!important}}";

  it("does not treat compact media-query braces as merge syntax", async () => {
    expect(await findingsFor("template-unbalanced", shell("<p>Field notes</p>", css))).toEqual([]);
  });

  it("accepts a balanced Marketo token beside compact CSS", async () => {
    expect(await findingsFor("template-unbalanced", shell("<p>Hello {{lead.First Name:default=friend}}</p>", css))).toEqual([]);
  });

  it("still flags a broken merge token outside CSS", async () => {
    expect(await findingsFor("template-unbalanced", shell("<p>Hello {{lead.First Name</p>", css))).not.toEqual([]);
  });
});
