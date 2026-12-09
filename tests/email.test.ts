import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { verificationEmail, emailConfigured } = await import("../src/lib/email");

describe("email", () => {
  it("reports unconfigured when env vars are absent", () => {
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("EMAIL_FROM", "");
    expect(emailConfigured()).toBe(false);
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("EMAIL_FROM", "Awaken <no-reply@example.com>");
    expect(emailConfigured()).toBe(true);
    vi.unstubAllEnvs();
  });

  it("builds a verification email containing the link in text and HTML", () => {
    const mail = verificationEmail("Amina", "https://app.example.com/verify-email?token=abc123");
    expect(mail.subject).toBe("Verify your Awaken account");
    expect(mail.text).toContain("https://app.example.com/verify-email?token=abc123");
    expect(mail.html).toContain("https://app.example.com/verify-email?token=abc123");
    expect(mail.text).toContain("Hi Amina");
  });

  it("escapes names in the HTML body", () => {
    const mail = verificationEmail("<script>x</script>", "https://app.example.com/verify-email?token=t");
    expect(mail.html).not.toContain("<script>x</script>");
    expect(mail.html).toContain("&lt;script&gt;");
  });
});
