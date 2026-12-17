import LegalPage from '@/components/LegalPage';
import { LEGAL } from '@/lib/legal';

export const metadata = { title: 'Contact and support' };

export default function ContactPage() {
  const hasEmail = !LEGAL.email.startsWith('[');
  return (
    <LegalPage
      title="Contact and support"
      intro="We are happy to help. Please write to us if you need help or want to report a problem."
      sections={[
        {
          h: 'How to reach us',
          p: [
            hasEmail
              ? `Email: ${LEGAL.email}. We try to reply within a few working days.`
              : 'Our support email address is being set up. Please ask your teacher or school to contact the site owner.',
          ],
        },
        {
          h: 'What to include',
          ul: [
            'The email address you signed up with (never your password).',
            'What you were trying to do and what happened instead.',
            'A screenshot of the problem, if you can.',
          ],
        },
        {
          h: 'Reporting something serious',
          p: [
            'If you see unsafe content, bullying, or someone asking for your personal details, tell a trusted adult and write to us straight away. Mention the page it was on.',
          ],
        },
        {
          h: 'Forgot your password?',
          p: ['Use "Forgot password" on the sign in page. If the email does not arrive, write to us and we will help.'],
        },
      ]}
    />
  );
}
