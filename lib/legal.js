// Fill these in ONCE. Every legal page and the footer read from here.
// The values below are the defaults. You can override any of them without editing this file by setting
// NEXT_PUBLIC_OPERATOR_NAME, NEXT_PUBLIC_OPERATOR_ADDRESS or NEXT_PUBLIC_SUPPORT_EMAIL (in .env.local and in Vercel).
// NOTE: anything typed in this file is stored in your code (and on GitHub). If you want it kept out of the code,
// leave the defaults empty and use the settings instead.
const env = (name) => (process.env[name] || '').trim();

export const LEGAL = {
  product: 'Zuriora',
  operator: env('NEXT_PUBLIC_OPERATOR_NAME') || 'David Wainaina Ndwati', // who runs the site
  address: env('NEXT_PUBLIC_OPERATOR_ADDRESS') || 'Juja, Kiambu, Kenya',
  // The public support address. Set NEXT_PUBLIC_SUPPORT_EMAIL to use a different one.
  email: env('NEXT_PUBLIC_SUPPORT_EMAIL') || 'daviswyne56@gmail.com',
  lastUpdated: '16 December 2026',
};

export const LEGAL_LINKS = [
  { href: '/terms', label: 'Terms of Use' },
  { href: '/privacy', label: 'Privacy Policy' },
  { href: '/cookies', label: 'Cookies' },
  { href: '/acceptable-use', label: 'Acceptable Use' },
  { href: '/disclaimer', label: 'Disclaimer' },
  { href: '/contact', label: 'Contact' },
  { href: '/publisher-terms', label: 'Publisher Terms' },
];