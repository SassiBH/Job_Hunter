import { describe, expect, it } from "vitest";
import { cleanTags, decodeEntities, fixMojibake, htmlToText, parseDate } from "@/lib/sources/text";

describe("htmlToText", () => {
  it("keeps paragraphs and bullets, drops tags and scripts", () => {
    const html = "<h2>Role</h2><p>Hello<br>world</p><script>alert(1)</script><ul><li>One</li><li>Two</li></ul>";
    expect(htmlToText(html)).toBe("Role\n\nHello\nworld\n\n• One\n• Two");
  });

  it("keeps bullet text on the bullet line when items wrap paragraphs", () => {
    expect(htmlToText("<ul><li><p>First</p></li><li><p>Second</p></li></ul>")).toBe("• First\n• Second");
  });

  it("handles HTML that arrived entity-escaped", () => {
    const html = '&lt;div class="intro"&gt;&lt;h2&gt;&lt;strong&gt;About us&amp;nbsp;&lt;/strong&gt;&lt;/h2&gt;&lt;p&gt;We sell bikes&lt;/p&gt;&lt;/div&gt;';
    expect(htmlToText(html)).toBe("About us\n\nWe sell bikes");
  });

  it("does not leave markup from attributes", () => {
    expect(htmlToText('<a href="https://x.test" onclick="evil()">link</a>')).toBe("link");
  });
});

describe("decodeEntities", () => {
  it("decodes named and numeric entities", () => {
    expect(decodeEntities("Tom &amp; Jerry &#8211; &#x2019;s &euro;5 &unknown;")).toBe("Tom & Jerry – ’s €5 &unknown;");
  });
});

describe("fixMojibake", () => {
  it("repairs UTF-8 decoded as Windows-1252", () => {
    expect(fixMojibake("QuÃ© es â€“ cafÃ©")).toBe("Qué es – café");
  });

  it("leaves correct text alone", () => {
    expect(fixMojibake("Qué es – café")).toBe("Qué es – café");
    expect(fixMojibake("Ärger mit Ölpreisen")).toBe("Ärger mit Ölpreisen");
    expect(fixMojibake("مطور واجهات")).toBe("مطور واجهات");
  });
});

describe("parseDate", () => {
  it("handles unix seconds, ISO with and without zone", () => {
    expect(parseDate(1792610411)?.toISOString()).toBe("2026-10-21T19:20:11.000Z");
    expect(parseDate("2026-10-15T00:00:19+00:00")?.toISOString()).toBe("2026-10-15T00:00:19.000Z");
    expect(parseDate("2026-10-17T16:04:29")?.toISOString()).toBe("2026-10-17T16:04:29.000Z");
  });

  it("returns null for missing or invalid input", () => {
    expect(parseDate(undefined)).toBeNull();
    expect(parseDate("")).toBeNull();
    expect(parseDate("not a date")).toBeNull();
  });
});

describe("cleanTags", () => {
  it("trims, drops non-strings and case-insensitive duplicates", () => {
    expect(cleanTags([" React", "react", "", 3, "Go"])).toEqual(["React", "Go"]);
    expect(cleanTags("nope")).toEqual([]);
  });
});
