import { LinkButton } from '@/components/ui';

export const metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-4 text-center">
      <p className="text-sm font-semibold text-brand-700">404</p>
      <h1 className="mt-1 text-2xl font-bold text-slate-900">We could not find that page</h1>
      <p className="mt-2 text-slate-700">The link may be broken, or the page may have moved.</p>
      <LinkButton href="/" className="mt-6">
        Back to home
      </LinkButton>
    </main>
  );
}
