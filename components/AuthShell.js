import Logo from '@/components/Logo';
import { Card } from '@/components/ui';

export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <main id="main" className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="mb-6">
        <Logo />
      </div>
      <div className="w-full max-w-md">
        <Card>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
          {subtitle ? <p className="mt-1 text-sm text-slate-600">{subtitle}</p> : null}
          <div className="mt-6">{children}</div>
        </Card>
        {footer ? <div className="mt-4 text-center text-sm text-slate-700">{footer}</div> : null}
      </div>
    </main>
  );
}
