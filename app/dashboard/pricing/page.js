import { Alert, Badge, Card, CardTitle, PageHeader } from '@/components/ui';
import { getMyPlan } from '@/lib/data';
import { formatDate } from '@/lib/format';
import { FREE_FEATURES, PREMIUM_FEATURES, daysLeft, planNotice, premiumInfo } from '@/lib/plans';
import { requireSession } from '@/lib/session';

export const metadata = { title: 'Premium' };

function Tick({ children }) {
  return (
    <li className="flex gap-2 text-sm text-slate-800">
      <span aria-hidden="true" className="text-green-700">✓</span>
      <span>{children}</span>
    </li>
  );
}

export default async function PricingPage() {
  const session = await requireSession();
  const plan = await getMyPlan(session);
  const info = premiumInfo();
  const left = daysLeft(plan.endsAt);
  const notice = planNotice(plan);

  return (
    <>
      <PageHeader title="Free and Premium" description="Learning basics stay free. Premium adds more AI help, paid books and class reports." />

      {plan.isPremium ? (
        <div className="mb-6">
          <Alert tone="success">
            You have Premium until {formatDate(plan.endsAt)} ({left} {left === 1 ? 'day' : 'days'} left). Thank you for supporting Zuriora.
          </Alert>
        </div>
      ) : null}

      {notice ? (
        <div className="mb-6">
          <Alert tone={notice.tone}>{notice.text}</Alert>
        </div>
      ) : null}

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardTitle title="Free" description="For every learner, teacher and school." />
          <ul className="space-y-2">
            {FREE_FEATURES.map((f) => <Tick key={f}>{f}</Tick>)}
          </ul>
          {!plan.isPremium ? <div className="mt-4"><Badge tone="green">Your plan</Badge></div> : null}
        </Card>

        <Card>
          <CardTitle title="Premium" description={info.priceText} />
          <ul className="space-y-2">
            {PREMIUM_FEATURES.map((f) => <Tick key={f}>{f}</Tick>)}
          </ul>
          {plan.isPremium ? <div className="mt-4"><Badge tone="green">Your plan</Badge></div> : null}
        </Card>
      </div>

      {!plan.isPremium ? (
        <div className="mt-6">
          <Card>
            <CardTitle title="How to get Premium" />
            <p className="text-sm text-slate-800">{info.payHow}</p>
            <p className="mt-3 text-sm text-slate-600">
              Your account email is <span className="font-medium text-slate-900">{session.user.email}</span>.
              Online payment is not switched on yet, so an administrator turns Premium on by hand.
            </p>
          </Card>
        </div>
      ) : null}
    </>
  );
}
