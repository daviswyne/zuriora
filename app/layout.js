import './globals.css';

import LegalFooter from '@/components/LegalFooter';
import SetupNeeded from '@/components/SetupNeeded';
import { isConfigured, isDemoMode } from '@/lib/env';

export const metadata = {
  title: { default: 'Zuriora', template: '%s | Zuriora' },
  description: 'Zuriora connects students, teachers, schools and textbook publishers in one learning platform.',
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#171A2E',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        {isConfigured() || isDemoMode() ? children : <SetupNeeded />}
        <LegalFooter />
      </body>
    </html>
  );
}
