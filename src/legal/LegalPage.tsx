// Privacy policy and terms of use (/privacy, /terms).
import { Link } from 'react-router-dom';

/** Shown on both pages. Set CONTACT_EMAIL once there is a mailbox for these requests. */
const COMPANY = 'Frames and Supplies (Guyana) Inc.';
const ADDRESS = 'Cove and John, East Coast Demerara, Guyana';
const CONTACT_EMAIL = '';
const UPDATED = '15 December 2026';

function Contact() {
  return CONTACT_EMAIL ? (
    <>email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></>
  ) : (
    <>use the contact details on <a href="https://guyanaframe.com" target="_blank" rel="noreferrer">guyanaframe.com</a></>
  );
}

function Page({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="legal">
      <header className="topbar">
        <a className="brand" href="/"><span className="logo">GF</span><span className="brand-text">House Designer</span></a>
      </header>
      <main className="legal-body">
        <h1>{title}</h1>
        <p className="muted small">Last updated {UPDATED}</p>
        {children}
        <p className="legal-links">
          <Link to="/privacy">Privacy policy</Link> · <Link to="/terms">Terms of use</Link> · <a href="/">Back to the designer</a>
        </p>
      </main>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <Page title="Privacy policy">
      <p>
        The House Designer (design.guyanaframe.com) is run by {COMPANY}, a US Frame Factory company, {ADDRESS} ("we", "us"). This policy explains
        what we collect when you use it, why, and the choices you have.
      </p>

      <h2>Without an account</h2>
      <p>
        You can design a house without signing in. Your design, your price level and your other preferences are kept in your own browser
        (local storage) so they are still there when you come back. We do not receive them unless you share the design or save it to an account.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li><b>Shared designs.</b> When you make a share link, the design is stored with us so the link works. Anyone who has the link can view the design and make their own copy.</li>
        <li><b>Your account.</b> If you sign in, we keep your email address and records of your sign-ins (time, IP address and browser). If you sign in with Google, we also receive the name and profile picture on your Google account.</li>
        <li><b>Saved designs.</b> Designs you save to your account, with their names and the date saved. Only you can see them.</li>
        <li><b>Gallery submissions.</b> Designs you send to the community gallery, with the title, description and display name you write, and our review notes. Once approved, the design, title, description and display name are public. Your email address is never shown.</li>
        <li><b>Technical records.</b> Our hosting and database providers keep short-term logs (such as IP address, pages requested and errors) to run the service and protect it from abuse.</li>
      </ul>
      <p>
        We count visits with Vercel Web Analytics, which uses no cookies and does not identify you: it records the page, the referring site,
        your country and the type of device and browser. We do not use advertising or tracking cookies, and there are no ad networks on the
        House Designer.
      </p>

      <h2>How we use it</h2>
      <ul>
        <li>To run the designer: sign you in, save and open your designs, show shared links and the gallery.</li>
        <li>To review gallery submissions before they are published.</li>
        <li>To keep the service secure and stop spam and abuse.</li>
        <li>To reply when you contact us. We will only send you marketing emails if you have asked for them.</li>
      </ul>
      <p>We do not sell your personal information.</p>

      <h2>Who else handles it</h2>
      <p>We use these providers to run the service. They process data for us and only as needed to provide their service:</p>
      <ul>
        <li><b>Supabase</b>: database and sign-in.</li>
        <li><b>Resend</b>: sends the sign-in emails.</li>
        <li><b>Vercel</b>: hosts the website and counts visits (Web Analytics).</li>
        <li><b>Google</b>: only if you choose to sign in with Google.</li>
      </ul>
      <p>These providers may store and process data outside Guyana, including in the United States.</p>
      <p>We may also share information if the law requires it, or to protect the rights and safety of our users or the public.</p>

      <h2>How long we keep it</h2>
      <p>
        Account information and saved designs are kept until you delete them or ask us to delete your account. Shared designs are kept so their
        links keep working; ask us and we will remove one. Gallery designs stay public until you or we remove them.
      </p>

      <h2>Your choices</h2>
      <ul>
        <li>Delete a saved design yourself: menu, My designs, Delete.</li>
        <li>Withdraw a gallery submission by asking us.</li>
        <li>Ask us for a copy of your information, to correct it, or to delete your account and everything linked to it.</li>
      </ul>
      <p>
        You have rights over your personal data under the laws of Guyana, including the Data Protection Act 2023. To use them, <Contact />. We may
        need to confirm it is you before acting on a request.
      </p>

      <h2>Children</h2>
      <p>The House Designer is not intended for children under 16, and we do not knowingly collect their personal information.</p>

      <h2>Security</h2>
      <p>
        Data is sent over encrypted connections, and access to it is restricted so that each person can only reach their own saved designs. No
        system is perfectly secure, so please keep access to your email account safe: it is how you sign in.
      </p>

      <h2>Changes</h2>
      <p>If we change this policy we will update the date at the top, and tell signed-in users of any important change.</p>

      <h2>Contact</h2>
      <p>{COMPANY}, {ADDRESS}. For any question about this policy, <Contact />.</p>
    </Page>
  );
}

