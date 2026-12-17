import LegalPage from '@/components/LegalPage';
import { LEGAL } from '@/lib/legal';

export const metadata = { title: 'Terms of Use | Zuriora' };

export default function Page() {
  return (
    <LegalPage
      title="Terms of Use"
      intro={`These terms are an agreement between you and ${LEGAL.operator} (“we”, “us”), who run ${LEGAL.product}. By creating an account or using the site you accept them. If you do not accept them, please do not use ${LEGAL.product}.`}
      sections={[
        { h: 'Who can use Zuriora', p: [
          'Zuriora is for students, teachers, institutions and publishers. If you are under 18, a parent or guardian must agree to these terms for you, and you should use Zuriora with their knowledge. Teachers and institutions who add students are responsible for having the permission they need from parents or guardians.',
        ]},
        { h: 'Account types and approval', ul: [
          'Everyone starts as a Student. Teacher, Institution and Publisher accounts are not self-service: you send a request and an administrator decides. We may ask for proof, may refuse a request without giving a long reason, and may remove an account type if the information was false.',
          'A Teacher request can be approved automatically when you confirm an email address on a school domain we have approved. We may reverse that if we find it was wrong.',
          'If you say you are under 18, you cannot send private messages until a teacher, your school or an administrator confirms you. Your teacher or school should only confirm students they know.',
          'Never pretend to be a teacher, school, publisher or another person.',
        ]},
        { h: 'Your account', ul: [
          'Give true information and keep your password private. You are responsible for what happens under your account.',
          'One email address is one account with one role.',
          'Tell us at once if you think someone else has used your account.',
        ]},
        { h: 'What Zuriora provides', p: [
          'A digital library, classes, assignments, quizzes, flashcards, messaging, points and competitions, and AI study helpers. Features may change, and we may pause or remove a feature at any time. Zuriora is provided “as is”: we work to keep it running but cannot promise it will always be available or error free.',
        ]},
        { h: 'Free and Premium plans', ul: [
          'Free and Premium plans are described on the site. Premium is switched on by an administrator after payment is arranged with us.',
          'Online payment is not switched on at the moment. Prices, refunds and renewal terms will be stated before you pay, and these terms will be updated before online payment starts.',
          'If Premium ends, you keep your account on the Free plan.',
        ]},
        { h: 'AI helpers', p: [
          'The AI Tutor and Homework Helper can make mistakes. Check important answers with your teacher or a textbook. Do not use AI answers to cheat in an exam or to pass off as your own work where your school does not allow it. Do not type private details such as passwords or ID numbers into the AI tools. Each person has daily limits.',
        ]},
        { h: 'Content you add', p: [
          'You keep ownership of what you upload or write. You give us permission to store it, show it to the people it is meant for, and process it to run the service. You promise that you have the right to add it and that it follows our Acceptable Use rules and, for publishers, our Publisher Terms.',
        ]},
        { h: 'Our content', p: [
          `The ${LEGAL.product} name, design, software and the built-in practice questions belong to us or our licensors. Books belong to their publishers and authors. You may use them for your own learning, but you may not copy, share, sell or download protected books outside the ways the site allows.`,
        ]},
        { h: 'Stopping or suspending accounts', p: [
          'We may suspend or close an account that breaks these terms or the Acceptable Use rules, or that puts other people at risk. You may stop using Zuriora at any time and may ask us to delete your account (see the Privacy Policy).',
        ]},
        { h: 'Limits of our responsibility', p: [
          'To the extent the law allows, we are not responsible for losses that come from using Zuriora, from content added by other users, from AI answers, or from interruptions we could not reasonably prevent. Nothing in these terms removes rights you have under Kenyan consumer law.',
        ]},
        { h: 'Changes, law and contact', p: [
          `We may update these terms. If a change is important we will tell you on the site or by email, and the date above will change. These terms are governed by the laws of Kenya, and Kenyan courts may hear disputes. Contact: ${LEGAL.email}.`,
        ]},
      ]}
    />
  );
}
