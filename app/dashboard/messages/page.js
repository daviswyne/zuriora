import Link from 'next/link';
import ActionForm from '@/components/ActionForm';
import DemoLock from '@/components/DemoLock';
import { Alert, Badge, Card, CardTitle, EmptyState, PageHeader } from '@/components/ui';
import { startConversationAction } from '@/app/actions/community';
import { getContacts, getConversations, getMyMessagingStatus } from '@/lib/data';
import { formatDate } from '@/lib/format';
import { roleLabelFor } from '@/lib/community';
import { requireSession } from '@/lib/session';

export const metadata = { title: 'Messages' };

export default async function MessagesPage() {
  const session = await requireSession();
  const allowed = ['student', 'teacher', 'institution'].includes(session.profile.role);
  const [conversations, contacts, status] = allowed
    ? await Promise.all([getConversations(session), getContacts(session), getMyMessagingStatus(session)])
    : [[], [], { is_minor: false, confirmed: true }];

  return (
    <>
      <PageHeader
        title="Messages"
        description="Private messages with your teachers, students and institution. Students cannot message each other."
      />
      {allowed && status.is_minor && !status.confirmed ? (
        <Alert tone="info">Because you are under 18, a teacher or your school needs to confirm you before you can send private messages. Ask your teacher to open their dashboard and confirm you.</Alert>
      ) : null}
      {!allowed ? (
        <Alert tone="info">Messaging is for students, teachers and institutions.</Alert>
      ) : (
        <div className="grid gap-6 lg:grid-cols-5">
          <Card className="lg:col-span-3">
            <CardTitle title="Conversations" />
            {conversations.length === 0 ? (
              <EmptyState title="No conversations yet">Start one with someone you are connected to, on the right.</EmptyState>
            ) : (
              <ul className="divide-y divide-slate-100">
                {conversations.map((c) => (
                  <li key={c.id}>
                    <Link href={`/dashboard/messages/${c.id}`} className="flex items-center justify-between gap-3 py-3 hover:bg-slate-50">
                      <span>
                        <span className="block font-medium text-slate-900">{c.other_name}</span>
                        <span className="text-sm text-slate-600">
                          {roleLabelFor(c.other_role)}
                          {c.last_message_at ? ` · ${formatDate(c.last_message_at)}` : ''}
                          {c.blocked ? ' · blocked' : !c.can_reply ? ' · read only' : ''}
                        </span>
                      </span>
                      {c.unread > 0 ? <Badge tone="blue">{c.unread} new</Badge> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="lg:col-span-2">
            <CardTitle title="New conversation" description="Only people you are connected to appear here." />
            {contacts.length === 0 ? (
              <p className="text-sm text-slate-600">
                Nobody yet. You will see your teachers once you are added to a class, and your students once they join your classes.
              </p>
            ) : (
              <DemoLock what="Messaging">
                <ActionForm
                  action={startConversationAction}
                  submitLabel="Open conversation"
                  pendingLabel="Opening…"
                  fields={[
                    {
                      name: 'personId',
                      label: 'Person',
                      type: 'select',
                      required: true,
                      placeholder: 'Choose a person',
                      options: contacts.map((c) => ({ value: c.id, label: `${c.full_name} · ${c.context}` })),
                    },
                  ]}
                />
              </DemoLock>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
