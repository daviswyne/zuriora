import ActionButton from '@/components/ActionButton';
import ActionForm from '@/components/ActionForm';
import { Badge, Card, CardTitle, EmptyState, LinkButton, PageHeader, StatCard, buttonClasses } from '@/components/ui';
import { grantPremiumAction, reviewBookAction, revokePremiumAction, verifyPublisherAction } from '@/app/actions/admin';
import { reviewReportAction } from '@/app/actions/community';
import { getAllPublishers, getOpenReports, getPremiumMembers, getReviewQueue } from '@/lib/data';
import { GRANT_DAY_OPTIONS } from '@/lib/plans';
import { REPORT_REASONS } from '@/lib/community';
import { formatDate } from '@/lib/format';
import { accessSummary } from '@/lib/library';
import { requireAdmin } from '@/lib/session';

export const metadata = { title: 'Administrator' };

export default async function AdminPage() {
  const session = await requireAdmin();
  const [queue, publishers, reports, members] = await Promise.all([
    getReviewQueue(session),
    getAllPublishers(session),
    getOpenReports(session),
    getPremiumMembers(session),
  ]);

  return (
    <>
      <PageHeader
        title="Administrator"
        description="Review submitted books before they reach learners, and verify publishers."
      />

      <div className="mb-4 flex flex-wrap gap-3">
        <LinkButton href="/dashboard/admin/pilot" variant="secondary">Pilot results</LinkButton>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Waiting for review" value={queue.length} />
        <StatCard label="Publishers" value={publishers.length} />
        <StatCard label="Unverified publishers" value={publishers.filter((p) => !p.verified).length} />
      </div>

      <div className="mt-8 space-y-6">
        <Card>
          <CardTitle title="Reported messages" description="Messages that people reported. The sender was blocked for the reporter straight away." />
          {reports.length === 0 ? (
            <EmptyState title="No open reports" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {reports.map((r) => (
                <li key={r.id} className="py-4">
                  <p className="text-sm text-slate-600">
                    {r.reporter?.full_name ?? 'Someone'} reported {r.reported?.full_name ?? 'a user'} ·{' '}
                    {REPORT_REASONS.find((x) => x.value === r.reason)?.label ?? r.reason} · {formatDate(r.created_at)}
                  </p>
                  <blockquote className="my-2 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-900">{r.message_body}</blockquote>
                  {r.details ? <p className="mb-2 text-sm text-slate-700">Reporter says: {r.details}</p> : null}
                  <div className="grid gap-3 md:grid-cols-2">
                    <ActionForm action={reviewReportAction} hidden={{ reportId: r.id, decision: 'reviewed' }} submitLabel="Mark reviewed" pendingLabel="Saving…"
                      fields={[{ name: 'note', label: 'What was done (optional)', maxLength: 500 }]} />
                    <ActionForm action={reviewReportAction} hidden={{ reportId: r.id, decision: 'dismiss' }} submitLabel="Dismiss" pendingLabel="Saving…"
                      fields={[{ name: 'note', label: 'Why dismissed (optional)', maxLength: 500 }]} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardTitle title="Premium members" description="After someone pays you, switch Premium on for the email they signed up with. Giving it again adds more days." />
          <div className="max-w-xl">
            <ActionForm
              action={grantPremiumAction}
              submitLabel="Give Premium"
              pendingLabel="Saving…"
              fields={[
                { name: 'email', label: 'Their email address', type: 'email', required: true, maxLength: 254, autoComplete: 'off' },
                { name: 'days', label: 'For how long', type: 'select', required: true, defaultValue: '30', options: GRANT_DAY_OPTIONS.map((d) => ({ value: String(d), label: `${d} days` })) },
                { name: 'note', label: 'Note (optional, for example how they paid)', maxLength: 200 },
              ]}
            />
          </div>
          {members.length > 0 ? (
            <ul className="mt-6 divide-y divide-slate-100">
              {members.map((m) => (
                <li key={m.user_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium text-slate-900">{m.full_name} <span className="font-normal text-slate-600">· {m.email ?? 'no email'}</span></p>
                    <p className="text-sm text-slate-600">{m.is_active ? `Premium until ${formatDate(m.ends_at)}` : `Ended ${formatDate(m.ends_at)}`}</p>
                  </div>
                  {m.is_active ? (
                    <ActionButton action={revokePremiumAction} hidden={{ userId: m.user_id }} label="End Premium" variant="danger" confirm="End Premium for this person now?" />
                  ) : (
                    <Badge tone="slate">Ended</Badge>
                  )}
                </li>
              ))}
            </ul>
          ) : null}
        </Card>

        <Card>
          <CardTitle
            title="Review queue"
            description="Open the full file and check the content, the cover and that the publisher has the rights, then approve or send it back with a note."
          />
          {queue.length === 0 ? (
            <EmptyState title="Nothing to review">New submissions will appear here.</EmptyState>
          ) : (
            <ul className="divide-y divide-slate-100">
              {queue.map((book) => (
                <li key={book.id} className="py-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-semibold text-slate-900">{book.title}</h3>
                      <p className="text-sm text-slate-600">
                        {book.author} · {book.grade_level} · {book.subject} · {accessSummary(book)}
                      </p>
                      <p className="text-sm text-slate-600">
                        {book.publishers?.name}
                        {book.publishers?.verified ? ' ✓' : ' (unverified publisher)'} · submitted {formatDate(book.submitted_at)}
                      </p>
                      <p className="text-sm text-slate-600">
                        Copyright holder: {book.copyright_holder || '—'}
                        {book.file_size ? ` · ${(book.file_size / (1024 * 1024)).toFixed(1)} MB` : ''}
                      </p>
                      {book.description ? <p className="mt-2 max-w-2xl text-sm text-slate-800">{book.description}</p> : null}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <a href={`/dashboard/library/${book.id}/file`} target="_blank" rel="noopener noreferrer" className={buttonClasses('secondary', 'px-3 py-1.5')}>
                        Open full file
                      </a>
                      {book.preview_path ? (
                        <a href={`/dashboard/library/${book.id}/file?kind=preview`} target="_blank" rel="noopener noreferrer" className={buttonClasses('secondary', 'px-3 py-1.5')}>
                          Open preview
                        </a>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <div className="rounded-xl border border-green-200 bg-green-50 p-4">
                      <p className="mb-3 text-sm font-medium text-green-900">Looks good</p>
                      <ActionButton
                        action={reviewBookAction}
                        hidden={{ bookId: book.id, decision: 'approve' }}
                        label="Approve and publish"
                        pendingLabel="Publishing…"
                        variant="primary"
                      />
                    </div>
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                      <p className="mb-3 text-sm font-medium text-amber-900">Needs changes</p>
                      <ActionForm
                        action={reviewBookAction}
                        hidden={{ bookId: book.id, decision: 'reject' }}
                        fields={[
                          {
                            name: 'note',
                            label: 'Note to the publisher',
                            type: 'textarea',
                            required: true,
                            maxLength: 1000,
                            rows: 3,
                            help: 'Be specific and polite: say what to fix.',
                          },
                        ]}
                        submitLabel="Send back with note"
                        pendingLabel="Sending…"
                      />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardTitle title="Publishers" description="Verification shows learners that a publisher has been checked." />
          {publishers.length === 0 ? (
            <EmptyState title="No publishers yet" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {publishers.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium text-slate-900">{p.name}</p>
                    <p className="text-sm text-slate-600">
                      {p.contact_email || 'No contact email'} · joined {formatDate(p.created_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {p.verified ? <Badge tone="green">Verified</Badge> : <Badge tone="amber">Unverified</Badge>}
                    <ActionButton
                      action={verifyPublisherAction}
                      hidden={{ publisherId: p.id, verified: p.verified ? 'false' : 'true' }}
                      label={p.verified ? 'Remove verification' : 'Verify'}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
