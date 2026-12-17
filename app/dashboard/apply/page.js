import ActionForm from '@/components/ActionForm';
import { Alert, Card, CardTitle, PageHeader } from '@/components/ui';
import { requestRoleAction } from '@/app/actions/roles';
import { getMyRoleRequest } from '@/lib/data';
import { formatDate } from '@/lib/format';
import { REQUESTABLE_ROLES, ROLE_LABELS, ROLE_DESCRIPTIONS } from '@/lib/roles';
import { requireRole } from '@/lib/session';

export const metadata = { title: 'Apply for another account type' };

export default async function ApplyPage() {
  const session = await requireRole('student');
  const request = await getMyRoleRequest(session);
  const pending = request?.status === 'pending';

  return (
    <>
      <PageHeader
        title="Teacher, institution or publisher account"
        description="Everyone starts as a student. If you teach, run a school or publish books, ask for the right account and an administrator will check it."
      />
      <div className="max-w-xl space-y-4">
        {pending ? (
          <Alert tone="info">
            Your request for a <strong>{ROLE_LABELS[request.requested_role]}</strong> account ({request.organisation}) was sent on{' '}
            {formatDate(request.created_at)} and is waiting for review. You stay a Student until it is approved.
          </Alert>
        ) : null}
        {request?.status === 'rejected' ? (
          <Alert tone="warning">
            Your last request was not approved{request.review_note ? `: ${request.review_note}` : '.'} You can send a new one below.
          </Alert>
        ) : null}
        {!pending ? (
          <Card>
            <CardTitle title="Send a request" />
            <ActionForm
              action={requestRoleAction}
              submitLabel="Send request"
              pendingLabel="Sending…"
              fields={[
                {
                  name: 'role',
                  label: 'Account type',
                  type: 'select',
                  required: true,
                  options: REQUESTABLE_ROLES.map((value) => ({ value, label: `${ROLE_LABELS[value]}: ${ROLE_DESCRIPTIONS[value]}` })),
                },
                { name: 'organisation', label: 'School or organisation', type: 'text', required: true, maxLength: 150 },
                { name: 'phone', label: 'Phone number (optional)', type: 'text', maxLength: 30, autoComplete: 'tel' },
                { name: 'proof', label: 'Link that shows who you are (optional)', type: 'text', maxLength: 300, help: 'For example your school website or staff page. It makes approval faster.' },
                { name: 'note', label: 'Anything else we should know (optional)', type: 'textarea', rows: 3, maxLength: 500 },
              ]}
            />
          </Card>
        ) : null}
      </div>
    </>
  );
}
