import { describe, expect, it } from "vitest";
import { collectInventory } from "../src/inventory/collect.js";

const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>October tasting notes</title></head>
<body style="margin:0;color:#1a1a1a;font-family:Arial,sans-serif;">
  <div class="preheader" style="display:none;">Your October tasting box ships Friday. See the roast notes.</div>
  <table role="presentation" class="mktoContainer" id="main">
    <tr class="mktoModule" id="hero">
      <td>
        <div class="mktoText" id="heroText">
          <h1>Hello {{lead.First Name:default=friend}}</h1>
          <p>Your October tasting box is reserved and ships Friday from the Portland roastery.</p>
        </div>
        <table role="presentation"><tr>
          <td style="background:#1f4d3a;padding:12px 20px;">
            <a href="https://harborpine.example/notes?utm_source=marketo&amp;utm_medium=email&amp;utm_campaign=october">Read the roast notes</a>
          </td>
        </tr></table>
        <p><a href="https://harborpine.example/notes?utm_source=marketo&amp;utm_medium=email&amp;utm_campaign=October">Same notes, mixed case</a></p>
        <p><a href="https://harborpine.example/offer">Offer without tracking</a></p>
        <p><a href="http://harborpine.example/legacy">Legacy page</a></p>
        <p><a href="https://www.linkedin.com/company/harborpine?utm_source=marketo&amp;utm_medium=social&amp;utm_campaign=october">LinkedIn</a></p>
        <p><a href="mailto:hello@harborpine.example?utm_source=marketo">Email us</a></p>
        <p><a href="https://harborpine.example/unsubscribe?utm_campaign=october">Unsubscribe</a></p>
        <p><a href="%%unsub_center_url%%">Marketing Cloud unsubscribe</a></p>
        <div class="mktoImg" id="heroImage"><a href="https://harborpine.example/box"><img src="https://cdn.harborpine.example/hero (final).png" alt="Tasting box" width="600" height="240" style="display:block;"></a></div>
        <img src="https://harborpine.example/open.gif" alt="" width="1" height="1">
        <p>Harbor and Pine, 48 Harbor Lane, Portland, OR 97201</p>
        <p><a href="https://harborpine.example/preferences">Email preferences</a></p>
      </td>
    </tr>
  </table>
</body>
</html>`;

describe("email inventory", () => {
  it("lists links, UTM inconsistencies, images, and Marketo content", () => {
    const inventory = collectInventory(html, {
      subject: "Your October tasting box is reserved",
      preheader: "Your October tasting box ships Friday. See the roast notes.",
    });
    expect(inventory.links.length).toBeGreaterThan(6);
    expect(inventory.links.some((link) => link.scheme === "http" && link.issues.some((issue) => issue.ruleId === "link-http"))).toBe(true);
    expect(inventory.links.some((link) => link.type === "merge-tag" && link.url.includes("%%unsub_center_url%%"))).toBe(true);
    expect(inventory.links.some((link) => link.type === "unsubscribe")).toBe(true);
    expect(inventory.utm.issues.some((issue) => /campaign/i.test(issue.message))).toBe(true);
    expect(inventory.utm.rows.some((row) => row.issues.some((issue) => /lowercase|missing/i.test(issue.message)))).toBe(true);
    expect(inventory.images.some((image) => image.issues.some((issue) => issue.ruleId === "img-src-unencoded"))).toBe(true);
    expect(inventory.images.filter((image) => image.trackingPixel)).toHaveLength(1);
    expect(inventory.content.subject).toMatch(/October/);
    expect(inventory.content.mergeTags.some((tag) => tag.platform === "marketo")).toBe(true);
    expect(inventory.content.marketoRegions.some((region) => region.kind === "mktoText")).toBe(true);
    expect(inventory.content.footer.address).toBe(true);
    expect(inventory.content.footer.unsubscribe).toBe(true);
    expect(inventory.content.ctas.some((cta) => /roast notes/i.test(cta.text))).toBe(true);
    expect(inventory.content.colours).toContain("#1a1a1a");
  });
});
