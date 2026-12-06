// Fill these in ONCE. Every legal page and the footer read from here.
export const LEGAL = {
  product: 'Zuriora',
  operator: 'David Wainaina Ndwati', // who runs the site
  address: 'Juja, Kiambu County, Kenya',
  // Set NEXT_PUBLIC_SUPPORT_EMAIL in .env.local (and in Vercel) so the real address is shown.
  email: (process.env.NEXT_PUBLIC_SUPPORT_EMAIL || '').trim() || 'daviswyne56@gmail.com',
  lastUpdated: '6 December 2026',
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