export function TermsPage() {
  return (
    <Page title="Terms of use">
      <p>
        These terms apply to the House Designer at design.guyanaframe.com, run by {COMPANY}, {ADDRESS} ("we", "us"). By using it you agree to
        them. If you do not agree, please do not use the service.
      </p>

      <h2>Estimates are not quotes</h2>
      <p>
        Prices in the designer are estimates for planning only. They are not a quote or an offer and are subject to contractor. Actual costs depend
        on your site, the final engineered design, material prices on the day, labour and other conditions. For a firm price, contact us for a
        quote.
      </p>

      <h2>Drawings are not for construction</h2>
      <p>
        Plans, elevations, 3D views and drawing sets from the designer are preliminary. They are not engineered and are not for construction.
        Structure, connections, roof tie-downs and foundations must be designed and certified by a qualified engineer, and building must follow the
        approvals and codes that apply where you build.
      </p>

      <h2>Your designs</h2>
      <ul>
        <li>Your designs belong to you.</li>
        <li>When you share a design, anyone with the link can view it and make their own copy to change.</li>
        <li>
          When you send a design to the community gallery, you let us show it publicly on our website and social media, and let other people view
          it and make their own copies. You confirm you have the right to share it. We decide what is published and may remove a design at any time.
        </li>
      </ul>

      <h2>Your account</h2>
      <p>
        You sign in with your email (or Google). Keep access to that account secure: anyone who can open your email can sign in as you. We may
        suspend or close accounts that break these terms.
      </p>

      <h2>Fair use</h2>
      <p>Please do not:</p>
      <ul>
        <li>use bots or scripts to create accounts, share links or submissions, or to copy the site's content or prices in bulk;</li>
        <li>try to get around security, reach other people's data, or overload the service;</li>
        <li>submit anything unlawful, offensive, misleading or that belongs to someone else.</li>
      </ul>

      <h2>The service</h2>
      <p>
        The House Designer is free to use. We may change, pause or end any part of it. It is provided "as is": we work to keep it accurate and
        available, but we do not promise it will always be error-free or online.
      </p>

      <h2>Liability</h2>
      <p>
        To the extent the law allows, we are not responsible for losses from relying on estimates, drawings or other information from the designer
        without a quote from us and a design certified by a qualified engineer, or for losses from the service being unavailable. Nothing in these
        terms limits rights you have under the law that cannot be limited.
      </p>

      <h2>Privacy</h2>
      <p>Our <Link to="/privacy">privacy policy</Link> explains how we handle your information.</p>

      <h2>Changes and law</h2>
      <p>
        We may update these terms; the date at the top shows the latest version, and continuing to use the service means you accept it. These
        terms are governed by the laws of Guyana.
      </p>

      <h2>Contact</h2>
      <p>{COMPANY}, {ADDRESS}. For any question about these terms, <Contact />.</p>
    </Page>
  );
}
