import { LinkButton } from '@/components/ui';

// A friendly "this is a Premium feature" box. Never blocks free features.
export default function UpgradeNotice({ title = 'This is a Premium feature', children }) {
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
      <p className="font-semibold">{title}</p>
      {children ? <p className="mt-1 text-sm">{children}</p> : null}
      <div className="mt-3">
        <LinkButton href="/dashboard/pricing" variant="secondary">See Premium</LinkButton>
      </div>
    </div>
  );
}
