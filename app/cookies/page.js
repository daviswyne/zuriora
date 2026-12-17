import LegalPage from '@/components/LegalPage';

export const metadata = { title: 'Cookies | Zuriora' };

export default function Page() {
  return (
    <LegalPage
      title="Cookies"
      intro="Cookies are small files your browser stores. Zuriora uses only the ones it needs to work."
      sections={[
        { h: 'Cookies we use', ul: [
          'Sign-in cookies (set by Supabase): keep you signed in and protect your session. Without them you could not log in.',
          'A demo-mode cookie: used only when the site runs in demo mode, to remember which sample role you picked.',
          'Settings you choose, such as turning daily encouragement on, are kept in your account, not in advertising cookies.',
        ]},
        { h: 'What we do not use', p: [
          'No advertising cookies and no tracking across other websites. If we add analytics later, we will update this page first and ask for your choice where the law requires it.',
        ]},
        { h: 'Your choices', p: [
          'You can delete cookies in your browser settings. If you block the sign-in cookies, you will not be able to stay logged in.',
        ]},
      ]}
    />
  );
}
