import ActionForm from '@/components/ActionForm';
import DemoLock from '@/components/DemoLock';
import Roadmap from '@/components/Roadmap';
import { Alert, Badge, Card, CardTitle, LinkButton, PageHeader } from '@/components/ui';
import { savePublisherAction } from '@/app/actions/publisher';
import { getMyPublisher } from '@/lib/data';
import { formatDate } from '@/lib/format';
import { requireRole } from '@/lib/session';

export const metadata = { title: 'Publisher dashboard' };

export default async function PublisherDashboard() {
  const session = await requireRole('publisher');
  const publisher = await getMyPublisher(session);

  const fields = [
    { name: 'name', label: 'Publisher name', type: 'text', required: true, maxLength: 120, defaultValue: publisher?.name ?? '' },
    {
      name: 'description',
      label: 'About your publishing house',
      type: 'textarea',
      maxLength: 1000,
      rows: 4,
      defaultValue: publisher?.description ?? '',
    },
    {
      name: 'website',
      label: 'Website',
      type: 'text',
      maxLength: 200,
      placeholder: 'https://',
      autoComplete: 'url',
      defaultValue: publisher?.website ?? '',
    },
    {
      name: 'contactEmail',
      label: 'Contact email',
      type: 'email',
      autoComplete: 'email',
      defaultValue: publisher?.contact_email ?? '',
    },
  ];

  return (
    <>
      <PageHeader
        title={publisher ? publisher.name : 'Set up your publisher profile'}
        description={
          publisher
            ? 'Your profile is what schools and learners will see next to your books.'
            : 'Create your profile first, then add textbooks and send them for review.'
        }
      >
        {publisher ? (
          publisher.verified ? <Badge tone="green">Verified</Badge> : <Badge tone="amber">Awaiting verification</Badge>
        ) : null}
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <Card>
            <CardTitle
              title={publisher ? 'Publisher profile' : 'Create your profile'}
              description={publisher ? `Created ${formatDate(publisher.created_at)}` : undefined}
            />
            <DemoLock what="Editing the publisher profile">
              <ActionForm
                action={savePublisherAction}
                submitLabel={publisher ? 'Save changes' : 'Create profile'}
                fields={fields}
              />
            </DemoLock>
          </Card>
        </div>
        <div className="space-y-6 lg:col-span-2">
          {publisher ? (
            <Card>
              <CardTitle title="Your books" description="Upload textbooks and send them to an administrator for approval." />
              <LinkButton href="/dashboard/publisher/books">Manage my books</LinkButton>
            </Card>
          ) : null}
          {publisher && !publisher.verified ? (
            <Alert tone="info">
              A Zuriora administrator can verify your publisher profile. You can already add books and send them for
              review; approved books appear in the library.
            </Alert>
          ) : null}
          <Roadmap role="publisher" />
        </div>
      </div>
    </>
  );
}
