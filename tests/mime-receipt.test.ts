import { describe, expect, it } from "vitest";
import { parseEml } from "../src/parse/eml.js";

describe("received MIME decoding", () => {
  it("decodes UTF-8 octets across soft breaks and supports declared charsets", () => {
    const message = (charset: string, text: string) =>
      `Content-Type: text/html; charset=${charset}\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n${text}`;
    expect(parseEml(message("UTF-8", "caf=C3=\r\n=A9 =F0=9F=8C=B1")).html).toBe("café 🌱");
    expect(parseEml(message("iso-8859-1", "caf=E9")).html).toBe("café");
  });

  it("ignores preambles, lookalike delimiters, attachments and epilogues", () => {
    const raw = [
      "Content-Type: multipart/mixed; boundary=note", "", "Preamble",
      "--note", "Content-Type: text/html", "Content-Disposition: attachment", "", "<html>Attachment</html>",
      "--note", "Content-Type: text/html", "", "<p>Note --note</p>", "--note-more",
      "--note--", "Content-Type: text/plain", "", "Epilogue",
    ].join("\r\n");
    const result = parseEml(raw);
    expect(result.html).toBe("<p>Note --note</p>\r\n--note-more");
    expect(result.text).toBeUndefined();
    expect(parseEml(raw.replace("Content-Type: text/html\r\n\r\n", "Content-Type: text/plain\r\n\r\n")).html).toBeUndefined();
  });

  it("bounds nesting and total entity processing", () => {
    let raw = "Content-Type: text/plain\n\nNote";
    for (let n = 0; n < 26; n++) raw = `Content-Type: multipart/mixed; boundary=b${n}\n\n--b${n}\n${raw}\n--b${n}--`;
    expect(() => parseEml(raw)).toThrow(/nesting/);
    expect(() => parseEml("Content-Type: multipart/mixed; boundary=x\n\n" + "--x\nContent-Type: text/plain\n\nNote\n".repeat(520))).toThrow(/part limit/);
  });
});
