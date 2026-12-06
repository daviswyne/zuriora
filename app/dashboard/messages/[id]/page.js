import { notFound, redirect } from 'next/navigation';
import ActionButton from '@/components/ActionButton';
import ActionForm from '@/components/ActionForm';
import { Alert, Card, LinkButton, PageHeader } from '@/components/ui';
import { blockUserAction, reportMessageAction, sendMessageAction } from '@/app/actions/community';
import { createClient } from '@/lib/supabase/server';
import { getThread } from '@/lib/data';
import { REPORT_REASONS, roleLabelFor } from '@/lib/community';
import { requireSession } from '@/lib/session';

export const metadata = { title: 'Conversation' };

function when(value) {
  return new Date(value).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC';
}

export default async function ThreadPage({ params }) {
  const session = await requireSession();
  if (session.mode === 'demo') redirect('/dashboard/messages');
  const { id } = await params;
  const thread = await getThread(session, id);
  if (!thread) notFound();
  const { conversation, messages } = thread;

  // Opening the conversation marks the other person's messages as read.
  if (messages.some((m) => m.sender_id !== session.user.id && !m.read_at)) {
    const supabase = await createClient();
    await supabase.rpc('mark_conversation_read', { p_conversation: id });
  }

  return (
    <>
      <PageHeader title={conversation.other_name} description={roleLabelFor(conversation.other_role)}>
        <LinkButton href="/dashboard/messages" variant="secondary">All messages</LinkButton>
      </PageHeader>

      <div className="space-y-4">
        <Card>
          {messages.length === 0 ? (
            <p className="text-sm text-slate-600">No messages yet. Say hello.</p>
          ) : (
            <ul className="space-y-4">
              {messages.map((m) => {
                const mine = m.sender_id === session.user.id;
                return (
                  <li key={m.id} className={mine ? 'text-right' : ''}>
                    <div className={`inline-block max-w-[85%] rounded-2xl px-4 py-2.5 text-left text-sm ${mine ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-900'}`}>
                      <p className="whitespace-pre-wrap break-words">{m.body}</p>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {mine ? 'You' : conversation.other_name.split(' ')[0]} · {when(m.created_at)}
                      {mine && m.read_at ? ' · read' : ''}
                    </p>
                    {!mine ? (
                      <details className="mt-1 inline-block text-left text-xs">
                        <summary className="cursor-pointer text-slate-600 underline">Report this message</summary>
                        <div className="mt-2 w-72 max-w-full rounded-lg border border-slate-200 bg-white p-3">
                          <ActionForm
                            action={reportMessageAction}
                            hidden={{ messageId: m.id }}
                            submitLabel="Report and block"
                            pendingLabel="Reporting…"
                            fields={[
                              { name: 'reason', label: 'Why?', type: 'select', required: true, placeholder: 'Choose a reason', options: REPORT_REASONS },
                              { name: 'details', label: 'Details (optional)', type: 'textarea', rows: 2, maxLength: 500 },
                            ]}
                          />
                        </div>
                      </details>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {conversation.blocked ? (
          <Alert tone="warning">
            <p>You blocked this person, so no new messages can be sent in either direction.</p>
            <div className="mt-2">
              <ActionButton action={blockUserAction} hidden={{ personId: conversation.other_id, unblock: 'yes' }} label="Unblock" />
            </div>
          </Alert>
        ) : !conversation.can_reply ? (
          <Alert tone="info">You are no longer connected to this person, so this conversation is read only.</Alert>
        ) : (
          <Card>
            <ActionForm
              action={sendMessageAction}
              hidden={{ conversationId: id }}
              submitLabel="Send"
              pendingLabel="Sending…"
              fields={[{ name: 'body', label: 'Message', type: 'textarea', rows: 3, required: true, maxLength: 2000 }]}
            />
            <div className="mt-4 border-t border-slate-100 pt-3">
              <ActionButton action={blockUserAction} hidden={{ personId: conversation.other_id }} label="Block this person" variant="danger" confirm="Block this person? Neither of you will be able to send new messages." />
            </div>
          </Card>
        )}
        <p className="text-xs text-slate-600">
          Be kind and keep messages about learning. Messages can be reported, and an administrator may review a reported message.
        </p>
      </div>
    </>
  );
}
