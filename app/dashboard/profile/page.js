import ActionForm from '@/components/ActionForm';
import DemoLock from '@/components/DemoLock';
import { Badge, Card, CardTitle, PageHeader } from '@/components/ui';
import { updateProfileAction } from '@/app/actions/profile';
import { deleteAccountAction } from '@/app/actions/account';
import { DELETE_WORD } from '@/lib/privacy';
import { formatDate } from '@/lib/format';
import { ROLE_LABELS } from '@/lib/roles';
import { requireSession } from '@/lib/session';

export const metadata = { title: 'Your profile' };

export default async function ProfilePage() {
  const session = await requireSession();
  const { profile, user } = session;

  const fields = [
    { name: 'fullName', label: 'Full name', type: 'text', required: true, maxLength: 100, autoComplete: 'name', defaultValue: profile.full_name },
  ];
  if (profile.role === 'student') {
    fields.push({
      name: 'gradeLevel',
      label: 'Grade level',
      type: 'text',
      maxLength: 40,
      placeholder: 'e.g. Grade 9',
      defaultValue: profile.grade_level ?? '',
    });
  }
  fields.push(
    { name: 'country', label: 'Country', type: 'text', maxLength: 60, autoComplete: 'country-name', defaultValue: profile.country ?? '' },
    { name: 'bio', label: 'About you', type: 'textarea', maxLength: 500, rows: 4, defaultValue: profile.bio ?? '' },
  );

  return (
    <>
      <PageHeader title="Your profile" description="Update how you appear to your teachers, students and institution." />
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <Card>
            <CardTitle title="Personal details" />
            <DemoLock what="Profile editing">
              <ActionForm action={updateProfileAction} submitLabel="Save profile" fields={fields} />
            </DemoLock>
          </Card>
        </div>
        <div className="lg:col-span-2">
          <Card>
            <CardTitle title="Account" />
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-slate-600">Email</dt>
                <dd className="font-medium text-slate-900">{user.email}</dd>
              </div>
              <div>
                <dt className="text-slate-600">Account type</dt>
                <dd className="mt-1">
                  <Badge>{ROLE_LABELS[profile.role]}</Badge>
                </dd>
              </div>
              <div>
                <dt className="text-slate-600">Member since</dt>
                <dd className="font-medium text-slate-900">{formatDate(profile.created_at)}</dd>
              </div>
            </dl>
            <p className="mt-4 text-xs text-slate-600">
              Your account type cannot be changed after sign up. Contact support if you chose the wrong one.
            </p>
          </Card>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle title="Download my data" description="A file with your own details, results, points and messages you sent." />
          <DemoLock what="Data download">
            <a href="/dashboard/profile/export" download className="text-sm font-semibold text-brand-700 underline">
              Download my data (JSON file)
            </a>
          </DemoLock>
        </Card>
        <Card>
          <CardTitle title="Delete my account" description="This removes your account, results, points and messages you sent. It cannot be undone." />
          <DemoLock what="Account deletion">
            <ActionForm
              action={deleteAccountAction}
              submitLabel="Delete my account"
              pendingLabel="Deleting…"
              fields={[{ name: 'confirm', label: `Type ${DELETE_WORD} to confirm`, type: 'text', required: true, maxLength: 10, autoComplete: 'off' }]}
            />
          </DemoLock>
        </Card>
      </div>
    </>
  );
}
