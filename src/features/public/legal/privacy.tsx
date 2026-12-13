import { Link } from 'react-router'
import { GRIEVANCE_EMAIL, POSTAL_ADDRESS, SUPPORT_EMAIL, type LegalDoc } from './types'

/** Privacy policy, written for the Digital Personal Data Protection Act, 2023 (DPDP Act). */
export const privacyDoc: LegalDoc = {
  id: 'privacy',
  title: 'Privacy policy',
  navLabel: 'Privacy',
  summary: 'What personal data GurukulAI collects, why we need it, who can see it and the choices you have.',
  contactEmail: GRIEVANCE_EMAIL,
  inShort: [
    'We collect only what we need to teach, test and plan for the student, and to take payments.',
    'Most students are under 18, so a parent confirms consent with an SMS OTP before we use study data for reports.',
    'Your data is stored in India. We never sell it and we never show advertising to students.',
    'Card, UPI and netbanking details are handled by Razorpay. We never see or store full card numbers.',
    'You can see, correct or delete your data, and withdraw consent, from Settings or by writing to us.',
  ],
  sections: [
    {
      id: 'about',
      title: 'About this policy',
      body: (
        <>
          <p>
            This policy explains how GurukulAI (<strong>"GurukulAI"</strong>, <strong>"we"</strong>, <strong>"us"</strong>) collects and uses personal data when you use our
            website, our Android app and the messages we send. It applies to students, parents and the mentors and staff who use the admin console.
          </p>
          <p>
            Under the Digital Personal Data Protection Act, 2023 (the <strong>DPDP Act</strong>) and the rules made under it, GurukulAI is the <strong>Data Fiduciary</strong>{' '}
            for the personal data described here. You, the person the data is about, are the <strong>Data Principal</strong>. Where the student is under 18, the parent or
            lawful guardian also acts for the student.
          </p>
          <p>
            Please read this policy with our <Link to="/terms">Terms of use</Link> and our <Link to="/refunds">Cancellation and refund policy</Link>.
          </p>
        </>
      ),
    },
    {
      id: 'data-we-collect',
      title: 'The data we collect',
      body: (
        <>
          <p>We collect the following personal data. We do not ask for anything we do not use.</p>
          <div className="mt-5 overflow-x-auto rounded-xl border border-line">
            <table>
              <thead>
                <tr>
                  <th scope="col">Type of data</th>
                  <th scope="col">What it includes</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Student account</td>
                  <td>
                    Name, email, mobile number, class (11 or 12), exam, subject group, weekly test day, city. Your password is stored only as a secure hash.
                    <span className="mt-1.5 block text-ink-3">Source: you, when you register or edit Settings</span>
                  </td>
                </tr>
                <tr>
                  <td>Parent details</td>
                  <td>
                    Parent name, mobile number and email; the record of the OTP that confirmed consent.
                    <span className="mt-1.5 block text-ink-3">Source: the student at registration; the parent on the invite page</span>
                  </td>
                </tr>
                <tr>
                  <td>Study activity</td>
                  <td>
                    Chapters and notes opened, reading and video progress, time spent, practice answers, weekly and chapter test answers and scores, topic mastery, study plans.
                    <span className="mt-1.5 block text-ink-3">Source: created as you use GurukulAI</span>
                  </td>
                </tr>
                <tr>
                  <td>Payments</td>
                  <td>
                    Plan, amount, coupon, Razorpay payment ID, payment method type, the masked card or UPI ID that Razorpay shares, invoices.
                    <span className="mt-1.5 block text-ink-3">Source: Razorpay, when a payment is made</span>
                  </td>
                </tr>
                <tr>
                  <td>Support</td>
                  <td>
                    Questions, problem reports, file names you attach and our replies.
                    <span className="mt-1.5 block text-ink-3">Source: you, through Help or the contact page</span>
                  </td>
                </tr>
                <tr>
                  <td>Device and security</td>
                  <td>
                    Device type, browser, app version, IP address, login times, error reports.
                    <span className="mt-1.5 block text-ink-3">Source: collected automatically when you use the service</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <aside>
            <p>
              <strong>What we never collect:</strong> Aadhaar number, caste or religion, your precise location, your phone contacts or photos, or full card numbers, CVV,
              UPI PIN or netbanking passwords.
            </p>
          </aside>
        </>
      ),
    },
    {
      id: 'how-we-use',
      title: 'Why we use your data',
      body: (
        <>
          <p>We use personal data only for the purposes below. We rely on your consent, or for a minor the parent's consent, except where the law allows a legitimate use without consent, such as keeping tax records.</p>
          <ul>
            <li>
              <strong>To run your account:</strong> log you in, send OTPs, keep your settings and show the right exam syllabus.
            </li>
            <li>
              <strong>To teach and test:</strong> show the textbook, notes and videos, check practice answers, run weekly tests on the day you chose and score them.
            </li>
            <li>
              <strong>To build your study plan:</strong> work out topic mastery and weak topics, draft next week's plan and send it to a mentor for approval.
            </li>
            <li>
              <strong>To keep parents informed:</strong> show a linked parent the activity, results, plan and subscription screens, and send a weekly report.
            </li>
            <li>
              <strong>To take payments:</strong> create orders, confirm payments with Razorpay, issue GST invoices and handle refunds.
            </li>
            <li>
              <strong>To send messages you need:</strong> OTPs, weekly test reminders, results, plan updates and subscription notices by SMS, email or in-app notification.
              You can switch off non-essential email and SMS in Settings.
            </li>
            <li>
              <strong>To help you:</strong> answer questions and fix problems you report.
            </li>
            <li>
              <strong>To keep the service safe:</strong> prevent misuse, account sharing and fraud, and meet legal duties.
            </li>
            <li>
              <strong>To improve GurukulAI:</strong> find questions that confuse many students or topics that need better notes, using combined data that does not
              identify anyone.
            </li>
          </ul>
          <aside>
            <p>
              <strong>What we do not do:</strong> we do not sell personal data, we do not show advertising, and we do not track students across other websites or apps.
              We do not use a student's data for anything other than their own learning, the parent's view of it and the purposes above.
            </p>
          </aside>
        </>
      ),
    },
    {
      id: 'children',
      title: 'Children and parental consent',
      body: (
        <>
          <p>
            Most Class 11 and 12 students are under 18, which makes them children under the DPDP Act. Before we process a child's personal data we obtain the{' '}
            <strong>verifiable consent of a parent or lawful guardian</strong>. This is how it works:
          </p>
          <ol>
            <li>At registration the student enters a parent's name and mobile number and confirms that the parent agrees to them using GurukulAI.</li>
            <li>We send the parent an SMS with a personal invite link. The link shows the child's name, class and exam, and this policy.</li>
            <li>
              The parent verifies their own mobile number with a one-time password (OTP) and accepts. We record the date, time, mobile number and the version of this
              policy they accepted. This is the parent's verifiable consent.
            </li>
            <li>If the person who receives the invite is not the student's parent, they can tap "Not my child". We then stop and contact the student.</li>
          </ol>
          <p>
            Until a parent confirms, we use only the data needed to create the account, contact the parent and let the student start learning. Parent reports begin only
            after the parent confirms. If no parent confirms within 30 days, we may pause the account and will tell the student how to continue.
          </p>
          <h3>Extra protection for children</h3>
          <ul>
            <li>We do not track the behaviour of children for advertising and we do not show any targeted advertising to them.</li>
            <li>We do not process a child's data in a way that is likely to harm their well-being. Students are compared only with their own targets; we do not publish ranks or percentiles.</li>
            <li>A parent can withdraw consent at any time. We will then stop processing the child's data and close the account, as described under <a href="#your-rights">Your rights</a>.</li>
          </ul>
          <p>When a student turns 18, they can manage their own consent and choose whether to keep a parent linked.</p>
        </>
      ),
    },
    {
      id: 'what-parents-see',
      title: 'What linked parents can see',
      body: (
        <>
          <p>A linked parent has read-only access to their child's account. A parent can see:</p>
          <ul>
            <li>daily activity: what was studied, for how long, and practice accuracy;</li>
            <li>weekly test scores, changes over time and topics that improved or dropped;</li>
            <li>the current study plan, its target and which tasks are done;</li>
            <li>the subscription status and invoices for payments they made.</li>
          </ul>
          <p>
            A parent cannot see the child's individual answers, change the plan, or take tests. A parent may pay for or renew the subscription. Mentors see the students
            assigned to them, and only for the purpose of reviewing study plans.
          </p>
        </>
      ),
    },
    {
      id: 'ai',
      title: 'AI and automated decisions',
      body: (
        <>
          <p>
            We use AI to help write notes and practice questions, and to draft each student's weekly plan from their test results. We keep people in charge of what
            students see:
          </p>
          <ul>
            <li>Every AI-written question is checked by automatic answer checks before it reaches students, and notes are reviewed by our content team. AI content carries an "AI" label.</li>
            <li>Every AI-drafted study plan is approved, edited or sent back by a human mentor before the student sees it.</li>
            <li>No automated decision about you has a legal or similarly significant effect. A plan is a study suggestion, not an assessment of your ability.</li>
          </ul>
          <p>
            When we use an AI provider to generate content, we send only what is needed to write it, such as the topic and difficulty. We do not send names, contact
            details or test answers, and we do not allow providers to use student data to train their models.
          </p>
        </>
      ),
    },
    {
      id: 'sharing',
      title: 'Who we share data with',
      body: (
        <>
          <p>We share personal data only with the service providers below, who process it for us under written contracts and only on our instructions.</p>
          <div className="mt-5 overflow-x-auto rounded-xl border border-line">
            <table>
              <thead>
                <tr>
                  <th scope="col">Who</th>
                  <th scope="col">Why, and what they receive</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Razorpay</td>
                  <td>
                    Process UPI, card and netbanking payments and refunds
                    <span className="mt-1.5 block text-ink-3">Receives: name, email, mobile, amount and order details</span>
                  </td>
                </tr>
                <tr>
                  <td>Google Cloud (Mumbai region)</td>
                  <td>
                    Host our servers, database, files and videos
                    <span className="mt-1.5 block text-ink-3">Receives: all service data, stored encrypted</span>
                  </td>
                </tr>
                <tr>
                  <td>SMS and email providers</td>
                  <td>
                    Send OTPs, invites, reminders and reports
                    <span className="mt-1.5 block text-ink-3">Receives: the mobile number or email, and the message</span>
                  </td>
                </tr>
                <tr>
                  <td>AI content provider</td>
                  <td>
                    Help write notes and questions
                    <span className="mt-1.5 block text-ink-3">Receives: topic and difficulty only, no personal data</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            We may also disclose data when the law requires it, for example to comply with a court order or a lawful request from a government authority, or to protect
            the safety of a student. If GurukulAI is ever merged or sold, your data will stay protected by this policy and we will tell you before it is used differently.
          </p>
        </>
      ),
    },
    {
      id: 'storage',
      title: 'Where your data is stored',
      body: (
        <>
          <p>
            We store personal data on Google Cloud servers in India (Mumbai region), including backups. Offline test answers on the Android app stay on your device only
            until they sync. We do not transfer personal data outside India, except where a provider must do so to deliver a service you asked for and the transfer is
            allowed under the DPDP Act.
          </p>
        </>
      ),
    },
    {
      id: 'retention',
      title: 'How long we keep it',
      body: (
        <>
          <p>We keep personal data only for as long as we need it for the purposes above, or as long as the law requires.</p>
          <div className="mt-5 overflow-x-auto rounded-xl border border-line">
            <table>
              <thead>
                <tr>
                  <th scope="col">Data</th>
                  <th scope="col">How long</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Account and study data</td>
                  <td>While the account is open. Deleted or made anonymous within 90 days after the account is closed, or after 3 years without any login (we remind you first).</td>
                </tr>
                <tr>
                  <td>Payment records and invoices</td>
                  <td>8 years, as required by GST and income tax law</td>
                </tr>
                <tr>
                  <td>Parental consent records</td>
                  <td>For as long as the account is open and 3 years after, so we can show that consent was given</td>
                </tr>
                <tr>
                  <td>Support requests</td>
                  <td>2 years after the request is closed</td>
                </tr>
                <tr>
                  <td>Security and login logs</td>
                  <td>180 days, or longer if needed to investigate an incident</td>
                </tr>
              </tbody>
            </table>
          </div>
        </>
      ),
    },
    {
      id: 'security',
      title: 'How we protect your data',
      body: (
        <>
          <ul>
            <li>All data is encrypted when it travels between your device and our servers (HTTPS) and when it is stored.</li>
            <li>Passwords are stored only as secure hashes. Parents log in with an OTP, so they have no password to leak.</li>
            <li>Admin and mentor accounts need a password and an OTP. Each person sees only what their role needs, and every admin change is recorded in an activity log.</li>
            <li>We test our systems regularly and limit staff access to personal data.</li>
          </ul>
          <p>
            No system is perfectly secure. If a personal data breach happens, we will inform the Data Protection Board of India and the people affected, as the DPDP Act
            requires, and tell you what we are doing about it and what you can do.
          </p>
        </>
      ),
    },
    {
      id: 'cookies',
      title: 'Cookies and local storage',
      body: (
        <>
          <p>We use only essential cookies and browser storage, which the service needs to work:</p>
          <ul>
            <li>to keep you logged in;</li>
            <li>to remember simple preferences, such as a collapsed sidebar;</li>
            <li>to keep test answers safe in your browser if your connection drops, until they sync.</li>
          </ul>
          <p>
            We do not use advertising cookies or third-party trackers. Razorpay's checkout window may set its own cookies that it needs to process a payment safely.
          </p>
        </>
      ),
    },
    {
      id: 'your-rights',
      title: 'Your rights',
      body: (
        <>
          <p>Under the DPDP Act you have the right to:</p>
          <ul>
            <li>
              <strong>Access</strong> a summary of the personal data we hold about you and how we use it, and the names of those we have shared it with.
            </li>
            <li>
              <strong>Correct and update</strong> inaccurate or incomplete data. Most details can be changed in Settings.
            </li>
            <li>
              <strong>Erase</strong> your data when it is no longer needed, except what the law requires us to keep, such as invoices.
            </li>
            <li>
              <strong>Withdraw consent</strong> at any time, as easily as you gave it. This does not affect processing done before you withdrew. Without consent we cannot
              keep the account open.
            </li>
            <li>
              <strong>Grievance redressal</strong>: complain to us and get a response.
            </li>
            <li>
              <strong>Nominate</strong> another person to exercise these rights for you if you die or become unable to do so.
            </li>
          </ul>
          <p>
            For a student under 18, the parent or guardian exercises these rights. To make a request, use Help in your account, the <Link to="/contact">contact page</Link>,
            or write to <a href={`mailto:${GRIEVANCE_EMAIL}`}>{GRIEVANCE_EMAIL}</a> from your registered email. We may ask you to confirm your identity with an OTP. We
            acknowledge requests within 48 hours and aim to complete them within 30 days.
          </p>
          <p>You also have a duty not to give false information or file frivolous complaints, as the DPDP Act sets out.</p>
        </>
      ),
    },
    {
      id: 'grievance-officer',
      title: 'Grievance officer',
      body: (
        <>
          <p>If you have a concern about how we handle personal data, please contact our Grievance Officer:</p>
          <div className="mt-5 overflow-x-auto rounded-xl border border-line">
            <table>
              <tbody>
                <tr>
                  <th scope="row">Name</th>
                  <td>Grievance Officer, GurukulAI</td>
                </tr>
                <tr>
                  <th scope="row">Email</th>
                  <td>
                    <a href={`mailto:${GRIEVANCE_EMAIL}`}>{GRIEVANCE_EMAIL}</a>
                  </td>
                </tr>
                <tr>
                  <th scope="row">Address</th>
                  <td>{POSTAL_ADDRESS}</td>
                </tr>
                <tr>
                  <th scope="row">Hours</th>
                  <td>Monday to Saturday, 10 am to 6 pm IST</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            We acknowledge every grievance within 48 hours and resolve it within 30 days. If you are not satisfied with our response, you may complain to the{' '}
            <strong>Data Protection Board of India</strong>. For everything else, write to <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
          </p>
        </>
      ),
    },
    {
      id: 'changes',
      title: 'Changes to this policy',
      body: (
        <>
          <p>
            We may update this policy when our service or the law changes. The date at the top shows the latest version. If a change affects how we use your data, we will
            tell you by email, SMS or an in-app notice before it takes effect, and ask for fresh consent where the law requires it.
          </p>
        </>
      ),
    },
  ],
}
