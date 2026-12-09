import type { Metadata } from "next";
import LegalShell from "@/components/legal-shell";

export const metadata: Metadata = { title: "Privacy policy — Awaken Traffic & SEO" };

export default function PrivacyPage() {
  return (
    <LegalShell title="Privacy policy" updated="9 December 2026">
      <p>
        This policy explains what personal data Awaken Technology processes when you use Awaken Traffic &amp; SEO, why we process it, and the
        choices you have. It applies to the platform at <strong>[your production domain]</strong> and to the tracking script it serves.
      </p>

      <section>
        <h2>1. Who we are</h2>
        <p>
          The data controller is <strong>[registered company name]</strong>, <strong>[registered address]</strong>, Kenya. Contact:{" "}
          <strong>[privacy contact email]</strong>. We handle personal data in line with Kenya&apos;s Data Protection Act, 2019 and, where
          applicable, the EU/UK GDPR.
        </p>
      </section>

      <section>
        <h2>2. Data we process</h2>
        <ul>
          <li><strong>Account data</strong> — name, email address, password (stored only as a salted hash), workspace membership and roles.</li>
          <li><strong>Workspace content</strong> — the websites, campaigns, keywords, reports and notes you create.</li>
          <li>
            <strong>First-party analytics</strong> — when the Awaken tracking script runs on a site you control, it records pageviews, session
            identifiers it generates itself, referrer, device class and coarse location, and whether consent was granted. Sessions are only
            attributed when consent allows it. We do not use fingerprinting, cross-site identifiers or advertising cookies.
          </li>
          <li><strong>Billing data</strong> — plan, invoices and payment status. Card numbers never touch our servers (they stay with Stripe); M-Pesa
            references are recorded for reconciliation.</li>
          <li><strong>Integration credentials</strong> you provide (for example advertising or email accounts) — encrypted at rest and used only to
            call those providers on your instruction.</li>
          <li><strong>Technical logs</strong> — request logs and security events needed to operate and protect the service.</li>
        </ul>
      </section>

      <section>
        <h2>3. Why we process it</h2>
        <ul>
          <li>To provide the service you signed up for (contract).</li>
          <li>To secure the platform, prevent abuse and keep records of billing (legitimate interest and legal obligation).</li>
          <li>To measure traffic on sites you control (consent, collected by the tracker).</li>
          <li>To send transactional email such as verification and billing notices (contract).</li>
        </ul>
      </section>

      <section>
        <h2>4. Sharing</h2>
        <p>
          We share data only with processors needed to run the service: hosting and database providers, our email provider, Stripe and M-Pesa
          (payments), and — when you connect them — advertising, keyword-data or AI providers you choose. We do not sell personal data.
        </p>
      </section>

      <section>
        <h2>5. Cookies</h2>
        <p>
          The platform sets a session cookie and a workspace cookie, both HttpOnly, to keep you signed in. The tracker script stores its own
          session identifiers and respects the consent state you configure. We set no third-party advertising cookies.
        </p>
      </section>

      <section>
        <h2>6. Retention and deletion</h2>
        <p>
          Account and workspace data are kept while your account is active. Deleting a workspace removes its associated records, including
          analytics events, by cascading database deletion. Billing records are retained where tax law requires it. You can request export or
          erasure at <strong>[privacy contact email]</strong>; we respond within the statutory period.
        </p>
      </section>

      <section>
        <h2>7. Your rights</h2>
        <p>
          You may request access, correction, deletion, restriction or portability of your personal data, and object to processing based on
          legitimate interest. You may also lodge a complaint with the Office of the Data Protection Commissioner (Kenya) or your local
          supervisory authority.
        </p>
      </section>

      <section>
        <h2>8. Security</h2>
        <p>
          Passwords are hashed, integration credentials are encrypted at rest, sessions are HttpOnly, tenants are isolated at the database level,
          and the crawler blocks private networks. No online service can promise perfect security; we will notify affected users of a breach as
          required by law.
        </p>
      </section>

      <section>
        <h2>9. Changes</h2>
        <p>We will post changes on this page and, for material changes, notify workspace owners by email.</p>
      </section>
    </LegalShell>
  );
}
