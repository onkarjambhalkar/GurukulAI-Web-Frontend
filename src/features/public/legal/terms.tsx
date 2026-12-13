import { Link } from 'react-router'
import { GRIEVANCE_EMAIL, POSTAL_ADDRESS, SUPPORT_EMAIL, type LegalDoc } from './types'

/** Terms of use for the GurukulAI website and Android app. */
export const termsDoc: LegalDoc = {
  id: 'terms',
  title: 'Terms of use',
  navLabel: 'Terms',
  summary: 'The agreement between you and GurukulAI when you use our website, Android app and study plans.',
  contactEmail: SUPPORT_EMAIL,
  inShort: [
    'GurukulAI is for Class 11 and 12 students preparing for JEE Main, NEET-UG or MHT-CET. Students under 18 need a parent’s consent.',
    'One plan per exam, valid for 1 year or until the exam date. Prices are in rupees and include GST. Plans never renew on their own.',
    'Your account is for you alone. Do not share it or copy our questions, notes or videos.',
    'AI helps write content and plans; people check it. We cannot promise marks or admission.',
    'Indian law applies, and courts in Pune, Maharashtra handle disputes.',
  ],
  sections: [
    {
      id: 'agreement',
      title: 'About these terms',
      body: (
        <>
          <p>
            These terms are an agreement between you and GurukulAI (<strong>"GurukulAI"</strong>, <strong>"we"</strong>, <strong>"us"</strong>), based in Pune,
            Maharashtra, India. They apply when you use the GurukulAI website, the Android app, and the messages and study material we provide (together, the{' '}
            <strong>service</strong>).
          </p>
          <p>
            By creating an account or using the service, you agree to these terms, our <Link to="/privacy">Privacy policy</Link> and our{' '}
            <Link to="/refunds">Cancellation and refund policy</Link>. If the student is under 18, the parent or guardian who gives consent also agrees to these terms for
            the student.
          </p>
        </>
      ),
    },
    {
      id: 'eligibility',
      title: 'Who can use GurukulAI',
      body: (
        <>
          <ul>
            <li>
              <strong>Students</strong> in Class 11 or 12 in India preparing for JEE Main, NEET-UG or MHT-CET. A student under 18 may use the service only with the
              verifiable consent of a parent or lawful guardian, given through the SMS invite described in our <Link to="/privacy#children">Privacy policy</Link>.
            </li>
            <li>
              <strong>Parents and guardians</strong> who are invited by a student. A parent account is read-only, except that a parent may pay for or renew the
              subscription.
            </li>
            <li>
              <strong>Mentors and staff</strong>, who get admin access only when invited by GurukulAI, and who must keep student data confidential.
            </li>
          </ul>
        </>
      ),
    },
    {
      id: 'account',
      title: 'Your account',
      body: (
        <>
          <ul>
            <li>Give true, current details when you register, and keep them up to date in Settings.</li>
            <li>One account is for one student. Do not create several accounts or let anyone else use yours.</li>
            <li>Keep your password and OTPs private. GurukulAI staff will never ask for your password or an OTP.</li>
            <li>Tell us at once at <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> if you think someone else has used your account.</li>
          </ul>
          <p>After several wrong login attempts we may lock the account for a short time to protect it. You are responsible for activity on your account unless it happened because of our failure.</p>
        </>
      ),
    },
    {
      id: 'plans',
      title: 'Plans and subscription',
      body: (
        <>
          <ul>
            <li>
              We offer <strong>one plan per exam</strong>: JEE Main, NEET-UG or MHT-CET. Each plan unlocks the textbook, notes, videos, practice, weekly tests and the
              weekly study plan for that exam.
            </li>
            <li>
              A plan is valid for <strong>1 year from the day you pay, or until your exam date</strong>, as shown on the plan before you pay.
            </li>
            <li>
              Prices are in Indian rupees and <strong>include GST</strong>. The price you see at checkout, after any coupon, is the price you pay.
            </li>
            <li>
              Plans <strong>do not renew on their own</strong>. We remind you before your plan ends. If you renew early, the new period starts the day after the current one
              ends, so you do not lose any days.
            </li>
            <li>If we change a price, the change does not affect a period you have already paid for.</li>
          </ul>
          <h3>When a plan ends</h3>
          <p>
            When a plan ends, your dashboard, scores and progress stay visible. Notes, videos, practice and tests are locked until you renew. Your study history is kept
            as described in our Privacy policy.
          </p>
        </>
      ),
    },
    {
      id: 'payments',
      title: 'Payments',
      body: (
        <>
          <p>
            Payments are processed by <strong>Razorpay</strong> using UPI, debit or credit card, or netbanking. Razorpay's own terms also apply to the payment. We do not
            receive or store your full card number, CVV, UPI PIN or netbanking password.
          </p>
          <ul>
            <li>A student or a linked parent may pay. The invoice is issued in the name of the person who paid.</li>
            <li>If a payment fails but money is taken from your account, it is returned automatically, usually within 5 to 7 working days.</li>
            <li>GST invoices are available in your account under Subscription.</li>
          </ul>
        </>
      ),
    },
    {
      id: 'refunds',
      title: 'Cancellation and refunds',
      body: (
        <>
          <p>
            You can ask for a full refund within 7 days of buying a new plan if you have taken fewer than 3 weekly tests. The full rules, timelines and how to ask are in
            our <Link to="/refunds">Cancellation and refund policy</Link>, which forms part of these terms.
          </p>
        </>
      ),
    },
    {
      id: 'how-it-works',
      title: 'How the service works',
      body: (
        <>
          <ul>
            <li>Each student picks a weekly test day. Weekly tests open on that day and follow the pattern of the student's exam.</li>
            <li>After each weekly test, we update topic mastery and draft the next week's plan. A mentor approves, edits or sends back every plan before the student sees it.</li>
            <li>If a weekly test is missed, the plan stays the same and the next try is the following week.</li>
            <li>We do not give ranks or percentiles. Students are compared only with their own targets.</li>
          </ul>
          <p>Study plans, targets and milestones are suggestions to guide your preparation. You decide how and when to study.</p>
        </>
      ),
    },
    {
      id: 'acceptable-use',
      title: 'Acceptable use',
      body: (
        <>
          <p>When you use GurukulAI, you must not:</p>
          <ul>
            <li>share, sell or rent your account, or let others watch or use your plan;</li>
            <li>copy, screenshot in bulk, download, record, publish or resell questions, solutions, notes, textbook pages or videos;</li>
            <li>use bots, scrapers or any automated tool to access the service;</li>
            <li>let another person take your tests, or use outside help during a weekly test, because your plan would then be built for someone else;</li>
            <li>try to break, probe or overload our systems, or get around security or the subscription lock;</li>
            <li>upload anything harmful, unlawful or abusive, or misuse "Report a problem";</li>
            <li>harass mentors, support staff or other users.</li>
          </ul>
          <p>If you break these rules we may warn you, suspend features or close the account, as described below.</p>
        </>
      ),
    },
    {
      id: 'content',
      title: 'Content and intellectual property',
      body: (
        <>
          <ul>
            <li>
              <strong>Textbook text</strong> from the NCERT books (for JEE and NEET) and the Maharashtra State Board books (for MHT-CET) is shown in the app for study
              only. Copyright in that text stays with its publishers.
            </li>
            <li>
              <strong>Our material</strong>, including notes, questions, solutions, explanations, videos, study plans, designs, the GurukulAI name and logo, and our software,
              belongs to GurukulAI or our licensors.
            </li>
            <li>
              We give you a personal, non-transferable, non-commercial licence to use the service for your own preparation while your plan is valid. You may not use our
              material to teach, coach or sell to others.
            </li>
            <li>
              You own your answers and messages. When you report a problem or send feedback, you allow us to use it to fix and improve the content, without payment to you.
            </li>
          </ul>
        </>
      ),
    },
    {
      id: 'ai-content',
      title: 'AI-written content',
      body: (
        <>
          <p>
            Some notes, practice questions and plan drafts are written with the help of AI. Questions pass automatic answer checks, notes are reviewed by our content team,
            and plans are approved by a mentor before you see them. AI-written items carry an "AI" label.
          </p>
          <p>
            Even with these checks, content may sometimes contain mistakes. If something looks wrong, please use <strong>Report a problem</strong> on that item and we will
            check it. For official exam rules, dates and syllabus, always refer to the official sources, such as the National Testing Agency and the State CET Cell,
            Maharashtra.
          </p>
        </>
      ),
    },
    {
      id: 'no-guarantee',
      title: 'No guarantee of results',
      body: (
        <>
          <p>
            GurukulAI helps you prepare, but exam marks, ranks and admissions depend on many things outside our control, including your own effort. We do not promise any
            particular score, rank, college seat or result. Milestones such as "Physics 40 to 50 marks" are study targets, not promises.
          </p>
        </>
      ),
    },
    {
      id: 'availability',
      title: 'Availability and changes',
      body: (
        <>
          <p>
            We work to keep the service available at all times, but it may be unavailable during maintenance, updates or events outside our control. We announce planned
            maintenance in advance where we can. If the service is unavailable for more than 7 days in a row because of us, we will extend your plan by at least that
            time.
          </p>
          <p>We may improve, change or remove features. If a change takes away something important you paid for, we will tell you in advance and offer a fair remedy.</p>
        </>
      ),
    },
    {
      id: 'termination',
      title: 'Suspension and closing an account',
      body: (
        <>
          <ul>
            <li>You can close your account at any time from Help or by writing to us. Refunds follow our refund policy.</li>
            <li>
              We may suspend or close an account that breaks these terms, for example for account sharing or copying content. Where possible we will warn you first and
              give you a chance to explain.
            </li>
            <li>After an account closes, we handle your data as our Privacy policy describes.</li>
          </ul>
        </>
      ),
    },
    {
      id: 'liability',
      title: 'Limitation of liability',
      body: (
        <>
          <p>
            We provide the service with reasonable skill and care. To the extent the law allows, GurukulAI is not liable for indirect or consequential losses, such as
            lost opportunities, and our total liability for any claim is limited to the amount you paid us in the 12 months before the claim.
          </p>
          <p>Nothing in these terms limits your rights under the Consumer Protection Act, 2019 or any other law that cannot be excluded by agreement.</p>
        </>
      ),
    },
    {
      id: 'law',
      title: 'Governing law and disputes',
      body: (
        <>
          <p>
            These terms are governed by the laws of India. If a dispute arises, please contact us first so we can try to resolve it. If it cannot be resolved, the courts
            at Pune, Maharashtra will have jurisdiction, without affecting your right to approach a consumer commission.
          </p>
        </>
      ),
    },
    {
      id: 'grievance',
      title: 'Grievances and contact',
      body: (
        <>
          <p>
            For any complaint about the service, write to our Grievance Officer at <a href={`mailto:${GRIEVANCE_EMAIL}`}>{GRIEVANCE_EMAIL}</a> or {POSTAL_ADDRESS}. We
            acknowledge complaints within 48 hours and resolve them within one month. For everyday questions, use Help in your account or the{' '}
            <Link to="/contact">contact page</Link>.
          </p>
        </>
      ),
    },
    {
      id: 'changes',
      title: 'Changes to these terms',
      body: (
        <>
          <p>
            We may update these terms from time to time. The date at the top shows the latest version. We will tell you about important changes by email, SMS or an in-app
            notice before they take effect. If you keep using the service after that, the new terms apply.
          </p>
        </>
      ),
    },
  ],
}
