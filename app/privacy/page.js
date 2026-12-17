import LegalPage from '@/components/LegalPage';
import { LEGAL } from '@/lib/legal';

export const metadata = { title: 'Privacy Policy | Zuriora' };

export default function Page() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro={`${LEGAL.operator} runs ${LEGAL.product} and is the data controller for personal data collected here. We handle personal data under the Kenya Data Protection Act, 2019. This page explains what we collect, why, and what your rights are.`}
      sections={[
        { h: 'What we collect', ul: [
          'Account details: name, email, role, and for students the grade or class level.',
          'Institution and publisher details you enter in your profile.',
          'If you ask for a Teacher, Institution or Publisher account: the school or organisation you name, an optional phone number, an optional link that shows who you are, and an optional note. We use these only to check your request.',
          'Whether you said at sign-up that you are under 18, and who confirmed you for private messages and when.',
          'Learning activity: quiz attempts and scores, flashcard progress, points, achievements, class membership and assignments.',
          'Messages you send inside Zuriora and any reports you make about a message.',
          'Books, covers and files that publishers upload.',
          'AI helper use: we store only HOW MANY AI requests you have made (to apply limits), not the text of your questions or the answers. When the AI helper is switched on, the question you type is sent to the AI provider to get an answer.',
          'Technical data needed to keep you signed in and keep the service safe (see Cookies).',
        ]},
        { h: 'Why we use it', ul: [
          'To create your account and run the features you use.',
          'To show teachers and institutions the progress of their own students and classes.',
          'To check requests for Teacher, Institution and Publisher accounts. An administrator reads your request and may phone or email you or the school you named. A school you named may see that you asked and may tell the administrator it knows you.',
          'To approve a Teacher request automatically when you confirm an email address on a school domain that the administrator has approved. This is the only automated decision about your account, and an administrator can undo it.',
          'To keep people safe: blocking, reporting, administrator review of reports, and confirmation of under-18 students before they can send private messages.',
          'To limit misuse and cost, such as daily AI limits.',
          'To fix problems and improve Zuriora.',
        ]},
        { h: 'Children', p: [
          'Many students on Zuriora are under 18. We collect only what is needed to run the service, do not use students’ data for advertising, and do not sell it. Students cannot message each other. A student who says they are under 18 cannot send private messages until a teacher of theirs, their school or an administrator confirms them. This relies on what the student tells us, so parents and teachers should also supervise. A parent or guardian may ask to see, correct or delete a child’s data by writing to us.',
        ]},
        { h: 'Who can see your data', ul: [
          'Teachers see the progress of students in their classes. Institutions see their own members.',
          'Administrators see the details in your account request, including your email and phone number, to check it.',
          'People you message can see the messages. Administrators can read a message only if someone reports it.',
          'Other users never see your quiz answers, email or password.',
        ]},
        { h: 'Service providers who process data for us', ul: [
          'Supabase: database, sign-in and file storage.',
          'Vercel: website hosting.',
          'An outside AI provider (for example OpenAI or Groq) only if we switch on the AI helper. In that case your AI question is sent to them to get an answer. Without it, the AI helper is off and nothing is sent to them.',
          'These providers may store data outside Kenya. We use providers that apply appropriate safeguards, as the Data Protection Act requires.',
        ]},
        { h: 'How long we keep it', p: [
          'We keep your data while your account is open. When you delete your account we delete or anonymise your personal data, except what we must keep by law or to settle a dispute. Backups are cleared on a regular cycle.',
        ]},
        { h: 'Your rights', ul: [
          'To know what data we hold about you and to get a copy.',
          'To correct wrong data and to delete your data. You can download your data and delete your account yourself from your profile page.',
          'To object to or limit how we use it.',
          'To complain to the Office of the Data Protection Commissioner (Kenya) if you think we have handled your data wrongly.',
        ]},
        { h: 'Security', p: [
          'Passwords are handled by Supabase and are never stored by us in plain text. Access to data is limited by database rules, files are kept in private storage, and the site uses security headers and encrypted connections. We also limit how many requests one person can make. No system is perfectly secure. If a breach puts your data at risk we will tell you and the authorities as the law requires.',
        ]},
        { h: 'Contact and changes', p: [
          `Write to ${LEGAL.email} or ${LEGAL.address}. We will update this page if our practices change and will change the date above.`,
        ]},
      ]}
    />
  );
}
