import {
  allHrefs,
  defineRule,
  draftFromElement,
  hostOf,
  isPrivateHost,
  isStagingHost,
  isUnsubscribe,
  isTemplateUrl,
  looksLikeUrl,
} from "./helpers.js";
import { getAttr, textContent } from "../parse/html.js";
import type { Rule } from "../types.js";


export const linkRules: Rule[] = [
  defineRule(
    {
      id: "link-empty",
      category: "links",
      severity: "error",
      title: "Empty or placeholder href",
      summary: "Links need a real destination.",
      rationale: "href=\"#\" or an empty href is a dead click and a common QA miss.",
      fix: "Set an absolute https URL, or a mailto:/tel: link.",
    },
    (ctx) =>
      allHrefs(ctx)
        .filter(({ element, href }) => {
          if (href.trim() && href.trim() !== "#") return false;
          const parent = element.parentNode;
          if (parent && "attrs" in parent) {
            const className = parent.attrs.find((attr) => attr.name.toLowerCase() === "class")?.value ?? "";
            if (className.split(/\s+/).includes("mktoImg")) return false;
          }
          return true;
        })
        .map(({ element }) => draftFromElement(element, "Link has an empty or # href.")),
  ),
  defineRule(
    {
      id: "link-javascript",
      category: "links",
      severity: "error",
      title: "javascript: URL",
      summary: "javascript: links are stripped and treated as hostile.",
      rationale: "Clients remove them, and filters score them as suspicious.",
      fix: "Use an https URL.",
    },
    (ctx) =>
      allHrefs(ctx)
        .filter(({ href }) => /^\s*javascript:/i.test(href))
        .map(({ element }) => draftFromElement(element, "Link uses a javascript: URL.")),
  ),
  defineRule(
    {
      id: "link-http",
      category: "links",
      severity: "warning",
      title: "Insecure http link",
      summary: "Prefer https for every link and image.",
      rationale: "http links trigger warnings, break tracking, and can be rewritten or blocked.",
      fix: "Change the URL to https.",
    },
    (ctx) =>
      allHrefs(ctx)
        .filter(({ href }) => /^http:\/\//i.test(href))
        .map(({ element, href }) => draftFromElement(element, `Link uses insecure http: ${href}`)),
  ),
  defineRule(
    {
      id: "link-relative",
      category: "links",
      severity: "error",
      title: "Relative link",
      summary: "Email has no page origin, so relative URLs cannot resolve.",
      rationale: "A path such as /pricing becomes a broken link in the inbox.",
      fix: "Use an absolute https URL.",
    },
    (ctx) =>
      allHrefs(ctx)
        .filter(({ href }) => {
          const value = href.trim();
          if (!value || isTemplateUrl(value) || value.startsWith("#") || /^(https?:|mailto:|tel:|sms:|javascript:)/i.test(value)) return false;
          if (value.startsWith("//")) return false;
          return true;
        })
        .map(({ element, href }) => draftFromElement(element, `Relative link cannot resolve in email: ${href}`)),
  ),
  defineRule(
    {
      id: "link-protocol-relative",
      category: "links",
      severity: "error",
      title: "Protocol-relative link",
      summary: "URLs that start with // have no protocol in an email.",
      rationale: "There is no parent page protocol to inherit.",
      fix: "Prefix the URL with https:.",
    },
    (ctx) =>
      allHrefs(ctx)
        .filter(({ href }) => href.trim().startsWith("//"))
        .map(({ element }) => draftFromElement(element, "Protocol-relative URL will not resolve in email.")),
  ),
  defineRule(
    {
      id: "link-private-host",
      category: "links",
      severity: "error",
      title: "Private or local host",
      summary: "Links to localhost or private IPs cannot be opened by recipients.",
      rationale: "These URLs only work on the author's machine or network.",
      fix: "Replace the host with the public production hostname.",
    },
    (ctx) => {
      const findings = [];
      for (const { element, href } of allHrefs(ctx)) {
        const host = hostOf(href);
        if (host && isPrivateHost(host)) {
          findings.push(draftFromElement(element, `Link points at a private or local host: ${host}`));
        }
      }
      for (const image of ctx.parsed.elements.filter((element) => element.tagName === "img")) {
        const host = hostOf(getAttr(image, "src") ?? "");
        if (host && isPrivateHost(host)) {
          findings.push(draftFromElement(image, `Image points at a private or local host: ${host}`));
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "link-staging-host",
      category: "links",
      severity: "error",
      title: "Staging or preview host",
      summary: "Staging, preview, and tunnel hosts must not ship.",
      rationale: "Those environments expire, require auth, or expose unfinished pages.",
      fix: "Point the link at the production hostname.",
    },
    (ctx) => {
      const findings = [];
      const urls = [
        ...allHrefs(ctx).map(({ element, href }) => ({ element, url: href })),
        ...ctx.parsed.elements
          .filter((element) => element.tagName === "img")
          .map((element) => ({ element, url: getAttr(element, "src") ?? "" })),
      ];
      for (const { element, url } of urls) {
        const host = hostOf(url);
        if (host && isStagingHost(host) && !isPrivateHost(host)) {
          findings.push(draftFromElement(element, `URL uses a staging or preview host: ${host}`));
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "link-placeholder",
      category: "links",
      severity: "error",
      title: "Placeholder URL",
      summary: "Leftover example or TODO URLs must not ship.",
      rationale: "example.com, TODO, and INSERT_URL are unfinished authoring leftovers.",
      fix: "Replace the placeholder with the real destination.",
    },
    (ctx) =>
      allHrefs(ctx)
        .filter(({ href }) => /example\.com\/todo|\bTODO\b|INSERT[_-]?URL|YOUR[_-]?URL|lorem\.ipsum/i.test(href))
        .map(({ element, href }) => draftFromElement(element, `Link still contains a placeholder: ${href}`)),
  ),
  defineRule(
    {
      id: "link-text-mismatch",
      category: "security",
      severity: "error",
      title: "Link text does not match href",
      summary: "If the visible text is a URL, it should match the destination host.",
      rationale: "A mismatch is a classic phishing pattern and a trust failure even when accidental.",
      fix: "Make the visible URL and the href point at the same host, or use descriptive non-URL text.",
    },
    (ctx) => {
      const findings = [];
      for (const { element, href } of allHrefs(ctx)) {
        const text = textContent(element).replace(/\s+/g, " ").trim();
        if (!looksLikeUrl(text) || isTemplateUrl(href) || isTemplateUrl(text)) continue;
        const visibleHost = hostOf(text.startsWith("http") || text.startsWith("//") ? text : `https://${text}`);
        const actualHost = hostOf(href);
        if (visibleHost && actualHost && visibleHost !== actualHost) {
          findings.push(draftFromElement(element, `Visible URL host ${visibleHost} does not match href host ${actualHost}.`));
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "link-pii",
      category: "security",
      severity: "error",
      title: "Personal data in a URL",
      summary: "Email addresses, phone numbers, and similar values should not sit in query strings.",
      rationale: "URLs leak through logs, referrers, and forwarded messages.",
      fix: "Move personal data out of the URL. Use a opaque identifier if the landing page needs one.",
    },
    (ctx) => {
      const findings = [];
      for (const { element, href } of allHrefs(ctx)) {
        if (/[?&](email|e-mail|phone|mobile|ssn|password|passwd)=/i.test(href) || /[?&][^=]+=[^&]*@[^&]+/i.test(href)) {
          findings.push(draftFromElement(element, "URL query string appears to contain personal data."));
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "link-mailto",
      category: "links",
      severity: "warning",
      title: "Malformed mailto link",
      summary: "mailto: links need a plausible address.",
      rationale: "A broken mailto opens an empty compose window.",
      fix: "Use mailto:name@example.com, optionally with ?subject=.",
    },
    (ctx) =>
      allHrefs(ctx)
        .filter(({ href }) => /^mailto:/i.test(href) && !/^mailto:[^@\s]+@[^@\s]+\.[^@\s]+/i.test(href) && !isTemplateUrl(href))
        .map(({ element, href }) => draftFromElement(element, `Malformed mailto link: ${href}`)),
  ),
  defineRule(
    {
      id: "link-tel",
      category: "links",
      severity: "warning",
      title: "Malformed tel link",
      summary: "tel: links should contain a dialable number.",
      rationale: "Letters or empty tel: values fail on mobile.",
      fix: "Use tel:+15555550100 with digits and an optional leading +.",
    },
    (ctx) =>
      allHrefs(ctx)
        .filter(({ href }) => /^tel:/i.test(href) && !/^tel:\+?[0-9().\-\s]{6,}$/i.test(href) && !isTemplateUrl(href))
        .map(({ element, href }) => draftFromElement(element, `Malformed tel link: ${href}`)),
  ),
  defineRule(
    {
      id: "link-unsubscribe-tracked",
      category: "tracking",
      severity: "warning",
      title: "Unsubscribe link carries campaign tracking",
      summary: "Unsubscribe URLs should stay stable and recognisable.",
      rationale: "Rewriting or UTM-tagging unsubscribe links can break one-click flows and confuse recipients.",
      fix: "Leave the ESP unsubscribe URL intact.",
    },
    (ctx) =>
      allHrefs(ctx)
        .filter(({ element, href }) => isUnsubscribe(href) || isUnsubscribe(textContent(element)))
        .filter(({ href }) => /[?&]utm_/i.test(href))
        .map(({ element }) => draftFromElement(element, "Unsubscribe link includes UTM parameters.")),
  ),
];
