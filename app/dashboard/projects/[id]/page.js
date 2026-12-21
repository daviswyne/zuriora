import { notFound } from 'next/navigation';
import ActionForm from '@/components/ActionForm';
import { Alert, Badge, Card, CardTitle, PageHeader } from '@/components/ui';
import { deleteProjectAction, saveScoresAction, saveSectionAction, setSharingAction } from '@/app/actions/ksef';
import { getKsefProject } from '@/lib/data';
import { RUBRIC, RUBRIC_TOTAL, SECTIONS, SECTION_MAX_LENGTH, scoreTotal } from '@/lib/ksef';
import { requireSession } from '@/lib/session';

export const metadata = { title: 'Science project' };

function scoreFields(existing) {
  return RUBRIC.flatMap((part) => part.items.map(([key, label, max]) => ({
    name: `s_${key}`, label: `${part.part}. ${label} (out of ${max})`, type: 'select',
    defaultValue: existing?.scores?.[key] !== undefined ? String(existing.scores[key]) : '',
    options: [{ value: '', label: 'Not scored' }, ...Array.from({ length: max + 1 }, (_, i) => ({ value: String(i), label: String(i) }))],
  })));
}

export default async function ProjectPage({ params }) {
  const session = await requireSession();
  const { id } = await params;
  const found = await getKsefProject(session, id);
  if (!found) notFound();
  const { project, sections, scores } = found;
  const isOwner = project.owner_id === session.profile.id;
  const isTeacher = !isOwner && session.profile.role === 'teacher';
  if (!isOwner && !isTeacher) notFound();

  const byKey = Object.fromEntries(sections.map((s) => [s.key, s]));
  const teacher = scores.find((s) => s.kind === 'teacher');
  const doneCount = SECTIONS.filter((s) => byKey[s.key]?.done).length;
  const mine = teacher;

  return (
    <>
      <PageHeader title={project.title} description={`${project.level === 'jss' ? 'Junior school' : 'Senior school'} · ${project.category}`}>
        <Badge>{doneCount} of {SECTIONS.length} sections done</Badge>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card><p className="text-sm text-slate-600">Teacher&apos;s score</p><p className="text-2xl font-bold">{teacher ? `${scoreTotal(teacher.scores)} / ${RUBRIC_TOTAL}` : 'Not scored'}</p>
          {teacher?.feedback ? <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">Teacher feedback: {teacher.feedback}</p> : null}</Card>
      </div>

      {isOwner ? (
        <div className="mt-6">
          <Card>
            <CardTitle title="Sharing with your teacher" description="Your report is private. Only the class teacher can see it, and only while it is shared." />
            <ActionForm action={setSharingAction} hidden={{ projectId: project.id }} submitLabel="Save sharing setting" pendingLabel="Saving…"
              fields={[{ name: 'shared', label: 'Share this project with my class teacher', type: 'checkbox', defaultValue: project.shared_with_teacher ? 'on' : '' }]} />
          </Card>
        </div>
      ) : null}

      <div className="mt-6 space-y-4">
        <h2 className="text-lg font-bold text-slate-900">Report</h2>
        {SECTIONS.map((s) => (
          <Card key={s.key}>
            <details>
              <summary className="cursor-pointer font-semibold text-slate-900">{s.label} {byKey[s.key]?.done ? <Badge tone="green">done</Badge> : null}</summary>
              <p className="my-2 text-sm text-slate-600">{s.hint}</p>
              {isOwner ? (
                <ActionForm action={saveSectionAction} hidden={{ projectId: project.id, key: s.key }} submitLabel="Save section" pendingLabel="Saving…"
                  fields={[
                    { name: 'body', label: s.label, type: 'textarea', rows: 8, maxLength: SECTION_MAX_LENGTH, defaultValue: byKey[s.key]?.body ?? '' },
                    { name: 'done', label: 'I have finished this section', type: 'checkbox', defaultValue: byKey[s.key]?.done ? 'on' : '' },
                  ]} />
              ) : (
                <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-900">{byKey[s.key]?.body || 'Nothing written yet.'}</p>
              )}
            </details>
          </Card>
        ))}
      </div>

      {isTeacher ? (
        <div className="mt-8">
          <Card>
            <CardTitle title="Score this project" description="Marks follow the KSEF score sheet. The student sees your total and feedback." />
            <ActionForm action={saveScoresAction} hidden={{ projectId: project.id }} submitLabel="Save scores" pendingLabel="Saving…"
              fields={[...scoreFields(mine), { name: 'feedback', label: 'Feedback for the student', type: 'textarea', rows: 4, maxLength: 1500, defaultValue: teacher?.feedback ?? '' }]} />
          </Card>
        </div>
      ) : null}

      {isOwner ? (
        <div className="mt-8"><Card><CardTitle title="Delete this project" description="This removes the report and the scores for good." />
          <ActionForm action={deleteProjectAction} hidden={{ projectId: project.id }} submitLabel="Delete project" pendingLabel="Deleting…" fields={[]} /></Card></div>
      ) : null}
      {isTeacher ? <div className="mt-6"><Alert tone="info">You can read and score this report. Only the student can change the writing.</Alert></div> : null}
    </>
  );
}
