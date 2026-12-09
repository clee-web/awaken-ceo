import { describe, expect, it } from "vitest";
import { buildUtmUrl } from "../src/lib/utm";
import { normalizeKenyanPhone } from "../src/lib/billing/phone";

describe("buildUtmUrl", () => {
  it("returns the base unchanged when every value is empty", () => {
    expect(buildUtmUrl("https://example.com/landing", { utm_source: "", utm_medium: "  " })).toBe("https://example.com/landing");
  });

  it("appends UTM parameters and preserves existing query strings", () => {
    const url = new URL(buildUtmUrl("https://example.com/landing?ref=home", { utm_source: "google_ads", utm_campaign: "launch" }));
    expect(url.searchParams.get("ref")).toBe("home");
    expect(url.searchParams.get("utm_source")).toBe("google_ads");
    expect(url.searchParams.get("utm_campaign")).toBe("launch");
  });

  it("skips blank parameters while keeping the rest", () => {
    const url = new URL(buildUtmUrl("https://example.com/", { utm_source: "meta_ads", utm_term: "" }));
    expect(url.searchParams.get("utm_source")).toBe("meta_ads");
    expect(url.searchParams.has("utm_term")).toBe(false);
  });
});

describe("normalizeKenyanPhone", () => {
  it.each([
    ["254712345678", "254712345678"],
    ["0712345678", "254712345678"],
    ["712345678", "254712345678"],
    ["+254 712 345 678", "254712345678"],
    ["0110123456", "254110123456"],
  ])("normalizes %s to %s", (input, expected) => {
    expect(normalizeKenyanPhone(input)).toBe(expected);
  });

  it.each(["", "12345", "07221234", "999123456789"])("rejects %s", (input) => {
    expect(normalizeKenyanPhone(input)).toBeNull();
  });
});
