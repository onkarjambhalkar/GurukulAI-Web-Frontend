import { Link } from 'react-router'
import { GRIEVANCE_EMAIL, SUPPORT_EMAIL, type LegalDoc } from './types'

/** Cancellation and refund policy for plans paid through Razorpay. */
export const refundsDoc: LegalDoc = {
  id: 'refunds',
  title: 'Cancellation and refund policy',
  navLabel: 'Refunds',
  summary: 'When you can get your money back, how to ask for it and how long it takes.',
  contactEmail: SUPPORT_EMAIL,
  inShort: [
    'Plans never renew on their own, so there is nothing to cancel to avoid future charges.',
    'Full refund within 7 days of buying a new plan, if you have taken fewer than 3 weekly tests.',
    'Failed or duplicate payments are returned automatically, usually within 5 to 7 working days.',
    'Approved refunds go back to the same UPI, card or bank account that paid, within 5 to 7 working days.',
    'Ask from Help, the contact page or by email. You get a ticket number and a reply within 1 working day.',
  ],
  sections: [
    {
      id: 'overview',
      title: 'What this policy covers',
      body: (
        <>
          <p>
            This policy applies to every payment made to GurukulAI for a JEE Main, NEET-UG or MHT-CET plan, whether the student or a parent paid, on our website or Android
            app. All payments are processed by Razorpay. It forms part of our <Link to="/terms">Terms of use</Link>.
          </p>
        </>
      ),
    },
    {
      id: 'no-auto-renew',
      title: 'Cancelling a plan',
      body: (
        <>
          <p>
            GurukulAI plans <strong>do not renew automatically</strong> and we never save your card for future charges. There is no subscription to cancel: when your
            plan ends, you simply choose whether to renew. We remind you 7 days before the end date.
          </p>
          <p>
            If you want to stop using GurukulAI before your plan ends, you can close your account from Help. If you are within the refund window below, you will also get
            your money back.
          </p>
        </>
      ),
    },
    {
      id: 'refund-window',
      title: 'Refunds within 7 days',
      body: (
        <>
          <p>You can get a <strong>full refund</strong> of a new plan if both of these are true:</p>
          <ol>
            <li>you ask within <strong>7 days</strong> of the payment date; and</li>
            <li>
              you have taken <strong>fewer than 3 weekly tests</strong> on that plan. Each subject test and the combined test count as one test each. Practice, notes,
              videos and chapter tests do not count.
            </li>
          </ol>
          <aside>
            <p>
              <strong>Why the test limit?</strong> Weekly tests are what build your personal plan, and each one takes mentor time to review. Fewer than 3 tests means you
              have tried the service without using a full week of it.
            </p>
          </aside>
        </>
      ),
    },
    {
      id: 'cases',
      title: 'Refunds in other situations',
      body: (
        <>
          <div className="mt-5 overflow-x-auto rounded-xl border border-line">
            <table>
              <thead>
                <tr>
                  <th scope="col">Situation</th>
                  <th scope="col">What you get</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Payment failed, but money was taken from your account</td>
                  <td>Returned automatically by Razorpay and your bank, usually within 5 to 7 working days. No request needed.</td>
                </tr>
                <tr>
                  <td>You paid twice for the same plan</td>
                  <td>The extra payment is refunded in full. We refund it automatically when we spot it, or as soon as you tell us.</td>
                </tr>
                <tr>
                  <td>You were charged the wrong amount, or a valid coupon was not applied</td>
                  <td>The difference is refunded.</td>
                </tr>
                <tr>
                  <td>You renewed early and the new period has not started yet</td>
                  <td>Full refund of the renewal, if you ask before the new period starts.</td>
                </tr>
                <tr>
                  <td>The service was unavailable for more than 7 days in a row because of us</td>
                  <td>Your plan is extended by at least that time. If you prefer, a refund for the days lost.</td>
                </tr>
                <tr>
                  <td>Your MHT-CET exam is postponed on a plan that runs until the exam date</td>
                  <td>Your plan is extended to the new exam date at no extra cost.</td>
                </tr>
                <tr>
                  <td>You bought the plan for the wrong exam</td>
                  <td>Within 7 days, we switch it to the right exam. If the price differs, we refund or ask you to pay the difference.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </>
      ),
    },
    {
      id: 'not-eligible',
      title: 'When we cannot give a refund',
      body: (
        <>
          <ul>
            <li>more than 7 days after the payment, except in the situations listed above;</li>
            <li>after you have taken 3 or more weekly tests on the plan;</li>
            <li>for the part of a plan already used, or because you no longer need it before it ends;</li>
            <li>for exam results, ranks or admissions, which GurukulAI cannot guarantee;</li>
            <li>if the account was closed for breaking our <Link to="/terms#acceptable-use">acceptable use rules</Link>, such as sharing the account.</li>
          </ul>
          <p>This does not affect any right you have under the Consumer Protection Act, 2019.</p>
        </>
      ),
    },
    {
      id: 'how-to-request',
      title: 'How to ask for a refund',
      body: (
        <>
          <p>Use any of these:</p>
          <ul>
            <li>
              <strong>Help</strong> in your account: choose the topic "Payments and invoices".
            </li>
            <li>
              The <Link to="/contact">contact page</Link>.
            </li>
            <li>
              Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> from your registered email address.
            </li>
          </ul>
          <p>To help us find your payment quickly, please include:</p>
          <ul>
            <li>the student's registered mobile number or email;</li>
            <li>the Razorpay payment ID (it starts with "pay_") or the invoice number, both shown under Subscription and in your payment email;</li>
            <li>the reason for the refund.</li>
          </ul>
          <p>You will get a ticket number straight away so you can follow your request.</p>
        </>
      ),
    },
    {
      id: 'timelines',
      title: 'How long it takes',
      body: (
        <>
          <div className="mt-5 overflow-x-auto rounded-xl border border-line">
            <table>
              <thead>
                <tr>
                  <th scope="col">Step</th>
                  <th scope="col">Time</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>We reply to your request</td>
                  <td>Within 1 working day</td>
                </tr>
                <tr>
                  <td>We decide and tell you</td>
                  <td>Within 3 working days</td>
                </tr>
                <tr>
                  <td>Money reaches your account after approval</td>
                  <td>5 to 7 working days through Razorpay. Some banks take up to 10 working days to show a card refund on the statement.</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>We send you the refund reference number (RRN or ARN) so you can check with your bank if it takes longer.</p>
        </>
      ),
    },
    {
      id: 'who-gets-money',
      title: 'Where the money goes',
      body: (
        <>
          <p>
            Refunds always go back to the <strong>original payment method</strong> used for the payment: the same UPI ID, card or bank account. If a parent paid, the refund
            goes to the parent's account. We cannot refund in cash, to a different account or as a wallet balance.
          </p>
        </>
      ),
    },
    {
      id: 'after-refund',
      title: 'After a refund',
      body: (
        <>
          <ul>
            <li>The refunded plan ends straight away. Notes, videos, practice and tests are locked.</li>
            <li>Your dashboard, scores and progress stay visible, so you can pick up where you left off if you buy again.</li>
            <li>We issue a GST credit note for the refunded amount, available under Subscription.</li>
          </ul>
        </>
      ),
    },
    {
      id: 'contact',
      title: 'Questions and complaints',
      body: (
        <>
          <p>
            If you have a question about a payment or refund, write to <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. If you are not happy with how your request
            was handled, contact our Grievance Officer at <a href={`mailto:${GRIEVANCE_EMAIL}`}>{GRIEVANCE_EMAIL}</a>. We acknowledge complaints within 48 hours and
            resolve them within one month.
          </p>
        </>
      ),
    },
  ],
}
