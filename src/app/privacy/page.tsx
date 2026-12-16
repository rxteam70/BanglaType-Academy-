import Link from "next/link";

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12 text-slate-800">
      <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10">
        <div className="mb-6 flex items-center justify-between border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
              Privacy Policy &amp; Data Deletion
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              OmniDesk360 &bull; Last updated: December 2026
            </p>
          </div>
          <Link
            href="/"
            className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
          >
            Back to Home
          </Link>
        </div>

        <div className="space-y-6 text-sm leading-relaxed text-slate-600">
          <section>
            <h2 className="mb-2 text-base font-bold text-slate-900">
              1. Information We Collect
            </h2>
            <p>
              When you use OmniDesk360 and connect your Facebook Page or WhatsApp
              Business account, we collect only the information required to provide
              unified messaging support, including:
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Account details such as your name and email address.</li>
              <li>
                Connected channel identifiers (Facebook Page ID, WhatsApp Business
                Phone Number ID, and access tokens authorized by you).
              </li>
              <li>
                Customer messages, sender names, and profile IDs received through
                Meta Messenger or WhatsApp webhooks.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="mb-2 text-base font-bold text-slate-900">
              2. How We Use Your Information
            </h2>
            <p>
              We use the collected information strictly to display incoming customer
              messages inside your OmniDesk360 inbox, assist you in managing customer
              conversations and orders, and send replies back to your customers via
              Meta APIs at your direction. We never sell or rent your data or your
              customers&apos; messages to third parties.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-bold text-slate-900">
              3. Data Storage &amp; Security
            </h2>
            <p>
              All messages and integration credentials are transmitted over HTTPS and
              stored securely in our cloud database. Access is restricted to
              authorized account owners.
            </p>
          </section>

          <section id="data-deletion">
            <h2 className="mb-2 text-base font-bold text-slate-900">
              4. User Data Deletion Instructions
            </h2>
            <p>
              You can disconnect your Facebook Page or WhatsApp account or request
              complete deletion of your stored conversations and account data at any
              time:
            </p>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>
                Open your OmniDesk360 Dashboard Settings and remove your connected
                channel, or revoke app permissions directly from your Facebook
                Account Settings &rarr; Business Integrations.
              </li>
              <li>
                To request permanent deletion of all stored data from our servers,
                send an email with your account email or Facebook Page ID to{" "}
                <span className="font-semibold text-indigo-600">
                  your-email@gmail.com
                </span>
                . We will delete all associated data within 48 hours.
              </li>
            </ol>
          </section>

          <section>
            <h2 className="mb-2 text-base font-bold text-slate-900">
              5. Contact Us
            </h2>
            <p>
              If you have any questions about this Privacy Policy, please contact us
              at{" "}
              <span className="font-semibold text-indigo-600">
                your-email@gmail.com
              </span>
              .
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
