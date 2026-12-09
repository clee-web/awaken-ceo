import type { Metadata } from "next";
import LegalShell from "@/components/legal-shell";

export const metadata: Metadata = { title: "Terms of service — Awaken Traffic & SEO" };

export default function TermsPage() {
  return (
    <LegalShell title="Terms of service" updated="9 December 2026">
      <p>
        These terms govern your use of Awaken Traffic &amp; SEO, operated by <strong>[registered company name]</strong> (&quot;Awaken&quot;,
        &quot;we&quot;). By creating an account you accept them. If you use Awaken for a business, you confirm you are authorised to bind it.
      </p>

      <section>
        <h2>1. What the service does</h2>
        <p>
          Awaken crawls websites, reports technical and on-page findings from real measurements, manages first-party traffic analytics, and helps
          you organise campaigns that run in accounts <em>you</em> own (Google Ads, Meta, TikTok, Mailchimp or the built-in referral channel).
          Campaigns are only marked active after the relevant provider confirms them. Where a provider is not connected, the platform says so and
          refuses to act.
        </p>
      </section>

      <section>
        <h2>2. Your accounts and authorisations</h2>
        <ul>
          <li>You must be at least 18 and use accurate registration details.</li>
          <li>You confirm you are authorised to connect any advertising, email or website account you add, and to crawl any site you audit.</li>
          <li>You are responsible for keeping credentials secure and for activity under your workspace.</li>
          <li>You must keep billing authorised limits current; we never spend beyond what you set.</li>
        </ul>
      </section>

      <section>
        <h2>3. No guaranteed results</h2>
        <p>
          Search rankings, traffic and conversions depend on search engines, advertising platforms and your own content. We do not guarantee any
          ranking, traffic or revenue outcome. Purchased or referral traffic does not automatically improve Google rankings, and we never promise
          that it does. Any figures shown are measurements of what was observed, not forecasts.
        </p>
      </section>

      <section>
        <h2>4. Plans, billing and refunds</h2>
        <ul>
          <li>Plan limits are published on the Billing page and enforced by the platform.</li>
          <li>Paid plans renew until cancelled; invoices are issued electronically and payments are processed by Stripe or M-Pesa.</li>
          <li>Refunds follow <strong>[your refund policy]</strong>. Statutory rights are unaffected.</li>
          <li>Failed or reversed payments may suspend paid features until resolved.</li>
        </ul>
      </section>

      <section>
        <h2>5. Acceptable use</h2>
        <ul>
          <li>No spam, deceptive practices, or publishing content that infringes rights or breaks the law.</li>
          <li>No buying links, participating in link schemes, or posting to networks that violate search-engine guidelines.</li>
          <li>Do not attempt to bypass the crawler&apos;s SSRF protections, rate limits or tenant isolation.</li>
          <li>Use tracking only on sites you control and honour the consent choices of your visitors.</li>
        </ul>
      </section>

      <section>
        <h2>6. Your content and our platform</h2>
        <p>
          You own the content and data you put into Awaken. You grant us the limited licence needed to store it and call providers on your
          instruction. The platform itself, including its code and design, belongs to Awaken. Drafts created by connectors (such as WordPress) are
          never published without your approval.
        </p>
      </section>

      <section>
        <h2>7. Availability and third parties</h2>
        <p>
          The service is provided professionally but &quot;as is&quot;. Third-party platforms can change APIs, policies or pricing and may be
          unavailable; we report their errors honestly rather than simulating success. We may suspend features for maintenance or security.
        </p>
      </section>

      <section>
        <h2>8. Liability</h2>
        <p>
          To the extent the law allows, Awaken&apos;s total liability for claims relating to the service is limited to the fees you paid in the 12
          months before the claim. We are not liable for indirect losses such as lost profits or lost rankings. Nothing in these terms excludes
          liability that cannot be excluded by law.
        </p>
      </section>

      <section>
        <h2>9. Suspension and termination</h2>
        <p>
          You may delete your workspace at any time; export your data before doing so. We may suspend accounts that breach these terms, pose a
          security risk or fail to pay. After termination we delete workspace data according to the privacy policy, keeping only what law requires.
        </p>
      </section>

      <section>
        <h2>10. Governing law and contact</h2>
        <p>
          These terms are governed by the laws of <strong>[jurisdiction — Kenya]</strong>. Questions: <strong>[support contact email]</strong>. We
          will post changes on this page and notify workspace owners of material changes.
        </p>
      </section>
    </LegalShell>
  );
}
