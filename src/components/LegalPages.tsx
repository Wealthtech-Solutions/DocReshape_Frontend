import type { ReactNode } from "react";
import { Link } from "react-router-dom";

const operator = import.meta.env.VITE_OPERATOR_NAME?.trim();
const address = import.meta.env.VITE_OPERATOR_ADDRESS?.trim();
const email = import.meta.env.VITE_PRIVACY_EMAIL?.trim();
const contactEmail = email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : undefined;

function LegalPage({ page, title, description, children }: {
  page: "privacy" | "terms";
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="dc-workspace dc-legal">
      <header className="dc-workspace-header">
        <h1>{title}</h1>
        <p>{description}</p>
        <p className="dc-legal-date">Last updated <time dateTime="2026-12-04">4 December 2026</time></p>
      </header>
      <nav className="dc-legal-nav" aria-label="Legal pages">
        <Link to="/privacy" aria-current={page === "privacy" ? "page" : undefined}>Privacy Policy</Link>
        <Link to="/terms" aria-current={page === "terms" ? "page" : undefined}>Terms &amp; Conditions</Link>
      </nav>
      <article className="dc-panel dc-legal-copy" aria-label={title}>{children}</article>
    </div>
  );
}

function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return <section><h2>{title}</h2>{children}</section>;
}

function LegalContact() {
  return (
    <LegalSection title="Contact">
      {operator && <p>DocReshape is operated by {operator}.</p>}
      {address && <address>{address}</address>}
      {contactEmail
        ? <p>For privacy requests or questions about these terms, email <a href={`mailto:${encodeURIComponent(contactEmail).replace("%40", "@")}`}>{contactEmail}</a>.</p>
        : <p>A direct contact for DocReshape has yet to be published.</p>}
    </LegalSection>
  );
}

export function PrivacyPage() {
  return (
    <LegalPage page="privacy" title="Privacy Policy" description="What stays on your device, what reaches DocReshape, and how to manage your data.">
      <LegalSection title="Locking a document">
        <p>When you use Lock, your document and the password you choose stay in your browser. The app sends a request ID to DocReshape after encryption to check and record your plan allowance. The protected file downloads directly to your device.</p>
      </LegalSection>
      <LegalSection title="Conversion and encrypted history">
        <p><Link to="/convert">Convert</Link> processes the original file in your browser. DocReshape receives the saved result and filename in encrypted form. Our server can see which account stores an encrypted item and its size.</p>
        <p>Unlock your vault to open History on another device. If you choose to remember a device, its browser stores a non-exportable vault key so it can open History after you sign in. You can forget the device from History. To change your passphrase, use an email code and your current vault passphrase or recovery key.</p>
      </LegalSection>
      <LegalSection title="Older conversions">
        <p>Files saved before browser conversion can be moved into your vault from <Link to="/history">History</Link>. DocReshape removes the older copy after your browser verifies the encrypted copy.</p>
      </LegalSection>
      <LegalSection title="Account, usage, and payment data">
        <ul>
          <li>Your name, email, optional country, and a password hash if you sign up with email. If you use Google or Apple, we use the identity information they provide to sign you in.</li>
          <li>Plan and usage records, account security records, and request IDs used to count conversions once.</li>
          <li>Payment references, subscription identifiers, and billing status for paid plans. Paystack collects your card details on its checkout page. If you join an Enterprise team, the team owner can see your name and account email. Conversion history and downloads stay with each account.</li>
        </ul>
        <p>We use this data to provide the service you request, administer subscriptions and teams, and protect accounts. Where applicable, we process information to perform our agreement with you, prevent abuse and maintain the service, or meet legal obligations.</p>
      </LegalSection>
      <LegalSection title="Service providers and browser storage">
        <p>Hosting and database providers support account and conversion processing. Email delivery providers help send account messages such as password resets. Google and Apple handle sign-in when you choose them, and <a href="https://paystack.com/terms" rel="noreferrer">Paystack</a> handles checkout and billing.</p>
        <p>DocReshape uses browser storage for your sign-in session, display preferences, and temporary social sign-in verification.</p>
      </LegalSection>
      <LegalSection title="Retention and your choices">
        <p>While your signup is waiting for email verification, we may send up to two reminders a day. You can stop automatic reminders using the link in each message. Unverified signups are removed after 60 days.</p>
        <p>Saved conversion results stay available in History until you delete them. DocReshape keeps a request ID with your usage records so retries count as one conversion. Account, usage, and payment records are kept as needed to operate the service, resolve disputes, or meet record-keeping obligations.</p>
        <p>You can update your details in <Link to="/profile">Profile</Link>. Depending on the law that applies, you may also have rights to request access, correction, deletion, or a copy of your data, and to object to or restrict certain uses. In Nigeria, you can lodge a complaint with the <a href="https://ndpc.gov.ng/" rel="noreferrer">Nigeria Data Protection Commission</a>.</p>
      </LegalSection>
      <LegalContact />
    </LegalPage>
  );
}

export function TermsPage() {
  return (
    <LegalPage page="terms" title="Terms & Conditions" description="The terms for using DocReshape, managing files, and subscribing to a paid plan.">
      <LegalSection title="Your account and files">
        <p>Keep your sign-in details safe. Only submit files you own or have permission to process. You keep ownership of your files and allow DocReshape to process them to provide the tools you choose.</p>
        <p>Use the service lawfully and respect other people’s privacy, accounts, and intellectual property. Do not upload harmful content, attempt to access another person’s files, or interfere with the service.</p>
      </LegalSection>
      <LegalSection title="Conversions and passwords">
        <p>Keep your original files. Review converted files before relying on them. Formatting and extracted text may vary depending on the source document and output format.</p>
        <p>Keep a copy of any password you use to lock a file. DocReshape cannot recover that password for you. The <Link to="/privacy">Privacy Policy</Link> explains how Lock, Convert, and History handle your files.</p>
      </LegalSection>
      <LegalSection title="Plans, billing, and cancellation">
        <p>Current prices in Nigerian naira and plan limits appear on the <Link to="/pricing">Pricing page</Link>. Paid plans renew monthly through Paystack when checkout is available. Your checkout shows the price before you pay.</p>
        <p>Manage or cancel a paid subscription from <Link to="/profile#billing">Profile &amp; billing</Link>. Cancel before the next charge to stop renewal. Paid access continues until the end of the paid period. Applicable consumer rights govern any refund or cancellation rights you have.</p>
      </LegalSection>
      <LegalSection title="Enterprise teams">
        <p>A team uses a shared conversion allowance. The owner manages billing and can add or remove members. Only add people you are authorised to enrol. Removing a member ends their access to the team plan.</p>
      </LegalSection>
      <LegalContact />
    </LegalPage>
  );
}
